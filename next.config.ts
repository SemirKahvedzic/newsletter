import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "20mb" },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.ctfassets.net" },
      { protocol: "https", hostname: "downloads.ctfassets.net" },
    ],
  },
  serverExternalPackages: ["sharp", "@react-email/render", "pino", "@anthropic-ai/sdk", "bcryptjs", "mammoth", "docx"],
};

export default nextConfig;
