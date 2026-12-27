'use client';
import { useEffect, useState } from 'react';
import { cx, Modal } from '@/components/ui';
import { Busy } from '@/components/shorts/lib';
import { apiFetch, assetUrl } from '@/lib/client/api';
import { fullText, network } from '@/lib/publishing/networks';
import type { PublishSettings } from '@/lib/rm/publish-settings';
import { fill, NetMark, SlotPicker, Thumb, useCal, useClock, useDo, useNetName, type NetView, type Post, type Target, type VideoItem } from './lib';
import { CopyFields, OpeningPick, priceOf, tagsOf, targetsFrom, type Copy } from './Texts';

const TONE: Record<string, string> = { published: 'text-ok', practiced: 'text-ok', failed: 'text-bad', unsure: 'text-warn', missed: 'text-warn', ready: 'text-accent-2', publishing: 'text-cyan', processing: 'text-cyan' };
export const STATE_TONE: Record<string, string> = { waiting: 'text-warn', done: 'text-ok', publishing: 'text-cyan', scheduled: 'text-ink-2', draft: 'text-mute', canceled: 'text-mute' };
const HAND = ['ready', 'unsure', 'missed', 'failed'];

/** One video in the calendar: where it stands on every network, and everything that can be done with it. */
export function PostView({ post, settings, nets, busyTimes, onChange, onClose }: { post: Post; settings: PublishSettings; nets: NetView[]; busyTimes: string[]; onChange: (p: Post) => void; onClose: () => void }) {
  const { c } = useCal(); const name = useNetName(); const { busy, run } = useDo(); const clock = useClock(settings.timeZone);
  const [view, setView] = useState<'main' | 'time' | 'text' | 'now'>('main');
  const fresh = post.targets.every((t) => ['draft', 'scheduled', 'ready', 'missed', 'failed', 'unsure', 'canceled'].includes(t.status)); const live = post.status !== 'canceled';
  const act = (action: string, body: object = {}) => run(action + ((body as { targetId?: string }).targetId ?? ''), async () => onChange((await apiFetch<{ post: Post }>(`/api/posts/${post.id}/${action}`, { body })).post));
  const patch = (body: object, back = true) => run('save', async () => { onChange((await apiFetch<{ post: Post }>(`/api/posts/${post.id}`, { method: 'PATCH', body })).post); if (back) setView('main'); return true; });
  const [copy, setCopy] = useState<Copy>(() => ({ title: post.title, caption: post.caption, tags: post.hashtags.join(' '), aiMade: post.aiMade, own: Object.fromEntries(post.targets.map((t) => [t.network, { title: t.title, caption: t.caption }])), thread: post.targets.find((t) => t.thread.length)?.thread ?? [], withThread: true }));
  const [opening, setOpening] = useState(post.opening); const [second, setSecond] = useState<VideoItem['second']>(null);
  useEffect(() => { if (view === 'text' && post.shortId && fresh) void apiFetch<{ videos: VideoItem[] }>('/api/posts/studio').then((r) => setSecond(r.videos.find((v) => v.shortId === post.shortId)?.second ?? null)).catch(() => {}); }, [view, post.shortId, fresh]);
  const choices = post.targets.map((t) => ({ network: t.network, accountId: t.accountId })); const sendable = post.targets.filter((t) => ['draft', 'scheduled', 'missed', 'failed'].includes(t.status));
  const usd = Math.round(priceOf(choices, copy, nets) * 1000) / 1000; const nowUsd = Math.round(sendable.reduce((n, t) => n + t.costUsd, 0) * 1000) / 1000;
  const real = sendable.filter((t) => t.accountId && !t.practice);

  return (
    <Modal open onClose={onClose} wide={view === 'time'} title={<span className="line-clamp-1" dir="auto">{post.title || c.title}</span>}>
      {view === 'time' ? <div><button type="button" className="mb-3 min-h-9 text-sm text-cyan" onClick={() => setView('main')}>{c.act.close}</button><SlotPicker value={post.scheduledAt} settings={settings} busy={busyTimes} onPick={(at) => void patch({ scheduledAt: at, schedule: true, approvedUsd: usd })} />{usd > 0 && post.status !== 'scheduled' && <p className="mt-3 text-sm text-warn">{fill(c.make.price, { n: usd })}</p>}</div>
        : view === 'text' ? <div className="space-y-4"><OpeningPick second={second} value={opening} onChange={setOpening} /><CopyFields value={copy} onChange={setCopy} choices={choices} language={post.language} />{usd > 0 && <p className="text-sm text-warn">{fill(c.make.price, { n: usd })}</p>}
          <div className="flex gap-2"><button type="button" className="btn btn-primary flex-1" disabled={!!busy} onClick={() => patch({ title: copy.title, caption: copy.caption, hashtags: tagsOf(copy.tags), aiMade: copy.aiMade, targets: targetsFrom(choices, copy), approvedUsd: usd, ...(opening !== post.opening ? { opening } : {}) })}><Busy on={busy === 'save'}>{c.act.save}</Busy></button><button type="button" className="btn btn-ghost" onClick={() => setView('main')}>{c.cancel}</button></div></div>
        : view === 'now' ? <div><h3 className="font-display text-lg font-bold">{c.nowTitle}</h3><p className="mt-2 text-sm leading-relaxed text-ink-2">{fill(c.nowBody, { n: real.map((t) => name(t.network)).join(', ') })}</p>{nowUsd > 0 && <p className="mt-2 text-sm text-warn">{fill(c.make.price, { n: nowUsd })}</p>}
          <div className="mt-5 flex gap-2"><button type="button" className="btn btn-primary flex-1" disabled={!!busy} onClick={async () => { await act('now', { approvedUsd: nowUsd }); setView('main'); }}><Busy on={busy === 'now'}>{c.act.now}</Busy></button><button type="button" className="btn btn-ghost" onClick={() => setView('main')}>{c.cancel}</button></div></div>
        : <div className="space-y-5">
          <div className="flex gap-4">
            <a href={assetUrl(post.videoAssetId)} target="_blank" rel="noreferrer" aria-label={c.act.file}><Thumb id={post.thumbAssetId} className="w-20" /></a>
            <div className="min-w-0 flex-1"><p className={cx('text-sm font-semibold', STATE_TONE[post.state])}>{c.state[post.state]}</p>
              <p className="font-display mt-0.5 text-lg font-bold">{post.scheduledAt ? clock.full(post.scheduledAt) : c.drafts}</p>{post.opening === 2 && <p className="text-sm text-mute">{c.open.second}</p>}
              {live && fresh && <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="btn btn-soft btn-sm min-h-9" onClick={() => setView('time')}>{post.scheduledAt ? c.act.move : c.act.schedule}</button><button type="button" className="btn btn-ghost btn-sm min-h-9" onClick={() => setView('text')}>{c.act.edit}</button></div>}</div>
          </div>
          <ul className="divide-y divide-line border-y border-line">{post.targets.map((t) => <Row key={t.id} t={t} post={post} busy={busy} act={act} />)}</ul>
          <div className="flex flex-wrap gap-2">
            {live && sendable.length > 0 && real.length > 0 && <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => setView('now')}>{c.act.now}</button>}
            {live && post.targets.some((t) => ['draft', 'scheduled', 'ready', 'missed', 'failed', 'unsure'].includes(t.status)) && <button type="button" className="btn btn-ghost text-mute" disabled={!!busy} onClick={() => act('cancel')}>{c.act.cancel}</button>}
            {!live && <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => act('restore')}>{c.act.restore}</button>}
          </div>
        </div>}
    </Modal>
  );
}

function Row({ t, post, busy, act }: { t: Target; post: Post; busy: string | null; act: (a: string, b?: object) => Promise<unknown> }) {
  const { c } = useCal(); const name = useNetName(); const [copied, setCopied] = useState(false); const [url, setUrl] = useState(''); const byHand = post.status !== 'canceled' && HAND.includes(t.status);
  const text = [t.title && `${t.title}\n`, fullText(t.network, t), ...t.thread.map((x) => `\n${x}`)].filter(Boolean).join('\n');
  const why = t.error ? c.why[t.error.split(':')[0]] : null;
  return (
    <li className="py-3">
      <div className="flex items-center gap-2.5"><NetMark id={t.network} /><span className="min-w-0 flex-1 text-sm font-semibold">{name(t.network)}{t.account && <bdi className="ms-1.5 text-xs font-normal text-mute">{t.practice ? c.practice : t.account}</bdi>}</span>
        <span className={cx('text-end text-sm', TONE[t.status] ?? 'text-mute')}>{!t.accountId && t.status === 'scheduled' ? c.self : c.target[t.status]}</span></div>
      {t.url && <a className="mt-1 inline-flex min-h-9 items-center text-sm text-cyan hover:underline" href={t.url} target="_blank" rel="noreferrer noopener">{c.act.view}</a>}
      {why ? <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{why}</p> : t.error && <details className="mt-1 text-xs text-mute"><summary className="cursor-pointer py-1">{c.target.failed}</summary><p dir="ltr" className="break-words">{t.error}</p></details>}
      {!t.accountId && t.status === 'scheduled' && <p className="mt-1 text-xs text-mute">{c.selfHelp}</p>}
      {byHand && (
        <div className="mt-2.5 space-y-2">
          <div className="flex flex-wrap gap-2">
            {(t.status === 'missed' || t.status === 'failed') && <button type="button" className="btn btn-primary btn-sm min-h-10" disabled={!!busy} onClick={() => act(t.status === 'missed' ? 'late' : 'retry', { targetId: t.id, approvedUsd: t.costUsd })}><Busy on={busy === (t.status === 'missed' ? 'late' : 'retry') + t.id}>{t.status === 'missed' ? c.act.late : c.act.retry}</Busy></button>}
            {t.status !== 'unsure' && <a className="btn btn-soft btn-sm min-h-10" href={assetUrl(post.videoAssetId, true)} download>{c.act.file}</a>}
            {t.status !== 'unsure' && <button type="button" className="btn btn-soft btn-sm min-h-10" onClick={async () => { await navigator.clipboard.writeText(text).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? c.act.copied : c.act.copy}</button>}
            <a className="btn btn-ghost btn-sm min-h-10" href={network(t.network).open} target="_blank" rel="noreferrer noopener">{c.act.open}</a>
            {t.status === 'unsure' && <button type="button" className="btn btn-ghost btn-sm min-h-10" disabled={!!busy} onClick={() => act('retry', { targetId: t.id, approvedUsd: t.costUsd })}>{c.act.again}</button>}
          </div>
          <div className="flex gap-2"><input className="field" dir="ltr" type="url" inputMode="url" placeholder="https://" aria-label={c.act.view} value={url} onChange={(e) => setUrl(e.target.value)} /><button type="button" className="btn btn-ghost btn-sm min-h-10" disabled={!!busy} onClick={() => act('posted', { targetId: t.id, url })}>{c.act.posted}</button></div>
        </div>
      )}
    </li>
  );
}
