import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import {
  checkItems,
  listUsers,
  sendItems,
  type CheckResult,
  type SendItem,
  type SendItemsResponse,
} from './powerdowner.js';

// PowerDowner の API の約束 (powerdowner.ts) のうち、よそから投入する窓口 (sendItems・checkItems・listUsers)
// のテスト。偽の PowerDowner を本物の HTTP で立てて確かめる。PowerDowner 自身の答えの形は、
// server.ts の satisfies と server.test.ts が見る

/** 本物の HTTP で受ける、小さな偽の PowerDowner。受けた要求と本文を handle に渡し、返した json をそのまま答える */
async function fakePowerDowner(handle: (req: http.IncomingMessage, body: string) => { status?: number; json: unknown }) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString('utf8')));
    req.on('end', () => {
      const out = handle(req, body);
      res.statusCode = out.status ?? 200;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(out.json));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/**
 * いま誰も待ち受けていないポート (一度借りてすぐ返す)。止まっているサービスの代わり。
 * ポート 1 は fetch が最初から使わせない (bad port) ので、「つながらない」の確かめには使えない
 */
async function closedPort(): Promise<number> {
  const server = http.createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

const item = (sourceKey: string, volume: string): SendItem => ({
  urls: [`https://a.example/${volume}`, `https://b.example/${volume}`],
  sourceKey,
  source: 'dryeyes:watch-1',
  meta: { title: '作品名', author: '著者', volume, rawText: `作品名 第${volume}巻` },
});

test('sendItems: 投入の形のまま POST し、トークンを Bearer で送る', async () => {
  const seen: { method?: string; url?: string; auth?: string; body?: unknown }[] = [];
  const reply: SendItemsResponse = {
    created: [{ id: 'job-1', url: 'https://a.example/1', meta: { sourceKey: 'k1' } }],
    merged: [],
    skipped: [{ sourceKey: 'k2', title: '作品名', reason: '所持済み (第2巻)' }],
    invalid: [],
    rejected: [],
    truncated: 0,
  };
  const pd = await fakePowerDowner((req, body) => {
    seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: JSON.parse(body) });
    return { status: 201, json: reply };
  });
  try {
    const input = { userId: 3, destDir: 'D:\\manga', items: [item('k1', '1'), item('k2', '2')] };
    const r = await sendItems({ baseUrl: pd.baseUrl, token: 'tok', timeoutMs: 2_000 }, input);
    assert.deepEqual(r, { ok: true, data: reply });
    assert.deepEqual(seen, [{ method: 'POST', url: '/api/jobs', auth: 'Bearer tok', body: input }]);
  } finally {
    await pd.close();
  }
});

test('sendItems: 応答に欠けた配列は空に揃える (古い PowerDowner は rejected を返さなかった)', async () => {
  const pd = await fakePowerDowner(() => ({ json: { created: [], merged: [], skipped: [], invalid: [], truncated: 1 } }));
  try {
    const r = await sendItems({ baseUrl: pd.baseUrl, token: 'tok' }, { userId: 1, items: [item('k1', '1')] });
    assert.deepEqual(r, {
      ok: true,
      data: { created: [], merged: [], skipped: [], invalid: [], rejected: [], truncated: 1 },
    });
  } finally {
    await pd.close();
  }
});

test('sendItems / checkItems: 空なら聞きに行かない (PowerDowner は空を 400 で断る)', async () => {
  let asked = 0;
  const pd = await fakePowerDowner(() => {
    asked++;
    return { status: 400, json: { error: 'items が空です' } };
  });
  try {
    const opts = { baseUrl: pd.baseUrl, token: 'tok' };
    assert.deepEqual(await sendItems(opts, { userId: 1, items: [] }), {
      ok: true,
      data: { created: [], merged: [], skipped: [], invalid: [], rejected: [], truncated: 0 },
    });
    assert.deepEqual(await checkItems(opts, { userId: 1, items: [] }), { ok: true, data: [] });
    assert.equal(asked, 0);
  } finally {
    await pd.close();
  }
});

test('checkItems: 判定だけを聞き、聞いた順の答えを返す', async () => {
  const results: CheckResult[] = [
    { sourceKey: 'k1', state: 'skip', reason: '所持済み (第1巻): 棚 (pinax) にあります', seriesKey: '作品名', volumeFrom: 1, volumeTo: 1 },
    { sourceKey: 'k2', state: 'new', reason: null, seriesKey: '作品名', volumeFrom: 2, volumeTo: 2 },
  ];
  const seen: { url?: string; auth?: string; body?: unknown }[] = [];
  const pd = await fakePowerDowner((req, body) => {
    seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body) });
    return { json: { results } };
  });
  try {
    const input = { userId: 2, items: [item('k1', '1'), item('k2', '2')] };
    assert.deepEqual(await checkItems({ baseUrl: pd.baseUrl, token: 'tok' }, input), { ok: true, data: results });
    assert.deepEqual(seen, [{ url: '/api/items/check', auth: 'Bearer tok', body: input }]);
  } finally {
    await pd.close();
  }
});

test('listUsers: 投入先として選べるユーザーを返す', async () => {
  const users = [{ id: 1, name: 'mowa', defaultDir: 'D:\\manga', createdAt: '2026-01-01T00:00:00Z' }];
  const pd = await fakePowerDowner((req) => {
    assert.equal(req.method, 'GET');
    assert.equal(req.url, '/api/users');
    assert.equal(req.headers.authorization, 'Bearer tok');
    return { json: { users } };
  });
  try {
    // 向こうが返す余計な項目 (createdAt) はそのまま。型は他が読む分だけ書いてある
    assert.deepEqual(await listUsers({ baseUrl: pd.baseUrl, token: 'tok' }), { ok: true, data: users });
  } finally {
    await pd.close();
  }
});

test('同じポートで別のサーバーが答えていたら、そう言う (/api/users が 404)', async () => {
  const other = await fakePowerDowner(() => ({ status: 404, json: { error: 'Not Found', message: 'Route GET:/api/users not found' } }));
  try {
    const r = await listUsers({ baseUrl: other.baseUrl, token: 'tok' });
    assert.equal(r.ok, false);
    if (r.ok) return;
    assert.equal(r.status, 404);
    assert.match(r.error, /^PowerDowner に \/api\/users がありません \(HTTP 404\)。http:\/\/127\.0\.0\.1:\d+ で別のサーバーが答えているか/);
  } finally {
    await other.close();
  }
});

test('トークンを付けずに聞いて断られたら、付けていないと言う', async () => {
  const pd = await fakePowerDowner((req) =>
    req.headers.authorization ? { json: { users: [] } } : { status: 401, json: { error: 'トークンが違います' } });
  try {
    const r = await listUsers({ baseUrl: pd.baseUrl, token: '' });
    assert.equal(r.ok, false);
    assert.match(!r.ok ? r.error : '', /^PowerDowner に断られました \(HTTP 401\)。トークンを付けずに聞いています。/);
  } finally {
    await pd.close();
  }
});

test('止まっていれば、接続できないと言う。投げない', async () => {
  const base = `http://127.0.0.1:${await closedPort()}`;
  const r = await sendItems({ baseUrl: base, token: 'tok', timeoutMs: 2_000 }, { userId: 1, items: [item('k1', '1')] });
  assert.deepEqual(r, { ok: false, status: null, error: `PowerDowner に接続できません (${base}): fetch failed (ECONNREFUSED)` });
});
