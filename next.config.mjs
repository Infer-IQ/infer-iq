/** @type {import('next').NextConfig} */
const config = {
  serverExternalPackages: [
    "@libsql/client",
    "libsql",
    "@pm-amm/sdk",
    "@anchor-lang/core",
    "@solana/spl-token",
    "@solana/web3.js",
  ],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};
export default config;
