/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: process.cwd(),
  reactStrictMode: true,
  images: { unoptimized: true },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: '/classic' },
        { source: '/index.html', destination: '/classic' },
        { source: '/:page(admin|changeovers|kaizen|models|new|prep|quality|reports|sop)', destination: '/classic' },
        { source: '/co/:id', destination: '/classic' },
        { source: '/favicon.png', destination: '/smed-192.png' },
        { source: '/apple-touch-icon.png', destination: '/smed-192.png' },
      ],
    };
  },
};

export default nextConfig;
