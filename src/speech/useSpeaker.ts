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
  /** Waiting speak() calls by request id; null when the worker could not synthesize the text. */
  const pending = useRef(new Map<number, (result: { audio: Float32Array; sampleRate: number } | null) => void>());
  const current = useRef<{ source: AudioBufferSourceNode | null; cancel: () => void } | null>(null);
  const nextId = useRef(0);
  const [status, setStatus] = useState<SpeakerStatus>("loading");
  const [progress, setProgress] = useState(0);
  const [voices, setVoices] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** True when the browser would not start audio without a tap, as after another app took the sound on iOS. */
  const [needsTap, setNeedsTap] = useState(false);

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
          pending.current.get(message.id)?.({ audio: message.audio, sampleRate: message.sampleRate });
          pending.current.delete(message.id);
          break;
        case "error":
          // A failed sentence ends only its own speak(); a failed load leaves nothing to speak with.
          if (message.id !== undefined) {
            console.error(message.message);
            pending.current.get(message.id)?.(null);
            pending.current.delete(message.id);
            break;
          }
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
   * A running AudioContext, or null when the browser will not start one right now.
   *
   * On a tap, a new context is made every time, and a silent sample played on it at once: iOS can leave an
   * old context reporting "running" yet silent after another app took the sound, and starts a context
   * for sure only inside the tap. Without a tap (auto mode's timer) the context is kept while it runs;
   * one that stopped cannot be restarted then, and the caller waits for the next tap.
   */
  const runningContext = useCallback(async (): Promise<AudioContext | null> => {
    // Browsers without userActivation keep a running context, as before.
    const tapped = navigator.userActivation?.isActive ?? false;
    let ctx = audioContext.current;
    if (!ctx || tapped || ctx.state !== "running") {
      void ctx?.close().catch(() => {});
      preferPlaybackSession();
      ctx = new AudioContext();
      audioContext.current = ctx;
      const silence = ctx.createBufferSource();
      silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silence.connect(ctx.destination);
      silence.start();
    }
    // resume() can stay pending forever on an interrupted session; give it a while, then report.
    await Promise.race([ctx.resume().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))]);
    return ctx.state === "running" ? ctx : null;
  }, []);

  /**
   * Speaks `text` and resolves when playback ends: true when it finished, false when it did not: stop() or
   * another speak() cut it short, the audio was interrupted, or the browser would not start audio without a tap.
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
      const finish = (finished: boolean) => {
        // Only the latest call owns the status; a call that another speak() replaced leaves it alone.
        if (current.current === playing || current.current === null) {
          if (current.current === playing) current.current = null;
          setStatus("ready");
        }
        return finished && !cancelled;
      };

      setStatus("speaking");
      const ctx = await runningContext();
      if (!ctx) {
        setNeedsTap(true);
        return finish(false);
      }
      setNeedsTap(false);
      if (cancelled) return finish(false);

      const id = nextId.current++;
      const result = await new Promise<{ audio: Float32Array; sampleRate: number } | null>((resolve) => {
        pending.current.set(id, resolve);
        w.postMessage({ type: "speak", id, text, settings } satisfies WorkerRequest);
      });
      if (cancelled || !result || ctx.state !== "running") return finish(false);
      const { audio, sampleRate } = result;

      const buffer = ctx.createBuffer(1, audio.length, sampleRate);
      buffer.copyToChannel(new Float32Array(audio), 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      playing.source = source;
      const completed = await new Promise<boolean>((resolve) => {
        // A context that stops running mid-clip (another app took the audio) never fires "ended".
        const onState = () => {
          if (ctx.state !== "running") {
            source.stop();
            resolve(false);
          }
        };
        ctx.addEventListener("statechange", onState);
        source.addEventListener("ended", () => {
          ctx.removeEventListener("statechange", onState);
          resolve(ctx.state === "running");
        });
        source.start();
        handlers.onStart?.(buffer.duration);
      });
      return finish(completed);
    },
    [runningContext, stop],
  );

  return { status, progress, voices, error, needsTap, speak, stop };
}
