-- Nexus fiat ledger. Bank numbers are encrypted and never returned by APIs.
-- A fiat balance changes only when a deposit is marked settled by the bank rail.

CREATE TABLE IF NOT EXISTS fiat_bank_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES wallet_users(id),
  holder_name TEXT NOT NULL,
  account_type TEXT NOT NULL,
  account_last4 TEXT NOT NULL,
  routing_last4 TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  status TEXT NOT NULL,
  provider TEXT,
  provider_customer_id TEXT,
  provider_payment_method_id TEXT,
  provider_setup_id TEXT,
  microdeposit_type TEXT,
  arrival_at TIMESTAMPTZ,
  verify_attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fiat_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES wallet_users(id),
  kind TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  status TEXT NOT NULL,
  provider TEXT,
  provider_ref TEXT,
  chain TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS fiat_ledger_user_idx ON fiat_ledger (user_id, created_at DESC);
