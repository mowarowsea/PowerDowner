import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configureNotify, notify } from './notify.js';

test('人を呼ぶ通知はハブへ渡し、自分では名乗らず、同じ鍵の連打は 1 回にまとめる', async () => {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  configureNotify({
    url: 'http://hub.test',
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response('{}', { status: 202 });
    }) as unknown as typeof fetch,
  });

  notify({ emoji: '🙋', title: 'あなたの番です', body: 'a.rar\nCAPTCHA', key: 'human:j1', remoteJobId: 'j1' });
  notify({ emoji: '🙋', title: 'あなたの番です', body: 'a.rar\nCAPTCHA', key: 'human:j1', remoteJobId: 'j1' });
  notify({ emoji: '🧩', title: 'JD2 が CAPTCHA を待っています', body: 'x', key: 'captcha' });
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'http://hub.test/api/hub/notify');
  assert.equal(calls[0].body.source, 'powerdowner');
  // 「PowerDowner: 」はハブが付ける。こちらで付けると二重になる
  assert.equal(calls[0].body.title, 'あなたの番です');
  assert.equal(calls[0].body.emoji, '🙋');
  assert.equal(calls[0].body.priority, 4);
  // ブラウザで止まっているジョブは、遠隔操作の画面とその場のスクショ
  assert.equal(calls[0].body.click, '#remote=j1');
  assert.equal(calls[0].body.attach, 'api/jobs/j1/screen');
  assert.equal(calls[0].body.attach_name, 'screen.jpg');
  // ジョブの無い通知は飛び先も画像も付けない (ハブが PowerDowner の頭を開く)
  assert.equal(calls[1].body.emoji, '🧩');
  assert.equal(calls[1].body.click, undefined);
  assert.equal(calls[1].body.attach, undefined);
});
