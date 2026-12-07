import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // sharp ships native binaries; keep it out of the bundler (Next also does this by default).
  serverExternalPackages: ["sharp"],
};

export default nextConfig;
