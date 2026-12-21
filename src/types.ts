/**
 * Soroban Protocol Network Resource Limits & Constants.
 * Reference values for Stellar Soroban smart contract execution budgets.
 */
export const SOROBAN_LIMITS = {
  /** Maximum compiled contract WASM bytecode size (64 KiB). */
  MAX_WASM_BYTES: 65_536,
  /** Warning threshold for WASM bytecode size (75% of limit). */
  WARN_WASM_BYTES: 49_152,
  /** Maximum CPU instructions per single transaction. */
  MAX_TX_CPU_INSNS: 100_000_000,
  /** Maximum linear memory bytes per single transaction (40 MiB). */
  MAX_TX_MEM_BYTES: 41_943_040,
  /** Maximum ledger read entries per transaction footprint. */
  MAX_READ_ENTRIES: 40,
  /** Maximum ledger write entries per transaction footprint. */
  MAX_WRITE_ENTRIES: 25,
  /** Maximum ledger read bytes per transaction. */
  MAX_READ_BYTES: 200_000,
  /** Maximum ledger write bytes per transaction. */
  MAX_WRITE_BYTES: 65_536,
  /** 1 XLM = 10,000,000 stroops. */
  STROOPS_PER_XLM: 10_000_000,
} as const;

export const DEFAULT_RPC_URLS = {
  testnet: "https://soroban-testnet.stellar.org",
  futurenet: "https://rpc-futurenet.stellar.org",
  local: "http://localhost:8000/soroban/rpc",
} as const;

export type BudgetStatus = "ok" | "warn" | "exceeded";
export type OutputFormat = "table" | "json" | "markdown";

export interface WasmSectionInfo {
  id: number;
  name: string;
  customName?: string;
  sizeBytes: number;
}

export interface WasmExportInfo {
  name: string;
  kind: "func" | "table" | "memory" | "global" | "unknown";
  index: number;
}

export interface SorobanEnvMeta {
  protocolVersion: number;
  preReleaseVersion: number;
}

export interface WasmContractMetrics {
  name: string;
  filePath: string;
  sizeBytes: number;
  sha256: string;
  wasmLimitPct: number;
  status: BudgetStatus;
  functionCount: number;
  codeBytes: number;
  dataBytes: number;
  customSectionBytes: number;
  specBytes: number;
  initialMemoryPages: number;
  maxMemoryPages: number | null;
  exportedFunctions: string[];
  exports: WasmExportInfo[];
  sections: WasmSectionInfo[];
  sorobanEnvMeta: SorobanEnvMeta | null;
  hasContractSpec: boolean;
  hasContractMeta: boolean;
  warnings: string[];
}

export interface WasmAnalysisReport {
  kind: "wasm-analysis";
  generatedAt: string;
  maxWasmBytes: number;
  contracts: WasmContractMetrics[];
  summary: {
    contractCount: number;
    totalBytes: number;
    largestContract: string | null;
    largestBytes: number;
    passed: boolean;
  };
}

export interface SnapshotMetrics {
  name: string;
  filePath: string;
  protocolVersion: number;
  ledgerSequence: number;
  authInvocations: number;
  eventCount: number;
  totalEntries: number;
  accountEntries: number;
  contractCodeEntries: number;
  instanceEntries: number;
  persistentEntries: number;
  temporaryEntries: number;
  estimatedJsonBytes: number;
  minRemainingTtl: number | null;
  maxRemainingTtl: number | null;
  footprintStatus: BudgetStatus;
  warnings: string[];
}

export interface SnapshotAnalysisReport {
  kind: "snapshot-analysis";
  generatedAt: string;
  snapshots: SnapshotMetrics[];
  summary: {
    snapshotCount: number;
    maxEntries: number;
    maxAuthInvocations: number;
    totalWarnings: number;
  };
}

export interface RpcHealthResult {
  status: string;
  latestLedger: number;
  oldestLedger: number;
  ledgerRetentionWindow: number;
}

export interface RpcFeeStatsResult {
  latestLedger: number;
  sorobanInclusionFee: {
    min: string;
    median: string;
    p90: string;
    max: string;
  };
  inclusionFee: {
    min: string;
    median: string;
    p90: string;
    max: string;
  };
}

export interface SimulationProfile {
  rpcUrl: string;
  latestLedger: number;
  minResourceFeeStroops: number;
  minResourceFeeXlm: string;
  cpuInsns: number | null;
  cpuLimitPct: number | null;
  memBytes: number | null;
  memLimitPct: number | null;
  readOnlyEntries: number;
  readWriteEntries: number;
  requiresRestore: boolean;
  restoreMinResourceFeeStroops: number | null;
  error?: string;
  warnings: string[];
}

export interface ContractDiffEntry {
  name: string;
  baselineBytes: number | null;
  currentBytes: number | null;
  deltaBytes: number;
  deltaPct: number | null;
  baselineFunctions: number | null;
  currentFunctions: number | null;
  status: "improved" | "unchanged" | "increased" | "regressed" | "added" | "removed";
}

export interface WasmDiffReport {
  kind: "wasm-diff";
  generatedAt: string;
  maxRegressionPct: number;
  maxWasmBytes: number;
  entries: ContractDiffEntry[];
  regressions: string[];
  passed: boolean;
}
