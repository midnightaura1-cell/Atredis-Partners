import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nexus Ethereum Wallet",
  description: "Ethereum wallet connected to Nexus",
  manifest: "/nexus-wallet-ethereum.webmanifest",
  applicationName: "Nexus Ethereum Wallet",
  appleWebApp: { capable: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
};

export default function EthereumWalletLayout({ children }: { children: React.ReactNode }) {
  return children;
}
