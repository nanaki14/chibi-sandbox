// Node smoke test: loads chibi-tts (fetched from Hugging Face), speaks text with each voice,
// and writes WAV files to the given directory so they can be listened to.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { load } from "chibi-runtime/tts";

const outDir = process.argv[2] ?? "tmp-tts";
const text = process.argv[3] ?? "カタツムリの歯は1万本以上あるそうです。";

function wav(samples: Float32Array, sampleRate: number): Uint8Array {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const ascii = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) data.setUint8(offset + i, s.charCodeAt(i));
  };
  ascii(0, "RIFF");
  data.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, sampleRate, true);
  data.setUint32(28, sampleRate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  ascii(36, "data");
  data.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => data.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return new Uint8Array(data.buffer);
}

const started = performance.now();
const speaker = await load("chibi-tts", { cache: false });
console.log(`loaded in ${Math.round(performance.now() - started)} ms; voices: ${speaker.voices.join(", ")}; ${speaker.sampleRate} Hz`);

await mkdir(outDir, { recursive: true });
for (const voice of speaker.voices) {
  const t = performance.now();
  const { audio, sampleRate, phonemes } = speaker.speak(text, { voice });
  const seconds = audio.length / sampleRate;
  console.log(`${voice}: ${seconds.toFixed(2)} s of audio in ${Math.round(performance.now() - t)} ms`);
  for (const p of phonemes) console.log(`  ${p.sentence} -> ${p.text}`);
  await writeFile(join(outDir, `${voice}.wav`), wav(audio, sampleRate));
}
