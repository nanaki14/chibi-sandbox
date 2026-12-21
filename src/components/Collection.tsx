import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef } from "react";
import { CATEGORY_LABELS, type Trivia } from "../data/trivia.ts";

interface Props {
  open: boolean;
  items: readonly Trivia[];
  heard: ReadonlySet<number>;
  onClose: () => void;
  /** Plays one heard trivia again. */
  onPlay: (trivia: Trivia) => void;
}

const INK = "#2b2024";
const ACCENT = "#f2b33d";
const MOBILE = "@media (max-width: 720px)";

/** Every trivia by number: the heard ones in full, the rest as ？？？ until they come up. */
export function Collection({ open, items, heard, onClose, onPlay }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  const count = items.filter((t) => heard.has(t.id)).length;

  return (
    <dialog
      ref={dialog}
      {...stylex.props(styles.dialog)}
      aria-labelledby="collection-title"
      // Escape and the close button both end here, so the parent's state stays in step.
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog itself.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div {...stylex.props(styles.inner)}>
        <header {...stylex.props(styles.header)}>
          <h2 id="collection-title" {...stylex.props(styles.title)}>
            コレクション
          </h2>
          <span {...stylex.props(styles.count)}>
            {count} / {items.length}
          </span>
          <button type="button" {...stylex.props(styles.close)} onClick={onClose}>
            閉じる
          </button>
        </header>
        <div
          {...stylex.props(styles.meter)}
          role="progressbar"
          aria-label="集めた雑学"
          aria-valuemin={0}
          aria-valuemax={items.length}
          aria-valuenow={count}
        >
          <div {...stylex.props(styles.meterFill)} style={{ width: `${(count / items.length) * 100}%` }} />
        </div>
        <ol {...stylex.props(styles.list)}>
          {items.map((trivia) => {
            const number = `No.${String(trivia.id).padStart(3, "0")}`;
            if (!heard.has(trivia.id)) {
              return (
                <li key={trivia.id} {...stylex.props(styles.card, styles.cardLocked)} aria-label={`${number} まだ聞いてない`}>
                  <span {...stylex.props(styles.number)}>{number}</span>
                  <span {...stylex.props(styles.locked)} aria-hidden>
                    ？？？
                  </span>
                </li>
              );
            }
            return (
              <li key={trivia.id} {...stylex.props(styles.card)}>
                <div {...stylex.props(styles.cardHead)}>
                  <span {...stylex.props(styles.number)}>{number}</span>
                  <span {...stylex.props(styles.tag)}>{CATEGORY_LABELS[trivia.category]}</span>
                </div>
                <p {...stylex.props(styles.text)}>{trivia.text}</p>
                <div {...stylex.props(styles.actions)}>
                  <button type="button" {...stylex.props(styles.play)} onClick={() => onPlay(trivia)}>
                    もう一回聞く
                  </button>
                  <a href={trivia.source} target="_blank" rel="noreferrer" {...stylex.props(styles.source)}>
                    出典
                  </a>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </dialog>
  );
}

const styles = stylex.create({
  dialog: {
    width: "min(760px, calc(100vw - 24px))",
    maxWidth: "none",
    height: "min(88dvh, 900px)",
    maxHeight: "none",
    padding: 0,
    borderWidth: 3,
    borderStyle: "solid",
    borderColor: INK,
    borderRadius: { default: 24, [MOBILE]: 18 },
    backgroundColor: "#fffdf8",
    color: INK,
    boxShadow: `6px 6px 0 ${INK}`,
    overflow: "hidden",
    "::backdrop": {
      backgroundColor: "rgba(43, 32, 36, 0.45)",
    },
  },
  inner: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    paddingBlock: 14,
    paddingInline: { default: 20, [MOBILE]: 14 },
  },
  title: {
    margin: 0,
    fontSize: { default: 22, [MOBILE]: 18 },
    fontWeight: 800,
  },
  count: {
    fontSize: 15,
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
  },
  close: {
    marginLeft: "auto",
    minHeight: 40,
    paddingInline: 16,
    borderRadius: 999,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: INK,
    backgroundColor: "#fff",
    color: INK,
    fontSize: 14,
    fontWeight: 700,
    cursor: "pointer",
  },
  meter: {
    height: 10,
    marginInline: { default: 20, [MOBILE]: 14 },
    marginBottom: 12,
    borderRadius: 999,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: INK,
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  meterFill: {
    height: "100%",
    backgroundColor: ACCENT,
  },
  list: {
    flex: 1,
    margin: 0,
    paddingBlock: 4,
    paddingInline: { default: 20, [MOBILE]: 14 },
    paddingBottom: 20,
    listStyle: "none",
    overflowY: "auto",
    overscrollBehavior: "contain",
    display: "grid",
    gridTemplateColumns: { default: "repeat(2, minmax(0, 1fr))", [MOBILE]: "minmax(0, 1fr)" },
    alignContent: "start",
    gap: 12,
  },
  card: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: INK,
    backgroundColor: "#fff",
  },
  cardLocked: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ece6dc",
    borderStyle: "dashed",
    color: "#8a7f76",
  },
  cardHead: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  number: {
    fontSize: 13,
    fontWeight: 800,
    fontVariantNumeric: "tabular-nums",
  },
  tag: {
    paddingBlock: 2,
    paddingInline: 10,
    borderRadius: 999,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: INK,
    backgroundColor: ACCENT,
    fontSize: 12,
    fontWeight: 700,
  },
  locked: {
    fontSize: 18,
    fontWeight: 800,
    letterSpacing: "0.2em",
  },
  text: {
    margin: 0,
    fontSize: 15,
    lineHeight: 1.7,
  },
  actions: {
    display: "flex",
    alignItems: "center",
    gap: 14,
  },
  play: {
    minHeight: 36,
    paddingInline: 14,
    borderRadius: 999,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: INK,
    backgroundColor: ACCENT,
    color: INK,
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
  },
  source: {
    color: INK,
    fontSize: 13,
  },
});
