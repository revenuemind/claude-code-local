import {
  AbsoluteFill,
  Audio,
  Composition,
  Easing,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  Background,
  Card,
  clamp,
  ease,
  FadeWrap,
  FONT,
  FPS,
  MONO,
  ORANGE,
  PURPLE,
  s,
  SCENES,
  TEAL,
} from "./Explainer";
import { Lang, LangContext, STRINGS, useLang } from "./i18n";

// Landscape (16:9) version of the Explainer: same scenes, timings and narration,
// re-laid out for a wide frame. Step titles sit in a right-hand column (RTL),
// visuals fill the left; captions run along the bottom.

const W = 1920;
const H = 1080;
const DURATION = s(41);
const MUSIC_VOLUME = 0.12;

// Left visual area / right title column
const VIS_LEFT = 90;
const VIS_WIDTH = 1000;
const COL_RIGHT = 90;
const COL_WIDTH = 660;
const CONTENT_TOP = 70;
const CONTENT_BOTTOM = 880; // captions live below this

// Hebrew (RTL): titles on the right, visuals on the left. English (LTR): mirrored.
const useSides = () => {
  const { rtl } = useLang();
  return {
    visLeft: rtl ? VIS_LEFT : W - VIS_LEFT - VIS_WIDTH,
    colSide: rtl ? { right: COL_RIGHT } : { left: COL_RIGHT },
  };
};

const StepTitle: React.FC<{ n: number; title: string; sub: string }> = ({
  n,
  title,
  sub,
}) => {
  const { t, sign } = useLang();
  const { colSide } = useSides();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame, fps, config: { damping: 14 } });
  const subP = spring({ frame: frame - 8, fps, config: { damping: 14 } });
  return (
    <div
      style={{
        position: "absolute",
        ...colSide,
        top: CONTENT_TOP,
        width: COL_WIDTH,
        height: CONTENT_BOTTOM - CONTENT_TOP,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "flex-start",
        gap: 30,
        direction: t.dir,
        fontFamily: FONT,
      }}
    >
      <div
        style={{
          padding: "12px 40px",
          borderRadius: 999,
          background: `linear-gradient(90deg, ${PURPLE}, ${TEAL})`,
          color: "white",
          fontSize: 40,
          fontWeight: 700,
          opacity: p,
          transform: `translateX(${(1 - p) * 80 * sign}px)`,
        }}
      >
        {t.step(n)}
      </div>
      <div
        style={{
          color: "white",
          fontSize: 92,
          fontWeight: 800,
          lineHeight: 1.1,
          opacity: p,
          transform: `translateX(${(1 - p) * 120 * sign}px)`,
        }}
      >
        {title}
      </div>
      <div
        style={{
          width: 120 * subP,
          height: 8,
          borderRadius: 4,
          background: `linear-gradient(90deg, ${TEAL}, ${PURPLE})`,
        }}
      />
      <div
        style={{
          color: "rgba(255,255,255,0.7)",
          fontSize: 42,
          lineHeight: 1.35,
          opacity: subP,
        }}
      >
        {sub}
      </div>
    </div>
  );
};

const Visual: React.FC<{ children: React.ReactNode; gap?: number }> = ({
  children,
  gap = 50,
}) => {
  const { visLeft } = useSides();
  return (
    <div
      style={{
        position: "absolute",
        left: visLeft,
        top: CONTENT_TOP,
        width: VIS_WIDTH,
        height: CONTENT_BOTTOM - CONTENT_TOP,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        gap,
        fontFamily: FONT,
      }}
    >
      {children}
    </div>
  );
};

// --- Scenes ---------------------------------------------------------------

const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { t, rtl, sign } = useLang();
  const items = t.intro;
  const starts = [s(0.4), s(1.7), s(2.8)];
  const code = spring({ frame: frame - s(4.6), fps, config: { damping: 10 } });
  const word = spring({ frame: frame - s(4.8), fps, config: { damping: 12 } });
  const listOut = interpolate(frame, [s(4.3), s(4.7)], [1, 0], clamp);
  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        direction: t.dir,
        fontFamily: FONT,
      }}
    >
      <div
        style={{ display: "flex", gap: 70, opacity: listOut, marginTop: -80 }}
      >
        {items.map((t, i) => {
          const p = spring({
            frame: frame - starts[i],
            fps,
            config: { damping: 13 },
          });
          const strike = interpolate(
            frame,
            [starts[i] + 10, starts[i] + 22],
            [0, 100],
            clamp,
          );
          return (
            <div
              key={t}
              style={{
                position: "relative",
                fontSize: rtl ? 92 : 80,
                fontWeight: 800,
                color: "white",
                whiteSpace: "nowrap",
                opacity: p,
                transform: `translateY(${(1 - p) * 80}px)`,
              }}
            >
              ✕ {t}
              <div
                style={{
                  position: "absolute",
                  ...(rtl ? { right: 0 } : { left: 0 }),
                  top: "52%",
                  height: 11,
                  width: `${strike}%`,
                  background: ORANGE,
                  borderRadius: 6,
                }}
              />
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          display: "flex",
          alignItems: "center",
          gap: 80,
          marginTop: -80,
          direction: "ltr",
        }}
      >
        <div
          style={{
            fontFamily: MONO,
            fontSize: 280,
            fontWeight: 700,
            color: TEAL,
            transform: `scale(${code})`,
            opacity: Math.min(1, code * 2),
          }}
        >
          {"</>"}
        </div>
        <div
          style={{
            fontSize: 190,
            fontWeight: 900,
            direction: t.dir,
            background: `linear-gradient(90deg, ${TEAL}, ${PURPLE})`,
            WebkitBackgroundClip: "text",
            color: "transparent",
            opacity: word,
            transform: `translateX(${(1 - word) * 120 * sign}px)`,
          }}
        >
          {t.justCode}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Step1: React.FC = () => {
  const { t } = useLang();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cmd = "npx create-video";
  const typed = cmd.slice(
    0,
    Math.floor(interpolate(frame, [s(1.2), s(2.4)], [0, cmd.length], clamp)),
  );
  const flow = (d: number) =>
    spring({ frame: frame - s(d), fps, config: { damping: 14 } });
  const card = spring({ frame: frame - s(0.4), fps, config: { damping: 14 } });
  const boxes = [
    { label: "React", color: TEAL, d: 2.6 },
    { label: "Remotion", color: PURPLE, d: 3.2 },
    { label: "MP4", color: ORANGE, d: 3.8 },
  ];
  return (
    <AbsoluteFill>
      <StepTitle n={1} title={t.titles[0]} sub={t.subs[0]} />
      <Visual gap={80}>
        <Card
          style={{
            width: 900,
            opacity: card,
            transform: `translateY(${(1 - card) * 40}px)`,
          }}
        >
          <div style={{ display: "flex", gap: 14, marginBottom: 28 }}>
            {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
              <div
                key={c}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  background: c,
                }}
              />
            ))}
          </div>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 58,
              color: "#e6e8ff",
              direction: "ltr",
            }}
          >
            <span style={{ color: TEAL }}>$ </span>
            {typed}
            <span
              style={{
                opacity: Math.floor(frame / 8) % 2 ? 0 : 1,
                color: TEAL,
              }}
            >
              ▍
            </span>
          </div>
        </Card>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 24,
            direction: "ltr",
          }}
        >
          {boxes.map((b, i) => {
            const p = flow(b.d);
            return (
              <div
                key={b.label}
                style={{ display: "flex", alignItems: "center", gap: 24 }}
              >
                {i > 0 && (
                  <div
                    style={{
                      fontSize: 64,
                      color: "rgba(255,255,255,0.6)",
                      opacity: p,
                    }}
                  >
                    →
                  </div>
                )}
                <div
                  style={{
                    padding: "30px 40px",
                    borderRadius: 24,
                    border: `4px solid ${b.color}`,
                    color: "white",
                    fontSize: 50,
                    fontWeight: 700,
                    transform: `scale(${p})`,
                    background: "rgba(255,255,255,0.04)",
                  }}
                >
                  {b.label}
                </div>
              </div>
            );
          })}
        </div>
      </Visual>
    </AbsoluteFill>
  );
};

const Step2: React.FC = () => {
  const { t } = useLang();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const local = Math.max(0, frame - s(1.0));
  const loop = local % 60;
  const x = interpolate(loop, [0, 30, 60], [0, 1, 0], {
    easing: Easing.inOut(Easing.cubic),
  });
  const card = spring({ frame: frame - s(0.8), fps, config: { damping: 14 } });
  const demo = spring({ frame: frame - s(3.2), fps, config: { damping: 14 } });
  const lines = [
    ["const ", "frame", " = useCurrentFrame();"],
    ["const ", "x", " = interpolate(frame,"],
    ["  [0, 30], [0, 600]);"],
  ];
  return (
    <AbsoluteFill>
      <StepTitle n={2} title={t.titles[1]} sub={t.subs[1]} />
      <Visual gap={40}>
        <Card
          style={{ width: 940, transform: `scale(${card})`, opacity: card }}
        >
          <pre
            style={{
              margin: 0,
              fontFamily: MONO,
              fontSize: 42,
              lineHeight: 1.6,
              color: "#e6e8ff",
              direction: "ltr",
            }}
          >
            {lines.map((l, i) => (
              <div key={i}>
                <span style={{ color: PURPLE }}>{l[0]}</span>
                <span style={{ color: TEAL }}>{l[1] ?? ""}</span>
                {l[2] ?? ""}
              </div>
            ))}
          </pre>
        </Card>
        <Card
          style={{
            width: 940,
            opacity: demo,
            transform: `translateY(${(1 - demo) * 60}px)`,
          }}
        >
          <div
            style={{
              fontFamily: MONO,
              fontSize: 40,
              color: "rgba(255,255,255,0.7)",
              direction: "ltr",
              marginBottom: 26,
            }}
          >
            frame:{" "}
            <span style={{ color: ORANGE }}>
              {String(Math.floor(loop)).padStart(2, "0")}
            </span>
          </div>
          <div style={{ position: "relative", height: 120, direction: "ltr" }}>
            <div
              style={{
                position: "absolute",
                left: x * 720,
                width: 120,
                height: 120,
                borderRadius: 28,
                background: `linear-gradient(135deg, ${PURPLE}, ${TEAL})`,
                transform: `rotate(${x * 180}deg)`,
              }}
            />
          </div>
        </Card>
      </Visual>
    </AbsoluteFill>
  );
};

const Step3: React.FC = () => {
  const { t } = useLang();
  const { visLeft } = useSides();
  const frame = useCurrentFrame();
  const apart = interpolate(
    frame,
    [s(1.6), s(2.6), s(5.6), s(6.6)],
    [0, 1, 1, 0],
    { ...clamp, easing: ease },
  );
  const show = interpolate(frame, [s(0.6), s(1.4)], [0, 1], clamp);
  const LW = 152 * 2.4;
  const LH = 162 * 2.4;
  const PANEL_H = 790;
  const PANEL_TOP = CONTENT_TOP + 10;
  const layer = (
    src: string,
    dx: number,
    dy: number,
    label: string,
    color: string,
    delay: number,
  ) => {
    const lab = interpolate(
      frame,
      [s(delay), s(delay + 0.4), s(5.4), s(5.8)],
      [0, 1, 1, 0],
      clamp,
    );
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `translate(${dx * apart}px, ${dy * apart}px) rotate(${dx * apart * 0.02}deg)`,
        }}
      >
        <Img src={staticFile(src)} style={{ width: "100%", height: "100%" }} />
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: dy < 0 ? -80 : LH + 10,
            transform: "translateX(-50%)",
            whiteSpace: "nowrap",
            padding: "10px 26px",
            borderRadius: 999,
            border: `3px solid ${color}`,
            color: "#2a2540",
            background: "white",
            fontSize: 38,
            fontWeight: 700,
            direction: t.dir,
            fontFamily: FONT,
            opacity: lab,
          }}
        >
          {label}
        </div>
      </div>
    );
  };
  return (
    <AbsoluteFill>
      <StepTitle n={3} title={t.titles[2]} sub={t.subs[2]} />
      <div
        style={{
          position: "absolute",
          top: PANEL_TOP,
          left: visLeft,
          width: VIS_WIDTH,
          height: PANEL_H,
          borderRadius: 48,
          background: "linear-gradient(180deg, #ffffff, #f1eef8)",
          boxShadow: `0 0 120px ${PURPLE}55`,
          opacity: show,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: PANEL_TOP + (PANEL_H - LH) / 2 + 70,
          left: visLeft + (VIS_WIDTH - LW) / 2,
          width: LW,
          height: LH,
          opacity: show,
        }}
      >
        {layer("logo/left.png", -280, 30, t.layers[0], PURPLE, 2.2)}
        {layer("logo/right.png", 280, 30, t.layers[1], TEAL, 3.2)}
        {layer("logo/arrows.png", 0, -150, t.layers[2], ORANGE, 4.2)}
      </div>
    </AbsoluteFill>
  );
};

const Step4: React.FC = () => {
  const { t } = useLang();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const wave = spring({ frame: frame - s(1.0), fps, config: { damping: 14 } });
  const progress = interpolate(frame, [s(3.5), s(7.2)], [0, 100], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });
  const done = spring({ frame: frame - s(7.2), fps, config: { damping: 9 } });
  return (
    <AbsoluteFill>
      <StepTitle n={4} title={t.titles[3]} sub={t.subs[3]} />
      <Visual gap={44}>
        <Card
          style={{
            width: 940,
            height: 220,
            display: "flex",
            alignItems: "center",
            gap: 10,
            opacity: wave,
            direction: "ltr",
          }}
        >
          {new Array(48).fill(0).map((_, i) => {
            const h =
              24 +
              Math.abs(
                Math.sin(i * 0.7 + frame * 0.25) *
                  Math.cos(i * 0.31 + frame * 0.11),
              ) *
                130 *
                wave;
            return (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: h,
                  borderRadius: 6,
                  background: i % 3 === 0 ? ORANGE : i % 2 ? TEAL : PURPLE,
                }}
              />
            );
          })}
        </Card>
        <Card style={{ width: 940 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              color: "white",
              fontSize: 44,
              fontFamily: MONO,
              direction: "ltr",
              marginBottom: 26,
            }}
          >
            <span>Rendering… 30 FPS</span>
            <span style={{ color: TEAL }}>{Math.round(progress)}%</span>
          </div>
          <div
            style={{
              height: 30,
              borderRadius: 15,
              background: "rgba(255,255,255,0.1)",
              overflow: "hidden",
              direction: "ltr",
            }}
          >
            <div
              style={{
                width: `${progress}%`,
                height: "100%",
                background: `linear-gradient(90deg, ${PURPLE}, ${TEAL})`,
              }}
            />
          </div>
        </Card>
        <div
          style={{
            fontSize: 84,
            fontWeight: 900,
            color: "white",
            transform: `scale(${done})`,
            fontFamily: MONO,
          }}
        >
          ✓ video.mp4
        </div>
      </Visual>
    </AbsoluteFill>
  );
};

const Outro: React.FC = () => {
  const { t } = useLang();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const q = spring({ frame, fps, config: { damping: 14 } });
  const logo = spring({ frame: frame - s(1.9), fps, config: { damping: 12 } });
  const final = spring({ frame: frame - s(4.0), fps, config: { damping: 10 } });
  return (
    <AbsoluteFill style={{ fontFamily: FONT, direction: t.dir }}>
      <div
        style={{
          position: "absolute",
          top: 190,
          width: "100%",
          textAlign: "center",
          fontSize: 80,
          fontWeight: 800,
          color: "white",
          opacity: q,
          transform: `translateY(${(1 - q) * -40}px)`,
        }}
      >
        {t.outroQ}
      </div>
      <div
        style={{
          position: "absolute",
          top: 360,
          width: "100%",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: 110,
        }}
      >
        <div
          style={{
            fontSize: 170,
            fontWeight: 900,
            transform: `scale(${final})`,
            background: `linear-gradient(90deg, ${TEAL}, ${PURPLE}, ${ORANGE})`,
            WebkitBackgroundClip: "text",
            color: "transparent",
            whiteSpace: "nowrap",
          }}
        >
          {t.outroFinal}
        </div>
        <div
          style={{
            width: 640,
            padding: "36px 50px",
            borderRadius: 48,
            background: "white",
            transform: `scale(${logo})`,
            boxShadow: `0 0 120px ${PURPLE}88`,
          }}
        >
          <div style={{ height: 250, overflow: "hidden" }}>
            <Img
              src={staticFile("logo/original.png")}
              style={{ width: "100%", display: "block", marginTop: -140 }}
            />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Captions: React.FC = () => {
  const { t: tr } = useLang();
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const cap = tr.captions.find(([a, b]) => t >= a && t < b + 0.25);
  if (!cap) return null;
  const local = frame - s(cap[0]);
  const p = interpolate(local, [0, 5], [0, 1], clamp);
  return (
    <div
      style={{
        position: "absolute",
        bottom: 56,
        left: 160,
        right: 160,
        display: "flex",
        justifyContent: "center",
        direction: tr.dir,
        fontFamily: FONT,
      }}
    >
      <div
        style={{
          background: "rgba(0,0,0,0.6)",
          color: "white",
          fontSize: 48,
          fontWeight: 700,
          lineHeight: 1.3,
          padding: "16px 36px",
          borderRadius: 22,
          textAlign: "center",
          opacity: p,
          transform: `translateY(${(1 - p) * 14}px)`,
        }}
      >
        {cap[2]}
      </div>
    </div>
  );
};

const MUSIC_FADE_IN = s(1.5);
const MUSIC_FADE_OUT = s(3);
const musicVolume = (f: number) =>
  interpolate(
    f,
    [0, MUSIC_FADE_IN, DURATION - MUSIC_FADE_OUT, DURATION],
    [0, MUSIC_VOLUME, MUSIC_VOLUME, 0],
    clamp,
  );

export const ExplainerWide: React.FC<{ lang: Lang }> = ({ lang }) => {
  const seq = (key: keyof typeof SCENES, C: React.FC) => {
    const [a, b] = SCENES[key];
    const dur = s(b) - s(a);
    return (
      <Sequence key={key} from={s(a)} durationInFrames={dur}>
        <FadeWrap dur={dur}>
          <C />
        </FadeWrap>
      </Sequence>
    );
  };
  return (
    <LangContext.Provider value={lang}>
      <AbsoluteFill>
        <Background />
        {seq("intro", Intro)}
        {seq("step1", Step1)}
        {seq("step2", Step2)}
        {seq("step3", Step3)}
        {seq("step4", Step4)}
        {seq("outro", Outro)}
        <Captions />
        <Audio src={staticFile(STRINGS[lang].narration)} />
        <Audio src={staticFile("explainer/music.mp3")} volume={musicVolume} />
      </AbsoluteFill>
    </LangContext.Provider>
  );
};

export const ExplainerWideComposition: React.FC = () => (
  <>
    <Composition
      id="ExplainerWide"
      component={ExplainerWide}
      defaultProps={{ lang: "he" as Lang }}
      durationInFrames={DURATION}
      fps={FPS}
      width={W}
      height={H}
    />
    <Composition
      id="ExplainerWideEn"
      component={ExplainerWide}
      defaultProps={{ lang: "en" as Lang }}
      durationInFrames={DURATION}
      fps={FPS}
      width={W}
      height={H}
    />
  </>
);
