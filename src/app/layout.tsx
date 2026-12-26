import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import './globals.css';
import { I18nProvider } from '@/components/I18nProvider';
import { ToastProvider } from '@/components/ui';
import { currentActor, currentLocale } from '@/lib/server/session';
import { dirOf } from '@/lib/i18n/config';
import { THEME_BG, THEME_COOKIE, themeOf } from '@/lib/theme';

const theme = async () => themeOf((await cookies()).get(THEME_COOKIE)?.value);

export const generateMetadata = async (): Promise<Metadata> => ({
  title: 'Revenue Mind Video Studio',
  description: 'From a topic, a script or a recording to a finished vertical video.',
  appleWebApp: { capable: true, title: 'RM Studio', statusBarStyle: (await theme()) === 'light' ? 'default' : 'black-translucent' },
  icons: { icon: '/brand/icon-192.png', apple: '/brand/icon-180.png' },
});

export const generateViewport = async (): Promise<Viewport> => ({ themeColor: THEME_BG[await theme()], width: 'device-width', initialScale: 1, viewportFit: 'cover' });

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const actor = await currentActor().catch(() => null);
  const locale = await currentLocale(actor);
  return (
    <html lang={locale} dir={dirOf(locale)} data-theme={await theme()} suppressHydrationWarning>
      <body className="studio-glow min-h-screen">
        <I18nProvider locale={locale}>
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
