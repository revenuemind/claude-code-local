'use client';
import { Fragment } from 'react';
import { cx } from '@/components/ui';
import { autoText, costUsd, lettersIn, network, problemsFor, type VideoFacts } from '@/lib/publishing/networks';
import { fill, NetMark, useCal, useNetName, type Choice, type NetView } from './lib';

export interface Copy { title: string; caption: string; tags: string; aiMade: boolean; /** Texts written for one network only. */ own: Record<string, { title?: string; caption?: string }> }
export const tagsOf = (s: string) => s.split(/[\s,]+/).filter(Boolean).slice(0, 30);
export const textFor = (id: string, c: Copy) => ({ ...autoText(id, c), ...Object.fromEntries(Object.entries(c.own[id] ?? {}).filter(([, v]) => v !== undefined)) });
/** The texts exactly as they are on the screen, so that what was approved is what goes out. */
export const targetsFrom = (choices: Choice[], c: Copy) => choices.map((x) => ({ ...x, ...textFor(x.network, c) }));
export const stops = (choices: Choice[], c: Copy, v: VideoFacts) => choices.flatMap((x) => { const t = textFor(x.network, c); return problemsFor(x.network, v, t.caption, t.title).map((p) => ({ ...p, network: x.network })); }).filter((p, i, a) => a.findIndex((q) => q.what === p.what && (q.network === p.network || p.what === 'not_vertical')) === i);
export const priceOf = (choices: Choice[], c: Copy, nets: NetView[]) => choices.reduce((n, x) => n + (x.accountId && !nets.find((k) => k.id === x.network)?.accounts.find((a) => a.id === x.accountId)?.practice ? costUsd(x.network, textFor(x.network, c).caption) : 0), 0);

export function Problems({ list }: { list: Array<{ what: string; stop: boolean; network: string }> }) {
  const { c } = useCal(); const name = useNetName(); if (!list.length) return null;
  return <ul className="space-y-1 text-sm">{list.map((p) => <li key={p.what + p.network} className={p.stop ? 'text-bad' : 'text-warn'}>{fill(c.problem[p.what], { n: name(p.network) })}</li>)}</ul>;
}

/** Title, text and hashtags that all networks share, and under them the exact text of every network. */
export function CopyFields({ value, onChange, choices, language }: { value: Copy; onChange: (v: Copy) => void; choices: Choice[]; language?: string }) {
  const { c } = useCal(); const name = useNetName(); const ids = [...new Set(choices.map((x) => x.network))]; const set = (p: Partial<Copy>) => onChange({ ...value, ...p });
  const own = (id: string, p: { title?: string; caption?: string } | null) => { const { [id]: before, ...rest } = value.own; set({ own: p ? { ...rest, [id]: { ...before, ...p } } : rest }); };
  return (
    <div className="space-y-3" lang={language}>
      <label className="block"><span className="label">{c.make.name}</span><input className="field" dir="auto" maxLength={200} value={value.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="block"><span className="label">{c.make.text}</span><textarea className="field min-h-24 leading-relaxed" dir="auto" maxLength={5000} value={value.caption} onChange={(e) => set({ caption: e.target.value })} /></label>
      <label className="block"><span className="label">{c.make.tags}</span><input className="field" dir="auto" maxLength={600} value={value.tags} onChange={(e) => set({ tags: e.target.value })} /></label>
      {ids.length > 0 && (
        <details className="rounded-xl border border-line">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm text-ink-2 hover:text-ink">{c.make.perNet}</summary>
          <div className="space-y-4 border-t border-line p-3">
            {ids.map((id) => { const t = textFor(id, value); const n = network(id); const len = lettersIn(id, t.caption); return (
              <Fragment key={id}><div>
                <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold"><NetMark id={id} />{name(id)}<span className={cx('ms-auto text-xs font-normal', len > n.text ? 'text-bad' : 'text-mute')}>{fill(c.make.letters, { a: len, b: n.text })}</span></div>
                {n.title > 0 && <input aria-label={`${c.make.name} ${name(id)}`} className="field mb-2" dir="auto" maxLength={n.title} value={t.title} onChange={(e) => own(id, { title: e.target.value })} />}
                <textarea aria-label={`${c.make.text} ${name(id)}`} className="field min-h-20 leading-relaxed" dir="auto" value={t.caption} onChange={(e) => own(id, { caption: e.target.value })} />
                {value.own[id] && <button type="button" className="mt-1 min-h-9 text-xs text-cyan" onClick={() => own(id, null)}>{c.make.apply}</button>}
              </div></Fragment>); })}
          </div>
        </details>
      )}
      <label className="flex cursor-pointer items-start gap-3 py-1 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-accent)]" checked={value.aiMade} onChange={(e) => set({ aiMade: e.target.checked })} /><span>{c.make.ai}<span className="block text-xs text-mute">{c.make.aiHelp}</span></span></label>
    </div>
  );
}
