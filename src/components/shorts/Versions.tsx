'use client';
import { useState } from 'react';
import { cx, Progress } from '@/components/ui';
import { NetMark } from '@/components/calendar/lib';
import { assetUrl } from '@/lib/client/api';
import { fullText, lettersIn, network, NETWORKS } from '@/lib/publishing/networks';
import { threadFor, textsFor } from '@/lib/rm/texts';
import type { Kit } from '@/lib/rm/versions';
import { fill } from './dict';
import { Busy, CopyButton, useRm, type Short } from './lib';

const FIRST = ['youtube', 'instagram', 'tiktok', 'facebook', 'linkedin', 'x'];
type Go = (action: string, body?: unknown) => Promise<Short | undefined>;
/** The set that belongs to the video on the screen. */
export const kitNow = (s: Short): Kit | null => (s.kit && s.kit.of === s.videoAssetId ? s.kit : null);

/** What goes with this video on every network: its own text, the pictures for a carousel, and the thread for X. */
export function Versions({ s, busy, go }: { s: Short; busy: string | null; go: Go }) {
  const { d, locale } = useRm(); const v = d.versions; const [net, setNet] = useState('instagram'); const [all, setAll] = useState(false);
  const script = s.script!; const kit = kitNow(s); const n = network(net); const name = (id: string) => network(id).name[locale === 'he' ? 'he' : 'en'];
  const t = textsFor([net], { title: script.post.title, caption: script.post.description }, script)[net]; const text = fullText(net, { caption: t.caption, hashtags: script.post.hashtags }); const thread = threadFor(net, script);
  const shown = all ? NETWORKS.map((x) => x.id as string) : FIRST; const pictures = net === 'instagram' || net === 'linkedin' || net === 'facebook' || net === 'tiktok';
  return (
    <section className="card p-4" data-testid="versions">
      <h2 className="font-display text-lg font-bold">{v.title}</h2><p className="text-sm text-mute">{v.help}</p>
      <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label={v.title}>
        {shown.map((id) => <button key={id} type="button" role="radio" aria-checked={net === id} onClick={() => setNet(id)} className={cx('flex min-h-11 items-center gap-2 rounded-xl border px-2.5 text-sm transition-colors', net === id ? 'border-accent bg-accent/15 font-semibold text-ink' : 'border-line text-ink-2 hover:border-line-2')}><NetMark id={id} />{name(id)}</button>)}
        {!all && <button type="button" className="min-h-11 px-2 text-sm text-cyan" onClick={() => setAll(true)} aria-label={v.more}>+{NETWORKS.length - FIRST.length}</button>}
      </div>

      <div className="mt-4 border-t border-line pt-4" lang={s.language}>
        {n.title > 0 && <div className="mb-3 flex items-start justify-between gap-3"><p className="min-w-0 font-semibold leading-snug" dir="auto">{t.title}</p><CopyButton text={t.title} /></div>}
        <Piece text={text} label={thread.length ? fill(v.post, { n: 1 }) : v.text} net={net} />
        {thread.length > 0 && <ol className="mt-4 space-y-4 border-s-2 border-line ps-3">{thread.map((x, i) => <li key={i}><Piece text={x} label={fill(v.post, { n: i + 2 })} net="x" /></li>)}</ol>}
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{v.carousel}</h3>
          {kit?.state === 'ready' && <div className="flex flex-wrap gap-2">{net === 'linkedin' && kit.pdf && <a className="btn btn-soft btn-sm min-h-10" href={assetUrl(kit.pdf, true)} download>{v.pdf}</a>}{kit.slides.length > 0 && <SaveAll ids={kit.slides} name={script.post.title} />}</div>}</div>
        {!kit ? <><p className="mt-1 text-sm text-mute">{v.none}</p><button type="button" className="btn btn-soft mt-3" disabled={!!busy} onClick={() => go('kit')}><Busy on={busy === 'kit'}>{v.make}</Busy></button></>
          : kit.state === 'making' && !kit.slides.length ? <div className="mt-2 space-y-2"><p className="text-sm text-cyan" aria-live="polite">{v.making}</p><Progress value={0.4} /></div>
          : kit.state === 'failed' ? <><p className="mt-1 text-sm text-bad">{v.failed}</p><button type="button" className="btn btn-soft mt-3" disabled={!!busy} onClick={() => go('kit')}><Busy on={busy === 'kit'}>{d.fail.retry}</Busy></button></>
          : <><p className="mt-0.5 text-sm text-mute">{fill(pictures ? v.slides : v.slidesOther, { n: kit.slides.length })}</p>
            <ul className="scroll-thin -mx-4 mt-3 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2">{kit.slides.map((id, i) => <li key={id} className="w-36 shrink-0 snap-start"><a href={assetUrl(id)} target="_blank" rel="noreferrer" aria-label={fill(v.slide, { n: i + 1 })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={assetUrl(id)} alt={fill(v.slide, { n: i + 1 })} loading="lazy" width={1080} height={1350} className="w-full rounded-lg outline outline-1 -outline-offset-1 outline-black/10" /></a></li>)}</ul></>}
      </div>
    </section>
  );
}

function Piece({ text, label, net }: { text: string; label: string; net: string }) {
  const { d } = useRm(); const len = lettersIn(net, text); const max = network(net).text;
  return <div><div className="mb-1 flex items-center justify-between gap-3"><span className="text-xs text-mute">{label}, <span className={cx('tabular-nums', len > max && 'text-bad')}>{fill(d.versions.letters, { a: len, b: max })}</span></span><CopyButton text={text} /></div><p className="max-h-64 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-ink-2 scroll-thin" dir="auto">{text}</p></div>;
}

/** On a phone that allows it the pictures go straight to the app; everywhere else they are downloaded one by one. */
function SaveAll({ ids, name }: { ids: string[]; name: string }) {
  const { d } = useRm(); const [on, setOn] = useState(false);
  return <button type="button" className="btn btn-soft btn-sm min-h-10" disabled={on} onClick={async () => {
    setOn(true);
    try {
      const files = await Promise.all(ids.map(async (id, i) => new File([await (await fetch(assetUrl(id))).blob()], `${i + 1}.jpg`, { type: 'image/jpeg' })));
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) await navigator.share({ files, title: name }).catch(() => {});
      else for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); await new Promise((r) => setTimeout(r, 250)); URL.revokeObjectURL(a.href); }
    } finally { setOn(false); }
  }}><Busy on={on}>{d.versions.save}</Busy></button>;
}

/** Under the player: the same video with its strongest moment in front. */
export function SecondOpening({ s, busy, go, on, onShow }: { s: Short; busy: string | null; go: Go; on: boolean; onShow: (on: boolean) => void }) {
  const { d } = useRm(); const v = d.versions; const kit = kitNow(s); const scenes = s.script?.scenes ?? []; const making = kit?.state === 'making';
  if (!kit || (!kit.alt && !making) || scenes.length < 3) return null;
  return (
    <div className="space-y-2">
      <div className="flex gap-1 rounded-xl border border-line bg-panel p-1" role="radiogroup" aria-label={v.which}>{([[false, v.first], [true, v.second]] as const).map(([x, l]) => <button type="button" key={l} role="radio" aria-checked={on === x} disabled={x && !kit.alt} className={cx('tab min-h-10 flex-1', on === x && 'bg-panel-3 !text-ink')} onClick={() => onShow(x)}>{l}</button>)}</div>
      {making ? <p className="text-center text-sm text-cyan" aria-live="polite">{v.openMaking}</p> : on && kit.alt && (
        <label className="block text-sm"><span className="label">{v.starts}</span><select className="field" disabled={!!busy || !['review', 'approved'].includes(s.status)} value={kit.alt.scene} onChange={(e) => go('kit', { scene: Number(e.target.value) })}>{scenes.map((x, i) => (i ? <option key={i} value={i}>{i + 1}. {x.heading}</option> : null))}</select></label>)}
    </div>
  );
}
