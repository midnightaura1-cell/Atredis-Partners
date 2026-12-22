import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nexus Fiat",
  description: "Fiat account connected to Nexus",
  manifest: "/nexus-wallet-fiat.webmanifest",
  applicationName: "Nexus Fiat",
  appleWebApp: { capable: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
};

export default function FiatWalletLayout({ children }: { children: React.ReactNode }) {
  return children;
}
