import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: [
    "@electric-sql/pglite",
    "pg",
    "bitcoinjs-lib",
    "@solana/web3.js",
  ],
};

export default nextConfig;
