'use client';
import { cx, Field } from '@/components/ui';
import type { Gift } from '@/lib/rm/gifts';
import type { StyleId } from '@/lib/rm/types';
import { useRm } from './lib';

/** Two looks of the same video, each with a small drawing of what it does. */
export function StylePicker({ value, onChange, name = 'style' }: { value: StyleId; onChange: (s: StyleId) => void; name?: string }) {
  const { d } = useRm(); const g = d.gifts;
  return (
    <fieldset>
      <legend className="label">{g.style}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(['classic', 'depth'] as const).map((v) => (
          <label key={v} className={cx('card flex cursor-pointer items-center gap-3 p-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-2', value === v ? 'border-accent bg-accent/15 ring-1 ring-accent' : 'text-ink-2 hover:border-line-2')}>
            <input type="radio" name={name} value={v} className="sr-only" checked={value === v} onChange={() => onChange(v)} />
            <Drawing style={v} />
            <span className="min-w-0"><span className="font-semibold text-ink">{g.styles[v]}</span><span className={cx('mt-1 block text-xs', value === v ? 'text-ink-2' : 'text-mute')}>{g.styleHelp[v]}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Drawing({ style }: { style: StyleId }) {
  return (
    <svg viewBox="0 0 56 56" aria-hidden className="h-14 w-14 shrink-0 rounded-lg bg-[#0b0c1e]">
      {style === 'classic' ? <g fill="#818cf8"><rect x="9" y="14" width="17" height="13" rx="3" /><rect x="30" y="14" width="17" height="13" rx="3" /><rect x="9" y="31" width="38" height="10" rx="3" opacity=".6" /></g>
        : <g><path d="M28 27 0 56M28 27l28 29M28 27 14 56M28 27l14 29M0 42h56M6 34h44" stroke="#6366f1" strokeWidth="1" opacity=".7" /><ellipse cx="28" cy="25" rx="21" ry="8" fill="none" stroke="#22d3ee" strokeWidth="1.2" opacity=".8" transform="rotate(-18 28 25)" /><path d="m11 14 15 3v14l-15 3z" fill="#818cf8" /><path d="m45 11-13 4v15l13 5z" fill="#c7d2fe" /></g>}
    </svg>
  );
}

const fresh = (): Gift => ({ id: crypto.randomUUID().slice(0, 8), title: '', word: '', items: [], line: '' });
/** A gift that is still half written is left out when the settings are saved. */
export const whole = (g: Gift) => g.title.trim().length >= 2 && !!g.word.trim();

export function GiftsEditor({ value, onChange }: { value: Gift[]; onChange: (g: Gift[]) => void }) {
  const { d } = useRm(); const g = d.gifts;
  const put = (id: string, p: Partial<Gift>) => onChange(value.map((x) => (x.id === id ? { ...x, ...p } : x)));
  return (
    <div className="space-y-3">
      <h2 className="font-display font-bold">{g.title}</h2>
      <p className="text-sm text-ink-2">{g.help}</p>
      {value.map((x) => (
        <div key={x.id} className="card space-y-4 p-4" data-gift>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label={g.name}><input className="field" dir="auto" maxLength={40} value={x.title} placeholder={g.namePh} onChange={(e) => put(x.id, { title: e.target.value })} /></Field>
            <Field label={g.word}><input className="field" dir="auto" maxLength={14} value={x.word} placeholder={g.wordPh} onChange={(e) => put(x.id, { word: e.target.value.replace(/\s+/g, '') })} /></Field>
          </div>
          <Field label={g.items} hint={g.itemsHelp}><textarea className="field min-h-24 leading-relaxed" dir="auto" rows={3} value={x.items.join('\n')} onChange={(e) => put(x.id, { items: e.target.value.split('\n').slice(0, 3).map((t) => t.slice(0, 32)) })} /></Field>
          <Field label={g.line} hint={g.lineHelp}><input className="field" dir="auto" maxLength={44} value={x.line} placeholder={g.linePh} onChange={(e) => put(x.id, { line: e.target.value })} /></Field>
          <div className="flex items-center justify-between gap-3">{whole(x) ? <span /> : <span className="text-xs text-warn">{g.half}</span>}<button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(value.filter((y) => y.id !== x.id))}>{d.make.remove}</button></div>
        </div>
      ))}
      {value.length < 20 && <button type="button" className="btn btn-soft min-h-11" onClick={() => onChange([...value, fresh()])}>{g.add}</button>}
    </div>
  );
}
