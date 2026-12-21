import type { VoiceSettings } from "./protocol.ts";

/** The narrator's voice: mio, lowered and slowed a little for a calmer, older-sister tone (decided 2026-12-21). */
export const NARRATOR_VOICE: VoiceSettings = {
  voice: "mio",
  speed: 0.95,
  pitchShift: -0.55,
  pitchRange: 0.85,
};
