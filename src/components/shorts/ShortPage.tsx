'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx, Progress, Tabs } from '@/components/ui';
import { apiFetch, assetUrl } from '@/lib/client/api';
import type { Script } from '@/lib/rm/types';
import { dailyDict } from '@/components/daily/dict';
import { ShortPublish } from '@/components/calendar/ShortPublish';
import { fill } from './dict';
import { act, Busy, CopyButton, isBusy, LiveShot, type LiveView, Recorder, UploadButton, usePoll, useRm, useRun, type Short } from './lib';
import { saidIn, ScriptEditor, scriptSeconds, scriptWords } from './ScriptEditor';

export function ShortPage({ initial, usedToday, dailyCredits }: { initial: Short; usedToday: number; dailyCredits: number }) {
  const { d, locale } = useRm(); const { busy, run } = useRun();
  const [s, setS] = useState(initial); const [draft, setDraft] = useState<Script | null>(null); const [editing, setEditing] = useState(false);
  const [live, setLive] = useState<LiveView | null>(null);
  const dirty = !!draft && !!s.script && JSON.stringify(draft) !== JSON.stringify(s.script);
  const working = isBusy(s) || (!!s.stage && s.status !== 'failed');
  usePoll(async () => { const r = await apiFetch<{ short: Short; live: LiveView | null }>(`/api/shorts/${s.id}`); setS(r.short); setLive(r.live); }, working ? 1500 : 15_000);
  // A new script from the writer replaces the local copy, unless the owner is in the middle of an edit.
  const stamp = JSON.stringify(s.script);
  useEffect(() => { setDraft((x) => (x && JSON.stringify(x) !== stamp && editing ? x : s.script)); }, [stamp]); // eslint-disable-line react-hooks/exhaustive-deps
  // The small screen and the finished video are at the top, and the button that starts a build is at the bottom.
  const building = isBusy(s); const was = useRef(building);
  useEffect(() => { if (was.current !== building) { was.current = building; window.scrollTo({ top: 0 }); } }, [building]);
  useEffect(() => { document.title = `${working ? '… ' : ''}${s.title}`; }, [working, s.title]);

  const step = (key: string, fn: () => Promise<Short>, ok?: string) => run(key, fn, ok).then((r) => { if (r) { setS(r); setEditing(false); } return r; });
  const save = async () => { if (!dirty || !draft) return s; const r = (await apiFetch<{ short: Short }>(`/api/shorts/${s.id}`, { method: 'PUT', body: { script: draft } })).short; setS(r); return r; };
  const go = (action: string, body?: unknown) => step(action, async () => { if (action === 'advance') await save(); return act(s.id, action, body); });
  const finished = s.status === 'review' || s.status === 'approved';

  return (
    <div className="mx-auto max-w-5xl pb-10">
      <header className="mb-6">
        <Link href="/shorts" className="text-sm text-mute hover:text-ink">{d.nav.shorts}</Link>
        <h1 className="font-display mt-1 text-2xl font-extrabold leading-tight md:text-3xl" dir="auto">{s.title}</h1>
        <p className={cx('mt-1 text-sm font-medium', s.status === 'failed' ? 'text-bad' : s.status === 'approved' ? 'text-ok' : working ? 'text-cyan' : 'text-accent-2')}>{d.status[s.status]}</p>
      </header>

      {isBusy(s) && <Working s={s} live={live} onCancel={() => go('cancel')} busy={!!busy} />}
      {s.status === 'failed' && <Failed s={s} busy={busy} go={go} />}
      {s.status === 'canceled' && <button className="btn btn-primary btn-lg mb-6" disabled={!!busy} onClick={() => go('reopen')}><Busy on={busy === 'reopen'}>{d.review.back}</Busy></button>}

      {(finished || (s.status === 'canceled' && s.videoAssetId)) && s.videoAssetId ? (
        <div className="grid gap-8 md:grid-cols-[minmax(0,330px)_1fr]">
          <Player s={s} />
          <div className="min-w-0 space-y-6">
            {finished && <ShortPublish key={s.videoAssetId} shortId={s.id} videoAssetId={s.videoAssetId} approved={s.status === 'approved'} approving={busy === 'approve'} onApprove={s.status === 'review' ? () => void go('approve') : undefined}
              onScheduled={() => void apiFetch<{ short: Short }>(`/api/shorts/${s.id}`).then((r) => setS(r.short)).catch(() => {})} />}
            {s.status === 'approved' && <Panel tone="ok"><p className="text-sm">{d.review.approved} <bdi className="font-semibold">{s.approvedFolder}</bdi></p>
              <button className="btn btn-ghost btn-sm mt-3" disabled={!!busy} onClick={() => go('reopen')}>{d.review.back}</button></Panel>}
            {s.status === 'review' && <Fix busy={busy} label={d.review.fix} button={d.review.fixGo} onGo={(note) => go('revise', { note })} />}
            {s.status === 'review' && !!s.script?.warnings.length && <Panel tone="warn"><h2 className="text-sm font-semibold text-warn">{d.script.warnings}</h2><Notes items={s.script.warnings} /></Panel>}
            {s.status === 'review' && (s.voiceMode === 'none' || s.voiceMode === 'auto') && <div className="flex flex-wrap gap-2">{(s.voiceMode === 'none' ? (['auto', 'recording'] as const) : (['recording'] as const)).map((m) => <button key={m} className="btn btn-ghost flex-1" disabled={!!busy} onClick={() => step(m, async () => { await act(s.id, 'attach', { voiceMode: m }); return act(s.id, 'advance'); })}><Busy on={busy === m}>{m === 'auto' ? dailyDict(locale).auto : s.voiceMode === 'auto' ? dailyDict(locale).myVoice : dailyDict(locale).addVoice}</Busy></button>)}</div>}
            <Qa s={s} />
            {s.script && <Posts script={s.script} />}
            {s.status === 'review' && <Avatar s={s} busy={busy} step={step} go={go} used={usedToday} cap={dailyCredits} />}
            {s.status === 'review' && s.script && draft && (editing ? (
              <section className="space-y-4"><ScriptEditor script={draft} onChange={setDraft} />
                {s.voiceAssetId && s.inputKind !== 'recording' && s.voiceMode !== 'auto' && <p className="text-xs text-warn">{d.script.lostVoice}</p>}
                <div className="flex flex-wrap gap-2"><button className="btn btn-primary" disabled={!!busy} onClick={() => go('advance')}><Busy on={busy === 'advance'}>{d.review.rebuild}</Busy></button><button className="btn btn-ghost" onClick={() => { setDraft(s.script); setEditing(false); }}>{d.script.close}</button></div></section>
            ) : <div className="flex flex-wrap gap-2"><button className="btn btn-ghost" onClick={() => setEditing(true)}>{d.script.edit}</button><button className="btn btn-ghost" disabled={!!busy} onClick={() => go('advance')}><Busy on={busy === 'advance'}>{d.review.rebuild}</Busy></button><button className="btn btn-ghost text-mute" disabled={!!busy} onClick={() => go('cancel')}>{d.review.aside}</button></div>)}
          </div>
        </div>
      ) : null}

      {s.status === 'needs_voice' && s.script && <VoiceStep s={s} busy={busy} step={step} />}
      {s.status === 'needs_cost' && <CostStep s={s} kind="voice" busy={busy} go={go} />}

      {s.status === 'script_review' && draft && (
        <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
          <section className="min-w-0">
            {draft.warnings.length > 0 && <div className="mb-6"><Panel tone="warn"><h3 className="text-sm font-semibold text-warn">{d.script.warnings}</h3><Notes items={draft.warnings.slice(0, 2)} />{draft.warnings.length > 2 && <details className="mt-1"><summary className="cursor-pointer py-1 text-xs text-mute">{fill(d.script.moreNotes, { n: draft.warnings.length - 2 })}</summary><Notes items={draft.warnings.slice(2)} /></details>}</Panel></div>}
            <div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="font-display text-lg font-bold">{d.script.title}</h2><span className="text-xs text-mute">{d.script.about} <span className="tc">{scriptSeconds(draft)}</span> {d.make.sec}, <span className="tc">{scriptWords(draft)}</span> {d.script.words}</span></div>
            <ScriptEditor script={draft} onChange={(x) => { setEditing(true); setDraft(x); }} />
          </section>
          <aside className="space-y-5">
            <Panel><h3 className="text-sm font-semibold">{d.script.sources}</h3>
              {draft.sources.length ? <ul className="mt-2 space-y-1.5 text-sm">{draft.sources.map((x) => <li key={x.url}><a className="text-cyan underline-offset-4 hover:underline" href={x.url} target="_blank" rel="noreferrer noopener" dir="auto">{x.title}</a></li>)}</ul> : <p className="mt-1 text-sm text-mute">{d.script.noSources}</p>}</Panel>
            {s.writer !== 'offline' && <Fix busy={busy} label={d.script.fix} button={d.script.fixGo} placeholder={d.script.fixPh} onGo={(note) => step('revise', async () => { await save(); return act(s.id, 'revise', { note }); })} />}
            <Options s={s} busy={busy} step={step} />
          </aside>
          <div className="sticky bottom-[4.6rem] z-20 -mx-4 flex gap-2 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:col-span-2 lg:mx-0 lg:rounded-t-xl lg:px-4">
            <button className="btn btn-primary btn-lg flex-1" disabled={!!busy} onClick={() => go('advance')}><Busy on={busy === 'advance'}>{s.voiceMode === 'none' || s.voiceAssetId ? d.script.approveBuild : d.script.approve}</Busy></button>
            {dirty && <button className="btn btn-ghost btn-lg" disabled={!!busy} onClick={() => step('save', save, d.script.saved)}><Busy on={busy === 'save'}>{d.script.save}</Busy></button>}
          </div>
        </div>
      )}
    </div>
  );
}

type Step = (key: string, fn: () => Promise<Short>, ok?: string) => Promise<Short | undefined>;
type Go = (action: string, body?: unknown) => Promise<Short | undefined>;

function Panel({ children, tone }: { children: ReactNode; tone?: 'warn' | 'ok' | 'bad' }) {
  return <div className={cx('card p-4', tone === 'warn' && 'border-warn/30', tone === 'ok' && 'border-ok/30', tone === 'bad' && 'border-bad/30')}>{children}</div>;
}

function Notes({ items }: { items: string[] }) { return <ul className="mt-2 list-disc space-y-1.5 ps-4 text-sm text-ink-2">{items.map((w, i) => <li key={i} dir="auto">{w}</li>)}</ul>; }

function Working({ s, live, onCancel, busy }: { s: Short; live: LiveView | null; onCancel: () => void; busy: boolean }) {
  const { d } = useRm(); const order = s.status === 'writing' ? ['transcribing', 'writing', 'fixing'] : ['speaking', 'listening', 'voice', 'timing', 'compose', 'check', 'render', 'master', 'qa'];
  const at = order.indexOf(s.stage ?? '');
  const shown = s.status === 'writing' ? [] : order.filter((x) => (x === 'speaking' || x === 'listening' ? s.voiceMode === 'auto' : s.voiceAssetId || s.voiceMode === 'auto' ? true : x !== 'voice' && x !== 'timing'));
  const stage = d.stage[s.stage ?? 'queued'] ?? d.status[s.status];
  const scene = live?.scene ? live.scenes[live.scene - 1] : null;
  const left = s.stage === 'render' && live?.secondsLeft != null ? fill(d.live.left, { t: live.secondsLeft < 50 ? fill(d.live.seconds, { n: Math.max(5, Math.round(live.secondsLeft / 5) * 5) }) : live.secondsLeft < 90 ? d.live.minute : fill(d.live.minutes, { n: Math.round(live.secondsLeft / 60) }) }) : null;
  return (
    <section className="mb-8 grid items-start gap-5 sm:grid-cols-[250px_minmax(0,1fr)] sm:gap-8" data-testid="live">
      <div className="mx-auto w-[min(62vw,250px)] sm:w-full">
        <LiveShot id={s.id} shot={live?.shot ?? null} alt={d.live.alt} className="live-screen w-full">
          <Screen stage={stage} live={live} building={s.status === 'building'} />
        </LiveShot>
      </div>
      <div className="min-w-0">
        <div aria-live="polite" className="flex items-start justify-between gap-4"><p className="font-display text-xl font-bold text-cyan"><span className="rm-live me-2 inline-block h-2.5 w-2.5 rounded-full bg-cyan" />{stage}</p><button className="btn btn-ghost btn-sm" disabled={busy} onClick={onCancel}>{d.review.aside}</button></div>
        {s.status === 'building' && <div className="mt-4 space-y-2"><Progress value={s.progress} />
          {!!live?.frame && <p className="flex flex-wrap justify-between gap-x-4 text-sm text-mute"><span>{s.stage === 'render' ? <Counted text={d.live.frame} a={live.frame} b={live.frames} /> : d.live.sound}</span>{left && <span>{left}</span>}</p>}</div>}
        {scene && live && s.stage === 'render' && <div className="mt-5"><p className="text-sm text-mute"><Counted text={d.live.scene} a={live.scene!} b={live.scenes.length} /></p><p className="font-display mt-0.5 text-lg font-bold leading-snug" dir="auto">{scene.heading}</p><p className="mt-1 line-clamp-3 text-sm leading-relaxed text-ink-2" dir="auto">{scene.text}</p></div>}
        {s.status === 'writing' && live && live.scenes.length > 0 && <div className="mt-5"><h2 className="text-sm text-mute">{d.live.soFar}</h2><ol className="mt-2 space-y-3">{live.scenes.map((x, i) => <li key={i}><p className="font-display font-bold leading-snug" dir="auto">{x.heading}</p><p className="mt-0.5 text-sm leading-relaxed text-ink-2" dir="auto">{x.text}</p></li>)}</ol></div>}
        {shown.length > 1 && <ol className="mt-6 grid gap-1.5 text-sm">{shown.map((x) => { const i = order.indexOf(x); return <li key={x} className={cx(i < at ? 'text-ink-2' : i === at ? 'font-semibold text-ink' : 'text-mute')}><span className="me-2 inline-block w-4 text-center" aria-hidden>{i < at ? '✓' : i === at ? '●' : '·'}</span>{d.stage[x]}</li>; })}</ol>}
      </div>
    </section>
  );
}

/** Before there is a frame, the small screen says what is really going on. */
function Screen({ stage, live, building }: { stage: string; live: LiveView | null; building: boolean }) {
  const { d } = useRm(); const x = live?.doing; const now = !building ? live?.scenes.at(-1) : null;
  return (
    <div className="absolute inset-0 flex flex-col items-center px-5 text-center">
      <div className="flex h-[54%] flex-col items-center justify-end gap-2 pb-5"><p className="font-display text-lg font-bold leading-snug">{now ? <bdi>{now.heading}</bdi> : x && x.kind !== 'write' ? (x.kind === 'search' ? d.live.search : d.live.read) : stage}</p></div>
      <p className="line-clamp-5 pt-5 text-sm leading-relaxed text-ink-2" dir="auto">{now ? now.text : x && x.kind !== 'write' ? x.text : building ? d.live.first : ''}</p>
    </div>
  );
}

/** "Frame 120 of 900" with digits of equal width, so the line does not jump. */
function Counted({ text, a, b }: { text: string; a: number; b: number }) {
  return <>{text.split(/(\{a\}|\{b\})/).map((p, i) => (p === '{a}' ? <span key={i} className="tc">{a}</span> : p === '{b}' ? <span key={i} className="tc">{b}</span> : p))}</>;
}

function Failed({ s, busy, go }: { s: Short; busy: string | null; go: Go }) {
  const { d } = useRm(); const [code, ...rest] = (s.error ?? 'failed').split(': '); const key = d.fail[rest[0]] ? rest[0] : d.fail[code] ? code : 'failed';
  return (
    <div className="mb-6"><Panel tone="bad">
      <p className="font-semibold">{d.fail[key]}</p>
      {key === 'qa' && s.qa && <ul className="mt-2 text-sm text-ink-2">{s.qa.filter((c) => !c.ok && c.level === 'error').map((c) => <li key={c.id}>{d.qa[c.id] ?? c.id} <bdi className="text-mute">{c.detail}</bdi></li>)}</ul>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-primary" disabled={!!busy} onClick={() => go('retry')}><Busy on={busy === 'retry'}>{d.fail.retry}</Busy></button>
        {!s.script && s.inputKind !== 'topic' && s.inputText && <button className="btn btn-ghost" disabled={!!busy} onClick={() => go('offline')}>{d.fail.offline}</button>}
        {s.script && <button className="btn btn-ghost" disabled={!!busy} onClick={() => go('reopen')}>{d.review.back}</button>}
      </div>
      <details className="mt-3 text-xs text-mute"><summary className="cursor-pointer">{d.fail.details}</summary><pre dir="ltr" className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words">{s.error}</pre></details>
    </Panel></div>
  );
}

function Player({ s }: { s: Short }) {
  const { d, date } = useRm(); const list = useMemo(() => [...s.versions].reverse(), [s.versions]);
  const [id, setId] = useState(s.videoAssetId!); useEffect(() => { setId(s.videoAssetId!); }, [s.videoAssetId]);
  return (
    <div className="space-y-3 md:sticky md:top-6 md:self-start">
      <div className="frame mx-auto w-full max-w-[min(330px,calc((100svh-17.5rem)*9/16))] md:max-w-[330px]"><video key={id} src={assetUrl(id)} poster={s.thumbAssetId ? assetUrl(s.thumbAssetId) : undefined} controls playsInline preload="metadata" /></div>
      <a className="btn btn-ghost w-full" href={assetUrl(id, true)} download>{d.review.download}</a>
      {list.length > 1 && <details className="text-sm"><summary className="cursor-pointer text-mute">{d.review.versions} ({list.length})</summary><ul className="mt-2 space-y-1">{list.map((v, i) => <li key={v.videoAssetId}><button className={cx('w-full rounded-lg px-2 py-1.5 text-start text-xs hover:bg-panel-2', v.videoAssetId === id && 'bg-panel-3')} onClick={() => setId(v.videoAssetId)}><span className="font-semibold">{d.review.version} {list.length - i}</span> <span className="text-mute">{date(v.at, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</span>{v.note && <span className="line-clamp-1 text-ink-2" dir="auto">{v.note}</span>}</button></li>)}</ul></details>}
    </div>
  );
}

function Fix({ busy, label, button, placeholder, onGo }: { busy: string | null; label: string; button: string; placeholder?: string; onGo: (note: string) => Promise<unknown> }) {
  const [note, setNote] = useState('');
  return (
    <form className="card p-4" onSubmit={async (e) => { e.preventDefault(); if (await onGo(note)) setNote(''); }}>
      <label className="block text-sm font-semibold">{label}<textarea className="field mt-2 min-h-20 font-normal" dir="auto" value={note} onChange={(e) => setNote(e.target.value)} placeholder={placeholder} maxLength={2000} /></label>
      <button className="btn btn-soft mt-2 w-full" disabled={!!busy || note.trim().length < 2}><Busy on={busy === 'revise'}>{button}</Busy></button>
    </form>
  );
}

function Qa({ s }: { s: Short }) {
  const { d } = useRm(); if (!s.qa) return null; const bad = s.qa.filter((c) => !c.ok);
  return (
    <Panel tone={bad.length ? 'warn' : undefined}>
      <h2 className="text-sm font-semibold">{bad.length ? d.review.look : d.review.allGood}</h2>
      {bad.length > 0 && <ul className="mt-2 space-y-2 text-sm">{bad.map((c) => <li key={c.id}><span className="text-warn">{d.qa[c.id] ?? c.id}</span>{c.detail && c.id !== 'timing' && <> <bdi className="text-xs text-mute">{c.detail}</bdi></>}{d.qaFix[c.id] && <span className="block text-ink-2">{d.qaFix[c.id]}</span>}</li>)}</ul>}
      <details className="mt-3 text-xs text-mute"><summary className="cursor-pointer">{d.review.qa}</summary><ul className="mt-2 space-y-1">{s.qa.filter((c) => c.ok).map((c) => <li key={c.id}>✓ {d.qa[c.id] ?? c.id} {c.id !== 'timing' && c.id !== 'sources' && <bdi>{c.detail}</bdi>}</li>)}</ul></details>
    </Panel>
  );
}

function Posts({ script }: { script: Script }) {
  const { d } = useRm(); const [tab, setTab] = useState<'short' | 'x' | 'li'>('short'); const p = script.post;
  const text = tab === 'short' ? [p.title, '', p.description, '', p.hashtags.join(' ')].join('\n') : tab === 'x' ? p.xThread.join('\n\n') : p.linkedin;
  return (
    <section><div className="mb-2 flex items-center justify-between"><h2 className="font-display font-bold">{d.review.post}</h2><CopyButton text={text} /></div>
      <Tabs value={tab} onChange={setTab} items={[{ value: 'short', label: d.review.short }, { value: 'x', label: d.review.x }, { value: 'li', label: d.review.li }]} />
      <div className="card mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap p-4 text-sm leading-relaxed text-ink-2 scroll-thin" dir="auto">{text}</div></section>
  );
}

function VoiceStep({ s, busy, step }: { s: Short; busy: string | null; step: Step }) {
  const { d } = useRm(); const [big, setBig] = useState(false);
  const use = (id: string) => step('voice', async () => { await act(s.id, 'attach', { voiceAssetId: id }); return act(s.id, 'advance'); });
  return (
    <div className="space-y-5">
      <Panel><p className="mb-4 text-sm text-ink-2">{d.voice.read}</p><Recorder onDone={(a) => use(a.id)} /></Panel>
      <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">{d.script.title}</h2><button className="btn btn-ghost btn-sm" aria-pressed={big} onClick={() => setBig(!big)}>{d.voice.bigger}</button></div>
      <div className={cx('max-w-2xl space-y-4 leading-relaxed', big ? 'text-3xl font-semibold leading-snug' : 'text-xl')} dir={s.language === 'he' ? 'rtl' : 'ltr'}>{saidIn(s.script!).split('\n').map((x, i) => <p key={i}>{x}</p>)}</div>
      <Options s={s} busy={busy} step={step} />
      <button className="btn btn-ghost" disabled={!!busy} onClick={() => step('reopen', async () => (await apiFetch<{ short: Short }>(`/api/shorts/${s.id}`, { method: 'PUT', body: { script: s.script } })).short)}>{d.script.edit}</button>
    </div>
  );
}

function CostStep({ s, kind, busy, go }: { s: Short; kind: 'voice' | 'avatar'; busy: string | null; go: Go }) {
  const { d, num } = useRm(); const q = s.quotes.find((x) => x.kind === kind); if (!q || q.status !== 'pending') return null;
  const amount = `${num(q.amount)} ${q.unit === 'chars' ? d.cost.chars : d.cost.credits}`;
  return (
    <div className="max-w-xl"><Panel tone="warn">
      <h2 className="font-display text-lg font-bold">{kind === 'voice' ? d.cost.voice : d.cost.avatar}</h2>
      <p className="font-display my-3 text-3xl font-extrabold text-accent-2">{amount}</p>
      <p className="text-sm text-mute"><bdi>{q.detail}</bdi></p>{kind === 'avatar' && <p className="mt-2 text-sm text-ink-2">{d.cost.avatarNote}</p>}
      <div className="mt-4 flex flex-wrap gap-2"><button className="btn btn-primary" disabled={!!busy} onClick={() => go('quote', { kind, approve: true, amount: q.amount })}>{fill(d.cost.approve, { n: amount })}</button><button className="btn btn-ghost" disabled={!!busy} onClick={() => go('quote', { kind, approve: false, amount: q.amount })}>{d.cost.decline}</button></div>
    </Panel></div>
  );
}

function Options({ s, busy, step }: { s: Short; busy: string | null; step: Step }) {
  const { d } = useRm(); const set = (body: unknown) => step('attach', () => act(s.id, 'attach', body));
  return (
    <Panel>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        {s.inputKind !== 'recording' && <label><span className="label">{d.make.voice}</span><select className="field" disabled={!!busy} value={s.voiceMode} onChange={(e) => set({ voiceMode: e.target.value })}>{Object.entries(d.make.voices).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
        <label><span className="label">{d.make.music}</span><select className="field" disabled={!!busy} value={s.music} onChange={(e) => set({ music: e.target.value })}>{Object.entries(d.make.moods).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <div><span className="label">{d.make.presenter}</span>{s.presenterAssetId ? <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => set({ presenterAssetId: null })}>{d.make.remove}</button> : <UploadButton accept="video/*" label={d.rec.upload} className="btn-sm" onDone={(a) => set({ presenterAssetId: a.id })} />}</div>
      </div>
    </Panel>
  );
}

function Avatar({ s, busy, step, go, used, cap }: { s: Short; busy: string | null; step: Step; go: Go; used: number; cap: number }) {
  const { d } = useRm(); const [face, setFace] = useState(s.presenterFaceY); const q = s.quotes.find((x) => x.kind === 'avatar');
  if (s.presenterAssetId) return (
    <Panel><h2 className="text-sm font-semibold">{d.review.presenter}</h2>
      <label className="mt-3 block text-sm"><span className="label">{d.review.face} <span className="tc">{face}</span></span><input type="range" min={100} max={1200} step={10} value={face} onChange={(e) => setFace(Number(e.target.value))} className="w-full accent-[var(--color-accent)]" /></label><p className="text-xs text-mute">{d.review.faceHelp}</p>
      <div className="mt-3 flex flex-wrap gap-2">{face !== s.presenterFaceY && <button className="btn btn-soft btn-sm" disabled={!!busy} onClick={() => step('face', async () => { await act(s.id, 'attach', { presenterFaceY: face }); return act(s.id, 'advance'); })}>{d.review.rebuild}</button>}<button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => step('attach', () => act(s.id, 'attach', { presenterAssetId: null }))}>{d.make.remove}</button></div></Panel>
  );
  const add = <UploadButton accept="video/*" label={d.order.add} onDone={(a) => step('attach', async () => { await act(s.id, 'attach', { presenterAssetId: a.id }); return act(s.id, 'advance'); })} />;
  if (q?.status === 'pending') return <CostStep s={s} kind="avatar" busy={busy} go={go} />;
  if (s.avatarOrder && q?.status === 'approved') return (
    <Panel tone="ok"><h2 className="font-semibold">{d.order.title}</h2><p className="mt-1 text-sm text-ink-2">{d.order.help}</p>
      <ul className="mt-3 space-y-2">{s.avatarOrder.pieces.map((p, i) => <li key={p.assetId} className="flex items-center gap-3 text-sm"><span className="shrink-0">{d.order.piece} {i + 1}, <span className="tc">{p.seconds}s</span></span><audio controls src={assetUrl(p.assetId)} className="h-9 min-w-0 flex-1" /><a className="btn btn-ghost btn-sm" href={assetUrl(p.assetId, true)} download aria-label={`${d.review.download} ${i + 1}`}>↓</a></li>)}</ul>
      <div className="mt-3 flex items-center justify-between"><span className="text-sm font-semibold">{d.order.prompt}</span><CopyButton text={s.avatarOrder.prompt} /></div><p dir="ltr" className="mt-1 max-h-24 overflow-y-auto text-xs text-mute scroll-thin">{s.avatarOrder.prompt}</p><div className="mt-3">{add}</div></Panel>
  );
  return <Panel><h2 className="text-sm font-semibold">{d.make.presenter}</h2><p className="mt-1 text-xs text-mute">{d.make.presenterHelp}</p><div className="mt-3 flex flex-wrap gap-2">{add}{s.voiceAssetId && <button className="btn btn-ghost whitespace-normal" disabled={!!busy} onClick={() => go('quote-avatar')}>{d.cost.price}</button>}</div>{s.voiceAssetId && <p className="mt-2 text-xs text-mute">{fill(d.cost.used, { a: used, b: cap })}</p>}</Panel>;
}
