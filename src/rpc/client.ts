import {
  DEFAULT_RPC_URLS,
  RpcFeeStatsResult,
  RpcHealthResult,
  SOROBAN_LIMITS,
  SimulationProfile,
} from "../types.js";

interface JsonRpcResponse<T> {
  jsonrpc: string;
  id: number | string;
  result?: T;
  error?: {
    code: number;
    message: string;
  };
}

interface RawSimulateTransactionResult {
  latestLedger?: number;
  minResourceFee?: string;
  error?: string;
  cost?: {
    cpuInsns?: string;
    memBytes?: string;
  };
  transactionData?: string;
  restorePreamble?: {
    minResourceFee?: string;
    transactionData?: string;
  };
  footprint?: {
    readOnly?: string[];
    readWrite?: string[];
  };
}

export type FetchLike = typeof fetch;

export function stroopsToXlm(stroops: number): string {
  return (stroops / SOROBAN_LIMITS.STROOPS_PER_XLM).toFixed(7);
}

export class SorobanRpcClient {
  private nextId = 1;

  constructor(
    public readonly rpcUrl: string = DEFAULT_RPC_URLS.testnet,
    private readonly fetchImpl: FetchLike = fetch
  ) {}

  private async call<T>(method: string, params?: Record<string, unknown>): Promise<T> {
    const body = JSON.stringify({
      jsonrpc: "2.0",
      id: this.nextId++,
      method,
      ...(params ? { params } : {}),
    });

    const response = await this.fetchImpl(this.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });

    if (!response.ok) {
      throw new Error(`Soroban RPC HTTP ${response.status} from ${this.rpcUrl}`);
    }

    const payload = (await response.json()) as JsonRpcResponse<T>;
    if (payload.error) {
      throw new Error(
        `Soroban RPC error (${payload.error.code}): ${payload.error.message}`
      );
    }
    if (payload.result === undefined) {
      throw new Error(`Soroban RPC returned empty result for ${method}`);
    }
    return payload.result;
  }

  async getHealth(): Promise<RpcHealthResult> {
    return this.call<RpcHealthResult>("getHealth");
  }

  async getFeeStats(): Promise<RpcFeeStatsResult> {
    return this.call<RpcFeeStatsResult>("getFeeStats");
  }

  async simulateTransaction(txXdr: string): Promise<SimulationProfile> {
    const raw = await this.call<RawSimulateTransactionResult>("simulateTransaction", {
      transaction: txXdr,
    });

    const minResourceFeeStroops = raw.minResourceFee ? Number(raw.minResourceFee) : 0;
    const cpuInsns = raw.cost?.cpuInsns ? Number(raw.cost.cpuInsns) : null;
    const memBytes = raw.cost?.memBytes ? Number(raw.cost.memBytes) : null;

    const cpuLimitPct =
      cpuInsns !== null
        ? Number(((cpuInsns / SOROBAN_LIMITS.MAX_TX_CPU_INSNS) * 100).toFixed(2))
        : null;
    const memLimitPct =
      memBytes !== null
        ? Number(((memBytes / SOROBAN_LIMITS.MAX_TX_MEM_BYTES) * 100).toFixed(2))
        : null;

    const readOnlyEntries = raw.footprint?.readOnly?.length ?? 0;
    const readWriteEntries = raw.footprint?.readWrite?.length ?? 0;
    const requiresRestore = Boolean(raw.restorePreamble);
    const restoreMinResourceFeeStroops = raw.restorePreamble?.minResourceFee
      ? Number(raw.restorePreamble.minResourceFee)
      : null;

    const warnings: string[] = [];
    if (raw.error) {
      warnings.push(`Simulation error: ${raw.error}`);
    }
    if (cpuLimitPct !== null && cpuLimitPct >= 75) {
      warnings.push(
        `CPU usage (${cpuLimitPct}% of tx limit) is high—consider reducing loop or allocation cost.`
      );
    }
    if (memLimitPct !== null && memLimitPct >= 75) {
      warnings.push(`Memory usage (${memLimitPct}% of tx limit) is high.`);
    }
    if (requiresRestore) {
      warnings.push(
        `Archived state detected—restore transaction required (${restoreMinResourceFeeStroops ?? 0} stroops).`
      );
    }

    return {
      rpcUrl: this.rpcUrl,
      latestLedger: raw.latestLedger ?? 0,
      minResourceFeeStroops,
      minResourceFeeXlm: stroopsToXlm(minResourceFeeStroops),
      cpuInsns,
      cpuLimitPct,
      memBytes,
      memLimitPct,
      readOnlyEntries,
      readWriteEntries,
      requiresRestore,
      restoreMinResourceFeeStroops,
      ...(raw.error ? { error: raw.error } : {}),
      warnings,
    };
  }
}
