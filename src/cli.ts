#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { compareWasmReports } from "./diff/comparator.js";
import {
  formatDiffReport,
  formatRpcHealth,
  formatSimulationProfile,
  formatSnapshotReport,
  formatWasmReport,
} from "./format/reporter.js";
import { SorobanRpcClient } from "./rpc/client.js";
import { analyzeSnapshotTarget } from "./snapshot/analyzer.js";
import {
  DEFAULT_RPC_URLS,
  OutputFormat,
  SOROBAN_LIMITS,
  WasmAnalysisReport,
} from "./types.js";
import { analyzeWasmTarget } from "./wasm/analyzer.js";

const HELP_TEXT = `
soroban-gas-lens v0.1.0 — Soroban WASM, Footprint & RPC Resource Profiler

USAGE:
  soroban-gas-lens <command> [args] [options]

COMMANDS:
  analyze-wasm <file-or-dir>       Inspect compiled Soroban .wasm binaries, sections, exports & 64 KiB budget
  snapshot <file-or-dir>           Analyze Soroban test_snapshots/*.json ledger footprints & TTL health
  diff <baseline.json> <head.json> Compare two analyze-wasm JSON reports and detect regressions
  rpc-health                       Check Soroban RPC health, latest ledger & live fee stats
  simulate <tx-xdr>                Simulate a base64 transaction XDR via Soroban RPC and inspect cost
  limits                           Print Stellar Soroban protocol resource budget limits

OPTIONS:
  --format <table|json|markdown>   Output format (default: table)
  --out <path>                     Write output to file instead of stdout
  --max-wasm-bytes <bytes>         Max allowed WASM size (default: 65536)
  --max-regression-pct <percent>   Max allowed positive delta % for diff (default: 10)
  --fail-on-regression             Exit with code 1 if budget or regression threshold is exceeded
  --rpc-url <url>                  Soroban RPC URL (default: ${DEFAULT_RPC_URLS.testnet})
  -h, --help                       Show this help message
`.trim();

interface ParsedCli {
  command: string;
  positionals: string[];
  format: OutputFormat;
  out?: string;
  maxWasmBytes: number;
  maxRegressionPct: number;
  failOnRegression: boolean;
  rpcUrl: string;
  help: boolean;
}

export function parseCliArgs(argv: string[]): ParsedCli {
  const positionals: string[] = [];
  let format: OutputFormat = "table";
  let out: string | undefined;
  let maxWasmBytes: number = SOROBAN_LIMITS.MAX_WASM_BYTES;
  let maxRegressionPct = 10;
  let failOnRegression = false;
  let rpcUrl: string = DEFAULT_RPC_URLS.testnet;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (arg === "--format") {
      const val = argv[++i];
      if (val !== "table" && val !== "json" && val !== "markdown") {
        throw new Error(`Invalid --format "${val}". Expected: table | json | markdown`);
      }
      format = val;
    } else if (arg === "--out") {
      out = argv[++i];
      if (!out) throw new Error("--out requires a file path");
    } else if (arg === "--max-wasm-bytes") {
      maxWasmBytes = Number(argv[++i]);
      if (!Number.isFinite(maxWasmBytes) || maxWasmBytes <= 0) {
        throw new Error("--max-wasm-bytes must be a positive number");
      }
    } else if (arg === "--max-regression-pct") {
      maxRegressionPct = Number(argv[++i]);
      if (!Number.isFinite(maxRegressionPct) || maxRegressionPct < 0) {
        throw new Error("--max-regression-pct must be a non-negative number");
      }
    } else if (arg === "--fail-on-regression") {
      failOnRegression = true;
    } else if (arg === "--rpc-url") {
      rpcUrl = argv[++i] ?? "";
      if (!rpcUrl) throw new Error("--rpc-url requires a URL");
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      positionals.push(arg);
    }
  }

  const command = positionals.shift() ?? "";
  return {
    command,
    positionals,
    format,
    out,
    maxWasmBytes,
    maxRegressionPct,
    failOnRegression,
    rpcUrl,
    help,
  };
}

function emitOutput(content: string, outPath?: string): void {
  if (outPath) {
    const resolved = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, content + "\n", "utf8");
  } else {
    process.stdout.write(content + "\n");
  }
}

export async function runCli(argv: string[]): Promise<number> {
  const parsed = parseCliArgs(argv);

  if (parsed.help || !parsed.command) {
    process.stdout.write(HELP_TEXT + "\n");
    return 0;
  }

  switch (parsed.command) {
    case "analyze-wasm": {
      const target = parsed.positionals[0];
      if (!target) {
        throw new Error("analyze-wasm requires a <file-or-dir> path");
      }
      const report = analyzeWasmTarget(target, parsed.maxWasmBytes);
      emitOutput(formatWasmReport(report, parsed.format), parsed.out);
      if (parsed.failOnRegression && !report.summary.passed) {
        return 1;
      }
      return 0;
    }

    case "snapshot": {
      const target = parsed.positionals[0];
      if (!target) {
        throw new Error("snapshot requires a <file-or-dir> path");
      }
      const report = analyzeSnapshotTarget(target);
      emitOutput(formatSnapshotReport(report, parsed.format), parsed.out);
      return 0;
    }

    case "diff": {
      const [basePath, headPath] = parsed.positionals;
      if (!basePath || !headPath) {
        throw new Error("diff requires <baseline.json> and <head.json>");
      }
      const baseline = JSON.parse(
        fs.readFileSync(path.resolve(basePath), "utf8")
      ) as WasmAnalysisReport;
      const head = JSON.parse(
        fs.readFileSync(path.resolve(headPath), "utf8")
      ) as WasmAnalysisReport;
      const diff = compareWasmReports(baseline, head, {
        maxRegressionPct: parsed.maxRegressionPct,
        maxWasmBytes: parsed.maxWasmBytes,
      });
      emitOutput(formatDiffReport(diff, parsed.format), parsed.out);
      if (parsed.failOnRegression && !diff.passed) {
        return 1;
      }
      return 0;
    }

    case "rpc-health": {
      const client = new SorobanRpcClient(parsed.rpcUrl);
      const health = await client.getHealth();
      let fees = null;
      try {
        fees = await client.getFeeStats();
      } catch {
        // Older RPC nodes may omit getFeeStats; degrade gracefully
      }
      emitOutput(formatRpcHealth(parsed.rpcUrl, health, fees, parsed.format), parsed.out);
      return 0;
    }

    case "simulate": {
      const txXdr = parsed.positionals[0];
      if (!txXdr) {
        throw new Error("simulate requires a base64 <tx-xdr> argument");
      }
      const client = new SorobanRpcClient(parsed.rpcUrl);
      const profile = await client.simulateTransaction(txXdr);
      emitOutput(formatSimulationProfile(profile, parsed.format), parsed.out);
      return profile.error ? 1 : 0;
    }

    case "limits": {
      emitOutput(JSON.stringify(SOROBAN_LIMITS, null, 2), parsed.out);
      return 0;
    }

    default:
      throw new Error(`Unknown command "${parsed.command}". Run with --help for usage.`);
  }
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      process.stderr.write(`Error: ${message}\n`);
      process.exitCode = 1;
    });
}
