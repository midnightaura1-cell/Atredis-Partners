import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: [
    "@electric-sql/pglite",
    "pg",
    "@turnkey/sdk-server",
    "bitcoinjs-lib",
    "@solana/web3.js",
  ],
};

export default nextConfig;
