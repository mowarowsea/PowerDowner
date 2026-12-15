# 理由を問わず進まないジョブも、一定時間で別のアップローダへ回す

> 状態: 採用
> 日付: 2026-12-15
> 仕様: [ROADMAP.md](../ROADMAP.md)「もう 1 つの切り替え点: ホストの同時ダウンロード上限」, [README.md](../../README.md)「ミラー候補の内訳」
> 主なコード: `src/engines/jd2.ts`（`stalledFor`, `pollDownload`）, `src/queue.ts`（`onHostLimited`）
> 関連: [2026-09-24_mirror_failover.md](2026-09-24_mirror_failover.md) の「当たらなければ何もしない」を一部改める

## 背景

btafile の 3 件が JD2 で「Fatal countdown error (countdown skipped)」のまま 0 B/s で止まり続けた。
うち 2 件はミラー候補が残っていたが、この文言は `HOST_LIMIT` に当たらず、JD2 は失敗にもしないので
`onFailed` も `onHostLimited` も呼ばれず、先へ進まなかった。

## 決めたこと

- JD2 経路で、落としたバイト数が `mirrors.stallWaitSec`（既定 180 秒）動かなければ、文言を問わず `onHostLimited` を呼ぶ
  - 移し方は上限と同じ: 空いているホストの先頭へ、今の URL は `meta.mirrors` の末尾へ（失敗扱いにしない、実績の fail にも数えない）
  - 空きが無ければ待つ。見張りはやり直すので、180 秒ごとに再判定する（上限側の 1 回きりの通知で取りこぼした空きも拾える）
- 人間待ち（JD2 の CAPTCHA ダイアログ）の間は数えない
- 上限の文言判定（60 秒）はそのまま。文言で分かるものは早く、分からないものは長めに待ってから移す

## 棄却した案

- `HOST_LIMIT` に「Fatal countdown error」を足す — 知らない文言が出るたびに同じ止まり方をする。文言を追いかけない網が要る
- 進まなければ失敗にして `toNextMirror` へ — 一時的な不調でも候補を `tried` に落として二度と戻らない。上限と同じ「末尾へ回す」の方が戻れる
- 人間待ちも同じ時間で移す — 人間の操作が無駄になる（2026-09-24 の判断どおり）
