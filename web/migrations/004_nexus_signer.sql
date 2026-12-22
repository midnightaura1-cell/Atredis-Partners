-- Local Nexus signer. Encrypted key material stays server-side and is never returned by APIs.

ALTER TABLE wallet_users ALTER COLUMN provider SET DEFAULT 'nexus';

CREATE TABLE IF NOT EXISTS wallet_signing_keys (
  user_id TEXT PRIMARY KEY REFERENCES wallet_users(id),
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
