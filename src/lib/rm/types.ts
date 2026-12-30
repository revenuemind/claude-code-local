/**
 * RM shorts: the script format. One JSON document describes a whole 9:16 short:
 * narration, on-screen heading and one data-driven visual per scene. Claude (or
 * the offline writer) fills it; the template turns it into HyperFrames HTML.
 * Over-long strings are cut to the length the layout can hold, so a verbose
 * answer can never break a render.
 */
import { z } from 'zod';

const cut = (max: number) => z.string().trim().transform((s) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`));
const tone = z.enum(['neutral', 'accent', 'good', 'bad', 'warn']).catch('neutral');
const icon = z.string().trim().max(40).catch('sparkles');
/** Word or short phrase from the scene's narration; the element appears when it is spoken. */
const cue = z.string().trim().max(60).optional();
const few = <T extends z.ZodType>(item: T, min: number, max: number) => z.array(item).min(min).transform((a) => a.slice(0, max));

export const visualSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('terminal'), title: cut(28).default('terminal'), icon: icon.optional(), lines: few(z.object({ text: cut(44), tone, cue }), 1, 6), progress: z.boolean().default(false) }),
  z.object({ type: z.literal('counter'), icon: icon.optional(), from: z.number().default(0), to: z.number(), prefix: cut(4).default(''), suffix: cut(8).default(''), label: cut(44), tone, note: cut(44).optional(), cue }),
  z.object({ type: z.literal('cards'), items: few(z.object({ icon, title: cut(22), text: cut(40).optional(), tone, cue }), 2, 4) }),
  z.object({ type: z.literal('checklist'), title: cut(34).optional(), items: few(z.object({ text: cut(38), ok: z.boolean().default(true), cue }), 2, 5) }),
  z.object({ type: z.literal('flow'), nodes: few(z.object({ icon, label: cut(16), tone, cue }), 2, 4), note: cut(44).optional() }),
  z.object({ type: z.literal('compare'), before: z.object({ title: cut(18), items: few(cut(26), 1, 4) }), after: z.object({ title: cut(18), items: few(cut(26), 1, 4) }), cue }),
  z.object({ type: z.literal('chat'), name: cut(24), icon: icon.default('message-circle'), messages: few(z.object({ from: z.enum(['them', 'us']), text: cut(60), cue }), 1, 4) }),
  z.object({ type: z.literal('call'), name: cut(24), status: cut(28), state: z.enum(['ringing', 'missed', 'answered']).catch('ringing'), transcript: z.array(cut(48)).default([]).transform((a) => a.slice(0, 2)) }),
  z.object({ type: z.literal('stamp'), icon, label: cut(26).optional(), text: cut(14), tone, cue }),
  z.object({ type: z.literal('quote'), text: cut(70), highlight: cut(24).optional() }),
  z.object({ type: z.literal('burst'), center: icon, icons: few(icon, 4, 8), query: cut(34).optional(), fail: z.boolean().default(false) }),
  z.object({ type: z.literal('chart'), unit: cut(6).default(''), bars: few(z.object({ label: cut(14), value: z.number(), tone, cue }), 2, 5), title: cut(34).optional() }),
  z.object({ type: z.literal('choice'), question: cut(36), a: cut(14), b: cut(14), hint: cut(40) }),
  z.object({ type: z.literal('cta'), line: cut(40), word: cut(14).optional(), button: cut(26), icon: icon.default('message-circle') }),
  z.object({ type: z.literal('media'), assetId: z.string().max(80), caption: cut(40).optional() }),
  // Many small things that move together: into one place, out of a box, or partly lost on the way.
  z.object({ type: z.literal('swarm'), mode: z.enum(['gather', 'escape', 'lose']).catch('gather'), icon, count: z.number(), prefix: cut(4).default(''), suffix: cut(8).default(''), label: cut(40), tone, cue }),
  z.object({ type: z.literal('stream'), from: z.object({ icon, label: cut(16) }), to: z.object({ icon, label: cut(16) }), count: z.number().optional(), label: cut(40).optional(), tone, /** A verdict: what was sent is stopped at the target. */ block: cut(12).optional(), cue }),
  z.object({ type: z.literal('feed'), title: cut(28), icon: icon.default('message-square'), items: few(z.object({ text: cut(38), tone, cue }), 2, 5), total: z.number().optional(), label: cut(36).optional() }),
  z.object({ type: z.literal('gift'), title: cut(40), word: cut(14), items: z.array(cut(32)).default([]).transform((a) => a.slice(0, 3)), line: cut(44).default(''), icon: icon.default('gift') }),
]);
export type Visual = z.infer<typeof visualSchema>;
export type VisualType = Visual['type'];

export const sceneSchema = z.object({
  heading: cut(28),
  narration: z.string().trim().min(1).max(600),
  /** Words of the narration to colour in the captions. */
  emphasis: z.array(z.string().trim().max(40)).default([]).transform((a) => a.slice(0, 8)),
  metric: z.object({ value: cut(12), label: cut(26) }).optional().catch(undefined),
  visual: visualSchema,
});
export type Scene = z.infer<typeof sceneSchema>;

export const postSchema = z.object({
  title: cut(100),
  description: z.string().trim().max(3000).default(''),
  hashtags: z.array(z.string().trim().max(40)).default([]).transform((a) => a.slice(0, 12).map((h) => h.replace(/^#*/, '#').replace(/\s+/g, '_'))),
  xThread: z.array(z.string().trim().max(400)).default([]).transform((a) => a.slice(0, 5)),
  linkedin: z.string().trim().max(3000).default(''),
  /** Texts of their own for the big networks. Empty in scripts from before version 1.5: those get the shared text, fitted. */
  instagram: z.string().trim().max(2200).default(''),
  tiktok: z.string().trim().max(2200).default(''),
  facebook: z.string().trim().max(3000).default(''),
  /** For networks with room for a sentence or two. */
  brief: z.string().trim().max(400).default(''),
});

export const sourceSchema = z.object({ title: z.string().trim().max(200), url: z.string().trim().max(500).refine((u) => /^https?:\/\//.test(u), 'must be http(s)') });

export const scriptSchema = z.object({
  title: cut(80),
  /** Label of the white pill at the top of the frame. */
  category: cut(20),
  scenes: few(sceneSchema, 3, 10),
  post: postSchema,
  sources: z.array(sourceSchema.catch({ title: '', url: 'https://invalid.example' })).default([]).transform((a) => a.filter((s) => s.title && !s.url.includes('invalid.example')).slice(0, 8)),
  /** What the writer could not verify and the owner should look at. */
  warnings: z.array(z.string().trim().max(300)).default([]).transform((a) => a.slice(0, 6)),
});
export type Script = z.infer<typeof scriptSchema>;

export interface Word { text: string; start: number; end: number } // ms

export interface SceneTiming { start: number; end: number; words: Word[] }
export interface Timing {
  source: 'whisper' | 'provider' | 'pauses' | 'estimate';
  /** Share of script words that were heard in the recording (whisper only). */
  match?: number;
  durationMs: number;
  scenes: SceneTiming[];
}

export const TEMPLATES = ['tech-story', 'tech-story-avatar', 'depth-story', 'depth-avatar'] as const;
export type TemplateId = (typeof TEMPLATES)[number];
/** Two styles, each with and without a presenter in the lower half. */
export const STYLES = ['classic', 'depth'] as const;
export type StyleId = (typeof STYLES)[number];
export const styleOf = (t: string): StyleId => (t.startsWith('depth-') ? 'depth' : 'classic');
export const templateFor = (style: StyleId, presenter: boolean): TemplateId => (style === 'depth' ? (presenter ? 'depth-avatar' : 'depth-story') : presenter ? 'tech-story-avatar' : 'tech-story');
export const VOICE_MODES = ['auto', 'recording', 'elevenlabs', 'none'] as const;
export type VoiceMode = (typeof VOICE_MODES)[number];
export const STATUSES = ['writing', 'script_review', 'needs_voice', 'needs_cost', 'building', 'review', 'approved', 'canceled', 'failed'] as const;
export type ShortStatus = (typeof STATUSES)[number];

export interface QaCheck { id: string; ok: boolean; level: 'error' | 'warn'; detail?: string }
export interface Quote { kind: 'voice' | 'avatar'; provider: string; amount: number; unit: 'chars' | 'credits'; detail: string; status: 'pending' | 'approved' | 'declined' | 'used'; at: string }

export const wordsOf = (s: string) => s.split(/\s+/).filter(Boolean);
export const narrationOf = (s: Script) => s.scenes.map((x) => x.narration).join(' ');
