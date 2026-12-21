import {
  OutputFormat,
  RpcFeeStatsResult,
  RpcHealthResult,
  SimulationProfile,
  SnapshotAnalysisReport,
  WasmAnalysisReport,
  WasmDiffReport,
} from "../types.js";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB (${bytes} B)`;
}

function statusIcon(status: string): string {
  switch (status) {
    case "ok":
    case "improved":
    case "unchanged":
    case "added":
      return "✅";
    case "warn":
    case "increased":
      return "⚠️";
    case "exceeded":
    case "regressed":
      return "❌";
    case "removed":
      return "🗑️";
    default:
      return "•";
  }
}

function pad(str: string, width: number): string {
  return str.length >= width ? str : str + " ".repeat(width - str.length);
}

function renderAsciiTable(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length))
  );
  const sep = widths.map((w) => "-".repeat(w)).join("-+-");
  const headerLine = headers.map((h, i) => pad(h, widths[i]!)).join(" | ");
  const bodyLines = rows.map((r) =>
    r.map((cell, i) => pad(cell, widths[i]!)).join(" | ")
  );
  return [headerLine, sep, ...bodyLines].join("\n");
}

export function formatWasmReport(
  report: WasmAnalysisReport,
  format: OutputFormat
): string {
  if (format === "json") {
    return JSON.stringify(report, null, 2);
  }

  if (format === "markdown") {
    const lines: string[] = [
      `## Soroban Gas Lens — WASM Resource Report`,
      ``,
      `| Contract | Size | Limit % | Code | Spec | Exports | Protocol | Status |`,
      `|---|---:|---:|---:|---:|---:|---:|---|`,
    ];
    for (const c of report.contracts) {
      const proto = c.sorobanEnvMeta ? `v${c.sorobanEnvMeta.protocolVersion}` : "n/a";
      lines.push(
        `| \`${c.name}\` | ${formatBytes(c.sizeBytes)} | ${c.wasmLimitPct}% | ${c.codeBytes} B | ${c.specBytes} B | ${c.exportedFunctions.length} | ${proto} | ${statusIcon(c.status)} ${c.status} |`
      );
    }
    const allWarnings = report.contracts.flatMap((c) =>
      c.warnings.map((w) => `- **${c.name}**: ${w}`)
    );
    if (allWarnings.length > 0) {
      lines.push("", "### Warnings", ...allWarnings);
    }
    return lines.join("\n");
  }

  const headers = [
    "Contract",
    "Size",
    "Limit%",
    "Code B",
    "Spec B",
    "Exports",
    "Proto",
    "Status",
  ];
  const rows = report.contracts.map((c) => [
    c.name,
    formatBytes(c.sizeBytes),
    `${c.wasmLimitPct}%`,
    String(c.codeBytes),
    String(c.specBytes),
    String(c.exportedFunctions.length),
    c.sorobanEnvMeta ? `v${c.sorobanEnvMeta.protocolVersion}` : "n/a",
    `${statusIcon(c.status)} ${c.status}`,
  ]);

  const out = [renderAsciiTable(headers, rows)];
  for (const c of report.contracts) {
    if (c.warnings.length > 0) {
      for (const w of c.warnings) {
        out.push(`  [warn] ${c.name}: ${w}`);
      }
    }
  }
  return out.join("\n");
}

export function formatSnapshotReport(
  report: SnapshotAnalysisReport,
  format: OutputFormat
): string {
  if (format === "json") {
    return JSON.stringify(report, null, 2);
  }

  if (format === "markdown") {
    const lines: string[] = [
      `## Soroban Gas Lens — Ledger Footprint & TTL Report`,
      ``,
      `| Snapshot | Entries | Inst | Pers | Temp | Auth Calls | Min TTL | Status |`,
      `|---|---:|---:|---:|---:|---:|---:|---|`,
    ];
    for (const s of report.snapshots) {
      lines.push(
        `| \`${s.name}\` | ${s.totalEntries} | ${s.instanceEntries} | ${s.persistentEntries} | ${s.temporaryEntries} | ${s.authInvocations} | ${s.minRemainingTtl ?? "n/a"} | ${statusIcon(s.footprintStatus)} ${s.footprintStatus} |`
      );
    }
    return lines.join("\n");
  }

  const headers = [
    "Snapshot",
    "Entries",
    "Inst",
    "Pers",
    "Temp",
    "Auth",
    "MinTTL",
    "Status",
  ];
  const rows = report.snapshots.map((s) => [
    s.name,
    String(s.totalEntries),
    String(s.instanceEntries),
    String(s.persistentEntries),
    String(s.temporaryEntries),
    String(s.authInvocations),
    s.minRemainingTtl !== null ? String(s.minRemainingTtl) : "n/a",
    `${statusIcon(s.footprintStatus)} ${s.footprintStatus}`,
  ]);
  return renderAsciiTable(headers, rows);
}

export function formatDiffReport(
  report: WasmDiffReport,
  format: OutputFormat
): string {
  if (format === "json") {
    return JSON.stringify(report, null, 2);
  }

  const formatDelta = (delta: number, pct: number | null): string => {
    const sign = delta > 0 ? "+" : "";
    const pctStr = pct !== null ? ` (${pct > 0 ? "+" : ""}${pct}%)` : "";
    return `${sign}${delta} B${pctStr}`;
  };

  if (format === "markdown") {
    const lines: string[] = [
      `## Soroban Gas Lens — PR Resource Diff`,
      ``,
      `**Result:** ${report.passed ? "✅ Passed" : "❌ Regression detected"} (max delta: +${report.maxRegressionPct}%, max size: ${report.maxWasmBytes} B)`,
      ``,
      `| Contract | Baseline | Current | Delta | Exports | Status |`,
      `|---|---:|---:|---:|---:|---|`,
    ];
    for (const e of report.entries) {
      lines.push(
        `| \`${e.name}\` | ${e.baselineBytes !== null ? `${e.baselineBytes} B` : "—"} | ${e.currentBytes !== null ? `${e.currentBytes} B` : "—"} | ${formatDelta(e.deltaBytes, e.deltaPct)} | ${e.baselineFunctions ?? "—"} → ${e.currentFunctions ?? "—"} | ${statusIcon(e.status)} ${e.status} |`
      );
    }
    if (report.regressions.length > 0) {
      lines.push("", "### Regressions", ...report.regressions.map((r) => `- ❌ ${r}`));
    }
    return lines.join("\n");
  }

  const headers = ["Contract", "Baseline", "Current", "Delta", "Status"];
  const rows = report.entries.map((e) => [
    e.name,
    e.baselineBytes !== null ? `${e.baselineBytes} B` : "-",
    e.currentBytes !== null ? `${e.currentBytes} B` : "-",
    formatDelta(e.deltaBytes, e.deltaPct),
    `${statusIcon(e.status)} ${e.status}`,
  ]);
  const out = [renderAsciiTable(headers, rows)];
  if (report.regressions.length > 0) {
    out.push("\nRegressions:");
    for (const r of report.regressions) out.push(`  - ${r}`);
  }
  return out.join("\n");
}

export function formatRpcHealth(
  rpcUrl: string,
  health: RpcHealthResult,
  fees: RpcFeeStatsResult | null,
  format: OutputFormat
): string {
  if (format === "json") {
    return JSON.stringify({ rpcUrl, health, fees }, null, 2);
  }
  const rows = [
    ["RPC Endpoint", rpcUrl],
    ["Status", health.status],
    ["Latest Ledger", String(health.latestLedger)],
    ["Oldest Ledger", String(health.oldestLedger)],
    ["Retention Window", `${health.ledgerRetentionWindow} ledgers`],
  ];
  if (fees) {
    rows.push(
      ["Soroban Fee (median)", `${fees.sorobanInclusionFee.median} stroops`],
      ["Soroban Fee (p90)", `${fees.sorobanInclusionFee.p90} stroops`]
    );
  }
  return renderAsciiTable(["Metric", "Value"], rows);
}

export function formatSimulationProfile(
  profile: SimulationProfile,
  format: OutputFormat
): string {
  if (format === "json") {
    return JSON.stringify(profile, null, 2);
  }
  const rows = [
    ["RPC Endpoint", profile.rpcUrl],
    ["Latest Ledger", String(profile.latestLedger)],
    [
      "Min Resource Fee",
      `${profile.minResourceFeeStroops} stroops (${profile.minResourceFeeXlm} XLM)`,
    ],
    [
      "CPU Instructions",
      profile.cpuInsns !== null
        ? `${profile.cpuInsns.toLocaleString("en-US")} (${profile.cpuLimitPct}%)`
        : "n/a",
    ],
    [
      "Memory Bytes",
      profile.memBytes !== null
        ? `${profile.memBytes.toLocaleString("en-US")} B (${profile.memLimitPct}%)`
        : "n/a",
    ],
    ["Footprint Read-Only", String(profile.readOnlyEntries)],
    ["Footprint Read-Write", String(profile.readWriteEntries)],
    ["Requires Restore", profile.requiresRestore ? "Yes" : "No"],
  ];
  const out = [renderAsciiTable(["Metric", "Value"], rows)];
  for (const w of profile.warnings) {
    out.push(`  [warn] ${w}`);
  }
  return out.join("\n");
}
