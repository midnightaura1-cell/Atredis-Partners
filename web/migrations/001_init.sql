-- Chain snapshot cache (verified public RPC data only; never invented)
CREATE TABLE IF NOT EXISTS chain_snapshots (
  chain_id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  source TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  available BOOLEAN NOT NULL DEFAULT FALSE,
  error TEXT
);

CREATE TABLE IF NOT EXISTS market_snapshots (
  symbol TEXT PRIMARY KEY,
  price_usd NUMERIC,
  change_24h NUMERIC,
  market_cap_usd NUMERIC,
  source TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  available BOOLEAN NOT NULL DEFAULT FALSE,
  error TEXT
);

-- Public audit archive entries (verified findings only)
CREATE TABLE IF NOT EXISTS audit_reports (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  publisher TEXT NOT NULL,
  subject TEXT NOT NULL,
  published_on DATE NOT NULL,
  version TEXT,
  finding_count INTEGER NOT NULL DEFAULT 0,
  critical_count INTEGER NOT NULL DEFAULT 0,
  high_count INTEGER NOT NULL DEFAULT 0,
  medium_count INTEGER NOT NULL DEFAULT 0,
  low_count INTEGER NOT NULL DEFAULT 0,
  info_count INTEGER NOT NULL DEFAULT 0,
  key_conclusion TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  source_note TEXT NOT NULL,
  ecosystems TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO audit_reports (
  id, title, publisher, subject, published_on, version,
  finding_count, critical_count, high_count, medium_count, low_count, info_count,
  key_conclusion, verified, source_note, ecosystems
) VALUES (
  'atredis-ics20-v2-2024-09',
  'Interchain ICS20 v2 New Features Assessment — Security Assessment Report',
  'Atredis Partners',
  'ICS-20 v2 (ics20-2) features in ibc-go: multi-denomination transfers, path forwarding, protobuf encoding',
  '2024-09-13',
  '1.0',
  0, 0, 0, 0, 0, 0,
  'Atredis did not identify any security issues in the ICS-20 v2 implementation in ibc-go. Features were well-designed and implemented; documentation and test coverage were comprehensive.',
  TRUE,
  'Sourced from the publicly shared assessment report prepared for the Interchain Foundation (September 13, 2024, v1.0). Nexus Security Lab is an independent research platform and is not affiliated with, endorsed by, or partnered with Atredis Partners.',
  ARRAY['cosmos', 'ibc', 'ics-20']
) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS research_notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  ecosystem TEXT NOT NULL,
  summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'reference',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO research_notes (id, title, ecosystem, summary, status) VALUES
(
  'btc-utxo-model',
  'Bitcoin UTXO and consensus model',
  'bitcoin',
  'Bitcoin uses Proof-of-Work consensus with an Unspent Transaction Output (UTXO) accounting model. Network monitoring must treat mempool state as unconfirmed and chain tip as probabilistic until sufficient confirmations.',
  'reference'
),
(
  'eth-account-model',
  'Ethereum account model and EVM',
  'ethereum',
  'Ethereum uses an account-based model with an EVM for smart contracts. Gas metering, contract verification, and ERC-20 token discovery are ecosystem-specific and must not be conflated with UTXO or Cosmos SDK semantics.',
  'reference'
),
(
  'sol-account-programs',
  'Solana accounts and programs',
  'solana',
  'Solana processes transactions in slots with a distinct runtime (Sealevel) and program/account model. SPL tokens and program analysis are Solana-specific; do not apply EVM assumptions.',
  'reference'
),
(
  'cosmos-ibc-ics20',
  'Cosmos SDK, IBC channels, and ICS-20',
  'cosmos',
  'Cosmos SDK chains use Tendermint/CometBFT consensus. Cross-chain fungible transfers use IBC channels and ICS-20. Path forwarding and multi-denom transfers belong to ics20-2 and must be analyzed per channel version — never via an insecure universal bridge abstraction.',
  'reference'
)
ON CONFLICT (id) DO NOTHING;
