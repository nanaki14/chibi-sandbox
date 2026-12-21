/// <reference lib="webworker" />
import { limitPeak, load, type Speaker } from "chibi-runtime/tts";
import type { VoiceSettings, WorkerRequest, WorkerResponse } from "./protocol.ts";

declare const self: DedicatedWorkerGlobalScope;

let speaker: Promise<Speaker> | undefined;

const post = (message: WorkerResponse, transfer: Transferable[] = []) => self.postMessage(message, transfer);

function getSpeaker(): Promise<Speaker> {
  speaker ??= load("chibi-tts", { progress: (fraction) => post({ type: "progress", fraction }) });
  return speaker;
}

/** Splits text after 。！？!? the way Speaker.speak() does, adding 。 to a sentence without a final mark. */
function splitSentences(text: string): string[] {
  return (text.match(/[^。！？!?]+[。！？!?]*/g) ?? [])
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0)
    .map((sentence) => (/[。！？!?]$/.test(sentence) ? sentence : `${sentence}。`));
}

/**
 * Speaker.speak() fixes pitch shift and range to 0 and 1, so this calls the synthesizer per utterance
 * with the requested values and joins the results.
 */
function speak(s: Speaker, text: string, { voice, speed, pitchShift, pitchRange }: VoiceSettings): Float32Array {
  const index = s.voices.indexOf(voice);
  if (index < 0) throw new Error(`no voice ${voice}; the voices are ${s.voices.join(", ")}`);
  const chunks = splitSentences(text)
    .flatMap((sentence) => s.utterances(sentence))
    .map((u) =>
      s.synthesizer.synthesize(
        Uint32Array.from(u.ids),
        Uint32Array.from(u.stress),
        index,
        speed,
        pitchShift,
        pitchRange,
        0,
        new Float32Array(0),
        new Float32Array(0),
      ),
    );
  if (chunks.length === 0) throw new Error("chibi-tts reads Japanese sentences only.");
  const audio = new Float32Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    audio.set(chunk, offset);
    offset += chunk.length;
  }
  limitPeak(audio);
  return audio;
}

self.addEventListener("message", async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const s = await getSpeaker();
    if (request.type === "load") {
      post({ type: "ready", voices: s.voices, sampleRate: s.sampleRate });
      return;
    }
    const audio = speak(s, request.text, request.settings);
    post({ type: "audio", id: request.id, audio, sampleRate: s.sampleRate }, [audio.buffer]);
  } catch (error) {
    post({ type: "error", id: request.type === "speak" ? request.id : undefined, message: String(error) });
  }
});
