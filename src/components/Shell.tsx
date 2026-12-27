'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useI18n } from './I18nProvider';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeButton } from './ThemeButton';
import { cx } from './ui';
import { apiFetch } from '@/lib/client/api';
import { rmDict } from './shorts/dict';

export interface ShellActor { name: string; email: string; orgName: string; orgId: string; role: string; isPlatformAdmin: boolean }

/** The short-video studio is the product; the full editor and its libraries stay one level down. */
const MAIN = [{ href: '/shorts', key: 'shorts' }, { href: '/shorts/new', key: 'make' }, { href: '/daily', key: 'daily' }, { href: '/calendar', key: 'calendar' }, { href: '/views', key: 'views' }, { href: '/clients', key: 'clients' }, { href: '/engines', key: 'engines' }, { href: '/shorts/settings', key: 'settings' }] as const;
const NAV: Array<{ href: string; key: string; icon: string; admin?: boolean }> = [
  { href: '/dashboard', key: 'nav.dashboard', icon: '◧' },
  { href: '/projects', key: 'nav.projects', icon: '▤' },
  { href: '/templates', key: 'nav.templates', icon: '❖' },
  { href: '/assets', key: 'nav.assets', icon: '▦' },
  { href: '/brands', key: 'nav.brands', icon: '◐' },
  { href: '/publishing', key: 'nav.publishing', icon: '➤' },
  { href: '/usage', key: 'nav.usage', icon: '◔' },
  { href: '/team', key: 'nav.team', icon: '☷' },
  { href: '/admin', key: 'nav.admin', icon: '⛨', admin: true },
  { href: '/settings', key: 'nav.settings', icon: '⚑' },
];

export function Shell({ actor, children }: { actor: ShellActor; children: ReactNode }) {
  const { t, locale } = useI18n();
  const d = rmDict(locale);
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [orgs, setOrgs] = useState<Array<{ id: string; name: string }>>([]);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    const load = () => { apiFetch<{ orgs: Array<{ id: string; name: string }> }>('/api/auth/me').then((r) => setOrgs(r.orgs)).catch(() => {}); };
    load(); window.addEventListener('rm-clients', load); return () => window.removeEventListener('rm-clients', load);
  }, []);

  const signOut = async () => { await apiFetch('/api/auth/logout', { body: {} }).catch(() => {}); window.location.href = '/login'; };
  const switchOrg = async (orgId: string) => { await apiFetch('/api/auth/switch-org', { body: { orgId } }); window.location.href = '/shorts'; };

  const inMore = NAV.some((n) => path === n.href || path.startsWith(`${n.href}/`));
  const on = (href: string) => (href === '/shorts' ? path === '/shorts' || (/^\/shorts\/[^/]+$/.test(path) && !['/shorts/new', '/shorts/settings'].includes(path)) : path === href || path.startsWith(`${href}/`));
  const item = (active: boolean) => cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', active ? 'bg-panel-3 text-ink shadow-[inset_2px_0_0_var(--color-accent-2)] rtl:shadow-[inset_-2px_0_0_var(--color-accent-2)]' : 'text-ink-2 hover:bg-panel-2 hover:text-ink');

  const nav = (
    <nav className="scroll-thin flex h-full flex-col gap-1 overflow-y-auto p-3" aria-label="Main">
      <Link href="/shorts" className="mb-5 block px-2 pt-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-lockup.png" alt="RevenueMind" className="h-9 w-auto" />
        <span className="mt-1.5 block text-xs text-mute">Video Studio</span>
      </Link>
      {orgs.length > 1 && <div className="mb-4"><select className="field text-sm font-semibold" value={actor.orgId} onChange={(e) => switchOrg(e.target.value)} aria-label={t('nav.workspace')} data-testid="workspace">{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>}
      {MAIN.map((n) => <Link key={n.href} href={n.href} aria-current={on(n.href) ? 'page' : undefined} className={item(on(n.href))}>{d.nav[n.key]}</Link>)}
      <details className="mt-3" open={inMore || undefined}>
        <summary className="cursor-pointer rounded-xl px-3 py-2 text-xs text-mute hover:text-ink">{d.nav.more}</summary>
        <div className="mt-1 space-y-0.5">
          {NAV.filter((n) => !n.admin || actor.isPlatformAdmin).map((n) => {
            const active = path === n.href || path.startsWith(`${n.href}/`);
            return <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined} className={item(active)}><span className={cx('w-4 text-center', active && 'text-accent-2')} aria-hidden>{n.icon}</span>{t(n.key)}</Link>;
          })}
        </div>
      </details>
      <div className="mt-auto space-y-3 border-t border-line pt-3">
        {orgs.length < 2 && <div className="truncate px-1 text-xs text-mute">{actor.orgName}</div>}
        <ThemeButton />
        <LanguageSwitcher />
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{actor.name}</div>
            <div className="truncate text-xs text-mute">{t(`team.roles.${actor.role}`)}</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={signOut}>{t('auth.signOut')}</button>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-e border-line bg-panel/80 backdrop-blur lg:block">{nav}</aside>
      {open && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={cx('fixed inset-y-0 start-0 z-50 w-72 border-e border-line bg-panel transition-transform lg:hidden', open ? 'translate-x-0' : 'ltr:-translate-x-full rtl:translate-x-full')}>{nav}</aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-bg/80 px-4 py-3 backdrop-blur lg:hidden">
          <button className="btn btn-ghost btn-sm btn-icon h-10 w-10" onClick={() => setOpen(true)} aria-label="Menu">☰</button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <Link href="/shorts"><img src="/brand/logo-lockup.png" alt="RevenueMind Video Studio" className="h-7 w-auto" /></Link>
          {orgs.length > 1 && <Link href="/clients" className="ms-auto min-w-0 truncate rounded-full border border-line-2 px-3 py-1.5 text-sm font-semibold" dir="auto">{actor.orgName}</Link>}
          <span className={orgs.length > 1 ? undefined : 'ms-auto'}><ThemeButton compact /></span>
        </header>
        <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 pb-24 pt-6 md:px-8 md:pt-8 lg:pb-8">{children}</main>
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Quick">
          {([['/shorts', d.nav.shorts], ['/daily', d.nav.dailyShort], ['/shorts/new', d.nav.makeShort], ['/calendar', d.nav.calendarShort], ['/views', d.nav.views]] as const).map(([href, label]) => (
            <Link key={href} href={href} aria-current={on(href) ? 'page' : undefined} className={cx('relative grid h-[4.5rem] place-items-center text-sm font-semibold', href === '/shorts/new' ? 'text-accent-2' : on(href) ? 'text-ink' : 'text-mute')}>
              {on(href) && <span className="absolute inset-x-3 top-0 h-0.5 bg-gradient-to-r from-transparent via-accent-2 to-transparent" aria-hidden />}{label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
