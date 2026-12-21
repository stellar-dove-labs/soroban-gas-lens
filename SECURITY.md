# Security Policy

## Reporting a Vulnerability
Please report security issues (such as untrusted WASM parser crashes/DoS, command injection in CLI wrappers, or GitHub Action workflow injection) privately via **Security → Advisories → Report a vulnerability** on `stellar-dove-labs/soroban-gas-lens`.

## Defensive Engineering Standards
- Never execute untrusted WASM binaries—`analyze-wasm` performs pure static binary inspection with strict bounds checking on every LEB128 varint and section length.
- Never interpolate user-controlled paths or PR metadata into shell commands.
- Never log or persist private keys or secret tokens in reports or Markdown summaries.
