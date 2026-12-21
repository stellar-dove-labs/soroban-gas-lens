# Contributing to `soroban-gas-lens`

Thank you for contributing to **Soroban Gas Lens**, maintained by **Stellar Dove Labs**! We welcome open-source builders, including participants in the **Stellar Wave Program on Drips Wave**.

## Prerequisites
- **Node.js 20+** (`node --version`)
- **npm 10+**

## Local Setup & Verification
```bash
npm install
npm run typecheck
npm run build
npm test
```

## Working on Drips Wave Issues
- Apply for an issue on Drips Wave and wait to be assigned before coding so contributors don't duplicate work.
- Keep zero runtime dependencies in `src/` unless an issue explicitly calls for adding a vetted package.
- Add deterministic `node:test` coverage for every new analyzer, flag, formatter, or error path.
- Ensure `npm run typecheck`, `npm run build`, and `npm test` all pass cleanly.
- Reference `Closes #<issue-number>` in your pull request description.
