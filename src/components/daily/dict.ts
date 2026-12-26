import type { Locale } from '@/lib/i18n/config';

const he = {
  title: 'סרטונים יומיים', sub: 'כל בוקר מחכים כאן סרטונים מוכנים. שום דבר לא עולה בלי אישור שלך.', on: 'פועל', off: 'כבוי',
  next: 'ההכנה הבאה: {d} ב-{t}', noNext: 'ההכנה היומית כבויה.', now: 'להכין עכשיו', stop: 'לעצור אחרי הסרטון הזה',
  choosing: 'בוחר נושאים להיום', making: 'מכין סרטון {a} מתוך {b}', wait: 'מחכים לך', none: 'אין סרטונים שמחכים לך.', noneHelp: 'הסרטונים הבאים יופיעו כאן כשיהיו מוכנים. אפשר גם להכין עכשיו.',
  note: { enough: 'לא הכנתי עוד, כי יש סרטונים שעוד לא ראית. כשתעבור עליהם, ההכנה ממשיכה.', disk: 'אין מספיק מקום במחשב. צריך לפחות 1.5GB פנויים, ואז זה ממשיך לבד.', claude_missing: 'Claude Code לא מותקן במחשב הזה, והוא זה שכותב את התסריטים.', claude_signed_out: 'צריך להיכנס מחדש ל-Claude במחשב. אחרי הכניסה לוחצים על "להמשיך".', claude_limit: 'הגעת למגבלת השימוש של Claude. אבדוק שוב בעוד שעה ואמשיך לבד.', claude_failed: 'בחירת הנושאים לא הצליחה הפעם.' } as Record<string, string>,
  goOn: 'להמשיך', why: 'למה היום', yours: 'הנושא שלך', check: 'לבדוק לפני אישור', said: 'מה נאמר בסרטון', sources: 'מקורות', noSources: 'בלי נתונים ממקורות חיצוניים.',
  approve: 'לאשר ולתזמן', at: 'ל{d}', other: 'פרטי פרסום', fix: 'לתקן', no: 'לא בשבילי', noTitle: 'למה לא? זה עוזר לבחור טוב יותר מחר.', reasons: { topic: 'הנושא לא מתאים', said: 'כבר אמרתי את זה', boring: 'משעמם', wrong: 'לא מדויק', other: 'סתם לא' } as Record<string, string>,
  record: 'להקליט', recordHelp: 'התסריט מוכן ומחכה לקול שלך.', failed: 'הסרטון נעצר', look: 'לראות מה קרה', approved: 'אושר היום', noSlot: 'אין שעה פנויה ביומן', noNet: 'עוד לא נבחרו רשתות', building: 'בהכנה',
  ideas: 'הנושאים שלך', ideasHelp: 'שורה לכל נושא. הם נכנסים לפי הסדר, ומה שחסר Claude משלים לפי העסק שלך ומה שאישרת.', ideasPh: 'למשל: חמש שאלות לפני שבוחרים סוכן קולי', add: 'להוסיף', remove: 'להוריד',
  set: 'איך מכינים', count: 'כמה סרטונים ביום', at2: 'מתחילים להכין בשעה', atHelp: 'אם המחשב כבוי, מתחילים ברגע שהוא נדלק. סרטון אחד בכל פעם.', days: 'באילו ימים', dayNames: ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'], len: 'אורך', sec: 'שניות', voice: 'קול', voices: { none: 'בלי קול: סרטון גמור עם מוזיקה וכתוביות', recording: 'הקול שלי: תסריט מוכן שמחכה להקלטה' } as Record<string, string>, music: 'מוזיקה', saved: 'נשמר', plan: 'הכתיבה עובדת על מנוי Claude שלך. בלי קרדיטים.',
  home: '{n} סרטונים יומיים מחכים לך', homeOne: 'סרטון יומי אחד מחכה לך', nav: 'סרטונים יומיים', navShort: 'יומיים', addVoice: 'להוסיף את הקול שלי',
};
export type DailyDict = typeof he;
const en: DailyDict = {
  title: 'Daily videos', sub: 'Finished videos wait here every morning. Nothing goes out without your approval.', on: 'On', off: 'Off',
  next: 'Next: {d} at {t}', noNext: 'Daily videos are off.', now: 'Make them now', stop: 'Stop after this video',
  choosing: "Choosing today's topics", making: 'Making video {a} of {b}', wait: 'Waiting for you', none: 'Nothing is waiting for you.', noneHelp: 'The next videos show up here when they are ready. You can also make them now.',
  note: { enough: 'No more were made, because there are videos you have not looked at yet.', disk: 'Not enough space on the computer. It needs 1.5 GB free and then goes on by itself.', claude_missing: 'Claude Code is not installed on this computer, and it writes the scripts.', claude_signed_out: 'Claude needs a new sign-in on the computer. After that press "Go on".', claude_limit: 'The usage limit of Claude was reached. It is checked again every hour.', claude_failed: 'Choosing topics did not work this time.' },
  goOn: 'Go on', why: 'Why today', yours: 'Your topic', check: 'Check before approving', said: 'What the video says', sources: 'Sources', noSources: 'No figures from outside sources.',
  approve: 'Approve and schedule', at: 'for {d}', other: 'Details', fix: 'Fix', no: 'Not for me', noTitle: 'Why not? It helps to choose better tomorrow.', reasons: { topic: 'Topic does not fit', said: 'Already said it', boring: 'Boring', wrong: 'Not accurate', other: 'Just no' },
  record: 'Record', recordHelp: 'The script is ready and waits for your voice.', failed: 'The video stopped', look: 'See what happened', approved: 'Approved today', noSlot: 'No free time in the calendar', noNet: 'No networks chosen yet', building: 'In progress',
  ideas: 'Your topics', ideasHelp: 'One topic a line. They are used in order, and Claude fills the rest from your business and what you approved.', ideasPh: 'For example: five questions before choosing a voice agent', add: 'Add', remove: 'Remove',
  set: 'How they are made', count: 'Videos a day', at2: 'Start making at', atHelp: 'If the computer is off, it starts as soon as it is on. One video at a time.', days: 'On which days', dayNames: ['S', 'M', 'T', 'W', 'T', 'F', 'S'], len: 'Length', sec: 'seconds', voice: 'Voice', voices: { none: 'No voice: a finished video with music and captions', recording: 'My voice: a ready script waits for my recording' }, music: 'Music', saved: 'Saved', plan: 'Writing uses your Claude plan. No credits.',
  home: '{n} daily videos are waiting for you', homeOne: 'One daily video is waiting for you', nav: 'Daily videos', navShort: 'Daily', addVoice: 'Add my voice',
};
export const dailyDict = (l: Locale): DailyDict => (l === 'he' ? he : en);
