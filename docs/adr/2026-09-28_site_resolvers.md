# JD2 で正しく落ちないサイトは、ページから直リンクを引く resolver を置いて aria2 で落とす

> 状態: 採用
> 日付: 2026-09-28
> 仕様: [README.md](../../README.md)「運用メモ」
> 主なコード: `src/resolvers/leechtop.ts`, `src/resolvers/civitai.ts`, `src/router.ts`, `src/engines/aria2.ts`

## 背景

leechtop のボタンは `href="#"` で、クリック時に `admin-ajax.php` が署名付きの直リンクを返す作り。JD2 に渡すと広告 JS などを拾って数百 KB のゴミを落としていた。

## 決めたこと

- サイト固有の直リンクの引き方は `src/resolvers/` に置き、落とすのは aria2
- Range を無視するサーバーで途中で切れると aria2 は続きを要求して code 8 で止まるので、投入前に落としかけを捨て、code 8 なら URL を引き直す（2026-09-30）
- CivitAI の署名 URL が切れて止まったら引き直して続きから再開する（2026-09-24）。CivitAI のモデルは名前を変えない（元の名前がトリガーワードの手がかり）

## 棄却した案

- JD2 のプラグインに任せる — 上のとおりゴミを落とした
