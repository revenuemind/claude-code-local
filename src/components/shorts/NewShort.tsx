'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { cx, Field, Tabs } from '@/components/ui';
import { apiFetch, assetUrl } from '@/lib/client/api';
import type { RmSettings } from '@/lib/rm/settings';
import { StylePicker } from './Gifts';
import { Busy, Recorder, UploadButton, useRm, useRun, type Short } from './lib';

type Kind = 'topic' | 'script' | 'recording';
const LENGTHS = [20, 30, 40, 55, 75, 90];

export function NewShort({ kind: k0, text: t0, brands, settings, hasClaude, hasVoice }: { kind: Kind; text: string; brands: Array<{ id: string; name: string }>; settings: RmSettings; hasClaude: boolean; hasVoice: boolean }) {
  const { d } = useRm(); const router = useRouter(); const { busy, run } = useRun();
  const [kind, setKind] = useState<Kind>(k0); const [text, setText] = useState(t0);
  const [language, setLanguage] = useState('he'); const [seconds, setSeconds] = useState(40);
  const [voiceMode, setVoiceMode] = useState(hasVoice ? 'auto' : 'recording'); const [music, setMusic] = useState('inspiring'); const [brandId, setBrandId] = useState('');
  const [voice, setVoice] = useState<{ id: string; name: string } | null>(null);
  const [presenter, setPresenter] = useState<{ id: string; name: string } | null>(settings.defaultPresenterAssetId ? { id: settings.defaultPresenterAssetId, name: d.make.presenter } : null);
  const [style, setStyle] = useState(settings.style); const [gift, setGift] = useState(settings.gifts.length ? 'auto' : 'none');
  const [images, setImages] = useState<Array<{ id: string; name: string }>>([]);

  const submit = async (writer: 'claude' | 'offline') => {
    const r = await run(writer, () => apiFetch<{ short: Short }>('/api/shorts', { body: { kind, text: kind === 'recording' ? '' : text, language, seconds, writer, voiceMode, voiceAssetId: kind === 'recording' ? voice?.id : null, presenterAssetId: presenter?.id ?? null, imageAssetIds: images.map((i) => i.id), music, brandId: brandId || null, style, ...(gift === 'auto' ? {} : { giftId: gift === 'none' ? null : gift }) } }));
    if (r) router.push(`/shorts/${r.short.id}`);
  };
  const ready = kind === 'recording' ? !!voice : text.trim().length >= 3;

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-8">
      <h1 className="font-display text-2xl font-extrabold md:text-3xl">{d.make.title}</h1>
      <Tabs value={kind} onChange={setKind} items={[{ value: 'topic', label: d.make.topic }, { value: 'script', label: d.make.scriptTab }, { value: 'recording', label: d.make.recording }]} />
      {kind === 'recording' ? (
        <div className="card space-y-4 p-5">
          <p className="text-sm text-ink-2">{d.make.recHelp}</p>
          {voice ? <div className="space-y-3"><audio controls src={assetUrl(voice.id)} className="w-full" /><button type="button" className="btn btn-ghost btn-sm" onClick={() => setVoice(null)}>{d.rec.again}</button></div> : <Recorder onDone={setVoice} />}
        </div>
      ) : (
        <textarea className={cx('field field-lg', kind === 'script' ? 'min-h-64' : 'min-h-36')} aria-label={kind === 'topic' ? d.make.topic : d.make.scriptTab} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'topic' ? d.make.topicPh : d.make.scriptPh} maxLength={12_000} autoFocus />
      )}

      <div className="grid grid-cols-2 gap-4">
        <Field label={d.make.language}><select className="field" value={language} onChange={(e) => setLanguage(e.target.value)}><option value="he">{d.make.hebrew}</option><option value="en">{d.make.english}</option></select></Field>
        {kind === 'topic' && <Field label={d.make.length}><select className="field" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>{LENGTHS.map((n) => <option key={n} value={n}>{n} {d.make.sec}</option>)}</select></Field>}
      </div>

      {kind !== 'recording' && (
        <fieldset>
          <legend className="label">{d.make.voice}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {['recording', 'auto', 'none', 'elevenlabs'].map((v) => (
              <label key={v} className={cx('card flex cursor-pointer items-start gap-3 p-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-2', voiceMode === v ? 'border-accent bg-accent/15 ring-1 ring-accent' : 'text-ink-2 hover:border-line-2')}>
                <input type="radio" name="voice" value={v} className="sr-only" checked={voiceMode === v} onChange={() => setVoiceMode(v)} />
                <span aria-hidden className={cx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border', voiceMode === v ? 'border-accent bg-accent text-accent-ink' : 'border-mute')}>{voiceMode === v && <svg data-chosen viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3.4 8.4l3 3 6.2-6.6" /></svg>}</span>
                <span className="min-w-0"><span className="font-semibold text-ink">{d.make.voices[v]}</span><span className={cx('mt-1 block text-xs', voiceMode === v ? 'text-ink-2' : 'text-mute')}>{d.make.voiceHelp[v]}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <StylePicker value={style} onChange={setStyle} />

      {!brandId && (settings.gifts.length > 0
        ? <Field label={d.gifts.pick}><select className="field" value={gift} onChange={(e) => setGift(e.target.value)}>{settings.gifts.length > 1 && <option value="auto">{d.gifts.auto}</option>}{settings.gifts.map((g) => <option key={g.id} value={settings.gifts.length > 1 ? g.id : 'auto'}>{g.title} ({g.word})</option>)}<option value="none">{d.gifts.none}</option></select></Field>
        : <div><span className="label">{d.gifts.pick}</span><p className="text-sm text-mute"><a className="text-cyan underline underline-offset-4" href="/shorts/settings#gifts">{d.gifts.empty}</a></p></div>)}

      <details className="card p-4" open={!!presenter || images.length > 0}>
        <summary className="cursor-pointer font-semibold">{d.make.more}</summary>
        <div className="mt-5 space-y-5">
          <div><span className="label">{d.make.presenter}</span>
            {presenter ? <Chosen name={presenter.name} onRemove={() => setPresenter(null)} remove={d.make.remove} /> : <UploadButton accept="video/*" label={d.rec.upload} onDone={setPresenter} />}
            <p className="mt-1 text-xs text-mute">{d.make.presenterHelp}</p></div>
          <div><span className="label">{d.make.images}</span>
            <div className="flex flex-wrap items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {images.map((i) => <button key={i.id} type="button" title={d.make.remove} aria-label={`${d.make.remove} ${i.name}`} onClick={() => setImages(images.filter((x) => x.id !== i.id))}><img src={assetUrl(i.id)} alt="" className="h-16 w-16 rounded-lg border border-line object-cover" /></button>)}
              {images.length < 8 && <UploadButton accept="image/*" multiple label={d.rec.upload} onDone={(a) => setImages((x) => [...x, a].slice(0, 8))} />}
            </div><p className="mt-1 text-xs text-mute">{d.make.imagesHelp}</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={d.make.music}><select className="field" value={music} onChange={(e) => setMusic(e.target.value)}>{Object.entries(d.make.moods).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            {brands.length > 0 && <Field label={d.make.client}><select className="field" value={brandId} onChange={(e) => setBrandId(e.target.value)}><option value="">{d.make.own}</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>}
          </div>
        </div>
      </details>

      {!hasClaude && <p className="rounded-xl border border-warn/30 bg-warn/5 p-3 text-sm text-warn">{d.fail.claude_missing}</p>}
      <div className="space-y-2">
        <button className="btn btn-primary btn-lg w-full" disabled={!ready || !!busy} onClick={() => submit('claude')}><Busy on={busy === 'claude'}>{kind === 'topic' ? d.make.submit : kind === 'script' ? d.make.submitScript : d.make.submitRec}</Busy></button>
        {kind === 'script' && <button className="btn btn-ghost w-full whitespace-normal" disabled={!ready || !!busy} onClick={() => submit('offline')}><Busy on={busy === 'offline'}>{d.make.offline}</Busy></button>}
      </div>
    </div>
  );
}

function Chosen({ name, remove, onRemove }: { name: string; remove: string; onRemove: () => void }) {
  return <div className="flex items-center gap-3 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm"><span className="min-w-0 flex-1 truncate" dir="auto">{name}</span><button type="button" className="btn btn-ghost btn-sm" onClick={onRemove}>{remove}</button></div>;
}
