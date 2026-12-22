import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nexus Solana Wallet",
  description: "Solana wallet connected to Nexus",
  manifest: "/nexus-wallet-solana.webmanifest",
  applicationName: "Nexus Solana Wallet",
  appleWebApp: { capable: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
};

export default function SolanaWalletLayout({ children }: { children: React.ReactNode }) {
  return children;
}
