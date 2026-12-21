import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analyzeWasmBuffer } from "../src/wasm/analyzer.js";

function encodeU32(value: number): number[] {
  const bytes: number[] = [];
  let v = value >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    bytes.push(b);
  } while (v !== 0);
  return bytes;
}

function encodeSection(id: number, payload: number[]): number[] {
  return [id, ...encodeU32(payload.length), ...payload];
}

function encodeString(str: string): number[] {
  const bytes = [...Buffer.from(str, "utf8")];
  return [...encodeU32(bytes.length), ...bytes];
}

function buildSyntheticSorobanWasm(protocolVersion = 25): Uint8Array {
  const header = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];

  // Memory section: 1 memory, initial=16 pages, max=32 pages
  const memorySection = encodeSection(5, [1, 0x01, ...encodeU32(16), ...encodeU32(32)]);

  // Export section: 2 functions ("initialize", "withdraw") + 1 memory ("memory")
  const exportSection = encodeSection(7, [
    3,
    ...encodeString("initialize"),
    0x00,
    ...encodeU32(0),
    ...encodeString("withdraw"),
    0x00,
    ...encodeU32(1),
    ...encodeString("memory"),
    0x02,
    ...encodeU32(0),
  ]);

  // Code section: 2 tiny dummy bodies
  const codeSection = encodeSection(10, [2, 2, 0x00, 0x0b, 2, 0x00, 0x0b]);

  // Custom section: contractenvmetav0 (XDR: discriminant=0, protocol, pre_release=0)
  const envMetaBuf = Buffer.alloc(12);
  envMetaBuf.writeUInt32BE(0, 0);
  envMetaBuf.writeUInt32BE(protocolVersion, 4);
  envMetaBuf.writeUInt32BE(0, 8);
  const envMetaSection = encodeSection(0, [
    ...encodeString("contractenvmetav0"),
    ...envMetaBuf,
  ]);

  // Custom section: contractspecv0
  const specSection = encodeSection(0, [
    ...encodeString("contractspecv0"),
    0x00,
    0x00,
    0x00,
    0x01,
  ]);

  return Uint8Array.from([
    ...header,
    ...memorySection,
    ...exportSection,
    ...codeSection,
    ...envMetaSection,
    ...specSection,
  ]);
}

describe("analyzeWasmBuffer", () => {
  it("parses Soroban metadata, exports, memory, and sections accurately", () => {
    const wasm = buildSyntheticSorobanWasm(25);
    const metrics = analyzeWasmBuffer(wasm, "/tmp/demo_contract.wasm");

    assert.equal(metrics.name, "demo_contract");
    assert.equal(metrics.sizeBytes, wasm.length);
    assert.equal(metrics.status, "ok");
    assert.equal(metrics.functionCount, 2);
    assert.deepEqual(metrics.exportedFunctions, ["initialize", "withdraw"]);
    assert.equal(metrics.initialMemoryPages, 16);
    assert.equal(metrics.maxMemoryPages, 32);
    assert.deepEqual(metrics.sorobanEnvMeta, {
      protocolVersion: 25,
      preReleaseVersion: 0,
    });
    assert.equal(metrics.hasContractSpec, true);
    assert.equal(metrics.warnings.length, 0);
  });

  it("flags exceeded status when WASM size surpasses maxWasmBytes", () => {
    const wasm = buildSyntheticSorobanWasm(25);
    const metrics = analyzeWasmBuffer(wasm, "/tmp/tiny_limit.wasm", 32);

    assert.equal(metrics.status, "exceeded");
    assert.ok(metrics.warnings.some((w) => w.includes("exceeds configured limit")));
  });

  it("rejects corrupted magic headers and truncated section payloads safely", () => {
    assert.throws(
      () => analyzeWasmBuffer(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]), "bad.wasm"),
      /Invalid WASM magic header/
    );

    // Valid header + section claiming 500 bytes when only 2 bytes follow
    const truncated = Uint8Array.from([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 10, 0xf4, 0x03, 0x01, 0x02,
    ]);
    assert.throws(() => analyzeWasmBuffer(truncated, "trunc.wasm"), /Unexpected EOF/);
  });
});
