// Automated Backend Contract, Security & Workers-Adapter Test Suite
// Run: node backend/test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './server.mjs';
import worker from './worker.js';

const tmpStore = path.join(os.tmpdir(), `tai-world-test-${Date.now()}.json`);
const server = createApp({ storeFile: tmpStore, contactRateLimit: 3, quiet: true });

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log('PASS:', name);
}

try {
  await test('GET & HEAD /api/health returns 200 + X-Request-ID + security headers', async () => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('x-request-id')?.startsWith('req_'));
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.service, 'tai-world-api');

    const headRes = await fetch(`${base}/api/health`, { method: 'HEAD' });
    assert.equal(headRes.status, 200);
    assert.equal(await headRes.text(), '');
  });

  await test('Static security: blocks /backend, /BACKEND (case bypass), /.git/config, and bad URI', async () => {
    assert.equal((await fetch(`${base}/backend/core.mjs`)).status, 403);
    assert.equal((await fetch(`${base}/BACKEND/core.mjs`)).status, 403);
    assert.equal((await fetch(`${base}/Backend/data/store.json`)).status, 403);
    assert.equal((await fetch(`${base}/.git/config`)).status, 403);
    assert.equal((await fetch(`${base}/%E0%A4%A`)).status, 400);
  });

  await test('CORS omits Access-Control-Allow-Origin for untrusted origins', async () => {
    const bad = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example' } });
    assert.equal(bad.headers.get('access-control-allow-origin'), null);

    const good = await fetch(`${base}/api/health`, { headers: { Origin: 'https://nvht2707.github.io' } });
    assert.equal(good.headers.get('access-control-allow-origin'), 'https://nvht2707.github.io');
  });

  await test('Rejects non-object JSON arrays & oversized payloads (400 / 413)', async () => {
    const arrRes = await fetch(`${base}/api/solar/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '["not","an","object"]'
    });
    assert.equal(arrRes.status, 400);

    const hugeRes = await fetch(`${base}/api/solar/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Huge', kwp: 5, psh: 4.5, pr: 80, payload: { pad: 'x'.repeat(110000) } })
    });
    assert.equal(hugeRes.status, 413);
  });

  await test('POST /api/contact validates, accepts (201) & enforces rate limit (429)', async () => {
    const r1 = await fetch(`${base}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'HR', email: 'not-an-email', message: 'Hello there 12345' })
    });
    assert.equal(r1.status, 400);
    assert.equal((await r1.json()).error.field, 'email');

    const r2 = await fetch(`${base}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'HR', email: 'hr@solar.vn', message: 'short' })
    });
    assert.equal(r2.status, 400);

    const r3 = await fetch(`${base}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Anh Minh',
        email: 'minh@epcsolar.vn',
        organization: 'EPC Solar VN',
        message: 'Chào Tài, bên anh muốn mời em phỏng vấn vị trí thực tập sinh Solar PV.'
      })
    });
    assert.equal(r3.status, 201);
    assert.ok((await r3.json()).id.startsWith('inq_'));

    const r4 = await fetch(`${base}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Spam', email: 'spam@example.com', message: 'Spam message exceeding limit' })
    });
    assert.equal(r4.status, 429);
  });

  await test('Solar projects full CRUD: POST (idempotency), GET list, GET by ID, DELETE token check', async () => {
    const idem = 'test-idem-key-001';
    const createRes = await fetch(`${base}/api/solar/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idem },
      body: JSON.stringify({ title: 'Mái nhà Quận 9', kwp: 4.96, psh: 4.33, pr: 80, city: 'TP.HCM', payload: { panels: 8, wp: 620 } })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.project.id.startsWith('pv-'));
    assert.ok(created.deleteToken.startsWith('del_'));

    const dupRes = await fetch(`${base}/api/solar/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idem },
      body: JSON.stringify({ title: 'Mái nhà Quận 9', kwp: 4.96, psh: 4.33, pr: 80 })
    });
    assert.equal(dupRes.status, 200);
    assert.equal((await dupRes.json()).deduplicated, true);

    const listRes = await fetch(`${base}/api/solar/projects?limit=5`);
    const listed = await listRes.json();
    assert.equal(listed.projects.length, 1);
    assert.equal(listed.projects[0].payload, undefined);

    const getRes = await fetch(`${base}/api/solar/projects/${created.project.id}`);
    const fetched = await getRes.json();
    assert.equal(fetched.project.views, 1);
    assert.equal(fetched.project.deleteTokenHash, undefined);

    const badDel = await fetch(`${base}/api/solar/projects/${created.project.id}`, {
      method: 'DELETE',
      headers: { 'X-Delete-Token': 'del_wrong' }
    });
    assert.equal(badDel.status, 403);

    const okDel = await fetch(`${base}/api/solar/projects/${created.project.id}`, {
      method: 'DELETE',
      headers: { 'X-Delete-Token': created.deleteToken }
    });
    assert.equal(okDel.status, 200);
    assert.equal((await fetch(`${base}/api/solar/projects/${created.project.id}`)).status, 404);
  });

  await test('Cloudflare Worker adapter preserves rate-limit state across warm requests', async () => {
    const mkReq = () => new Request('https://api.tai-world.workers.dev/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.99' },
      body: JSON.stringify({ name: 'Test', email: 'bad-email', message: 'invalid test payload' })
    });
    for (let i = 0; i < 5; i++) {
      const r = await worker.fetch(mkReq(), {});
      assert.equal(r.status, 400);
    }
    const r6 = await worker.fetch(mkReq(), {});
    assert.equal(r6.status, 429);
  });

  await test('GET /api/stats returns live counts', async () => {
    const res = await fetch(`${base}/api/stats`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.inquiriesReceived, 1);
    assert.equal(body.data.sharedSolarProjects, 0);
  });

  console.log(`\nALL ${passed} BACKEND TESTS PASSED!`);
} finally {
  server.close();
  fs.rmSync(tmpStore, { force: true });
}
