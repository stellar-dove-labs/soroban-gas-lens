# Soroban Gas Lens

[![CI](https://github.com/stellar-dove-labs/soroban-gas-lens/actions/workflows/ci.yml/badge.svg)](https://github.com/stellar-dove-labs/soroban-gas-lens/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A fast, zero-runtime-dependency **Stellar Soroban resource profiler CLI, TypeScript library, and GitHub Action** built by [Stellar Dove Labs](https://github.com/stellar-dove-labs).

Inspect compiled Soroban `.wasm` binaries, `soroban-sdk` `test_snapshots/*.json` ledger footprints & TTL health, live Soroban RPC transaction simulations, and automated PR resource regressions—before hitting Soroban's 64 KiB WASM or 100M CPU transaction limits.

---

## Features

- **Pure-TS Soroban WASM Analyzer (`analyze-wasm`):** Parses WebAssembly sections, exported entrypoints, linear memory pages, SHA-256 hashes, `contractenvmetav0` protocol version, `contractspecv0` spec bytes, and 64 KiB budget utilization without executing untrusted bytecode.
- **Snapshot Footprint & TTL Inspector (`snapshot`):** Scans `soroban-sdk` `test_snapshots/*.json` files to classify Account, Instance, Persistent, Temporary, and Contract Code entries, auth invocation counts, and remaining TTL warnings.
- **Soroban RPC Simulator & Fee Stats (`rpc-health`, `simulate`):** Calls `getHealth`, `getFeeStats`, and `simulateTransaction` against Testnet, Futurenet, Mainnet, or local Quickstart RPC endpoints to inspect CPU instructions, memory bytes, restore preambles, and stroop/XLM fees.
- **PR Regression Diff Engine (`diff`):** Compares baseline vs. head JSON reports, computes byte and percentage deltas, enforces configurable regression ceilings (`--max-regression-pct`, `--fail-on-regression`), and outputs **Table**, **JSON**, or **GitHub Markdown** summaries.
- **Drop-In GitHub Action (`action.yml`):** Automatically profiles contracts on every PR and writes a Markdown resource diff into `$GITHUB_STEP_SUMMARY`.

---

## Quickstart

### Install & Build
```bash
npm install
npm run build
npm test
```

### CLI Commands

```bash
# 1. Analyze compiled Soroban WASM contracts
node dist/src/cli.js analyze-wasm ./target/wasm32v1-none/release

# Export JSON report for CI baseline diffing
node dist/src/cli.js analyze-wasm ./target/wasm32v1-none/release --format json --out baseline.json

# 2. Analyze Soroban test_snapshots footprint & TTL health
node dist/src/cli.js snapshot ./contracts

# 3. Diff baseline vs. PR head and fail on > 10% size regression
node dist/src/cli.js diff baseline.json head.json --max-regression-pct 10 --format markdown --fail-on-regression

# 4. Check live Stellar Testnet Soroban RPC health & median inclusion fees
node dist/src/cli.js rpc-health --rpc-url https://soroban-testnet.stellar.org

# 5. Simulate a base64 transaction XDR against Soroban RPC
node dist/src/cli.js simulate "<BASE64_TX_XDR>" --rpc-url https://soroban-testnet.stellar.org

# 6. Print Soroban network resource budget limits
node dist/src/cli.js limits
```

See the [CLI reference](docs/CLI_REFERENCE.md) for every command, flag, default value, and exit code.

---

## Use as a GitHub Action

Add this step to your Soroban smart contract workflow after `stellar contract build`:

```yaml
- name: Profile Soroban WASM Budget
  uses: stellar-dove-labs/soroban-gas-lens@main
  with:
    wasm-dir: target/wasm32v1-none/release
    max-wasm-bytes: "65536"
    max-regression-pct: "10"
    fail-on-regression: "true"
```

---

## Programmatic TypeScript API

```ts
import {
  analyzeWasmTarget,
  analyzeSnapshotTarget,
  compareWasmReports,
  SorobanRpcClient,
} from "@stellar-dove-labs/soroban-gas-lens";

const wasmReport = analyzeWasmTarget("./target/wasm32v1-none/release");
const snapshotReport = analyzeSnapshotTarget("./contracts");
const rpc = new SorobanRpcClient("https://soroban-testnet.stellar.org");
const health = await rpc.getHealth();
```

---

## Contributing & Drips Wave

We welcome open-source contributors, including participants in the **Stellar Wave Program on Drips Wave** ([drips.network/wave](https://www.drips.network/wave))!

- Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
- Browse open issues labeled by complexity (**Trivial**, **Medium**, **High**) to get started.

---

## License

Licensed under the [MIT License](LICENSE).
