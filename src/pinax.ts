import { log } from './events.js';
import * as pinax from './peers/pinax.js';
import type { OwnAnswer, OwnQuery, PinaxOptions, ShelfSeries } from './peers/pinax.js';

export type { OwnAnswer, OwnQuery, ShelfSeries } from './peers/pinax.js';

/**
 * 蔵書カタログ pinax への問い合わせ。
 *
 * **「もう持っているか」を知っているのは pinax だけ。** PowerDowner は取得済みの台帳を
 * 持たない — 台帳はダウンロードの記録であって棚の姿ではないので、手で NAS に置いたもの、
 * 落とす前から持っていたもの、消したものが映らない。経緯は docs/ROADMAP.md の
 * 「2.5 取得済みの判定は pinax に聞く」に書いてある。
 *
 * **聞けなかった時は「持っていない」に倒す。** 黙って持っていることにすると、その巻は
 * 永久に落ちてこない。もう一度落ちる方が被害が小さい (pinax 側も、巻数を読めない
 * 問い合わせを同じ理由で false に倒している)。同名のファイルは `uniqueName` が
 * `... 第01巻 (2).rar` に逃がすので、落とし直しても手元のものは潰れない。
 *
 * 問い合わせそのものは pinax の API の約束の写し (peers/pinax.ts) に任せる。本物は pinax の
 * src/contract/pinax.ts にあり、DryEyes も同じ写しを持つ。
 * ここでは config の接続先とログの出し方を渡し、上の倒し方をログに書き添えるだけ。
 */

export interface PinaxConfig {
  baseUrl: string;
  token: string;
  timeoutMs: number;
}

/**
 * 窓口 (peers/pinax.ts) に渡すつなぎ方。項目は 1 つずつ書く — cfg を丸ごと渡したり `{ ...cfg }` で
 * 広げたりすると、約束や共通部品 (kit/http.ts) の側で項目の名前が変わった時に古い名前が黙って捨てられ、
 * 型検査で気づけない (待ち時間が既定に戻る、など)
 */
function connection(cfg: PinaxConfig, report?: (message: string) => void): PinaxOptions {
  return { baseUrl: cfg.baseUrl, token: cfg.token, timeoutMs: cfg.timeoutMs, log: report };
}

/**
 * 「この巻もう持ってる?」をまとめて聞く。
 *
 * **必ず queries と同じ長さ・同じ並びで返す。** 聞けなかった件は null で、
 * 呼び出し側はそれを「持っていない」として扱う。ここで例外を投げると、
 * pinax が落ちている間は投入そのものが通らなくなる。
 */
export function askOwned(cfg: PinaxConfig, queries: OwnQuery[]): Promise<(OwnAnswer | null)[]> {
  const where = cfg.baseUrl ? '' : ' (config.json の pinax.baseUrl)';
  return pinax.askOwned(connection(cfg, (m) => log(`[pinax] ${m}${where} — 持っていないものとして落とします`)), queries);
}

/**
 * 作者名・作品名の部分一致で棚を引く。作品名・著者の入力欄の候補に使う。
 *
 * 聞けなかった時は理由付きで投げる — 画面側は理由を薄く出すだけで、手入力はそのまま使える。
 */
export async function searchSeries(cfg: PinaxConfig, q: string, limit = 8): Promise<ShelfSeries[]> {
  const r = await pinax.searchSeries(connection(cfg), q, limit);
  if (!r.ok) throw new Error(r.error);
  return r.data;
}
