'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { cx, Spinner, useToast } from '@/components/ui';
import { ApiError, apiFetch, assetUrl } from '@/lib/client/api';
import type { LiveView } from '@/lib/rm/live';
import type { Kit } from '@/lib/rm/versions';
import type { QaCheck, Quote, Script } from '@/lib/rm/types';
import { errorText, rmDict } from './dict';

export interface ShortItem { id: string; title: string; status: string; stage: string | null; progress: number; error: string | null; thumbAssetId: string | null; videoAssetId: string | null; language: string; inputKind: string; updatedAt: string; approvedAt: string | null; shot?: number | null; daily?: { day: string; why: string; own: boolean } | null }
export interface Short extends ShortItem {
  inputText: string; seconds: number; writer: string; template: string; voiceMode: string; voiceAssetId: string | null; presenterAssetId: string | null; presenterFaceY: number; music: string; imageAssetIds: string[];
  script: Script | null; timing: { source: string; match?: number; durationMs: number } | null; quotes: Quote[]; avatarOrder: { pieces: Array<{ assetId: string; seconds: number }>; prompt: string; quality: string; image: string } | null;
  srt: string | null; qa: QaCheck[] | null; versions: Array<{ videoAssetId: string; at: string; note?: string }>; notes: Array<{ at: string; text: string }>; approvedFolder: string | null; kit?: Kit | null;
}

export function useRm() { const i = useI18n(); return { ...i, d: useMemo(() => rmDict(i.locale), [i.locale]) }; }

/** Runs a request, shows errors in the interface language and says which button is busy. */
export function useRun() {
  const toast = useToast(); const { d } = useRm();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async <T,>(key: string, fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(key);
    try { const r = await fn(); if (ok) toast('ok', ok); return r; } catch (e) { toast('error', errorText(d, (e as Error).message)); return undefined; } finally { setBusy(null); }
  }, [toast, d]);
  return { busy, run };
}

/** Polls while the page is visible: quickly during work, slowly otherwise. */
export function usePoll(fn: () => Promise<unknown>, ms: number) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => {
    let off = false; let t: ReturnType<typeof setTimeout>;
    const tick = async () => { if (!document.hidden) await ref.current().catch(() => {}); if (!off) t = setTimeout(tick, ms); };
    t = setTimeout(tick, ms);
    const wake = () => { if (!document.hidden) void ref.current().catch(() => {}); };
    document.addEventListener('visibilitychange', wake);
    return () => { off = true; clearTimeout(t); document.removeEventListener('visibilitychange', wake); };
  }, [ms]);
}

export const isBusy = (s: { status: string }) => s.status === 'writing' || s.status === 'building';
export const act = (id: string, action: string, body: unknown = {}) => apiFetch<{ short: Short }>(`/api/shorts/${id}/${action}`, { body }).then((r) => r.short);

/** Upload with progress. A phone recording over a home connection takes a while, so the number matters. */
export function upload(file: File, onProgress?: (p: number) => void): Promise<{ id: string; kind: string; name: string }> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest(); const form = new FormData(); form.append('file', file);
    x.open('POST', '/api/assets'); x.responseType = 'json';
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    x.onload = () => { const j = x.response as { asset?: { id: string; kind: string; name: string }; error?: { code: string; message: string } } | null; if (x.status < 300 && j?.asset) resolve(j.asset); else reject(new ApiError(x.status, j?.error?.code ?? 'http', j?.error?.message ?? 'Failed to fetch')); };
    x.onerror = () => reject(new ApiError(0, 'network', 'Failed to fetch'));
    x.send(form);
  });
}

export function Frame({ thumb, className, children }: { thumb?: string | null; className?: string; children?: ReactNode }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <div className={cx('frame shrink-0', className)}>{thumb ? <img src={assetUrl(thumb)} alt="" loading="lazy" /> : children}</div>;
}

/** The newest frame of a running build. The next picture is loaded first and then swapped in, so nothing flickers. */
export function LiveShot({ id, shot, className, alt = '', children }: { id: string; shot: number | null; className?: string; alt?: string; children?: ReactNode }) {
  const [src, setSrc] = useState<string | null>(null); const loading = useRef(false); const want = useRef(shot); want.current = shot;
  useEffect(() => {
    if (!shot) { setSrc(null); return; }
    if (loading.current) return;
    let off = false; loading.current = true;
    const url = `/api/shorts/${id}/live?n=${shot}`; const im = new Image();
    im.onload = () => { loading.current = false; if (!off) setSrc(url); };
    im.onerror = () => { loading.current = false; };
    im.src = url;
    return () => { off = !want.current; };
  }, [id, shot]);
  // eslint-disable-next-line @next/next/no-img-element
  return <div className={cx('frame shrink-0', className)}>{src ? <img src={src} alt={alt} /> : children}</div>;
}
export type { LiveView };

export function Busy({ on, children }: { on: boolean; children: ReactNode }) { return <>{on && <Spinner />}{children}</>; }

export function UploadButton({ accept, onDone, label, multiple, className }: { accept: string; onDone: (a: { id: string; kind: string; name: string }) => void; label: string; multiple?: boolean; className?: string }) {
  const { d } = useRm(); const { busy, run } = useRun(); const [p, setP] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" accept={accept} multiple={multiple} hidden onChange={async (e) => {
        const files = [...(e.target.files ?? [])]; e.target.value = '';
        for (const f of files) { setP(0); const a = await run('up', () => upload(f, setP)); if (a) onDone(a); }
      }} />
      <button type="button" className={cx('btn btn-ghost', className)} disabled={!!busy} onClick={() => input.current?.click()}>
        <Busy on={!!busy}>{busy ? <>{d.rec.uploading} <span className="tc">{Math.round(p * 100)}%</span></> : label}</Busy>
      </button>
    </>
  );
}

const pickMime = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));

/** Record from the browser or upload a file. Nothing is sent until the owner chooses to use the take. */
export function Recorder({ onDone }: { onDone: (a: { id: string; kind: string; name: string }) => void }) {
  const { d } = useRm(); const { busy, run } = useRun();
  const [state, setState] = useState<'idle' | 'on' | 'take'>('idle');
  const [sec, setSec] = useState(0); const [level, setLevel] = useState(0); const [p, setP] = useState(0); const [note, setNote] = useState('');
  const rec = useRef<MediaRecorder | null>(null); const stop = useRef<() => void>(() => {});
  const [take, setTake] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => () => { stop.current(); }, []);
  useEffect(() => () => { if (take) URL.revokeObjectURL(take.url); }, [take]);

  const start = async () => {
    setNote(''); setTake(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setNote(d.rec.none); return; }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 } }); } catch { setNote(d.rec.denied); return; }
    const mimeType = pickMime();
    const r = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 192_000 });
    const parts: Blob[] = []; const t0 = Date.now();
    const ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an); const buf = new Uint8Array(512);
    const timer = setInterval(() => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); setLevel(Math.min(1, m / 90)); setSec((Date.now() - t0) / 1000); }, 100);
    const end = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => {}); setLevel(0); };
    stop.current = () => { if (r.state !== 'inactive') r.stop(); end(); };
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => { end(); const type = r.mimeType || 'audio/webm'; const file = new File(parts, `recording.${type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'}`, { type }); setTake({ file, url: URL.createObjectURL(file) }); setState('take'); };
    r.start(1000); rec.current = r; setSec(0); setState('on');
  };
  const mmss = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  return (
    <div className="space-y-3">
      {state === 'on' ? (
        <div className="flex items-center gap-3">
          <button type="button" className="btn btn-danger btn-lg" onClick={() => stop.current()}><span className="h-3 w-3 rounded-sm bg-bad" />{d.rec.stop}</button>
          <span className="tc text-lg">{mmss}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-panel-3" aria-hidden><span className="block h-full rounded-full bg-cyan transition-[width] duration-100" style={{ width: `${Math.max(3, level * 100)}%` }} /></span>
        </div>
      ) : take ? (
        <div className="space-y-3">
          <audio controls src={take.url} className="w-full" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={!!busy} onClick={async () => { const a = await run('up', () => upload(take.file, setP)); if (a) onDone(a); }}><Busy on={!!busy}>{busy ? <span className="tc">{Math.round(p * 100)}%</span> : d.rec.use}</Busy></button>
            <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={start}>{d.rec.again}</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-soft btn-lg" onClick={start}><span className="h-3 w-3 rounded-full bg-bad" />{d.rec.start}</button>
          <UploadButton accept="audio/*,video/*,.m4a,.ogg,.opus" onDone={onDone} label={d.rec.upload} className="btn-lg" />
        </div>
      )}
      {note && <p role="alert" className="text-sm text-warn">{note}</p>}
    </div>
  );
}

export function CopyButton({ text }: { text: string }) {
  const { d } = useRm(); const [ok, setOk] = useState(false);
  return <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await navigator.clipboard.writeText(text).catch(() => {}); setOk(true); setTimeout(() => setOk(false), 1500); }}>{ok ? d.review.copied : d.review.copy}</button>;
}
