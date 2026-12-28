import type { NextConfig } from "next";
import packageJson from "./package.json";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: { unoptimized: true },
  env: {
    APP_VERSION: packageJson.version,
  },
  // Production is a static export served by the Worker; `next dev` forwards the API to `yarn dev:api`
  ...(process.env.NODE_ENV === "production"
    ? { output: "export" }
    : {
        rewrites: async () => [
          { source: "/api/:path*", destination: "http://localhost:8790/api/:path*" },
        ],
      }),
};

export default nextConfig;
