/**
 * Client-safe Turnkey kit account mapping.
 * Never invents addresses.
 */
import { TURNKEY_ACCOUNTS, type WalletChain } from "./config";

export const KIT_WALLET_NAME = "Nexus Mainnet Wallet";

export const KIT_CREATE_ACCOUNTS = TURNKEY_ACCOUNTS.map((account) => ({
  curve: account.curve as "CURVE_SECP256K1" | "CURVE_ED25519",
  pathFormat: "PATH_FORMAT_BIP32" as const,
  path: account.path,
  addressFormat: account.addressFormat as
    | "ADDRESS_FORMAT_BITCOIN_MAINNET_P2WPKH"
    | "ADDRESS_FORMAT_ETHEREUM"
    | "ADDRESS_FORMAT_SOLANA"
    | "ADDRESS_FORMAT_COSMOS",
}));

export function chainFromAddressFormat(
  addressFormat: string | undefined,
): WalletChain | null {
  switch (addressFormat) {
    case "ADDRESS_FORMAT_BITCOIN_MAINNET_P2WPKH":
    case "ADDRESS_FORMAT_BITCOIN_MAINNET_P2PKH":
    case "ADDRESS_FORMAT_BITCOIN_MAINNET_P2SH":
    case "ADDRESS_FORMAT_BITCOIN_MAINNET_P2WSH":
    case "ADDRESS_FORMAT_BITCOIN_MAINNET_P2TR":
      return "bitcoin";
    case "ADDRESS_FORMAT_ETHEREUM":
      return "ethereum";
    case "ADDRESS_FORMAT_SOLANA":
      return "solana";
    case "ADDRESS_FORMAT_COSMOS":
      return "cosmos";
    default:
      return null;
  }
}

export function isTestnetBitcoinFormat(addressFormat: string | undefined): boolean {
  return Boolean(addressFormat?.includes("BITCOIN_TESTNET"));
}

export function transactionTypeForChain(
  chain: WalletChain,
): "TRANSACTION_TYPE_BITCOIN" | "TRANSACTION_TYPE_ETHEREUM" | "TRANSACTION_TYPE_SOLANA" {
  if (chain === "bitcoin") return "TRANSACTION_TYPE_BITCOIN";
  if (chain === "ethereum") return "TRANSACTION_TYPE_ETHEREUM";
  if (chain === "solana") return "TRANSACTION_TYPE_SOLANA";
  throw new Error(
    "Cosmos signing and broadcast are not end-to-end verified yet. Transfers remain disabled.",
  );
}

export function missingKitAccounts(
  formats: Array<string | undefined>,
): Array<(typeof KIT_CREATE_ACCOUNTS)[number]> {
  const present = new Set(
    formats
      .map((format) => chainFromAddressFormat(format))
      .filter((chain): chain is WalletChain => chain != null),
  );
  return KIT_CREATE_ACCOUNTS.filter((account) => {
    const chain = chainFromAddressFormat(account.addressFormat);
    return chain != null && !present.has(chain);
  });
}
