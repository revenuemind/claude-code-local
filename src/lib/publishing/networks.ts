/**
 * The networks the studio can send a finished video to. Shared by the server and the screens.
 * how: 'api' = the studio posts by itself once an account is connected.
 *      'self' = there is no open way to post a video from this computer, so the studio prepares
 *               the file and the text, says when it is time, and the owner posts it.
 * An 'api' network without an account works like a 'self' one.
 * Facts were read in the networks' official documentation on 26 December 2026.
 */
export const NETWORK_IDS = ['youtube', 'instagram', 'facebook', 'tiktok', 'linkedin', 'x', 'telegram', 'bluesky', 'vimeo', 'dailymotion', 'threads', 'pinterest', 'whatsapp', 'google-business', 'snapchat', 'reddit', 'rumble', 'medium'] as const;
export type NetworkId = (typeof NETWORK_IDS)[number];
type T = { he: string; en: string };
export interface Network {
  id: NetworkId; name: T; how: 'api' | 'self';
  /** Letters allowed. title 0 = the network has no title. */
  title: number; text: number;
  seconds?: number; minSeconds?: number; mb?: number;
  connect?: 'oauth' | 'fields';
  /** Entered once from the network's developer page (oauth), or the whole connection (fields). */
  fields?: Array<{ key: string; label: T; secret?: boolean }>;
  /** Where the owner creates the connection. */
  console?: string;
  steps?: { he: string[]; en: string[] };
  /** What to know before the first post. */
  note?: T;
  /** Opens the page where a post is made by hand. */
  open: string;
  /** Hashtags that go with the text. More than that looks like spam, or is refused. */
  tags?: number;
  /** Where the number of views comes from: the network tells it (network), tells it for money (paid), tells only likes (likes). Left out: the owner types it in. */
  views?: 'network' | 'paid' | 'likes';
}
const APP = [{ key: 'clientId', label: { he: 'מזהה האפליקציה (Client ID)', en: 'Client ID' } }, { key: 'clientSecret', label: { he: 'סוד האפליקציה (Client secret)', en: 'Client secret' }, secret: true }];

export const NETWORKS: Network[] = [
  { id: 'youtube', tags: 5, views: 'network', name: { he: 'YouTube', en: 'YouTube' }, how: 'api', title: 100, text: 5000, connect: 'oauth', fields: APP, console: 'https://console.cloud.google.com/apis/credentials', open: 'https://www.youtube.com/upload',
    steps: { he: ['פותחים פרויקט ב-Google Cloud ומפעילים בו YouTube Data API v3.', 'במסך ההסכמה (OAuth consent) בוחרים External ומעבירים ל-In production. במצב Testing החיבור מתנתק כל 7 ימים.', 'יוצרים OAuth client מסוג Web application ומדביקים בו את כתובת החזרה שכאן.', 'מעתיקים לכאן את שני הקודים ולוחצים על חיבור.'], en: ['Open a Google Cloud project and turn on YouTube Data API v3.', 'On the OAuth consent screen choose External and move it to In production. In Testing the connection ends every 7 days.', 'Create an OAuth client of type Web application and paste the return address shown here.', 'Copy both codes here and press connect.'] },
    note: { he: 'סרטון אנכי עד 3 דקות עולה כשורט. גוגל תציג אזהרה שהאפליקציה לא מאומתת, כי היא שלך.', en: 'A vertical video up to 3 minutes becomes a Short. Google warns that the app is not verified, because it is your own.' } },
  { id: 'instagram', tags: 5, views: 'network', name: { he: 'Instagram', en: 'Instagram' }, how: 'api', title: 0, text: 2200, seconds: 900, minSeconds: 3, mb: 300, connect: 'oauth', fields: APP, console: 'https://developers.facebook.com/apps', open: 'https://www.instagram.com/',
    steps: { he: ['החשבון באינסטגרם צריך להיות מקצועי (עסק או יוצר) ומחובר לדף פייסבוק.', 'יוצרים אפליקציה ב-Meta for Developers ומוסיפים לה Facebook Login ו-Instagram.', 'מדביקים בהגדרות Facebook Login את כתובת החזרה שכאן.', 'מעתיקים לכאן את App ID ו-App Secret ולוחצים על חיבור. אותם קודים משמשים גם לפייסבוק.'], en: ['The Instagram account has to be professional and linked to a Facebook Page.', 'Create an app at Meta for Developers and add Facebook Login and Instagram.', 'Paste the return address shown here in the Facebook Login settings.', 'Copy the App ID and App Secret here and press connect. The same codes work for Facebook.'] },
    note: { he: 'לחשבון שלך לא צריך בדיקת אפליקציה של Meta. אחרי הפוסט הראשון כדאי לבדוק מחשבון אחר שרואים אותו.', en: 'Your own account needs no Meta app review. After the first post, check from another account that it is visible.' } },
  { id: 'facebook', tags: 3, views: 'network', name: { he: 'Facebook', en: 'Facebook' }, how: 'api', title: 255, text: 5000, connect: 'oauth', fields: APP, console: 'https://developers.facebook.com/apps', open: 'https://www.facebook.com/',
    steps: { he: ['צריך דף עסקי בפייסבוק שאתה מנהל. לפרופיל אישי אי אפשר לפרסם אוטומטית.', 'משתמשים באותה אפליקציה של Meta כמו באינסטגרם.', 'מדביקים בהגדרות Facebook Login את כתובת החזרה שכאן, ולוחצים על חיבור.'], en: ['You need a Facebook Page that you manage. A personal profile cannot be posted to automatically.', 'Use the same Meta app as for Instagram.', 'Paste the return address shown here in the Facebook Login settings and press connect.'] },
    note: { he: 'כל עוד האפליקציה במצב Development, רק אתה רואה את הפוסטים. מתחברים, ואז מעבירים אותה ל-Live.', en: 'While the app is in Development mode only you see the posts. Connect first, then switch it to Live.' } },
  { id: 'tiktok', tags: 5, name: { he: 'TikTok', en: 'TikTok' }, how: 'api', title: 0, text: 2200, seconds: 600, connect: 'oauth', fields: APP, console: 'https://developers.tiktok.com/apps', open: 'https://www.tiktok.com/upload',
    steps: { he: ['ההמלצה: להשאיר את טיקטוק בלי חיבור. המערכת מכינה הכול ומזכירה, ואתה מעלה.', 'מי שרוצה בכל זאת: יוצרים אפליקציה ב-TikTok for Developers, מסוג Desktop, עם Login Kit ו-Content Posting API.', 'מדביקים את כתובת החזרה שכאן, מעתיקים את שני הקודים ולוחצים על חיבור.'], en: ['Recommended: leave TikTok unconnected. The studio prepares everything and reminds you, and you upload.', 'If you still want to: create an app at TikTok for Developers, type Desktop, with Login Kit and Content Posting API.', 'Paste the return address shown here, copy both codes and press connect.'] },
    note: { he: 'בלי אישור של טיקטוק לאפליקציה, כל מה שעולה אוטומטית נשאר פרטי, ואפליקציה לשימוש אישי בדרך כלל לא מקבלת אישור.', en: 'Until TikTok approves the app, everything posted automatically stays private, and apps for personal use are usually not approved.' } },
  { id: 'linkedin', tags: 3, name: { he: 'LinkedIn', en: 'LinkedIn' }, how: 'api', title: 0, text: 3000, seconds: 1800, minSeconds: 3, mb: 500, connect: 'oauth', fields: APP, console: 'https://www.linkedin.com/developers/apps', open: 'https://www.linkedin.com/feed/',
    steps: { he: ['יוצרים אפליקציה ב-LinkedIn Developers.', 'מוסיפים לה שני מוצרים: Share on LinkedIn, ו-Sign In with LinkedIn using OpenID Connect.', 'מדביקים בלשונית Auth את כתובת החזרה שכאן, מעתיקים את שני הקודים ולוחצים על חיבור.'], en: ['Create an app at LinkedIn Developers.', 'Add two products: Share on LinkedIn, and Sign In with LinkedIn using OpenID Connect.', 'Paste the return address shown here in the Auth tab, copy both codes and press connect.'] },
    note: { he: 'מפרסם בפרופיל האישי. החיבור פג אחרי 60 ימים, והמסך הזה מזכיר לחדש.', en: 'Posts to the personal profile. The connection ends after 60 days, and this screen says when to renew.' } },
  { id: 'x', tags: 1, views: 'paid', name: { he: 'X', en: 'X' }, how: 'api', title: 0, text: 280, seconds: 140, connect: 'oauth', fields: APP, console: 'https://console.x.com/', open: 'https://x.com/compose/post',
    steps: { he: ['פותחים חשבון מפתחים ב-X וטוענים קרדיט. כל פוסט יורד ממנו.', 'יוצרים אפליקציה עם OAuth 2.0 והרשאת כתיבה, ומדביקים בה את כתובת החזרה שכאן.', 'מעתיקים את שני הקודים ולוחצים על חיבור.'], en: ['Open an X developer account and load credit. Every post is taken from it.', 'Create an app with OAuth 2.0 and write permission, and paste the return address shown here.', 'Copy both codes and press connect.'] },
    note: { he: 'עולה כסף: כ-$0.015 לפוסט, וכ-$0.20 לפוסט עם קישור. X לא מפרסמת מחיר להעלאת הווידאו עצמו. המחיר מוצג לפני כל אישור.', en: 'Costs money: about $0.015 a post, and about $0.20 for a post with a link. X does not publish a price for uploading the video itself. The price is shown before every approval.' } },
  { id: 'telegram', name: { he: 'טלגרם (ערוץ)', en: 'Telegram channel' }, how: 'api', title: 0, text: 1024, mb: 50, connect: 'fields', console: 'https://t.me/BotFather', open: 'https://web.telegram.org/',
    fields: [{ key: 'botToken', label: { he: 'המפתח של הבוט', en: 'Bot token' }, secret: true }, { key: 'channel', label: { he: 'שם הערוץ, למשל @mychannel', en: 'Channel name, like @mychannel' } }],
    steps: { he: ['בטלגרם פותחים שיחה עם BotFather, כותבים /newbot, ומקבלים מפתח.', 'מוסיפים את הבוט כמנהל בערוץ, עם הרשאה לפרסם הודעות.', 'מדביקים כאן את המפתח ואת שם הערוץ.'], en: ['In Telegram open a chat with BotFather, send /newbot and get a token.', 'Add the bot as an admin of the channel, with permission to post.', 'Paste the token and the channel name here.'] },
    note: { he: 'החיבור הכי פשוט. קובץ עד 50MB.', en: 'The simplest connection. Files up to 50 MB.' } },
  { id: 'bluesky', tags: 2, views: 'likes', name: { he: 'Bluesky', en: 'Bluesky' }, how: 'api', title: 0, text: 300, seconds: 180, mb: 300, connect: 'fields', console: 'https://bsky.app/settings/app-passwords', open: 'https://bsky.app/',
    fields: [{ key: 'handle', label: { he: 'שם המשתמש, למשל name.bsky.social', en: 'Handle, like name.bsky.social' } }, { key: 'appPassword', label: { he: 'סיסמת אפליקציה (לא סיסמת החשבון)', en: 'App password (not the account password)' }, secret: true }],
    steps: { he: ['מוודאים שהמייל בחשבון מאומת.', 'יוצרים סיסמת אפליקציה בהגדרות.', 'מדביקים כאן את שם המשתמש ואת סיסמת האפליקציה.'], en: ['Make sure the account email is verified.', 'Create an app password in the settings.', 'Paste the handle and the app password here.'] } },
  { id: 'vimeo', views: 'network', name: { he: 'Vimeo', en: 'Vimeo' }, how: 'api', title: 128, text: 5000, connect: 'fields', console: 'https://developer.vimeo.com/apps', open: 'https://vimeo.com/upload',
    fields: [{ key: 'accessToken', label: { he: 'מפתח גישה (Access token)', en: 'Access token' }, secret: true }],
    steps: { he: ['יוצרים אפליקציה ב-Vimeo ומבקשים בה Upload Access. בתוכנית חינמית האישור לוקח עד 5 ימי עסקים.', 'יוצרים Access token מסוג Authenticated (you) עם ההרשאות public, private, edit, upload.', 'מדביקים אותו כאן.'], en: ['Create an app at Vimeo and ask for Upload Access. On the free plan approval takes up to 5 business days.', 'Create an access token of type Authenticated (you) with the scopes public, private, edit, upload.', 'Paste it here.'] } },
  { id: 'dailymotion', name: { he: 'Dailymotion', en: 'Dailymotion' }, how: 'api', title: 255, text: 3000, seconds: 7200, mb: 4000, connect: 'fields', console: 'https://www.dailymotion.com/partner', open: 'https://www.dailymotion.com/partner',
    fields: [{ key: 'clientId', label: { he: 'API key', en: 'API key' } }, { key: 'clientSecret', label: { he: 'API secret', en: 'API secret' }, secret: true }],
    steps: { he: ['באולפן של Dailymotion נכנסים להגדרות החשבון, API keys, ויוצרים מפתח מסוג Private עם הרשאות וידאו.', 'מעתיקים לכאן את המפתח ואת הסוד. הסוד מוצג פעם אחת.'], en: ['In the Dailymotion studio open account settings, API keys, and create a Private key with the video permissions.', 'Copy the key and the secret here. The secret is shown once.'] },
    note: { he: 'לא בטוח שהאפשרות מופיעה בכל סוג חשבון. אם היא לא שם, משאירים בלי חיבור.', en: 'The option may not appear for every account type. If it is not there, leave it unconnected.' } },
  { id: 'threads', tags: 1, name: { he: 'Threads', en: 'Threads' }, how: 'self', title: 0, text: 500, seconds: 300, open: 'https://www.threads.com/', note: { he: 'Threads לוקחת וידאו רק מכתובת ציבורית באינטרנט, והמחשב שלך לא כזה. כשהמערכת תעבור לשרת, אפשר יהיה לפרסם גם לשם לבד.', en: 'Threads takes a video only from a public web address, which this computer is not. On a server it can post by itself.' } },
  { id: 'pinterest', name: { he: 'Pinterest', en: 'Pinterest' }, how: 'self', title: 100, text: 800, seconds: 300, minSeconds: 4, open: 'https://www.pinterest.com/pin-creation-tool/', note: { he: 'Pinterest מאפשרת פרסום אוטומטי של וידאו רק אחרי בדיקה מלאה של האפליקציה, עם סרטון הדגמה.', en: 'Pinterest allows automatic video only after a full app review with a demo video.' } },
  { id: 'whatsapp', tags: 0, name: { he: 'ערוץ וואטסאפ', en: 'WhatsApp channel' }, how: 'self', title: 0, text: 1024, open: 'https://web.whatsapp.com/', note: { he: 'אין דרך רשמית לפרסם בערוץ מתוך תוכנה.', en: 'There is no official way to post to a channel from software.' } },
  { id: 'google-business', tags: 0, name: { he: 'פרופיל עסק בגוגל', en: 'Google Business Profile' }, how: 'self', title: 0, text: 1500, open: 'https://business.google.com/', note: { he: 'גוגל לא מתעדת העלאת וידאו לפוסט מתוך תוכנה.', en: 'Google does not document video in posts made by software.' } },
  { id: 'snapchat', name: { he: 'Snapchat', en: 'Snapchat' }, how: 'self', title: 0, text: 160, seconds: 300, minSeconds: 5, open: 'https://profile.snapchat.com/', note: { he: 'החיבור האוטומטי פתוח רק לעסקים ש-Snap בחרה.', en: 'Automatic posting is open only to businesses that Snap chose.' } },
  { id: 'reddit', tags: 0, name: { he: 'Reddit', en: 'Reddit' }, how: 'self', title: 300, text: 5000, open: 'https://www.reddit.com/submit', note: { he: 'כל קהילה קובעת כללים, ופרסום זהה בכמה קהילות נחשב ספאם. עדיף לפרסם ביד.', en: 'Every community has its rules, and the same post in several counts as spam. Post by hand.' } },
  { id: 'rumble', name: { he: 'Rumble', en: 'Rumble' }, how: 'self', title: 100, text: 5000, open: 'https://rumble.com/upload.php' },
  { id: 'medium', name: { he: 'Medium', en: 'Medium' }, how: 'self', title: 100, text: 5000, open: 'https://medium.com/new-story', note: { he: 'Medium לא מנפיקה יותר מפתחות. מדביקים את הטקסט וקישור לסרטון ביוטיוב.', en: 'Medium no longer gives out keys. Paste the text and a link to the video on YouTube.' } },
];
export const network = (id: string): Network => { const n = NETWORKS.find((x) => x.id === id); if (!n) throw new Error(`unknown network ${id}`); return n; };
export const isNetwork = (id: string): id is NetworkId => (NETWORK_IDS as readonly string[]).includes(id);

/** X counts most letters, Hebrew included, as one, emoji and CJK as two, and any link as 23. */
export function lettersIn(id: string, text: string): number {
  if (id === 'x') { let n = 0; const t = text.replace(/https?:\/\/\S+/g, () => { n += 23; return ''; }); for (const c of t) { const p = c.codePointAt(0)!; n += p <= 4351 || (p >= 8192 && p <= 8205) || (p >= 8208 && p <= 8223) || (p >= 8242 && p <= 8247) ? 1 : 2; } return n; }
  if (id === 'bluesky') return [...new Intl.Segmenter().segment(text)].length;
  return text.length;
}
/** Cuts at a word so that the text fits the network. */
export function fitText(id: string, text: string, max = network(id).text): string {
  if (lettersIn(id, text) <= max) return text;
  let t = text.slice(0, Math.max(0, max));
  while (t && lettersIn(id, `${t}…`) > max) t = t.slice(0, -1);
  return `${t.replace(/\s+\S*$/, '') || t}…`;
}
/** What a network gets from the shared title and text, while nobody wrote something of its own for it. */
export function autoText(id: string, base: { title: string; caption: string }): { title: string; caption: string } {
  const n = network(id); const short = n.text <= 300 ? base.title || base.caption : base.caption;
  // A network without a title still needs the headline, unless the text opens with it.
  const long = !n.title && n.text > 300 && base.title && !base.caption.startsWith(base.title) ? `${base.title}\n\n${base.caption}` : short;
  return { title: n.title ? base.title.slice(0, n.title) : '', caption: fitText(id, long) };
}
export const HAS_LINK = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|co\.il|net|org|io|ai|app|me)\b/i;
/** What a post costs in money. Only X charges for posting. */
export const costUsd = (id: string, text: string, thread: string[] = []): number => (id === 'x' ? [text, ...thread].reduce((n, t) => n + (HAS_LINK.test(t) ? 0.2 : 0.015), 0) : 0);
/** Reading the number of views of one post on X, in dollars. */
export const X_READ_USD = 0.005;
export const tagsFor = (id: string, tags: string[]) => tags.slice(0, network(id).tags ?? 30);

export const withTags = (caption: string, tags: string[]) => {
  const missing = tags.filter((t) => !caption.includes(t));
  return missing.length ? `${caption}\n\n${missing.join(' ')}`.trim() : caption;
};
/** The text with as many of its hashtags as fit. */
export const fullText = (id: string, i: { caption: string; hashtags: string[] }) => {
  const tags = tagsFor(id, i.hashtags);
  for (let n = tags.length; n > 0; n--) { const t = withTags(i.caption, tags.slice(0, n)); if (lettersIn(id, t) <= network(id).text) return t; }
  return i.caption;
};

export interface VideoFacts { seconds: number | null; width: number | null; height: number | null; mb: number }
export type Problem = 'too_long' | 'too_short' | 'too_big' | 'not_vertical' | 'text_long' | 'title_missing';
/** Problems that will make a network refuse the video (stop) or show it badly (not). */
export function problemsFor(id: string, v: VideoFacts, text: string, title: string): Array<{ what: Problem; stop: boolean }> {
  const n = network(id); const out: Array<{ what: Problem; stop: boolean }> = [];
  if (v.seconds != null && n.seconds && v.seconds > n.seconds) out.push({ what: 'too_long', stop: true });
  if (v.seconds != null && n.minSeconds && v.seconds < n.minSeconds) out.push({ what: 'too_short', stop: true });
  if (n.mb && v.mb > n.mb) out.push({ what: 'too_big', stop: true });
  if (v.width && v.height && v.height <= v.width) out.push({ what: 'not_vertical', stop: false });
  if (lettersIn(id, text) > n.text) out.push({ what: 'text_long', stop: true });
  if (n.title && !title.trim()) out.push({ what: 'title_missing', stop: true });
  return out;
}
