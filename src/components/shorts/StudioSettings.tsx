'use client';
import { useEffect, useState } from 'react';
import { cx, Field, Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/client/api';
import type { Part } from '@/lib/rm/doctor';
import type { RmSettings } from '@/lib/rm/settings';
import { Busy, useRm, useRun } from './lib';
import { GiftsEditor, StylePicker, whole } from './Gifts';
import { BackupCard, NotifyCard } from './SystemCards';
import { VoicePicker } from './VoicePicker';

interface Phone { installed: boolean; signedIn: boolean; serving: boolean; url: string | null; link: string | null; qr: string | null }

export function StudioSettings({ initial, exportRoot, local }: { initial: RmSettings; exportRoot: string; local: boolean }) {
  const { d } = useRm(); const { busy, run } = useRun(); const [f, setF] = useState(initial);
  const [parts, setParts] = useState<Part[] | null>(null); const [phone, setPhone] = useState<Phone | null>(null); const [show, setShow] = useState(false);
  const check = (fresh: boolean) => run('check', async () => setParts((await apiFetch<{ parts: Part[] }>(`/api/shorts/status${fresh ? '?fresh=1' : ''}`)).parts));
  useEffect(() => { void check(false); if (local) apiFetch<Phone>('/api/shorts/phone').then(setPhone).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof RmSettings>(k: K, v: RmSettings[K]) => setF((x) => ({ ...x, [k]: v }));
  const c = d.settings;
  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-10">
      <header><h1 className="font-display text-2xl font-extrabold md:text-3xl">{c.title}</h1><p className="mt-1 text-sm text-mute">{c.sub}</p></header>
      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void run('save', async () => setF((await apiFetch<{ settings: RmSettings }>('/api/shorts/settings', { method: 'PUT', body: { ...f, gifts: f.gifts.filter(whole) } })).settings), d.script.saved); }}>
          <Field label={c.brief} hint={c.briefHelp}><textarea className="field min-h-40 leading-relaxed" maxLength={3000} value={f.brief} onChange={(e) => set('brief', e.target.value)} /></Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={c.code} hint={c.codeHelp}><input className="field" dir="auto" maxLength={14} value={f.codeWord} onChange={(e) => set('codeWord', e.target.value)} /></Field>
            <Field label={c.credits} hint={c.creditsHelp}><input className="field" type="number" min={0} max={5000} value={f.dailyCredits} onChange={(e) => set('dailyCredits', Math.max(0, Math.round(Number(e.target.value))))} /></Field>
            <Field label={c.quality}><select className="field" value={f.avatarQuality} onChange={(e) => set('avatarQuality', e.target.value as '1080p')}><option value="1080p">1080p</option><option value="720p">720p</option></select></Field>
            <Field label={c.face} hint={c.faceHelp}><input className="field" type="number" min={100} max={1500} value={f.presenterFaceY} onChange={(e) => set('presenterFaceY', Math.round(Number(e.target.value)))} /></Field>
          </div>
          <div className="border-t border-line pt-5"><StylePicker value={f.style} onChange={(v) => set('style', v)} /></div>
          <div id="gifts" className="scroll-mt-20 border-t border-line pt-5"><GiftsEditor value={f.gifts} onChange={(v) => set('gifts', v)} /></div>
          <div id="voice" className="scroll-mt-20 border-t border-line pt-5"><VoicePicker f={f} set={set} /></div>
          <Field label={c.eleven} hint={c.elevenHelp}><input className="field" dir="ltr" maxLength={120} value={f.elevenVoiceId} onChange={(e) => set('elevenVoiceId', e.target.value)} /></Field>
          <button className="btn btn-primary btn-lg w-full sm:w-auto" disabled={!!busy}><Busy on={busy === 'save'}>{c.save}</Busy></button>
        </form>
        <div className="space-y-6">
          {local && phone && (
            <section className="card p-5"><h2 className="font-display font-bold">{c.phone}</h2>
              {phone.link && phone.qr ? (
                <div className="mt-3 space-y-3"><p className="text-sm text-ink-2">{c.phoneScan}</p>
                  {show ? <div className="mx-auto w-56 rounded-xl bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: phone.qr }} /> : <button className="btn btn-soft w-full" onClick={() => setShow(true)}>{c.show}</button>}
                  <p className="text-xs text-warn">{c.phoneSecret}</p></div>
              ) : phone.signedIn ? <button className="btn btn-primary mt-3" disabled={!!busy} onClick={() => run('phone', async () => setPhone(await apiFetch<Phone>('/api/shorts/phone', { body: {} })))}><Busy on={busy === 'phone'}>{c.phoneGo}</Busy></button>
                : <p className="mt-2 text-sm text-ink-2">{phone.installed ? c.phoneSign : c.phoneInstall}</p>}
            </section>
          )}
          {local && <><NotifyCard /><BackupCard /></>}
          <section className="card p-5">
            <div className="flex items-center justify-between"><h2 className="font-display font-bold">{c.machine}</h2><button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => check(true)}><Busy on={busy === 'check'}>{c.recheck}</Busy></button></div>
            {!parts ? <div className="py-6 text-center text-mute"><Spinner /></div> : <ul className="mt-3 divide-y divide-line text-sm">{parts.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 py-2.5"><span>{c.parts[p.id]}</span><span className={cx('min-w-0 truncate text-end', p.ok ? 'text-mute' : p.need === 'must' ? 'text-bad' : 'text-warn')}>{p.ok ? <><bdi>{p.detail}</bdi> <span className="text-ok">✓</span></> : c.missing}</span></li>)}</ul>}
          </section>
          <section className="text-sm"><span className="label">{c.folder}</span><code dir="ltr" className="block break-all text-xs text-mute">{exportRoot}</code></section>
        </div>
      </div>
    </div>
  );
}
