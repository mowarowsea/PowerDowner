# 人間待ちは、ブラウザの画面を映してスマホからタップと文字を送れるようにする

> 状態: 採用
> 日付: 2026-10-11
> 仕様: [README.md](../../README.md)「ブラウザ引き継ぎの流れ」
> 主なコード: `src/engines/browser.ts`, `src/server.ts`, `public/app.js`（`#remote=`）

## 背景

人間判定（CAPTCHA など）は PC の前に居ないと通せず、外出中は放置運用が止まった。

## 決めたこと

ブラウザの画面を映し、スマホからタップと文字入力を送る遠隔操作を付ける。人間待ちの通知からその画面へ飛べる（[2026-12-09_notify_via_hub.md](2026-12-09_notify_via_hub.md)）。

## 棄却した案

- 外部 CAPTCHA ソルバー — 有料サービスに依存しない（[2026-09-09_engines_and_principles.md](2026-09-09_engines_and_principles.md)）
