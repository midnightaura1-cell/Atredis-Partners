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

## Embedded wallet (testnet)

Nexus includes a Phantom-style embedded wallet backed by **Turnkey MPC**. Users register/login; wallets are provisioned server-side. Private keys and signing shares never reach the frontend and are never stored in ordinary database fields.

- Testnets only: Bitcoin testnet, Ethereum Sepolia, Solana devnet, Cosmos Hub theta
- **Mainnet transfers disabled**
- Without Turnkey credentials, provisioning fails closed — addresses/balances are never fabricated
- Cosmos transfers remain disabled until bank/IBC signing is end-to-end verified

## Disclaimer


Nexus Security Lab is an independent engineering project. References to Atredis Partners materials are archival citations of publicly shared assessment content only.
