'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { fill, NetMark, Thumb, useClock, useDo, useNetName } from '@/components/calendar/lib';
import { Busy } from '@/components/shorts/lib';
import { cx } from '@/components/ui';
import { apiFetch } from '@/lib/client/api';
import { NETWORKS } from '@/lib/publishing/networks';
import { ENOUGH } from '@/lib/rm/views-math';
import type { viewsView } from '@/lib/rm/views';
import type { PublishSettings } from '@/lib/rm/publish-settings';
import { viewsDict } from './dict';

type View = Awaited<ReturnType<typeof viewsView>>;
type Video = View['videos'][number];
type Send = (key: string, method: 'POST' | 'PUT', body: object) => Promise<unknown>;
const useW = () => { const { locale } = useI18n(); return useMemo(() => { const f = new Intl.NumberFormat(locale); return { w: viewsDict(locale), num: (n: number) => f.format(n) }; }, [locale]); };

export function Views({ initial }: { initial: View }) {
  const { w, num } = useW(); const { busy, run } = useDo(); const name = useNetName(); const [v, setV] = useState(initial); const [all, setAll] = useState(false); const clock = useClock(v.timeZone);
  const send: Send = (key, method, body) => run(key, async () => setV(await apiFetch<View>('/api/views', { method, body })));
  const max = Math.max(1, ...v.networks.map((n) => n.views ?? 0)); const top = v.top.map((id) => v.videos.find((x) => x.id === id)!);
  return (
    <div className="mx-auto max-w-5xl pb-10">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0"><h1 className="font-display text-2xl font-extrabold md:text-3xl">{w.title}</h1><p className="mt-1 max-w-xl text-sm text-mute">{w.sub}</p></div>
        {v.connected.length > 0 && v.videos.length > 0 && <div className="flex items-center gap-3"><span className="text-xs text-mute">{v.at ? fill(w.last, { t: clock.full(v.at) }) : w.every}</span><button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => send('pull', 'POST', {})}><Busy on={busy === 'pull'}>{w.refresh}</Busy></button></div>}
      </header>
      {Object.keys(v.errors).length > 0 && <ul className="card mb-6 space-y-1 border-warn/30 p-4 text-sm text-warn">{Object.entries(v.errors).map(([n, e]) => <li key={n}>{fill(w.errors[e] ?? w.errors.failed, { n: name(n) })}</li>)}</ul>}

      {!v.videos.length ? <Empty v={v} /> : (
        <>
          <section className="grid gap-x-10 gap-y-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
            <div>
              <p className="text-sm text-mute">{w.total}</p>
              <p className={cx('font-display mt-1 font-extrabold leading-none text-ink', v.total == null ? 'text-2xl' : 'text-6xl tracking-tight')} data-testid="total">{v.total == null ? w.noTotal : num(v.total)}</p>
              {v.total != null && <p className="mt-3 text-sm"><span className="font-semibold text-ink">{v.week == null ? w.noWeek : <><bdi dir="ltr">+{num(v.week)}</bdi> <span className="font-normal text-mute">{w.week}</span></>}</span></p>}
              <p className="mt-1 text-sm text-mute">{fill(w.counted, { a: v.counted, b: v.videos.length })}</p>
              {v.paid.posts > 0 && <div className="mt-4"><button type="button" className="btn btn-ghost btn-sm min-h-10" disabled={!!busy} onClick={() => send('paid', 'POST', { paid: true, approvedUsd: v.paid.usd })}><Busy on={busy === 'paid'}>{fill(w.paidGo, { n: v.paid.usd })}</Busy></button><p className="mt-1 text-xs text-mute">{w.paidHelp}</p></div>}
            </div>
            <div><h2 className="mb-3 font-semibold">{w.nets}</h2>
              <ul className="space-y-3">{v.networks.map((n) => (
                <li key={n.network} className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm" title={`${name(n.network)}: ${n.views == null ? w.none : num(n.views)}`}>
                  <span className="flex min-w-0 items-center gap-2"><NetMark id={n.network} /><span className="truncate">{name(n.network)}</span></span>
                  <span className={cx('h-3 rounded-e', n.views != null && 'bg-panel-3')}><span className="block h-full rounded-e bg-accent" style={{ width: n.views ? `${Math.max(1.5, (n.views / max) * 100)}%` : 0 }} /></span>
                  <span className="min-w-14 text-end tabular-nums">{n.views != null ? <span className="font-semibold">{num(n.views)}</span> : <span className="text-mute">{n.likes != null ? fill(w.likes, { n: num(n.likes) }) : w.none}</span>}</span>
                </li>))}</ul></div>
          </section>

          <section className="mt-10 grid gap-x-10 gap-y-8 border-t border-line pt-7 md:grid-cols-3">
            <div><h2 className="font-semibold">{w.top}</h2>{top.length ? <ol className="mt-3 space-y-2.5">{top.map((x) => <li key={x.id} className="flex items-center gap-3 text-sm"><Thumb id={x.thumb} className="w-9" /><span className="line-clamp-2 min-w-0 flex-1 leading-snug" dir="auto">{x.title}</span><bdi dir="ltr" className="font-semibold tabular-nums">+{num(x.week!)}</bdi></li>)}</ol> : <p className="mt-2 text-sm text-mute">{w.topNone}</p>}</div>
            <div><h2 className="font-semibold">{w.hours}</h2>{v.hours ? <><ul className="mt-3 space-y-2 text-sm">{v.hours.map((h, i) => <li key={h.hour} className="flex items-baseline gap-3"><span className={cx('tc', i === 0 && 'font-bold')}>{h.hour}</span><span className="flex-1 text-xs text-mute">{fill(w.of, { n: h.n })}</span><span className="tabular-nums"><bdi dir="ltr">×{h.times}</bdi></span></li>)}</ul><p className="mt-2 text-xs text-mute">{w.hoursHelp}</p></> : <p className="mt-2 text-sm text-mute">{v.hoursNeed ? fill(w.hoursNeed, { n: v.hoursNeed }) : w.hoursSame}</p>}</div>
            <Openings v={v} />
          </section>

          <section className="mt-10 border-t border-line pt-7"><h2 className="font-display text-lg font-bold">{w.videos}</h2><ul className="mt-2 divide-y divide-line">{(all ? v.videos : v.videos.slice(0, 15)).map((x) => <Row key={x.id} x={x} day={clock.full(x.at)} busy={busy} send={send} />)}</ul>{!all && v.videos.length > 15 && <button type="button" className="btn btn-ghost mt-3" onClick={() => setAll(true)}>{fill(w.more, { n: v.videos.length - 15 })}</button>}</section>
        </>
      )}
      {!v.videos.length && <div className="mt-10 max-w-md"><Openings v={v} /></div>}
    </div>
  );
}

/** Nothing went out yet: says exactly what is missing, and what each network will give later. */
function Empty({ v }: { v: View }) {
  const { w } = useW(); const name = useNetName(); const e = w.empty;
  const steps = [{ ok: v.connected.length > 0, l: v.connected.length ? fill(e.netsYes, { n: v.connected.map(name).join(', ') }) : e.netsNo }, { ok: v.live, l: v.live ? e.live : e.liveNo }, { ok: false, l: e.postedNo }];
  const groups = (['network', 'likes', 'paid', 'hand'] as const).map((k) => ({ k, ids: NETWORKS.filter((n) => (n.views ?? 'hand') === k).map((n) => n.id) }));
  return (
    <div className="grid gap-x-10 gap-y-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]" data-testid="views-empty">
      <section><h2 className="font-display text-xl font-bold">{e.title}</h2><p className="mt-2 max-w-md leading-relaxed text-ink-2">{e.body}</p>
        <ul className="mt-5 space-y-2.5">{steps.map((s) => <li key={s.l} className="flex items-center gap-3 text-sm"><span aria-hidden className={cx('grid h-5 w-5 place-items-center rounded-full border text-xs', s.ok ? 'border-ok text-ok' : 'border-line-2 text-mute')}>{s.ok ? '✓' : ''}</span><span className={s.ok ? 'text-ink' : 'text-ink-2'}>{s.l}</span></li>)}</ul>
        <div className="mt-6 flex flex-wrap gap-2"><Link className="btn btn-primary" href="/calendar/networks">{e.toNets}</Link><Link className="btn btn-ghost" href="/calendar">{e.toCal}</Link></div></section>
      <section className="card p-5"><h2 className="font-semibold">{w.give.title}</h2><dl className="mt-3 divide-y divide-line">{groups.map((g) => <div key={g.k} className="py-3"><dt className="text-sm text-ink-2">{w.give[g.k]}</dt><dd className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1.5 text-sm">{g.ids.map((id) => <span key={id} className="flex items-center gap-1.5"><NetMark id={id} />{name(id)}</span>)}</dd></div>)}</dl><p className="border-t border-line pt-3 text-xs leading-relaxed text-mute">{w.give.note}</p></section>
    </div>
  );
}

function Openings({ v }: { v: View }) {
  const { w } = useW(); const o = w.openings; const { run } = useDo(); const [want, setWant] = useState<PublishSettings['openings'] | null>(null); const { first, second, enough } = v.openings;
  useEffect(() => { void apiFetch<{ settings: PublishSettings }>('/api/posts/settings').then((r) => setWant(r.settings.openings)).catch(() => {}); }, []);
  const gap = enough ? second.times / Math.max(0.01, first.times) : 1;
  return (
    <div><h2 className="font-semibold">{o.title}</h2>
      {enough ? <><p className="mt-2 text-sm font-medium">{gap > 1.15 ? fill(o.win, { w: o.second }) : gap < 0.87 ? fill(o.win, { w: o.first }) : o.tie}</p><ul className="mt-2 space-y-1 text-sm text-ink-2">{([[o.first, first], [o.second, second]] as const).map(([l, g]) => <li key={l} className="flex justify-between gap-3"><span>{l}</span><span className="tabular-nums">{fill(o.times, { n: g.times })}</span></li>)}</ul></>
        : <p className="mt-2 text-sm text-mute">{fill(o.need, { n: ENOUGH.opening, a: first.n, b: second.n })}</p>}
      <label className="mt-4 block"><span className="label">{o.which}</span><select className="field" value={want ?? 'turns'} disabled={!want} onChange={(e) => { const openings = e.target.value as PublishSettings['openings']; void run('openings', async () => setWant((await apiFetch<{ settings: PublishSettings }>('/api/posts/settings', { method: 'PUT', body: { openings } })).settings.openings), o.saved); }}><option value="turns">{o.turns}</option><option value="first">{o.always1}</option><option value="second">{o.always2}</option></select></label></div>
  );
}

function Row({ x, day, busy, send }: { x: Video; day: string; busy: string | null; send: Send }) {
  const { w, num } = useW(); const name = useNetName(); const need = x.nets.some((n) => n.how !== 'network' && n.views == null);
  return (
    <li className="py-4" data-testid="views-row">
      <div className="flex items-center gap-4"><Thumb id={x.thumb} className="w-12" />
        <div className="min-w-0 flex-1"><p className="line-clamp-2 font-semibold leading-snug" dir="auto">{x.shortId ? <Link className="hover:underline" href={`/shorts/${x.shortId}`}>{x.title}</Link> : x.title}</p><p className="mt-0.5 text-xs text-mute">{day}{x.opening === 2 && `, ${w.second}`}</p></div>
        <div className="shrink-0 text-end"><p className="font-display text-xl font-bold tabular-nums">{x.views == null ? '–' : num(x.views)}</p>{!!x.week && <p className="text-xs text-mute"><bdi dir="ltr">+{num(x.week)}</bdi></p>}</div></div>
      <details className="mt-1" open={need && x.views == null}><summary className="flex min-h-10 cursor-pointer items-center text-sm text-cyan">{w.details}</summary>
        <ul className="space-y-3 pt-1 sm:ps-16">{x.nets.map((n) => (
          <li key={n.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><span className="flex w-32 items-center gap-2"><NetMark id={n.network} />{name(n.network)}</span>
            <span className="min-w-16 font-semibold tabular-nums">{n.views != null ? num(n.views) : n.how === 'network' || n.how === 'likes' ? <span className="font-normal text-mute">{n.likes != null ? fill(w.likes, { n: num(n.likes) }) : w.wait}</span> : '–'}</span>
            <span className="flex flex-1 flex-wrap gap-x-3 text-xs text-mute">{n.views != null && n.likes != null && <span>{fill(w.likes, { n: num(n.likes) })}</span>}{n.comments != null && <span>{fill(w.comments, { n: num(n.comments) })}</span>}{n.shares != null && <span>{fill(w.shares, { n: num(n.shares) })}</span>}{n.source === 'hand' && <span>{w.hand}</span>}{n.url && <a className="text-cyan hover:underline" href={n.url} target="_blank" rel="noreferrer noopener">{w.see}</a>}</span>
            {n.how !== 'network' && <Typed id={n.id} label={fill(w.number, { n: name(n.network) })} value={n.source === 'hand' ? n.views : null} busy={busy} send={send} />}</li>))}</ul></details>
    </li>
  );
}

function Typed({ id, label, value, busy, send }: { id: string; label: string; value: number | null; busy: string | null; send: Send }) {
  const { w } = useW(); const [t, setT] = useState(value == null ? '' : String(value)); const n = t.replace(/[^\d]/g, ''); const same = n === (value == null ? '' : String(value));
  return <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!same) void send(`n${id}`, 'PUT', { id, views: n ? Number(n) : null }); }}><input className="field !w-32 tabular-nums" inputMode="numeric" aria-label={label} placeholder={w.type} value={t} onChange={(e) => setT(e.target.value)} /><button className="btn btn-ghost btn-sm min-h-10" disabled={!!busy || same}><Busy on={busy === `n${id}`}>{w.save}</Busy></button></form>;
}
