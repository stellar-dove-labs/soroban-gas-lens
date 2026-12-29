# CLI Reference

`soroban-gas-lens` is the command-line profiler for Soroban WASM binaries,
test snapshots, report diffs, and Soroban RPC resource usage. This reference
mirrors `src/cli.ts` (run `soroban-gas-lens --help` for the built-in summary).

```text
soroban-gas-lens <command> [args] [options]
```

With no command, or with `-h` / `--help`, the CLI prints the help text to
stdout and exits `0`.

## Commands

### `analyze-wasm <file-or-dir>`

Inspect compiled Soroban `.wasm` binaries: sections, exports, and the 64 KiB
budget. The target is a single `.wasm` file or a directory containing them.

```bash
soroban-gas-lens analyze-wasm ./target/wasm32v1-none/release
soroban-gas-lens analyze-wasm ./target/wasm32v1-none/release --format json --out baseline.json
```

Relevant options: `--format`, `--out`, `--max-wasm-bytes`,
`--fail-on-regression`. With `--fail-on-regression`, the exit code is `1`
when the report summary does not pass (budget exceeded); otherwise `0`.
A missing target is an error (exit `1`, message on stderr).

### `snapshot <file-or-dir>`

Analyze Soroban `test_snapshots/*.json` ledger footprints and TTL health.
The target is a snapshot file or a directory containing snapshots.

```bash
soroban-gas-lens snapshot ./contracts
```

Relevant options: `--format`, `--out`. Exit code `0` on success; a missing
target is an error (exit `1`).

### `diff <baseline.json> <head.json>`

Compare two `analyze-wasm` JSON reports and detect regressions.

```bash
soroban-gas-lens diff baseline.json head.json --max-regression-pct 10 --format markdown --fail-on-regression
```

Relevant options: `--format`, `--out`, `--max-regression-pct`,
`--fail-on-regression`. With `--fail-on-regression`, the exit code is `1`
when the diff does not pass; otherwise `0`. Missing report paths are an
error (exit `1`).

### `rpc-health`

Check Soroban RPC health, latest ledger, and live fee stats. If the node
does not support `getFeeStats`, the report is still produced without fees.

```bash
soroban-gas-lens rpc-health --rpc-url https://soroban-testnet.stellar.org
```

Relevant options: `--format`, `--out`, `--rpc-url`. Exit code `0` on
success; an unreachable or erroring RPC endpoint is an error (exit `1`).

### `simulate <tx-xdr>`

Simulate a base64 transaction XDR via Soroban RPC and inspect its cost.

```bash
soroban-gas-lens simulate "<BASE64_TX_XDR>" --rpc-url https://soroban-testnet.stellar.org
```

Relevant options: `--format`, `--out`, `--rpc-url`. Exit code `0` when the
simulation succeeds, `1` when the simulation reports an error or the XDR
argument is missing.

### `limits`

Print the Stellar Soroban protocol resource budget limits as JSON. This
command always emits JSON, regardless of `--format`.

```bash
soroban-gas-lens limits
```

Sample stdout:

```json
{
  "MAX_WASM_BYTES": 65536,
  "WARN_WASM_BYTES": 49152,
  "MAX_TX_CPU_INSNS": 100000000,
  "MAX_TX_MEM_BYTES": 41943040,
  "MAX_READ_ENTRIES": 40,
  "MAX_WRITE_ENTRIES": 25,
  "MAX_READ_BYTES": 200000,
  "MAX_WRITE_BYTES": 65536,
  "STROOPS_PER_XLM": 10000000
}
```

Relevant options: `--out`. Exit code `0`.

## Options

| Flag | Value | Default | Applies to |
| --- | --- | --- | --- |
| `--format <table\|json\|markdown>` | `table`, `json`, or `markdown` | `table` | `analyze-wasm`, `snapshot`, `diff`, `rpc-health`, `simulate` |
| `--out <path>` | file path | stdout | all commands |
| `--max-wasm-bytes <bytes>` | positive number | `65536` | `analyze-wasm` |
| `--max-regression-pct <percent>` | non-negative number | `10` | `diff` |
| `--fail-on-regression` | (flag, no value) | off | `analyze-wasm`, `diff` |
| `--rpc-url <url>` | URL | `https://soroban-testnet.stellar.org` | `rpc-health`, `simulate` |
| `-h`, `--help` | (flag, no value) | off | all commands |

Notes:

- `--format` with any other value is rejected:
  `Invalid --format "<value>". Expected: table | json | markdown`.
- `--out` creates parent directories as needed and writes the report plus a
  trailing newline to the file instead of stdout.
- `--max-wasm-bytes` must be a positive number;
  `--max-regression-pct` must be a non-negative number.
- `--rpc-url` requires a non-empty URL value.
- Any other flag starting with `-` is rejected as `Unknown flag: <flag>`.
- Options may appear before or after the command and its positional
  arguments; the first positional is the command.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success, including `--help` / `-h` and running with no command. |
| `1` | A command failed: unknown command or flag, invalid option value, missing required argument, unreadable input, RPC/simulation error, or `--fail-on-regression` with a failing `analyze-wasm` summary or `diff` result. Errors are written to stderr as `Error: <message>`. |

## Sample output

`soroban-gas-lens --help` prints:

```text
soroban-gas-lens v0.1.0 — Soroban WASM, Footprint & RPC Resource Profiler

USAGE:
  soroban-gas-lens <command> [args] [options]

COMMANDS:
  analyze-wasm <file-or-dir>       Inspect compiled Soroban .wasm binaries, sections, exports & 64 KiB budget
  snapshot <file-or-dir>           Analyze Soroban test_snapshots/*.json ledger footprints & TTL health
  diff <baseline.json> <head.json> Compare two analyze-wasm JSON reports and detect regressions
  rpc-health                       Check Soroban RPC health, latest ledger & live fee stats
  simulate <tx-xdr>                Simulate a base64 transaction XDR via Soroban RPC and inspect cost
  limits                           Print Stellar Soroban protocol resource budget limits

OPTIONS:
  --format <table|json|markdown>   Output format (default: table)
  --out <path>                     Write output to file instead of stdout
  --max-wasm-bytes <bytes>         Max allowed WASM size (default: 65536)
  --max-regression-pct <percent>   Max allowed positive delta % for diff (default: 10)
  --fail-on-regression             Exit with code 1 if budget or regression threshold is exceeded
  --rpc-url <url>                  Soroban RPC URL (default: https://soroban-testnet.stellar.org)
  -h, --help                       Show this help message
```

Reports from `analyze-wasm`, `snapshot`, `diff`, `rpc-health`, and
`simulate` are rendered as a table by default, as JSON with
`--format json`, or as GitHub-flavoured Markdown with `--format markdown`;
add `--out <path>` to write any of them to a file instead of stdout.
