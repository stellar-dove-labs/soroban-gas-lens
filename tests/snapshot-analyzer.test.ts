import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { analyzeSnapshotFile, analyzeSnapshotTarget } from "../src/snapshot/analyzer.js";

function createTempSnapshotDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gas-lens-snap-"));
  const sample = {
    auth: [[["GADDR", { function: {} }]], [], [["CADDR", { function: {} }]]],
    events: [{ id: 1 }],
    ledger: {
      protocol_version: 25,
      sequence_number: 1000,
      min_persistent_entry_ttl: 120_960,
      ledger_entries: [
        { entry: { data: { account: {} } }, live_until: null },
        {
          entry: {
            data: {
              contract_data: {
                durability: "persistent",
                key: "ledger_key_contract_instance",
              },
            },
          },
          live_until: 518_400,
        },
        {
          entry: {
            data: {
              contract_data: { durability: "persistent", key: { vec: ["Stream", 1] } },
            },
          },
          live_until: 1_036_800,
        },
        {
          entry: {
            data: {
              contract_data: { durability: "temporary", key: { symbol: "Nonce" } },
            },
          },
          live_until: 50_000,
        },
        { entry: { data: { contract_code: { hash: "abc" } } }, live_until: 518_400 },
      ],
    },
  };

  fs.writeFileSync(
    path.join(dir, "test_sample.1.json"),
    JSON.stringify(sample, null, 2),
    "utf8"
  );
  return dir;
}

describe("analyzeSnapshotTarget", () => {
  it("classifies account, instance, persistent, temporary, and code entries", () => {
    const dir = createTempSnapshotDir();
    try {
      const report = analyzeSnapshotTarget(dir);
      assert.equal(report.summary.snapshotCount, 1);
      const snap = report.snapshots[0]!;
      assert.equal(snap.protocolVersion, 25);
      assert.equal(snap.authInvocations, 2);
      assert.equal(snap.eventCount, 1);
      assert.equal(snap.totalEntries, 5);
      assert.equal(snap.accountEntries, 1);
      assert.equal(snap.instanceEntries, 1);
      assert.equal(snap.persistentEntries, 1);
      assert.equal(snap.temporaryEntries, 1);
      assert.equal(snap.contractCodeEntries, 1);
      assert.equal(snap.minRemainingTtl, 49_000);
      assert.equal(snap.footprintStatus, "ok");
      // 49,000 < 120,960 triggers low TTL warning
      assert.equal(snap.warnings.length, 1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("throws when analyzing a non-snapshot JSON file directly", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gas-lens-bad-"));
    const badPath = path.join(dir, "package.json");
    fs.writeFileSync(badPath, JSON.stringify({ name: "not-a-snapshot" }), "utf8");
    try {
      assert.throws(() => analyzeSnapshotFile(badPath), /does not match Soroban/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
