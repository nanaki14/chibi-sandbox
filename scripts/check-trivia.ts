// Validates src/data/trivia.json and runs every entry through chibi-tts (the narrator voice) in Node.
// Pitch settings do not change the reading, so Speaker.speak() is enough to check it.
// Prints each reading so misread numbers, English or rare kanji can be spotted.
//   node scripts/check-trivia.ts            # summary + readings
import { readFile } from "node:fs/promises";
import { load } from "chibi-runtime/tts";
import { NARRATOR_VOICE } from "../src/speech/voice.ts";

type Trivia = { id: number; text: string; category: string; source: string };
const CATEGORIES = new Set(["animal", "food", "history", "language", "body", "space", "law", "japan", "other"]);

const trivia: Trivia[] = JSON.parse(await readFile(new URL("../src/data/trivia.json", import.meta.url), "utf8"));
const problems: string[] = [];
if (trivia.length !== 100) problems.push(`expected 100 entries, got ${trivia.length}`);
const ids = new Set(trivia.map((t) => t.id));
if (ids.size !== trivia.length) problems.push("duplicate ids");
for (const t of trivia) {
  if (!CATEGORIES.has(t.category)) problems.push(`#${t.id}: unknown category ${t.category}`);
  if (!/^https?:\/\//.test(t.source)) problems.push(`#${t.id}: source is not a URL`);
  if (/[A-Za-z%℃（）()「」〜~…]/.test(t.text)) problems.push(`#${t.id}: contains latin letters, symbols or brackets: ${t.text}`);
  // The bubble is a fixed box of 7 columns of 15 characters (src/App.tsx); 90 keeps one column spare.
  if (t.text.length > 90) problems.push(`#${t.id}: ${t.text.length} characters; the bubble holds 90`);
  if (/(です|ます)[。！？]/.test(t.text)) problems.push(`#${t.id}: polite form; use the gal tone: ${t.text}`);
}

const speaker = await load("chibi-tts");
let totalSeconds = 0;
for (const t of trivia) {
  try {
    const { audio, sampleRate, phonemes } = speaker.speak(t.text, { voice: NARRATOR_VOICE.voice, speed: NARRATOR_VOICE.speed });
    const seconds = audio.length / sampleRate;
    totalSeconds += seconds;
    const reading = phonemes.map((p) => p.text.replace(/<bos> |<eos>|[LHF]/g, "").replace(/ /g, "")).join(" | ");
    console.log(`#${t.id} (${seconds.toFixed(1)}s) ${t.text}\n    ${reading}`);
  } catch (error) {
    problems.push(`#${t.id}: speak failed: ${String(error)}`);
  }
}
console.log(`\n${trivia.length} entries, ${(totalSeconds / 60).toFixed(1)} min of audio`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("all OK");
