import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { compareWasmReports } from "../src/diff/comparator.js";
import { formatDiffReport } from "../src/format/reporter.js";
import { WasmAnalysisReport } from "../src/types.js";

function makeReport(contracts: Array<{ name: string; sizeBytes: number; exports?: string[] }>): WasmAnalysisReport {
  return {
    kind: "wasm-analysis",
    generatedAt: "2026-12-21T00:00:00.000Z",
    maxWasmBytes: 65_536,
    contracts: contracts.map((c) => ({
      name: c.name,
      filePath: `${c.name}.wasm`,
      sizeBytes: c.sizeBytes,
      sha256: "deadbeef",
      wasmLimitPct: Number(((c.sizeBytes / 65_536) * 100).toFixed(2)),
      status: c.sizeBytes > 65_536 ? "exceeded" : "ok",
      functionCount: 10,
      codeBytes: Math.floor(c.sizeBytes * 0.7),
      dataBytes: 512,
      customSectionBytes: 1024,
      specBytes: 512,
      initialMemoryPages: 16,
      maxMemoryPages: null,
      exportedFunctions: c.exports ?? ["init"],
      exports: [],
      sections: [],
      sorobanEnvMeta: { protocolVersion: 25, preReleaseVersion: 0 },
      hasContractSpec: true,
      hasContractMeta: true,
      warnings: [],
    })),
    summary: {
      contractCount: contracts.length,
      totalBytes: contracts.reduce((s, c) => s + c.sizeBytes, 0),
      largestContract: contracts[0]?.name ?? null,
      largestBytes: contracts[0]?.sizeBytes ?? 0,
      passed: true,
    },
  };
}

describe("compareWasmReports", () => {
  it("detects improvements, minor increases, regressions, additions, and removals", () => {
    const base = makeReport([
      { name: "stream_vault", sizeBytes: 20_000, exports: ["a", "b"] },
      { name: "revenue_splitter", sizeBytes: 12_000, exports: ["c"] },
      { name: "legacy_vault", sizeBytes: 10_000 },
    ]);
    const head = makeReport([
      { name: "stream_vault", sizeBytes: 18_500, exports: ["a", "b"] }, // improved (-7.5%)
      { name: "revenue_splitter", sizeBytes: 14_400, exports: ["c", "d"] }, // regressed (+20% > 10%)
      { name: "factory", sizeBytes: 8_000 }, // added
    ]);

    const diff = compareWasmReports(base, head, { maxRegressionPct: 10 });
    assert.equal(diff.passed, false);
    assert.equal(diff.regressions.length, 1);

    const byName = new Map(diff.entries.map((e) => [e.name, e]));
    assert.equal(byName.get("stream_vault")?.status, "improved");
    assert.equal(byName.get("revenue_splitter")?.status, "regressed");
    assert.equal(byName.get("factory")?.status, "added");
    assert.equal(byName.get("legacy_vault")?.status, "removed");

    const md = formatDiffReport(diff, "markdown");
    assert.ok(md.includes("## Soroban Gas Lens — PR Resource Diff"));
    assert.ok(md.includes("Regression detected"));
  });

  it("passes when all changes are within threshold", () => {
    const base = makeReport([{ name: "stream_vault", sizeBytes: 20_000 }]);
    const head = makeReport([{ name: "stream_vault", sizeBytes: 20_500 }]); // +2.5%

    const diff = compareWasmReports(base, head, { maxRegressionPct: 10 });
    assert.equal(diff.passed, true);
    assert.equal(diff.entries[0]?.status, "increased");
  });
});
