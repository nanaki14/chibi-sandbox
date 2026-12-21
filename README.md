# chibi-sandbox

人生の役に立たない「カスの雑学」100件を、金髪ウルフカットのお姉さんがランダムに読み上げてくれる Web アプリ。
音声合成は [chibi-runtime](https://www.npmjs.com/package/chibi-runtime)（日本語 TTS を WebAssembly でブラウザ内実行）を使っている。

## 使い方

```sh
pnpm install
pnpm dev          # http://localhost:5177 など
```

- 「聞く」で読み上げを始める。手動モードは「次の雑学」で1件ずつ、自動モードは読み終わると次の雑学へ進む。
- `/#tune` は声の調整画面。
- 初回は音声モデル（約10MB）を Hugging Face から取得する。
- モデルの検証に `crypto.subtle` を使うため、https か localhost で開く必要がある。LAN の http では動かない。

## スクリプト

| コマンド | 内容 |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm preview` | Vite |
| `pnpm typecheck` | tsrs（TypeScript 7 の Rust 移植）で型チェック |
| `pnpm lint` | oxlint（type-aware） |
| `pnpm check:trivia` | 雑学データの検証と、全件の読み（音素）の出力 |
| `pnpm run deploy` | ビルドして Cloudflare（personal プロファイル）に静的アセットの Worker としてデプロイ。`pnpm deploy` は pnpm 自体のコマンドと被るので `run` を付ける |

公開先: https://kasu-zatsugaku.nanaki-works.workers.dev （noindex）

## 構成

- Vite 8 / React 19 / TypeScript 7 / tsrs / oxlint / StyleX
- `src/speech/`: Web Worker で chibi-tts を動かし、AudioContext で再生する
- `src/data/trivia.json`: 雑学100件（出典 URL 付き）
- `public/`: 立ち絵と背景（ChatGPT で生成）。原本は `art/`
- 調査メモ: [`docs/tech-research.md`](docs/tech-research.md)
