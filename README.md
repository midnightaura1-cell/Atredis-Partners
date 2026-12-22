# Nexus Security Lab

Multichain blockchain intelligence and security platform covering **Bitcoin**, **Ethereum**, **Solana**, and **Cosmos** (including Cosmos Hub, Osmosis, Celestia, Injective, IBC/ICS-20 monitoring).

## Principles

- **No fabricated chain data** — adapters return `available: false` when public RPCs fail.
- **Separate consensus models** — PoW/UTXO, EVM accounts, Solana runtime, and CometBFT/Cosmos SDK stay isolated.
- **No universal bridge** — cross-chain views correlate feeds; they do not move funds.
- **Verified audits only** — the Atredis ICS20 v2 report is cited from the public assessment with finding counts taken from the source. **This project is not affiliated with, endorsed by, or partnered with Atredis Partners.**

## Layout

| Path | Role |
|------|------|
| `web/` | Next.js + TypeScript frontend, API routes, PostgreSQL/PGlite persistence |
| `services/adapters/` | Go HTTP adapters for BTC / ETH / SOL / Cosmos |
| `services/research-notes/` | Rust offline research-note validator |
| `docker-compose.yml` | Postgres + web + Go adapters |

## Quick start (web)

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3000

```bash
npm test
npm run build
```

Optional env overrides: `ETH_RPC_URL`, `SOLANA_RPC_URL`, `COSMOS_HUB_REST`, `OSMOSIS_REST`, `CELESTIA_REST`, `INJECTIVE_REST`, `DATABASE_URL`.

## Go adapters

```bash
cd services/adapters
go test ./...
go run ./cmd/server
```

## Docker

```bash
docker compose up --build
```

## Embedded wallet (mainnet)

Nexus includes a Phantom-style embedded wallet backed by **Turnkey MPC** and `@turnkey/react-wallet-kit`. When Auth Proxy is configured, users log in with Turnkey, create embedded wallets, connect native MetaMask/Phantom wallets, and sign with the kit. Private keys and signing shares never reach the frontend and are never stored in ordinary database fields. Seed-phrase import/export is not offered.

- Mainnets: Bitcoin mainnet, Ethereum mainnet, Solana mainnet, Cosmos Hub `cosmoshub-4`
- BTC/ETH/SOL transfers require explicit approval and stay rate-limited
- React kit needs public `TURNKEY_ORGANIZATION_ID` and `TURNKEY_AUTH_PROXY_CONFIG_ID` (Turnkey Dashboard → Embedded Wallets → Configuration)
- Server-side provisioning still uses `TURNKEY_API_PUBLIC_KEY` and `TURNKEY_API_PRIVATE_KEY` when Auth Proxy is unset
- Without Turnkey credentials, provisioning fails closed — addresses/balances are never fabricated
- Cosmos transfers remain disabled until bank/IBC signing is end-to-end verified
- Mainnet wallet flows are not claimed verified until deposits, balances, signing, broadcast, and tracking are tested with real Turnkey accounts

## Disclaimer


Nexus Security Lab is an independent engineering project. References to Atredis Partners materials are archival citations of publicly shared assessment content only.
