'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { copyOf } from '@/components/calendar/Composer';
import { firstChoices, NetMark, useClock, useDo, useSetup, type VideoItem } from '@/components/calendar/lib';
import { ShortPublish } from '@/components/calendar/ShortPublish';
import { factsOf, priceOf, stops, tagsOf, targetsFrom } from '@/components/calendar/Texts';
import { calDict } from '@/components/calendar/dict';
import { useI18n } from '@/components/I18nProvider';
import { fill, rmDict } from '@/components/shorts/dict';
import { Busy, Frame, LiveShot, usePoll, type Short } from '@/components/shorts/lib';
import { cx, Progress, Spinner } from '@/components/ui';
import { apiFetch, assetUrl } from '@/lib/client/api';
import { spread } from '@/lib/rm/calendar';
import type { DailyMark, DailySettings, Idea } from '@/lib/rm/daily';
import { dailyDict } from './dict';

type Item = Short & { daily: DailyMark; shot: number | null };
interface View { settings: DailySettings; ideas: Idea[]; next: string | null; nextTime: string | null; timeZone: string; today: string; run: { step: string; note: string | null; want: number; made: number; again: string | null; day: string } | null; shorts: Item[] }
type Send = (key: string, body: object, method?: string, ok?: string) => Promise<View | undefined>;
const LENGTHS = [20, 30, 40, 55, 75, 90];

export function Daily() {
  const { locale } = useI18n(); const w = useMemo(() => dailyDict(locale), [locale]); const { busy, run } = useDo(); const [v, setV] = useState<View | null>(null); const setup = useSetup();
  const load = useCallback(async () => setV(await apiFetch<View>('/api/daily')), []);
  useEffect(() => { void load().catch(() => {}); }, [load]);
  const active = v?.run?.step === 'choose' || v?.run?.step === 'make' || v?.shorts.some((s) => s.status === 'writing' || s.status === 'building');
  usePoll(load, active ? 2500 : 15_000);
  const send: Send = (key, body, method = 'POST', ok) => run(key, async () => { const r = await apiFetch<View>('/api/daily', { method, body }); setV(r); return r; }, ok);
  const clock = useClock(v?.timeZone ?? 'UTC');
  // Two videos on the screen are offered two different hours.
  const [videos, setVideos] = useState<VideoItem[]>([]); const ready = v?.shorts.filter((s) => s.status === 'review').map((s) => s.videoAssetId).join() ?? '';
  useEffect(() => { if (ready) void apiFetch<{ videos: VideoItem[] }>('/api/posts/studio').then((r) => setVideos(r.videos)).catch(() => {}); }, [ready]);
  if (!v) return <div className="py-20 text-center"><Spinner /></div>;

  const review = v.shorts.filter((s) => s.status === 'review').reverse(); const making = v.shorts.filter((s) => s.status === 'writing' || s.status === 'building');
  const other = v.shorts.filter((s) => ['needs_voice', 'script_review', 'needs_cost', 'failed'].includes(s.status)); const approved = v.shorts.filter((s) => s.status === 'approved');
  const slots = setup.settings ? spread(review.length, { hours: setup.settings.hours, busy: setup.busyTimes, tz: setup.settings.timeZone }) : [];
  const step = v.run?.step; const running = step === 'choose' || step === 'make';

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-8">
      <header><h1 className="font-display text-2xl font-extrabold md:text-3xl">{w.title}</h1><p className="mt-1 text-sm text-mute">{w.sub}</p></header>

      <section className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl bg-panel-2 px-4 py-3" data-testid="daily-state">
        <div className="min-w-0 flex-1 basis-56" aria-live="polite">
          <p className={cx('font-semibold', running && 'text-cyan')}>{running && <span className="rm-live me-2 inline-block h-2.5 w-2.5 rounded-full bg-cyan" />}{step === 'choose' ? w.choosing : step === 'make' ? fill(w.making, { a: Math.max(1, v.run!.made), b: v.run!.want }) : v.next ? fill(w.next, { d: clock.full(v.next).replace(/\s*\d\d:\d\d$/, ''), t: v.nextTime! }) : w.noNext}</p>
          {v.run?.note && w.note[v.run.note] && <p className="mt-1 text-sm leading-relaxed text-warn">{w.note[v.run.note]}</p>}
        </div>
        {running ? <button type="button" className="btn btn-ghost min-h-11" disabled={!!busy} onClick={() => send('stop', { do: 'stop' })}>{w.stop}</button>
          : <button type="button" className="btn btn-ghost min-h-11" disabled={!!busy} onClick={() => send('now', { do: 'now' })}><Busy on={busy === 'now'}>{step === 'stopped' ? w.goOn : w.now}</Busy></button>}
        <Switch on={v.settings.on} label={w.title} onChange={(on) => send('on', { on }, 'PUT')} />
      </section>

      {making.length > 0 && <section><h2 className="font-display mb-3 text-lg font-bold">{w.building}</h2><ul className="grid gap-2 md:grid-cols-2">{making.map((s) => <Making key={s.id} s={s} />)}</ul></section>}

      <section>
        <h2 className="font-display mb-3 text-lg font-bold">{w.wait} {review.length + other.length > 0 && <span className="tc text-sm font-medium text-mute">{review.length + other.length}</span>}</h2>
        {review.length + other.length === 0 ? <div className="text-sm leading-relaxed text-ink-2"><p>{w.none}</p><p className="mt-1 text-mute">{w.noneHelp}</p></div> : (
          <ul className="space-y-5">
            {review.map((s, i) => <Ready key={s.id} s={s} video={videos.find((x) => x.shortId === s.id) ?? null} slot={slots[i] ?? null} setup={setup} send={send} onDone={() => { void load(); void setup.load(); }} />)}
            {other.map((s) => <li key={s.id} className="card flex items-center gap-4 p-3"><Frame className="w-14" thumb={s.thumbAssetId} /><div className="min-w-0 flex-1"><p className="line-clamp-2 font-semibold leading-snug" dir="auto">{s.title}</p><p className={cx('mt-0.5 text-sm', s.status === 'failed' ? 'text-bad' : 'text-mute')}>{s.status === 'failed' ? w.failed : w.recordHelp}</p></div>
              <div className="flex shrink-0 flex-col gap-1.5"><Link className="btn btn-primary btn-sm min-h-10" href={`/shorts/${s.id}`}>{s.status === 'failed' ? w.look : w.record}</Link><button type="button" className="btn btn-ghost btn-sm min-h-10" disabled={!!busy} onClick={() => send('no', { do: 'no', id: s.id, reason: 'other' })}>{w.no}</button></div></li>)}
          </ul>)}
      </section>

      {approved.length > 0 && <section><h2 className="mb-2 text-sm font-semibold">{w.approved}</h2><ul className="flex flex-wrap gap-3">{approved.map((s) => <li key={s.id} className="w-20"><Link href={`/shorts/${s.id}`}><Frame thumb={s.thumbAssetId} className="w-full" /><span className="mt-1.5 line-clamp-2 text-xs leading-snug text-ink-2">{s.title}</span></Link></li>)}</ul></section>}

      <div className="grid gap-8 lg:grid-cols-2"><Ideas ideas={v.ideas} send={send} busy={busy} /><How s={v.settings} send={send} /></div>
    </div>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  const { locale } = useI18n(); const w = dailyDict(locale);
  return <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="flex min-h-11 items-center gap-2.5 text-sm font-semibold"><span className={cx('relative h-7 w-12 rounded-full transition-colors', on ? 'bg-ok' : 'bg-line-2')}><span className={cx('absolute top-1 h-5 w-5 rounded-full bg-panel shadow transition-[inset-inline-start]', on ? 'start-6' : 'start-1')} /></span>{on ? w.on : w.off}</button>;
}

function Making({ s }: { s: Item }) {
  const { locale } = useI18n(); const d = rmDict(locale);
  return <li><Link href={`/shorts/${s.id}`} className="card card-hover flex items-center gap-4 p-3">{s.shot ? <LiveShot id={s.id} shot={s.shot} className="w-16" /> : <Frame className="w-16" />}<span className="min-w-0 flex-1 space-y-2"><span className="line-clamp-2 font-semibold leading-snug" dir="auto">{s.title}</span><span className="block text-sm text-cyan">{d.stage[s.stage ?? 'queued'] ?? d.status[s.status]}</span><Progress value={s.progress} /></span></Link></li>;
}

/** One finished video and the one decision about it. */
function Ready({ s, video, slot, setup, send, onDone }: { s: Item; video: VideoItem | null; slot: string | null; setup: ReturnType<typeof useSetup>; send: Send; onDone: () => void }) {
  const { locale } = useI18n(); const w = dailyDict(locale); const c = calDict(locale); const { busy, run } = useDo(); const [view, setView] = useState<'main' | 'no' | 'more'>('main'); const clock = useClock(setup.settings?.timeZone ?? 'UTC');
  const choices = setup.settings && setup.nets ? firstChoices(setup.settings.networks, setup.nets) : []; const copy = video ? copyOf(video) : null; const usd = copy && setup.nets ? Math.round(priceOf(choices, copy, setup.nets) * 1000) / 1000 : 0;
  const blocked = !video || !copy || !slot || !choices.length || stops(choices, copy, factsOf(video, video.opening ?? 1)).some((p) => p.stop); const script = s.script;
  const go = () => run('go', async () => { await apiFetch('/api/posts', { body: { schedule: true, approvedUsd: usd, posts: [{ shortId: s.id, opening: video!.opening ?? 1, title: copy!.title, caption: copy!.caption, hashtags: tagsOf(copy!.tags), language: s.language, aiMade: copy!.aiMade, scheduledAt: slot, targets: targetsFrom(choices, copy!) }] } }); onDone(); }, setup.settings?.live ? c.make.done : c.make.doneOff);
  return (
    <li className="card grid gap-5 p-4 sm:grid-cols-[minmax(0,240px)_1fr] sm:p-5" data-testid="daily-video">
      <div className="frame mx-auto w-full max-w-[260px]"><video src={assetUrl(s.videoAssetId!)} poster={s.thumbAssetId ? assetUrl(s.thumbAssetId) : undefined} controls playsInline preload="none" /></div>
      <div className="flex min-w-0 flex-col gap-4">
        <div><h3 className="font-display text-xl font-bold leading-snug" dir="auto">{s.title}</h3><p className="mt-1.5 text-sm leading-relaxed text-ink-2">{s.daily.own ? w.yours : s.daily.why ? <><span className="text-mute">{w.why}: </span><bdi>{s.daily.why}</bdi></> : null}</p></div>
        {!!script?.warnings.length && <div className="rounded-xl bg-warn/10 px-3 py-2.5 text-sm"><p className="font-semibold text-warn">{w.check}</p><p className="mt-1 leading-relaxed text-ink-2" dir="auto">{script.warnings[0]}</p>{script.warnings.length > 1 && <details><summary className="flex min-h-9 cursor-pointer items-center text-xs text-mute">{fill(rmDict(locale).script.moreNotes, { n: script.warnings.length - 1 })}</summary><ul className="list-disc space-y-1 ps-4 leading-relaxed text-ink-2">{script.warnings.slice(1).map((x) => <li key={x} dir="auto">{x}</li>)}</ul></details>}</div>}
        {script && <details className="text-sm"><summary className="flex min-h-10 cursor-pointer items-center text-cyan">{w.said}</summary><div className="space-y-2 pb-2 leading-relaxed text-ink-2" dir="auto">{script.scenes.map((x, i) => <p key={i}>{x.narration}</p>)}</div>
          <p className="mt-1 text-mute">{script.sources.length ? `${w.sources}: ` : w.noSources}{script.sources.map((x) => <a key={x.url} className="me-3 text-cyan hover:underline" href={x.url} target="_blank" rel="noreferrer noopener"><bdi>{x.title}</bdi></a>)}</p></details>}
        {view === 'no' ? <div className="mt-auto"><p className="mb-2 text-sm font-semibold">{w.noTitle}</p><div className="flex flex-wrap gap-2">{Object.entries(w.reasons).map(([k, l]) => <button type="button" key={k} className="btn btn-soft min-h-11" onClick={() => void send('no', { do: 'no', id: s.id, reason: k })}>{l}</button>)}<button type="button" className="btn btn-ghost min-h-11" onClick={() => setView('main')}>{c.cancel}</button></div></div>
          : view === 'more' ? <div><button type="button" className="mb-2 min-h-9 text-sm text-cyan" onClick={() => setView('main')}>{c.act.close}</button><ShortPublish shortId={s.id} videoAssetId={s.videoAssetId} approved={false} onScheduled={onDone} onApprove={() => void run('ok', async () => { await apiFetch(`/api/shorts/${s.id}/approve`, { body: {} }); onDone(); })} approving={busy === 'ok'} /></div>
          : <div className="mt-auto space-y-3">
            <button type="button" className="btn btn-primary btn-lg w-full flex-wrap" disabled={!!busy || blocked} onClick={go}><Busy on={busy === 'go'}>{w.approve}{slot && <span className="font-normal">{fill(w.at, { d: clock.full(slot) })}</span>}</Busy></button>
            {setup.settings && <p className="flex flex-wrap items-center gap-1.5 text-xs text-mute">{!slot ? w.noSlot : !choices.length ? w.noNet : choices.map((x) => <NetMark key={x.network} id={x.network} />)}{!setup.settings.live && <span className="ms-1">{c.off}. {c.offHelp}</span>}</p>}
            {usd > 0 && <p className="text-sm text-warn">{fill(c.make.price, { n: usd })}</p>}
            <div className="grid grid-cols-3 gap-2"><button type="button" className="btn btn-ghost min-h-11 !px-2" onClick={() => setView('more')}>{w.other}</button><Link className="btn btn-ghost min-h-11" href={`/shorts/${s.id}`}>{w.fix}</Link><button type="button" className="btn btn-ghost min-h-11" onClick={() => setView('no')}>{w.no}</button></div>
          </div>}
      </div>
    </li>
  );
}

function Ideas({ ideas, send, busy }: { ideas: Idea[]; send: Send; busy: string | null }) {
  const { locale } = useI18n(); const w = dailyDict(locale); const [t, setT] = useState('');
  return (
    <section><h2 className="font-display text-lg font-bold">{w.ideas}</h2><p className="mb-3 mt-1 text-sm leading-relaxed text-mute">{w.ideasHelp}</p>
      <form onSubmit={async (e) => { e.preventDefault(); if (await send('add', { do: 'add', text: t })) setT(''); }}><textarea className="field min-h-24 leading-relaxed" aria-label={w.ideas} placeholder={w.ideasPh} value={t} onChange={(e) => setT(e.target.value)} maxLength={20_000} /><button className="btn btn-soft mt-2 min-h-11 w-full" disabled={!!busy || t.trim().length < 3}>{w.add}</button></form>
      {ideas.length > 0 && <ol className="mt-3 divide-y divide-line border-y border-line">{ideas.map((i, n) => <li key={i.id} className="flex items-center gap-3 py-1.5 text-sm"><span className="tc w-5 text-mute">{n + 1}</span><span className="min-w-0 flex-1" dir="auto">{i.text}</span><button type="button" className="btn btn-ghost btn-icon h-10 w-10" aria-label={`${w.remove}: ${i.text}`} onClick={() => void send('remove', { do: 'remove', id: i.id })}>✕</button></li>)}</ol>}
    </section>
  );
}

function How({ s, send }: { s: DailySettings; send: Send }) {
  const { locale } = useI18n(); const w = dailyDict(locale); const d = rmDict(locale); const [at, setAt] = useState(s.at); useEffect(() => setAt(s.at), [s.at]);
  const put = (body: Partial<DailySettings>) => void send('set', body, 'PUT', w.saved);
  return (
    <section className="space-y-5"><h2 className="font-display text-lg font-bold">{w.set}</h2>
      <div><span className="label">{w.count}</span><div className="flex gap-2" role="radiogroup" aria-label={w.count}>{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={s.count === n} onClick={() => put({ count: n })} className={cx('h-11 flex-1 rounded-xl border font-semibold tabular-nums', s.count === n ? 'border-accent bg-accent/15' : 'border-line text-ink-2 hover:border-line-2')}>{n}</button>)}</div></div>
      <div><span className="label">{w.days}</span><div className="flex gap-1.5">{w.dayNames.map((n, i) => { const on = s.days.includes(i); return <button type="button" key={i} aria-pressed={on} aria-label={calDict(locale).daysFull[i]} onClick={() => put({ days: on ? s.days.filter((x) => x !== i) : [...s.days, i] })} className={cx('h-11 flex-1 rounded-xl border text-sm font-semibold', on ? 'border-accent bg-accent/15' : 'border-line text-mute hover:border-line-2')}>{n}</button>; })}</div></div>
      <label className="block"><span className="label">{w.at2}</span><input type="time" className="field tc" value={at} onChange={(e) => setAt(e.target.value)} onBlur={() => { if (at && at !== s.at) put({ at }); }} /><span className="mt-1.5 block text-xs leading-relaxed text-mute">{w.atHelp}</span></label>
      <label className="block"><span className="label">{w.voice}</span><select className="field" value={s.voiceMode} onChange={(e) => put({ voiceMode: e.target.value as 'none' })}>{Object.entries(w.voices).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>{s.voiceMode === 'auto' && <Link href="/shorts/settings#voice" className="mt-1 inline-flex min-h-10 items-center text-sm text-cyan hover:underline">{w.chooseVoice}</Link>}</label>
      <div className="grid grid-cols-2 gap-4"><label><span className="label">{w.len}</span><select className="field" value={s.seconds} onChange={(e) => put({ seconds: Number(e.target.value) })}>{LENGTHS.map((n) => <option key={n} value={n}>{n} {w.sec}</option>)}</select></label>
        <label><span className="label">{w.music}</span><select className="field" value={s.music} onChange={(e) => put({ music: e.target.value as 'calm' })}>{Object.entries(d.make.moods).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label></div>
      <p className="text-xs text-mute">{w.plan}</p>
    </section>
  );
}
