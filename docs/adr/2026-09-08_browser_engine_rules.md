# ブラウザ経路は「どこから来たか」でなく「中身が何か」で判定し、サイト本体の通信には触らない

> 状態: 採用
> 日付: 2026-09-08
> 仕様: [README.md](../../README.md)「ブラウザ引き継ぎの流れ」
> 主なコード: `src/engines/browser.ts`, `src/drivers/xfs.ts`, `src/config.ts`（`browser.*`）, `src/favicon.ts`

## 背景

アップローダは騙しリンクが多く、人間の操作は最小にしたい（ユーザーの要望、2026-09-08）。サイト操作は自動化し、人間には人間判定のチェックだけを残す。
作ってみて分かったこと: アップローダのドメインは 1 つではない。frdl ではページ = frdl.hk、アセットの CDN = cdn.freedl.ink、直リンク = e21.urleecher.com、
captcha = js.hcaptcha.com が全部別で、frdl.io は frdl.hk へ転送する。

## 決めたこと

- 「同一ドメインか」で判定しない。直リンクはファイル名の一致・パスの形・拡張子で見分け、別ドメインには要求する点数を上げる（`pickDirectLink`）。
  同一サイトの範囲は、投入時の URL に固定せずメインフレームの遷移先を足していく
- 横取りして落とすのは広告配信網（`AD_HOSTS`）だけ。人間判定とサイト本体の通信には触らない（経緯は [2026-12-14_powerdowner_legacy.md](2026-12-14_powerdowner_legacy.md)）。
  偽ボタンは要素の点数付け（`data-pd-free`）とポップアップの自動クローズで避ける
- 可視状態の偽装（裏タブでカウントダウンが止まるサイト向け）は `browser.keepAwakeHosts`（既定 uploady.io）だけ。全サイトに効かせると Turnstile に弾かれる。
  他サイトは Chromium の起動フラグ（`--disable-background-timer-throttling` など）で足りる
- hCaptcha は reCAPTCHA 互換モードで `g-recaptcha-response` も作るので、hCaptcha の痕跡を先に見る
- 文言で判定するので `locale: 'en-US'` に固定する。ブラウザの中で動かすコードは文字列で渡す（関数を渡すと tsx の keepNames が `__name` を埋め込み、ブラウザ側で ReferenceError）
- 同時実行は「同じサイトは 1 件ずつ、別サイトなら `browser.maxConcurrent`（既定 3）まで」。無料枠は同時ダウンロードを弾く。ジョブ一覧にはホスト名とファビコンを出す
- 開いたページが 5xx（mexa.sh の Cloudflare 522 など、サイトそのものが落ちている）なら人間待ちにせず `waiting_site` で自動再試行する。人間を呼んでも直らないものは人を呼ばない
- 原因が分からない時は推測せず、まず `POST /api/jobs/:id/dump`（遮断した要求・HTML・スクリーンショット）を見る

## 棄却した案

- 同一サイト以外のサブリソースを遮断する / 全通信を `route('**/*')` で横取りする — 上のとおりページが死ぬ・Turnstile に弾かれる
- 外部のファビコン API（Google など）— 利用中のアップローダを外部に渡すことになる。サーバー側で取って `data/favicons` に貯め、取れなければ頭文字のバッジを返す
