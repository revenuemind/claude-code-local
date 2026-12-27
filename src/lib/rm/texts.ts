/** The words that go with a video on every network. Shared by the server and the screens. */
import { autoText, fitText, isNetwork, network } from '../publishing/networks';
import type { Script } from './types';

/** What each network gets as its text. A studio video already has texts for X and LinkedIn. */
export function textsFor(ids: string[], base: { title: string; caption: string }, script?: Script | null): Record<string, { title: string; caption: string }> {
  return Object.fromEntries(ids.filter(isNetwork).map((id) => {
    const p = script?.post; const short = network(id).text <= 500;
    const own = !p ? null : id === 'linkedin' ? p.linkedin : id === 'x' ? p.xThread[0] : id === 'instagram' ? p.instagram : id === 'tiktok' ? p.tiktok : id === 'facebook' ? p.facebook : short ? p.brief : null; const t = autoText(id, base);
    return [id, own ? { ...t, caption: fitText(id, own) } : t];
  }));
}

/** The rest of the thread on X, each post cut to what X takes. */
export const threadFor = (id: string, script?: Script | null): string[] => (id === 'x' ? (script?.post.xThread ?? []).slice(1).filter(Boolean).map((t) => fitText('x', t)) : []);

