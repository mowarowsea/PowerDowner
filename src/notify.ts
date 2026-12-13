import { spawn } from 'node:child_process';
import { log } from './events.js';
import { DEFAULT_HUB_URL, hubNotify, type HubNotification, type HubOptions } from './kit/hub.js';

/**
 * 人を呼ぶ通知。
 *
 * **まずハブ (LocalLauncher) に渡す。** ハブはこの PC へのトーストに加えて、
 * スマホ (ntfy) にも届ける — 人間待ちは PC の前に居ない時ほど気づけないので、
 * トーストだけでは足りない。届かなかった時の送り直しもハブが持つ。
 *
 * ハブに渡せなかった時だけ、ここで直接トーストを出す (以前の動き)。
 * どちらに転んでも本体の動作には影響させない。
 *
 * **見た目の分担。** 「PowerDowner」の名前とファビコンはハブが付けるので、title に
 * 自分の名前は書かない (書くと二重になる)。こちらが付けるのは中身だけ — 絵文字と、
 * ブラウザで止まっているジョブなら遠隔操作の画面へのリンクとその場のスクショ。
 */

let hub: HubOptions = { url: process.env.LOCALLAUNCHER_URL ?? DEFAULT_HUB_URL };

/**
 * `node --test` の中では、configureNotify で明示されない限り何も出さない。
 * キューやブラウザのテストが人間待ちを踏むたびに、本物のハブ経由でスマホが鳴ってしまう
 */
let silent = Boolean(process.env.NODE_TEST_CONTEXT);

/** 起動時に config の hubUrl を渡す。テストでは fetch も差し替える */
export function configureNotify(opts: HubOptions): void {
  hub = opts;
  silent = false;
}

/**
 * 人間待ちは放っておけば 20 分 (browser.timeoutMinutes) で諦められる。
 * それより遅れて届く通知は「もう終わった話」なので、ハブには早めに捨ててもらう
 */
const TTL_SEC = 30 * 60;

export interface HumanCall {
  /** 何が起きたか。**自分の名前は書かない** (ハブが「PowerDowner: 」を付ける) */
  title: string;
  body: string;
  /** 頭に付ける絵文字 1 つ */
  emoji: string;
  /** 連打を抑える鍵。同じ鍵は 60 秒に 1 回だけ */
  key?: string;
  /** ブラウザで止まっているジョブ。遠隔操作の画面へのリンクとスクショを付ける */
  remoteJobId?: string;
}

let lastKey = '';
let lastAt = 0;

export function notify(n: HumanCall): void {
  const now = Date.now();
  if (n.key && n.key === lastKey && now - lastAt < 60_000) return; // 同じ内容の連打を抑える
  lastKey = n.key ?? '';
  lastAt = now;

  if (silent) return;
  // ハブを通さない時は自分で名乗る (ハブが付けるのと同じ形)
  const fallback = () => toast(`${n.emoji} PowerDowner: ${n.title}`, n.body);
  if (!hub.url) {
    fallback();
    return;
  }
  const id = n.remoteJobId;
  // 押すとその場で遠隔操作の画面が開く (public/app.js の #remote=)。
  // スクショはスマホが通知を受けた時に撮りに来るので、その時点の画面が載る。
  // 型を付けた変数に一度置くのは、共通部品 (src/kit/hub.ts) で項目の名前が変わった時に
  // 型検査で気づくため。`...(id ? {…} : {})` と直に書くと、余計な項目として見逃される
  const remote: Partial<HubNotification> = id
    ? { click: `#remote=${encodeURIComponent(id)}`, attach: `api/jobs/${encodeURIComponent(id)}/screen`, attach_name: 'screen.jpg' }
    : {};
  void hubNotify(
    {
      source: 'powerdowner',
      title: n.title,
      body: n.body,
      emoji: n.emoji,
      // 4 (high) だとスマホの ntfy が長く震えて上に飛び出す。PC のトーストは priority に関係なく出る
      priority: 3,
      ttl_sec: TTL_SEC,
      ...remote,
    },
    hub
  ).then((ok) => {
    if (!ok) {
      log('[notify] ハブに渡せなかったので、この PC にだけトーストを出します');
      fallback();
    }
  });
}

/**
 * Windows のトースト通知。追加モジュール不要で、PowerShell の WinRT 経由で出す。
 * ハブに渡せなかった時の控え。
 */
export function toast(title: string, body: string): void {
  if (process.platform !== 'win32') return;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const xml = `<toast><visual><binding template="ToastGeneric"><text>${esc(title)}</text><text>${esc(body)}</text></binding></visual></toast>`;
  const script = [
    '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
    '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null',
    '$doc = New-Object Windows.Data.Xml.Dom.XmlDocument',
    `$doc.LoadXml(@'\n${xml}\n'@)`,
    '$appId = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe"',
    '[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show([Windows.UI.Notifications.ToastNotification]::new($doc))',
  ].join('\n');
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  try {
    const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { stdio: 'ignore', windowsHide: true });
    p.on('error', (e) => log(`[notify] toast failed: ${e.message}`));
  } catch (e) {
    log(`[notify] toast failed: ${(e as Error).message}`);
  }
}
