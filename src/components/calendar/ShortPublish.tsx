'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Spinner } from '@/components/ui';
import { Busy } from '@/components/shorts/lib';
import { apiFetch } from '@/lib/client/api';
import { dayOf, spread } from '@/lib/rm/calendar';
import { copyOf } from './Composer';
import { fill, firstChoices, NetMark, NetPicker, SlotPicker, useCal, useClock, useDo, useSetup, type Choice, type Post, type VideoItem } from './lib';
import { CopyFields, factsOf, OpeningPick, priceOf, Problems, stops, tagsOf, targetsFrom, type Copy } from './Texts';

/** The same calendar, inside the making of a video: approve it, choose the networks and the hour, done. */
export function ShortPublish({ shortId, videoAssetId, second, approved, onScheduled, onApprove, approving }: { shortId: string; videoAssetId: string | null; /** The file of the second opening: when it is ready, it can be chosen here. */ second?: string | null; approved: boolean; onScheduled: () => void; onApprove?: () => void; approving?: boolean }) {
  const { c } = useCal(); const { busy, run } = useDo(); const { settings, nets, busyTimes, load } = useSetup(); const clock = useClock(settings?.timeZone ?? 'UTC');
  const [mine, setMine] = useState<Post[] | null>(null); const [video, setVideo] = useState<VideoItem | null>(null); const [copy, setCopy] = useState<Copy | null>(null); const [choices, setChoices] = useState<Choice[] | null>(null); const [at, setAt] = useState<string | null>(null); const [pick, setPick] = useState(false); const [opening, setOpening] = useState<1 | 2>(1);
  useEffect(() => { void Promise.all([apiFetch<{ posts: Post[] }>(`/api/posts?shortId=${shortId}`), apiFetch<{ videos: VideoItem[] }>('/api/posts/studio')]).then(([p, v]) => { setMine(p.posts.filter((x) => x.state !== 'canceled')); const s = v.videos.find((x) => x.shortId === shortId) ?? null; setVideo(s); if (s) { setCopy(copyOf(s)); setOpening(s.opening ?? 1); } }).catch(() => setMine([])); }, [shortId, videoAssetId, second]);
  useEffect(() => { if (!settings || !nets) return; setChoices((x) => x ?? firstChoices(settings.networks, nets)); setAt((x) => x ?? spread(1, { hours: settings.hours, busy: busyTimes, tz: settings.timeZone })[0] ?? null); }, [settings, nets, busyTimes]);
  const only = onApprove && <button type="button" className="btn btn-ghost w-full" disabled={!!busy || approving} onClick={onApprove}><Busy on={!!approving}>{c.short.only}</Busy></button>;

  if (!settings || !nets || !mine) return <section className="card p-4"><Spinner /></section>;
  if (mine.length) return (
    <section className="card p-4" data-testid="publish"><h2 className="font-display font-bold">{c.short.in}</h2>
      <ul className="mt-3 space-y-3">{mine.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm"><Link className="font-semibold text-cyan hover:underline" href={`/calendar${p.scheduledAt ? `?day=${dayOf(p.scheduledAt, settings.timeZone)}` : ''}`}>{p.scheduledAt ? clock.full(p.scheduledAt) : c.drafts}</Link><span className="text-mute">{c.state[p.state]}</span><span className="flex gap-1">{[...new Set(p.targets.map((t) => t.network))].map((n) => <NetMark key={n} id={n} />)}</span></li>)}</ul>
      {!settings.live && <p className="mt-3 text-xs text-mute">{c.off}. {c.offHelp}</p>}{only && <div className="mt-3">{only}</div>}</section>
  );
  if (!video || !copy) return only ? <section className="card p-4">{only}</section> : null;
  const list = choices ?? []; const usd = Math.round(priceOf(list, copy, nets) * 1000) / 1000; const bad = stops(list, copy, factsOf(video, opening));
  const go = () => run('go', async () => { const r = await apiFetch<{ posts: Post[] }>('/api/posts', { body: { schedule: true, approvedUsd: usd, posts: [{ shortId, opening, title: copy.title, caption: copy.caption, hashtags: tagsOf(copy.tags), language: video.language, aiMade: copy.aiMade, scheduledAt: at, targets: targetsFrom(list, copy) }] } }); setMine(r.posts); onScheduled(); void load().catch(() => {}); }, settings.live ? c.make.done : c.make.doneOff);
  return (
    <section className="card space-y-4 p-4" data-testid="publish">
      <h2 className="font-display text-lg font-bold">{c.short.title}</h2>
      <NetPicker nets={nets} value={list} onChange={setChoices} />
      <OpeningPick second={video.second} value={opening} onChange={setOpening} />
      <div><span className="label">{c.short.time}</span><button type="button" aria-expanded={pick} className="btn btn-soft min-h-12 w-full !justify-between" onClick={() => setPick(!pick)}><span>{at ? clock.full(at) : c.make.needTime}</span><span className="text-xs font-normal text-cyan">{c.act.move}</span></button></div>
      {pick && <div className="rounded-xl bg-panel-2 p-3"><SlotPicker value={at} settings={settings} busy={busyTimes} onPick={(t) => { setAt(t); setPick(false); }} /></div>}
      <details><summary className="flex min-h-10 cursor-pointer items-center text-sm text-cyan">{c.act.edit}</summary><div className="pt-2"><CopyFields value={copy} onChange={setCopy} choices={list} language={video.language} /></div></details>
      <Problems list={bad} />
      {usd > 0 && <p className="text-sm text-warn">{fill(c.make.price, { n: usd })}</p>}
      <div className="space-y-2"><button type="button" className="btn btn-primary btn-lg w-full" disabled={!!busy || approving || !at || !list.length || bad.some((p) => p.stop)} onClick={go}><Busy on={busy === 'go'}>{approved ? c.short.goApproved : c.short.go}</Busy></button>{only}</div>
      {!settings.live && <p className="text-xs leading-relaxed text-mute">{c.off}. {c.offHelp}</p>}
    </section>
  );
}
