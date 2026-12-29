import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const ACTION_YML_PATH = path.join(REPO_ROOT, "action.yml");

interface RunStep {
  name: string;
  script: string;
}

function extractRunSteps(yamlText: string): RunStep[] {
  const lines = yamlText.split(/\r?\n/);
  const steps: RunStep[] = [];
  let currentStepName = "(unnamed)";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const nameMatch = line.match(/^\s*-\s*name:\s*(.+?)\s*$/);
    if (nameMatch) {
      currentStepName = nameMatch[1]!.replace(/^["']|["']$/g, "");
      continue;
    }

    const blockRunMatch = line.match(/^(\s*)run:\s*[|>][-+]?\s*$/);
    if (blockRunMatch) {
      const baseIndent = blockRunMatch[1]!.length;
      const bodyLines: string[] = [];
      let contentIndent: number | null = null;

      while (i + 1 < lines.length) {
        const nextLine = lines[i + 1]!;
        if (nextLine.trim().length === 0) {
          bodyLines.push("");
          i++;
          continue;
        }
        const indentMatch = nextLine.match(/^(\s*)/);
        const indent = indentMatch ? indentMatch[1]!.length : 0;
        if (indent <= baseIndent) {
          break;
        }
        if (contentIndent === null) {
          contentIndent = indent;
        }
        bodyLines.push(nextLine.slice(Math.min(contentIndent, indent)));
        i++;
      }

      steps.push({ name: currentStepName, script: bodyLines.join("\n").trimEnd() });
      continue;
    }

    const inlineRunMatch = line.match(/^\s*run:\s*(.+?)\s*$/);
    if (inlineRunMatch) {
      steps.push({ name: currentStepName, script: inlineRunMatch[1]! });
    }
  }

  return steps;
}

describe("composite GitHub Action (action.yml)", () => {
  const actionYaml = fs.readFileSync(ACTION_YML_PATH, "utf8");
  const runSteps = extractRunSteps(actionYaml);

  it("never interpolates GitHub Actions expressions inside shell run blocks", () => {
    assert.equal(runSteps.length, 3, "Expected 3 shell run steps in action.yml");

    for (const step of runSteps) {
      assert.doesNotMatch(
        step.script,
        /\$\{\{/,
        `Step "${step.name}" must pass GitHub expressions via env: instead of interpolating them in run:`
      );
    }
  });

  it("binds action_path and all action inputs through step env mappings", () => {
    const expectedEnvBindings = [
      "ACTION_PATH: ${{ github.action_path }}",
      "INPUT_WASM_DIR: ${{ inputs.wasm-dir }}",
      "INPUT_MAX_WASM_BYTES: ${{ inputs.max-wasm-bytes }}",
      "INPUT_OUTPUT_JSON: ${{ inputs.output-json }}",
      "INPUT_OUTPUT_MARKDOWN: ${{ inputs.output-markdown }}",
      "INPUT_BASELINE_REPORT: ${{ inputs.baseline-report }}",
      "INPUT_MAX_REGRESSION_PCT: ${{ inputs.max-regression-pct }}",
      "INPUT_FAIL_ON_REGRESSION: ${{ inputs.fail-on-regression }}",
    ];

    for (const binding of expectedEnvBindings) {
      assert.ok(
        actionYaml.includes(binding),
        `Expected action.yml to declare env binding: ${binding}`
      );
    }

    const diffStep = runSteps[2]!;
    assert.ok(
      diffStep.script.includes('"${DIFF_ARGS[@]}"'),
      "Expected diff step to expand optional flags using a quoted bash array"
    );
  });

  it("passes bash syntax checks and handles spaces and shell metacharacters safely", (t) => {
    if (process.platform === "win32") {
      t.skip("Bash execution check runs on POSIX environments");
      return;
    }

    for (const step of runSteps) {
      execFileSync("bash", ["-n"], { input: step.script, encoding: "utf8" });
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gas-lens-action-"));
    const canaryName = "injected-canary";
    const canaryPath = path.join(tmpDir, canaryName);
    const hostileDir = path.join(tmpDir, `wasm dir $(touch ${canaryName})`);
    const outJson = path.join(tmpDir, "head report.json");
    const outMd = path.join(tmpDir, "head report.md");
    const baselineJson = path.join(tmpDir, `base $(touch ${canaryName}).json`);
    const summaryFile = path.join(tmpDir, "step summary.md");

    try {
      fs.mkdirSync(hostileDir, { recursive: true });
      // Minimal valid 8-byte WebAssembly module header
      fs.writeFileSync(
        path.join(hostileDir, "minimal.wasm"),
        Uint8Array.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00])
      );

      const nodeDir = path.dirname(process.execPath);
      const baseEnv: NodeJS.ProcessEnv = {
        ...process.env,
        PATH: `${nodeDir}${path.delimiter}${process.env.PATH ?? ""}`,
        ACTION_PATH: REPO_ROOT,
        GITHUB_STEP_SUMMARY: summaryFile,
      };

      // Execute step 2: Run Soroban WASM analysis
      execFileSync("bash", ["-euo", "pipefail", "-c", runSteps[1]!.script], {
        cwd: tmpDir,
        env: {
          ...baseEnv,
          INPUT_WASM_DIR: hostileDir,
          INPUT_MAX_WASM_BYTES: "65536",
          INPUT_OUTPUT_JSON: outJson,
          INPUT_OUTPUT_MARKDOWN: outMd,
        },
        encoding: "utf8",
      });

      assert.equal(fs.existsSync(canaryPath), false, "Shell metacharacters in INPUT_WASM_DIR must not execute");
      const parsedReport = JSON.parse(fs.readFileSync(outJson, "utf8")) as {
        kind: string;
        contracts: Array<{ name: string }>;
      };
      assert.equal(parsedReport.kind, "wasm-analysis");
      assert.equal(parsedReport.contracts.length, 1);
      assert.equal(parsedReport.contracts[0]?.name, "minimal");

      // Execute step 3: Compare against baseline report
      fs.copyFileSync(outJson, baselineJson);
      execFileSync("bash", ["-euo", "pipefail", "-c", runSteps[2]!.script], {
        cwd: tmpDir,
        env: {
          ...baseEnv,
          INPUT_BASELINE_REPORT: baselineJson,
          INPUT_OUTPUT_JSON: outJson,
          INPUT_MAX_REGRESSION_PCT: "10",
          INPUT_FAIL_ON_REGRESSION: "true",
        },
        encoding: "utf8",
      });

      assert.equal(fs.existsSync(canaryPath), false, "Shell metacharacters in INPUT_BASELINE_REPORT must not execute");
      const summary = fs.readFileSync(summaryFile, "utf8");
      assert.ok(summary.includes("minimal"), "Expected WASM report in GITHUB_STEP_SUMMARY");
      assert.ok(summary.includes("Regression Diff") || summary.includes("Delta"), "Expected diff summary in GITHUB_STEP_SUMMARY");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
