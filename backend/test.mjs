// Automated Backend Contract & Security Test Suite
// Run: node backend/test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './server.mjs';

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
  await test('GET /api/health returns 200 + X-Request-ID + security headers', async () => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('x-request-id')?.startsWith('req_'));
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.service, 'tai-world-api');
  });

  await test('GET /backend/server.mjs is blocked with 403', async () => {
    const res = await fetch(`${base}/backend/server.mjs`);
    assert.equal(res.status, 403);
  });

  await test('POST /api/contact rejects invalid email and short message (400)', async () => {
    const r1 = await fetch(`${base}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'HR', email: 'not-an-email', message: 'Hello there 12345' })
    });
    assert.equal(r1.status, 400);
    const b1 = await r1.json();
    assert.equal(b1.error.field, 'email');

    const r2 = await fetch(`${base}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'HR', email: 'hr@solar.vn', message: 'short' })
    });
    assert.equal(r2.status, 400);
    const b2 = await r2.json();
    assert.equal(b2.error.field, 'message');
  });

  await test('POST /api/contact accepts valid inquiry (201) & enforces rate limit (429)', async () => {
    const r1 = await fetch(`${base}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Anh Minh',
        email: 'minh@epcsolar.vn',
        organization: 'EPC Solar VN',
        message: 'Chào Tài, bên anh muốn mời em phỏng vấn vị trí thực tập sinh Solar PV.'
      })
    });
    assert.equal(r1.status, 201);
    const b1 = await r1.json();
    assert.equal(b1.ok, true);
    assert.ok(b1.id.startsWith('inq_'));

    // 4th request exceeds contactRateLimit = 3 (already spent 2 in previous test + 1 here = 3)
    const r4 = await fetch(`${base}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Spam', email: 'spam@example.com', message: 'Spam message exceeding rate limit' })
    });
    assert.equal(r4.status, 429);
  });

  await test('POST & GET /api/solar/projects round-trip + idempotency + 404 check', async () => {
    const idem = 'test-idem-key-001';
    const createRes = await fetch(`${base}/api/solar/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idem },
      body: JSON.stringify({ title: 'Mái nhà Quận 9', kwp: 4.96, psh: 4.33, pr: 80, city: 'TP.HCM', payload: { panels: 8, wp: 620 } })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.project.id.startsWith('pv-'));

    // Duplicate idempotency key returns same project without creating duplicate
    const dupRes = await fetch(`${base}/api/solar/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idem },
      body: JSON.stringify({ title: 'Mái nhà Quận 9', kwp: 4.96, psh: 4.33, pr: 80 })
    });
    assert.equal(dupRes.status, 200);
    const dup = await dupRes.json();
    assert.equal(dup.deduplicated, true);
    assert.equal(dup.project.id, created.project.id);

    // Fetch saved snapshot
    const getRes = await fetch(`${base}/api/solar/projects/${created.project.id}`);
    assert.equal(getRes.status, 200);
    const fetched = await getRes.json();
    assert.equal(fetched.project.kwp, 4.96);
    assert.equal(fetched.project.views, 1);

    // Unknown ID returns 404
    const missRes = await fetch(`${base}/api/solar/projects/pv-notfound`);
    assert.equal(missRes.status, 404);
  });

  await test('GET /api/stats returns live counts including persisted inquiry & project', async () => {
    const res = await fetch(`${base}/api/stats`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.inquiriesReceived, 1);
    assert.equal(body.data.sharedSolarProjects, 1);
  });

  console.log(`\nALL ${passed} BACKEND TESTS PASSED!`);
} finally {
  server.close();
  fs.rmSync(tmpStore, { force: true });
}
