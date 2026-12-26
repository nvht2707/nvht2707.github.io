// TAI.WORLD & Tài Solar · Unified Edge/Node API Core (Web Standard Fetch API, 0 dependencies)
// Single source of truth shared between Cloudflare Workers (worker.js) and local Node.js (server.mjs).

const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_BODY_BYTES = 96 * 1024;
const MAX_PROJECT_PAYLOAD_BYTES = 64 * 1024;
const PROJECT_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const GITHUB_CACHE_MS = 10 * 60 * 1000;

export function sanitizeText(value, maxLen) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

export async function sha256Hex(text, len = 24) {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, len);
}

export function constantTimeEqual(a, b) {
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  if (sa.length !== sb.length || sa.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (origin === 'https://nvht2707.github.io') return true;
  try {
    const u = new URL(origin);
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  } catch {
    return false;
  }
}

function makeHeaders(origin, requestId, extra = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key, X-Request-ID, X-Delete-Token',
    'Access-Control-Expose-Headers': 'X-Request-ID, X-RateLimit-Remaining',
    'Vary': 'Origin',
    'X-Request-ID': requestId,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    ...extra
  };
  if (isAllowedOrigin(origin)) headers['Access-Control-Allow-Origin'] = origin;
  else if (!origin) headers['Access-Control-Allow-Origin'] = 'https://nvht2707.github.io';
  return headers;
}

function json(body, status, origin, requestId, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: makeHeaders(origin, requestId, extra)
  });
}

function errJson(status, code, message, origin, requestId, extras = {}, headers = {}) {
  return json({ ok: false, error: { code, message, ...extras }, requestId }, status, origin, requestId, headers);
}

async function readJsonObject(request) {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    throw Object.assign(new Error('Payload too large'), { code: 'PAYLOAD_TOO_LARGE', status: 413 });
  }
  let parsed;
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { code: 'INVALID_JSON', status: 400 });
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw Object.assign(new Error('JSON body must be an object'), { code: 'INVALID_JSON', status: 400 });
  }
  return parsed;
}

export function createApiHandler({
  store: defaultStore = null,
  runtime = 'edge',
  storage: defaultStorage = 'memory',
  startedAt = Date.now(),
  contactRateLimit = 5,
  solarRateLimit = 15,
  deleteRateLimit = 20,
  quiet = false
} = {}) {
  const rateBuckets = new Map();
  let githubCache = { data: null, expiresAt: 0 };

  function log(entry) {
    if (!quiet) console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }));
  }

  function checkRate(key, max) {
    const now = Date.now();
    if (rateBuckets.size > 500) {
      for (const [k, list] of rateBuckets) {
        const active = list.filter(ts => now - ts < RATE_WINDOW_MS);
        if (active.length) rateBuckets.set(k, active);
        else rateBuckets.delete(k);
      }
    }
    const list = (rateBuckets.get(key) || []).filter(ts => now - ts < RATE_WINDOW_MS);
    if (list.length >= max) {
      rateBuckets.set(key, list);
      return { allowed: false, remaining: 0, retryAfterSec: Math.ceil((RATE_WINDOW_MS - (now - list[0])) / 1000) };
    }
    list.push(now);
    rateBuckets.set(key, list);
    return { allowed: true, remaining: max - list.length, retryAfterSec: 0 };
  }

  async function fetchGitHubStats() {
    const now = Date.now();
    if (githubCache.data && now < githubCache.expiresAt) return githubCache.data;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    try {
      const res = await fetch('https://api.github.com/users/nvht2707', {
        signal: ctrl.signal,
        headers: { 'User-Agent': 'tai-world-api', 'Accept': 'application/vnd.github+json' }
      });
      if (!res.ok) throw new Error('github_' + res.status);
      const user = await res.json();
      const data = {
        githubRepos: Number(user.public_repos) || 0,
        githubFollowers: Number(user.followers) || 0,
        cachedAt: new Date(now).toISOString()
      };
      githubCache = { data, expiresAt: now + GITHUB_CACHE_MS };
      return data;
    } catch {
      return githubCache.data || { githubRepos: 3, githubFollowers: 0, cachedAt: new Date(now).toISOString(), degraded: true };
    } finally {
      clearTimeout(timer);
    }
  }

  async function sendTelegramAlert(env, inquiry) {
    if (!env?.TELEGRAM_BOT_TOKEN || !env?.TELEGRAM_CHAT_ID) return false;
    const text = [
      '📩 TAI.WORLD · Liên hệ mới',
      `• Người gửi: ${inquiry.name}`,
      `• Email: ${inquiry.email}`,
      inquiry.organization ? `• Đơn vị: ${inquiry.organization}` : null,
      `• Nội dung:\n${inquiry.message}`
    ].filter(Boolean).join('\n');

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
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

  return async function handleApi(request, { store = defaultStore, storage = defaultStorage, env = {}, clientIp = '127.0.0.1' } = {}) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const requestId = sanitizeText(request.headers.get('X-Request-ID') || '', 64) || ('req_' + crypto.randomUUID().slice(0, 12));
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: makeHeaders(origin, requestId) });
    }

    if (!store) {
      return errJson(503, 'STORAGE_UNAVAILABLE', 'Dịch vụ lưu trữ chưa sẵn sàng.', origin, requestId);
    }

    try {
      // 1. Health & liveness
      if ((request.method === 'GET' || request.method === 'HEAD') && pathname === '/api/health') {
        const res = json({
          ok: true,
          service: 'tai-world-api',
          runtime,
          storage,
          uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
          timestamp: new Date().toISOString(),
          requestId
        }, 200, origin, requestId);
        return request.method === 'HEAD' ? new Response(null, { status: 200, headers: res.headers }) : res;
      }

      // 2. Portfolio & Solar aggregate telemetry
      if (request.method === 'GET' && pathname === '/api/stats') {
        const [gh, counts] = await Promise.all([fetchGitHubStats(), store.getStats()]);
        return json({
          ok: true,
          data: { ...gh, ...counts },
          requestId
        }, 200, origin, requestId, { 'Cache-Control': 'public, max-age=60' });
      }

      // 3. Recruiter / Collaboration contact inquiry
      if (request.method === 'POST' && pathname === '/api/contact') {
        const ipHash = await sha256Hex(clientIp + ':' + (env.RATE_SALT || 'tai-world'));
        const rl = checkRate('contact:' + ipHash, contactRateLimit);
        if (!rl.allowed) {
          return errJson(429, 'RATE_LIMITED', 'Bạn gửi quá nhanh, vui lòng thử lại sau ít phút.', origin, requestId, {}, {
            'Retry-After': String(rl.retryAfterSec),
            'X-RateLimit-Remaining': '0'
          });
        }

        let body;
        try { body = await readJsonObject(request); } catch (e) {
          return errJson(e.status || 400, e.code || 'INVALID_JSON', 'Dữ liệu gửi lên không hợp lệ.', origin, requestId);
        }

        if (body.website && String(body.website).trim() !== '') {
          return json({ ok: true, id: 'accepted', requestId }, 201, origin, requestId);
        }

        const name = sanitizeText(body.name, 100);
        const email = sanitizeText(body.email, 254).toLowerCase();
        const organization = sanitizeText(body.organization, 120);
        const message = sanitizeText(body.message, 2000);

        if (name.length < 2) return errJson(400, 'VALIDATION_ERROR', 'Vui lòng nhập tên (tối thiểu 2 ký tự).', origin, requestId, { field: 'name' });
        if (!isValidEmail(email)) return errJson(400, 'VALIDATION_ERROR', 'Địa chỉ email không hợp lệ.', origin, requestId, { field: 'email' });
        if (message.length < 10) return errJson(400, 'VALIDATION_ERROR', 'Nội dung cần tối thiểu 10 ký tự.', origin, requestId, { field: 'message' });

        const inquiry = {
          id: 'inq_' + crypto.randomUUID().slice(0, 10),
          name, email, organization, message, ipHash,
          createdAt: new Date().toISOString()
        };
        inquiry.delivered = await sendTelegramAlert(env, inquiry);
        await store.saveInquiry(inquiry);
        log({ level: 'info', event: 'contact_created', requestId, id: inquiry.id, delivered: inquiry.delivered });

        return json({ ok: true, id: inquiry.id, delivered: inquiry.delivered, requestId }, 201, origin, requestId, {
          'X-RateLimit-Remaining': String(rl.remaining)
        });
      }

      // 4. List recent active Solar snapshots (metadata only)
      if (request.method === 'GET' && pathname === '/api/solar/projects') {
        const limitRaw = Number(url.searchParams.get('limit') || 12);
        const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, Math.trunc(limitRaw))) : 12;
        const projects = await store.listProjects(limit);
        return json({ ok: true, projects, requestId }, 200, origin, requestId, { 'Cache-Control': 'no-store' });
      }

      // 5. Save shareable Solar project snapshot
      if (request.method === 'POST' && pathname === '/api/solar/projects') {
        const ipHash = await sha256Hex(clientIp + ':' + (env.RATE_SALT || 'tai-world'));
        const rl = checkRate('solar:' + ipHash, solarRateLimit);
        if (!rl.allowed) {
          return errJson(429, 'RATE_LIMITED', 'Vượt giới hạn lưu dự án tạm thời.', origin, requestId, {}, {
            'Retry-After': String(rl.retryAfterSec),
            'X-RateLimit-Remaining': '0'
          });
        }

        let body;
        try { body = await readJsonObject(request); } catch (e) {
          return errJson(e.status || 400, e.code || 'INVALID_JSON', 'Payload JSON không hợp lệ.', origin, requestId);
        }

        const title = sanitizeText(body.title || 'Dự án Solar PV', 120) || 'Dự án Solar PV';
        const kwp = Number(body.kwp);
        const psh = Number(body.psh);
        const pr = Number(body.pr);
        const city = sanitizeText(body.city || '', 80);
        const payload = body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload) ? body.payload : {};
        const payloadStr = JSON.stringify(payload);

        if (!Number.isFinite(kwp) || kwp <= 0 || kwp > 10000 || !Number.isFinite(psh) || psh < 1 || psh > 10 || !Number.isFinite(pr) || pr < 30 || pr > 100) {
          return errJson(400, 'VALIDATION_ERROR', 'Thông số kWp, PSH hoặc PR nằm ngoài giới hạn kỹ thuật.', origin, requestId);
        }
        if (new TextEncoder().encode(payloadStr).byteLength > MAX_PROJECT_PAYLOAD_BYTES) {
          return errJson(400, 'PAYLOAD_TOO_LARGE', 'Dữ liệu dự án vượt quá giới hạn 64 KB.', origin, requestId);
        }

        const idemKey = sanitizeText(request.headers.get('Idempotency-Key') || '', 80) || null;
        if (idemKey) {
          const existing = await store.findProjectByIdempotency(idemKey);
          if (existing) {
            return json({ ok: true, project: existing, deduplicated: true, requestId }, 200, origin, requestId);
          }
        }

        const id = 'pv-' + crypto.randomUUID().slice(0, 8);
        const deleteToken = 'del_' + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
        const deleteTokenHash = await sha256Hex(deleteToken, 40);
        const now = Date.now();
        const project = {
          id, title, kwp, psh, pr, city, payload,
          views: 0,
          createdAt: new Date(now).toISOString(),
          expiresAt: new Date(now + PROJECT_TTL_MS).toISOString()
        };

        await store.saveProject(project, idemKey, deleteTokenHash);
        log({ level: 'info', event: 'solar_project_saved', requestId, id, kwp });

        return json({ ok: true, project, deleteToken, requestId }, 201, origin, requestId, {
          'X-RateLimit-Remaining': String(rl.remaining)
        });
      }

      // 6. Retrieve or Delete a Solar snapshot by short ID
      if (pathname.startsWith('/api/solar/projects/')) {
        const id = pathname.slice('/api/solar/projects/'.length);
        if (!/^[a-z0-9-]{4,32}$/.test(id)) {
          return errJson(404, 'NOT_FOUND', 'Không tìm thấy bản lưu dự án.', origin, requestId);
        }

        if (request.method === 'GET') {
          const project = await store.getProject(id);
          if (!project) return errJson(404, 'NOT_FOUND', 'Dự án không tồn tại hoặc đã hết hạn.', origin, requestId);
          return json({ ok: true, project, requestId }, 200, origin, requestId);
        }

        if (request.method === 'DELETE') {
          const ipHash = await sha256Hex(clientIp + ':' + (env.RATE_SALT || 'tai-world'));
          const rl = checkRate('delete:' + ipHash, deleteRateLimit);
          if (!rl.allowed) {
            return errJson(429, 'RATE_LIMITED', 'Thao tác xóa quá nhanh, vui lòng thử lại sau.', origin, requestId, {}, {
              'Retry-After': String(rl.retryAfterSec),
              'X-RateLimit-Remaining': '0'
            });
          }

          const token = sanitizeText(request.headers.get('X-Delete-Token') || '', 80);
          if (!token) return errJson(403, 'FORBIDDEN', 'Thiếu mã xác thực xóa dự án.', origin, requestId);
          const tokenHash = await sha256Hex(token, 40);
          const outcome = await store.deleteProject(id, tokenHash);
          if (outcome === 'not_found') return errJson(404, 'NOT_FOUND', 'Không tìm thấy dự án.', origin, requestId);
          if (outcome === 'forbidden') return errJson(403, 'FORBIDDEN', 'Mã xác thực xóa không hợp lệ.', origin, requestId);
          log({ level: 'info', event: 'solar_project_deleted', requestId, id });
          return json({ ok: true, deleted: id, requestId }, 200, origin, requestId);
        }
      }

      return errJson(404, 'NOT_FOUND', 'Endpoint không tồn tại.', origin, requestId);
    } catch (err) {
      log({ level: 'error', requestId, pathname, message: err?.message || 'internal_error' });
      return errJson(500, 'INTERNAL_ERROR', 'Lỗi hệ thống tạm thời.', origin, requestId);
    }
  };
}
