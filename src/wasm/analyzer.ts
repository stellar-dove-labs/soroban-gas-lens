import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import {
  BudgetStatus,
  SOROBAN_LIMITS,
  SorobanEnvMeta,
  WasmAnalysisReport,
  WasmContractMetrics,
  WasmExportInfo,
  WasmSectionInfo,
} from "../types.js";

const WASM_MAGIC = [0x00, 0x61, 0x73, 0x6d] as const;
const WASM_VERSION = [0x01, 0x00, 0x00, 0x00] as const;

const SECTION_NAMES: Record<number, string> = {
  0: "custom",
  1: "type",
  2: "import",
  3: "function",
  4: "table",
  5: "memory",
  6: "global",
  7: "export",
  8: "start",
  9: "element",
  10: "code",
  11: "data",
  12: "data_count",
};

const EXPORT_KINDS: Record<number, WasmExportInfo["kind"]> = {
  0: "func",
  1: "table",
  2: "memory",
  3: "global",
};

class BinaryReader {
  public offset = 0;

  constructor(private readonly buf: Uint8Array) {}

  get length(): number {
    return this.buf.length;
  }

  get remaining(): number {
    return this.buf.length - this.offset;
  }

  readByte(): number {
    if (this.offset >= this.buf.length) {
      throw new Error(`Unexpected EOF while reading byte at offset ${this.offset}`);
    }
    return this.buf[this.offset++]!;
  }

  readBytes(len: number): Uint8Array {
    if (len < 0 || this.offset + len > this.buf.length) {
      throw new Error(
        `Unexpected EOF: requested ${len} bytes at offset ${this.offset} (length ${this.buf.length})`
      );
    }
    const slice = this.buf.subarray(this.offset, this.offset + len);
    this.offset += len;
    return slice;
  }

  readVarUint32(): number {
    let result = 0;
    let shift = 0;
    for (let i = 0; i < 5; i++) {
      const byte = this.readByte();
      result |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) {
        return result >>> 0;
      }
      shift += 7;
    }
    throw new Error(`Malformed LEB128 varuint32 near offset ${this.offset}`);
  }

  readUtf8Name(): string {
    const len = this.readVarUint32();
    const bytes = this.readBytes(len);
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("utf8");
  }
}

/**
 * Decodes Soroban `contractenvmetav0` custom section (XDR SCEnvMetaEntry).
 * Layout for SCEnvMetaKindInterfaceVersion (discriminant = 0):
 * - bytes 0..4:  uint32 discriminant (0)
 * - bytes 4..8:  uint32 protocol version (e.g. 25)
 * - bytes 8..12: uint32 pre-release version (0 for stable)
 */
function parseSorobanEnvMeta(payload: Uint8Array): SorobanEnvMeta | null {
  if (payload.length < 12) return null;
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const kind = view.getUint32(0, false);
  if (kind !== 0) return null;
  const protocolVersion = view.getUint32(4, false);
  const preReleaseVersion = view.getUint32(8, false);
  return { protocolVersion, preReleaseVersion };
}

function parseExportsSection(payload: Uint8Array): WasmExportInfo[] {
  const reader = new BinaryReader(payload);
  const count = reader.readVarUint32();
  const exports: WasmExportInfo[] = [];

  for (let i = 0; i < count; i++) {
    const name = reader.readUtf8Name();
    const kindByte = reader.readByte();
    const index = reader.readVarUint32();
    exports.push({
      name,
      kind: EXPORT_KINDS[kindByte] ?? "unknown",
      index,
    });
  }

  return exports;
}

function parseMemorySection(payload: Uint8Array): { initial: number; max: number | null } {
  const reader = new BinaryReader(payload);
  const count = reader.readVarUint32();
  if (count === 0) {
    return { initial: 0, max: null };
  }
  const flags = reader.readByte();
  const initial = reader.readVarUint32();
  const hasMax = (flags & 0x01) !== 0;
  const max = hasMax ? reader.readVarUint32() : null;
  return { initial, max };
}

function parseCodeSectionCount(payload: Uint8Array): number {
  const reader = new BinaryReader(payload);
  return reader.readVarUint32();
}

/**
 * Statically analyzes a compiled Soroban WASM binary buffer.
 */
export function analyzeWasmBuffer(
  buffer: Uint8Array,
  filePath: string,
  maxWasmBytes: number = SOROBAN_LIMITS.MAX_WASM_BYTES
): WasmContractMetrics {
  if (buffer.length < 8) {
    throw new Error(`Invalid WASM binary (${filePath}): file smaller than 8-byte header`);
  }

  for (let i = 0; i < 4; i++) {
    if (buffer[i] !== WASM_MAGIC[i]) {
      throw new Error(`Invalid WASM magic header in ${filePath}`);
    }
    if (buffer[4 + i] !== WASM_VERSION[i]) {
      throw new Error(`Unsupported WASM version in ${filePath}`);
    }
  }

  const reader = new BinaryReader(buffer);
  reader.offset = 8;

  const sections: WasmSectionInfo[] = [];
  let exports: WasmExportInfo[] = [];
  let functionCount = 0;
  let codeBytes = 0;
  let dataBytes = 0;
  let customSectionBytes = 0;
  let specBytes = 0;
  let initialMemoryPages = 0;
  let maxMemoryPages: number | null = null;
  let sorobanEnvMeta: SorobanEnvMeta | null = null;
  let hasContractSpec = false;
  let hasContractMeta = false;

  while (reader.remaining > 0) {
    const id = reader.readByte();
    const sectionSize = reader.readVarUint32();
    const payload = reader.readBytes(sectionSize);
    const name = SECTION_NAMES[id] ?? `unknown(${id})`;

    if (id === 0) {
      customSectionBytes += sectionSize;
      const customReader = new BinaryReader(payload);
      const customName = customReader.readUtf8Name();
      const customBody = payload.subarray(customReader.offset);

      sections.push({ id, name, customName, sizeBytes: sectionSize });

      if (customName === "contractenvmetav0") {
        sorobanEnvMeta = parseSorobanEnvMeta(customBody);
      } else if (customName === "contractspecv0") {
        hasContractSpec = true;
        specBytes += sectionSize;
      } else if (customName === "contractmeta") {
        hasContractMeta = true;
      }
    } else {
      sections.push({ id, name, sizeBytes: sectionSize });

      if (id === 5) {
        const mem = parseMemorySection(payload);
        initialMemoryPages = mem.initial;
        maxMemoryPages = mem.max;
      } else if (id === 7) {
        exports = parseExportsSection(payload);
      } else if (id === 10) {
        codeBytes += sectionSize;
        functionCount = parseCodeSectionCount(payload);
      } else if (id === 11) {
        dataBytes += sectionSize;
      }
    }
  }

  const sizeBytes = buffer.length;
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const wasmLimitPct = Number(((sizeBytes / maxWasmBytes) * 100).toFixed(2));
  const exportedFunctions = exports
    .filter((e) => e.kind === "func" && !e.name.startsWith("_"))
    .map((e) => e.name)
    .sort();

  const warnings: string[] = [];
  let status: BudgetStatus = "ok";

  if (sizeBytes > maxWasmBytes) {
    status = "exceeded";
    warnings.push(
      `WASM size (${sizeBytes} bytes) exceeds configured limit (${maxWasmBytes} bytes).`
    );
  } else if (sizeBytes >= Math.floor(maxWasmBytes * 0.75)) {
    status = "warn";
    warnings.push(
      `WASM size (${wasmLimitPct}% of limit) is approaching the ${maxWasmBytes}-byte ceiling.`
    );
  }

  if (!sorobanEnvMeta) {
    warnings.push(
      "Missing Soroban `contractenvmetav0` section—verify the contract was compiled with `stellar contract build`."
    );
  }
  if (!hasContractSpec) {
    warnings.push("Missing `contractspecv0` section—typed client bindings may fail to generate.");
  }

  const name = path.basename(filePath, ".wasm");

  return {
    name,
    filePath,
    sizeBytes,
    sha256,
    wasmLimitPct,
    status,
    functionCount,
    codeBytes,
    dataBytes,
    customSectionBytes,
    specBytes,
    initialMemoryPages,
    maxMemoryPages,
    exportedFunctions,
    exports,
    sections,
    sorobanEnvMeta,
    hasContractSpec,
    hasContractMeta,
    warnings,
  };
}

/**
 * Discovers and analyzes either a single `.wasm` file or all `.wasm` files in a directory.
 */
export function analyzeWasmTarget(
  targetPath: string,
  maxWasmBytes: number = SOROBAN_LIMITS.MAX_WASM_BYTES
): WasmAnalysisReport {
  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Target path does not exist: ${resolved}`);
  }

  const stat = fs.statSync(resolved);
  const wasmFiles: string[] = [];

  if (stat.isFile()) {
    wasmFiles.push(resolved);
  } else if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(resolved).sort()) {
      if (entry.endsWith(".wasm")) {
        wasmFiles.push(path.join(resolved, entry));
      }
    }
  }

  if (wasmFiles.length === 0) {
    throw new Error(`No .wasm files found at ${resolved}`);
  }

  const contracts = wasmFiles.map((file) => {
    const buf = fs.readFileSync(file);
    return analyzeWasmBuffer(buf, file, maxWasmBytes);
  });

  const totalBytes = contracts.reduce((sum, c) => sum + c.sizeBytes, 0);
  const largest = contracts.reduce(
    (best, c) => (c.sizeBytes > best.sizeBytes ? c : best),
    contracts[0]!
  );
  const passed = contracts.every((c) => c.status !== "exceeded");

  return {
    kind: "wasm-analysis",
    generatedAt: new Date().toISOString(),
    maxWasmBytes,
    contracts,
    summary: {
      contractCount: contracts.length,
      totalBytes,
      largestContract: largest.name,
      largestBytes: largest.sizeBytes,
      passed,
    },
  };
}
