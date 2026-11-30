import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  agentRules: false,
  experimental: {
    // Photos may be up to 2 MB (see photoSchema).
    serverActions: { bodySizeLimit: "3mb" },
  },
};

export default nextConfig;
