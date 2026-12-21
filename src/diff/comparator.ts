import {
  ContractDiffEntry,
  SOROBAN_LIMITS,
  WasmAnalysisReport,
  WasmDiffReport,
} from "../types.js";

export interface DiffThresholds {
  maxRegressionPct?: number;
  maxWasmBytes?: number;
}

/**
 * Compares two `WasmAnalysisReport` snapshots (baseline vs. current head)
 * and evaluates size/budget regressions for CI gating.
 */
export function compareWasmReports(
  baseline: WasmAnalysisReport,
  current: WasmAnalysisReport,
  thresholds: DiffThresholds = {}
): WasmDiffReport {
  const maxRegressionPct = thresholds.maxRegressionPct ?? 10;
  const maxWasmBytes = thresholds.maxWasmBytes ?? SOROBAN_LIMITS.MAX_WASM_BYTES;

  const baseMap = new Map(baseline.contracts.map((c) => [c.name, c]));
  const currMap = new Map(current.contracts.map((c) => [c.name, c]));
  const allNames = [...new Set([...baseMap.keys(), ...currMap.keys()])].sort();

  const entries: ContractDiffEntry[] = [];
  const regressions: string[] = [];

  for (const name of allNames) {
    const base = baseMap.get(name);
    const curr = currMap.get(name);

    if (base && curr) {
      const deltaBytes = curr.sizeBytes - base.sizeBytes;
      const deltaPct =
        base.sizeBytes > 0
          ? Number(((deltaBytes / base.sizeBytes) * 100).toFixed(2))
          : null;

      let status: ContractDiffEntry["status"] = "unchanged";
      if (curr.sizeBytes > maxWasmBytes) {
        status = "regressed";
        regressions.push(
          `${name}: WASM size ${curr.sizeBytes} bytes exceeds max limit ${maxWasmBytes} bytes.`
        );
      } else if (deltaPct !== null && deltaPct > maxRegressionPct) {
        status = "regressed";
        regressions.push(
          `${name}: WASM size grew by +${deltaPct}% (+${deltaBytes} bytes), exceeding +${maxRegressionPct}% threshold.`
        );
      } else if (deltaBytes > 0) {
        status = "increased";
      } else if (deltaBytes < 0) {
        status = "improved";
      }

      entries.push({
        name,
        baselineBytes: base.sizeBytes,
        currentBytes: curr.sizeBytes,
        deltaBytes,
        deltaPct,
        baselineFunctions: base.exportedFunctions.length,
        currentFunctions: curr.exportedFunctions.length,
        status,
      });
    } else if (!base && curr) {
      const exceeded = curr.sizeBytes > maxWasmBytes;
      if (exceeded) {
        regressions.push(
          `${name} (new): WASM size ${curr.sizeBytes} bytes exceeds max limit ${maxWasmBytes} bytes.`
        );
      }
      entries.push({
        name,
        baselineBytes: null,
        currentBytes: curr.sizeBytes,
        deltaBytes: curr.sizeBytes,
        deltaPct: null,
        baselineFunctions: null,
        currentFunctions: curr.exportedFunctions.length,
        status: exceeded ? "regressed" : "added",
      });
    } else if (base && !curr) {
      entries.push({
        name,
        baselineBytes: base.sizeBytes,
        currentBytes: null,
        deltaBytes: -base.sizeBytes,
        deltaPct: -100,
        baselineFunctions: base.exportedFunctions.length,
        currentFunctions: null,
        status: "removed",
      });
    }
  }

  return {
    kind: "wasm-diff",
    generatedAt: new Date().toISOString(),
    maxRegressionPct,
    maxWasmBytes,
    entries,
    regressions,
    passed: regressions.length === 0,
  };
}
