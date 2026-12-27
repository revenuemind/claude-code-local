'use client';
import { useMemo, useRef, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { fill, NetMark, useNetName } from '@/components/calendar/lib';
import { errorText, rmDict } from '@/components/shorts/dict';
import { Busy, upload } from '@/components/shorts/lib';
import { cx, Field, Modal, useToast } from '@/components/ui';
import { apiFetch, assetUrl } from '@/lib/client/api';
import type { clientsView } from '@/lib/rm/clients';
import { hexRgb, shade, toLch, type Look } from '@/lib/rm/look';
import { clientsDict } from './dict';

type Client = Awaited<ReturnType<typeof clientsView>>[number];
interface Draft { id: string | null; name: string; about: string; codeWord: string; primary: string | null; accent: string | null; logo: string | null; logoAssetId?: string | null; found?: boolean }
const NONE: Draft = { id: null, name: '', about: '', codeWord: '', primary: null, accent: null, logo: null };
const useW = () => { const { locale } = useI18n(); return useMemo(() => clientsDict(locale), [locale]); };
const logoUrl = (c: Client) => (c.hasLogo ? `/api/clients/${c.id}/logo?v=${c.logoStamp}` : null);

export function Clients({ initial }: { initial: Client[] }) {
  const w = useW(); const { locale } = useI18n(); const toast = useToast(); const [list, setAll] = useState(initial); const setList = (v: Client[]) => { setAll(v); window.dispatchEvent(new Event('rm-clients')); }; const [draft, setDraft] = useState<Draft | null>(null); const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<void>, ok?: string) => { setBusy(key); try { await fn(); if (ok) toast('ok', ok); } catch (e) { const m = (e as Error).message; toast('error', w.err[m] ?? errorText(rmDict(locale), m)); } finally { setBusy(null); } };
  const go = (id: string, to = '/shorts') => run(`go${id}`, async () => { await apiFetch('/api/auth/switch-org', { body: { orgId: id } }); window.location.href = to; });
  const patch = (id: string, body: object) => apiFetch<{ clients: Client[] }>(`/api/clients/${id}`, { method: 'PATCH', body }).then((r) => setList(r.clients));
  const save = (d: Draft) => run('save', async () => {
    const body = { name: d.name.trim(), about: d.about, codeWord: d.codeWord, primary: d.primary, accent: d.accent, ...(d.logoAssetId !== undefined ? { logoAssetId: d.logoAssetId } : {}) };
    if (d.id) await patch(d.id, body); else setList((await apiFetch<{ clients: Client[] }>('/api/clients', { body })).clients); setDraft(null);
  }, w.form.saved);
  const live = list.filter((c) => !c.archived); const old = list.filter((c) => c.archived);
  return (
    <div className="mx-auto max-w-5xl pb-10">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-3"><div className="min-w-0"><h1 className="font-display text-2xl font-extrabold md:text-3xl">{w.title}</h1><p className="mt-1 max-w-xl text-sm text-mute">{w.sub}</p></div>
        <button type="button" className="btn btn-primary" onClick={() => setDraft({ ...NONE })}>{w.add}</button></header>
      <ul className="grid gap-4 md:grid-cols-2">{live.map((c) => <Card key={c.id} c={c} busy={busy} go={go} onEdit={() => setDraft({ id: c.id, name: c.name, about: c.about, codeWord: c.codeWord, primary: c.primary, accent: c.accent, logo: logoUrl(c) })} />)}</ul>
      {live.length < 2 && <p className="mt-6 max-w-md text-sm leading-relaxed text-mute">{w.none}</p>}
      {old.length > 0 && <section className="mt-10"><h2 className="mb-2 text-sm font-semibold">{w.archived}</h2><ul className="divide-y divide-line border-y border-line">{old.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span dir="auto">{c.name}</span><button type="button" className="btn btn-ghost btn-sm min-h-10" disabled={!!busy} onClick={() => run(`a${c.id}`, () => patch(c.id, { archived: false }))}><Busy on={busy === `a${c.id}`}>{w.restore}</Busy></button></li>)}</ul></section>}
      {draft && <Form d={draft} set={setDraft} busy={busy} onSave={save} onClose={() => setDraft(null)} main={!!list.find((c) => c.id === draft.id)?.main} onArchive={() => run('archive', async () => { await patch(draft.id!, { archived: true }); setDraft(null); })} />}
    </div>
  );
}

function Card({ c, busy, go, onEdit }: { c: Client; busy: string | null; go: (id: string, to?: string) => void; onEdit: () => void }) {
  const w = useW(); const name = useNetName(); const facts = [c.waiting && fill(w.waiting, { n: c.waiting }), c.working && fill(w.working, { n: c.working }), c.scheduled && fill(w.scheduled, { n: c.scheduled }), c.approved && fill(w.approved, { n: c.approved })].filter(Boolean) as string[];
  return (
    <li className={cx('card flex flex-col p-4', c.current && 'border-accent')} data-testid="client">
      <div className="flex items-center gap-3"><Badge look={{ name: c.name, primary: c.primary, accent: c.accent }} logo={logoUrl(c)} main={c.main} />
        <div className="min-w-0 flex-1"><h2 className="font-display truncate text-lg font-bold"><bdi>{c.name}</bdi></h2><p className="text-xs text-mute">{c.main ? w.mine : `${w.daily}: ${c.daily ? w.on : w.off}, ${w.live}: ${c.live ? w.on : w.off}`}</p></div>
        {c.manage && <button type="button" className="btn btn-ghost btn-sm min-h-10" onClick={onEdit}>{w.edit}</button>}</div>
      <p className="mt-3 text-sm text-ink-2">{facts.length ? facts.map((f, i) => <span key={f} className={cx(i === 0 && c.waiting > 0 && 'font-semibold text-accent-2')}>{i > 0 && ', '}{f}</span>) : w.nothing}</p>
      <div className="mt-2 flex min-h-6 flex-wrap items-center gap-1.5 text-sm text-mute">{c.networks.length ? c.networks.map((n) => <span key={n} title={name(n)}><NetMark id={n} /></span>) : <span>{w.noNets}</span>}</div>
      <div className="mt-auto flex flex-wrap gap-2 pt-4">{c.current ? <span className="flex min-h-11 items-center gap-2 text-sm font-semibold text-accent-2"><span aria-hidden>✓</span>{w.here}</span> : <button type="button" className="btn btn-soft flex-1" disabled={!!busy} onClick={() => go(c.id)}><Busy on={busy === `go${c.id}`}>{w.open}</Busy></button>}
        {!c.networks.length && <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => go(c.id, '/calendar/networks')}>{w.connect}</button>}</div>
    </li>
  );
}

const css = (hex: string, look: Look) => `rgb(${shade(hexRgb(hex), look).map(Math.round).join(' ')})`;
/** The logo on the light background that it has in the videos, or the first letter in the client's color. */
function Badge({ look, logo, main }: { look: Look; logo: string | null; main?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  const img = logo ? <img src={logo} alt="" className="max-h-full max-w-full object-contain" /> : main ? <img src="/brand/logo-mark.png" alt="" className="max-h-full max-w-full object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null;
  return <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border p-1.5 text-xl font-extrabold" style={{ background: css('#e0e7ff', look), color: css('#312e81', look), borderColor: css('#6366f1', look) }}>{img ?? look.name?.trim()[0]}</span>;
}

/** The two strongest colors of a logo: what a designer would pick first. */
async function colorsOf(url: string): Promise<{ primary: string; accent: string | null } | null> {
  const img = new Image(); img.src = url; await img.decode(); const s = 64; const c = document.createElement('canvas'); c.width = s; c.height = s; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, s, s); const d = x.getImageData(0, 0, s, s).data;
  const bins = Array.from({ length: 24 }, () => ({ n: 0, r: 0, g: 0, b: 0 }));
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 160) continue; const [L, C, H] = toLch([d[i], d[i + 1], d[i + 2]]); if (C < 0.05 || L < 0.2 || L > 0.95) continue; const k = bins[Math.floor(H / 15) % 24]; const v = C * 10; k.n += v; k.r += d[i] * v; k.g += d[i + 1] * v; k.b += d[i + 2] * v; }
  const best = bins.map((k, h) => ({ ...k, h })).filter((k) => k.n > 8).sort((a, b) => b.n - a.n); if (!best.length) return null;
  const hex = (k: (typeof best)[number]) => `#${[k.r, k.g, k.b].map((v) => Math.round(v / k.n).toString(16).padStart(2, '0')).join('')}`; const far = best.find((k) => { const q = Math.abs(k.h - best[0].h); return Math.min(q, 24 - q) >= 3; });
  return { primary: hex(best[0]), accent: far ? hex(far) : null };
}

function Form({ d, set, busy, main, onSave, onArchive, onClose }: { d: Draft; set: (d: Draft) => void; busy: string | null; main: boolean; onSave: (d: Draft) => void; onArchive: () => void; onClose: () => void }) {
  const w = useW(); const f = w.form; const file = useRef<HTMLInputElement>(null); const [up, setUp] = useState(false); const toast = useToast(); const p = (x: Partial<Draft>) => set({ ...d, ...x });
  const pick = async (x: File) => { setUp(true); try { const a = await upload(x); const c = await colorsOf(assetUrl(a.id)).catch(() => null); p({ logo: assetUrl(a.id), logoAssetId: a.id, ...(c && !d.primary ? { ...c, found: true } : {}) }); } catch { toast('error', w.err['The logo has to be a picture'] ?? 'The logo has to be a picture'); } finally { setUp(false); } };
  const color = (k: 'primary' | 'accent', label: string, base: string) => <label className="block"><span className="label">{label}</span><span className="flex items-center gap-2"><input type="color" className="h-11 w-14 shrink-0 cursor-pointer rounded-lg border border-line bg-panel-2 p-1" value={d[k] ?? base} onChange={(e) => p({ [k]: e.target.value, found: false })} /><input className="field tc" dir="ltr" maxLength={7} aria-label={label} value={d[k] ?? ''} placeholder={base} onChange={(e) => { const v = e.target.value.trim(); p({ [k]: v || null, found: false }); }} /></span></label>;
  const ok = (v: string | null) => v === null || /^#[0-9a-fA-F]{6}$/.test(v); const valid = d.name.trim().length > 0 && ok(d.primary) && ok(d.accent);
  return (
    <Modal open onClose={onClose} title={d.id ? f.edit : f.new} wide>
      <form className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_200px]" onSubmit={(e) => { e.preventDefault(); if (valid) onSave(d); }}>
        <div className="space-y-4">
          <Field label={f.name}><input className="field" dir="auto" required maxLength={60} value={d.name} onChange={(e) => p({ name: e.target.value })} /></Field>
          <div><span className="label">{f.logo}</span><div className="flex flex-wrap items-center gap-2"><button type="button" className="btn btn-soft" disabled={up} onClick={() => file.current?.click()}><Busy on={up}>{f.choose}</Busy></button>{d.logo && <button type="button" className="btn btn-ghost" onClick={() => p({ logo: null, logoAssetId: null })}>{f.remove}</button>}<input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) void pick(x); e.target.value = ''; }} /></div><p className="mt-1.5 text-xs text-mute">{f.logoHelp}</p></div>
          <div><div className="grid grid-cols-2 gap-3">{color('primary', f.primary, '#6366f1')}{color('accent', f.accent, '#22d3ee')}</div>{d.found ? <p className="mt-1.5 text-xs text-ok">{f.fromLogo}</p> : (d.primary || d.accent) && <button type="button" className="mt-1 min-h-9 text-xs text-cyan" onClick={() => p({ primary: null, accent: null })}>{f.reset}</button>}</div>
          <Field label={f.about} hint={f.aboutHelp}><textarea className="field min-h-28 leading-relaxed" dir="auto" maxLength={3000} value={d.about} onChange={(e) => p({ about: e.target.value })} /></Field>
          <Field label={f.word} hint={f.wordHelp}><input className="field" dir="auto" maxLength={14} value={d.codeWord} onChange={(e) => p({ codeWord: e.target.value })} /></Field>
        </div>
        <div><span className="label">{f.preview}</span><Preview look={{ name: d.name || f.name, primary: ok(d.primary) ? d.primary : null, accent: ok(d.accent) ? d.accent : null }} logo={d.logo} main={main} text={f.sample} />{!d.id && <p className="mt-3 text-xs leading-relaxed text-mute">{f.dailyNote}</p>}</div>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2"><button className="btn btn-primary btn-lg flex-1" disabled={!!busy || up || !valid}><Busy on={busy === 'save'}>{d.id ? f.save : f.create}</Busy></button>
          {d.id && !main && <button type="button" className="btn btn-ghost btn-lg text-mute" disabled={!!busy} title={w.archiveHelp} onClick={onArchive}><Busy on={busy === 'archive'}>{w.archive}</Busy></button>}</div>
      </form>
    </Modal>
  );
}

/** A small drawing of the template with the same color rule that the real video uses. */
function Preview({ look, logo, main, text }: { look: Look; logo: string | null; main: boolean; text: string }) {
  const c = (h: string) => css(h, look);
  return (
    <div className="relative mx-auto aspect-[9/16] w-full max-w-[200px] overflow-hidden rounded-2xl" style={{ background: `linear-gradient(180deg, ${c('#e0e7ff')}, ${c('#ede9fe')})` }} data-testid="look">
      <div className="absolute inset-x-3 top-[6%] flex h-[6%] items-center justify-center">{logo
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={logo} alt="" className="max-h-full max-w-[60%] object-contain" /> : main ? <img src="/brand/logo-lockup.png" alt="" className="max-h-full max-w-[60%] object-contain" /> : <b className="truncate text-xs font-black" style={{ color: c('#312e81') }} dir="auto">{look.name}</b>}</div>
      <div className="absolute inset-x-[6%] top-[19%] h-[34%] rounded-lg p-[1.5px]" style={{ background: `linear-gradient(120deg, ${c('#6366f1')}, ${c('#a855f7')} 45%, ${c('#22d3ee')})` }}><div className="grid h-full place-items-center rounded-[7px]" style={{ background: `radial-gradient(circle at 50% 0%, ${c('#1b1b46')}, ${c('#0b0c1e')} 62%)` }}><span className="grid h-10 w-10 place-items-center rounded-lg bg-white text-lg" style={{ color: c('#4338ca') }} aria-hidden>●</span></div></div>
      <span className="absolute inset-x-0 top-[15.5%] mx-auto w-fit max-w-[84%] truncate rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold text-white" style={{ background: c('#1e1b4b'), borderColor: c('#6366f1') }}>{text}</span>
      <span className="absolute inset-x-0 top-[60%] mx-auto h-[26%] w-[46%] rounded-full" style={{ background: `radial-gradient(circle, ${c('#6366f1')}, transparent 68%)`, opacity: 0.55 }} aria-hidden />
    </div>
  );
}
