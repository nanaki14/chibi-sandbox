import * as stylex from "@stylexjs/stylex";
import { Fragment } from "react";

interface Props {
  text: string;
  /** How many characters are shown; the rest keep their place but stay invisible. */
  revealed: number;
}

/**
 * Text for a vertical-rl container. Numbers of up to two digits sit upright across one column (縦中横);
 * longer ones are set upright digit by digit.
 */
/** The text cut into runs of digits and the rest, each with the index of its first character. */
function segments(text: string): { part: string; start: number }[] {
  const parts = text.split(/(\d+)/);
  return parts.map((part, i) => ({ part, start: parts.slice(0, i).join("").length }));
}

export function VerticalText({ text, revealed }: Props) {
  return (
    <>
      {segments(text).map(({ part, start }, i) => {
        if (part === "") return null;
        const isNumber = /^\d+$/.test(part);
        if (isNumber) {
          return (
            <span
              key={i}
              {...stylex.props(
                part.length <= 2 ? styles.tcy : styles.upright,
                start >= revealed && styles.hidden,
              )}
            >
              {part}
            </span>
          );
        }
        const shown = Math.max(0, Math.min(part.length, revealed - start));
        return (
          <Fragment key={i}>
            {part.slice(0, shown)}
            {shown < part.length && <span {...stylex.props(styles.hidden)}>{part.slice(shown)}</span>}
          </Fragment>
        );
      })}
    </>
  );
}

const styles = stylex.create({
  tcy: {
    textCombineUpright: "all",
  },
  upright: {
    textOrientation: "upright",
  },
  hidden: {
    opacity: 0,
  },
});
