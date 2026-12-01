import { createContext, useContext } from "react";

export type Lang = "he" | "en";

type Strings = {
  dir: "rtl" | "ltr";
  narration: string;
  // [start, end, text] in seconds, synced to the narration file
  captions: [number, number, string][];
  step: (n: number) => string;
  intro: [string, string, string];
  justCode: string;
  titles: [string, string, string, string];
  subs: [string, string, string, string];
  layers: [string, string, string];
  outroQ: string;
  outroFinal: string;
};

const he: Strings = {
  dir: "rtl",
  narration: "explainer/narration.mp3",
  // Caption timings measured from the narration's pauses (seconds)
  captions: [
    [0.0, 4.15, "איך יוצרים סרטון בלי מצלמה, בלי צילום, ובלי תוכנת עריכה?"],
    [4.6, 5.92, "פשוט כותבים אותו בקוד."],
    [6.35, 7.15, "שלב ראשון:"],
    [7.5, 11.29, "פותחים פרויקט Remotion – ספרייה שהופכת קוד React לווידאו."],
    [11.71, 12.43, "שלב שני:"],
    [12.88, 14.47, "כל סצנה היא רכיב בקוד."],
    [14.94, 18.26, "טקסט, צבעים ותנועה מחושבים לפי מספר הפריים."],
    [18.77, 19.58, "שלב שלישי:"],
    [20.06, 21.59, "את הלוגו פירקתי לשכבות –"],
    [21.9, 24.12, "המוח, האות B, והחיצים –"],
    [24.52, 26.34, "כדי שכל חלק יזוז בנפרד."],
    [26.82, 27.63, "שלב רביעי:"],
    [28.11, 30.99, "מוסיפים קריינות, מסנכרנים, ומרנדרים."],
    [31.51, 34.31, "30 פריימים בשנייה, ישר לקובץ וידאו."],
    [34.84, 36.38, "והסרטון שאתם רואים עכשיו?"],
    [36.87, 38.38, "גם הוא נוצר בדיוק ככה."],
    [38.79, 41, "רק מקוד."],
  ],
  step: (n) => `שלב ${n}`,
  intro: ["בלי מצלמה", "בלי צילום", "בלי עריכה"],
  justCode: "רק קוד",
  titles: [
    "פרויקט Remotion",
    "כל סצנה = רכיב",
    "פירוק לשכבות",
    "קריינות ורינדור",
  ],
  subs: [
    "ספרייה שהופכת קוד React לווידאו",
    "תנועה מחושבת לפי מספר הפריים",
    "כל חלק בלוגו זז בנפרד",
    "30 פריימים בשנייה, ישר לקובץ וידאו",
  ],
  layers: ["המוח", "האות B", "החיצים"],
  outroQ: "והסרטון הזה?",
  outroFinal: "רק מקוד.",
};

const en: Strings = {
  dir: "ltr",
  // Each line was voiced separately and placed at the same start time as the
  // Hebrew line, so scene timings are identical. End times = clip length.
  narration: "explainer/narration-en.mp3",
  captions: [
    [
      0.0,
      4.51,
      "How do you make a video with no camera, no filming, and no editing software?",
    ],
    [4.6, 5.88, "You just write it in code."],
    [6.35, 7.03, "Step one:"],
    [
      7.5,
      11.62,
      "Start a Remotion project – a library that turns React code into video.",
    ],
    [11.71, 12.78, "Step two:"],
    [12.88, 14.74, "Every scene is a component."],
    [
      14.94,
      18.67,
      "Text, colors and motion are calculated from the frame number.",
    ],
    [18.77, 19.97, "Step three:"],
    [20.06, 21.81, "I split the logo into layers –"],
    [21.9, 24.44, "the brain, the letter B, and the arrows –"],
    [24.52, 26.74, "so each part can move on its own."],
    [26.82, 27.66, "Step four:"],
    [28.11, 30.62, "Add narration, sync it, and render."],
    [31.51, 34.53, "30 frames per second, straight to a video file."],
    [34.84, 36.55, "And the video you're watching right now?"],
    [36.87, 38.7, "It was made exactly the same way."],
    [38.79, 41, "Just code."],
  ],
  step: (n) => `Step ${n}`,
  intro: ["No camera", "No filming", "No editing"],
  justCode: "Just code",
  titles: [
    "Remotion project",
    "Scene = component",
    "Split into layers",
    "Voice & render",
  ],
  subs: [
    "A library that turns React code into video",
    "Motion is calculated from the frame number",
    "Each part of the logo moves on its own",
    "30 frames per second, straight to a video file",
  ],
  layers: ["The brain", "The letter B", "The arrows"],
  outroQ: "And this video?",
  outroFinal: "Just code.",
};

export const STRINGS: Record<Lang, Strings> = { he, en };

export const LangContext = createContext<Lang>("he");

export const useLang = () => {
  const lang = useContext(LangContext);
  const t = STRINGS[lang];
  const rtl = t.dir === "rtl";
  // +1 means "slide in from the reading-start side" for RTL; flipped for LTR
  return { lang, t, rtl, sign: rtl ? 1 : -1 };
};
