/**
 * Nexus server-side signer.
 * Keys are derived and used only on the server. Private keys and mnemonics
 * are never returned to the frontend and are never logged.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { HDKey } from "@scure/bip32";
import { generateMnemonic, mnemonicToSeedSync } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha512 } from "@noble/hashes/sha2.js";
import * as bitcoin from "bitcoinjs-lib";
import { Keypair, Transaction, VersionedTransaction } from "@solana/web3.js";
import { parseTransaction, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sql } from "../db";
import { getOrCreateRuntimeSecret } from "./crypto";
import { ripemd160 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bech32 } from "bech32";

export type ProvisionedAccount = {
  chain: "bitcoin" | "ethereum" | "solana" | "cosmos";
  address: string;
  path: string;
  addressFormat: string;
  curve: string;
};

const PATHS = {
  bitcoin: "m/84'/0'/0'/0/0",
  ethereum: "m/44'/60'/0'/0/0",
  solana: "m/44'/501'/0'/0'",
  cosmos: "m/44'/118'/0'/0/0",
} as const;

function encryptionKey(secretHex: string): Buffer {
  const key = Buffer.from(secretHex, "hex");
  if (key.length !== 32) throw new Error("Wallet encryption key is invalid");
  return key;
}

function encryptSecret(plaintext: string, key: Buffer): {
  ciphertext: string;
  iv: string;
  authTag: string;
} {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString("hex"),
    iv: iv.toString("hex"),
    authTag: cipher.getAuthTag().toString("hex"),
  };
}

function decryptSecret(
  row: { ciphertext: string; iv: string; auth_tag: string },
  key: Buffer,
): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(row.iv, "hex"),
  );
  decipher.setAuthTag(Buffer.from(row.auth_tag, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(row.ciphertext, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

function slip10Ed25519(seed: Uint8Array, path: number[]): Uint8Array {
  let digest = hmac(sha512, Buffer.from("ed25519 seed"), seed);
  let key = digest.slice(0, 32);
  let chain = digest.slice(32);
  for (const index of path) {
    const data = Buffer.alloc(1 + 32 + 4);
    data[0] = 0;
    data.set(key, 1);
    data.writeUInt32BE(index, 33);
    digest = hmac(sha512, chain, data);
    key = digest.slice(0, 32);
    chain = digest.slice(32);
  }
  return key;
}

function hardened(index: number): number {
  return (index + 0x80000000) >>> 0;
}

type DerivedKeys = {
  bitcoin: Uint8Array;
  ethereum: Uint8Array;
  cosmos: Uint8Array;
  solanaSeed: Uint8Array;
  bitcoinPub: Uint8Array;
  cosmosPub: Uint8Array;
};

function cosmosAddressFromPubKey(pubkey: Uint8Array): string {
  const hashed = ripemd160(sha256(pubkey));
  return bech32.encode("cosmos", bech32.toWords(hashed));
}

function deriveKeys(mnemonic: string): DerivedKeys {
  const seed = mnemonicToSeedSync(mnemonic);
  const root = HDKey.fromMasterSeed(seed);
  const bitcoinKey = root.derive(PATHS.bitcoin);
  const ethereumKey = root.derive(PATHS.ethereum);
  const cosmosKey = root.derive(PATHS.cosmos);
  if (!bitcoinKey.privateKey || !bitcoinKey.publicKey) {
    throw new Error("Bitcoin key derivation failed");
  }
  if (!ethereumKey.privateKey) throw new Error("Ethereum key derivation failed");
  if (!cosmosKey.privateKey || !cosmosKey.publicKey) {
    throw new Error("Cosmos key derivation failed");
  }
  const solanaSeed = slip10Ed25519(seed, [
    hardened(44),
    hardened(501),
    hardened(0),
    hardened(0),
  ]);
  return {
    bitcoin: bitcoinKey.privateKey,
    ethereum: ethereumKey.privateKey,
    cosmos: cosmosKey.privateKey,
    solanaSeed,
    bitcoinPub: bitcoinKey.publicKey,
    cosmosPub: cosmosKey.publicKey,
  };
}

async function loadMnemonicForAddress(address: string): Promise<string> {
  const rows = await sql<{
    ciphertext: string;
    iv: string;
    auth_tag: string;
  }>(
    `select k.ciphertext, k.iv, k.auth_tag
     from wallet_accounts a
     join wallet_signing_keys k on k.user_id = a.user_id
     where a.address = $1
     limit 1`,
    [address],
  );
  if (!rows[0]) throw new Error("No Nexus signing key for this address");
  const secret = await getOrCreateRuntimeSecret("wallet_encryption_key");
  return decryptSecret(rows[0], encryptionKey(secret));
}

export class NexusSigner {
  isConfigured(): boolean {
    return true;
  }

  async hasKeys(userId: string): Promise<boolean> {
    const rows = await sql<{ user_id: string }>(
      "select user_id from wallet_signing_keys where user_id = $1",
      [userId],
    );
    return Boolean(rows[0]);
  }

  async createUserWallet(userId: string): Promise<{
    walletId: string;
    accounts: ProvisionedAccount[];
  }> {
    const mnemonic = generateMnemonic(wordlist, 128);
    const keys = deriveKeys(mnemonic);
    const secret = await getOrCreateRuntimeSecret("wallet_encryption_key");
    const encrypted = encryptSecret(mnemonic, encryptionKey(secret));
    await sql(
      `insert into wallet_signing_keys (user_id, ciphertext, iv, auth_tag)
       values ($1, $2, $3, $4)
       on conflict (user_id) do update set
         ciphertext = excluded.ciphertext,
         iv = excluded.iv,
         auth_tag = excluded.auth_tag`,
      [userId, encrypted.ciphertext, encrypted.iv, encrypted.authTag],
    );

    const bitcoinPayment = bitcoin.payments.p2wpkh({
      pubkey: Buffer.from(keys.bitcoinPub),
      network: bitcoin.networks.bitcoin,
    });
    if (!bitcoinPayment.address) throw new Error("Bitcoin address derivation failed");
    const ethereum = privateKeyToAccount(
      `0x${Buffer.from(keys.ethereum).toString("hex")}`,
    );
    const solana = await Keypair.fromSeed(keys.solanaSeed);
    const cosmos = cosmosAddressFromPubKey(keys.cosmosPub);

    return {
      walletId: `nexus-${userId}`,
      accounts: [
        {
          chain: "bitcoin",
          address: bitcoinPayment.address,
          path: PATHS.bitcoin,
          addressFormat: "bitcoin-mainnet-p2wpkh",
          curve: "secp256k1",
        },
        {
          chain: "ethereum",
          address: ethereum.address,
          path: PATHS.ethereum,
          addressFormat: "ethereum",
          curve: "secp256k1",
        },
        {
          chain: "solana",
          address: solana.publicKey.toBase58(),
          path: PATHS.solana,
          addressFormat: "solana",
          curve: "ed25519",
        },
        {
          chain: "cosmos",
          address: cosmos,
          path: PATHS.cosmos,
          addressFormat: "cosmos",
          curve: "secp256k1",
        },
      ],
    };
  }

  async publicKeyFor(address: string, chain: "cosmos"): Promise<Uint8Array> {
    const keys = deriveKeys(await loadMnemonicForAddress(address));
    if (chain === "cosmos") return keys.cosmosPub;
    throw new Error("Unsupported public key request");
  }

  async signTransaction(input: {
    signWith: string;
    unsignedTransaction: string;
    type: "TRANSACTION_TYPE_BITCOIN" | "TRANSACTION_TYPE_ETHEREUM" | "TRANSACTION_TYPE_SOLANA";
  }): Promise<string> {
    const keys = deriveKeys(await loadMnemonicForAddress(input.signWith));
    if (input.type === "TRANSACTION_TYPE_BITCOIN") {
      const psbt = bitcoin.Psbt.fromHex(input.unsignedTransaction, {
        network: bitcoin.networks.bitcoin,
      });
      const signer = {
        publicKey: Buffer.from(keys.bitcoinPub),
        sign: (hash: Buffer) =>
          Buffer.from(secp256k1.sign(hash, keys.bitcoin, { prehash: false })),
      };
      for (let i = 0; i < psbt.inputCount; i += 1) {
        psbt.signInput(i, signer);
      }
      psbt.finalizeAllInputs();
      return psbt.extractTransaction().toHex();
    }
    if (input.type === "TRANSACTION_TYPE_ETHEREUM") {
      const account = privateKeyToAccount(
        `0x${Buffer.from(keys.ethereum).toString("hex")}`,
      );
      const parsed = parseTransaction(
        `0x${input.unsignedTransaction.replace(/^0x/, "")}` as Hex,
      );
      const signed = await account.signTransaction(parsed);
      return signed.startsWith("0x") ? signed.slice(2) : signed;
    }
    const keypair = await Keypair.fromSeed(keys.solanaSeed);
    const raw = Buffer.from(input.unsignedTransaction, "hex");
    if ((raw[0] & 0x80) !== 0) {
      const versioned = VersionedTransaction.deserialize(raw);
      await versioned.sign([keypair]);
      return Buffer.from(versioned.serialize()).toString("hex");
    }
    const tx = Transaction.from(raw);
    await tx.partialSign(keypair);
    const serialized = await Promise.resolve(
      tx.serialize({ requireAllSignatures: true, verifySignatures: true }),
    );
    return Buffer.from(serialized).toString("hex");
  }

  async signRawPayload(input: {
    signWith: string;
    payload: string;
    encoding: "PAYLOAD_ENCODING_HEXADECIMAL" | "PAYLOAD_ENCODING_TEXT_UTF8";
    hashFunction: "HASH_FUNCTION_SHA256" | "HASH_FUNCTION_KECCAK256" | "HASH_FUNCTION_NOT_APPLICABLE";
  }): Promise<{ r: string; s: string; v: string }> {
    if (input.encoding !== "PAYLOAD_ENCODING_HEXADECIMAL") {
      throw new Error("Cosmos signing expects a hexadecimal payload");
    }
    if (input.hashFunction !== "HASH_FUNCTION_SHA256") {
      throw new Error("Cosmos signing expects SHA-256");
    }
    const keys = deriveKeys(await loadMnemonicForAddress(input.signWith));
    const message = Buffer.from(input.payload, "hex");
    const compact = secp256k1.sign(message, keys.cosmos);
    return {
      r: Buffer.from(compact.slice(0, 32)).toString("hex"),
      s: Buffer.from(compact.slice(32, 64)).toString("hex"),
      v: "0",
    };
  }
}

export const mpcProvider = new NexusSigner();
export const walletSigner = mpcProvider;
