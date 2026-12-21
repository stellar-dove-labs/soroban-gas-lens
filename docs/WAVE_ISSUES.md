# Curated 63-Issue Roadmap for Drips Wave (Stellar Wave Program)

This backlog contains **63 distinct, well-scoped engineering issues** for `stellar-dove-labs/soroban-gas-lens` across 8 tracks (21 Trivial / 31 Medium / 11 High).

> **Maintainer Tip for Drips Wave:** Publish this backlog on GitHub to showcase a real multi-month developer tooling roadmap, leave all issues **unassigned**, and tag **10–15 non-conflicting issues per monthly Wave sprint** via **Maintainers → Issues**.

---

## Track 1: WASM Binary Parser & Soroban Metadata Deep Inspection

### 1. `[feat]: Decode Soroban contractmeta key-value pairs (rsver, rssdkver)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `wasm`
- **Scope:** Parse XDR `SCMetaEntry` (`SCMetaV0 { key, val }`) entries inside the `contractmeta` custom WASM section in `src/wasm/analyzer.ts` to expose Rust compiler (`rsver`) and `soroban-sdk` (`rssdkver`) versions.
- **Acceptance Criteria:**
  - Extracts `sdkVersion`, `rustVersion`, and arbitrary custom `SCMetaV0` entries cleanly.
  - Handles malformed or truncated `contractmeta` payloads without crashing.
  - Unit tests cover both valid XDR metadata and malformed buffers.

### 2. `[feat]: Decode Soroban contractspecv0 function signatures and parameter counts`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `wasm`
- **Scope:** Implement an XDR decoder for `SCSpecEntry` (`SCSpecFunctionV0`, `SCSpecUDTStructV0`, `SCSpecUDTEnumV0`, `SCSpecUDTErrorEnumV0`) inside `contractspecv0` so `analyze-wasm` can list each exported function's exact inputs, return type, and error enum count.
- **Acceptance Criteria:**
  - Accurately decodes function names, parameter names/types, and UDT counts from real `soroban-sdk v25` `.wasm` binaries.
  - Exposes decoded spec summary under `WasmContractMetrics.specSummary`.
  - Covered by deterministic unit tests.

### 3. `[feat]: Detect unsupported WebAssembly proposals (reference-types, multi-value, SIMD)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `security`, `wasm`
- **Scope:** Inspect WASM bytecode opcodes and type sections to detect WebAssembly features unsupported by the Stellar Soroban runtime (`wasm32v1-none`), warning developers before upload failures.
- **Acceptance Criteria:**
  - Flags multi-value function results, SIMD (`0xfd`) opcodes, and reference-types (`0xd0..0xd2`) when present.
  - Emits actionable remediation suggesting `rustup target add wasm32v1-none` and `stellar contract build`.
  - Unit tests verify detection on synthetic binaries with disallowed features.

### 4. `[feat]: Add WASM import section inspector to validate Soroban host function calls`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `wasm`
- **Scope:** Parse WebAssembly section ID `2` (`import`) in `src/wasm/analyzer.ts` to count and list imported Soroban host modules/functions (e.g., storage, crypto, ledger, auth) and flag unknown non-Soroban imports.
- **Acceptance Criteria:**
  - Adds `imports: WasmImportInfo[]` and `hostCallModules` summary to `WasmContractMetrics`.
  - Categorizes host imports by Soroban host module prefix.
  - Unit tests verify import decoding on synthetic and real Soroban binaries.

### 5. `[feat]: Add per-function bytecode size breakdown from WASM code section`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `performance`, `wasm`
- **Scope:** Decode individual function body byte lengths inside section ID `10` (`code`) and cross-reference with the `export` / `name` sections to identify the top 10 largest functions inflating a contract's WASM size.
- **Acceptance Criteria:**
  - Outputs `largestFunctions: Array<{ index, name?, sizeBytes, sharePct }>` sorted descending.
  - Displayed via `--top-functions N` CLI flag.
  - Unit tests verify exact byte sums match section payload size.

### 6. `[feat]: Detect unstripped debug/name sections and estimate potential size savings`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `wasm`
- **Scope:** Inspect custom sections for `.debug_*`, `name`, and `producers` sections and emit an optimization hint showing exact bytes recoverable via `strip = "symbols"` or `stellar contract optimize`.
- **Acceptance Criteria:**
  - Reports `strippableBytes` and recommends `Cargo.toml` release profile flags when > 0.
  - Unit tests cover binaries with and without debug custom sections.

### 7. `[feat]: Add WASM global and table section size & count inspection`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `wasm`
- **Scope:** Parse section ID `4` (`table`) and section ID `6` (`global`) counts in `src/wasm/analyzer.ts` and include them in the detailed WASM report.
- **Acceptance Criteria:**
  - Reports `tableCount` and `globalCount` cleanly with bounds-checked decoding.
  - Unit tests cover binaries with globals, tables, and omitted sections.

### 8. `[feat]: Support recursive WASM directory scanning with --recursive and --exclude globs`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `cli`
- **Scope:** Add `--recursive` and `--exclude <pattern>` flags to `analyze-wasm` so multi-crate Cargo workspaces can scan nested contract build directories while skipping test fixtures or debug artifacts.
- **Acceptance Criteria:**
  - Deterministic sorted contract ordering across platforms.
  - Unit tests verify recursive discovery and exclude pattern filtering.

---

## Track 2: Snapshot Footprint & State Archival TTL Analytics

### 9. `[feat]: Estimate serialized XDR footprint byte sizes per ledger entry in snapshots`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `snapshot`
- **Scope:** Compute per-entry byte size estimates in `src/snapshot/analyzer.ts` grouped by `instance`, `persistent`, `temporary`, and `contract_code`, flagging entries approaching Soroban read/write byte ceilings (`200 KB` / `64 KB`).
- **Acceptance Criteria:**
  - Reports `instanceBytes`, `persistentBytes`, `temporaryBytes`, and `largestEntryBytes` per snapshot.
  - Warns when instance storage grows large (since instance storage loads on every invocation).
  - Unit tests validate byte breakdown and warning thresholds.

### 10. `[feat]: Extract per-contract storage key breakdown from test_snapshots`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `snapshot`
- **Scope:** Group `contract_data` entries in `src/snapshot/analyzer.ts` by `contract` address and symbolic key prefix (e.g., `Stream`, `Pool`, `Config`, `Balance`) to show which storage keys dominate each test's footprint.
- **Acceptance Criteria:**
  - Emits `keysByContract` summary in JSON output and optional `--verbose` table breakdown.
  - Unit tests cover multi-contract snapshots with mixed `vec`, `symbol`, and `ledger_key_contract_instance` keys.

### 11. `[feat]: Compute estimated TTL lifetime in human-readable days (assuming 5s/ledger)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `snapshot`
- **Scope:** Add `minRemainingTtlDays` and `maxRemainingTtlDays` alongside ledger counts in `SnapshotMetrics` and render human-readable TTLs (e.g., `~7.0d`, `~60.0d`) in table and Markdown reports.
- **Acceptance Criteria:**
  - Supports configurable `--ledger-close-seconds` (default `5`).
  - Unit tests verify ledger-to-day conversions and `null` handling.

### 12. `[feat]: Add snapshot diff command comparing ledger entry count and TTL changes across PRs`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `snapshot`, `diff`
- **Scope:** Extend `diff` (or add `diff-snapshots`) to compare two `SnapshotAnalysisReport` JSON files and flag PRs that increase ledger entry footprints, auth invocation depth, or drop minimum remaining TTLs.
- **Acceptance Criteria:**
  - Supports `--max-entry-delta` and `--fail-on-regression`.
  - Outputs clean CLI table, JSON, and GitHub Markdown diff tables.
  - Unit tests cover added/removed tests, entry increases, and TTL regressions.

### 13. `[feat]: Analyze nested auth sub-invocation trees and max call depth in snapshots`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `snapshot`, `security`
- **Scope:** Recursively traverse `auth[*][*][1].sub_invocations` in `src/snapshot/analyzer.ts` to report `maxCallDepth`, total cross-contract calls, and unique authorized signers per test case.
- **Acceptance Criteria:**
  - Accurately computes depth 1 vs. nested depth 2+ cross-contract auth trees.
  - Unit tests cover flat auth, deeply nested sub-invocations, and empty auth arrays.

### 14. `[feat]: Detect un-extended persistent entries at default Soroban minimum TTL`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `snapshot`
- **Scope:** Flag persistent entries whose `live_until` equals the default initial lifetime without an explicit `extend_ttl` bump, helping developers spot missing TTL management early.
- **Acceptance Criteria:**
  - Emits clear warning naming the count of un-extended persistent entries.
  - Unit tests verify detection on default vs. bumped persistent entries.

### 15. `[feat]: Support filtering snapshot reports by test name glob (--filter)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `cli`
- **Scope:** Add `--filter <substring-or-glob>` to `snapshot` so developers in large contract suites can profile specific test cases quickly.
- **Acceptance Criteria:**
  - Matches snapshot filenames case-insensitively and returns clean error if 0 snapshots match.
  - Unit tests cover matching and non-matching filters.

---

## Track 3: Live Soroban RPC Simulation, Cost & Fee Intelligence

### 16. `[feat]: Add Soroban RPC getLatestLedger and getNetwork metadata inspection`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `rpc`
- **Scope:** Add `getLatestLedger()` and `getNetwork()` methods to `SorobanRpcClient` in `src/rpc/client.ts` and display network passphrase and protocol version in `rpc-health`.
- **Acceptance Criteria:**
  - Properly types `friendbotUrl`, `passphrase`, and `protocolVersion`.
  - Covered by mocked `fetch` unit tests.

### 17. `[feat]: Add configurable RPC timeout and exponential backoff retries`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `rpc`
- **Scope:** Add `AbortSignal.timeout(timeoutMs)` and retry logic for transient HTTP `429`/`502`/`503`/`504` responses in `SorobanRpcClient` with `--rpc-timeout-ms` and `--rpc-retries` CLI flags.
- **Acceptance Criteria:**
  - Does not retry deterministic `4xx` JSON-RPC validation errors.
  - Unit tests verify retry success after transient 503 and timeout abort behavior.

### 18. `[feat]: Decode simulation footprint XDR keys into human-readable readOnly/readWrite tables`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `architecture`, `rpc`
- **Scope:** Decode base64 `LedgerKey` XDR strings inside `simulateTransaction` `transactionData` (`SorobanTransactionData`) to display exact read-only and read-write ledger key types, resource byte limits, and refundable vs. non-refundable fee splits.
- **Acceptance Criteria:**
  - Extracts `instructions`, `readBytes`, `writeBytes`, and `resourceFee` directly from `SorobanTransactionData` XDR.
  - Unit tests verify decoding against recorded Testnet `simulateTransaction` responses.

### 19. `[feat]: Add multi-network fee estimator comparing Testnet vs. Mainnet inclusion fees`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `rpc`
- **Scope:** Add a `fee-estimate` CLI command combining simulated `minResourceFee` with live `getFeeStats()` percentiles (`p50`, `p90`, `p99`) to project low/standard/priority XLM transaction costs.
- **Acceptance Criteria:**
  - Outputs stroops and 7-decimal XLM for all three priority tiers.
  - Unit tests verify arithmetic with mocked `getFeeStats` responses.

### 20. `[feat]: Add batch simulation runner from JSON manifest (simulate-batch)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `rpc`, `cli`
- **Scope:** Support simulating a JSON list of named base64 transaction XDRs (`[{ name, txXdr }]`) in one command, producing a unified per-function CPU, memory, footprint, and XLM fee comparison table.
- **Acceptance Criteria:**
  - Supports concurrency throttling (`--concurrency 4`) and continues reporting per-item simulation errors without aborting the batch.
  - Outputs table, JSON, and Markdown formats.

### 21. `[feat]: Add Stellar CLI integration wrapper (profile-invoke) for zero-XDR simulation`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `rpc`, `cli`
- **Scope:** Add `profile-invoke` that accepts a contract ID, function name, and arguments, safely invokes `stellar contract invoke --sim-only` via `execFile` (no shell interpolation), and parses the returned resource cost into a `SimulationProfile`.
- **Acceptance Criteria:**
  - Uses `child_process.execFile` with explicit argument arrays (zero shell injection risk).
  - Gracefully detects missing `stellar` binary with install instructions.
  - Unit tested with mocked runner abstraction.

### 22. `[feat]: Add getContractWasmById RPC command to analyze live deployed Testnet/Mainnet contracts`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `rpc`, `wasm`
- **Scope:** Add `analyze-contract <CONTRACT_ID>` that fetches a live deployed contract's instance and `ContractCode` WASM directly from Soroban RPC (`getLedgerEntries`), then runs `analyzeWasmBuffer` on the live on-chain bytecode!
- **Acceptance Criteria:**
  - Works on live Stellar Testnet contract IDs (such as `soroban-stream-vault`).
  - Reports live contract WASM hash, size, protocol version, and exported functions without requiring local source code.
  - Covered by mocked RPC unit tests.

### 23. `[feat]: Add RPC endpoint presets (--network testnet|mainnet|futurenet|local)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `cli`
- **Scope:** Add `--network` shorthand flag resolving well-known Soroban RPC endpoints while allowing `--rpc-url` to override it.
- **Acceptance Criteria:**
  - Validates network names and prints supported choices on invalid input.
  - Unit tests verify preset resolution and `--rpc-url` precedence.

---

## Track 4: Regression Diff Engine & Budget Policy Gates

### 24. `[feat]: Support project config file (.gaslensrc.json / gas-lens.config.json)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `cli`
- **Scope:** Load default thresholds, per-contract byte budgets, ignored contracts, and default output formats from a repository config file (`--config <path>` or auto-discovered in CWD).
- **Acceptance Criteria:**
  - CLI flags override config file defaults cleanly.
  - Validates schema with clear line/field error messages.
  - Unit tests cover auto-discovery, overrides, and invalid config errors.

### 25. `[feat]: Support per-contract custom WASM byte ceilings in budget checks`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `diff`
- **Scope:** Allow configuring individual byte caps per contract (e.g., `stream_vault: 24000`, `revenue_splitter: 16000`) so teams can guard lean utility contracts more tightly than the 64 KiB protocol cap.
- **Acceptance Criteria:**
  - Integrates into both `analyze-wasm` and `diff` reports.
  - Unit tests verify per-contract pass/warn/exceeded evaluation.

### 26. `[feat]: Track exported function additions and removals as breaking ABI warnings in diff`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `diff`, `security`
- **Scope:** Compare `exportedFunctions` arrays in `src/diff/comparator.ts` to report exact added and removed public contract functions in PR diffs, flagging removed exports as potential breaking ABI changes.
- **Acceptance Criteria:**
  - Adds `addedExports: string[]` and `removedExports: string[]` to `ContractDiffEntry`.
  - Optionally fails CI when `--fail-on-removed-export` is set.
  - Unit tests verify ABI diff detection and Markdown rendering.

### 27. `[feat]: Add absolute byte-delta threshold (--max-delta-bytes) alongside percentage threshold`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `diff`
- **Scope:** Add `--max-delta-bytes` to `compareWasmReports` and CLI `diff` so tiny contracts don't trigger noisy percentage alarms on small 50-byte changes, while large contracts can enforce strict absolute byte caps.
- **Acceptance Criteria:**
  - Evaluates both `--max-regression-pct` and `--max-delta-bytes` cleanly when supplied.
  - Unit tests cover combined and standalone threshold modes.

### 28. `[feat]: Add simulation CPU, memory, and fee regression diffing (diff-sim)`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `diff`, `rpc`
- **Scope:** Add `compareSimulationProfiles` comparing baseline vs. head `SimulationProfile` JSON reports across CPU instructions, memory bytes, read/write footprint counts, and min resource fee stroops.
- **Acceptance Criteria:**
  - Supports `--max-cpu-pct`, `--max-mem-pct`, and `--max-fee-pct` thresholds.
  - Renders Markdown tables ready for PR comments.

### 29. `[feat]: Add historical trend aggregator combining multiple JSON reports into a time series`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `diff`
- **Scope:** Add `trend <reports-dir>` reading timestamped JSON reports to compute min/max/average sizes and cumulative growth over commits or releases.
- **Acceptance Criteria:**
  - Sorts reports chronologically by `generatedAt` and outputs CSV, JSON, or Markdown trend tables.
  - Unit tests verify chronological sorting and missing-contract handling.

### 30. `[feat]: Add optimization recommendation engine based on WASM & snapshot heuristics`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `performance`
- **Scope:** Implement `src/advisor/recommendations.ts` producing actionable Soroban-specific optimization advice (e.g., high spec-to-code ratio, large data section, high instance entry count, missing `lto = true` / `opt-level = "z"`, or excessive memory pages).
- **Acceptance Criteria:**
  - Attaches structured `{ severity, ruleId, message, remediation }` tips to reports.
  - Unit tests trigger each advisor rule deterministically.

---

## Track 5: GitHub Action & CI/CD Ecosystem Integrations

### 31. `[action]: Add optional automatic PR sticky comment updater to action.yml`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `devops`
- **Scope:** Enhance `action.yml` with optional `comment-on-pr: "true"` and `github-token` inputs that create or update a single idempotent PR comment (tagged with `<!-- soroban-gas-lens -->`) instead of spamming multiple comments on each push.
- **Acceptance Criteria:**
  - Safely skips commenting on non-PR events or fork PRs without write permissions.
  - Uses explicit environment variables (never unsafe `${{ }}` shell interpolation of PR titles/bodies).

### 32. `[action]: Support automatic baseline artifact download from default branch in action.yml`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `devops`
- **Scope:** Document and support a clean two-step GitHub Actions pattern (uploading `soroban-gas-report.json` on `main` and fetching it on PRs) with an optional `baseline-artifact-name` input in `action.yml`.
- **Acceptance Criteria:**
  - Gracefully handles first-time repos with no existing baseline artifact yet (skips diff with notice instead of failing).
  - Documented with copy-paste workflow YAML in `README.md`.

### 33. `[action]: Add snapshot analysis support directly inside action.yml`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `devops`
- **Scope:** Add optional `snapshot-dir` input to `action.yml` that runs `soroban-gas-lens snapshot` and appends the Ledger Footprint & TTL Markdown table to `$GITHUB_STEP_SUMMARY`.
- **Acceptance Criteria:**
  - Skipped cleanly when `snapshot-dir` is empty.
  - Verified syntax and documented in `README.md`.

### 34. `[action]: Expose structured numeric outputs (total-bytes, passed, regressions-count)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `devops`
- **Scope:** Emit `total-bytes`, `contract-count`, `passed`, and `regressions-count` as GitHub Action step outputs via `$GITHUB_OUTPUT` so downstream workflow jobs can branch on results.
- **Acceptance Criteria:**
  - Declared in `action.yml` `outputs:` section and populated cleanly without requiring `jq`.

### 35. `[tooling]: Add GitHub Action workflow lint and self-test job in .github/workflows/ci.yml`
- **Complexity:** Trivial (100 pts)
- **Labels:** `devops`, `testing`, `good first issue`
- **Scope:** Add a CI job that executes `action.yml` (or runs the built CLI against a checked-in synthetic `.wasm` fixture) on every PR to guarantee the composite action never silently breaks.
- **Acceptance Criteria:**
  - Verifies `analyze-wasm`, `snapshot`, and `diff` end-to-end in GitHub Actions.

### 36. `[tooling]: Add automated npm publish and GitHub Release workflow on version tags`
- **Complexity:** Medium (150 pts)
- **Labels:** `devops`, `tooling`
- **Scope:** Add `.github/workflows/release.yml` triggered on `v*.*.*` tags that runs `typecheck`, `build`, `test`, packs the tarball (`npm pack --dry-run`), and creates a GitHub Release with release notes.
- **Acceptance Criteria:**
  - Verifies `package.json` version matches tag version before releasing.

---

## Track 6: Output Formatters, Visualizations & Developer UX

### 37. `[feat]: Add CSV output format (--format csv) for spreadsheet and benchmark export`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `cli`
- **Scope:** Add `csv` to `OutputFormat` in `src/format/reporter.ts` for `analyze-wasm`, `snapshot`, and `diff` with proper RFC-4180 field escaping.
- **Acceptance Criteria:**
  - Includes header row and escapes commas/quotes cleanly.
  - Unit tests verify CSV output across all three report types.

### 38. `[feat]: Add SARIF 2.1.0 output format (--format sarif) for GitHub Code Scanning`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `security`, `cli`
- **Scope:** Export WASM budget violations, missing `contractenvmetav0` sections, and TTL/footprint warnings as valid SARIF 2.1.0 JSON so teams can upload results to GitHub's Security → Code Scanning tab.
- **Acceptance Criteria:**
  - Conforms to SARIF 2.1.0 schema (`$schema`, `version: "2.1.0"`, `runs[0].tool.driver`, `results`).
  - Unit tests validate SARIF output structure and rule IDs.

### 39. `[feat]: Add standalone interactive HTML report generator (--format html)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `cli`
- **Scope:** Generate a self-contained, zero-CDN HTML report with inline SVG stacked bar charts visualizing WASM section composition (`code` vs `spec` vs `data` vs `custom`) and 64 KiB budget gauges.
- **Acceptance Criteria:**
  - Properly HTML-escapes all contract/file names to prevent XSS.
  - Renders cleanly offline in any browser; unit tests verify valid HTML output and escaping.

### 40. `[feat]: Add ASCII progress bar / budget meter column in CLI table output`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `cli`
- **Scope:** Render a compact 10-character ASCII utilization bar (e.g., `[###.......] 28.4%`) in `formatWasmReport` table output and support `--no-color` / `NO_COLOR` env var compliance.
- **Acceptance Criteria:**
  - Respects `NO_COLOR` standard cleanly.
  - Unit tests verify bar rendering at 0%, 50%, 100%, and >100%.

### 41. `[feat]: Add --section-breakdown flag showing per-section WASM byte table`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `cli`
- **Scope:** Add `--section-breakdown` to `analyze-wasm` to print every WebAssembly section (`type`, `import`, `function`, `memory`, `export`, `code`, `data`, `custom:*`) with byte count and % of total file size.
- **Acceptance Criteria:**
  - Supported in both `table` and `markdown` formats.
  - Unit tests verify percentages sum cleanly and custom section names display.

### 42. `[feat]: Add --quiet and --verbose CLI verbosity controls`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `cli`
- **Scope:** Support `--quiet` (suppress non-error stdout when writing to `--out`) and `--verbose` (include SHA-256 hashes, full export lists, and detailed warnings in table output).
- **Acceptance Criteria:**
  - Unit tests confirm mutually clean flag handling and stdout suppression with `--quiet --out`.

### 43. `[feat]: Add --version / -v CLI flag reading version dynamically from package.json`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `cli`
- **Scope:** Support `soroban-gas-lens --version` and `-v` reading the package version dynamically so it never drifts from `package.json`.
- **Acceptance Criteria:**
  - Prints exact semver string and exits with code 0; covered by `tests/cli.test.ts`.

### 44. `[feat]: Add SVG badge generator command (badge) for README WASM size shields`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `cli`
- **Scope:** Add `soroban-gas-lens badge <report.json> --out wasm-badge.svg` generating a crisp shields.io-style SVG badge displaying total/largest contract WASM size color-coded green/yellow/red.
- **Acceptance Criteria:**
  - Pure string SVG generation with zero dependencies and strict XML escaping.
  - Unit tests verify valid SVG markup and threshold color mapping.

---

## Track 7: Robustness, Fuzzing, Edge Cases & Quality Assurance

### 45. `[security]: Add malformed WASM fuzz test suite verifying safe error handling`
- **Complexity:** High (200 pts)
- **Labels:** `security`, `testing`, `wasm`
- **Scope:** Add deterministic property/fuzz tests feeding 500+ mutated, truncated, overlong-LEB128, zero-length, and invalid-section-ID byte buffers into `analyzeWasmBuffer`.
- **Acceptance Criteria:**
  - Zero unhandled exceptions other than clean `Error`, zero infinite loops, and execution completes in < 1s.

### 46. `[test]: Add snapshot edge-case tests for empty ledgers, null TTLs, and oversized footprints`
- **Complexity:** Trivial (100 pts)
- **Labels:** `testing`, `good first issue`, `snapshot`
- **Scope:** Expand `tests/snapshot-analyzer.test.ts` to cover 0-entry snapshots, > 40-entry `exceeded` footprint status, 30–39-entry `warn` status, and mixed `null`/numeric `live_until` values.
- **Acceptance Criteria:**
  - All status tiers (`ok`, `warn`, `exceeded`) and warning strings are asserted.

### 47. `[test]: Add formatter golden/snapshot tests for table, JSON, and Markdown outputs`
- **Complexity:** Trivial (100 pts)
- **Labels:** `testing`, `good first issue`
- **Scope:** Add deterministic tests for every renderer in `src/format/reporter.ts` (`formatWasmReport`, `formatSnapshotReport`, `formatDiffReport`, `formatRpcHealth`, `formatSimulationProfile`) across all formats.
- **Acceptance Criteria:**
  - Verifies column alignment, Markdown table pipe escaping, and valid JSON round-tripping.

### 48. `[test]: Add end-to-end CLI subprocess tests verifying exit codes and stderr output`
- **Complexity:** Medium (150 pts)
- **Labels:** `testing`, `cli`
- **Scope:** Spawn `node dist/src/cli.js` via `child_process.spawnSync` in `tests/cli.test.ts` to verify actual process exit codes (`0` vs `1`), stdout/stderr separation, `--fail-on-regression` exit code `1`, and missing-file errors.
- **Acceptance Criteria:**
  - Covers `analyze-wasm`, `snapshot`, `diff`, `limits`, `--help`, and invalid commands.

### 49. `[test]: Add Node.js built-in code coverage reporting (--experimental-test-coverage) in CI`
- **Complexity:** Trivial (100 pts)
- **Labels:** `testing`, `devops`, `good first issue`
- **Scope:** Add `npm run test:coverage` using `node --test --experimental-test-coverage` and verify >= 85% line coverage across `src/`.
- **Acceptance Criteria:**
  - Runs cleanly on Node 20 and Node 22 in GitHub Actions without adding external coverage packages.

### 50. `[fix]: Validate JSON report schema strictly in diff command with helpful errors`
- **Complexity:** Trivial (100 pts)
- **Labels:** `bug`, `good first issue`, `diff`
- **Scope:** Add runtime validation checking `report.kind === "wasm-analysis"` and `Array.isArray(report.contracts)` before running `compareWasmReports`, printing a clear diagnostic if a user passes an unrelated JSON file.
- **Acceptance Criteria:**
  - Rejects invalid or mismatched JSON files cleanly with actionable message; covered by unit tests.

### 51. `[perf]: Streamline large directory snapshot scanning with async parallel file reads`
- **Complexity:** Medium (150 pts)
- **Labels:** `performance`, `snapshot`
- **Scope:** Add `analyzeSnapshotTargetAsync` using bounded concurrency (`fs.promises.readFile`) so large monorepos with 200+ Soroban test snapshots analyze rapidly without blocking the event loop.
- **Acceptance Criteria:**
  - Produces identical deterministic sorted output as synchronous `analyzeSnapshotTarget`.
  - Covered by unit tests on multi-file temp directories.

### 52. `[tooling]: Add ESLint + Prettier configuration and lint script in CI`
- **Complexity:** Medium (150 pts)
- **Labels:** `tooling`, `devops`
- **Scope:** Add flat ESLint config (`eslint.config.mjs`) with `@typescript-eslint` strict rules and Prettier formatting checks wired into `npm run lint` and `.github/workflows/ci.yml`.
- **Acceptance Criteria:**
  - `npm run lint` passes with zero warnings across `src/` and `tests/`.

---

## Track 8: Documentation, Examples & Stellar Ecosystem Guides

### 53. `[docs]: Add comprehensive CLI reference manual (docs/CLI_REFERENCE.md)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Document every command, flag, default value, exit code, and sample stdout/Markdown output in `docs/CLI_REFERENCE.md`.
- **Acceptance Criteria:**
  - Every flag matches `src/cli.ts` verbatim and is linked from `README.md`.

### 54. `[docs]: Add Soroban WASM Size Optimization Playbook (docs/WASM_OPTIMIZATION.md)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Write a practical guide for Soroban Rust developers explaining how to shrink `.wasm` binaries (`opt-level = "z"`, `lto = true`, `panic = "abort"`, spec-shaking v2, `stellar contract optimize`, avoiding `format!` and bulky serialization) and verify savings with `soroban-gas-lens diff`.
- **Acceptance Criteria:**
  - Includes concrete `Cargo.toml` snippets and `soroban-gas-lens` verification commands.

### 55. `[docs]: Add Soroban Ledger Footprint & State Archival Tuning Guide`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Write `docs/FOOTPRINT_GUIDE.md` explaining Instance vs. Persistent vs. Temporary storage tradeoffs, TTL thresholds, and how to interpret `soroban-gas-lens snapshot` warnings.
- **Acceptance Criteria:**
  - Accurately reflects Stellar Soroban storage archival mechanics and `SOROBAN_LIMITS`.

### 56. `[docs]: Add GitHub Actions CI Integration Recipes (docs/CI_RECIPES.md)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Provide copy-paste GitHub Actions workflow examples for: (1) standalone WASM budget gate, (2) baseline-vs-PR diffing across `main` and PR branches, and (3) multi-contract Cargo workspace profiling.
- **Acceptance Criteria:**
  - Valid GitHub Actions YAML using actual `action.yml` inputs and outputs.

### 57. `[docs]: Document JSON report schemas (JSON Schema draft 2020-12) under docs/schemas/`
- **Complexity:** Medium (150 pts)
- **Labels:** `documentation`, `enhancement`
- **Scope:** Add formal JSON Schema files for `WasmAnalysisReport`, `SnapshotAnalysisReport`, `WasmDiffReport`, and `SimulationProfile` under `docs/schemas/` so external dashboards and IDEs can validate outputs.
- **Acceptance Criteria:**
  - Schemas match `src/types.ts` interfaces exactly and are validated in a unit test against real generated outputs.

### 58. `[docs]: Add programmatic TypeScript library usage examples under examples/`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Create runnable TypeScript examples demonstrating `analyzeWasmTarget`, `analyzeSnapshotTarget`, `compareWasmReports`, and `SorobanRpcClient` against Stellar Testnet.
- **Acceptance Criteria:**
  - Examples typecheck cleanly with `tsconfig.json` and include a clear `examples/README.md`.

### 59. `[feat]: Add Cargo workspace auto-discovery mode (profile-workspace)`
- **Complexity:** High (200 pts)
- **Labels:** `enhancement`, `cli`
- **Scope:** Add `profile-workspace [dir]` that reads a Rust Soroban project's `Cargo.toml`, automatically locates both `target/wasm32v1-none/release/*.wasm` and `**/test_snapshots/**/*.json`, and emits a combined single-command Workspace Health Report.
- **Acceptance Criteria:**
  - Combines WASM size, protocol version, and snapshot footprint/TTL summaries into one unified report.
  - Works out of the box on multi-contract Soroban workspaces (like `soroban-stream-vault`).

### 60. `[feat]: Add compare-rpc command to benchmark resource fee & CPU deltas across two RPC endpoints`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `rpc`
- **Scope:** Compare `getFeeStats` and `simulateTransaction` outputs across two Soroban RPC URLs (e.g., Local Quickstart vs. Stellar Testnet) to catch environment drift before deployment.
- **Acceptance Criteria:**
  - Displays side-by-side protocol version, fee stats, and simulation cost deltas.
  - Unit tested with mocked dual RPC clients.

### 61. `[feat]: Add budget-check standalone policy evaluator accepting multiple report files`
- **Complexity:** Medium (150 pts)
- **Labels:** `enhancement`, `diff`, `cli`
- **Scope:** Add `budget-check` that ingests WASM, snapshot, and simulation JSON reports together against a single `.gaslensrc.json` policy file and outputs a consolidated Pass/Fail gate summary.
- **Acceptance Criteria:**
  - Exits `0` if all enabled policy rules pass, `1` if any fail.
  - Unit tests cover mixed pass/fail policy evaluation.

### 62. `[feat]: Add WebAssembly custom section hex/text dumper command (inspect-section)`
- **Complexity:** Trivial (100 pts)
- **Labels:** `enhancement`, `good first issue`, `wasm`
- **Scope:** Add `inspect-section <file.wasm> <section-name>` allowing developers to inspect the raw byte length, hex preview, and UTF-8 strings of any named WebAssembly custom section (such as `contractmeta` or `contractenvmetav0`).
- **Acceptance Criteria:**
  - Prints clean error listing available custom sections when the requested name is not found.
  - Unit tests cover existing and missing custom sections.

### 63. `[docs]: Add JSDoc documentation across all exported library symbols and verify API surface`
- **Complexity:** Trivial (100 pts)
- **Labels:** `documentation`, `good first issue`
- **Scope:** Add complete JSDoc comments (`@param`, `@returns`, `@throws`, `@example`) to every exported function, class, and type in `src/index.ts` and referenced modules.
- **Acceptance Criteria:**
  - Every public export has clear IDE hover documentation and builds cleanly with `npm run build`.
