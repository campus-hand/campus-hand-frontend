import type { NextConfig } from 'next';
import { SecurityHeaders } from './src/lib/security-headers';

const security = new SecurityHeaders({
  apiUrl: process.env.NEXT_PUBLIC_API_URL,
  dev: process.env.NODE_ENV === 'development',
});

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: security.common() },
      // The strict pages get their CSP (with a nonce) from src/proxy.ts.
      {
        source: SecurityHeaders.relaxedSource(),
        headers: [{ key: 'Content-Security-Policy', value: security.relaxedCsp() }],
      },
    ];
  },
};

export default nextConfig;
