import path from "node:path";
import type { NextConfig } from "next";

const monorepoRoot = path.join(process.cwd(), "../..");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  outputFileTracingRoot: monorepoRoot,
  outputFileTracingIncludes: {
    "/*": ["../../packages/server/drizzle/**/*", "../../pnpm-workspace.yaml"],
  },
  transpilePackages: ["@agei/shared", "@agei/chain", "@agei/server"],
  experimental: {
    cpus: 4,
    workerThreads: false,
  },
};

export default nextConfig;
