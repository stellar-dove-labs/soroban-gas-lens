# Architecture — `soroban-gas-lens`

`soroban-gas-lens` is a zero-runtime-dependency TypeScript CLI, library, and composite GitHub Action for profiling Stellar Soroban smart contracts across three complementary layers:

1. **Static WASM Binary Analysis (`src/wasm/analyzer.ts`)** — Inspects compiled `.wasm` binaries without executing untrusted code.
2. **Test Snapshot Footprint & TTL Analysis (`src/snapshot/analyzer.ts`)** — Inspects `soroban-sdk` `test_snapshots/*.json` files to reveal storage footprints and archival TTL health.
3. **Live Soroban RPC Simulation & Fee Analysis (`src/rpc/client.ts`)** — Queries Soroban JSON-RPC 2.0 (`getHealth`, `getFeeStats`, `simulateTransaction`) for real CPU, memory, restore preamble, and XLM resource fee budgets.

---

## Processing Pipeline

```mermaid
flowchart LR
    A[".wasm Binaries"] --> W["WASM Binary Parser (LEB128 + Custom Sections)"]
    B["test_snapshots/*.json"] --> S["Snapshot Footprint & TTL Analyzer"]
    C["Base64 Tx XDR"] --> R["Soroban JSON-RPC 2.0 Client"]

    W --> D["Regression Diff Comparator"]
    W --> F["Report Formatters (Table / JSON / Markdown)"]
    S --> F
    R --> F
    D --> F
    F --> G["Terminal / CI Artifacts / $GITHUB_STEP_SUMMARY"]
```

---

## Core Design Principles

### 1. Defensive Pure-TypeScript WASM Binary Parsing
- Validates the 8-byte WebAssembly header (`\0asm` + version `1`).
- Decodes unsigned LEB128 varints with a strict 5-byte bound and explicit EOF checks on every section length so malformed binaries fail safely without hangs or out-of-bounds reads.
- Parses Soroban custom sections directly:
  - `contractenvmetav0` → decodes XDR `SCEnvMetaKindInterfaceVersion` (big-endian `protocolVersion` and `preReleaseVersion`).
  - `contractspecv0` → verifies spec presence and measures spec byte share (useful for verifying `spec-shaking` effectiveness).
  - `contractmeta` → detects SDK/compiler metadata section presence.

### 2. Soroban Network Budget Guardrails
All analyzers check metrics against Stellar Soroban network limits (`src/types.ts`):
- **64 KiB** max compiled WASM bytecode (`65,536` bytes)
- **100M** max CPU instructions per transaction
- **40 MiB** max linear memory bytes per transaction
- **40** max ledger read entries / **25** max ledger write entries per transaction

### 3. Zero Runtime Dependencies
`soroban-gas-lens` relies strictly on Node.js built-ins (`node:fs`, `node:path`, `node:crypto`, native `fetch`, and `node:test`), minimizing supply-chain surface area and keeping GitHub Action startup fast.
