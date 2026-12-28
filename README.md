# Lido Dual Governance Watch

Open-source, read-only, bilingual (EN/VI) inspector for Lido Dual Governance on-chain state, timelock proposals, and Lido Improvement Proposal (LIP) status diffs.

## What it does

- **Live On-Chain State & Parameters** — queries `DualGovernance`, `EmergencyProtectedTimelock`, the active `SignallingEscrow`, and `ImmutableDualGovernanceConfigProvider` directly from Ethereum mainnet via public CORS RPCs (`ethereum-rpc.publicnode.com`, `cloudflare-eth.com`, `1rpc.io/eth`), with automatic fallback to a daily snapshot.
- **Live vs Deploy-Artifact Drift** — surfaces current mainnet state that has moved past the initial `deploy-artifact-mainnet.toml` values (for example `emergencyProtectionEndsAfter` extended on-chain to `2027-06-20 00:00 UTC`, and 3 active `sealableWithdrawalBlockers`).
- **Timelock Proposals** — decodes the latest on-chain Dual Governance proposals (`getProposalDetails(uint256)`) with status, submission/schedule UTC timestamps, and executor links.
- **LIP Lifecycle Diffs & Open PRs** — indexes all merged LIPs from `lidofinance/lido-improvement-proposals` (`develop` branch), extracts actual `status:` changes from git diffs, lists open PRs, and filters by stakeholder tag (`stETH`, `DualGov`, `CSM`, `LDO`, `NodeOps`, `EasyTrack`, `Oracle`, `Security`, `Withdrawals`).
- **Digests & Feeds** — browser-side Markdown/JSON digest exports plus static `/rss.xml`, `/data/dg.json`, and `/data/lips.json` updated daily via GitHub Actions.

## Development

Requires Node.js 22+:

```bash
npm install
npm run refresh   # clone LIPs repo + read live mainnet Dual Governance state
npm test          # unit tests
npm run typecheck # tsc --noEmit
npm run check     # astro check
npm run build     # static build to dist/
```

## Licensing

- Source code (`src/`, `scripts/`, `tests/`): **MIT** ([LICENSE](LICENSE))
- Documentation and bilingual annotations: **CC BY 4.0** ([LICENSE-DOCS](LICENSE-DOCS))
- Upstream LIPs remain under the license of [`lidofinance/lido-improvement-proposals`](https://github.com/lidofinance/lido-improvement-proposals).
