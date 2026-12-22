/**
 * Turnkey MPC provider client.
 * Private keys / signing shares never leave Turnkey and never reach the frontend.
 */
import { Turnkey } from "@turnkey/sdk-server";
import { TURNKEY_ACCOUNTS, turnkeyConfigured } from "./config";

export type ProvisionedAccount = {
  chain: "bitcoin" | "ethereum" | "solana" | "cosmos";
  address: string;
  path: string;
  addressFormat: string;
  curve: string;
};

export class TurnkeyProvider {
  isConfigured(): boolean {
    return turnkeyConfigured();
  }

  private client() {
    if (!this.isConfigured()) {
      throw new Error(
        "Turnkey MPC is not configured. Set TURNKEY_ORGANIZATION_ID, TURNKEY_API_PUBLIC_KEY, and TURNKEY_API_PRIVATE_KEY.",
      );
    }
    const turnkey = new Turnkey({
      apiBaseUrl: "https://api.turnkey.com",
      defaultOrganizationId: process.env.TURNKEY_ORGANIZATION_ID!.trim(),
      apiPublicKey: process.env.TURNKEY_API_PUBLIC_KEY!.trim(),
      apiPrivateKey: process.env.TURNKEY_API_PRIVATE_KEY!.trim(),
    });
    return turnkey.apiClient();
  }

  async createUserWallet(walletName: string): Promise<{
    walletId: string;
    accounts: ProvisionedAccount[];
  }> {
    const api = this.client();
    const result = await api.createWallet({
      walletName,
      accounts: TURNKEY_ACCOUNTS.map((a) => ({
        curve: a.curve as "CURVE_SECP256K1" | "CURVE_ED25519",
        pathFormat: "PATH_FORMAT_BIP32" as const,
        path: a.path,
        addressFormat: a.addressFormat as
          | "ADDRESS_FORMAT_BITCOIN_MAINNET_P2WPKH"
          | "ADDRESS_FORMAT_ETHEREUM"
          | "ADDRESS_FORMAT_SOLANA"
          | "ADDRESS_FORMAT_COSMOS",
      })),
    });

    const addresses = result.addresses ?? [];
    if (addresses.length !== TURNKEY_ACCOUNTS.length) {
      throw new Error("Turnkey did not return all requested addresses");
    }

    return {
      walletId: result.walletId,
      accounts: TURNKEY_ACCOUNTS.map((meta, i) => ({
        chain: meta.chain,
        address: addresses[i],
        path: meta.path,
        addressFormat: meta.addressFormat,
        curve: meta.curve,
      })),
    };
  }

  async signTransaction(input: {
    signWith: string;
    unsignedTransaction: string;
    type:
      | "TRANSACTION_TYPE_BITCOIN"
      | "TRANSACTION_TYPE_ETHEREUM"
      | "TRANSACTION_TYPE_SOLANA";
  }): Promise<string> {
    const api = this.client();
    const result = await api.signTransaction({
      signWith: input.signWith,
      unsignedTransaction: input.unsignedTransaction,
      type: input.type,
    });
    if (!result.signedTransaction) {
      throw new Error("Turnkey returned no signed transaction");
    }
    return result.signedTransaction;
  }

  async signRawPayload(input: {
    signWith: string;
    payload: string;
    encoding: "PAYLOAD_ENCODING_HEXADECIMAL" | "PAYLOAD_ENCODING_TEXT_UTF8";
    hashFunction:
      | "HASH_FUNCTION_SHA256"
      | "HASH_FUNCTION_KECCAK256"
      | "HASH_FUNCTION_NOT_APPLICABLE";
  }): Promise<{ r: string; s: string; v: string }> {
    const api = this.client();
    const result = await api.signRawPayload({
      signWith: input.signWith,
      payload: input.payload,
      encoding: input.encoding,
      hashFunction: input.hashFunction,
    });
    return { r: result.r, s: result.s, v: result.v };
  }
}

export const mpcProvider = new TurnkeyProvider();
