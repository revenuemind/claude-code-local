/** Calendar arithmetic for the posting hours. Works in the owner's time zone, wherever the phone or the computer is. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday
/** Posting hours of a normal week: for every weekday, the times that may get a video. */
export type Hours = Record<`${Weekday}`, string[]>;
export const DEFAULT_HOURS: Hours = { 0: ['12:00', '19:00'], 1: ['12:00', '19:00'], 2: ['12:00', '19:00'], 3: ['12:00', '19:00'], 4: ['12:00', '19:00'], 5: ['11:00'], 6: ['20:30'] };
export interface Slot { at: string; day: string; time: string; taken: boolean }

const parts = (d: Date, tz: string) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map((p) => [p.type, p.value])) as Record<string, string>;
export const dayOf = (d: Date | string | number, tz: string) => { const p = parts(new Date(d), tz); return `${p.year}-${p.month}-${p.day}`; };
export const timeOf = (d: Date | string | number, tz: string) => { const p = parts(new Date(d), tz); return `${p.hour}:${p.minute}`; };
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay() as Weekday;

/** The moment a clock in that zone shows this day and time. An hour that a clock change skips becomes the next one. */
export function moment(day: string, time: string, tz: string): Date {
  const want = Date.parse(`${day}T${time}:00Z`); let t = want;
  for (let i = 0; i < 3; i++) { const seen = Date.parse(`${dayOf(t, tz)}T${timeOf(t, tz)}:00Z`); if (seen === want) break; t += want - seen; }
  return new Date(t);
}

/** Six weeks that hold the month, each starting on Sunday. */
export function monthDays(month: string): string[] {
  const first = `${month}-01`; const from = addDays(first, -weekday(first));
  const all = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  return all[35].slice(0, 7) === month ? all : all.slice(0, 35);
}
export const addMonths = (month: string, n: number) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 15)).toISOString().slice(0, 7); };

/** The posting hours of some days, with the ones that already have a video marked. */
export function slotsOf(days: string[], hours: Hours, busy: Array<string | Date>, tz: string, now = Date.now()): Slot[] {
  const taken = new Set(busy.map((b) => Math.floor(new Date(b).getTime() / 60_000)));
  return days.flatMap((day) => [...new Set(hours[`${weekday(day)}`] ?? [])].sort().map((time) => { const at = moment(day, time, tz); return { at: at.toISOString(), day, time, taken: taken.has(Math.floor(at.getTime() / 60_000)) }; })).filter((s) => Date.parse(s.at) > now + 5 * 60_000);
}

/** Free posting hours for several videos, in order. perDay limits how many of them land on one day, counting what is already there. */
export function spread(count: number, o: { hours: Hours; busy: Array<string | Date>; tz: string; perDay?: number; from?: string; now?: number }): string[] {
  const now = o.now ?? Date.now(); const out: string[] = []; const perDay = o.perDay ?? 99;
  const used = new Map<string, number>(); for (const b of o.busy) { const d = dayOf(b, o.tz); used.set(d, (used.get(d) ?? 0) + 1); }
  let day = o.from && o.from > dayOf(now, o.tz) ? o.from : dayOf(now, o.tz);
  for (let i = 0; i < 730 && out.length < count; i++, day = addDays(day, 1)) {
    for (const s of slotsOf([day], o.hours, o.busy, o.tz, now)) {
      if (s.taken || out.length >= count || (used.get(day) ?? 0) >= perDay) continue;
      out.push(s.at); used.set(day, (used.get(day) ?? 0) + 1);
    }
  }
  return out;
}
