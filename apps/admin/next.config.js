/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // load only the icons we use instead of all ~9,000 (this was most of the compile time)
  experimental: { optimizePackageImports: ['@phosphor-icons/react'], instrumentationHook: true, staleTimes: { dynamic: 30, static: 180 } },
  async headers() {
    return [
      { source: '/map/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] },
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'Referrer-Policy', value: 'same-origin' }, { key: 'X-Content-Type-Options', value: 'nosniff' }] },
    ];
  },
};
module.exports = nextConfig;
