# 技術調査メモ（2026-12-21）

「カスの雑学」を女性キャラがランダムに読み上げるWebアプリのための調査結果。

## chibi-runtime

- npm: `chibi-runtime`（Apache-2.0）。日本語の音声認識・音声合成・読み推定・チャットLLMを、Rust製の小さなWebAssemblyでブラウザ内実行する。サーバー送信なし。
- エントリはモデルごとに分かれている: `chibi-runtime/tts`, `/asr`, `/yomi`, `/llm`。今回使うのは `chibi-runtime/tts` だけ。
- TTS の使い方:
  ```ts
  import { load } from "chibi-runtime/tts";
  const speaker = await load("chibi-tts");          // int4 モデル 3.1MB + chibi-yomi（読み・アクセント）を HF から取得
  const { audio, sampleRate } = speaker.speak("今日はいい天気ですね。", { voice: "mio" });
  // audio: Float32Array（24kHz モノラル）
  ```
- 声は `yamato` と `mio` の2種。推定ピッチの中央値は mio ≈ 340Hz、yamato ≈ 180Hz。女性キャラには `mio` を使う。
- `Speaker.speak()` は高さ・抑揚を 0 / 1 に固定している。低レベルの `synthesizer.synthesize(ids, stress, voice, speed, pitch_shift, pitch_range, seed, noise, phase)` を直接呼べば変えられる（`src/speech/tts.worker.ts`）。mio で pitch_shift -0.5 ≈ 260Hz、-0.75 ≈ 200Hz、-1 ≈ 160Hz。
- **採用した声**（2026-12-21 決定）: `{ voice: "mio", speed: 0.95, pitchShift: -0.55, pitchRange: 0.85 }`。お姉さんっぽく少し低め・ゆっくり。`src/speech/voice.ts` の `NARRATOR_VOICE` に置いている。
- モデルは初回ロード時に Hugging Face から取得し、Cache Storage に保存する（サイズと SHA-256 を毎回検証）。`base` オプションで自前ホストにも切り替えられる。
- wasm は `new URL("../dist/...wasm", import.meta.url)` と動的 import で読み込む。Vite では `optimizeDeps.exclude: ["chibi-runtime"]` にしておけば、dev とビルドの両方で解決できた。
- README の推奨どおり Web Worker で実行している（`src/speech/tts.worker.ts`）。relaxed SIMD 版と SIMD 版の wasm が両方バンドルされ、実行時にどちらかが選ばれる。
- Node 22 以降でも動く。`scripts/tts-smoke.ts` で確認済み（Node 26 で `node scripts/tts-smoke.ts <outDir> [text]`）:
  - ロードは約5.6秒（ネットワーク取得込み、cache: false）
  - 約3秒分の音声の合成に 50〜80ms
- 合成結果の `phonemes` で読みとアクセントを確認できる。誤読チェックにも使える。

### バージョンについて

- 最新は 0.3.0（2026-12-21 04:17 UTC 公開）。ただし `~/.npmrc` の `minimum-release-age=1440`（1日）によって、現在は **0.2.0** が入っている。
- 0.2.0 でも `load` / `speak` / `voices` の API は同じ。0.3.0 では主にリーダー差し替え（`reader` オプション、Mecari 連携）とビルドの再現性が改善されている。2026-12-22 以降なら `pnpm up chibi-runtime` で上げられる。

## ツールチェーン

| 用途 | パッケージ | バージョン | メモ |
|---|---|---|---|
| ビルド | vite | 8.4.4 | Rolldown ベース |
| UI | react / react-dom | 19.3.1 | |
| React プラグイン | @vitejs/plugin-react | 6.3.1 | |
| 型 | typescript | 7.1.2 | ネイティブ版 TS 7（エディタ / `tsc` 用） |
| 型チェック | tsrs | 7.1.0 | oxc-project による TS 7 の Rust 移植。`tsrs -b --noEmit` を `pnpm typecheck` で実行 |
| Lint | oxlint | 1.98.0 | `.oxlintrc.json`。`pnpm lint` は `oxlint --type-aware --type-check`（TSRS_FAST=1）。tsrs が入っていると、型認識ルールのバックエンドに `tsrs-lint` が使われる |
| CSS | @stylexjs/stylex + @stylexjs/unplugin | 0.19.2 | `@stylexjs/unplugin/vite` を使う。`unplugin@^2.3.11` を peer として明示的に追加 |

### ハマりどころ

- `@stylexjs/unplugin` の peer は `unplugin@^2.3.11`。3.x を入れると `strict-peer-dependencies` で警告が出る。
- `stylex.vite()` の型が default export 側に生えていないため、`import stylex from "@stylexjs/unplugin/vite"` を使う。tsconfig.node は `moduleResolution: "bundler"` にする。
- StyleX のビルド CSS は、既存の CSS アセットに追記される。CSS アセットが無いと `stylex.css` が単独で出力されるが、HTML にリンクされない。そのため `src/index.css` を import している。
- dev では `devMode: "full"` のとき、プラグインが `/virtual:stylex.css` とランタイムを HTML に自動注入する。
- oxlint の `react/react-in-jsx-scope`（新 JSX ランタイムでは不要）と `unicorn/require-post-message-target-origin`（Worker の postMessage で誤検知）は off にしている。

## 動作確認（2026-12-21）

- `pnpm typecheck` / `pnpm lint`（type-aware）/ `pnpm build`: すべて成功
- `pnpm dev`: Chrome で Worker の起動、モデルのロード、mio での読み上げ、再生後に ready へ戻ることまで確認
- `pnpm build && pnpm preview`: 同じく読み上げが動き、StyleX の CSS がビルド出力に入ることを確認

## 素材

- 立ち絵: `public/character/standing.webp`（1024×1536、透過、112KB）。原本は `art/character-standing.png`。ChatGPT の画像生成で作ったオリジナルキャラ。金髪ウルフカット、黒のオーバーサイズパーカー、人差し指を立てて豆知識を言うポーズ。
- 背景: `public/background/park.webp`（1536×1024、320KB）。原本は `art/background-park.jpg`。ChatGPT で同じタッチの住宅街の公園を生成した。
- 雑学: `src/data/trivia.json`（100件、各件に根拠URL付き）。口調はですます調ではなく、ギャルっぽい口調で統一（2026-12-21 決定）。`pnpm check:trivia` で件数・形式を検証し、全件を mio で合成して読みを出力する。

## 画面（2026-12-21 時点）

- `/`: 本画面。公園の背景の手前に立ち絵を置き、左に縦書き（`writing-mode: vertical-rl`）の吹き出しを出す。2桁までの数字は縦中横、3桁以上は1桁ずつ正立させる。吹き出しの文字は、音声の長さに合わせて1文字ずつ表示する。
- 再生モード
  - 手動: 「次の雑学」を押すたびに1件ずつ読み上げる。
  - 自動: 読み終わって1.8秒後に次を読む。「次へスキップ」で今の読み上げを止めて次へ進み、「止める」で止まる。
- 並び順はシャッフルした山札。100件を重複なしで一巡したら、シャッフルし直す。
- 吹き出しにはカテゴリのタグ、下部には件数と出典リンクを出す。
- レイアウトは立ち絵が基準。吹き出しは立ち絵の左に絶対配置している。吹き出しの大きさは文字数によらず固定（高さ16em × 幅7段分、em なので文字の大きさに比例）で、文字は常に右上から始まる。縦書きの箱の幅をブラウザに計算させたり、描画後に測ったりする方法は、Safari で幅が小さいまま残る問題が直らなかったのでやめた。雑学は90文字以内（`pnpm check:trivia` で検査）。ボタン列は幅を固定し、「止める」と「出典」は非表示でも場所を残している。
- main は `overflow: clip` にしている。`hidden` だとスクロールコンテナになり、立ち絵のゆれアニメで Chrome が数pxスクロールして、画面全体がガタついた。
- スマホ（幅720px以下）
  - 吹き出しは画面左上に固定し、立ち絵は右寄せで大きめに出す。
  - ボタン列は「モード・次・止める」と「件数・出典」の2段。下端は `env(safe-area-inset-bottom)` でホームバーを避ける。
  - タップ対象は高さ40〜48px。
- iPhone のマナーモードでは Web Audio が無音になる。最初の再生時に `navigator.audioSession.type = "playback"`（Safari 17 以降）を設定して回避している。
- LAN の http（非セキュアコンテキスト）で開くと Cache Storage が使えない。その場合 chibi-runtime はキャッシュなしで動き、毎回モデルを取得する。
- `/#tune`: 声の調整画面。`NARRATOR_VOICE` を決めるのに使った。

## デプロイ（2026-12-21）

- `cf` CLI（`cloudflare.config.ts`）で、静的アセットだけの Worker `kasu-zatsugaku` として personal プロファイルのアカウントに公開した: https://kasu-zatsugaku.nanaki-works.workers.dev
- noindex は2か所で指定している: `index.html` の `<meta name="robots">` と、`public/_headers` の `X-Robots-Tag`。
- **Hugging Face は Referer が `*.workers.dev` のリクエストに 404 を返す**。このため CORS エラーになり、モデルを取得できなかった（`pages.dev` や他のドメインは通る）。`_headers` の `Referrer-Policy: no-referrer` と `<meta name="referrer">` で Referer を送らないようにして解決した。Web Worker の fetch は、worker スクリプトのレスポンスヘッダーのポリシーに従う。独自ドメインに移すときも、この設定は残しておいて問題ない。

## iPhone で音が出なくなる問題（2026-12-21）

- ほかのアプリが音を鳴らすと、ページの AudioContext が中断される。戻ってきても `running` と表示されたまま無音になることがあるので、タップで再生するたびに AudioContext を作り直し、無音のサンプルをタップの中で鳴らしている。タップかどうかは `navigator.userActivation.isActive` で判定する。
- 自動モードのタイマーから呼ぶとき（タップではない）は、動いている AudioContext をそのまま使う。止まっていたら「タップで再開」と表示する。
- 再生中に中断されたら、終了を待たずに待機状態に戻り、全文を表示する。合成に失敗した場合も同じ。

## コレクション（2026-12-21）

- 再生が始まった雑学の ID を localStorage（`kasu-zatsugaku:heard`）に、初めて聞いた順で保存する。ストレージが使えないとき（プライベートモードなど）は、その訪問の間だけ覚える。
- 下のボタン列の「コレクション N/100」から一覧（`<dialog>`）を開く。番号順に100件を並べ、聞いたものは本文・カテゴリ・出典と「もう一回聞く」ボタン、まだのものは「？？？」を表示する。
- ランダムの出し方は変えていない（聞いたものも、まだのものも同じ確率で出る）。
