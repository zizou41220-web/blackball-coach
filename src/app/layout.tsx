import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PwaRegister } from '@/components/PwaRegister';
import { NavigationShell } from '@/components/NavigationShell';
import { OnboardingModal } from '@/components/OnboardingModal';

const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');

export const metadata: Metadata = {
  title: 'Blackball Coach — Analyse & Visée 2D',
  description:
    'Application web progressive dédiée au billard anglais (Blackball) : analyse vidéo IA locale, exercices correctifs, suivi Avant/Après et simulateur de fractions de bille.',
  applicationName: 'Blackball Coach',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Blackball Coach',
  },
  icons: {
    icon: [
      { url: `${basePath}/icons/icon.svg`, type: 'image/svg+xml' },
      { url: `${basePath}/icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: `${basePath}/icons/icon-192.png`, sizes: '192x192', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#0f3627',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="dark">
      <body className="min-h-screen bg-anthracite-950 text-slate-100 antialiased selection:bg-cuegold-500/30 selection:text-cuegold-400">
        <PwaRegister />
        <NavigationShell>{children}</NavigationShell>
        <OnboardingModal />
      </body>
    </html>
  );
}
