-- Embedded wallet: auth, MPC-provisioned public addresses, intents, audit.
-- Private keys and signing shares are never stored.

CREATE TABLE IF NOT EXISTS wallet_runtime_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  provider TEXT NOT NULL DEFAULT 'turnkey',
  provider_wallet_id TEXT,
  wallet_status TEXT NOT NULL DEFAULT 'unprovisioned',
  wallet_error TEXT
);

CREATE TABLE IF NOT EXISTS wallet_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES wallet_users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS wallet_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES wallet_users(id),
  chain TEXT NOT NULL,
  network TEXT NOT NULL,
  address TEXT NOT NULL,
  derivation_path TEXT NOT NULL,
  address_format TEXT NOT NULL,
  curve TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, chain, network)
);

CREATE TABLE IF NOT EXISTS wallet_tx_intents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES wallet_users(id),
  chain TEXT NOT NULL,
  network TEXT NOT NULL,
  asset TEXT NOT NULL,
  from_address TEXT NOT NULL,
  to_address TEXT NOT NULL,
  amount_atomic TEXT NOT NULL,
  amount_display TEXT NOT NULL,
  fee_atomic TEXT,
  fee_display TEXT,
  fee_asset TEXT,
  usd_estimate NUMERIC,
  unsigned_payload TEXT,
  status TEXT NOT NULL DEFAULT 'pending_approval',
  approval_nonce TEXT NOT NULL,
  client_request_id TEXT NOT NULL,
  tx_hash TEXT,
  confirmations INTEGER,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  broadcast_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, client_request_id)
);

CREATE TABLE IF NOT EXISTS wallet_audit_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  detail JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_rate_limits (
  key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL,
  count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS wallet_sessions_user_idx ON wallet_sessions (user_id);
CREATE INDEX IF NOT EXISTS wallet_accounts_user_idx ON wallet_accounts (user_id);
CREATE INDEX IF NOT EXISTS wallet_tx_intents_user_idx ON wallet_tx_intents (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_audit_log_user_idx ON wallet_audit_log (user_id, created_at DESC);
