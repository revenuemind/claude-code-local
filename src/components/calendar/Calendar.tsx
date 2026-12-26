'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { cx, Modal, Spinner } from '@/components/ui';
import { Busy, usePoll } from '@/components/shorts/lib';
import { apiFetch } from '@/lib/client/api';
import { addDays, dayOf, moment, monthDays, slotsOf, timeOf } from '@/lib/rm/calendar';
import type { PublishSettings } from '@/lib/rm/publish-settings';
import { dropped } from './Composer';
import { fill, Month, NetMark, Thumb, useCal, useClock, useDo, type NetView, type Post } from './lib';
import { PostView, STATE_TONE } from './PostView';

interface Data { posts: Post[]; waiting: Post[] }

export function Calendar({ startDay, settings: first, nets }: { startDay: string | null; settings: PublishSettings; nets: NetView[] }) {
  const { c } = useCal(); const router = useRouter(); const { busy, run } = useDo(); const [settings, setSettings] = useState(first); const tz = settings.timeZone; const clock = useClock(tz); const today = dayOf(Date.now(), tz);
  const [day, setDay] = useState(startDay ?? today); const [month, setMonth] = useState((startDay ?? today).slice(0, 7)); const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState<string | null>(null); const [ask, setAsk] = useState(false); const [hours, setHours] = useState(false); const [target, setTarget] = useState<string | null>(null);
  const load = useCallback(async () => { const d = monthDays(month); setData(await apiFetch<Data>(`/api/posts?from=${moment(d[0], '00:00', tz).toISOString()}&to=${moment(addDays(d[d.length - 1], 8), '00:00', tz).toISOString()}`)); }, [month, tz]);
  useEffect(() => { void load().catch(() => {}); }, [load]);
  const active = data?.posts.some((p) => p.state === 'publishing' || (p.state === 'scheduled' && p.scheduledAt && Date.parse(p.scheduledAt) < Date.now() + 60_000));
  usePoll(load, active ? 3000 : 20_000);

  const posts = useMemo(() => (data?.posts ?? []).filter((p) => p.state !== 'canceled'), [data]);
  const byDay = useMemo(() => { const m = new Map<string, Post[]>(); for (const p of posts) if (p.scheduledAt) { const d = dayOf(p.scheduledAt, tz); m.set(d, [...(m.get(d) ?? []), p]); } return m; }, [posts, tz]);
  const taken = useMemo(() => posts.flatMap((p) => (p.scheduledAt ? [p.scheduledAt] : [])), [posts]);
  const drafts = posts.filter((p) => !p.scheduledAt); const all = [...(data?.posts ?? []), ...(data?.waiting ?? [])]; const shown = all.find((p) => p.id === open);
  const put = (p: Post) => setData((d) => d && { posts: d.posts.map((x) => (x.id === p.id ? p : x)), waiting: d.waiting.map((x) => (x.id === p.id ? p : x)).filter((x) => x.state === 'waiting') });
  const save = (body: object, ok?: string) => run('settings', async () => { setSettings((await apiFetch<{ settings: PublishSettings }>('/api/posts/settings', { method: 'PUT', body })).settings); return true; }, ok);
  const week = posts.filter((p) => p.state === 'scheduled' && p.scheduledAt && Date.parse(p.scheduledAt) > Date.now() && Date.parse(p.scheduledAt) < Date.now() + 7 * 86_400_000).length;

  const takeFiles = (e: DragEvent, d?: string) => { const f = [...e.dataTransfer.files].filter((x) => x.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(x.name)); if (!f.length) return false; dropped.files = f; router.push(`/calendar/new${d ? `?day=${d}` : ''}`); return true; };
  const dropOn = (e: DragEvent, d: string) => {
    e.preventDefault(); e.stopPropagation(); setTarget(null); if (d < today || takeFiles(e, d)) return;
    const p = posts.find((x) => x.id === e.dataTransfer.getData('text/plain')); if (!p?.scheduledAt || dayOf(p.scheduledAt, tz) === d) return;
    void run('move', async () => { put((await apiFetch<{ post: Post }>(`/api/posts/${p.id}`, { method: 'PATCH', body: { scheduledAt: moment(d, timeOf(p.scheduledAt!, tz), tz).toISOString() } })).post); });
  };
  const list = byDay.get(day) ?? []; const free = slotsOf([day], settings.hours, taken, tz).filter((s) => !s.taken);
  const agenda = [...list.map((p) => ({ at: p.scheduledAt!, post: p as Post | null })), ...free.map((s) => ({ at: s.at, post: null }))].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); takeFiles(e); }}>
      <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="font-display text-2xl font-extrabold md:text-3xl">{c.title}</h1><p className="mt-1 text-sm text-mute">{c.sub}</p></div>
        <div className="flex w-full gap-2 sm:w-auto"><Link href="/calendar/new" className="btn btn-primary btn-lg flex-1">{c.add}</Link><Link href="/calendar/networks" className="btn btn-ghost btn-lg">{c.networks}</Link></div></header>

      <section className={cx('flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl px-4 py-3', settings.live ? 'bg-ok/10' : 'bg-panel-2')} data-testid="switch">
        <div className="min-w-0 flex-1 basis-60"><p className="flex items-center gap-2 font-semibold"><span className={cx('h-2.5 w-2.5 rounded-full', settings.live ? 'bg-ok' : 'bg-mute')} aria-hidden />{settings.live ? c.on : c.off}</p><p className="mt-0.5 text-sm text-ink-2">{settings.live ? c.onHelp : c.offHelp}</p></div>
        <button type="button" className="btn btn-ghost min-h-11" disabled={!!busy} onClick={() => (settings.live ? save({ live: false }) : setAsk(true))}>{settings.live ? c.turnOff : c.turnOn}</button>
      </section>

      {!!data?.waiting.length && <section><h2 className="font-display mb-3 text-lg font-bold">{c.waiting} <span className="tc text-sm font-medium text-mute">{data.waiting.length}</span></h2><ul className="grid gap-2 md:grid-cols-2">{data.waiting.map((p) => <li key={p.id}><Card p={p} when={p.scheduledAt ? clock.full(p.scheduledAt) : ''} onOpen={() => setOpen(p.id)} /></li>)}</ul></section>}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Month month={month} onMonth={setMonth} className="card p-3 sm:p-4" cell={(d, inMonth) => {
          const ps = byDay.get(d) ?? []; const gone = d < today; const openHours = gone ? 0 : slotsOf([d], settings.hours, taken, tz).filter((s) => !s.taken).length;
          return (
            <div onClick={() => setDay(d)} onDragOver={(e) => { e.preventDefault(); if (target !== d) setTarget(d); }} onDragLeave={() => setTarget((t) => (t === d ? null : t))} onDrop={(e) => dropOn(e, d)}
              className={cx('flex min-h-12 cursor-pointer flex-col rounded-lg p-1 transition-colors lg:min-h-[7.25rem] lg:p-1.5', d === day ? 'bg-panel-3' : 'hover:bg-panel-2', target === d && !gone && 'ring-2 ring-accent', !inMonth && 'opacity-70')}>
              <button type="button" onClick={() => setDay(d)} aria-pressed={d === day} aria-label={`${clock.day(d)}, ${ps.length}`} className={cx('mx-auto grid h-8 w-8 place-items-center rounded-full text-sm tabular-nums lg:mx-0 lg:h-7 lg:w-7', d === today ? 'bg-accent font-bold text-accent-ink' : gone ? 'text-mute' : 'text-ink')}>{Number(d.slice(8))}</button>
              <span className="mt-0.5 flex h-1.5 justify-center gap-0.5 lg:hidden" aria-hidden>{ps.slice(0, 4).map((p) => <i key={p.id} className={cx('h-1.5 w-1.5 rounded-full', p.state === 'waiting' ? 'bg-warn' : p.state === 'done' ? 'bg-ok' : 'bg-accent-2')} />)}</span>
              <div className="mt-1 hidden min-w-0 space-y-1 lg:block">
                {ps.slice(0, 3).map((p) => <button type="button" key={p.id} draggable={p.state === 'scheduled' || p.state === 'waiting'} onDragStart={(e) => e.dataTransfer.setData('text/plain', p.id)} onClick={(e) => { e.stopPropagation(); setDay(d); setOpen(p.id); }} title={p.title} className="block w-full rounded-md bg-panel-2 px-1.5 py-1 text-start text-xs ring-1 ring-line hover:ring-line-2"><span className="flex items-center gap-1.5 font-semibold tabular-nums">{clock.time(p.scheduledAt!)}<i aria-label={c.state[p.state]} className={cx('h-1.5 w-1.5 rounded-full', p.state === 'waiting' ? 'bg-warn' : p.state === 'done' ? 'bg-ok' : p.state === 'publishing' ? 'bg-cyan' : 'bg-line-2')} /></span><span className="line-clamp-2 break-words text-[11px] leading-snug text-ink-2" dir="auto">{p.title}</span></button>)}
                {ps.length > 3 && <span className="block px-1 text-xs text-mute">+{ps.length - 3}</span>}
                {inMonth && ps.length === 0 && openHours > 0 && <span className="block px-1 text-[11px] text-mute">{openHours} {c.free}</span>}
              </div>
            </div>
          );
        }} />
        <section aria-live="polite" className="lg:sticky lg:top-6">
          <h2 className="font-display mb-3 text-lg font-bold">{day === today ? `${c.today}, ` : ''}{clock.day(day)}</h2>
          {!data ? <Spinner /> : agenda.length === 0 ? <p className="text-sm text-mute">{day < today ? (list.length ? '' : c.emptyDay) : c.noHours}</p> : (
            <ul className="space-y-2">{agenda.map((a) => a.post ? <li key={a.post.id}><Card p={a.post} when={clock.time(a.at)} onOpen={() => setOpen(a.post!.id)} /></li> : (
              <li key={a.at}><Link href={`/calendar/new?day=${day}`} className="flex min-h-12 items-center gap-3 rounded-xl border border-dashed border-line-2 px-3 text-sm text-mute transition-colors hover:border-accent hover:text-ink"><span className="tc">{clock.time(a.at)}</span>{c.free}<span className="ms-auto text-xs text-cyan">{c.put}</span></Link></li>))}</ul>)}
          {drafts.length > 0 && <div className="mt-6"><h2 className="mb-2 text-sm font-semibold">{c.drafts}</h2><ul className="space-y-2">{drafts.map((p) => <li key={p.id}><Card p={p} when="" onOpen={() => setOpen(p.id)} /></li>)}</ul></div>}
          <button type="button" className="btn btn-ghost mt-5 w-full" onClick={() => setHours(true)}>{c.hours.title}</button>
          <p className="mt-4 text-xs leading-relaxed text-mute">{fill(c.computer, { n: settings.lateMinutes })}</p>
        </section>
      </div>

      {shown && <PostView key={shown.id} post={shown} settings={settings} nets={nets} busyTimes={taken} onChange={(p) => { put(p); void load().catch(() => {}); }} onClose={() => setOpen(null)} />}
      <Modal open={ask} onClose={() => setAsk(false)} title={c.onTitle}><p className="text-sm leading-relaxed text-ink-2">{c.onBody}</p><p className="mt-2 text-sm font-semibold">{week ? fill(c.onCount, { n: week }) : c.onNone}</p>{!!data?.waiting.length && <p className="mt-2 text-sm text-ink-2">{c.onMissed}</p>}
        <div className="mt-5 flex gap-2"><button type="button" className="btn btn-primary flex-1" disabled={!!busy} onClick={async () => { if (await save({ live: true })) setAsk(false); }}><Busy on={busy === 'settings'}>{c.turnOn}</Busy></button><button type="button" className="btn btn-ghost" onClick={() => setAsk(false)}>{c.cancel}</button></div></Modal>
      {hours && <HoursEditor settings={settings} busy={!!busy} onClose={() => setHours(false)} onSave={async (h) => { if (await save({ hours: h }, c.hours.saved)) setHours(false); }} />}
    </div>
  );
}

function Card({ p, when, onOpen }: { p: Post; when: string; onOpen: () => void }) {
  const { c } = useCal(); const nets = [...new Set(p.targets.map((t) => t.network))];
  return (
    <button type="button" onClick={onOpen} className="card card-hover flex w-full items-center gap-3 p-2.5 text-start" data-testid="post">
      <Thumb id={p.thumbAssetId} className="w-11" />
      <span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-2 text-sm">{when && <span className="font-semibold">{when}</span>}<span className={cx('text-xs', STATE_TONE[p.state])}>{c.state[p.state]}</span></span>
        <span className="mt-0.5 line-clamp-1 text-sm text-ink-2" dir="auto">{p.title || c.title}</span><span className="mt-1.5 flex flex-wrap gap-1">{nets.map((n) => <NetMark key={n} id={n} />)}</span></span>
    </button>
  );
}

function HoursEditor({ settings, busy, onSave, onClose }: { settings: PublishSettings; busy: boolean; onSave: (h: PublishSettings['hours']) => void; onClose: () => void }) {
  const { c } = useCal(); const [h, setH] = useState(settings.hours); const [add, setAdd] = useState<Record<number, string>>({});
  return (
    <Modal open onClose={onClose} title={c.hours.title} footer={<button type="button" className="btn btn-primary" disabled={busy} onClick={() => onSave(h)}><Busy on={busy}>{c.act.save}</Busy></button>}>
      <p className="mb-4 text-sm leading-relaxed text-ink-2">{c.hours.help}</p>
      <ul className="divide-y divide-line">{([0, 1, 2, 3, 4, 5, 6] as const).map((d) => (
        <li key={d} className="flex flex-wrap items-center gap-2 py-3"><span className="w-16 text-sm font-semibold">{c.daysFull[d]}</span>
          {h[d].map((t) => <button type="button" key={t} aria-label={fill(c.hours.remove, { t })} onClick={() => setH({ ...h, [d]: h[d].filter((x) => x !== t) })} className="btn btn-soft btn-sm min-h-10"><span className="tc">{t}</span><span aria-hidden className="text-mute">✕</span></button>)}
          <span className="ms-auto flex gap-1.5"><input type="time" className="field tc !w-28 !py-1.5" aria-label={`${c.hours.add}, ${c.daysFull[d]}`} value={add[d] ?? ''} onChange={(e) => setAdd({ ...add, [d]: e.target.value })} /><button type="button" className="btn btn-ghost btn-sm min-h-10" disabled={!add[d]} aria-label={c.hours.add} onClick={() => { setH({ ...h, [d]: [...new Set([...h[d], add[d]])].sort() }); setAdd({ ...add, [d]: '' }); }}>+</button></span></li>))}</ul>
    </Modal>
  );
}
