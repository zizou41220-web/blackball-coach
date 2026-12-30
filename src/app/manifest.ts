import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Blackball Coach',
    short_name: 'Blackball',
    description:
      'Analyse vidéo IA côté client, suivi de posture et simulateur de visée 2D pour le billard anglais (Blackball).',
    start_url: `${basePath}/`,
    scope: `${basePath}/`,
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#090c0b',
    theme_color: '#0f3627',
    lang: 'fr',
    icons: [
      {
        src: `${basePath}/icons/icon-192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${basePath}/icons/icon-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: `${basePath}/icons/icon.svg`,
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
