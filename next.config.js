// Posters uploaded to our own API (plain http on a developer's machine).
const api = process.env.NEXT_PUBLIC_TICKETS_BCKEND_URL ? new URL(process.env.NEXT_PUBLIC_TICKETS_BCKEND_URL) : null;
const uploads = api
  ? [{ protocol: api.protocol.slice(0, -1), hostname: api.hostname, port: api.port, pathname: '/uploads/**' }]
  : [];

/** @type {import('next').NextConfig} */
const nextConfig = {
    images: {
        remotePatterns: [
          ...uploads,
          {
            protocol: 'https',
            hostname: 'rgtickets.com',
            port: '',
            pathname: '/**',
          },
          {
            protocol: 'https',
            hostname: 'mobile.igihe.com',
            port: '',
            pathname: '/**',
          },
          {
            protocol: 'https',
            hostname: 'www.igihe.com',
            port: '',
            pathname: '/**',
          },
          {
            protocol: 'https',
            hostname: 'firebasestorage.googleapis.com',
            port: '',
            pathname: '/**',
          },
          {
            protocol: 'https',
            hostname: 'images.unsplash.com',
            port: '',
            pathname: '/**',
          },
          // Organisers paste their own poster URLs, so any https host is allowed.
          {
            protocol: 'https',
            hostname: '**',
          },

          
        ],
      },
}

module.exports = nextConfig
