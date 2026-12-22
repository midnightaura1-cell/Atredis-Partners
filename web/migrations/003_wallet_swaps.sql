-- Swap intents store live venue quotes and unsigned payloads.
-- Fills are never invented; broadcast happens only after explicit approval.

CREATE TABLE IF NOT EXISTS wallet_swap_intents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES wallet_users(id),
  chain TEXT NOT NULL,
  network TEXT NOT NULL,
  input_asset TEXT NOT NULL,
  output_asset TEXT NOT NULL,
  amount_atomic TEXT NOT NULL,
  amount_display TEXT NOT NULL,
  expected_out_atomic TEXT NOT NULL,
  expected_out_display TEXT NOT NULL,
  min_out_atomic TEXT,
  venue TEXT NOT NULL,
  quote_source TEXT NOT NULL,
  unsigned_payload TEXT NOT NULL,
  fee_atomic TEXT,
  fee_display TEXT,
  fee_asset TEXT,
  status TEXT NOT NULL DEFAULT 'pending_approval',
  approval_nonce TEXT NOT NULL,
  client_request_id TEXT NOT NULL,
  tx_hash TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, client_request_id)
);

CREATE INDEX IF NOT EXISTS wallet_swap_intents_user_idx
  ON wallet_swap_intents (user_id, created_at DESC);
