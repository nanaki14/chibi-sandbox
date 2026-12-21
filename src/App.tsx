import * as stylex from "@stylexjs/stylex";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { VerticalText } from "./components/VerticalText.tsx";
import { CATEGORY_LABELS, TRIVIA, createDeck, type Trivia } from "./data/trivia.ts";
import { useSpeaker } from "./speech/useSpeaker.ts";
import { NARRATOR_VOICE } from "./speech/voice.ts";

type Mode = "manual" | "auto";

const GREETING = "ねえ、ヒマ？人生の役に立たない雑学、聞いてく？";
/** Pause between trivia in auto mode. */
const AUTO_GAP_MS = 1800;

export function App() {
  const { status, progress, error, needsTap, speak, stop } = useSpeaker();
  const deck = useMemo(() => createDeck(TRIVIA), []);
  const [mode, setMode] = useState<Mode>("manual");
  const [current, setCurrent] = useState<Trivia | null>(null);
  const [heard, setHeard] = useState(0);
  const [revealed, setRevealed] = useState(GREETING.length);
  const modeRef = useRef<Mode>(mode);
  const autoTimer = useRef<number | undefined>(undefined);
  const revealFrame = useRef<number | undefined>(undefined);

  const text = current?.text ?? GREETING;
  const speaking = status === "speaking";

  // The bubble's width follows the number of vertical columns. Browsers size a vertical-rl box inside a
  // horizontal one differently (Safari leaves it too narrow and the columns spill out to the left), so the
  // columns are measured after layout and the width set from them. Hidden characters are laid out too, so
  // one measurement per text covers the whole reveal.
  //
  // It is measured again whenever the page's layout changes: the character image or a font may finish
  // loading after the first measurement, and a measurement taken before that stays too narrow.
  const textRef = useRef<HTMLParagraphElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  //
  // The width comes from where the characters are, not from the box's own size or scrollWidth, which Safari
  // reports differently: the columns run leftward from the right edge whatever the box's width, so the
  // distance between the outermost characters gives the column count, and the width is that many line pitches.
  useLayoutEffect(() => {
    const fit = () => {
      const element = textRef.current;
      if (!element || text.length === 0) return;
      const range = document.createRange();
      range.selectNodeContents(element);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      if (rects.length === 0) return;
      const style = getComputedStyle(element);
      const pitch = Number.parseFloat(style.lineHeight);
      const glyph = Number.parseFloat(style.fontSize);
      if (!(pitch > 0 && glyph > 0)) return;
      const extent = Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left));
      const columns = Math.max(1, Math.round((extent - glyph) / pitch) + 1);
      const width = `${Math.ceil(columns * pitch)}px`;
      if (element.style.width !== width) element.style.width = width;
    };
    fit();
    // Anything that can move the characters: the text box's height (it follows the viewport), the
    // character image, fonts, the window, and a page restored from the back-forward cache.
    const observer = new ResizeObserver(fit);
    if (textRef.current) observer.observe(textRef.current);
    if (stageRef.current) observer.observe(stageRef.current);
    void document.fonts.ready.then(fit);
    const frame = requestAnimationFrame(fit);
    window.addEventListener("resize", fit);
    window.addEventListener("pageshow", fit);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", fit);
      window.removeEventListener("pageshow", fit);
    };
  }, [text]);

  const reveal = useCallback((length: number, seconds: number) => {
    if (revealFrame.current !== undefined) cancelAnimationFrame(revealFrame.current);
    const started = performance.now();
    const tick = (now: number) => {
      const fraction = Math.min(1, (now - started) / 1000 / seconds);
      setRevealed(Math.ceil(length * fraction));
      if (fraction < 1) revealFrame.current = requestAnimationFrame(tick);
    };
    revealFrame.current = requestAnimationFrame(tick);
  }, []);

  /** Ends the typewriter at once and shows the whole text: for a stop, not for the next trivia. */
  const showAll = useCallback((length: number) => {
    if (revealFrame.current !== undefined) cancelAnimationFrame(revealFrame.current);
    revealFrame.current = undefined;
    setRevealed(length);
  }, []);

  const playNextRef = useRef<() => Promise<void>>(async () => {});
  // Counts playNext calls, so a call that a newer one replaced leaves the screen to it.
  const playCount = useRef(0);
  const playNext = useCallback(async () => {
    window.clearTimeout(autoTimer.current);
    const call = ++playCount.current;
    const trivia = deck.next();
    setCurrent(trivia);
    setHeard((n) => n + 1);
    setRevealed(0);
    const finished = await speak(trivia.text, NARRATOR_VOICE, {
      onStart: (seconds) => reveal(trivia.text.length, seconds),
    });
    if (call !== playCount.current) return;
    // Stopped, interrupted or refused: no more typing, the whole text stays up.
    if (!finished) showAll(trivia.text.length);
    if (finished && modeRef.current === "auto") {
      autoTimer.current = window.setTimeout(() => void playNextRef.current(), AUTO_GAP_MS);
    }
  }, [deck, reveal, showAll, speak]);
  useEffect(() => {
    playNextRef.current = playNext;
  }, [playNext]);

  const changeMode = (next: Mode) => {
    setMode(next);
    modeRef.current = next;
    window.clearTimeout(autoTimer.current);
    // Switching to auto while idle starts right away; while speaking, the loop picks up when it ends.
    if (next === "auto" && status === "ready" && current) void playNext();
  };

  // Auto mode, idle after a stop: nothing to resume, so the next click on 次 restarts the loop.
  useEffect(
    () => () => {
      window.clearTimeout(autoTimer.current);
      if (revealFrame.current !== undefined) cancelAnimationFrame(revealFrame.current);
    },
    [],
  );

  // Leaving the page (another app, another tab) stops the speech and the auto loop. iOS would cut the audio
  // anyway; stopping here keeps the screen in step, and a tap on 次 starts again on return.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") return;
      window.clearTimeout(autoTimer.current);
      stop();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [stop]);

  const stopAll = () => {
    window.clearTimeout(autoTimer.current);
    stop();
    showAll(text.length);
  };

  const loading = status === "loading";
  const buttonLabel = loading
    ? `声の準備中 ${Math.round(progress * 100)}%`
    : needsTap
      ? "タップで再開"
      : current === null
        ? "聞く"
        : mode === "auto"
          ? "次へスキップ"
          : "次の雑学";

  return (
    <main {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.stage)}>
        <div ref={stageRef} {...stylex.props(styles.figure)}>
          <img
            src="/character/standing.webp"
            // The image's own size, so its box has the right shape before it loads.
            width={1024}
            height={1536}
            alt="金髪ウルフカットのお姉さん"
            {...stylex.props(styles.character, speaking && styles.characterTalking)}
          />
          <div {...stylex.props(styles.bubbleWrap)}>
            <div {...stylex.props(styles.bubble)} aria-live="polite">
              {current && <span {...stylex.props(styles.tag)}>{CATEGORY_LABELS[current.category]}</span>}
              <p ref={textRef} {...stylex.props(styles.bubbleText)} aria-label={text}>
                <VerticalText text={text} revealed={revealed} />
              </p>
            </div>
            <span {...stylex.props(styles.tail)} aria-hidden />
            <span {...stylex.props(styles.tailInner)} aria-hidden />
          </div>
        </div>
      </div>

      <footer {...stylex.props(styles.controls)}>
        <div {...stylex.props(styles.modeSwitch)} role="radiogroup" aria-label="再生モード">
          {(["manual", "auto"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              {...stylex.props(styles.modeButton, mode === m && styles.modeButtonActive)}
              onClick={() => changeMode(m)}
            >
              {m === "manual" ? "手動" : "自動"}
            </button>
          ))}
        </div>
        <button
          type="button"
          {...stylex.props(styles.next)}
          disabled={loading || status === "error"}
          onClick={() => void playNext()}
        >
          {buttonLabel}
        </button>
        <button
          type="button"
          {...stylex.props(styles.stop, !speaking && styles.invisible)}
          disabled={!speaking}
          aria-hidden={!speaking}
          onClick={stopAll}
        >
          止める
        </button>
        <div {...stylex.props(styles.meta)}>
          <span>
            {heard}件目 / 全{TRIVIA.length}件
          </span>
          <a
            href={current?.source}
            target="_blank"
            rel="noreferrer"
            {...stylex.props(styles.source, !current && styles.invisible)}
          >
            出典
          </a>
        </div>
      </footer>
      {error && <p {...stylex.props(styles.error)}>{error}</p>}
    </main>
  );
}

const bob = stylex.keyframes({
  "0%": { transform: "translateY(0)" },
  "50%": { transform: "translateY(-6px)" },
  "100%": { transform: "translateY(0)" },
});

const pop = stylex.keyframes({
  "0%": { transform: "scale(0.96)", opacity: 0.6 },
  "100%": { transform: "scale(1)", opacity: 1 },
});

const MOBILE = "@media (max-width: 720px)";
const INK = "#2b2024";
const ACCENT = "#f2b33d";

const styles = stylex.create({
  page: {
    position: "relative",
    minHeight: "100dvh",
    // clip, not hidden: a hidden overflow is still a scroll container, and the character's bob made Chrome
    // scroll it by a few pixels, which shook the whole screen.
    overflow: "clip",
    display: "flex",
    flexDirection: "column",
    fontFamily: '"Hiragino Maru Gothic ProN", "Zen Maru Gothic", "M PLUS Rounded 1c", system-ui, sans-serif',
    color: INK,
    backgroundColor: "#bfe3f5",
    backgroundImage: "url(/background/park.webp)",
    backgroundSize: "cover",
    backgroundPosition: "center bottom",
  },
  stage: {
    flexGrow: 1,
    display: "flex",
    alignItems: "flex-end",
    justifyContent: "center",
    paddingInline: 16,
  },
  // The character anchors the layout; the bubble hangs off its left side and never pushes it around.
  figure: {
    // On phones the figure stops being the bubble's anchor, so the bubble can sit in the page's top-left corner.
    position: { default: "relative", [MOBILE]: "static" },
    // Leaves room on the left for the bubble on wide screens; on phones the character moves right instead.
    marginLeft: { default: "min(24vw, 280px)", [MOBILE]: "auto" },
    marginRight: { default: 0, [MOBILE]: "-14vw" },
  },
  bubbleWrap: {
    position: "absolute",
    // As wide as the bubble needs, not squeezed by the space beside the character.
    width: "max-content",
    top: { default: "4%", [MOBILE]: "max(12px, env(safe-area-inset-top))" },
    right: { default: "76%", [MOBILE]: "auto" },
    left: { default: "auto", [MOBILE]: 12 },
    maxWidth: "calc(100vw - 24px)",
    zIndex: 1,
  },
  bubble: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 8,
    paddingBlock: { default: 20, [MOBILE]: 16 },
    paddingInline: { default: 16, [MOBILE]: 12 },
    borderRadius: { default: 28, [MOBILE]: 22 },
    backgroundColor: "rgba(255, 253, 248, 0.94)",
    borderWidth: 3,
    borderStyle: "solid",
    borderColor: INK,
    boxShadow: `4px 4px 0 ${INK}`,
    animationName: pop,
    animationDuration: "180ms",
  },
  bubbleText: {
    margin: 0,
    writingMode: "vertical-rl",
    textOrientation: "mixed",
    // Fixed height; the width follows the text. The bubble is anchored to the character on its right,
    // so a wider bubble grows to the left and nothing else moves.
    // Taller on phones so a short screen does not need many columns, which would cover the character.
    // With a floor, so a very short screen (a phone on its side) does not turn the text into many short columns.
    height: { default: "clamp(160px, 40dvh, 300px)", [MOBILE]: "clamp(170px, 50dvh, 300px)" },
    fontSize: { default: 18, [MOBILE]: 15 },
    fontWeight: 700,
    lineHeight: 1.7,
    letterSpacing: "0.06em",
  },
  tag: {
    position: "absolute",
    whiteSpace: "nowrap",
    top: -18,
    right: 20,
    paddingBlock: 4,
    paddingInline: 12,
    borderRadius: 999,
    backgroundColor: ACCENT,
    borderWidth: 3,
    borderStyle: "solid",
    borderColor: INK,
    fontSize: 13,
    fontWeight: 700,
  },
  // The tail points right, toward the character: an ink triangle with a smaller paper one over it.
  tail: {
    position: "absolute",
    right: -26,
    // On phones the character's head is lower than the bubble's top, so the tail moves down toward it.
    top: { default: 56, [MOBILE]: "58%" },
    width: 0,
    height: 0,
    borderTopWidth: 13,
    borderBottomWidth: 13,
    borderLeftWidth: 28,
    borderRightWidth: 0,
    borderStyle: "solid",
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: INK,
  },
  tailInner: {
    position: "absolute",
    right: -17,
    top: { default: 62, [MOBILE]: "calc(58% + 6px)" },
    width: 0,
    height: 0,
    borderTopWidth: 7,
    borderBottomWidth: 7,
    borderLeftWidth: 18,
    borderRightWidth: 0,
    borderStyle: "solid",
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: "rgb(255, 253, 248)",
    zIndex: 1,
  },
  character: {
    height: { default: "min(92dvh, 900px)", [MOBILE]: "min(78dvh, 150vw)" },
    width: "auto",
    marginBottom: -12,
    filter: "drop-shadow(0 8px 16px rgba(0, 0, 0, 0.25))",
    userSelect: "none",
    pointerEvents: "none",
  },
  characterTalking: {
    animationName: bob,
    animationDuration: "1.2s",
    animationIterationCount: "infinite",
    animationTimingFunction: "ease-in-out",
  },
  controls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: { default: 20, [MOBILE]: "max(12px, env(safe-area-inset-bottom))" },
    marginInline: "auto",
    width: { default: "max-content", [MOBILE]: "calc(100vw - 24px)" },
    maxWidth: "calc(100vw - 24px)",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: { default: 12, [MOBILE]: 6 },
    paddingBlock: { default: 12, [MOBILE]: 8 },
    paddingInline: { default: 16, [MOBILE]: 10 },
    borderRadius: { default: 999, [MOBILE]: 24 },
    backgroundColor: "rgba(255, 253, 248, 0.88)",
    borderWidth: 3,
    borderStyle: "solid",
    borderColor: INK,
    boxShadow: `4px 4px 0 ${INK}`,
    zIndex: 2,
  },
  modeSwitch: {
    display: "flex",
    borderRadius: 999,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: INK,
    overflow: "hidden",
  },
  modeButton: {
    minHeight: 40,
    paddingBlock: 8,
    paddingInline: { default: 16, [MOBILE]: 12 },
    borderStyle: "none",
    backgroundColor: "transparent",
    color: INK,
    fontFamily: "inherit",
    fontSize: 14,
    fontWeight: 700,
    cursor: "pointer",
  },
  modeButtonActive: {
    backgroundColor: INK,
    color: "#fffdf8",
  },
  next: {
    width: { default: 180, [MOBILE]: 118 },
    // A thumb-sized target on phones.
    minHeight: 48,
    paddingBlock: 12,
    paddingInline: { default: 24, [MOBILE]: 8 },
    borderRadius: 999,
    borderWidth: 3,
    borderStyle: "solid",
    borderColor: INK,
    backgroundColor: { default: ACCENT, ":hover": "#ffc757", ":disabled": "#d9d2c3" },
    color: INK,
    fontFamily: "inherit",
    fontSize: { default: 17, [MOBILE]: 15 },
    fontWeight: 800,
    cursor: { default: "pointer", ":disabled": "wait" },
    transform: { default: "none", ":active": "translateY(2px)" },
  },
  stop: {
    minHeight: 44,
    paddingBlock: 10,
    paddingInline: { default: 16, [MOBILE]: 10 },
    borderRadius: 999,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: INK,
    backgroundColor: "transparent",
    color: INK,
    fontFamily: "inherit",
    fontSize: 14,
    fontWeight: 700,
    cursor: "pointer",
  },
  meta: {
    display: "flex",
    justifyContent: "center",
    gap: 10,
    width: { default: 150, [MOBILE]: "100%" },
    fontSize: { default: 13, [MOBILE]: 12 },
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
  },
  invisible: {
    visibility: "hidden",
  },
  source: {
    color: INK,
  },
  error: {
    position: "absolute",
    left: 16,
    top: 16,
    margin: 0,
    padding: 8,
    borderRadius: 8,
    backgroundColor: "rgba(255, 253, 248, 0.9)",
    color: "#c0392b",
    fontSize: 13,
  },
});
