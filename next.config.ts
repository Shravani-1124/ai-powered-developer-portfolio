import type { NextConfig } from "next";

function portfolioImages(): NextConfig["images"] {
  const raw = process.env.SUPABASE_URL?.trim();

  if (!raw) {
    return undefined;
  }

  try {
    const url = new URL(raw);

    return {
      remotePatterns: [
        {
          protocol: url.protocol === "http:" ? "http" : "https",
          hostname: url.hostname,
          pathname: "/storage/v1/object/public/portfolio-images/**",
        },
      ],
    };
  } catch {
    return undefined;
  }
}

const nextConfig: NextConfig = {
  async redirects() {
    return [{ source: "/about", destination: "/", permanent: false }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  agentRules: false,
  images: portfolioImages(),
  experimental: {
    agentUpgrade: false,
    authInterrupts: true,
    proxyClientMaxBodySize: "6mb",
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
