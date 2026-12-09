import { requestJson, type ServiceOptions, type ServiceResult } from '../kit/http.js';

/**
 * PowerDowner の API の約束 (型) と、よそから PowerDowner に投入する窓口 (呼び出し)。
 *
 * **本物は PowerDowner の `src/contract/powerdowner.ts`** (C:\Users\seamo\PowerDowner\src\contract\powerdowner.ts)。
 * 次の場所にあるのは写しで、そちらでは直さない (それぞれのテストがずれを見張る):
 * - DryEyes `backend/src/peers/powerdowner.ts` … 見つけた候補の投入 (sendItems)、その前の所持の確認 (checkItems)、
 *   投入先のユーザー (listUsers)
 *
 * PowerDowner 自身は、応答 (server.ts) をここの型に `satisfies` で合わせて検査している。
 * どのミラーから落とすか・もう持っているかの判断は PowerDowner が持つ。窓口は渡して、答えを
 * 受け取るだけ。どの口も PowerDowner の apiToken を token に渡す (無いと 401)。
 *
 * **変える時は** 本物を直し、PowerDowner で型検査とテスト → 上の写しを全部、本物の中身で上書き →
 * 写しを持つシステムで型検査とテスト。import してよいのは共通部品の `../kit/http.js` だけ
 * (本物も写しも src の 1 つ下に置くので、どちらでも同じ場所で解決する)。
 */

const LABEL = 'PowerDowner';

// ---- PowerDowner の API の約束 ------------------------------------------------

/** 投入する 1 件。1 件が 1 ファイルで、urls は同じファイルのミラー (どれから落とすかは向こうが決める) */
export interface SendItem {
  urls: string[];
  /**
   * 投入した側の目印。応答のどの配列にもこれが返るので、結果を突き合わせられる
   * (created ではジョブの meta.sourceKey)。title は重複しうるので目印にならない
   */
  sourceKey?: string | null;
  /** どこから来たか (`dryeyes:<監視の id>` など)。合流の記録に残る */
  source?: string | null;
  /**
   * 作品名・作者・巻。PowerDowner は巻数をここから読み、作品名・作者・巻をそのまま
   * pinax への「もう持っているか」の問い合わせに使う。ほかの項目はジョブに残るだけ
   */
  meta?: {
    title?: string | null;
    author?: string | null;
    volume?: string | number | null;
    /** 元のテキスト。巻数が書かれていなければ、ここから読む */
    rawText?: string | null;
    [k: string]: unknown;
  };
}

/** POST /api/jobs (items 形式) で送るもの */
export interface SendItemsRequest {
  /** 投入先のユーザー (listUsers の id) */
  userId: number;
  /** 保存先。省けばユーザーの既定のフォルダ */
  destDir?: string | null;
  items: SendItem[];
}

/**
 * 一度に投入できる件数。PowerDowner は超えた分を切り捨てて truncated に数える
 * (監視を作り直して全部が新規に見えた時の安全弁)。投入する側は、この数で分けて送る
 */
export const SEND_MAX_PER_REQUEST = 20;

/** POST /api/jobs (items 形式) の応答。送った 1 件は、どれか 1 つの配列に入る */
export interface SendItemsResponse {
  /** 新しくジョブになったもの。PowerDowner はジョブをそのまま返す (ここに書いたのは他が読む分) */
  created: { id: string; url: string; meta: Record<string, unknown> }[];
  /** ダウンロード中のジョブに、ミラーとして合流したもの */
  merged: { jobId: string; sourceKey: string | null; title: string | null; urls: string[] }[];
  /** もう持っているので落とさないもの */
  skipped: { sourceKey: string | null; title: string | null; reason: string }[];
  /** 使える URL が無かったもの */
  invalid: { sourceKey: string | null; title: string | null; reason: string }[];
  /**
   * 「使用しない」にしたアップローダの URL しか無かったもの。ジョブにはならない。
   * skipped (もう持っている) と分けてあるのは、こちらは設定を戻せば落ちてくるから
   */
  rejected: { sourceKey: string | null; title: string | null; reason: string; hosters: string[] }[];
  /** 上限 (SEND_MAX_PER_REQUEST) を超えて切り捨てた件数。切られた分はどの配列にも現れない */
  truncated: number;
}

/** POST /api/items/check で聞くもの。投入と同じ形で、向こうは何も書き換えない */
export interface CheckItemsRequest {
  /** 「落としている最中か」はユーザーごとのジョブを見るので、誰の手元の話かを添える */
  userId: number;
  items: SendItem[];
}

/** new: まだ無い (投入すれば落とす) / skip: もう持っている / merge: ダウンロード中のものがある */
export type CheckState = 'new' | 'skip' | 'merge';

/** POST /api/items/check の答え 1 件。投入した時と同じ判定 */
export interface CheckResult {
  sourceKey: string | null;
  state: CheckState;
  /** skip と merge の理由。new でも、同じ巻の候補がほかにある時は一言添える */
  reason: string | null;
  /** 向こうが読んだ作品のキーと巻。巻を読めなければ null で、所持の判定に参加できない */
  seriesKey: string;
  volumeFrom: number | null;
  volumeTo: number | null;
}

/** POST /api/items/check の応答。results は聞いた順に並ぶ */
export interface CheckResponse {
  results: CheckResult[];
}

/** 投入先として選べるユーザー */
export interface PowerdownerUser {
  id: number;
  name: string;
  /** 保存先の既定。投入で destDir を省くとここに落ちる */
  defaultDir: string | null;
}

/** GET /api/users の応答 */
export interface UsersResponse {
  users: PowerdownerUser[];
}

// ---- 呼び出し ----------------------------------------------------------------

/**
 * 候補を投入する。上限 (SEND_MAX_PER_REQUEST) を超える分は、送る側で分けること。
 * 空なら聞きに行かない (PowerDowner は空の投入を 400 で断る)。
 */
export async function sendItems(
  opts: ServiceOptions,
  input: SendItemsRequest,
): Promise<ServiceResult<SendItemsResponse>> {
  if (input.items.length === 0) return { ok: true, data: toSendResponse({}) };
  const r = await requestJson<Partial<SendItemsResponse>>(LABEL, opts, '/api/jobs', { method: 'POST', body: input });
  if (!r.ok) return r;
  return { ok: true, data: toSendResponse(r.data) };
}

/**
 * 応答は外から来るものなので、欠けた配列は空として揃える。
 * 揃えずに渡すと、受け取った側が「応答に現れなかった = 上限で切られた」と取り違える
 */
function toSendResponse(d: Partial<SendItemsResponse>): SendItemsResponse {
  return {
    created: d.created ?? [],
    merged: d.merged ?? [],
    skipped: d.skipped ?? [],
    invalid: d.invalid ?? [],
    rejected: d.rejected ?? [],
    truncated: d.truncated ?? 0,
  };
}

/**
 * 投入せずに「もう持っているか」を確かめる。投入した時と同じ判定が返る。
 * 空なら聞きに行かない (PowerDowner は空の問い合わせを 400 で断る)。
 */
export async function checkItems(
  opts: ServiceOptions,
  input: CheckItemsRequest,
): Promise<ServiceResult<CheckResult[]>> {
  if (input.items.length === 0) return { ok: true, data: [] };
  const r = await requestJson<CheckResponse>(LABEL, opts, '/api/items/check', { method: 'POST', body: input });
  if (!r.ok) return r;
  return { ok: true, data: Array.isArray(r.data.results) ? r.data.results : [] };
}

/** 投入先として選べるユーザーの一覧 */
export async function listUsers(opts: ServiceOptions): Promise<ServiceResult<PowerdownerUser[]>> {
  const r = await requestJson<UsersResponse>(LABEL, opts, '/api/users');
  if (!r.ok) return r;
  return { ok: true, data: Array.isArray(r.data.users) ? r.data.users : [] };
}
