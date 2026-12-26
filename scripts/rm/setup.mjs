/**
 * Installs the studio inside its own folder. Safe to run again: finished steps are checked and skipped.
 *   node scripts/rm/setup.mjs [--no-speech] [--no-gpu] [--no-shortcuts] [--no-startup] [--no-build]
 * Needs Node 22.19+, FFmpeg and Python 3.12 on the computer (READY.md has the winget lines).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { accessKey, at, findProgram, portBusy, read, readEnv, ROOT, run, WIN, writeEnv } from './lib.mjs';

const has = (f) => process.argv.includes(f);
const notes = [];
const step = (t) => console.log(`\n== ${t}`);
const fail = (t) => { console.error(`\nSTOPPED: ${t}`); process.exit(1); };
const freeGb = () => { try { const s = fs.statfsSync(ROOT); return (s.bavail * s.bsize) / 1e9; } catch { return Infinity; } };
const slash = (p) => p.replaceAll('\\', '/');
const npm = (args) => (WIN ? run('cmd.exe', ['/d', '/c', 'npm', ...args]) : run('npm', args));

step('Computer');
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 19)) fail(`Node ${process.versions.node} is too old. Install Node 22.19 or newer.`);
if (ROOT.includes("'")) fail('The folder path may not contain an apostrophe.');
if (WIN && ROOT.length > 95) fail(`The folder path is too long for Windows (${ROOT.length} characters). Move the folder closer to the drive.`);
if (/onedrive/i.test(ROOT)) notes.push('This folder is synced by OneDrive. That is slow and can lock files: exclude it from sync, or move it.');
const ffmpeg = findProgram('ffmpeg'); const ffprobe = findProgram('ffprobe');
if (!ffmpeg || !ffprobe) fail('FFmpeg was not found. Install it (winget install --id Gyan.FFmpeg -e), open a new terminal and run this again.');
if (!fs.existsSync(at('node_modules')) && freeGb() < 4) fail(`Only ${freeGb().toFixed(1)} GB free. The studio needs at least 4 GB.`);
console.log(`Node ${process.versions.node}, FFmpeg at ${ffmpeg}, ${freeGb().toFixed(0)} GB free`);
if (await portBusy()) run(process.execPath, [at('scripts', 'rm', 'service.mjs'), '--stop']);

step('Settings of this copy (.env.local)');
const env = readEnv();
const claude = findProgram('claude');
writeEnv({
  RM_LOCAL: '1', PORT: env.PORT || '3090', DEFAULT_PLAN_ID: env.DEFAULT_PLAN_ID || 'agency',
  // Encrypts keys that are saved in the studio. A new value would make them unreadable, so an old one stays.
  APP_ENCRYPTION_KEY: env.APP_ENCRYPTION_KEY || crypto.randomBytes(32).toString('base64'),
  FFMPEG_PATH: slash(ffmpeg), FFPROBE_PATH: slash(ffprobe),
  ...(claude && !env.CLAUDE_PATH ? { CLAUDE_PATH: slash(claude) } : {}),
});
accessKey();
if (!claude) notes.push('Claude Code was not found on PATH. Scripts are written by it, so install it and sign in, then run this again.');

step('Packages (npm ci)');
const lock = crypto.createHash('sha256').update(fs.readFileSync(at('package-lock.json'))).digest('hex');
const mark = at('node_modules', '.rm-lock');
if (fs.existsSync(mark) && fs.readFileSync(mark, 'utf8') === lock) console.log('Up to date.');
else { if (!npm(['ci', '--no-audit', '--no-fund'])) fail('npm ci failed. The lines above say why.'); fs.writeFileSync(mark, lock); }

step('Browser that draws the frames');
if (!run(process.execPath, [at('node_modules', 'hyperframes', 'bin', 'hyperframes.mjs'), 'browser', 'ensure'], { env: { ...process.env, CI: '1', HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1' } })) fail('The browser could not be downloaded. Check the internet connection and run this again.');

step('Speech recognition');
const py = WIN ? at('.venv', 'Scripts', 'python.exe') : at('.venv', 'bin', 'python');
if (has('--no-speech')) console.log('Skipped.');
else {
  try {
    if (!fs.existsSync(py)) {
      const tries = WIN ? [['py', ['-3.12']], ['py', ['-3.13']], ['python', []]] : [['python3', []]];
      const found = tries.find(([c, a]) => { const v = read(c, [...a, '--version']); return v && /Python 3\.(1[0-3])\b/.test(v); });
      if (!found) throw new Error('Python 3.12 was not found (winget install --id Python.Python.3.12 -e)');
      if (!run(found[0], [...found[1], '-m', 'venv', at('.venv')])) throw new Error('the Python environment could not be made');
    }
    const pip = (f) => run(py, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '--only-binary=:all:', '-r', at('rm', 'python', f)]);
    if (!pip('requirements.txt')) throw new Error('pip could not install faster-whisper');
    if (!has('--no-gpu') && WIN && read('nvidia-smi', ['-L'])) {
      if (freeGb() < 7) notes.push(`Only ${freeGb().toFixed(1)} GB free, so the graphics card files were left out. Speech recognition runs on the processor: slower, same result.`);
      else if (!pip('requirements-gpu.txt')) notes.push('The graphics card files did not install. Speech recognition runs on the processor: slower, same result.');
    }
    if (freeGb() < 3) notes.push(`Only ${freeGb().toFixed(1)} GB free, so the Hebrew model (1.6 GB) was not downloaded. It downloads with the first recording.`);
    else {
      console.log('Downloading the Hebrew model if needed, and transcribing a short test recording...');
      if (!run(py, ['-X', 'utf8', at('rm', 'python', 'transcribe.py'), '--test'])) notes.push('The speech recognition test failed (the reason is above). Run npm run rm:check to try it again.');
      else console.log('');
    }
  } catch (e) { notes.push(`Speech recognition is not installed: ${e.message}. The studio works without it; captions then follow the pauses in the voice.`); }
}

step('Building the dashboard');
if (has('--no-build')) console.log('Skipped.');
else if (!npm(['run', 'build'])) fail('The build failed. The lines above say why.');

if (WIN && !has('--no-shortcuts')) {
  step('Desktop icon and start at sign-in');
  const ok = run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', at('scripts', 'rm', 'shortcuts.ps1'), '-Node', process.execPath, '-Root', ROOT, ...(has('--no-startup') ? ['-NoStartup'] : [])]);
  if (!ok) notes.push('The shortcuts were not made. Start the studio with: npm run rm:open');
}

console.log(`\n${'='.repeat(60)}\nInstalled in ${ROOT}`);
for (const n of notes) console.log(`NOTE: ${n}`);
console.log('Next: npm run rm:check -- --video   then   npm run rm:open');
