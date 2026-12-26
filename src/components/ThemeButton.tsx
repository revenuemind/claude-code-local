'use client';
import { useEffect, useState } from 'react';
import { calDict } from './calendar/dict';
import { useI18n } from './I18nProvider';
import { cx } from './ui';
import { THEME_BG, THEME_COOKIE, type Theme } from '@/lib/theme';

/** Light or dark background. The choice is kept in a cookie, so the next page already arrives in the right colors. */
export function ThemeButton({ compact }: { compact?: boolean }) {
  const { locale } = useI18n(); const [theme, setTheme] = useState<Theme>('dark'); const c = calDict(locale).theme;
  useEffect(() => {
    const read = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'); read();
    const o = new MutationObserver(read); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); return () => o.disconnect();
  }, []);
  const set = (t: Theme) => {
    document.documentElement.dataset.theme = t; document.cookie = `${THEME_COOKIE}=${t}; path=/; max-age=31536000; samesite=lax`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_BG[t]);
  };
  const other = theme === 'light' ? 'dark' : 'light';
  if (compact) return <button type="button" className="btn btn-ghost btn-icon h-10 w-10" onClick={() => set(other)} aria-label={c[other]} title={c[other]} data-testid="theme"><Icon of={other} /></button>;
  return (
    <div className="flex gap-1 rounded-xl border border-line bg-panel-2 p-1" role="radiogroup">
      {(['light', 'dark'] as const).map((t) => <button type="button" key={t} role="radio" aria-checked={theme === t} onClick={() => set(t)} data-testid={`theme-${t}`} className={cx('flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-1.5 text-xs font-semibold transition-colors', theme === t ? 'bg-panel text-ink shadow-sm ring-1 ring-line' : 'text-mute hover:text-ink')}><Icon of={t} />{c[t]}</button>)}
    </div>
  );
}
const Icon = ({ of }: { of: Theme }) => (
  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {of === 'light' ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> : <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />}
  </svg>
);
