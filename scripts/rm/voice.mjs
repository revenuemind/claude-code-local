/**
 * Installs the free narration voice (about 0.7 GB of voice files and 0.2 GB of packages) next to the studio.
 *   npm run rm:voice            install what is missing, then read a test sentence into data/voice-test.wav
 *   npm run rm:voice -- --remove
 * It has a Python environment of its own, so nothing here can break the speech recognition.
 */
import fs from 'node:fs';
import { at, read, ROOT, run, WIN } from './lib.mjs';

const venv = at('.venv-voice'); const models = at('data', 'models', 'blue-v3');
const py = WIN ? at('.venv-voice', 'Scripts', 'python.exe') : at('.venv-voice', 'bin', 'python');
const fail = (t) => { console.error(`\nSTOPPED: ${t}`); process.exit(1); };
if (process.argv.includes('--remove')) { for (const d of [venv, models]) fs.rmSync(d, { recursive: true, force: true }); console.log('The voice was removed.'); process.exit(0); }

const s = fs.statfsSync(ROOT); const free = (s.bavail * s.bsize) / 1e9;
if (!fs.existsSync(models) && free < 2.5) fail(`Only ${free.toFixed(1)} GB free. The voice takes 1 GB, and the studio needs 1.5 GB to make videos.`);
if (!fs.existsSync(py)) {
  const tries = WIN ? [['py', ['-3.12']], ['py', ['-3.13']], ['python', []]] : [['python3', []]];
  const found = tries.find(([c, a]) => /Python 3\.1[23]\b/.test(read(c, [...a, '--version']) ?? ''));
  if (!found) fail('The voice needs Python 3.12 or 3.13 (winget install --id Python.Python.3.12 -e).');
  if (!run(found[0], [...found[1], '-m', 'venv', venv])) fail('The Python environment could not be made.');
}
console.log('Packages of the voice...');
if (!run(py, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '--only-binary=:all:', '-r', at('rm', 'python', 'requirements-voice.txt')])) fail('pip could not install the voice packages.');
console.log('Voice files (0.7 GB the first time)...');
const speak = (...a) => run(py, ['-X', 'utf8', at('rm', 'python', 'speak.py'), ...a]);
if (!speak('--install')) fail('The voice files did not arrive. The line above says why. Running this again continues from here.');
console.log('\nReading a test sentence...');
if (!speak('--test', at('data', 'voice-test.wav'))) fail('The voice is installed but could not read the test sentence.');
console.log(`\nRESULT: the voice works. Listen to ${at('data', 'voice-test.wav')}`);
