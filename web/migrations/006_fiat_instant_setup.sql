-- Pending instant bank-connect sessions. Client secrets are not stored.

CREATE TABLE IF NOT EXISTS fiat_instant_setups (
  user_id TEXT PRIMARY KEY REFERENCES wallet_users(id),
  customer_id TEXT NOT NULL,
  setup_intent_id TEXT NOT NULL,
  holder_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
