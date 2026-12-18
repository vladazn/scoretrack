import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cloud Run wants a self-contained server bundle.
  output: "standalone",
  experimental: {
    serverActions: {
      // Phone photos are big; uploads go through a route handler but keep the
      // body limit generous for the no-JS /lite forms.
      bodySizeLimit: "25mb",
    },
  },
  serverExternalPackages: ["@prisma/client", "sharp", "@google-cloud/storage"],
};

export default nextConfig;
