import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { parseCliArgs, runCli } from "../src/cli.js";

describe("CLI argument parsing and execution", () => {
  it("parses flags and positional arguments cleanly", () => {
    const parsed = parseCliArgs([
      "diff",
      "base.json",
      "head.json",
      "--format",
      "markdown",
      "--max-regression-pct",
      "5",
      "--fail-on-regression",
    ]);
    assert.equal(parsed.command, "diff");
    assert.deepEqual(parsed.positionals, ["base.json", "head.json"]);
    assert.equal(parsed.format, "markdown");
    assert.equal(parsed.maxRegressionPct, 5);
    assert.equal(parsed.failOnRegression, true);
  });

  it("writes protocol limits JSON via --out", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gas-lens-cli-"));
    const outFile = path.join(dir, "limits.json");
    try {
      const exitCode = await runCli(["limits", "--out", outFile]);
      assert.equal(exitCode, 0);
      const parsed = JSON.parse(fs.readFileSync(outFile, "utf8")) as { MAX_WASM_BYTES: number };
      assert.equal(parsed.MAX_WASM_BYTES, 65_536);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects invalid format values", () => {
    assert.throws(() => parseCliArgs(["limits", "--format", "xml"]), /Invalid --format/);
  });

  it("rejects unrelated or malformed JSON reports in diff command with actionable diagnostics", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gas-lens-diff-"));
    const validReport = {
      kind: "wasm-analysis",
      generatedAt: "2026-01-01T00:00:00.000Z",
      maxWasmBytes: 65_536,
      contracts: [],
      summary: { totalContracts: 0, totalSizeBytes: 0, overBudgetCount: 0, passed: true },
    };
    const validPath = path.join(dir, "valid.json");
    const wrongKindPath = path.join(dir, "wrong-kind.json");
    const missingContractsPath = path.join(dir, "missing-contracts.json");
    const badJsonPath = path.join(dir, "bad.json");

    fs.writeFileSync(validPath, JSON.stringify(validReport), "utf8");
    fs.writeFileSync(wrongKindPath, JSON.stringify({ kind: "snapshot-analysis", contracts: [] }), "utf8");
    fs.writeFileSync(missingContractsPath, JSON.stringify({ kind: "wasm-analysis", contracts: "not-array" }), "utf8");
    fs.writeFileSync(badJsonPath, "{not valid json", "utf8");

    try {
      await assert.rejects(
        () => runCli(["diff", wrongKindPath, validPath]),
        /expected report\.kind === "wasm-analysis"/
      );
      await assert.rejects(
        () => runCli(["diff", validPath, missingContractsPath]),
        /expected report\.contracts to be an array/
      );
      await assert.rejects(
        () => runCli(["diff", badJsonPath, validPath]),
        /Invalid JSON in baseline report/
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
