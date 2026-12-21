import * as stylex from "@stylexjs/stylex";
import { useState } from "react";
import type { VoiceSettings } from "./speech/protocol.ts";
import { useSpeaker } from "./speech/useSpeaker.ts";
import { NARRATOR_VOICE } from "./speech/voice.ts";

// 開発環境の疎通確認と声の調整用の画面。本実装はこのあと作る。
const SAMPLE = "ねえ知ってた？カタツムリの歯って1万本以上あるんだって。マジで多すぎじゃない？";

const PRESETS: { label: string; settings: VoiceSettings }[] = [
  { label: "採用設定", settings: NARRATOR_VOICE },
  { label: "mio そのまま", settings: { voice: "mio", speed: 1, pitchShift: 0, pitchRange: 1 } },
  { label: "お姉さん（少し低め）", settings: { voice: "mio", speed: 0.92, pitchShift: -0.3, pitchRange: 0.9 } },
  { label: "お姉さん（低め・落ち着き）", settings: { voice: "mio", speed: 0.88, pitchShift: -0.5, pitchRange: 0.8 } },
  { label: "yamato そのまま", settings: { voice: "yamato", speed: 1, pitchShift: 0, pitchRange: 1 } },
];

export function VoiceTuner() {
  const { status, progress, voices, error, speak } = useSpeaker();
  const [settings, setSettings] = useState<VoiceSettings>(NARRATOR_VOICE);
  const [text, setText] = useState(SAMPLE);

  const slider = (key: "speed" | "pitchShift" | "pitchRange", label: string, min: number, max: number) => (
    <label {...stylex.props(styles.row)}>
      <span {...stylex.props(styles.label)}>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={0.05}
        value={settings[key]}
        onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })}
      />
      <span {...stylex.props(styles.value)}>{settings[key].toFixed(2)}</span>
    </label>
  );

  return (
    <main {...stylex.props(styles.page)}>
      <img src="/character/standing.webp" alt="" {...stylex.props(styles.character)} />
      <section {...stylex.props(styles.panel)}>
        <h1 {...stylex.props(styles.title)}>カスの雑学（声の調整）</h1>
        <p>
          status: {status}
          {status === "loading" && ` (${Math.round(progress * 100)}%)`}
        </p>
        {error && <p {...stylex.props(styles.error)}>{error}</p>}

        <div {...stylex.props(styles.presets)}>
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              {...stylex.props(styles.chip)}
              onClick={() => setSettings(preset.settings)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <label {...stylex.props(styles.row)}>
          <span {...stylex.props(styles.label)}>声</span>
          <select value={settings.voice} onChange={(e) => setSettings({ ...settings, voice: e.target.value })}>
            {(voices.length ? voices : ["mio"]).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {slider("pitchShift", "声の高さ", -1, 0.5)}
        {slider("pitchRange", "抑揚", 0.3, 1.5)}
        {slider("speed", "速さ", 0.6, 1.4)}

        <textarea {...stylex.props(styles.text)} rows={3} value={text} onChange={(e) => setText(e.target.value)} />
        <button
          type="button"
          {...stylex.props(styles.button)}
          disabled={status !== "ready"}
          onClick={() => void speak(text, settings)}
        >
          読み上げテスト
        </button>
        <code {...stylex.props(styles.code)}>{JSON.stringify(settings)}</code>
      </section>
    </main>
  );
}

const styles = stylex.create({
  page: {
    minHeight: "100dvh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 32,
    padding: 24,
    fontFamily: "system-ui, sans-serif",
    backgroundColor: "#1b1b1f",
    color: "#f5f0e6",
  },
  character: {
    height: "min(90dvh, 720px)",
    width: "auto",
  },
  panel: {
    display: "grid",
    gap: 12,
    width: 420,
  },
  title: {
    fontSize: 24,
    margin: 0,
    color: "#f2c14e",
  },
  presets: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingBlock: 6,
    paddingInline: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#f2c14e",
    backgroundColor: { default: "transparent", ":hover": "#f2c14e33" },
    color: "#f5f0e6",
    cursor: "pointer",
  },
  row: {
    display: "grid",
    gridTemplateColumns: "80px 1fr 48px",
    alignItems: "center",
    gap: 8,
  },
  label: {
    fontSize: 14,
  },
  value: {
    fontVariantNumeric: "tabular-nums",
    textAlign: "right",
  },
  text: {
    fontSize: 14,
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#2a2a30",
    color: "#f5f0e6",
    borderColor: "#444",
  },
  error: {
    color: "#ff6b6b",
  },
  button: {
    paddingBlock: 12,
    paddingInline: 24,
    borderRadius: 999,
    borderStyle: "none",
    fontSize: 16,
    cursor: { default: "pointer", ":disabled": "not-allowed" },
    backgroundColor: { default: "#f2c14e", ":disabled": "#555" },
    color: "#1b1b1f",
  },
  code: {
    fontSize: 12,
    opacity: 0.7,
  },
});
