import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Traced, self-contained server bundle for the Docker runtime stage.
  output: 'standalone',
  outputFileTracingRoot: new URL('../../', import.meta.url).pathname,
  // This repository documents itself in README.md; no generated agent files.
  agentRules: false,

  // @devlink/contracts ships TypeScript source through the workspace; Next
  // compiles it as part of the app rather than requiring a prebuilt bundle.
  transpilePackages: ['@devlink/contracts'],

  experimental: {
    // Tree-shakes barrel-file imports (lucide-react in particular) so the
    // client bundle only carries the icons that are actually used.
    optimizePackageImports: ['lucide-react', 'date-fns', 'radix-ui'],
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
