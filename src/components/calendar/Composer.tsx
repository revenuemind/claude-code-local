'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cx, Modal, Progress, Spinner, useToast } from '@/components/ui';
import { Busy, upload } from '@/components/shorts/lib';
import { errorText, rmDict } from '@/components/shorts/dict';
import { apiFetch } from '@/lib/client/api';
import { dayOf, spread } from '@/lib/rm/calendar';
import { autoText } from '@/lib/publishing/networks';
import { fill, firstChoices, NetPicker, SlotPicker, Thumb, useCal, useClock, useDo, useSetup, type Choice, type VideoItem } from './lib';
import { CopyFields, factsOf, OpeningPick, priceOf, Problems, stops, tagsOf, targetsFrom, type Copy } from './Texts';

/** Files dropped on the calendar page, carried over to this one. */
export const dropped: { files: File[] } = { files: [] };
interface Item { key: string; name: string; state: 'up' | 'prepare' | 'ready' | 'failed'; p: number; note?: string; video?: VideoItem; copy: Copy; opening: 1 | 2; at: string | null; fixed?: boolean }
type Studio = VideoItem & { used: boolean };
const nameOf = (f: string) => f.replace(/\.\w{2,5}$/, '').replace(/[_-]+/g, ' ').trim();
export const copyOf = (v: Partial<Studio>, name = ''): Copy => ({ title: v.title ?? name, caption: v.caption ?? '', tags: (v.hashtags ?? []).join(' '), aiMade: v.aiMade ?? false, own: Object.fromEntries(Object.entries(v.texts ?? {}).filter(([id, t]) => t.caption !== autoText(id, { title: v.title ?? '', caption: v.caption ?? '' }).caption).map(([id, t]) => [id, { caption: t.caption }])), thread: v.thread ?? [], withThread: !!v.thread?.length });

export function Composer({ day, short }: { day: string | null; short: string | null }) {
  const { c, locale } = useCal(); const router = useRouter(); const toast = useToast(); const { busy, run } = useDo(); const { settings, nets, busyTimes } = useSetup();
  const [items, setItems] = useState<Item[]>([]); const [choices, setChoices] = useState<Choice[] | null>(null); const [studio, setStudio] = useState<Studio[] | null>(null);
  const [perDay, setPerDay] = useState<number | undefined>(1); const [from, setFrom] = useState(day ?? ''); const [picking, setPicking] = useState<string | null>(null); const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null); const clock = useClock(settings?.timeZone ?? 'UTC'); const patch = useCallback((key: string, p: Partial<Item>) => setItems((x) => x.map((i) => (i.key === key ? { ...i, ...p } : i))), []);
  useEffect(() => { if (settings && nets && !choices) setChoices(firstChoices(settings.networks, nets)); }, [settings, nets, choices]);

  // One file after another: a home connection finishes them sooner that way, and each bar moves for real.
  const line = useRef<Promise<void>>(Promise.resolve());
  const add = useCallback((files: File[]) => {
    for (const f of files) {
      const key = `${f.name}-${f.size}-${Math.random()}`; const name = nameOf(f.name);
      setItems((x) => [...x, { key, name, state: 'up', p: 0, copy: copyOf({}, name), opening: 1, at: null }]);
      line.current = line.current.then(async () => {
        try {
          const a = await upload(f, (p) => patch(key, { p })); patch(key, { state: 'prepare' });
          const v = (await apiFetch<{ video: { videoAssetId: string; thumbAssetId: string | null; facts: VideoItem['facts'] } }>('/api/posts/video', { body: { assetId: a.id } })).video;
          patch(key, { state: 'ready', video: { ...v, shortId: null, name, title: name, caption: '', hashtags: [], language: locale, aiMade: false } });
        } catch (e) { const m = (e as Error).message; patch(key, { state: 'failed', note: c.err[m] ?? errorText(rmDict(locale), m) }); }
      });
    }
  }, [c, locale, patch]);
  const addStudio = useCallback((v: Studio) => setItems((x) => (x.some((i) => i.video?.shortId === v.shortId) ? x.filter((i) => i.video?.shortId !== v.shortId) : [...x, { key: v.shortId!, name: v.name, state: 'ready', p: 1, video: v, copy: copyOf(v), opening: v.opening ?? 1, at: null }])), []);
  useEffect(() => { if (dropped.files.length) add(dropped.files.splice(0)); }, [add]);
  useEffect(() => { void apiFetch<{ videos: Studio[] }>('/api/posts/studio').then((r) => { setStudio(r.videos); const s = r.videos.find((v) => v.shortId === short); if (s) setItems((x) => (x.some((i) => i.key === s.shortId) ? x : [...x, { key: s.shortId!, name: s.name, state: 'ready', p: 1, video: s, copy: copyOf(s), opening: s.opening ?? 1, at: null }])); }).catch(() => setStudio([])); }, [short]);

  // Every video without an hour of its own gets the next free one.
  const times = useMemo(() => {
    if (!settings) return new Map<string, string | null>();
    const open = items.filter((i) => !i.fixed && i.state !== 'failed'); const fixed = items.flatMap((i) => (i.fixed && i.at ? [i.at] : []));
    const free = spread(open.length, { hours: settings.hours, busy: [...busyTimes, ...fixed], tz: settings.timeZone, perDay, from: from || undefined });
    return new Map(items.map((i) => [i.key, i.fixed ? i.at : free[open.indexOf(i)] ?? null]));
  }, [items, settings, busyTimes, perDay, from]);

  const list = choices ?? []; const good = items.filter((i) => i.state !== 'failed'); const waiting = good.some((i) => i.state !== 'ready');
  const usd = nets ? Math.round(good.reduce((n, i) => n + priceOf(list, i.copy, nets), 0) * 1000) / 1000 : 0;
  const blocked = good.some((i) => i.video && stops(list, i.copy, factsOf(i.video, i.opening)).some((p) => p.stop)); const noTime = good.some((i) => !times.get(i.key));
  const send = (schedule: boolean) => run(schedule ? 'go' : 'draft', async () => {
    await apiFetch('/api/posts', { body: { schedule, approvedUsd: schedule ? usd : 0, posts: good.map((i) => ({ ...(i.video!.shortId ? { shortId: i.video!.shortId, opening: i.opening } : { videoAssetId: i.video!.videoAssetId, thumbAssetId: i.video!.thumbAssetId }), title: i.copy.title, caption: i.copy.caption, hashtags: tagsOf(i.copy.tags), language: i.video!.language, aiMade: i.copy.aiMade, scheduledAt: schedule ? times.get(i.key) : null, targets: targetsFrom(list, i.copy) })) } });
    toast('ok', schedule ? (settings?.live ? c.make.done : c.make.doneOff) : c.act.save);
    const first = [...times.values()].filter(Boolean).sort()[0]; router.push(schedule && first ? `/calendar?day=${dayOf(first, settings!.timeZone)}` : '/calendar'); return true;
  });
  const chosen = items.find((i) => i.key === picking);

  return (
    <div className="mx-auto max-w-5xl pb-28 lg:pb-8">
      <header className="mb-6"><Link href="/calendar" className="text-sm text-mute hover:text-ink">{c.title}</Link><h1 className="font-display mt-1 text-2xl font-extrabold md:text-3xl">{c.make.title}</h1></header>
      <section onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files].filter((f) => f.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(f.name))); }}
        className={cx('flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border-2 border-dashed p-5 transition-colors', over ? 'border-accent bg-accent/10' : 'border-line-2')}>
        <div className="min-w-0 flex-1 basis-56"><p className="font-display hidden text-lg font-bold lg:block">{c.make.drop}</p><p className="text-sm text-mute">{c.make.formats}</p></div>
        <button type="button" className="btn btn-primary btn-lg w-full sm:w-auto" onClick={() => input.current?.click()}>{c.make.choose}</button>
        <input ref={input} type="file" multiple accept="video/*,.mov" className="hidden" data-testid="files" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </section>

      <section className="mt-6"><h2 className="mb-2 text-sm font-semibold">{c.make.studio}</h2>
        {!studio ? <Spinner /> : studio.length === 0 ? <p className="text-sm text-mute">{c.make.studioNone}</p> : (
          <ul className="scroll-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 pt-1">{studio.map((v) => { const on = items.some((i) => i.video?.shortId === v.shortId); return (
            <li key={v.shortId} className="w-24 shrink-0"><button type="button" aria-pressed={on} onClick={() => addStudio(v)} className="block w-full text-start"><span className={cx('relative block rounded-xl', on && 'ring-2 ring-accent ring-offset-2 ring-offset-bg')}><Thumb id={v.thumbAssetId} className="w-full" />{on && <span className="absolute end-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-accent text-sm font-bold text-accent-ink" aria-hidden>✓</span>}</span><span className="mt-1.5 line-clamp-2 text-xs leading-snug text-ink-2">{v.name}</span>{v.used && <span className="text-[11px] text-mute">{c.make.used}</span>}</button></li>); })}</ul>)}
      </section>

      {items.length > 0 && settings && nets && (
        <>
          <section className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div><h2 className="font-display text-lg font-bold">{c.make.where}</h2><p className="mb-3 text-sm text-mute">{c.make.whereHelp}</p><NetPicker nets={nets} value={list} onChange={setChoices} />{list.length === 0 && <p className="mt-2 text-sm text-warn">{c.make.noNet}</p>}</div>
            {items.length > 1 && <div><h2 className="font-display mb-3 text-lg font-bold">{c.make.when}</h2>
              <div className="flex gap-1 rounded-xl border border-line bg-panel p-1" role="radiogroup">{([[1, c.make.daily], [undefined, c.make.every]] as const).map(([v, l]) => <button type="button" key={l} role="radio" aria-checked={perDay === v} className={cx('tab min-h-10 flex-1', perDay === v && 'bg-panel-3 !text-ink')} onClick={() => setPerDay(v)}>{l}</button>)}</div>
              <label className="mt-3 flex items-center gap-3 text-sm"><span className="shrink-0 text-mute">{c.make.from}</span><input type="date" className="field tc !w-44" min={dayOf(Date.now(), settings.timeZone)} value={from} onChange={(e) => setFrom(e.target.value)} /></label></div>}
          </section>
          <ul className="mt-8 space-y-4">
            {items.map((i) => { const at = times.get(i.key); return (
              <li key={i.key} className="card p-4" data-testid="item">
                <div className="flex items-start gap-4">
                  <Thumb id={i.video?.thumbAssetId ?? null} className="w-16 sm:w-20" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2"><p className="line-clamp-2 font-semibold leading-snug" dir="auto">{i.copy.title || i.name}</p><button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={() => setItems((x) => x.filter((k) => k.key !== i.key))}>{c.make.remove}</button></div>
                    {i.state === 'failed' ? <p className="mt-1 text-sm text-bad">{i.note}</p> : i.state !== 'ready' ? <div className="mt-2 space-y-1.5"><p className="text-sm text-cyan">{i.state === 'up' ? <>{c.make.upload} <span className="tc">{Math.round(i.p * 100)}%</span></> : c.make.prepare}</p><Progress value={i.p} /></div> : null}
                    {i.state !== 'failed' && <button type="button" className={cx('btn mt-3 w-full !justify-start whitespace-normal text-start sm:w-auto', at ? 'btn-soft' : 'btn-danger')} onClick={() => setPicking(i.key)}>{at ? clock.full(at) : c.make.needTime}<span className="ms-auto text-xs font-normal text-cyan sm:ms-3">{c.act.move}</span></button>}
                  </div>
                </div>
                {i.state === 'ready' && i.video && <div className="mt-3 space-y-3"><OpeningPick second={i.video.second} value={i.opening} onChange={(opening) => patch(i.key, { opening })} /><Problems list={stops(list, i.copy, factsOf(i.video, i.opening))} /><details open={items.length === 1}><summary className="flex min-h-10 cursor-pointer items-center text-sm text-cyan">{c.act.edit}</summary><div className="pt-2"><CopyFields value={i.copy} choices={list} language={i.video.language} onChange={(copy) => patch(i.key, { copy })} /></div></details></div>}
              </li>); })}
          </ul>
          <p className="mt-5 text-sm text-mute">{fill(c.computer, { n: settings.lateMinutes })}</p>
          <div className="sticky bottom-[4.6rem] z-20 -mx-4 mt-5 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:mx-0 lg:rounded-t-xl">
            {usd > 0 && <p className="mb-2 text-sm text-warn">{fill(c.make.price, { n: usd })}</p>}
            <div className="flex gap-2"><button type="button" className="btn btn-primary btn-lg flex-1" disabled={!!busy || waiting || !good.length || !list.length || blocked || noTime} onClick={() => send(true)}><Busy on={busy === 'go' || waiting}>{good.length === 1 ? c.make.goOne : fill(c.make.go, { n: good.length })}</Busy></button>
              <button type="button" className="btn btn-ghost btn-lg whitespace-normal leading-tight" disabled={!!busy || waiting || !good.length || !list.length} onClick={() => send(false)}><Busy on={busy === 'draft'}>{c.make.draft}</Busy></button></div>
          </div>
        </>
      )}
      <Modal open={!!chosen} onClose={() => setPicking(null)} title={c.pick.title} wide>
        {chosen && settings && <SlotPicker settings={settings} value={times.get(chosen.key) ?? null} busy={[...busyTimes, ...items.flatMap((i) => (i.key !== chosen.key && times.get(i.key) ? [times.get(i.key)!] : []))]} onPick={(at) => { patch(chosen.key, { at, fixed: true }); setPicking(null); }} />}
      </Modal>
    </div>
  );
}
