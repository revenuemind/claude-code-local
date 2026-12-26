'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { cx, useToast } from '@/components/ui';
import { Busy } from '@/components/shorts/lib';
import { apiFetch } from '@/lib/client/api';
import { network, NETWORKS } from '@/lib/publishing/networks';
import { fill, NetMark, useCal, useDo, type NetView } from './lib';

export function Networks({ initial, connected, error }: { initial: NetView[]; connected: boolean; error: string | null }) {
  const { c, he } = useCal(); const toast = useToast(); const [nets, setNets] = useState(initial); const [here, setHere] = useState(true);
  useEffect(() => { setHere(['localhost', '127.0.0.1'].includes(window.location.hostname)); if (connected) toast('ok', c.net.ok); else if (error) toast('error', error); if (connected || error) window.history.replaceState(null, '', '/calendar/networks'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const auto = NETWORKS.filter((n) => n.how === 'api'); const self = NETWORKS.filter((n) => n.how === 'self');
  return (
    <div className="mx-auto max-w-3xl pb-8">
      <header className="mb-6"><Link href="/calendar" className="text-sm text-mute hover:text-ink">{c.title}</Link><h1 className="font-display mt-1 text-2xl font-extrabold md:text-3xl">{c.net.title}</h1><p className="mt-1 text-sm leading-relaxed text-ink-2">{c.net.sub}</p></header>
      <h2 className="font-display mb-3 text-lg font-bold">{c.net.auto}</h2>
      <ul className="space-y-2">{auto.map((n) => <Net key={n.id} view={nets.find((v) => v.id === n.id)!} here={here} onNets={setNets} />)}</ul>
      <p className="mt-3 text-xs text-mute">{c.net.secret}</p>
      <h2 className="font-display mb-1 mt-10 text-lg font-bold">{c.net.manual}</h2><p className="mb-3 text-sm text-mute">{c.selfHelp}</p>
      <ul className="divide-y divide-line border-y border-line">{self.map((n) => <li key={n.id} className="flex items-start gap-3 py-3 text-sm"><NetMark id={n.id} className="mt-0.5" /><div className="min-w-0 flex-1"><p className="font-semibold">{n.name[he ? 'he' : 'en']}</p>{n.note && <p className="mt-0.5 leading-relaxed text-ink-2">{n.note[he ? 'he' : 'en']}</p>}</div></li>)}</ul>
    </div>
  );
}

function Net({ view, here, onNets }: { view: NetView; here: boolean; onNets: (n: NetView[]) => void }) {
  const { c, he, date } = useCal(); const { busy, run } = useDo(); const n = network(view.id); const l = he ? 'he' : 'en'; const name = n.name[l];
  const [f, setF] = useState<Record<string, string>>({}); const [change, setChange] = useState(false); const [copied, setCopied] = useState(false); const real = view.accounts.filter((a) => !a.practice);
  const oauth = n.connect === 'oauth'; const form = !oauth || !view.appReady || change; const full = n.fields?.every((x) => f[x.key]?.trim());
  const post = (what: string, fields = {}) => apiFetch<{ networks: NetView[] }>('/api/posts/networks', { body: { network: n.id, do: what, fields } }).then((r) => { onNets(r.networks); return true; });
  const go = () => { window.location.href = `/api/publishing/oauth/${n.id}/start`; };
  const drop = (id: string, label: string) => { if (window.confirm(fill(c.net.sure, { n: label }))) void run('drop', async () => { await apiFetch(`/api/publishing/accounts/${id}`, { method: 'DELETE' }); onNets((await apiFetch<{ networks: NetView[] }>('/api/posts/networks')).networks); }); };
  return (
    <li className="card overflow-hidden" data-testid={`net-${n.id}`}>
      <details>
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden"><NetMark id={n.id} className="h-7 w-7 text-xs" /><span className="flex-1 font-semibold">{name}</span><span className={cx('text-sm', real.length ? 'text-ok' : view.accounts.length ? 'text-mute' : 'text-cyan')}>{real.length ? c.net.connected : view.accounts.length ? c.practice : c.net.connect}</span></summary>
        <div className="space-y-4 border-t border-line px-4 py-4">
          {view.accounts.length > 0 && <ul className="space-y-2">{view.accounts.map((a) => { const gone = a.expiresAt && Date.parse(a.expiresAt) < Date.now(); return <li key={a.id} className="flex items-center gap-3 rounded-xl bg-panel-2 px-3 py-2 text-sm"><span className="min-w-0 flex-1"><bdi className="font-semibold">{a.practice ? c.net.practice : a.name}</bdi>{a.expiresAt && <span className={cx('block text-xs', gone ? 'text-bad' : 'text-mute')}>{gone ? c.net.gone : fill(c.net.until, { d: date(a.expiresAt, { day: 'numeric', month: 'long' }) })}</span>}</span><button type="button" className="btn btn-ghost btn-sm min-h-10" disabled={!!busy} onClick={() => drop(a.id, a.practice ? c.net.practice : a.name)}>{c.net.disconnect}</button></li>; })}</ul>}
          {n.note && <p className="text-sm leading-relaxed text-ink-2">{n.note[l]}</p>}
          <ol className="list-decimal space-y-1.5 ps-5 text-sm leading-relaxed text-ink-2">{n.steps?.[l].map((s) => <li key={s}>{s}</li>)}</ol>
          {n.console && <a className="btn btn-soft" href={n.console} target="_blank" rel="noreferrer noopener">{c.net.console}</a>}
          {view.redirect && <div><span className="label">{c.net.redirect}</span><div className="flex gap-2"><input readOnly dir="ltr" className="field text-xs" value={view.redirect} onFocus={(e) => e.target.select()} aria-label={c.net.redirect} /><button type="button" className="btn btn-ghost btn-sm min-h-10" onClick={async () => { await navigator.clipboard.writeText(view.redirect!).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? c.act.copied : c.act.copyIt}</button></div></div>}
          {oauth && !here ? <p className="text-sm text-warn">{c.net.only}</p> : form ? (
            <form className="space-y-3" autoComplete="off" onSubmit={async (e) => { e.preventDefault(); const ok = await run('connect', () => post(oauth ? 'app' : 'connect', f), oauth ? undefined : c.net.ok); if (ok) { setF({}); setChange(false); if (oauth) go(); } }}>
              {n.fields?.map((x) => <label key={x.key} className="block"><span className="label">{x.label[l]}</span><input className="field" dir="ltr" type={x.secret ? 'password' : 'text'} autoComplete="off" value={f[x.key] ?? ''} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} /></label>)}
              <button className="btn btn-primary w-full" disabled={!!busy || !full}><Busy on={busy === 'connect'}>{oauth ? c.net.saveCodes : c.net.check}</Busy></button>
            </form>
          ) : <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-primary flex-1" onClick={go}>{real.length ? c.net.another : c.net.signIn}</button><button type="button" className="btn btn-ghost" onClick={() => setChange(true)}>{c.net.change}</button></div>}
          {!view.accounts.some((a) => a.practice) && <div className="flex items-center justify-between gap-3 border-t border-line pt-3"><p className="text-xs leading-relaxed text-mute">{c.net.practiceHelp}</p><button type="button" className="btn btn-ghost btn-sm min-h-10" disabled={!!busy} onClick={() => run('practice', () => post('practice'))}><Busy on={busy === 'practice'}>{c.net.practice}</Busy></button></div>}
        </div>
      </details>
    </li>
  );
}
