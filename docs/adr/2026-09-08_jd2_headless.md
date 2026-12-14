# JD2 は headless で常駐させ、Deprecated API でつなぐ

> 状態: 採用
> 日付: 2026-09-08
> 仕様: [README.md](../../README.md)「運用メモ」
> 主なコード: `src/engines/jd2.ts`, `scripts/stop-jd2.cmd`, `src/router.ts`

## 背景

ダウンロードリンクをコピーするたびに JD2 の通知がポップして邪魔だった（ユーザーの不満）。原因は JD2 のクリップボード監視。
Java はインストールしたくない（zip の JRE を `tools/` に置くのは可）。MyJDownloader のアカウントも作りたくない。

## 決めたこと

- `-Djava.awt.headless=true` で起動する。クリップボード監視・トレイ・バブル通知が丸ごと起動しない（設定で切るより根本的）。
  `/system/getSystemInfos` の `headless` で確かめる。起動時の `No Console Available!` は想定どおり
- 代償として CAPTCHA のダイアログを出せないので、headless の間は種類を問わずブラウザ経路へ回す
- つなぐのはローカルの Deprecated API（127.0.0.1:3128）。GET + URL エンコードした JSON パラメータ。POST の JSON 配列は Java の例外になるので使わない。
  status 文字列はローカライズされているので、完了・スキップは真偽値（finished / skipped / availability）で見る（人間判定でないスキップの見分けだけは文言の一覧で補う）
- パッケージ名と保存先は書庫名ルールで上書きされるので、クロールジョブ ID → リンク UUID で追い、`movetoNewPackage` で揃える
- Windows ではランチャーからの停止が必ずハードキル（node に SIGTERM が届かず、`taskkill` は /F でしか止まらない）なので、終了処理は走らない前提で組む。
  起動時に既存の JD2 を引き継ぎ、応答しない JD2 は PID で片付け（PID の使い回しに備えて java か確かめる）、`scripts/stop-jd2.cmd` を置く

## 棄却した案

- JD2 の設定でクリップボード監視を切る — headless の方が通知・トレイごと消えて根本的
- MyJDownloader 経由でつなぐ — アカウントが要る
