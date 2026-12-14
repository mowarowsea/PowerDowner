# 3 つのエンジン（aria2 / JD2 / ブラウザ）を Router で振り分け、有料サービスには頼らない

> 状態: 採用
> 日付: 2026-09-09
> 仕様: [README.md](../../README.md)（冒頭）, [ROADMAP.md](../ROADMAP.md)「全体を通して壊してはいけないもの」「起動・終了・再起動は LocalLauncher に任せる」
> 主なコード: `src/router.ts`, `src/engines/`, `src/index.ts`, `src/favicon.ts`

## 決めたこと

- 直リンク・CivitAI は aria2（分割・再開・無限リトライ）、ホスターは JDownloader 2（headless で常駐）、JD2 が扱えない人間判定はブラウザ（Playwright）。
  エンジンは `start / stop / add / cancel / status` を持ち差し替え可能。振り分けは `src/router.ts` に閉じる
- 起動するのは PowerDowner 1 個だけ。aria2 も JD2 も子プロセスとして起動し、終了時に片付ける。起動時に既存の JD2 が応答すれば引き継ぐ。
  LocalLauncher が node をハードキルすると JD2 の終了処理が走らないので、`stop_command` を保険に置く（headless の JD2 は居座っても気付けない）
- 有料サービス（Debrid・プレミアムアカウント・外部 CAPTCHA ソルバー）に依存しない
- 外部に利用中のアップローダを漏らさない（ファビコンを自前で取る）
- 人間が必要な場面を増やさない。増やすなら必ず通知とセット
- Node.js 24 以上だけで動かす（SQLite は内蔵、外部ツールは `tools/` に置くだけ）

## 棄却した案

- 外部 CAPTCHA ソルバー（JD2 の Turnstile 対応は有料 API 前提）— 有料に依存しない。人間が実ブラウザで通し、始まったダウンロードを aria2 が引き継ぐ
