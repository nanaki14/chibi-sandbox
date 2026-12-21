export interface VoiceSettings {
  voice: string;
  /** 1 is normal; lower is slower. */
  speed: number;
  /** Shift of the whole pitch contour; 0 keeps the voice, -0.5 is roughly 4 to 5 semitones lower. */
  pitchShift: number;
  /** Scale of the intonation; 1 keeps it, lower is flatter. */
  pitchRange: number;
}

export type WorkerRequest =
  | { type: "load" }
  | { type: "speak"; id: number; text: string; settings: VoiceSettings };

export type WorkerResponse =
  | { type: "progress"; fraction: number }
  | { type: "ready"; voices: string[]; sampleRate: number }
  | { type: "audio"; id: number; audio: Float32Array; sampleRate: number }
  | { type: "error"; id?: number; message: string };
