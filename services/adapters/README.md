# NEXUS SECURITY LAB — Multichain Adapters

Go HTTP service that exposes **independent** chain adapters (Bitcoin, Ethereum, Solana, Cosmos). Each package documents its own consensus and verification model. There is **no universal bridge** layer.

Live chain data is fetched only from verified public RPC/LCD/REST endpoints. If a call fails, responses use `available: false` and an `error` field — numbers are never fabricated.

## Layout

```
services/adapters/
  cmd/server/main.go
  internal/adapters/{bitcoin,ethereum,solana,cosmos}
  internal/api/
  Dockerfile
  go.mod
```

## Run locally

Requirements: Go 1.22+

```bash
cd services/adapters
go run ./cmd/server
```

Default listen address: `:8080` (override with `LISTEN_ADDR`).

### Optional endpoint overrides

| Variable | Default |
|----------|---------|
| `BITCOIN_BLOCKSTREAM_BASE` | `https://blockstream.info/api` |
| `ETHEREUM_RPC_URL` | `https://ethereum.publicnode.com` |
| `SOLANA_RPC_URL` | `https://api.mainnet-beta.solana.com` |
| `COSMOS_LCD_BASE` | `https://cosmos-rest.publicnode.com` |

## HTTP API

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Liveness (`status: ok`) |
| `GET` | `/api/v1/chains` | Summaries for all chains |
| `GET` | `/api/v1/chains/{chain}` | One chain: `bitcoin`, `ethereum`, `solana`, `cosmos` |

Single-chain responses return HTTP `503` when `available` is `false`.

## Tests

Unit tests mock HTTP with `httptest` (no live network required):

```bash
cd services/adapters
go test ./...
```

## Docker

```bash
cd services/adapters
docker build -t nexus-multichain-adapters .
docker run --rm -p 8080:8080 nexus-multichain-adapters
```