'use client';
import { useEffect, useState } from 'react';
import { Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/client/api';
import { useRm } from './lib';

/** Opened by the desktop shortcut or the phone code. The key sits after the # and is removed from the address right away. */
export function Enter() {
  const { d } = useRm(); const [state, setState] = useState<'wait' | 'bad' | 'none'>('wait');
  useEffect(() => {
    const key = window.location.hash.slice(1);
    if (!key) { setState('none'); return; }
    window.history.replaceState(null, '', '/enter');
    apiFetch('/api/auth/local', { body: { key } }).then(() => { window.location.replace('/shorts'); }).catch(() => setState('bad'));
  }, []);
  return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-lockup.png" alt="RevenueMind" className="mx-auto h-12 w-auto" />
        <h1 className="font-display mt-8 text-xl font-bold">{d.enter.title}</h1>
        <p className="mt-3 text-ink-2" aria-live="polite">{state === 'wait' ? <><Spinner className="me-2" />{d.enter.wait}</> : state === 'bad' ? d.enter.bad : d.enter.help}</p>
      </div>
    </main>
  );
}
