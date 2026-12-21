import fs from "node:fs";
import path from "node:path";

import {
  BudgetStatus,
  SOROBAN_LIMITS,
  SnapshotAnalysisReport,
  SnapshotMetrics,
} from "../types.js";

interface RawSnapshotEntry {
  entry?: {
    data?: {
      account?: unknown;
      contract_code?: unknown;
      contract_data?: {
        durability?: string;
        key?: unknown;
      };
    };
  };
  live_until?: number | null;
}

interface RawSnapshotFile {
  auth?: unknown[];
  events?: unknown[];
  ledger?: {
    protocol_version?: number;
    sequence_number?: number;
    min_persistent_entry_ttl?: number;
    ledger_entries?: RawSnapshotEntry[];
  };
}

function collectJsonFiles(target: string, acc: string[]): void {
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    if (target.endsWith(".json")) acc.push(target);
    return;
  }
  if (!stat.isDirectory()) return;

  for (const entry of fs.readdirSync(target).sort()) {
    if (entry === "node_modules" || entry === ".git" || entry === "target") continue;
    collectJsonFiles(path.join(target, entry), acc);
  }
}

export function analyzeSnapshotFile(filePath: string): SnapshotMetrics {
  const rawText = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(rawText) as RawSnapshotFile;

  if (!parsed.ledger || !Array.isArray(parsed.ledger.ledger_entries)) {
    throw new Error(`File does not match Soroban test_snapshot JSON schema: ${filePath}`);
  }

  const protocolVersion = parsed.ledger.protocol_version ?? 0;
  const ledgerSequence = parsed.ledger.sequence_number ?? 0;
  const minPersistentTtl = parsed.ledger.min_persistent_entry_ttl ?? 120_960;
  const entries = parsed.ledger.ledger_entries;

  let accountEntries = 0;
  let contractCodeEntries = 0;
  let instanceEntries = 0;
  let persistentEntries = 0;
  let temporaryEntries = 0;

  let minRemainingTtl: number | null = null;
  let maxRemainingTtl: number | null = null;

  for (const item of entries) {
    const data = item.entry?.data;
    if (!data) continue;

    if (data.account !== undefined) {
      accountEntries++;
    } else if (data.contract_code !== undefined) {
      contractCodeEntries++;
    } else if (data.contract_data !== undefined) {
      const cd = data.contract_data;
      if (cd.key === "ledger_key_contract_instance") {
        instanceEntries++;
      } else if (cd.durability === "temporary") {
        temporaryEntries++;
      } else {
        persistentEntries++;
      }
    }

    if (typeof item.live_until === "number") {
      const remaining = Math.max(0, item.live_until - ledgerSequence);
      if (minRemainingTtl === null || remaining < minRemainingTtl) {
        minRemainingTtl = remaining;
      }
      if (maxRemainingTtl === null || remaining > maxRemainingTtl) {
        maxRemainingTtl = remaining;
      }
    }
  }

  const authInvocations = Array.isArray(parsed.auth)
    ? parsed.auth.filter((a) => Array.isArray(a) && a.length > 0).length
    : 0;
  const eventCount = Array.isArray(parsed.events) ? parsed.events.length : 0;
  const totalEntries = entries.length;
  const warnings: string[] = [];

  let footprintStatus: BudgetStatus = "ok";
  if (totalEntries > SOROBAN_LIMITS.MAX_READ_ENTRIES) {
    footprintStatus = "exceeded";
    warnings.push(
      `Total ledger entries (${totalEntries}) exceeds single-tx read footprint limit (${SOROBAN_LIMITS.MAX_READ_ENTRIES}).`
    );
  } else if (totalEntries >= Math.floor(SOROBAN_LIMITS.MAX_READ_ENTRIES * 0.75)) {
    footprintStatus = "warn";
    warnings.push(
      `Total ledger entries (${totalEntries}) is >= 75% of single-tx read footprint limit.`
    );
  }

  if (minRemainingTtl !== null && minRemainingTtl < minPersistentTtl) {
    warnings.push(
      `Lowest entry remaining TTL (${minRemainingTtl} ledgers) is below min_persistent_entry_ttl (${minPersistentTtl}).`
    );
  }

  return {
    name: path.basename(filePath, ".json"),
    filePath,
    protocolVersion,
    ledgerSequence,
    authInvocations,
    eventCount,
    totalEntries,
    accountEntries,
    contractCodeEntries,
    instanceEntries,
    persistentEntries,
    temporaryEntries,
    estimatedJsonBytes: Buffer.byteLength(rawText, "utf8"),
    minRemainingTtl,
    maxRemainingTtl,
    footprintStatus,
    warnings,
  };
}

export function analyzeSnapshotTarget(targetPath: string): SnapshotAnalysisReport {
  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Snapshot target path does not exist: ${resolved}`);
  }

  const files: string[] = [];
  collectJsonFiles(resolved, files);

  const snapshots: SnapshotMetrics[] = [];
  for (const file of files) {
    try {
      snapshots.push(analyzeSnapshotFile(file));
    } catch {
      // Skip non-snapshot JSON files when scanning a project directory
      if (fs.statSync(resolved).isFile()) {
        throw new Error(`Invalid Soroban snapshot file: ${file}`);
      }
    }
  }

  if (snapshots.length === 0) {
    throw new Error(`No Soroban test_snapshot JSON files found at ${resolved}`);
  }

  const maxEntries = Math.max(...snapshots.map((s) => s.totalEntries));
  const maxAuthInvocations = Math.max(...snapshots.map((s) => s.authInvocations));
  const totalWarnings = snapshots.reduce((sum, s) => sum + s.warnings.length, 0);

  return {
    kind: "snapshot-analysis",
    generatedAt: new Date().toISOString(),
    snapshots,
    summary: {
      snapshotCount: snapshots.length,
      maxEntries,
      maxAuthInvocations,
      totalWarnings,
    },
  };
}
