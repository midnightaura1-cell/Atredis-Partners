import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nexus Bitcoin Wallet",
  description: "Bitcoin wallet connected to Nexus",
  manifest: "/nexus-wallet-bitcoin.webmanifest",
  applicationName: "Nexus Bitcoin Wallet",
  appleWebApp: { capable: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
};

export default function BitcoinWalletLayout({ children }: { children: React.ReactNode }) {
  return children;
}
