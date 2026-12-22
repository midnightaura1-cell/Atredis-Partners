import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nexus IBC Wallet",
  description: "Cosmos Hub and IBC wallet connected to Nexus",
  manifest: "/nexus-wallet-ibc.webmanifest",
  applicationName: "Nexus IBC Wallet",
  appleWebApp: { capable: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
};

export default function IbcWalletLayout({ children }: { children: React.ReactNode }) {
  return children;
}
