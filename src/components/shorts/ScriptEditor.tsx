'use client';
import { cx } from '@/components/ui';
import type { Scene, Script } from '@/lib/rm/types';
import { useRm } from './lib';

const RATE = 2.55; // words a second, the same pace the timing estimate uses
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const tc = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
/** Fields that steer the drawing and are not text on the screen. */
const HIDDEN = new Set(['type', 'icon', 'tone', 'cue', 'from', 'assetId', 'center', 'icons', 'state', 'ok', 'progress', 'fail']);

/** Every piece of on-screen text inside a visual, whatever its type. */
function VisualFields({ value, onChange, name }: { value: unknown; onChange: (v: unknown) => void; name: string }) {
  if (typeof value === 'string' || typeof value === 'number') {
    const num = typeof value === 'number';
    return <input className="field py-1.5 text-[13px]" dir="auto" aria-label={name} type={num ? 'number' : 'text'} step="any" value={value} onChange={(e) => onChange(num ? Number(e.target.value) : e.target.value)} />;
  }
  if (Array.isArray(value)) return <>{value.map((x, i) => <VisualFields key={i} name={`${name} ${i + 1}`} value={x} onChange={(v) => onChange(value.map((y, j) => (j === i ? v : y)))} />)}</>;
  if (value && typeof value === 'object') {
    const e = Object.entries(value).filter(([k, v]) => !HIDDEN.has(k) && v !== '' && v !== undefined && v !== null && typeof v !== 'boolean');
    return <>{e.map(([k, v]) => <VisualFields key={k} name={k} value={v} onChange={(n) => onChange({ ...value, [k]: n })} />)}</>;
  }
  return null;
}

export function ScriptEditor({ script, onChange, starts, readOnly }: { script: Script; onChange: (s: Script) => void; starts?: number[]; readOnly?: boolean }) {
  const { d } = useRm();
  const set = (i: number, p: Partial<Scene>) => onChange({ ...script, scenes: script.scenes.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const move = (i: number, by: number) => { const a = [...script.scenes]; const [x] = a.splice(i, 1); a.splice(i + by, 0, x); onChange({ ...script, scenes: a }); };
  let t = 0;
  return (
    <ol className="relative space-y-3 ps-14 before:absolute before:inset-y-2 before:start-[2.55rem] before:w-px before:bg-gradient-to-b before:from-accent-2 before:via-accent/50 before:to-transparent">
      {script.scenes.map((s, i) => {
        const at = starts?.[i] ?? t; t += words(s.narration) / RATE;
        return (
          <li key={i} className="relative">
            <span className="absolute -start-14 top-4 w-9 text-end text-xs text-accent-2"><span className="tc">{tc(at)}</span></span>
            <span className="absolute -start-[0.83rem] top-[1.3rem] h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-accent-2 rtl:translate-x-1/2" aria-hidden />
            <article className="card p-3 sm:p-4">
              <div className="flex items-center gap-2">
                <input className="min-w-0 flex-1 rounded-md bg-transparent text-sm font-semibold text-accent-2 outline-none focus-visible:bg-panel-2" aria-label={`${d.script.heading}, ${d.script.scene} ${i + 1}`} dir="auto" readOnly={readOnly} maxLength={28} value={s.heading} onChange={(e) => set(i, { heading: e.target.value })} />
                {!readOnly && <span className="flex shrink-0 text-mute">
                  <Tool label={d.script.up} disabled={i === 0} onClick={() => move(i, -1)}>↑</Tool>
                  <Tool label={d.script.down} disabled={i === script.scenes.length - 1} onClick={() => move(i, 1)}>↓</Tool>
                  <Tool label={d.script.remove} disabled={script.scenes.length <= 3} onClick={() => onChange({ ...script, scenes: script.scenes.filter((_, j) => j !== i) })}>✕</Tool>
                </span>}
              </div>
              <Grow value={s.narration} readOnly={readOnly} label={`${d.script.says}, ${d.script.scene} ${i + 1}`} onChange={(v) => set(i, { narration: v })} />
              <details className="mt-1">
                <summary className="cursor-pointer text-xs text-mute">{d.script.graphic}: {d.script.visuals[s.visual.type]}{s.metric ? <> · <bdi>{s.metric.value}</bdi></> : null}</summary>
                <div className={cx('mt-2 grid gap-1.5 sm:grid-cols-2', readOnly && 'pointer-events-none opacity-70')}>
                  <VisualFields name={d.script.graphic} value={s.visual} onChange={(v) => set(i, { visual: v as Scene['visual'] })} />
                  {s.metric && <VisualFields name={d.script.metric} value={s.metric} onChange={(v) => set(i, { metric: v as Scene['metric'] })} />}
                </div>
              </details>
            </article>
          </li>
        );
      })}
    </ol>
  );
}

function Tool({ label, children, ...p }: { label: string; disabled?: boolean; onClick: () => void; children: string }) {
  return <button type="button" aria-label={label} title={label} className="grid h-9 w-8 place-items-center rounded-lg text-sm hover:bg-panel-3 hover:text-ink disabled:opacity-25" {...p}>{children}</button>;
}
/** A text area as tall as its text, so a whole script reads like a page and not like a form. */
function Grow({ value, onChange, label, readOnly }: { value: string; onChange: (v: string) => void; label: string; readOnly?: boolean }) {
  return (
    <div className="mt-1 grid text-[17px] leading-relaxed">
      <span className="invisible col-start-1 row-start-1 whitespace-pre-wrap break-words px-0 py-1" aria-hidden dir="auto">{`${value} `}</span>
      <textarea className="col-start-1 row-start-1 w-full resize-none overflow-hidden rounded-md bg-transparent px-0 py-1 outline-none focus-visible:bg-panel-2" rows={1} dir="auto" readOnly={readOnly} aria-label={label} value={value} maxLength={600} onChange={(e) => onChange(e.target.value.replace(/\n+/g, ' '))} />
    </div>
  );
}
export const scriptSeconds = (s: Script) => Math.round(s.scenes.reduce((n, x) => n + words(x.narration), 0) / RATE + s.scenes.length * 0.2);
export const scriptWords = (s: Script) => s.scenes.reduce((n, x) => n + words(x.narration), 0);
export const saidIn = (s: Script) => s.scenes.map((x) => x.narration).join('\n');
