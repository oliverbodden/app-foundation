import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Compile the shared workspace package's TypeScript as part of this app.
  transpilePackages: ["@app/shared"],
  // The phone app's browser build lives in public/app (built by scripts/build-phone-app.mjs).
  // Files are served first; any other /app path is an app screen, so hand it to the app.
  async rewrites() {
    return [
      { source: "/app", destination: "/app/index.html" },
      { source: "/app/:path*", destination: "/app/index.html" },
    ];
  },
};

export default nextConfig;
