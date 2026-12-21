import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FetchLike, SorobanRpcClient, stroopsToXlm } from "../src/rpc/client.js";

function mockFetch(payload: unknown, status = 200): FetchLike {
  return (async () =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => payload,
    }) as Response) as FetchLike;
}

describe("SorobanRpcClient", () => {
  it("converts stroops to 7-decimal XLM strings", () => {
    assert.equal(stroopsToXlm(10_000_000), "1.0000000");
    assert.equal(stroopsToXlm(125_430), "0.0125430");
  });

  it("parses simulateTransaction CPU, memory, fees, and restore warnings", async () => {
    const client = new SorobanRpcClient(
      "https://mock-rpc.local",
      mockFetch({
        jsonrpc: "2.0",
        id: 1,
        result: {
          latestLedger: 512_345,
          minResourceFee: "245000",
          cost: {
            cpuInsns: "82000000",
            memBytes: "10485760",
          },
          footprint: {
            readOnly: ["k1", "k2"],
            readWrite: ["k3"],
          },
          restorePreamble: {
            minResourceFee: "50000",
          },
        },
      })
    );

    const profile = await client.simulateTransaction("AAAA...");
    assert.equal(profile.latestLedger, 512_345);
    assert.equal(profile.minResourceFeeStroops, 245_000);
    assert.equal(profile.minResourceFeeXlm, "0.0245000");
    assert.equal(profile.cpuInsns, 82_000_000);
    assert.equal(profile.cpuLimitPct, 82);
    assert.equal(profile.readOnlyEntries, 2);
    assert.equal(profile.readWriteEntries, 1);
    assert.equal(profile.requiresRestore, true);
    assert.equal(profile.restoreMinResourceFeeStroops, 50_000);
    // High CPU (>=75%) + archived restore warning
    assert.equal(profile.warnings.length, 2);
  });

  it("surfaces JSON-RPC and HTTP errors clearly", async () => {
    const httpErrClient = new SorobanRpcClient("https://mock-rpc.local", mockFetch({}, 503));
    await assert.rejects(() => httpErrClient.getHealth(), /HTTP 503/);

    const rpcErrClient = new SorobanRpcClient(
      "https://mock-rpc.local",
      mockFetch({ jsonrpc: "2.0", id: 1, error: { code: -32600, message: "Invalid Request" } })
    );
    await assert.rejects(() => rpcErrClient.getHealth(), /-32600/);
  });
});
