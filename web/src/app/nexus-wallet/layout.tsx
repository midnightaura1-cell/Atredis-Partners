import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nexus Wallet Apps",
  description: "Separate IBC, Bitcoin, Ethereum, and Solana wallet apps connected to Nexus",
  manifest: "/nexus-wallet.webmanifest",
  applicationName: "Nexus Wallet Apps",
  appleWebApp: {
    capable: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
};

export default function NexusWalletLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
