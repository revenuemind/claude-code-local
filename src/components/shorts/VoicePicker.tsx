'use client';
import { useEffect, useRef, useState } from 'react';
import { cx, Field } from '@/components/ui';
import { apiFetch } from '@/lib/client/api';
import type { RmSettings } from '@/lib/rm/settings';
import { Busy, useRm, useRun } from './lib';

type Set = <K extends keyof RmSettings>(k: K, v: RmSettings[K]) => void;
/** Choosing the voice that reads: a name, a listen button and a pace. */
export function VoicePicker({ f, set }: { f: RmSettings; set: Set }) {
  const { d, locale } = useRm(); const c = d.settings; const { busy, run } = useRun(); const sound = useRef<HTMLAudioElement | null>(null); const made = useRef(new Map<string, string>());
  const [info, setInfo] = useState<{ installed: boolean; voices: Record<string, 'm' | 'f'> } | null>(null);
  useEffect(() => { void apiFetch<{ installed: boolean; voices: Record<string, 'm' | 'f'> }>('/api/shorts/voice').then(setInfo).catch(() => {}); return () => sound.current?.pause(); }, []);
  const other = f.voiceEngine === 'server';
  const listen = (name: string) => run(`listen-${name}`, async () => {
    const body = { voiceEngine: f.voiceEngine, voiceName: other ? f.voiceName : name, voiceSpeed: f.voiceSpeed, voiceServer: f.voiceServer, serverVoice: f.serverVoice, language: locale === 'he' ? 'he' : 'en' }; const key = JSON.stringify(body);
    let a = made.current.get(key); if (!a) { a = (await apiFetch<{ audio: string }>('/api/shorts/voice', { body })).audio; made.current.set(key, a); }
    sound.current?.pause(); sound.current = new Audio(a); await sound.current.play().catch(() => {});
  });
  if (!info) return null;
  return (
    <fieldset className="space-y-4" data-testid="voice-picker">
      <legend className="font-display text-lg font-bold">{c.voice}</legend>
      <p className="text-sm leading-relaxed text-ink-2">{c.voiceHelp}</p>
      {!info.installed && !other && <p className="rounded-xl bg-warn/10 px-3 py-2.5 text-sm text-warn">{c.voiceNone}</p>}
      {!other && (['m', 'f'] as const).map((g) => (
        <div key={g}><span className="label">{g === 'm' ? c.men : c.women}</span>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{Object.entries(info.voices).filter(([, x]) => x === g).map(([name]) => { const on = f.voiceName === name; return (
            <li key={name} className={cx('flex items-center rounded-xl border', on ? 'border-accent bg-accent/15' : 'border-line')}>
              <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2.5 ps-3 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-2"><input type="radio" name="voiceName" className="h-4 w-4 accent-[var(--color-accent)]" checked={on} onChange={() => set('voiceName', name as RmSettings['voiceName'])} /><bdi>{c.voiceNames[name] ?? name}</bdi></label>
              <button type="button" title={c.listen} className="btn btn-ghost btn-sm me-1 h-11 w-11 shrink-0 p-0" disabled={!info.installed || !!busy} aria-label={`${c.listen} ${c.voiceNames[name] ?? name}`} onClick={() => listen(name)}><Busy on={busy === `listen-${name}`}>{busy === `listen-${name}` ? '' : <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor"><path d="M4.5 2.6v10.8L13.4 8z" /></svg>}</Busy></button>
            </li>); })}</ul></div>))}
      <div><span className="label">{c.speed}</span><div className="flex gap-2" role="radiogroup" aria-label={c.speed}>{Object.entries(c.speeds).sort((x, y) => Number(x[0]) - Number(y[0])).map(([v, l]) => <button type="button" key={v} role="radio" aria-checked={f.voiceSpeed === Number(v)} onClick={() => set('voiceSpeed', Number(v))} className={cx('h-11 flex-1 rounded-xl border text-sm font-semibold', f.voiceSpeed === Number(v) ? 'border-accent bg-accent/15' : 'border-line text-ink-2 hover:border-line-2')}>{l}</button>)}</div></div>
      <details open={other}><summary className="flex min-h-10 cursor-pointer items-center text-sm text-cyan">{c.otherVoice}</summary>
        <div className="space-y-4 pt-2"><p className="text-sm leading-relaxed text-ink-2">{c.otherVoiceHelp}</p>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold"><input type="checkbox" className="h-5 w-5 accent-[var(--color-accent)]" checked={other} onChange={(e) => set('voiceEngine', e.target.checked ? 'server' : 'blue')} />{c.useOther}</label>
          {other && <><div className="grid gap-4 sm:grid-cols-2"><Field label={c.voiceId}><input className="field" dir="auto" maxLength={120} value={f.serverVoice} onChange={(e) => set('serverVoice', e.target.value)} /></Field><Field label={c.address}><input className="field" dir="ltr" maxLength={200} value={f.voiceServer} onChange={(e) => set('voiceServer', e.target.value)} /></Field></div>
            <button type="button" className="btn btn-soft min-h-11" disabled={!f.serverVoice || !!busy} onClick={() => listen('other')}><Busy on={busy === 'listen-other'}>{c.listen}</Busy></button></>}
        </div></details>
    </fieldset>
  );
}
