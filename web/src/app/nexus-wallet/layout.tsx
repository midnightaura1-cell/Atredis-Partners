import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nexus Wallet",
  description: "Nexus wallet for IBC, Bitcoin, Ethereum, and Solana",
  manifest: "/nexus-wallet.webmanifest",
  applicationName: "Nexus Wallet",
};

export default function NexusWalletLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
