// TAI.WORLD & Tài Solar · Cloudflare Workers Edge Backend (D1 + Telegram Alerts)
// Deploy: `cd backend && npx wrangler deploy`

const ALLOWED_ORIGINS = new Set([
  'https://nvht2707.github.io',
  'http://127.0.0.1:4173',
  'http://localhost:4173'
]);

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const rateBuckets = new Map();
let githubCache = { data: null, expiresAt: 0 };

function makeRequestId() {
  return 'req_' + crypto.randomUUID().slice(0, 12);
}

function corsHeaders(origin, requestId, extra = {}) {
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://nvht2707.github.io';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key, X-Request-ID',
    'Access-Control-Expose-Headers': 'X-Request-ID, X-RateLimit-Remaining',
    'Vary': 'Origin',
    'X-Request-ID': requestId,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    ...extra
  };
}

function json(body, status, origin, requestId, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(origin, requestId, extraHeaders)
    }
  });
}

function checkRateLimit(key, max = RATE_LIMIT_MAX) {
  const now = Date.now();
  const list = (rateBuckets.get(key) || []).filter(ts => now - ts < RATE_WINDOW_MS);
  if (list.length >= max) {
    rateBuckets.set(key, list);
    return { allowed: false, remaining: 0, retryAfterSec: Math.ceil((RATE_WINDOW_MS - (now - list[0])) / 1000) };
  }
  list.push(now);
  rateBuckets.set(key, list);
  return { allowed: true, remaining: max - list.length, retryAfterSec: 0 };
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

function sanitizeText(value, maxLen) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, maxLen);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

async function fetchGitHubStats() {
  const now = Date.now();
  if (githubCache.data && now < githubCache.expiresAt) return githubCache.data;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch('https://api.github.com/users/nvht2707', {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'tai-world-backend/1.0', 'Accept': 'application/vnd.github+json' }
    });
    if (!res.ok) throw new Error('github_' + res.status);
    const user = await res.json();
    const data = {
      githubRepos: Number(user.public_repos) || 0,
      githubFollowers: Number(user.followers) || 0,
      cachedAt: new Date(now).toISOString()
    };
    githubCache = { data, expiresAt: now + 10 * 60 * 1000 };
    return data;
  } catch {
    return githubCache.data || { githubRepos: 3, githubFollowers: 0, cachedAt: new Date(now).toISOString(), degraded: true };
  } finally {
    clearTimeout(timer);
  }
}

async function sendTelegramAlert(env, inquiry) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return false;
  const text = [
    '📩 TAI.WORLD · Liên hệ mới',
    `• Người gửi: ${inquiry.name}`,
    `• Email: ${inquiry.email}`,
    inquiry.organization ? `• Đơn vị: ${inquiry.organization}` : null,
    `• Nội dung:\n${inquiry.message}`
  ].filter(Boolean).join('\n');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text })
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const requestId = request.headers.get('X-Request-ID') || makeRequestId();

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin, requestId) });
    }

    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      // 1. Health endpoint
      if (request.method === 'GET' && path === '/api/health') {
        return json({
          ok: true,
          service: 'tai-world-api',
          version: '1.0.0',
          runtime: 'cloudflare-workers',
          database: env.DB ? 'd1-bound' : 'stateless',
          timestamp: new Date().toISOString(),
          requestId
        }, 200, origin, requestId);
      }

      // 2. Cached Portfolio & GitHub Stats
      if (request.method === 'GET' && path === '/api/stats') {
        const gh = await fetchGitHubStats();
        let inquiriesReceived = 0;
        let sharedSolarProjects = 0;
        if (env.DB) {
          const [c1, c2] = await Promise.all([
            env.DB.prepare('SELECT COUNT(*) AS total FROM contact_inquiries').first(),
            env.DB.prepare('SELECT COUNT(*) AS total FROM solar_projects').first()
          ]);
          inquiriesReceived = Number(c1?.total || 0);
          sharedSolarProjects = Number(c2?.total || 0);
        }
        return json({
          ok: true,
          data: { ...gh, inquiriesReceived, sharedSolarProjects },
          requestId
        }, 200, origin, requestId, { 'Cache-Control': 'public, max-age=120' });
      }

      // 3. Recruiter Contact Inquiry API
      if (request.method === 'POST' && path === '/api/contact') {
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const ipHash = await sha256Hex(ip + (env.RATE_SALT || 'tai-world'));
        const rl = checkRateLimit('contact:' + ipHash, RATE_LIMIT_MAX);
        if (!rl.allowed) {
          return json(
            { ok: false, error: { code: 'RATE_LIMITED', message: 'Bạn gửi quá nhanh, vui lòng thử lại sau ít phút.' }, requestId },
            429, origin, requestId, { 'Retry-After': String(rl.retryAfterSec), 'X-RateLimit-Remaining': '0' }
          );
        }

        let body;
        try { body = await request.json(); } catch {
          return json({ ok: false, error: { code: 'INVALID_JSON', message: 'Dữ liệu JSON không hợp lệ.' }, requestId }, 400, origin, requestId);
        }

        // Silent drop for honeypot bots
        if (body?.website && String(body.website).trim() !== '') {
          return json({ ok: true, id: 'accepted', requestId }, 201, origin, requestId);
        }

        const name = sanitizeText(body?.name, 100);
        const email = sanitizeText(body?.email, 254).toLowerCase();
        const organization = sanitizeText(body?.organization, 120);
        const message = sanitizeText(body?.message, 2000);

        if (name.length < 2) {
          return json({ ok: false, error: { code: 'VALIDATION_ERROR', field: 'name', message: 'Vui lòng nhập tên (tối thiểu 2 ký tự).' }, requestId }, 400, origin, requestId);
        }
        if (!isValidEmail(email)) {
          return json({ ok: false, error: { code: 'VALIDATION_ERROR', field: 'email', message: 'Địa chỉ email không hợp lệ.' }, requestId }, 400, origin, requestId);
        }
        if (message.length < 10) {
          return json({ ok: false, error: { code: 'VALIDATION_ERROR', field: 'message', message: 'Nội dung cần tối thiểu 10 ký tự.' }, requestId }, 400, origin, requestId);
        }

        const id = 'inq_' + crypto.randomUUID().slice(0, 10);
        const delivered = await sendTelegramAlert(env, { id, name, email, organization, message });

        if (env.DB) {
          await env.DB.prepare(
            'INSERT INTO contact_inquiries (id, name, email, organization, message, ip_hash, telegram_delivered) VALUES (?, ?, ?, ?, ?, ?, ?)'
          ).bind(id, name, email, organization, message, ipHash, delivered ? 1 : 0).run();
        }

        return json({ ok: true, id, delivered, requestId }, 201, origin, requestId, { 'X-RateLimit-Remaining': String(rl.remaining) });
      }

      // 4. Save Shareable Tài Solar Snapshot
      if (request.method === 'POST' && path === '/api/solar/projects') {
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const ipHash = await sha256Hex(ip + (env.RATE_SALT || 'tai-world'));
        const rl = checkRateLimit('solar:' + ipHash, 15);
        if (!rl.allowed) {
          return json({ ok: false, error: { code: 'RATE_LIMITED', message: 'Vượt giới hạn tạo bản lưu tạm thời.' }, requestId }, 429, origin, requestId);
        }

        let body;
        try { body = await request.json(); } catch {
          return json({ ok: false, error: { code: 'INVALID_JSON', message: 'Payload JSON không hợp lệ.' }, requestId }, 400, origin, requestId);
        }

        const title = sanitizeText(body?.title || 'Dự án Solar PV', 120);
        const kwp = Number(body?.kwp);
        const psh = Number(body?.psh);
        const pr = Number(body?.pr);
        const city = sanitizeText(body?.city || '', 80);
        const payloadJson = JSON.stringify(body?.payload ?? {});

        if (!Number.isFinite(kwp) || kwp <= 0 || kwp > 10000 || !Number.isFinite(psh) || psh < 1 || psh > 10 || !Number.isFinite(pr) || pr < 30 || pr > 100) {
          return json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Thông số kWp, PSH hoặc PR nằm ngoài giới hạn kỹ thuật.' }, requestId }, 400, origin, requestId);
        }
        if (payloadJson.length > 65536) {
          return json({ ok: false, error: { code: 'PAYLOAD_TOO_LARGE', message: 'Dữ liệu dự án vượt quá giới hạn 64 KB.' }, requestId }, 400, origin, requestId);
        }

        const idempotencyKey = sanitizeText(request.headers.get('Idempotency-Key') || '', 80) || null;
        if (env.DB && idempotencyKey) {
          const existing = await env.DB.prepare('SELECT id, title, kwp, psh, pr, created_at FROM solar_projects WHERE idempotency_key = ?').bind(idempotencyKey).first();
          if (existing) return json({ ok: true, project: existing, deduplicated: true, requestId }, 200, origin, requestId);
        }

        const id = 'pv-' + crypto.randomUUID().slice(0, 8);
        const expiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();
        if (env.DB) {
          await env.DB.prepare(
            'INSERT INTO solar_projects (id, idempotency_key, title, kwp, psh, pr, city, payload_json, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).bind(id, idempotencyKey, title, kwp, psh, pr, city, payloadJson, expiresAt).run();
        }
        return json({ ok: true, project: { id, title, kwp, psh, pr, city, expiresAt }, requestId }, 201, origin, requestId);
      }

      // 5. Retrieve Shareable Tài Solar Snapshot
      if (request.method === 'GET' && path.startsWith('/api/solar/projects/')) {
        const id = path.slice('/api/solar/projects/'.length);
        if (!/^[a-z0-9-]{4,32}$/.test(id) || !env.DB) {
          return json({ ok: false, error: { code: 'NOT_FOUND', message: 'Không tìm thấy bản lưu dự án.' }, requestId }, 404, origin, requestId);
        }
        const row = await env.DB.prepare('SELECT id, title, kwp, psh, pr, city, payload_json, views, created_at, expires_at FROM solar_projects WHERE id = ?').bind(id).first();
        if (!row || new Date(row.expires_at).getTime() < Date.now()) {
          return json({ ok: false, error: { code: 'NOT_FOUND', message: 'Dự án không tồn tại hoặc đã hết hạn.' }, requestId }, 404, origin, requestId);
        }
        await env.DB.prepare('UPDATE solar_projects SET views = views + 1 WHERE id = ?').bind(id).run();
        return json({
          ok: true,
          project: {
            id: row.id, title: row.title, kwp: row.kwp, psh: row.psh, pr: row.pr,
            city: row.city, payload: JSON.parse(row.payload_json), views: row.views + 1, createdAt: row.created_at
          },
          requestId
        }, 200, origin, requestId);
      }

      return json({ ok: false, error: { code: 'NOT_FOUND', message: 'Endpoint không tồn tại.' }, requestId }, 404, origin, requestId);
    } catch (err) {
      console.error(JSON.stringify({ level: 'error', requestId, path, message: err?.message || 'internal_error' }));
      return json({ ok: false, error: { code: 'INTERNAL_ERROR', message: 'Lỗi hệ thống tạm thời.' }, requestId }, 500, origin, requestId);
    }
  }
};
