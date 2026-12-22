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

## Nexus Wallet window

Open `/nexus-wallet` to launch a separate installable app for each token, all connected to the same Nexus account:

- `/nexus-wallet/ibc` — IBC / Cosmos Hub
- `/nexus-wallet/bitcoin` — Bitcoin
- `/nexus-wallet/ethereum` — Ethereum
- `/nexus-wallet/solana` — Solana
- `/nexus-wallet/fiat` — Fiat

Each app shows live balances, send, receive, buy quotes, sell quotes, and swaps for that token only. Fiat quotes are live market conversions. Bitcoin, Ethereum, and Solana fiat buy opens the normal Link buy checkout for that asset and amount. That page does not prefill the wallet address, so the wallet shows the address to paste when Link asks for it. Cosmos fiat buy stays on the Meld widget because Stripe does not offer ATOM. A checkout is not a fill. The balance changes only after the chain shows the deposit. Fiat sell stays unavailable. Swap execution is limited to live Jupiter and ParaSwap quotes after explicit approval. Cosmos swaps show a live Osmosis quote and do not bridge funds.

Nexus Fiat at `/nexus-wallet/fiat` can connect a supported US bank instantly through Stripe Financial Connections when `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY` are set. The user signs in to the bank, and Stripe can verify that account during the connection. Manual routing and account entry remains available and uses micro-deposits, which Stripe says usually take 1 to 2 business days. Micro-deposit arrival cannot be made instant. The fiat balance rises only after Stripe reports an authorized deposit settled, which Stripe says typically takes about 4 business days. If the Stripe keys are missing, the bank is not marked connected and the fiat balance stays $0.00. Buying crypto from that fiat balance stays closed, and the balance is not charged, because no venue can spend it and deliver coins to the wallet. Full account and routing numbers are encrypted on the server and are not returned by the API.

## Embedded wallet (mainnet)

Nexus includes a Phantom-style embedded wallet. The server creates accounts and signs transactions. Private keys are encrypted at rest, never returned by APIs, and never reach the frontend. Seed-phrase import/export is not offered.

- Mainnets: Bitcoin mainnet, Ethereum mainnet, Solana mainnet, Cosmos Hub `cosmoshub-4`
- Transfers require explicit approval and stay rate-limited
- Addresses and balances come from provisioned accounts and live mainnet RPCs — nothing is fabricated
- Cosmos bank and IBC sends are implemented and are not marked end-to-end verified
- Mainnet wallet flows are not claimed verified until deposits, balances, signing, broadcast, and tracking are tested

## Disclaimer


Nexus Security Lab is an independent engineering project. References to Atredis Partners materials are archival citations of publicly shared assessment content only.
