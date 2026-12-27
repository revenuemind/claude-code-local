'use client';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { cx, Field, useToast } from '@/components/ui';
import { apiFetch } from '@/lib/client/api';
import type { backupView } from '@/lib/rm/backup';
import type { notifyView } from '@/lib/rm/notify';
import { Busy } from './lib';

type NotifyData = Awaited<ReturnType<typeof notifyView>> & { qr: string };
type BackupData = Awaited<ReturnType<typeof backupView>>;

const he = {
  notify: {
    title: 'התראה לטלפון', what: 'הודעה אחת כשסרטון מחכה לאישור או כשפרסום מחכה שתעלה אותו, מכל הלקוחות יחד.', on: 'לשלוח התראות',
    steps: ['מתקינים בטלפון את ntfy, אפליקציה חינמית בלי הרשמה.', 'באנדרואיד: סורקים את הקוד. באייפון: לוחצים באפליקציה על פלוס ומקלידים את השם.', 'לוחצים כאן על "לשלוח הודעת ניסיון".'],
    name: 'השם הסודי', copy: 'להעתיק', copied: 'הועתק', secret: 'מי שיודע את השם רואה את ההתראות. לכן כתוב בהן רק כמה סרטונים מחכים, בלי נושאים ובלי שמות לקוחות. ההודעות עוברות דרך השרת של ntfy.',
    hours: 'שעות', until: 'עד', test: 'לשלוח הודעת ניסיון', sent: 'ההודעה נשלחה. היא אמורה להופיע בטלפון.', last: 'ההתראה האחרונה', own: 'שרת משלך', server: 'כתובת השרת', save: 'לשמור', failed: 'ההתראה האחרונה לא נשלחה. מנסים שוב לבד.', err: 'ההודעה לא נשלחה. אין חיבור לשרת ההתראות.', bad: 'הכתובת צריכה להתחיל ב-https והשעות צריכות להיות לפי הסדר.',
  },
  backup: {
    title: 'גיבוי אוטומטי', what: 'פעם ביום נשמר עותק של כל מה שהסטודיו יודע: סרטונים, תסריטים, לקוחות, יומן והגדרות.', on: 'לגבות כל יום', last: 'הגיבוי האחרון', none: 'עוד אין גיבוי. הראשון נוצר כמה דקות אחרי שהסטודיו נפתח.', now: 'לגבות עכשיו', done: 'הגיבוי מוכן', files: '{n} גיבויים שמורים, האחרון {mb} MB',
    folder: 'תיקייה נוספת, בכונן אחר', folderHelp: 'לשם מועתקים גם קובצי הסרטונים. כדאי לבחור כונן אחר או תיקייה של Google Drive, כי גיבוי באותו כונן לא עוזר אם הכונן מתקלקל. כדי להפסיק, מוחקים את הכתובת.', save: 'לשמור', copied: '{n} קבצים חדשים הועתקו לתיקייה הנוספת',
    disk: 'אין מספיק מקום פנוי, ולכן לא נוצר גיבוי.', missing: 'התיקייה הנוספת לא נמצאת. אולי הכונן לא מחובר. הגיבוי במחשב עצמו נשמר.', full: 'בתיקייה הנוספת אין מקום לכל הסרטונים.', other: 'הגיבוי האחרון נכשל. מנסים שוב בעוד שעה.',
    e: { 'full path': 'צריך כתובת מלאה, למשל D:\\Studio backup.', 'same folder': 'צריך תיקייה מחוץ לתיקייה של הסטודיו.', folder: 'אי אפשר לכתוב לתיקייה הזאת.' } as Record<string, string>,
  },
};
const en: typeof he = {
  notify: {
    title: 'Notice on the phone', what: 'One message when videos wait for a yes, or when a post waits for you to upload it, for all clients together.', on: 'Send notices',
    steps: ['Install ntfy on the phone, a free app with no sign-up.', 'Android: scan the code. iPhone: press plus in the app and type the name.', 'Press "Send a test" here.'],
    name: 'The secret name', copy: 'Copy', copied: 'Copied', secret: 'Whoever knows the name sees the notices, so they say only how many videos wait, with no topics and no client names. The messages pass through the ntfy server.',
    hours: 'Hours', until: 'to', test: 'Send a test', sent: 'Sent. It should show on the phone.', last: 'Last notice', own: 'Your own server', server: 'Server address', save: 'Save', failed: 'The last notice was not sent. It is tried again by itself.', err: 'Not sent. The notice server cannot be reached.', bad: 'The address has to start with https and the hours have to be in order.',
  },
  backup: {
    title: 'Automatic backup', what: 'Once a day a copy of everything the studio knows is kept: videos, scripts, clients, calendar and settings.', on: 'Back up every day', last: 'Last backup', none: 'No backup yet. The first is made a few minutes after the studio opens.', now: 'Back up now', done: 'The backup is ready', files: '{n} backups kept, the last is {mb} MB',
    folder: 'Another folder, on another drive', folderHelp: 'The video files are copied there too. Choose another drive or a Google Drive folder, because a backup on the same drive does not help when the drive breaks. Clear the address to stop.', save: 'Save', copied: '{n} new files were copied to the other folder',
    disk: 'There is not enough free space, so no backup was made.', missing: 'The other folder was not found. Maybe the drive is not connected. The backup on this computer was kept.', full: 'The other folder has no room for all the videos.', other: 'The last backup failed. It is tried again in an hour.',
    e: { 'full path': 'A full address is needed, for example D:\\Studio backup.', 'same folder': 'The folder has to be outside the studio folder.', folder: 'This folder cannot be written to.' },
  },
};
const useT = () => { const { locale } = useI18n(); return { t: locale === 'he' ? he : en, when: (v: string) => new Intl.DateTimeFormat(locale === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(v)) }; };
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

function Toggle({ on, label, busy, onChange }: { on: boolean; label: string; busy: boolean; onChange: (v: boolean) => void }) {
  return <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold"><span>{label}</span><input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-[var(--color-accent)]" checked={on} disabled={busy} onChange={(e) => onChange(e.target.checked)} /></label>;
}

export function NotifyCard() {
  const { t: all, when } = useT(); const t = all.notify; const toast = useToast(); const [v, setV] = useState<NotifyData | null>(null); const [busy, setBusy] = useState(''); const [server, setServer] = useState('');
  const take = (x: NotifyData) => { setV(x); setServer(x.settings.server); };
  useEffect(() => { apiFetch<NotifyData>('/api/studio/notify').then(take).catch(() => {}); }, []);
  if (!v) return null;
  const run = async (key: string, fn: () => Promise<NotifyData>, ok: string | null, bad: string) => { setBusy(key); try { take(await fn()); if (ok) toast('ok', ok); } catch { toast('error', bad); } finally { setBusy(''); } };
  const save = (body: object, key = 'save') => run(key, () => apiFetch<NotifyData>('/api/studio/notify', { method: 'PUT', body }), null, t.bad); const s = v.settings;
  return (
    <section className="card p-5" id="notify" data-testid="notify"><h2 className="font-display font-bold">{t.title}</h2><p className="mt-1.5 text-sm leading-relaxed text-ink-2">{t.what}</p>
      <Toggle on={s.on} label={t.on} busy={!!busy} onChange={(on) => save({ on }, 'on')} />
      {s.on && <div className="mt-3 space-y-4 border-t border-line pt-4">
        <ol className="list-decimal space-y-1.5 ps-5 text-sm leading-relaxed text-ink-2">{t.steps.map((x) => <li key={x}>{x}</li>)}</ol>
        <div className="mx-auto w-40 rounded-xl bg-white p-1.5 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: v.qr }} />
        <div><span className="label">{t.name}</span><div className="flex items-center gap-2"><code dir="ltr" className="min-w-0 flex-1 break-all rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs" data-testid="topic">{s.topic}</code><button type="button" className="btn btn-soft btn-sm min-h-10" onClick={() => { void navigator.clipboard?.writeText(s.topic).then(() => toast('ok', t.copied), () => {}); }}>{t.copy}</button></div></div>
        <p className="text-xs leading-relaxed text-mute">{t.secret}</p>
        <button type="button" className="btn btn-primary w-full" disabled={!!busy} onClick={() => run('test', () => apiFetch<NotifyData>('/api/studio/notify', { body: {} }), t.sent, t.err)}><Busy on={busy === 'test'}>{t.test}</Busy></button>
        <div><span className="label">{t.hours}</span><div className="flex items-center gap-2 text-sm">{(['from', 'to'] as const).map((k, i) => <span key={`${k}${s[k]}`} className="contents">{i > 0 && <span className="text-mute">{t.until}</span>}<input type="time" className="field min-w-0 flex-1" aria-label={k === 'from' ? t.hours : t.until} defaultValue={s[k]} disabled={!!busy} onBlur={(e) => { if (e.target.value && e.target.value !== s[k]) void save({ [k]: e.target.value }); }} /></span>)}</div></div>
        <details><summary className="min-h-9 cursor-pointer text-xs text-mute">{t.own}</summary><form className="mt-2 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void save({ server }); }}><label className="min-w-0 flex-1"><span className="label">{t.server}</span><input className="field" dir="ltr" value={server} onChange={(e) => setServer(e.target.value)} /></label><button className="btn btn-soft" disabled={!!busy || server === s.server}>{t.save}</button></form></details>
        {v.error ? <p className="text-xs text-warn">{t.failed}</p> : v.at && <p className="text-xs text-mute">{t.last}: {when(v.at)}</p>}
      </div>}
    </section>
  );
}

export function BackupCard() {
  const { t: all, when } = useT(); const t = all.backup; const toast = useToast(); const [v, setV] = useState<BackupData | null>(null); const [busy, setBusy] = useState(''); const [folder, setFolder] = useState('');
  const take = (x: BackupData) => { setV(x); setFolder(x.settings.folder); return x; };
  useEffect(() => { apiFetch<BackupData>('/api/studio/backup').then(take).catch(() => {}); }, []);
  if (!v) return null;
  const why = (e: string) => (e === 'disk' ? t.disk : e === 'folder' ? t.missing : t.other);
  const run = async (key: string, fn: () => Promise<BackupData>, ok?: (x: BackupData) => string | null) => { setBusy(key); try { const x = take(await fn()); if (x.error && key === 'now') toast('error', why(x.error)); else { const m = ok?.(x); if (m) toast('ok', m); } } catch (e) { toast('error', t.e[(e as Error).message.replace('backup: ', '')] ?? t.other); } finally { setBusy(''); } };
  const save = (body: object, key: string) => run(key, () => apiFetch<BackupData>('/api/studio/backup', { method: 'PUT', body }));
  return (
    <section className="card p-5" id="backup" data-testid="backup"><h2 className="font-display font-bold">{t.title}</h2><p className="mt-1.5 text-sm leading-relaxed text-ink-2">{t.what}</p>
      <Toggle on={v.settings.on} label={t.on} busy={!!busy} onChange={(on) => save({ on }, 'on')} />
      <div className="mt-2 text-sm">{v.at ? <p><span className="text-mute">{t.last}:</span> <span data-testid="backup-at">{when(v.at)}</span></p> : <p className="text-mute">{t.none}</p>}
        {v.files.length > 0 && <p className="mt-0.5 text-xs text-mute">{fill(t.files, { n: v.files.length, mb: v.files[0].mb })}</p>}{v.settings.folder && v.copied > 0 && <p className="mt-0.5 text-xs text-mute">{fill(t.copied, { n: v.copied })}</p>}
        {(v.error || v.full) && <p className={cx('mt-1.5 text-xs text-warn')}>{v.error ? why(v.error) : t.full}</p>}</div>
      <button type="button" className="btn btn-soft mt-3 w-full" disabled={!!busy} onClick={() => run('now', () => apiFetch<BackupData>('/api/studio/backup', { body: {} }), () => t.done)}><Busy on={busy === 'now'}>{t.now}</Busy></button>
      <form className="mt-4 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); void save({ folder }, 'folder'); }}><Field label={t.folder} hint={t.folderHelp}><input className="field" dir="ltr" placeholder="D:\Studio backup" maxLength={400} value={folder} onChange={(e) => setFolder(e.target.value)} /></Field>{folder.trim() !== v.settings.folder && <button className="btn btn-primary mt-2" disabled={!!busy}><Busy on={busy === 'folder'}>{t.save}</Busy></button>}</form>
    </section>
  );
}
