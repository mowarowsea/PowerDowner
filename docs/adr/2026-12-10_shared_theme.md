# 見た目は共通テーマの写しを当て、色はテーマ色 #c9820e から作る

> 状態: 採用
> 日付: 2026-12-10
> 仕様: なし
> 主なコード: `public/theme.css`, `public/style.css`, `public/index.html`, `src/kit/`, `src/kit.test.ts`, `src/peers/pinax.ts`, `src/peers.test.ts`

## 決めたこと

- `public/theme.css` は platform-kit の写しで、PowerDowner はテーマ色 #c9820e を `--seed` に書くだけ。明るい表示のボタンは
  今の #b4740a に白い字から、#c9820e に黒い字へ変わった（上に乗る字はテーマ色の明るさで白黒を切り替える共通の決まり）
- 字・角・帯・本文の幅は共通の値。帯の中身は本文と同じ幅で止め、ロゴを本文の左端にそろえる
- `src/kit/` は platform-kit の写し、`src/peers/pinax.ts` は pinax の約束の写し。どちらもずれはテストが見張る。
  呼ぶ側で `...(cond ? {…} : {})` や `{ ...cfg }` と書くと余計な項目の検査が効かず、項目名が変わっても型検査が見逃すので、型を付けた変数に置く

判断の全体（色の決め方・棄却した配色案・写しで配る理由）は LocalLauncher の docs/adr（共通テーマ）と、DryEyes の docs/adr（写し）にある。
