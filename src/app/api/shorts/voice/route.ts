import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { getSettings, settingsSchema } from '@/lib/rm/settings';
import { sample, voiceInstalled, VOICES } from '@/lib/rm/voice';
import { api } from '@/lib/server/api';
import { assertCan, badRequest } from '@/lib/services/context';

export const GET = api(async ({ actor }) => { assertCan(actor, 'project.read'); return { installed: voiceInstalled(), voices: VOICES }; });

const pick = settingsSchema.pick({ voiceEngine: true, voiceName: true, voiceSpeed: true, voiceServer: true, serverVoice: true });
let line: Promise<unknown> = Promise.resolve(); // one reading at a time, the model is large
/** One sentence in the chosen voice, before it is saved. */
export const POST = api(async ({ db, actor, body }) => {
  assertCan(actor, 'engine.manage');
  const b = pick.partial().extend({ language: z.enum(['he', 'en']).default('he') }).parse(body); const settings = pick.parse({ ...(await getSettings(db, actor.orgId)), ...b });
  if (settings.voiceEngine === 'blue' && !voiceInstalled()) throw badRequest('The voice is not installed');
  const she = settings.voiceEngine === 'blue' && VOICES[settings.voiceName] === 'f';
  const text = b.language === 'en' ? 'Hi, this is how I sound when I tell people about your business.' : `היי, ככה אני ${she ? 'נשמעת' : 'נשמע'} כשאני ${she ? 'מספרת' : 'מספר'} על העסק שלך.`;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-voice-'));
  const mine = line.then(() => sample(text, { settings, language: b.language, work })); line = mine.catch(() => {});
  try { return { audio: `data:audio/wav;base64,${(await mine).toString('base64')}` }; } catch (e) { throw badRequest(`voice: ${(e as Error).message.slice(0, 400)}`); } finally { fs.rmSync(work, { recursive: true, force: true }); }
});
