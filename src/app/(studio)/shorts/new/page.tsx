import { NewShort } from '@/components/shorts/NewShort';
import { getDb } from '@/lib/db/client';
import { hasClaude } from '@/lib/rm/service';
import { getSettings } from '@/lib/rm/settings';
import { voiceReady } from '@/lib/rm/voice';
import { requireActor } from '@/lib/server/session';
import { listBrands } from '@/lib/services/brands';

export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string; text?: string }> }) {
  const actor = await requireActor(); const db = await getDb(); const q = await searchParams;
  const [brands, settings] = await Promise.all([listBrands(db, actor), getSettings(db, actor.orgId)]);
  const kind = q.kind === 'script' || q.kind === 'recording' ? q.kind : 'topic';
  return <NewShort kind={kind} text={typeof q.text === 'string' ? q.text.slice(0, 1500) : ''} brands={brands.map((b) => ({ id: b.id, name: b.name }))} settings={settings} hasClaude={hasClaude()} hasVoice={voiceReady(settings)} />;
}
