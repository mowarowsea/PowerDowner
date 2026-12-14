# 保存先の名前は naming.ts の 1 形式に固定し、テンプレートを設定に出さない

> 状態: 採用
> 日付: 2026-09-10
> 仕様: [ROADMAP.md](../ROADMAP.md)「保存先のフォルダ構成 (2026-09-10 に確定)」「リネーム」, [README.md](../../README.md)「落ちた後の整理 (フォルダ分けとリネーム)」
> 主なコード: `src/naming.ts`, `src/queue.ts`（改名・`onDone`）, `src/rename.test.ts`, `src/config.ts`

## 背景

落ちたファイルを `[{著者}] {作品名}/[{著者}] {作品名} 第{nn}巻.{拡張子}` に整理する。棚（pinax）はこの名前を読み戻して所持を答える。

## 決めたこと

- 形式は `src/naming.ts` に固定し、設定は `rename.enabled` / `rename.folder` の 2 つだけ
- 実行場所は `Queue.onDone`（完了時に一度だけ通る所。後処理を集約できる）
- ファイル名として安全にするのは PowerDowner の責務（Windows が受け付けない文字は全角へ、長さ、末尾のピリオド、予約名）。DryEyes は生の値を渡すだけ
- 2026-09-30: 安全にする処理から NFKC を外した（`～Dahliya～` が `~Dahliya~` に崩れ、棚と 1 文字ずれた別フォルダを NAS に掘っていた）。
  投入時に pinax が返す実フォルダ（`series[].folder`）をジョブに焼き、そこへ入れる
- JD2 は UNC の保存先に書けない（`INVALID_DESTINATION`。2026-09-24 に確認）ので、`data/jd2-staging/<ジョブ>` で受けて完了後に移す

## 棄却した案

- `rename.template` / `rename.templateRange` を設定に出す（当初案）— 棚が読み戻せない名前を人間が書けてしまい、手元にあるのに「持っていない」と判断して二重に落とす
