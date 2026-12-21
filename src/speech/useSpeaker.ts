import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceSettings, WorkerRequest, WorkerResponse } from "./protocol.ts";

export type SpeakerStatus = "loading" | "ready" | "speaking" | "error";

export interface SpeakHandlers {
  /** Called when playback starts, with the clip's length in seconds. */
  onStart?: (seconds: number) => void;
}

/**
 * iOS Safari mutes Web Audio while the ringer switch is on silent. Declaring the page a "playback" session
 * (Safari 17+) lets it play like a media app does; other browsers have no audioSession and skip this.
 */
function preferPlaybackSession() {
  const session: unknown = Reflect.get(navigator, "audioSession");
  if (typeof session === "object" && session !== null) Reflect.set(session, "type", "playback");
}

/** Runs chibi-tts in a Web Worker and plays its 24 kHz output through an AudioContext. */
export function useSpeaker() {
  const worker = useRef<Worker | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const pending = useRef(new Map<number, (audio: Float32Array, sampleRate: number) => void>());
  const current = useRef<{ source: AudioBufferSourceNode | null; cancel: () => void } | null>(null);
  const nextId = useRef(0);
  const [status, setStatus] = useState<SpeakerStatus>("loading");
  const [progress, setProgress] = useState(0);
  const [voices, setVoices] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const w = new Worker(new URL("./tts.worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.addEventListener("message", (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      switch (message.type) {
        case "progress":
          setProgress(message.fraction);
          break;
        case "ready":
          setVoices(message.voices);
          setStatus("ready");
          break;
        case "audio":
          pending.current.get(message.id)?.(message.audio, message.sampleRate);
          pending.current.delete(message.id);
          break;
        case "error":
          setError(message.message);
          setStatus("error");
          break;
      }
    });
    w.postMessage({ type: "load" } satisfies WorkerRequest);
    return () => w.terminate();
  }, []);

  /** Stops what is playing; its speak() promise resolves with false. */
  const stop = useCallback(() => {
    current.current?.cancel();
    current.current = null;
  }, []);

  /**
   * Speaks `text` and resolves when playback ends: true when it finished, false when stop() or another speak()
   * cut it short. Call it from a user gesture the first time, for autoplay policies.
   */
  const speak = useCallback(
    async (text: string, settings: VoiceSettings, handlers: SpeakHandlers = {}): Promise<boolean> => {
      const w = worker.current;
      if (!w) return false;
      stop();
      let cancelled = false;
      const playing: { source: AudioBufferSourceNode | null; cancel: () => void } = {
        source: null,
        cancel: () => {
          cancelled = true;
          playing.source?.stop();
        },
      };
      current.current = playing;

      if (!audioContext.current) {
        preferPlaybackSession();
        audioContext.current = new AudioContext();
      }
      const ctx = audioContext.current;
      await ctx.resume();
      setStatus("speaking");

      const id = nextId.current++;
      const { audio, sampleRate } = await new Promise<{ audio: Float32Array; sampleRate: number }>((resolve) => {
        pending.current.set(id, (a, rate) => resolve({ audio: a, sampleRate: rate }));
        w.postMessage({ type: "speak", id, text, settings } satisfies WorkerRequest);
      });
      if (cancelled) return false;

      const buffer = ctx.createBuffer(1, audio.length, sampleRate);
      buffer.copyToChannel(new Float32Array(audio), 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      playing.source = source;
      await new Promise<void>((resolve) => {
        source.addEventListener("ended", () => resolve());
        source.start();
        handlers.onStart?.(buffer.duration);
      });
      if (current.current === playing) {
        current.current = null;
        setStatus("ready");
      }
      return !cancelled;
    },
    [stop],
  );

  return { status, progress, voices, error, speak, stop };
}
