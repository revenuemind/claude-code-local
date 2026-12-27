/**
 * Next.js startup hook. With the embedded database (PGlite) the worker must run
 * in the web process; with PostgreSQL, run `npm run worker` separately and set
 * RUN_WORKER_IN_PROCESS=false on web instances.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.RUN_WORKER_IN_PROCESS === 'false') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const { getDb } = await import('./lib/db/client');
  const { startWorker } = await import('./lib/jobs/runtime');
  const db = await getDb();
  if (!process.env.DATABASE_URL) { const { clearDeadWork } = await import('./lib/rm/live'); try { clearDeadWork(); } catch { /* cleaning can wait */ } }
  if (!process.env.DATABASE_URL) { const { recoverShorts } = await import('./lib/rm/service'); await recoverShorts(db).catch((e) => console.error('[shorts] recovery', e)); }
  startWorker(db);
  const { startDaily } = await import('./lib/rm/daily'); startDaily(db);
  const { startViews } = await import('./lib/rm/views'); startViews(db);
  const { startNotify } = await import('./lib/rm/notify'); startNotify(db);
  const { startBackup } = await import('./lib/rm/backup'); startBackup(db);
}
