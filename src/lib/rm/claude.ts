/**
 * Claude Code in print mode as the writer. It runs under the owner's own Claude
 * plan on this computer, so there is no API key and no extra bill. It gets web
 * search and page reading and nothing else: no files, no shell, no connectors.
 */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let found: string | null | undefined;
export function claudePath(): string | null {
  if (found !== undefined) return found;
  const win = process.platform === 'win32';
  const home = os.homedir();
  const c: string[] = [process.env.CLAUDE_PATH ?? '', path.join(home, '.local', 'bin', win ? 'claude.exe' : 'claude')];
  try { c.push(...execFileSync(win ? 'where' : 'which', ['claude'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/).map((s) => s.trim())); } catch { /* not on PATH */ }
  const ok = c.filter((p) => p && fs.existsSync(p));
  // On Windows prefer a real .exe; the npm shim is a .cmd that has to go through cmd.exe.
  found = ok.find((p) => /\.exe$/i.test(p)) ?? (win ? ok.find((p) => /\.cmd$/i.test(p)) : ok[0]) ?? null;
  return found;
}

export class ClaudeError extends Error {
  constructor(public kind: 'missing' | 'signed_out' | 'limit' | 'failed', message: string) { super(message); this.name = 'ClaudeError'; }
}

export async function askClaude(prompt: string, o: { web?: boolean; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<string> {
  const bin = claudePath();
  if (!bin) throw new ClaudeError('missing', 'Claude Code is not installed on this computer');
  // An empty folder of its own, so no project instructions leak into the script.
  const cwd = path.join(os.tmpdir(), 'rm-studio-writer');
  fs.mkdirSync(cwd, { recursive: true });
  const tools = o.web ? 'WebSearch,WebFetch' : '';
  const args = ['-p', '--output-format', 'json', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands', '--max-turns', o.web ? '40' : '4', ...(o.web ? ['--tools', tools, '--allowedTools', tools] : ['--tools', ''])];
  if (process.env.RM_CLAUDE_MODEL) args.push('--model', process.env.RM_CLAUDE_MODEL);
  const env = { ...process.env };
  // The plan pays, never an API key that happens to be set.
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
  const cmd = /\.cmd$/i.test(bin);
  const { code, stdout, stderr } = await new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) => {
    const p = cmd
      ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${bin}" ${args.map((a) => (a === '' ? '""' : /[\s,]/.test(a) ? `"${a}"` : a)).join(' ')}"`], { cwd, env, windowsHide: true, windowsVerbatimArguments: true, stdio: ['pipe', 'pipe', 'pipe'] })
      : spawn(bin, args, { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const out: Buffer[] = []; const err: Buffer[] = [];
    const timer = setTimeout(() => p.kill('SIGKILL'), o.timeoutMs ?? 15 * 60_000);
    const abort = () => p.kill('SIGKILL');
    o.signal?.addEventListener('abort', abort, { once: true });
    p.stdout!.on('data', (d) => out.push(d)); p.stderr!.on('data', (d) => err.push(d));
    p.on('error', reject);
    p.on('close', (c) => { clearTimeout(timer); o.signal?.removeEventListener('abort', abort); resolve({ code: c ?? 1, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') }); });
    p.stdin!.on('error', () => {});
    p.stdin!.end(prompt, 'utf8');
  });
  let j = null as { result?: string; is_error?: boolean; subtype?: string } | null;
  try { const all = JSON.parse(stdout) as unknown; j = (Array.isArray(all) ? all.find((x) => (x as { type?: string }).type === 'result') : all) as typeof j; } catch { /* handled below */ }
  const text = j?.result ?? '';
  if (code !== 0 || !j || j.is_error || !text) {
    const msg = (text || stderr || stdout || `exit ${code}`).slice(0, 500);
    if (/log ?in|sign(ed)? ?(in|out)|authenticat|oauth|not logged/i.test(msg)) throw new ClaudeError('signed_out', msg);
    if (/usage limit|limit reached|rate.?limit|resets/i.test(msg)) throw new ClaudeError('limit', msg);
    throw new ClaudeError('failed', msg);
  }
  return text;
}

/** The first complete JSON object in an answer, with or without a code fence around it. */
export function extractJson(text: string): unknown {
  const s = text.indexOf('{');
  if (s < 0) throw new Error('no JSON in the answer');
  let depth = 0; let str = false; let escp = false;
  for (let i = s; i < text.length; i++) {
    const c = text[i];
    if (str) { if (escp) escp = false; else if (c === '\\') escp = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) return JSON.parse(text.slice(s, i + 1));
  }
  throw new Error('the JSON in the answer is cut off');
}
