'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { cx, Progress } from '@/components/ui';
import { apiFetch } from '@/lib/client/api';
import { dailyDict } from '@/components/daily/dict';
import { fill } from './dict';
import { Frame, isBusy, LiveShot, usePoll, useRm, type ShortItem } from './lib';

const WAITING = ['review', 'script_review', 'needs_voice', 'needs_cost', 'failed'];

export function ShortsHome({ initial }: { initial: ShortItem[] }) {
  const { d, date, locale } = useRm(); const router = useRouter();
  const [items, setItems] = useState(initial); const [text, setText] = useState('');
  const working = items.filter(isBusy);
  usePoll(async () => setItems((await apiFetch<{ shorts: ShortItem[] }>('/api/shorts')).shorts), working.length ? 2500 : 12_000);
  const inDaily = (s: ShortItem) => !!s.daily && ['review', 'needs_voice', 'script_review'].includes(s.status); // these have a page of their own
  const waiting = items.filter((s) => WAITING.includes(s.status) && !inDaily(s)).sort((a, b) => WAITING.indexOf(a.status) - WAITING.indexOf(b.status));
  const w = dailyDict(locale); const fresh = items.filter(inDaily).length;
  const done = items.filter((s) => s.status === 'approved'); const aside = items.filter((s) => s.status === 'canceled');
  const go = (kind: string) => router.push(`/shorts/new?kind=${kind}${text.trim() ? `&text=${encodeURIComponent(text.trim().slice(0, 1500))}` : ''}`);

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <form onSubmit={(e) => { e.preventDefault(); go('topic'); }}>
        <label htmlFor="ask" className="font-display block text-[1.75rem] font-extrabold leading-tight md:text-4xl">{d.home.ask}</label>
        <textarea id="ask" className="field field-lg mt-4 min-h-28" value={text} onChange={(e) => setText(e.target.value)} placeholder={d.home.askPh} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go('topic'); }} />
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
          <button className="btn btn-primary btn-lg col-span-2 sm:px-10">{d.home.go}</button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => go('recording')}>{d.home.rec}</button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => go('script')}>{d.home.script}</button>
        </div>
      </form>

      {fresh > 0 && <Link href="/daily" className="flex items-center justify-between gap-3 rounded-2xl bg-accent/15 px-4 py-3.5 font-semibold ring-1 ring-accent/40 transition-colors hover:bg-accent/25"><span>{fresh === 1 ? w.homeOne : fill(w.home, { n: fresh })}</span><span aria-hidden className="rtl:rotate-180">→</span></Link>}

      {items.length === 0 ? <p className="max-w-lg text-ink-2">{d.home.empty}</p> : (
        <>
          {working.length > 0 && (
            <Section title={d.home.working}>
              <ul className="space-y-2">
                {working.map((s) => (
                  <li key={s.id}><Link href={`/shorts/${s.id}`} className="card card-hover flex items-center gap-4 p-3">
                    {s.shot ? <LiveShot id={s.id} shot={s.shot} className="w-16" /> : <Frame className="w-16" thumb={s.thumbAssetId} />}
                    <span className="min-w-0 flex-1 space-y-2"><span className="block truncate font-semibold">{s.title}</span><span className="block text-sm text-cyan">{d.stage[s.stage ?? 'queued'] ?? d.status[s.status]}</span><Progress value={s.progress} /></span>
                  </Link></li>
                ))}
              </ul>
            </Section>
          )}
          <Section title={d.home.waiting} count={waiting.length}>
            {waiting.length === 0 ? <p className="text-sm text-mute">{d.home.nothing}</p> : (
              <ul className="grid gap-2 md:grid-cols-2">
                {waiting.map((s) => (
                  <li key={s.id}><Link href={`/shorts/${s.id}`} className="card card-hover flex h-full items-center gap-4 p-3">
                    <Frame className="w-16" thumb={s.thumbAssetId} />
                    <span className="min-w-0 flex-1"><span className="line-clamp-2 font-semibold leading-snug">{s.title}</span>
                      <span className={cx('mt-1 block text-sm', s.status === 'failed' ? 'text-bad' : 'text-accent-2')}>{d.status[s.status]}</span>
                      <span className="mt-0.5 block text-xs text-mute">{date(s.updatedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></span>
                  </Link></li>
                ))}
              </ul>
            )}
          </Section>
          {done.length > 0 && <Section title={d.home.done} count={done.length}><Grid items={done} /></Section>}
          {aside.length > 0 && <details><summary className="cursor-pointer text-sm text-mute">{d.home.aside} ({aside.length})</summary><div className="mt-4 opacity-70"><Grid items={aside} /></div></details>}
        </>
      )}
    </div>
  );
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return <section><h2 className="font-display mb-3 flex items-baseline gap-2 text-lg font-bold">{title}{!!count && <span className="tc text-sm font-medium text-mute">{count}</span>}</h2>{children}</section>;
}
function Grid({ items }: { items: ShortItem[] }) {
  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {items.map((s) => <li key={s.id}><Link href={`/shorts/${s.id}`} className="group block"><Frame thumb={s.thumbAssetId} className="w-full transition-transform group-hover:-translate-y-0.5" /><span className="mt-2 line-clamp-2 text-xs leading-snug text-ink-2">{s.title}</span></Link></li>)}
    </ul>
  );
}
