/** Local speech recognition (faster-whisper in its own Python environment). Optional: without it, timing falls back to pauses. */
import fs from 'node:fs';
import path from 'node:path';
import { run } from '../media/ffmpeg';
import type { Word } from './types';

export function pythonPath(): string | null {
  const root = process.cwd();
  const c = [process.env.RM_PYTHON, path.join(root, '.venv', 'Scripts', 'python.exe'), path.join(root, '.venv', 'bin', 'python')].filter(Boolean) as string[];
  return c.find((p) => fs.existsSync(p)) ?? null;
}

export interface Transcript { words: Word[]; durationMs: number; device: string; model: string; note?: string }

export async function transcribe(file: string, language: 'he' | 'en', signal?: AbortSignal): Promise<Transcript> {
  const py = pythonPath();
  if (!py) throw new Error('speech recognition is not installed');
  const { stdout } = await run(py, ['-X', 'utf8', path.join(process.cwd(), 'rm', 'python', 'transcribe.py'), file, language, process.env.RM_WHISPER_MODEL ?? ''], { timeoutMs: 30 * 60_000, signal });
  const j = JSON.parse(stdout.toString('utf8')) as { words: Word[]; duration: number; device: string; model: string; note?: string };
  return { words: j.words, durationMs: j.duration, device: j.device, model: j.model, note: j.note };
}
