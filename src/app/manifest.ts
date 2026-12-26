import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Revenue Mind Video Studio', short_name: 'RM Studio', start_url: '/shorts', display: 'standalone', background_color: '#090a0c', theme_color: '#090a0c', dir: 'rtl', lang: 'he',
    icons: [{ src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  };
}
