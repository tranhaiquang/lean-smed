import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SMED Changeover',
    short_name: 'SMED',
    start_url: '/',
    display: 'standalone',
    icons: [192, 512].map((size) => ({
      src: `/smed-${size}.png`, sizes: `${size}x${size}`, type: 'image/png',
    })),
  };
}
