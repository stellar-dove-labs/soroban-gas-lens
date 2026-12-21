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
});
