/** `npm run rm:check` says what is installed. It also transcribes a short recording (skip with `-- --no-speech`). With `-- --video` it makes a real test video and checks it. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspect, testSpeech } from '../../src/lib/rm/doctor';
import { buildShort } from '../../src/lib/rm/pipeline';
import { pythonPath } from '../../src/lib/rm/transcribe';
import { scriptSchema } from '../../src/lib/rm/types';

const NAMES = { node: 'Node', ffmpeg: 'FFmpeg', browser: 'Frame browser', claude: 'Claude Code (writer)', speech: 'Speech recognition', voice: 'Narration voice (npm run rm:voice)', disk: 'Free disk space', phone: 'Phone access (Tailscale)' };
async function main() {
  const parts = await inspect();
  for (const p of parts) console.log(`${p.ok ? 'OK     ' : p.need === 'must' ? 'MISSING' : 'later  '} ${NAMES[p.id]}${p.detail ? `: ${p.detail}` : ''}`);
  let bad = parts.some((p) => !p.ok && p.need === 'must');
  if (!process.argv.includes('--no-speech')) {
    // Installed is not enough: a wrong version of one package only shows up when a recording is opened.
    if (pythonPath()) console.log('Speech recognition test (the first time it downloads the Hebrew model, 1.6 GB)...');
    const s = await testSpeech();
    if (s) { console.log(`${s.ok ? 'OK     ' : 'FAILED '} Speech recognition test: ${s.detail}`); if (!s.ok) bad = true; }
  }
  if (!bad && process.argv.includes('--video')) {
    const out = path.join(process.cwd(), 'data', 'test-video.mp4');
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-check-'));
    const t0 = Date.now(); let last = '';
    try {
      const r = await buildShort({ script: scriptSchema.parse(JSON.parse(fs.readFileSync(path.join('rm', 'samples', 'voice-agent.json'), 'utf8'))), language: 'he', template: 'tech-story', work, voice: null, music: { mood: 'inspiring', seed: 3 }, quality: process.argv.includes('--draft') ? 'draft' : 'looks', onStage: (s) => { if (s !== last) { last = s; console.log(`  ${s}`); } } });
      fs.mkdirSync(path.dirname(out), { recursive: true }); fs.copyFileSync(r.video, out);
      for (const c of r.qa) console.log(`${c.ok ? 'OK     ' : c.level === 'error' ? 'FAILED ' : 'look   '} ${c.id}${c.detail ? `: ${c.detail}` : ''}`);
      bad = r.qa.some((c) => !c.ok && c.level === 'error');
      console.log(`Test video: ${out} (${(r.timing.durationMs / 1000).toFixed(0)}s of video in ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    } finally { fs.rmSync(work, { recursive: true, force: true }); }
  }
  console.log(bad ? 'RESULT: not ready, see MISSING or FAILED above' : 'RESULT: ready');
  process.exitCode = bad ? 1 : 0;
}
main().catch((e) => { console.error(`RESULT: failed. ${(e as Error).message}`); process.exit(1); });
