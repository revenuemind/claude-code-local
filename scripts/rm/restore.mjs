/**
 * Brings back a backup of the studio.
 *   npm run rm:restore                 shows the backups
 *   npm run rm:restore -- <file>       goes back to that one
 * The data of now is moved aside, never deleted.
 */
import fs from 'node:fs';
import path from 'node:path';
import { at, DATA, portBusy, run } from './lib.mjs';

const dir = path.join(DATA, 'backups'); const want = process.argv[2];
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^studio-.*\.tar\.gz$/.test(f)).sort().reverse() : [];
if (!want) {
  if (!files.length) console.log('There is no backup yet.');
  else { console.log('Backups, the newest first:'); for (const f of files) console.log(`  ${f}  ${(fs.statSync(path.join(dir, f)).size / 1e6).toFixed(1)} MB`); console.log('\nTo go back to one: npm run rm:stop, and then npm run rm:restore -- <name>'); }
  process.exit(0);
}
const file = [path.resolve(want), path.join(dir, want)].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
if (!file) { console.error(`Not found: ${want}`); process.exit(1); }
if (await portBusy()) { console.error('The studio is running. Stop it first: npm run rm:stop'); process.exit(1); }

const { PGlite } = await import('@electric-sql/pglite');
const live = process.env.PGLITE_DIR || path.join(DATA, 'pglite'); const next = `${live}-restoring`; fs.rmSync(next, { recursive: true, force: true });
console.log('Checking the backup...');
let n;
try {
  const db = new PGlite({ dataDir: next, loadDataDir: new Blob([fs.readFileSync(file)]) });
  n = (await db.query('select (select count(*) from rm_shorts)::int as videos, (select count(*) from posts)::int as posts, (select count(*) from organizations)::int as spaces')).rows[0]; await db.close();
} catch (e) { fs.rmSync(next, { recursive: true, force: true }); console.error(`This backup could not be opened, and nothing was changed: ${e.message}`); process.exit(1); }
const old = `${live}-before-${new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}`;
if (fs.existsSync(live)) fs.renameSync(live, old); fs.renameSync(next, live);
console.log(`Back to ${path.basename(file)}: ${n.videos} videos, ${n.posts} calendar entries, ${n.spaces} workspaces.\nWhat was here before is kept in ${old}. Delete it when all is well.`);
if (process.argv.includes('--open')) run(process.execPath, [at('scripts', 'rm', 'open.mjs')]);
