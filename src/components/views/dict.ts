/** Texts of the numbers screen. */
import type { Locale } from '@/lib/i18n/config';

const he = {
  title: 'צפיות', sub: 'כמה אנשים ראו כל סרטון, בכל רשת. רק מספרים שהרשת נתנה או שאתה הקלדת.',
  empty: { title: 'עוד אין צפיות להראות', body: 'המספרים יתחילו להופיע כאן אחרי שסרטון עולה לרשת. עד אז המסך ריק, כי לא ממציאים מספרים.', nets: 'חשבון מחובר', netsNo: 'אין עדיין חשבון מחובר', netsYes: 'מחוברים: {n}', live: 'הפרסום דולק', liveNo: 'הפרסום כבוי', posted: 'סרטון שעלה', postedNo: 'עוד לא עלה סרטון', toNets: 'לחבר רשתות', toCal: 'ליומן הפרסום' },
  give: { title: 'מה מגיע לבד, ומה מקלידים', network: 'מתעדכן לבד, חינם', paid: 'בלחיצה שלך, כ-$0.005 לכל פוסט', likes: 'רק לייקים. הרשת לא מראה צפיות', hand: 'מקלידים את המספר מתוך האפליקציה', note: 'גם רשת שמתעדכנת לבד צריכה חשבון מחובר. בלי חיבור מקלידים את המספר.' },
  total: 'צפיות בסך הכול', week: 'ב-7 הימים האחרונים', counted: 'יש מספר ל-{a} מתוך {b} סרטונים', none: 'אין מספר', noTotal: 'עוד אין מספרים', noWeek: 'עוד אין שבוע של נתונים',
  nets: 'לפי רשת', posts: '{n} סרטונים', videos: 'לפי סרטון', more: 'עוד {n} סרטונים', video: 'סרטון', likes: '{n} לייקים', comments: '{n} תגובות', shares: '{n} שיתופים', hand: 'הוקלד ביד', type: 'להקליד צפיות', number: 'מספר הצפיות ב-{n}', save: 'לשמור', see: 'לראות את הפוסט', second: 'פתיחה שנייה', details: 'פירוט לפי רשת', wait: 'עוד לא התקבל מספר',
  top: 'מה עבד השבוע', topNone: 'השבוע עוד לא נוספו צפיות.', hours: 'שעות שעובדות', hoursHelp: 'כמה כל שעה מעל או מתחת לסרטון הרגיל שלך, באותה רשת.', hoursNeed: 'צריך עוד {n} סרטונים עם מספרים, בני יומיים לפחות, כדי להשוות שעות.', hoursSame: 'כל הסרטונים עלו באותה שעה, אז אין מה להשוות.', of: '{n} סרטונים',
  openings: { title: 'איזו פתיחה עובדת יותר', first: 'פתיחה רגילה', second: 'פתיחה שנייה', need: 'משווים אחרי {n} סרטונים מכל סוג. עד עכשיו: {a} רגילה, {b} שנייה.', times: 'פי {n} מהרגיל שלך', win: '{w} מביאה יותר צפיות.', tie: 'ההבדל קטן מדי כדי לבחור.', which: 'באיזו פתיחה סרטון חדש עולה', turns: 'לסירוגין', always1: 'תמיד רגילה', always2: 'תמיד שנייה', saved: 'נשמר' },
  refresh: 'לבדוק עכשיו', last: 'נבדק {t}', every: 'המחשב בודק לבד כל כמה שעות.', paidGo: 'לבדוק את X, כ-${n}', paidHelp: 'X גובה על קריאה של נתונים. בודקים רק בלחיצה שלך.',
  errors: { expired: 'החיבור ל-{n} פג. מתחברים שוב במסך הרשתות.', scope: '{n} לא נותנת מספרים בחיבור הזה. מתחברים שוב ומאשרים גם צפייה בנתונים.', failed: '{n} לא ענתה. ננסה שוב בעוד כמה שעות.' } as Record<string, string>,
};
export type ViewsDict = typeof he;
const en: ViewsDict = {
  title: 'Views', sub: 'How many people saw each video on each network. Only numbers the network gave or you typed.',
  empty: { title: 'No views to show yet', body: 'Numbers start to appear here after a video goes out. Until then this screen stays empty, because no number is made up.', nets: 'Connected account', netsNo: 'No account is connected yet', netsYes: 'Connected: {n}', live: 'Posting is on', liveNo: 'Posting is off', posted: 'A posted video', postedNo: 'No video has gone out yet', toNets: 'Connect networks', toCal: 'To the calendar' },
  give: { title: 'What arrives by itself, and what you type', network: 'Updates by itself, free', paid: 'When you press, about $0.005 a post', likes: 'Likes only. The network does not show views', hand: 'You type the number from the app', note: 'A network that updates by itself also needs a connected account. Without one you type the number.' },
  total: 'Views in total', week: 'In the last 7 days', counted: '{a} of {b} videos have a number', none: 'No number', noTotal: 'No numbers yet', noWeek: 'Not a week of data yet',
  nets: 'By network', posts: '{n} videos', videos: 'By video', more: '{n} more videos', video: 'Video', likes: '{n} likes', comments: '{n} comments', shares: '{n} shares', hand: 'Typed by hand', type: 'Type views', number: 'Views on {n}', save: 'Save', see: 'See the post', second: 'Second opening', details: 'Details by network', wait: 'No number yet',
  top: 'What worked this week', topNone: 'No views were added this week yet.', hours: 'Hours that work', hoursHelp: 'How far each hour is above or below your usual video on the same network.', hoursNeed: '{n} more videos with numbers, at least two days old, are needed to compare hours.', hoursSame: 'All videos went out at the same hour, so there is nothing to compare.', of: '{n} videos',
  openings: { title: 'Which opening works better', first: 'Regular opening', second: 'Second opening', need: 'Compared after {n} videos of each kind. So far: {a} regular, {b} second.', times: '{n} times your usual', win: '{w} brings more views.', tie: 'The difference is too small to choose.', which: 'The opening a new video goes out with', turns: 'In turns', always1: 'Always regular', always2: 'Always second', saved: 'Saved' },
  refresh: 'Check now', last: 'Checked {t}', every: 'The computer checks by itself every few hours.', paidGo: 'Check X, about ${n}', paidHelp: 'X charges for reading numbers. It is checked only when you press.',
  errors: { expired: 'The connection to {n} ended. Connect again on the networks screen.', scope: '{n} gives no numbers with this connection. Connect again and allow it to read them.', failed: '{n} did not answer. It is tried again in a few hours.' },
};
export const viewsDict = (l: Locale): ViewsDict => (l === 'he' ? he : en);
