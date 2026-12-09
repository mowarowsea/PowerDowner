import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkPeerCopy } from './kit/drift.js';

// src/peers は、よそのサービスの API の約束の写し。本物は提供する側の src/contract にあり、
// ここでは直さない (直し方は src/kit/CLAUDE.md の「よそのサービスの API の約束」)
const PEERS = [{ name: 'pinax.ts', repo: 'pinax', file: 'src/contract/pinax.ts' }];
const peersDir = fileURLToPath(new URL('./peers/', import.meta.url));

for (const peer of PEERS) {
  test(`API の約束の写し (src/peers/${peer.name}) が、${peer.repo} の本物とずれていない`, (t) => {
    const r = checkPeerCopy(path.join(peersDir, peer.name), { repo: peer.repo, file: peer.file });
    if (!r.sourceFile) {
      t.skip(`${peer.repo} が手元に無いので比べない`);
      return;
    }
    if (r.problem) assert.fail(r.problem);
  });
}

test('src/peers の写しは、全部ここで見張っている (写しを足したら上の PEERS にも足す)', () => {
  assert.deepEqual(fs.readdirSync(peersDir).sort(), PEERS.map((p) => p.name).sort());
});
