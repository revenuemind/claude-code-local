/**
 * Make one short from the command line, without the web app:
 *   npm run rm:video -- <script.json> <out.mp4> [--voice file] [--presenter file] [--face 420] [--lang he|en] [--style classic|depth] [--quality draft|looks] [--mood inspiring] [--no-check] [--keep]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildShort } from '../../src/lib/rm/pipeline';
import { scriptSchema, templateFor, type StyleId } from '../../src/lib/rm/types';

async function main() {
  const argv = process.argv.slice(2);
  const opt = (n: string) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
  const [file, out] = argv;
  if (!file || !out) throw new Error('usage: rm:video <script.json> <out.mp4> [--voice file] [--presenter file]');
  const script = scriptSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
  const work = opt('work') ?? fs.mkdtempSync(path.join(os.tmpdir(), 'rm-'));
  const presenter = opt('presenter');
  let last = '';
  const t0 = Date.now();
  const r = await buildShort({
    script, work, language: (opt('lang') as 'he' | 'en') ?? 'he', template: templateFor((opt('style') as StyleId) ?? 'classic', !!presenter),
    voice: opt('voice') ? { file: opt('voice')!, words: opt('words') ? JSON.parse(fs.readFileSync(opt('words')!, 'utf8')) : undefined, clean: !argv.includes('--raw-voice') } : null, presenter: presenter ? { file: presenter, faceY: Number(opt('face') ?? 420) } : null,
    music: argv.includes('--no-music') ? null : { mood: (opt('mood') as 'inspiring') ?? 'inspiring', seed: Number(opt('seed') ?? 3) },
    effects: !argv.includes('--no-sfx'), quality: (opt('quality') as 'draft') ?? 'looks', skipLayoutCheck: argv.includes('--no-check'),
    onStage: (s) => { if (s !== last) { last = s; console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${s}`); } },
  });
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.copyFileSync(r.video, out);
  console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] done: ${out} (${(r.timing.durationMs / 1000).toFixed(1)}s, timing from ${r.timing.source})`);
  for (const c of r.qa) console.log(`${c.ok ? 'OK  ' : c.level === 'error' ? 'FAIL' : 'WARN'} ${c.id}${c.detail ? `: ${c.detail}` : ''}`);
  if (!argv.includes('--keep') && !opt('work')) fs.rmSync(work, { recursive: true, force: true }); else console.log('work folder:', work);
  if (r.qa.some((c) => !c.ok && c.level === 'error')) process.exitCode = 1;
}
main().catch((e) => { console.error((e as Error).message); process.exit(1); });
