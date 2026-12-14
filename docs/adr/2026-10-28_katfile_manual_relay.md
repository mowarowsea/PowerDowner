# Turnstile のサイト（katfile・rapidgator）は手動リレーで運用し、rebrowser-patches を試している

> 状態: 採用（rebrowser-patches は試行中）
> 日付: 2026-10-28
> 仕様: [README.md](../../README.md)「自動操作できないサイト (katfile) — 手動リレー」「試している対策: rebrowser-patches (2026-10-28〜)」
> 主なコード: `src/engines/browser.ts`, `package.json`（`playwright-core` の alias）, `src/router.ts`

## 背景

katfile の Cloudflare Turnstile は Playwright では通せない。ページ読み込み時のデバッガ検出（console の引数の直列化）で CDP 接続が露見し、
チェックを押した瞬間に「Verification failed」になる。可視状態の偽装を外す・通信の横取りをやめる・初期化スクリプトをやめる・待ち受けを軽くする、
のどれでも結果は変わらなかった。JD2 の Turnstile 対応は有料ソルバー前提。

## 決めたこと

- 普段のブラウザで最終ページまで進み、ダウンロードボタンのリンクを PowerDowner に貼る。あとは aria2 が分割・再開付きで落とす
  （ブラウザに直接落とさせるより「途切れない」要件に合う）
- `playwright-core` を npm の alias で rebrowser-patches の drop-in に差し替えて、`Runtime.enable` を呼ばない形で通るか試している。
  効かなければ環境変数 `REBROWSER_PATCHES_RUNTIME_FIX_MODE=0` で無効にできる（入れ替え不要）。`.env` で切り替え、LocalLauncher の設定は触らない
- katfile を JD2 に渡すと `jquery.min.js` を本体として落としていたので、ページの部品は受け取らずブラウザへ回す（2026-10-28）

## 棄却した案

- 自動操作をさらに目立たなくする — 上のとおり試して変わらなかった
- 有料ソルバー — 有料サービスに依存しない
