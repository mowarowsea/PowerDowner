# 投入は「1 件 = 同じファイルのミラー群 + メタ」の items 形式で受け、手投入も同じ道を通す

> 状態: 採用
> 日付: 2026-09-09
> 仕様: [ROADMAP.md](../ROADMAP.md)「受け渡しの形」「画面から作品として登録する」「責務の境界」「認証」
> 主なコード: `src/server.ts`（`POST /api/jobs`）, `src/queue.ts`（`addItems`）, `src/contract/powerdowner.ts`, `src/types.ts`

## 背景

元の受け口 `POST /api/jobs { userId, urls[] }` は URL ごとに別ジョブになり、同じファイルのミラーを表現できなかった。
DryEyes が新着を投入するにあたり、ここが唯一の必須拡張だった。

## 決めたこと

- `urls` は互換で残し、`items[]`（`urls` = 同じファイルのミラー、`sourceKey`、`source`、`meta: title / author / volume / rawText`）を足す
- `rawText`（抽出前の生テキスト）は必ず添える。抽出ルールは必ずどこかで外れるので、空なら生テキストを使う・後から読み直す道を残す
- 画面からの手投入（完結した作品・1 冊だけ）も `items` の形に組み立て直して同じ `queue.addItems` に渡す。判定を 2 通りにしない
  （どこから入れたかで所持の突き合わせ・並べ替え・リネームが変わると、手で入れた分だけ二重に落ちる）
- `items` 形式は DryEyes 用の契約でトークン必須（`host` が `0.0.0.0` なので、無いと LAN の誰でも任意 URL を落とさせられる）。素の `urls` 投入は画面と同じ口なので要求しない
- `Job` は 1 ファイル 1 レコード。`Job.meta` は `Record<string, unknown>` のまま自由に保つ（DryEyes 由来の情報を運ぶ場所）
- 投入されたジョブの完遂責任は PowerDowner が持つ。全ミラーが駄目でも DryEyes に差し戻さない（リトライの責任が両側に散る）
- 約束（型と窓口）は `src/contract/powerdowner.ts` に PowerDowner 自身が持ち、`server.ts` は `satisfies` で検査する（2026-12-10）。
  DryEyes は写しを持つ。このとき `/api/items/check` が DryEyes の知らない状態 `mergeBatch` を漏らしていたのが見つかり、`new` に直した

## 棄却した案

- ミラーごとにジョブを作る — 「どれが本命か」が UI からも通知からも分からなくなる
- 約束を共通部品（platform-kit）に置く — 共通部品が PowerDowner の業務を知ることになる
