/** Texts of the short-video studio. Hebrew is the main language; every other interface language gets English for now. */
import type { Locale } from '@/lib/i18n/config';

const he = {
  brand: 'Revenue Mind Video Studio',
  nav: { shorts: 'הסרטונים', make: 'סרטון חדש', daily: 'סרטונים יומיים', dailyShort: 'יומיים', makeShort: 'חדש', calendar: 'יומן פרסום', calendarShort: 'יומן', views: 'צפיות', settings: 'הגדרות', clients: 'לקוחות', engines: 'חיבור מנועים', more: 'כלים נוספים' },
  home: {
    ask: 'על מה הסרטון הבא?', askPh: 'למשל: למה לקוח שלא קיבל תשובה תוך שעה כבר אצל המתחרה', go: 'להמשיך', rec: 'יש לי הקלטה', script: 'יש לי תסריט',
    waiting: 'מחכים לך', working: 'בהכנה', done: 'מאושרים', aside: 'בצד', empty: 'עוד אין סרטונים. כותבים נושא למעלה, והתסריט חוזר לאישור לפני שבונים משהו.', nothing: 'שום דבר לא מחכה לך כרגע.',
  },
  status: {
    writing: 'התסריט נכתב', script_review: 'תסריט לאישור', needs_voice: 'חסרה הקלטה', needs_cost: 'עלות לאישור', building: 'הסרטון נבנה',
    review: 'מוכן לצפייה', approved: 'אושר', canceled: 'בצד', failed: 'נעצר',
  } as Record<string, string>,
  stage: {
    queued: 'ממתין בתור', transcribing: 'מתמלל את ההקלטה', writing: 'בודק מקורות וכותב תסריט', fixing: 'מתקן את התסריט', voice: 'מנקה את הקול', timing: 'מתזמן כל מילה',
    compose: 'מרכיב סצנות', check: 'בודק שהטקסט לא נחתך', render: 'מצלם את הפריימים', master: 'מאזן את הסאונד', qa: 'בדיקת איכות אחרונה', speaking: 'מקריא את התסריט', listening: 'מקשיב שכל מילה ברורה',
  } as Record<string, string>,
  live: { first: 'הפריים הראשון יופיע כאן בעוד רגע', scene: 'סצנה {a} מתוך {b}', frame: 'פריים {a} מתוך {b}', left: 'נשארו בערך {t}', minutes: '{n} דקות', minute: 'דקה', seconds: '{n} שניות', search: 'מחפש ברשת', read: 'קורא את', soFar: 'מה שנכתב עד עכשיו', alt: 'הסרטון בזמן הבנייה', sound: 'כל הפריימים צולמו' },
  make: {
    title: 'סרטון חדש', topic: 'נושא', scriptTab: 'תסריט', recording: 'הקלטה', topicPh: 'על מה לדבר? אפשר משפט אחד, ואפשר גם נקודות שחשוב שיופיעו.', scriptPh: 'מדביקים כאן את התסריט כמו שהוא. המילים נשמרות, והמערכת מחלקת לסצנות ומוסיפה גרפיקה.',
    recHelp: 'מדברים חופשי. המערכת מתמללת, מחלקת לסצנות ובונה את הסרטון על הקול הזה.', language: 'שפת הסרטון', hebrew: 'עברית', english: 'אנגלית', length: 'אורך', sec: 'שניות',
    voice: 'קול', voices: { auto: 'קול של המערכת, חינם', recording: 'ההקלטה שלי', elevenlabs: 'קול מוכן (ElevenLabs)', none: 'בלי קול, מוזיקה וכתוביות' } as Record<string, string>,
    voiceHelp: { auto: 'מקריאה את התסריט לבד, במחשב שלך. את הקול בוחרים בהגדרות.', recording: 'קודם מאשרים תסריט, ואז מקליטים אותו מול המסך.', elevenlabs: 'עולה תווים בחשבון ElevenLabs. המחיר מוצג ומחכה לאישור.', none: 'הטקסט רץ בקצב קריאה.' } as Record<string, string>,
    more: 'עוד אפשרויות', presenter: 'קליפ מגיש או אווטר', presenterHelp: 'וידאו לאורך של האדם מדבר. נכנס לחצי התחתון, והגרפיקה מעליו.', images: 'תמונות לשילוב', imagesHelp: 'עד 8 תמונות או צילומי מסך. המערכת בוחרת איפה הן מתאימות.', music: 'מוזיקה',
    moods: { inspiring: 'מעוררת', uplifting: 'שמחה', corporate: 'עסקית', energetic: 'אנרגטית', calm: 'רגועה', cinematic: 'קולנועית', dramatic: 'דרמטית', none: 'בלי מוזיקה' } as Record<string, string>,
    client: 'עבור מי', own: 'RevenueMind', submit: 'לכתוב תסריט', submitScript: 'לחלק לסצנות', submitRec: 'לבנות מההקלטה', offline: 'לחלק לסצנות בלי Claude (מהיר, גרפיקה פשוטה)', remove: 'להסיר',
  },
  rec: { start: 'להקליט', stop: 'לסיים', again: 'להקליט מחדש', use: 'להשתמש בהקלטה', upload: 'להעלות קובץ', uploading: 'מעלה', denied: 'הדפדפן חסם את המיקרופון. מאשרים מיקרופון לאתר הזה בהגדרות הדפדפן, או מעלים קובץ.', none: 'בדפדפן הזה אי אפשר להקליט. אפשר להעלות קובץ.', ready: 'ההקלטה כאן' },
  script: {
    title: 'התסריט', scene: 'סצנה', heading: 'כותרת על המסך', says: 'מה אומרים', graphic: 'גרפיקה', metric: 'מספר קטן בצד', approve: 'לאשר ולהמשיך', approveBuild: 'לאשר ולבנות סרטון', save: 'לשמור', saved: 'נשמר', about: 'בערך', words: 'מילים',
    warnings: 'לבדוק לפני שמאשרים', moreNotes: 'עוד {n} הערות', sources: 'מקורות', noSources: 'התסריט לא נשען על מקור חיצוני.', fix: 'מה לשנות?', fixPh: 'למשל: פתיחה יותר חדה, ובלי הסצנה של המחשבון', fixGo: 'לתקן', remove: 'להוריד סצנה', up: 'להעלות', down: 'להוריד למטה', edit: 'לערוך את התסריט', close: 'לסגור עריכה',
    lostVoice: 'שינוי במה שאומרים מוחק את ההקלטה הקודמת מהסרטון, ויהיה צריך להקליט שוב.',
    visuals: { terminal: 'מסוף', counter: 'מונה', cards: 'כרטיסים', checklist: 'רשימה', flow: 'תהליך', compare: 'לפני ואחרי', chat: 'שיחת הודעות', call: 'שיחת טלפון', stamp: 'חותמת', quote: 'משפט גדול', burst: 'אייקונים', chart: 'גרף', choice: 'שאלה לצופים', cta: 'קריאה לפעולה', media: 'תמונה', swarm: 'הרבה פריטים בתנועה', stream: 'מצד לצד', feed: 'הודעות נכנסות', gift: 'מתנה' } as Record<string, string>,
  },
  voice: { title: 'ההקלטה', read: 'קוראים את זה בקול, ברצף, בקצב של דיבור. טעות קטנה? פשוט חוזרים על המשפט בהקלטה חדשה.', bigger: 'טקסט גדול', build: 'לבנות את הסרטון', change: 'לעבור לקול אחר' },
  cost: { title: 'לאשר עלות', voice: 'הקראה ב-ElevenLabs', avatar: 'אווטר מדבר ב-Higgsfield', chars: 'תווים', credits: 'קרדיטים', approve: 'לאשר {n}', decline: 'לא עכשיו', avatarNote: 'האישור מכין את ההזמנה: חותך את הקול לקטעים ושומר את ההנחיות. שום קרדיט לא יורד מכאן.', price: 'כמה יעלה אווטר לסרטון הזה?', used: 'היום אושרו {a} מתוך {b} קרדיטים.' },
  order: { title: 'הזמנת האווטר מוכנה', help: 'מייצרים ב-Higgsfield קליפ לכל קטע קול עם ההנחיות האלה, ואז מעלים את הקליפ המחובר לכאן.', piece: 'קטע', prompt: 'הנחיות התנועה', add: 'להוסיף את קליפ האווטר' },
  review: {
    approve: 'לאשר את הסרטון', approved: 'אושר. הקבצים בתיקייה', approveHelp: 'האישור שומר את הקבצים בתיקיית Ready to publish במחשב. שום דבר לא מתפרסם.', fix: 'מה לתקן בסרטון?', fixGo: 'לתקן ולבנות מחדש', aside: 'לשים בצד', back: 'להחזיר לעבודה', rebuild: 'לבנות שוב', download: 'להוריד סרטון', qa: 'בדיקות', allGood: 'כל הבדיקות עברו', look: 'שווה להסתכל',
    versions: 'גרסאות', version: 'גרסה', post: 'טקסטים לפרסום', copy: 'להעתיק', copied: 'הועתק', short: 'יוטיוב, טיקטוק, אינסטגרם, פייסבוק', x: 'X', li: 'לינקדאין', notes: 'תיקונים שביקשת', face: 'גובה הפנים', faceHelp: 'אם הראש נחתך, מזיזים ובונים שוב.', presenter: 'קליפ מגיש',
  },
  versions: {
    title: 'גרסאות לרשתות', help: 'לכל רשת הטקסט שלה, ותמונות מתוך אותו סרטון.', more: 'עוד רשתות', text: 'הטקסט', post: 'פוסט {n}', letters: '{a} מתוך {b}', carousel: 'קרוסלת תמונות', slides: '{n} תמונות לאורך, מוכנות להעלאה. את הקרוסלה מעלים ביד.', slidesOther: '{n} תמונות. מתאימות לאינסטגרם, פייסבוק, לינקדאין וטיקטוק.', slide: 'תמונה {n}', save: 'לשמור את כולן', pdf: 'PDF ללינקדאין',
    none: 'לסרטון הזה עוד אין תמונות ופתיחה שנייה. ההכנה חינם ולוקחת פחות מדקה.', make: 'להכין גרסאות', making: 'מכין תמונות ופתיחה שנייה', failed: 'ההכנה לא הצליחה. הסרטון עצמו לא נפגע.', which: 'איזו פתיחה לראות', first: 'פתיחה רגילה', second: 'פתיחה שנייה', starts: 'מתחילה ברגע הזה', openMaking: 'הפתיחה השנייה בהכנה',
  },
  qa: { size: 'גודל אנכי 1080 על 1920', duration: 'האורך תואם לקול', length: 'אורך שמתאים לשורטס', sound: 'עוצמת הסאונד', black: 'אין פריימים שחורים', layout: 'אין טקסט חתוך או מכוסה', captions: 'קצב הכתוביות קריא', timing: 'הכתוביות מתוזמנות לפי זיהוי דיבור', match: 'ההקלטה תואמת לתסריט', sources: 'עובדות עם מקור' } as Record<string, string>,
  qaFix: { timing: 'בלי זיהוי דיבור התזמון נשען על ההפסקות בדיבור. כדאי לבדוק שהכתוביות יושבות על המילים.', match: 'נאמרו דברים שונים מהתסריט. כדאי לשמוע שוב, או לתקן את התסריט לפי מה שנאמר.', sound: 'כדאי להקשיב באוזניות לפני שמאשרים.', length: 'מעל דקה וחצי או מתחת ל-12 שניות עובדים פחות טוב.', captions: 'יש כתובית שרצה מהר מדי.' } as Record<string, string>,
  fail: {
    claude_missing: 'Claude Code לא מותקן במחשב, ולכן אין מי שיכתוב תסריט.', claude_signed_out: 'Claude Code לא מחובר. פותחים אותו פעם אחת במחשב, מתחברים, ואז מנסים שוב.', claude_limit: 'נגמרה המכסה של Claude לשעות הקרובות. אפשר לנסות שוב כשהיא מתחדשת.', claude_failed: 'Claude לא החזיר תסריט תקין.',
    no_whisper: 'זיהוי הדיבור לא מותקן, ולכן אי אפשר להפוך הקלטה לתסריט. אפשר להדביק תסריט במקום.', no_speech: 'לא נשמע דיבור בהקלטה.', cost: 'העלות לא אושרה.', no_voice: 'הקול של המערכת עוד לא מותקן במחשב הזה. אפשר לבחור הקלטה שלך או סרטון בלי קול.', voice_off: 'תוכנת הקול במחשב לא עונה. פותחים אותה ומנסים שוב.', voice: 'ההקראה לא הצליחה.', qa: 'הסרטון נבנה, אבל בדיקה חשובה נכשלה.', failed: 'הבנייה נעצרה בגלל תקלה.', retry: 'לנסות שוב', offline: 'להמשיך בלי Claude', details: 'פרטים טכניים',
  } as Record<string, string>,
  gifts: {
    style: 'סגנון', styles: { classic: 'קלאסי', depth: 'תלת ממד' } as Record<string, string>, styleHelp: { classic: 'כרטיס נקי וגרפיקה שטוחה. נבנה מהר יותר.', depth: 'חלל עם עומק, מצלמה שזזה בין הסצנות וכל מילה מסומנת כשהיא נאמרת.' } as Record<string, string>,
    title: 'מתנות לצופים', help: 'כל סרטון נגמר במתנה: הצופים כותבים מילה בתגובות ומקבלים אותה. אם יש כמה מתנות, הן מתחלפות בין הסרטונים, גם ביומיים.', name: 'מה המתנה', namePh: 'מדריך: 5 אוטומציות לעסק', word: 'המילה לתגובות', wordPh: 'מדריך',
    items: 'מה יש בפנים', itemsHelp: 'עד 3 שורות קצרות, אחת בכל שורה. רק מה שבאמת יש במתנה.', line: 'מה קורה אחרי התגובה', linePh: 'ונשלח אליכם בהודעה פרטית', lineHelp: 'מופיע בסוף הסרטון. הסטודיו לא שולח את המתנה בעצמו, אז כתבו רק מה שבאמת קורה.', add: 'להוסיף מתנה', half: 'חסרים שם או מילה, ולכן המתנה הזאת לא תישמר.',
    pick: 'מתנה בסוף הסרטון', auto: 'הבאה בתור', none: 'בלי מתנה', empty: 'עוד אין מתנות. מוסיפים אותן בהגדרות הסטודיו.',
  },
  settings: {
    title: 'הגדרות הסטודיו', sub: 'מה שנשמר כאן חל על הסרטון הבא.', brief: 'על העסק', briefHelp: 'הכותב קורא את זה לפני כל תסריט: מה מוכרים, למי, ומה אסור להגיד.', code: 'מילת התגובה', codeHelp: 'המילה שמבקשים מהצופים לכתוב בתגובות.', credits: 'תקרת קרדיטים ליום', creditsHelp: 'מעל המספר הזה אי אפשר לאשר אווטר באותו יום.', quality: 'איכות אווטר', voice: 'הקול של המערכת', voiceHelp: 'הקול שמקריא את הסרטונים היומיים, וכל סרטון שבוחרים לו קול של המערכת. חינם, בלי קרדיטים. בסרטון ובפוסט כתוב שהקול נוצר ב-AI.', voiceNone: 'הקול עוד לא מותקן במחשב הזה. ההתקנה חינמית ותופסת בערך 1GB.', men: 'קול גברי', women: 'קול נשי', voiceNames: { daniel: 'דניאל', adam: 'אדם', david: 'דוד', jonathan: 'יונתן', ethan: 'איתן', michael: 'מיכאל', ariel: 'אריאל', noa: 'נועה', maya: 'מאיה', lily: 'לילי', tamar: 'תמר', shira: 'שירה', yael: 'יעל', emma: 'אמה', sara: 'שרה' } as Record<string, string>, listen: 'להשמיע', speed: 'קצב', speeds: { '0.9': 'רגוע', '1': 'רגיל', '1.1': 'זריז', '1.2': 'מהיר' } as Record<string, string>, otherVoice: 'תוכנת קול אחרת במחשב', otherVoiceHelp: 'למשל VoiceStudio. היא צריכה להיות פתוחה בזמן ההכנה. הקול הרגיל שלה מיועד לשימוש לא מסחרי, אז לסרטונים של העסק בוחרים בה מנוע אחר.', useOther: 'להשתמש בתוכנה הזאת במקום', address: 'כתובת במחשב', voiceId: 'שם הקול בתוכנה', eleven: 'מזהה קול ב-ElevenLabs', elevenHelp: 'רק אם רוצים קול מוכן. את המפתח עצמו מחברים במסך חיבור מנועים.', face: 'גובה הפנים בקליפ', faceHelp: 'מרחק בפיקסלים מראש הקליפ למרכז הפנים, בקליפ בגובה 1920.', save: 'לשמור הגדרות',
    machine: 'מה מותקן במחשב', recheck: 'לבדוק שוב', parts: { node: 'Node', ffmpeg: 'FFmpeg', browser: 'דפדפן הצילום', claude: 'Claude Code, כותב התסריטים', speech: 'זיהוי דיבור', voice: 'קול להקראה', disk: 'מקום פנוי בדיסק', phone: 'גישה מהטלפון' } as Record<string, string>, missing: 'חסר',
    phone: 'לפתוח בטלפון', phoneInstall: 'צריך להתקין Tailscale במחשב ובטלפון ולהתחבר בשניהם עם אותו חשבון. אחר כך חוזרים לכאן.', phoneSign: 'Tailscale מותקן במחשב ומחכה להתחברות.', phoneGo: 'לפתוח גישה מהטלפון', phoneScan: 'סורקים עם המצלמה של הטלפון, כש-Tailscale דולק בו. אחר כך מוסיפים למסך הבית.', phoneSecret: 'הקוד הזה הוא המפתח לסטודיו. לא שולחים אותו לאף אחד.', show: 'להציג קוד', folder: 'תיקיית הסרטונים המאושרים',
  },
  enter: { title: 'כניסה לסטודיו', wait: 'פותח', bad: 'הקישור הזה כבר לא תקף. פותחים את הסטודיו מהקיצור בשולחן העבודה, או סורקים קוד חדש מההגדרות.', help: 'פותחים את הסטודיו מהקיצור בשולחן העבודה.' },
  err: {
    'Write a topic or a script first': 'קודם כותבים נושא או תסריט.', 'Add a recording first': 'קודם מוסיפים הקלטה.', 'Wait until the current step ends': 'יש שלב שעוד רץ. מחכים שייגמר.', 'Choose an ElevenLabs voice id in the studio settings first': 'קודם בוחרים מזהה קול של ElevenLabs בהגדרות.',
    'Make the video with its voice first, then price the avatar': 'קודם בונים את הסרטון עם הקול, ואז אפשר לתמחר אווטר.', 'The price changed. Look at the new quote and approve again': 'המחיר השתנה. מסתכלים על החדש ומאשרים שוב.', 'Tailscale is not installed on this computer': 'Tailscale לא מותקן במחשב.', 'Sign in to Tailscale on this computer first': 'קודם מתחברים ל-Tailscale במחשב.', 'Failed to fetch': 'אין חיבור למחשב של הסטודיו. בודקים שהוא דולק.',
    'Too many requests': 'יותר מדי ניסיונות. מחכים דקה.', 'The voice program has to run on this computer': 'תוכנת הקול צריכה לרוץ במחשב הזה.', 'Unsupported file type': 'סוג הקובץ לא נתמך.', 'Not a valid media file': 'הקובץ לא נפתח.',
  } as Record<string, string>,
  over: 'מעל התקרה היומית: {a} מתוך {b} כבר אושרו היום, וזה עולה {c}.', wrongFile: 'סוג הקובץ לא מתאים כאן.', noKey: 'ElevenLabs עוד לא מחובר. מחברים מפתח במסך חיבור מנועים.', invalid: 'משהו בטופס לא תקין',
};
export type RmDict = typeof he;

const en: RmDict = {
  brand: 'Revenue Mind Video Studio',
  nav: { shorts: 'Videos', make: 'New video', daily: 'Daily videos', dailyShort: 'Daily', makeShort: 'New', calendar: 'Posting calendar', calendarShort: 'Calendar', views: 'Views', settings: 'Settings', clients: 'Clients', engines: 'Engine keys', more: 'More tools' },
  home: {
    ask: 'What is the next video about?', askPh: 'For example: why a lead who waits an hour is already talking to someone else', go: 'Continue', rec: 'I have a recording', script: 'I have a script',
    waiting: 'Waiting for you', working: 'In progress', done: 'Approved', aside: 'Set aside', empty: 'No videos yet. Write a topic above. The script comes back for approval before anything is built.', nothing: 'Nothing is waiting for you right now.',
  },
  status: { writing: 'Writing the script', script_review: 'Script to approve', needs_voice: 'Needs a recording', needs_cost: 'Cost to approve', building: 'Building the video', review: 'Ready to watch', approved: 'Approved', canceled: 'Set aside', failed: 'Stopped' },
  stage: { queued: 'Waiting in line', transcribing: 'Transcribing the recording', writing: 'Checking sources and writing', fixing: 'Fixing the script', voice: 'Cleaning the voice', timing: 'Timing every word', compose: 'Putting scenes together', check: 'Checking that no text is cut', render: 'Shooting the frames', master: 'Balancing the sound', qa: 'Last quality check', speaking: 'Reading the script', listening: 'Listening that every word is clear' },
  live: { first: 'The first frame will show here in a moment', scene: 'Scene {a} of {b}', frame: 'Frame {a} of {b}', left: 'About {t} left', minutes: '{n} minutes', minute: 'a minute', seconds: '{n} seconds', search: 'Searching the web', read: 'Reading', soFar: 'Written so far', alt: 'The video while it is being built', sound: 'All frames are shot' },
  make: {
    title: 'New video', topic: 'Topic', scriptTab: 'Script', recording: 'Recording', topicPh: 'What should it talk about? One sentence is enough. Add points that must appear.', scriptPh: 'Paste the script as it is. The words stay. The studio splits it into scenes and adds graphics.',
    recHelp: 'Speak freely. The studio transcribes it, splits it into scenes and builds the video on this voice.', language: 'Video language', hebrew: 'Hebrew', english: 'English', length: 'Length', sec: 'seconds',
    voice: 'Voice', voices: { auto: 'Studio voice, free', recording: 'My recording', elevenlabs: 'Ready voice (ElevenLabs)', none: 'No voice, music and captions' },
    voiceHelp: { auto: 'Reads the script by itself on your computer. Choose the voice in Settings.', recording: 'You approve the script first, then record it from the screen.', elevenlabs: 'Uses characters on your ElevenLabs account. The price is shown and waits for approval.', none: 'The text runs at reading speed.' },
    more: 'More options', presenter: 'Presenter or avatar clip', presenterHelp: 'A vertical video of the person talking. It fills the lower half, with graphics above.', images: 'Pictures to use', imagesHelp: 'Up to 8 pictures or screenshots. The studio picks where they fit.', music: 'Music',
    moods: { inspiring: 'Inspiring', uplifting: 'Happy', corporate: 'Business', energetic: 'Energetic', calm: 'Calm', cinematic: 'Cinematic', dramatic: 'Dramatic', none: 'No music' },
    client: 'Made for', own: 'RevenueMind', submit: 'Write the script', submitScript: 'Split into scenes', submitRec: 'Build from the recording', offline: 'Split into scenes without Claude (fast, simple graphics)', remove: 'Remove',
  },
  rec: { start: 'Record', stop: 'Stop', again: 'Record again', use: 'Use this recording', upload: 'Upload a file', uploading: 'Uploading', denied: 'The browser blocked the microphone. Allow it for this site, or upload a file.', none: 'This browser cannot record. Upload a file instead.', ready: 'The recording is here' },
  script: {
    title: 'Script', scene: 'Scene', heading: 'Heading on screen', says: 'What is said', graphic: 'Graphic', metric: 'Small side number', approve: 'Approve and continue', approveBuild: 'Approve and build', save: 'Save', saved: 'Saved', about: 'About', words: 'words',
    warnings: 'Check before you approve', moreNotes: '{n} more notes', sources: 'Sources', noSources: 'The script does not rely on an outside source.', fix: 'What should change?', fixPh: 'For example: a sharper opening, and drop the calculator scene', fixGo: 'Fix it', remove: 'Remove scene', up: 'Move up', down: 'Move down', edit: 'Edit the script', close: 'Close editing',
    lostVoice: 'Changing what is said removes the earlier recording, and it has to be recorded again.',
    visuals: { terminal: 'Terminal', counter: 'Counter', cards: 'Cards', checklist: 'Checklist', flow: 'Flow', compare: 'Before and after', chat: 'Chat', call: 'Phone call', stamp: 'Stamp', quote: 'Big line', burst: 'Icons', chart: 'Chart', choice: 'Question to viewers', cta: 'Call to action', media: 'Picture', swarm: 'Many things moving', stream: 'From side to side', feed: 'Incoming messages', gift: 'Gift' },
  },
  voice: { title: 'Recording', read: 'Read this aloud in one go, at a talking pace. A small mistake? Record again.', bigger: 'Large text', build: 'Build the video', change: 'Use another voice' },
  cost: { title: 'Approve a cost', voice: 'ElevenLabs reading', avatar: 'Higgsfield talking avatar', chars: 'characters', credits: 'credits', approve: 'Approve {n}', decline: 'Not now', avatarNote: 'Approving prepares the order: it cuts the voice into pieces and saves the directions. No credits are spent from here.', price: 'What would an avatar cost for this video?', used: '{a} of {b} credits approved today.' },
  order: { title: 'The avatar order is ready', help: 'Make one clip in Higgsfield for each voice piece with these directions, then upload the joined clip here.', piece: 'Piece', prompt: 'Motion directions', add: 'Add the avatar clip' },
  review: {
    approve: 'Approve the video', approved: 'Approved. The files are in', approveHelp: 'Approving saves the files in the Ready to publish folder on the computer. Nothing is published.', fix: 'What should be fixed?', fixGo: 'Fix and rebuild', aside: 'Set aside', back: 'Bring back', rebuild: 'Build again', download: 'Download video', qa: 'Checks', allGood: 'All checks passed', look: 'Worth a look',
    versions: 'Versions', version: 'Version', post: 'Post texts', copy: 'Copy', copied: 'Copied', short: 'YouTube, TikTok, Instagram, Facebook', x: 'X', li: 'LinkedIn', notes: 'Fixes you asked for', face: 'Face height', faceHelp: 'If the head is cut, move it and build again.', presenter: 'Presenter clip',
  },
  versions: {
    title: 'Versions for the networks', help: 'Each network gets its own text, and pictures from the same video.', more: 'More networks', text: 'Text', post: 'Post {n}', letters: '{a} of {b}', carousel: 'Picture carousel', slides: '{n} vertical pictures, ready to upload. A carousel is posted by hand.', slidesOther: '{n} pictures. Good for Instagram, Facebook, LinkedIn and TikTok.', slide: 'Picture {n}', save: 'Save all', pdf: 'PDF for LinkedIn',
    none: 'This video has no pictures and no second opening yet. Making them is free and takes less than a minute.', make: 'Make versions', making: 'Making pictures and a second opening', failed: 'This did not work. The video itself is fine.', which: 'Which opening to watch', first: 'Regular opening', second: 'Second opening', starts: 'Starts from this moment', openMaking: 'The second opening is being made',
  },
  qa: { size: 'Vertical 1080 by 1920', duration: 'Length matches the voice', length: 'Good length for shorts', sound: 'Sound level', black: 'No black frames', layout: 'No cut or covered text', captions: 'Captions are readable', timing: 'Captions timed by speech recognition', match: 'Recording matches the script', sources: 'Facts have a source' },
  qaFix: { timing: 'Without speech recognition the timing follows pauses in the voice. Check that captions land on the words.', match: 'Something else was said than what is written. Listen again, or fix the script to match.', sound: 'Listen with headphones before you approve.', length: 'Over a minute and a half or under 12 seconds works less well.', captions: 'One caption runs too fast.' },
  fail: {
    claude_missing: 'Claude Code is not installed on the computer, so nobody can write the script.', claude_signed_out: 'Claude Code is signed out. Open it once on the computer, sign in, then try again.', claude_limit: 'The Claude allowance for the next hours is used up. Try again when it renews.', claude_failed: 'Claude did not return a valid script.',
    no_whisper: 'Speech recognition is not installed, so a recording cannot become a script. Paste a script instead.', no_speech: 'No speech was heard in the recording.', cost: 'The cost was not approved.', no_voice: 'The studio voice is not installed on this computer yet. You can record yourself or make the video without a voice.', voice_off: 'The voice program on the computer does not answer. Open it and try again.', voice: 'The reading did not work.', qa: 'The video was built, but an important check failed.', failed: 'Building stopped because of a fault.', retry: 'Try again', offline: 'Go on without Claude', details: 'Technical details',
  },
  gifts: {
    style: 'Style', styles: { classic: 'Classic', depth: '3D' } as Record<string, string>, styleHelp: { classic: 'A clean card with flat graphics. Builds faster.', depth: 'A space with depth, a camera that moves between scenes, and every word marked as it is said.' } as Record<string, string>,
    title: 'Gifts for viewers', help: 'Every video ends with a gift: viewers write a word in the comments and get it. With a few gifts, they take turns between videos, the daily ones too.', name: 'The gift', namePh: 'Guide: 5 automations for a business', word: 'Word to comment', wordPh: 'GUIDE',
    items: 'What is inside', itemsHelp: 'Up to 3 short lines, one on each row. Only what the gift really has.', line: 'What happens after the comment', linePh: 'And we send it to you privately', lineHelp: 'Shown at the end of the video. The studio does not send the gift itself, so write only what really happens.', add: 'Add a gift', half: 'A name or a word is missing, so this gift will not be saved.',
    pick: 'Gift at the end', auto: 'The next in turn', none: 'No gift', empty: 'No gifts yet. Add them in the studio settings.',
  },
  settings: {
    title: 'Studio settings', sub: 'What you save here applies to the next video.', brief: 'About the business', briefHelp: 'The writer reads this before every script: what you sell, to whom, and what must not be said.', code: 'Comment word', codeHelp: 'The word viewers are asked to comment.', credits: 'Daily credit limit', creditsHelp: 'Above this number no avatar can be approved that day.', quality: 'Avatar quality', voice: 'Studio voice', voiceHelp: 'Reads the daily videos and every video that uses the studio voice. Free, no credits. The video and the post say that the voice is made by AI.', voiceNone: 'The voice is not installed on this computer yet. It is free and takes about 1 GB.', men: 'Male voices', women: 'Female voices', voiceNames: {}, listen: 'Listen', speed: 'Pace', speeds: { '0.9': 'Calm', '1': 'Normal', '1.1': 'Quick', '1.2': 'Fast' }, otherVoice: 'Another voice program on this computer', otherVoiceHelp: 'For example VoiceStudio. It has to be open while videos are made. Its default voice is for non-commercial use, so choose another engine in it for business videos.', useOther: 'Use this program instead', address: 'Address on this computer', voiceId: 'Voice name in the program', eleven: 'ElevenLabs voice id', elevenHelp: 'Only for a ready voice. The key itself goes in Engine keys.', face: 'Face height in the clip', faceHelp: 'Pixels from the top of the clip to the middle of the face, for a clip 1920 high.', save: 'Save settings',
    machine: 'Installed on this computer', recheck: 'Check again', parts: { node: 'Node', ffmpeg: 'FFmpeg', browser: 'Frame browser', claude: 'Claude Code, the writer', speech: 'Speech recognition', voice: 'Narration voice', disk: 'Free disk space', phone: 'Phone access' }, missing: 'Missing',
    phone: 'Open on your phone', phoneInstall: 'Install Tailscale on the computer and the phone and sign in on both with the same account. Then come back here.', phoneSign: 'Tailscale is installed on the computer and waits for a sign-in.', phoneGo: 'Turn on phone access', phoneScan: 'Scan with the phone camera while Tailscale is on. Then add it to the home screen.', phoneSecret: 'This code is the key to the studio. Do not send it to anyone.', show: 'Show the code', folder: 'Folder of approved videos',
  },
  enter: { title: 'Enter the studio', wait: 'Opening', bad: 'This link no longer works. Open the studio from the desktop shortcut, or scan a new code from settings.', help: 'Open the studio from the desktop shortcut.' },
  err: {}, over: 'Over the daily limit: {a} of {b} already approved today, this costs {c}.', wrongFile: 'This file type does not fit here.', noKey: 'ElevenLabs is not connected yet. Add its key in Engine keys.', invalid: 'Something in the form is not valid',
};

export const rmDict = (l: Locale): RmDict => (l === 'he' ? he : en);
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

/** Server messages are written in English; this turns the ones a person can meet here into the interface language. */
export function errorText(d: RmDict, message: string): string {
  if (d.err[message]) return d.err[message];
  const over = message.match(/daily credit limit \(([\d.]+) of ([\d.]+) used today, this costs ([\d.]+)/);
  if (over) return fill(d.over, { a: over[1], b: over[2], c: over[3] });
  if (/wrong file type/.test(message)) return d.wrongFile;
  if (/elevenlabs/i.test(message) && /key|credential|connect/i.test(message)) return d.noKey;
  if (message.startsWith('Invalid input')) return `${d.invalid}: ${message.split(' — ')[1] ?? ''}`;
  return message;
}
