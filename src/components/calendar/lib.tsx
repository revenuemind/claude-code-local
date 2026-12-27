'use client';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { cx, useToast } from '@/components/ui';
import { errorText, fill, rmDict } from '@/components/shorts/dict';
import { apiFetch, assetUrl } from '@/lib/client/api';
import { network, NETWORKS, type VideoFacts } from '@/lib/publishing/networks';
import { addDays, addMonths, dayOf, moment, monthDays, slotsOf, timeOf, type Slot } from '@/lib/rm/calendar';
import type { PublishSettings } from '@/lib/rm/publish-settings';
import { calDict } from './dict';

export interface Target { id: string; network: string; accountId: string | null; account: string | null; practice: boolean; title: string; caption: string; thread: string[]; hashtags: string[]; status: string; url: string | null; error: string | null; costUsd: number; scheduledAt: string | null }
export interface Post { id: string; shortId: string | null; videoAssetId: string; thumbAssetId: string | null; title: string; caption: string; hashtags: string[]; aiMade: boolean; opening: number; language: string; scheduledAt: string | null; status: string; state: string; targets: Target[] }
export interface NetAccount { id: string; name: string; practice: boolean; expiresAt: string | null }
export interface NetView { id: string; redirect: string | null; appReady: boolean; accounts: NetAccount[] }
/** One place a video goes to: a network with an account, or a network that the owner posts to by hand. */
export interface Choice { network: string; accountId: string | null }
export interface VideoItem { videoAssetId: string; shortId: string | null; thumbAssetId: string | null; name: string; title: string; caption: string; hashtags: string[]; language: string; aiMade: boolean; facts: VideoFacts; texts?: Record<string, { title: string; caption: string }>; thread?: string[]; /** Which opening is offered, and the version that starts from the strongest moment. */ opening?: 1 | 2; second?: Second | null }
export interface Second { videoAssetId: string; scene: number; heading: string; seconds: number; mb: number }

export { fill };
export function useCal() { const i = useI18n(); return { ...i, c: useMemo(() => calDict(i.locale), [i.locale]), he: i.locale === 'he' }; }
export const useNetName = () => { const { he } = useCal(); return useCallback((id: string) => network(id).name[he ? 'he' : 'en'], [he]); };

export function useDo() {
  const toast = useToast(); const { c, locale } = useCal(); const name = useNetName(); const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async <T,>(key: string, fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(key);
    try { const r = await fn(); if (ok) toast('ok', ok); return r; } catch (e) {
      const m = (e as Error).message; const p = m.match(/^problem:(\w+):([\w-]+)/); const cost = m.match(/^cost:([\d.]+)/);
      toast('error', p ? fill(c.problem[p[1]], { n: name(p[2]) }) : cost ? fill(c.cost, { n: cost[1] }) : c.err[m] ?? errorText(rmDict(locale), m)); return undefined;
    } finally { setBusy(null); }
  }, [toast, c, locale, name]);
  return { busy, run };
}

/** Settings, networks and the times that are already taken: what every calendar screen needs. */
export function useSetup() {
  const [settings, setSettings] = useState<PublishSettings | null>(null); const [nets, setNets] = useState<NetView[] | null>(null); const [posts, setPosts] = useState<Post[]>([]);
  const load = useCallback(async () => {
    const from = new Date(Date.now() - 40 * 86_400_000).toISOString(); const to = new Date(Date.now() + 400 * 86_400_000).toISOString();
    const [s, n, p] = await Promise.all([apiFetch<{ settings: PublishSettings }>('/api/posts/settings'), apiFetch<{ networks: NetView[] }>('/api/posts/networks'), apiFetch<{ posts: Post[] }>(`/api/posts?from=${from}&to=${to}`)]);
    setSettings(s.settings); setNets(n.networks); setPosts(p.posts);
  }, []);
  useEffect(() => { void load().catch(() => {}); }, [load]);
  const busyTimes = useMemo(() => posts.filter((p) => p.status !== 'canceled' && p.scheduledAt).map((p) => p.scheduledAt!), [posts]);
  return { settings, setSettings, nets, setNets, posts, busyTimes, load };
}
/** The networks ticked for a new video, each with its first account if it has one. */
export const firstChoices = (ids: string[], nets: NetView[]): Choice[] => ids.filter((id) => NETWORKS.some((n) => n.id === id)).map((id) => ({ network: id, accountId: nets.find((n) => n.id === id)?.accounts.find((a) => !a.practice)?.id ?? null }));

const PALE: Record<string, string> = { youtube: '#e0362c', instagram: '#c13584', facebook: '#1877f2', tiktok: '#10a7a1', linkedin: '#0a66c2', x: '#5c666c', telegram: '#2596d1', bluesky: '#1683f0', vimeo: '#1595bd', dailymotion: '#5a5ad6', threads: '#5c666c', pinterest: '#c8232c', whatsapp: '#1f9d55', 'google-business': '#3478e5', snapchat: '#a88d00', reddit: '#d9480f', rumble: '#5c8a1e', medium: '#5c666c' };
/** A small mark for a network: its color and first letters. The networks' own logos stay out of a public repository. */
export function NetMark({ id, className }: { id: string; className?: string }) {
  const n = network(id).name.en; const short = id === 'youtube' ? 'YT' : id === 'instagram' ? 'IG' : id === 'linkedin' ? 'in' : id === 'tiktok' ? 'TT' : id === 'whatsapp' ? 'WA' : id === 'google-business' ? 'G' : id === 'x' ? 'X' : n.slice(0, id === 'facebook' ? 1 : 2);
  return <span aria-hidden className={cx('inline-grid h-5 w-5 shrink-0 place-items-center rounded-md text-[10px] font-bold leading-none text-white', className)} style={{ background: PALE[id] }} dir="ltr">{short}</span>;
}

export function Thumb({ id, className }: { id: string | null; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <span className={cx('frame block shrink-0', className)}>{id && <img src={assetUrl(id)} alt="" loading="lazy" />}</span>;
}

export function useClock(tz: string) {
  const { locale } = useI18n();
  return useMemo(() => {
    const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, o);
    return {
      time: (d: string) => timeOf(d, tz),
      day: (day: string) => f({ weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`)),
      full: (d: string) => `${f({ weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }).format(new Date(d))} ${timeOf(d, tz)}`,
      month: (m: string) => f({ month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-15T12:00:00Z`)),
    };
  }, [locale, tz]);
}

/** A month to move through. Every screen draws its own day cells. */
export function Month({ month, onMonth, cell, className }: { month: string; onMonth: (m: string) => void; cell: (day: string, inMonth: boolean) => ReactNode; className?: string }) {
  const { c } = useCal(); const clock = useClock('UTC');
  return (
    <div className={className}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" className="btn btn-ghost btn-icon h-10 w-10" onClick={() => onMonth(addMonths(month, -1))} aria-label={c.prev}><span className="rtl:rotate-180">‹</span></button>
        <h2 className="font-display font-bold" aria-live="polite">{clock.month(month)}</h2>
        <button type="button" className="btn btn-ghost btn-icon h-10 w-10" onClick={() => onMonth(addMonths(month, 1))} aria-label={c.next}><span className="rtl:rotate-180">›</span></button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-mute">{c.days.map((d, i) => <span key={i} className="py-1" title={c.daysFull[i]}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">{monthDays(month).map((d) => <div key={d} className="min-w-0">{cell(d, d.startsWith(month))}</div>)}</div>
    </div>
  );
}

/** Pick a day, then one of its free hours, or type any other hour. */
export function SlotPicker({ value, onPick, settings, busy }: { value: string | null; onPick: (at: string) => void; settings: PublishSettings; busy: string[] }) {
  const { c } = useCal(); const tz = settings.timeZone; const clock = useClock(tz); const today = dayOf(Date.now(), tz);
  const taken = useMemo(() => busy.filter((b) => b !== value), [busy, value]);
  const [day, setDay] = useState(() => value ? dayOf(value, tz) : firstFree(settings, taken, today)); const [month, setMonth] = useState(day.slice(0, 7)); const [other, setOther] = useState('');
  const freeDays = useMemo(() => new Set(slotsOf(monthDays(month), settings.hours, taken, tz).filter((s) => !s.taken).map((s) => s.day)), [month, settings.hours, taken, tz]);
  const slots = slotsOf([day], settings.hours, taken, tz);
  const custom = other && moment(day, other, tz); const okCustom = custom && custom.getTime() > Date.now();
  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_190px]">
      <Month month={month} onMonth={setMonth} cell={(d, inMonth) => {
        const gone = d < today;
        return <button type="button" disabled={gone} aria-pressed={d === day} onClick={() => setDay(d)} className={cx('mx-auto grid h-10 w-10 place-items-center rounded-full text-sm tabular-nums transition-colors', d === day ? 'bg-accent font-bold text-accent-ink' : gone ? 'text-mute/40' : freeDays.has(d) ? 'bg-panel-3 font-semibold text-ink hover:bg-line-2/60' : 'text-ink-2 hover:bg-panel-2', !inMonth && d !== day && 'opacity-50')}>{Number(d.slice(8))}</button>;
      }} />
      <div>
        <h3 className="mb-2 text-sm font-semibold">{clock.day(day)}</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
          {slots.map((s) => <button type="button" key={s.at} disabled={s.taken} onClick={() => onPick(s.at)} className={cx('btn btn-lg tc !min-h-11 !py-2', s.at === value ? 'btn-primary' : 'btn-ghost')}>{s.time}{s.taken && <span className="font-sans text-xs font-normal">{c.pick.taken}</span>}</button>)}
        </div>
        {!slots.some((s) => !s.taken) && <p className="text-sm text-mute">{c.pick.none}</p>}
        <label className="mt-4 block"><span className="label">{c.pick.other}</span><span className="flex gap-2"><input type="time" className="field tc" value={other} onChange={(e) => setOther(e.target.value)} /><button type="button" className="btn btn-ghost" disabled={!okCustom} onClick={() => custom && onPick(custom.toISOString())}>{c.pick.set}</button></span></label>
      </div>
    </div>
  );
}
function firstFree(s: PublishSettings, busy: string[], today: string): string {
  for (let i = 0; i < 60; i++) { const d = addDays(today, i); if (slotsOf([d], s.hours, busy, s.timeZone).some((x: Slot) => !x.taken)) return d; }
  return today;
}

/** Networks as buttons. With several accounts on a network, each account is a button of its own. */
export function NetPicker({ nets, value, onChange }: { nets: NetView[]; value: Choice[]; onChange: (v: Choice[]) => void }) {
  const { c } = useCal(); const name = useNetName(); const [all, setAll] = useState(false);
  const on = (n: string, a: string | null) => value.some((v) => v.network === n && v.accountId === a);
  // Without a real account the owner posts there by hand, also when there is a practice account beside it.
  const list = nets.flatMap((n) => [...(n.accounts.some((a) => !a.practice) ? [] : [{ n: n.id, a: null as string | null, label: c.self }]), ...n.accounts.map((a) => ({ n: n.id, a: a.id as string | null, label: a.practice ? c.practice : a.name }))]);
  const first = list.filter((o) => ['youtube', 'instagram', 'tiktok', 'facebook', 'linkedin', 'x', 'telegram'].includes(o.n) || on(o.n, o.a) || o.a); const shown = all ? list : first;
  return (
    <div className="flex flex-wrap gap-2">
      {shown.map((o) => <button type="button" key={`${o.n}${o.a}`} aria-pressed={on(o.n, o.a)} onClick={() => onChange(on(o.n, o.a) ? value.filter((v) => !(v.network === o.n && v.accountId === o.a)) : [...value, { network: o.n, accountId: o.a }])}
        className={cx('flex min-h-11 items-center gap-2 rounded-xl border px-3 text-start text-sm transition-colors', on(o.n, o.a) ? 'border-accent bg-accent/15 font-semibold text-ink' : 'border-line text-ink-2 hover:border-line-2')}>
        <NetMark id={o.n} /><span>{name(o.n)}<span className="block text-[11px] font-normal leading-tight text-mute"><bdi>{o.label}</bdi></span></span></button>)}
      {list.length > first.length && <button type="button" className="min-h-11 px-2 text-sm text-cyan" onClick={() => setAll(!all)}>{all ? c.act.close : `+${list.length - first.length}`}</button>}
    </div>
  );
}

export const targetBody = (choices: Choice[], texts: Record<string, { title?: string; caption?: string }> = {}) => choices.map((x) => ({ ...x, ...texts[x.network] }));
