/** Starts a worker inside the current process (dev / single-node) or as a standalone process (production). */
import type { DB } from '../db/client';
import { JOB_TYPES } from './queue';
import { Worker } from './worker';
import { writeHeartbeat } from '../services/admin';

const g = globalThis as unknown as { __csWorker?: Worker; __csPoster?: Worker; __csHeartbeat?: NodeJS.Timeout };

export function startWorker(db: DB, opts: { concurrency?: number; log?: (m: string) => void } = {}): Worker {
  if (g.__csWorker) return g.__csWorker;
  // Posting has its own worker, so a video that is being built never delays one that is due.
  const POSTING = ['post.send', 'publish.post'];
  const p = new Worker(db, { concurrency: 2, types: POSTING, pollMs: 2000, log: opts.log ?? ((m) => console.log(`[posting] ${m}`)) });
  p.start(); g.__csPoster = p;
  const w = new Worker(db, { types: JOB_TYPES.filter((t) => !POSTING.includes(t)), concurrency: opts.concurrency ?? Number(process.env.WORKER_CONCURRENCY ?? 2), pollMs: Number(process.env.WORKER_POLL_MS ?? 1000), log: opts.log ?? ((m) => console.log(`[worker] ${m}`)) });
  w.start();
  const beat = () => writeHeartbeat(db, w.id, w.busy).catch(() => {});
  void beat();
  g.__csHeartbeat = setInterval(beat, 15_000);
  g.__csWorker = w;
  return w;
}

export async function stopWorker() {
  if (g.__csHeartbeat) clearInterval(g.__csHeartbeat);
  await g.__csWorker?.stop();
  await g.__csPoster?.stop();
  g.__csWorker = undefined; g.__csPoster = undefined;
}
