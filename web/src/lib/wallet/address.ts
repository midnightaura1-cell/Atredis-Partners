import { PublicKey } from "@solana/web3.js";
import { bech32 } from "bech32";
import type { WalletChain } from "./config";

export function validateAddress(chain: WalletChain, address: string): void {
  const value = address.trim();
  if (!value) throw new Error("Recipient address is required");

  switch (chain) {
    case "bitcoin": {
      // Testnet only: tb1…, m/n…, or 2…
      const ok =
        /^tb1[ac-hj-np-z02-9]{11,71}$/i.test(value) ||
        /^[mn2][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(value);
      if (!ok) throw new Error("Invalid Bitcoin testnet address");
      return;
    }
    case "ethereum": {
      if (!/^0x[0-9a-fA-F]{40}$/.test(value)) {
        throw new Error("Invalid Ethereum address");
      }
      return;
    }
    case "solana": {
      try {
        PublicKey.isOnCurve(new PublicKey(value).toBytes());
      } catch {
        throw new Error("Invalid Solana address");
      }
      return;
    }
    case "cosmos": {
      try {
        const decoded = bech32.decode(value);
        if (decoded.prefix !== "cosmos") {
          throw new Error("Cosmos Hub addresses must use the cosmos prefix");
        }
      } catch {
        throw new Error("Invalid Cosmos address");
      }
      return;
    }
    default:
      throw new Error("Unsupported chain");
  }
}
