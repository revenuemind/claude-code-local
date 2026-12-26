import type { Metadata, Viewport } from 'next';
import './globals.css';
import { I18nProvider } from '@/components/I18nProvider';
import { ToastProvider } from '@/components/ui';
import { currentActor, currentLocale } from '@/lib/server/session';
import { dirOf } from '@/lib/i18n/config';

export const metadata: Metadata = {
  title: 'Revenue Mind Video Studio',
  description: 'From a topic, a script or a recording to a finished vertical video.',
  appleWebApp: { capable: true, title: 'RM Studio', statusBarStyle: 'black-translucent' },
  icons: { icon: '/brand/icon-192.png', apple: '/brand/icon-180.png' },
};

export const viewport: Viewport = { themeColor: '#090a0c', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const actor = await currentActor().catch(() => null);
  const locale = await currentLocale(actor);
  return (
    <html lang={locale} dir={dirOf(locale)} suppressHydrationWarning>
      <body className="studio-glow min-h-screen">
        <I18nProvider locale={locale}>
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
