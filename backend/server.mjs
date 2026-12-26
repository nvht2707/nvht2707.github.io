// TAI.WORLD & Tài Solar · Zero-Dependency Local Full-Stack Backend + Static Server
// Run: node backend/server.mjs (defaults to http://127.0.0.1:4173)

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const STARTED_AT = Date.now();

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_CONTACT = Number(process.env.RATE_LIMIT_CONTACT || 5);
const RATE_LIMIT_SOLAR = Number(process.env.RATE_LIMIT_SOLAR || 15);
const MAX_BODY_BYTES = 96 * 1024;

const ALLOWED_ORIGINS = new Set([
  'https://nvht2707.github.io',
  `http://127.0.0.1:${PORT}`,
  `http://localhost:${PORT}`,
  'http://127.0.0.1:4173',
  'http://localhost:4173'
]);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

function loadStore(storeFile = STORE_PATH) {
  try {
    const raw = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    return {
      inquiries: Array.isArray(raw.inquiries) ? raw.inquiries : [],
      solarProjects: raw.solarProjects && typeof raw.solarProjects === 'object' ? raw.solarProjects : {},
      idempotency: raw.idempotency && typeof raw.idempotency === 'object' ? raw.idempotency : {}
    };
  } catch {
    return { inquiries: [], solarProjects: {}, idempotency: {} };
  }
}

function saveStore(store, storeFile = STORE_PATH) {
  fs.mkdirSync(path.dirname(storeFile), { recursive: true });
  const tmp = storeFile + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, storeFile);
}

function sanitizeText(value, maxLen) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, maxLen);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

function hashIp(ip) {
  return crypto.createHash('sha256').update(ip + ':tai-world-local').digest('hex').slice(0, 24);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { code: 'PAYLOAD_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { code: 'INVALID_JSON' }));
      }
    });
    req.on('error', reject);
  });
}

export function createApp({ storeFile = STORE_PATH, contactRateLimit = RATE_LIMIT_CONTACT, quiet = false } = {}) {
  const store = loadStore(storeFile);
  const rateBuckets = new Map();
  let githubCache = { data: null, expiresAt: 0 };

  function log(entry) {
    if (!quiet) console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }));
  }

  function checkRate(key, max) {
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

  async function fetchGitHubStats() {
    const now = Date.now();
    if (githubCache.data && now < githubCache.expiresAt) return githubCache.data;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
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

  async function sendTelegramAlert(inquiry) {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!token || !chatId) return false;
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
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text })
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  function sendJson(res, status, payload, origin, requestId, extraHeaders = {}) {
    const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://nvht2707.github.io';
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': allow,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key, X-Request-ID',
      'Access-Control-Expose-Headers': 'X-Request-ID, X-RateLimit-Remaining',
      'Vary': 'Origin',
      'X-Request-ID': requestId,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...extraHeaders
    });
    res.end(JSON.stringify(payload));
  }

  return http.createServer(async (req, res) => {
    const origin = req.headers.origin || '';
    const requestId = sanitizeText(req.headers['x-request-id'] || '', 64) || ('req_' + crypto.randomUUID().slice(0, 12));
    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    const pathname = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';

    if (req.method === 'OPTIONS' && pathname.startsWith('/api/')) {
      sendJson(res, 204, {}, origin, requestId);
      return;
    }

    // === API ROUTES ===
    if (pathname.startsWith('/api/')) {
      try {
        if (req.method === 'GET' && pathname === '/api/health') {
          sendJson(res, 200, {
            ok: true,
            service: 'tai-world-api',
            version: '1.0.0',
            runtime: 'node-local',
            uptimeSec: Math.floor((Date.now() - STARTED_AT) / 1000),
            timestamp: new Date().toISOString(),
            requestId
          }, origin, requestId);
          return;
        }

        if (req.method === 'GET' && pathname === '/api/stats') {
          const gh = await fetchGitHubStats();
          sendJson(res, 200, {
            ok: true,
            data: {
              ...gh,
              inquiriesReceived: store.inquiries.length,
              sharedSolarProjects: Object.keys(store.solarProjects).length
            },
            requestId
          }, origin, requestId, { 'Cache-Control': 'public, max-age=60' });
          return;
        }

        if (req.method === 'POST' && pathname === '/api/contact') {
          const ipHash = hashIp(req.socket.remoteAddress || '127.0.0.1');
          const rl = checkRate('contact:' + ipHash, contactRateLimit);
          if (!rl.allowed) {
            sendJson(res, 429, {
              ok: false,
              error: { code: 'RATE_LIMITED', message: 'Bạn gửi quá nhanh, vui lòng thử lại sau ít phút.' },
              requestId
            }, origin, requestId, { 'Retry-After': String(rl.retryAfterSec), 'X-RateLimit-Remaining': '0' });
            return;
          }

          let body;
          try { body = await readJsonBody(req); } catch (e) {
            sendJson(res, 400, { ok: false, error: { code: e.code || 'INVALID_JSON', message: 'Dữ liệu gửi lên không hợp lệ.' }, requestId }, origin, requestId);
            return;
          }

          if (body?.website && String(body.website).trim() !== '') {
            sendJson(res, 201, { ok: true, id: 'accepted', requestId }, origin, requestId);
            return;
          }

          const name = sanitizeText(body?.name, 100);
          const email = sanitizeText(body?.email, 254).toLowerCase();
          const organization = sanitizeText(body?.organization, 120);
          const message = sanitizeText(body?.message, 2000);

          if (name.length < 2) {
            sendJson(res, 400, { ok: false, error: { code: 'VALIDATION_ERROR', field: 'name', message: 'Vui lòng nhập tên (tối thiểu 2 ký tự).' }, requestId }, origin, requestId);
            return;
          }
          if (!isValidEmail(email)) {
            sendJson(res, 400, { ok: false, error: { code: 'VALIDATION_ERROR', field: 'email', message: 'Địa chỉ email không hợp lệ.' }, requestId }, origin, requestId);
            return;
          }
          if (message.length < 10) {
            sendJson(res, 400, { ok: false, error: { code: 'VALIDATION_ERROR', field: 'message', message: 'Nội dung cần tối thiểu 10 ký tự.' }, requestId }, origin, requestId);
            return;
          }

          const inquiry = {
            id: 'inq_' + crypto.randomUUID().slice(0, 10),
            name, email, organization, message, ipHash,
            createdAt: new Date().toISOString()
          };
          inquiry.delivered = await sendTelegramAlert(inquiry);
          store.inquiries.unshift(inquiry);
          saveStore(store, storeFile);
          log({ level: 'info', event: 'contact_created', requestId, id: inquiry.id, delivered: inquiry.delivered });

          sendJson(res, 201, { ok: true, id: inquiry.id, delivered: inquiry.delivered, requestId }, origin, requestId, { 'X-RateLimit-Remaining': String(rl.remaining) });
          return;
        }

        if (req.method === 'POST' && pathname === '/api/solar/projects') {
          const ipHash = hashIp(req.socket.remoteAddress || '127.0.0.1');
          const rl = checkRate('solar:' + ipHash, RATE_LIMIT_SOLAR);
          if (!rl.allowed) {
            sendJson(res, 429, { ok: false, error: { code: 'RATE_LIMITED', message: 'Vượt giới hạn lưu dự án.' }, requestId }, origin, requestId);
            return;
          }

          let body;
          try { body = await readJsonBody(req); } catch (e) {
            sendJson(res, 400, { ok: false, error: { code: e.code || 'INVALID_JSON', message: 'Payload JSON không hợp lệ.' }, requestId }, origin, requestId);
            return;
          }

          const title = sanitizeText(body?.title || 'Dự án Solar PV', 120);
          const kwp = Number(body?.kwp);
          const psh = Number(body?.psh);
          const pr = Number(body?.pr);
          const city = sanitizeText(body?.city || '', 80);
          const payload = body?.payload && typeof body.payload === 'object' ? body.payload : {};
          const payloadStr = JSON.stringify(payload);

          if (!Number.isFinite(kwp) || kwp <= 0 || kwp > 10000 || !Number.isFinite(psh) || psh < 1 || psh > 10 || !Number.isFinite(pr) || pr < 30 || pr > 100) {
            sendJson(res, 400, { ok: false, error: { code: 'VALIDATION_ERROR', message: 'Thông số kWp, PSH hoặc PR không hợp lệ.' }, requestId }, origin, requestId);
            return;
          }
          if (payloadStr.length > 65536) {
            sendJson(res, 400, { ok: false, error: { code: 'PAYLOAD_TOO_LARGE', message: 'Dữ liệu dự án vượt quá 64 KB.' }, requestId }, origin, requestId);
            return;
          }

          const idemKey = sanitizeText(req.headers['idempotency-key'] || '', 80);
          if (idemKey && store.idempotency[idemKey] && store.solarProjects[store.idempotency[idemKey]]) {
            const existing = store.solarProjects[store.idempotency[idemKey]];
            sendJson(res, 200, { ok: true, project: existing, deduplicated: true, requestId }, origin, requestId);
            return;
          }

          const id = 'pv-' + crypto.randomUUID().slice(0, 8);
          const project = {
            id, title, kwp, psh, pr, city, payload,
            views: 0,
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString()
          };
          store.solarProjects[id] = project;
          if (idemKey) store.idempotency[idemKey] = id;
          saveStore(store, storeFile);
          log({ level: 'info', event: 'solar_project_saved', requestId, id, kwp });

          sendJson(res, 201, { ok: true, project, requestId }, origin, requestId);
          return;
        }

        if (req.method === 'GET' && pathname.startsWith('/api/solar/projects/')) {
          const id = pathname.slice('/api/solar/projects/'.length);
          const project = /^[a-z0-9-]{4,32}$/.test(id) ? store.solarProjects[id] : null;
          if (!project || new Date(project.expiresAt).getTime() < Date.now()) {
            sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: 'Không tìm thấy bản lưu dự án.' }, requestId }, origin, requestId);
            return;
          }
          project.views = (project.views || 0) + 1;
          saveStore(store, storeFile);
          sendJson(res, 200, { ok: true, project, requestId }, origin, requestId);
          return;
        }

        sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: 'Endpoint không tồn tại.' }, requestId }, origin, requestId);
      } catch (err) {
        log({ level: 'error', requestId, pathname, message: err?.message || 'internal_error' });
        sendJson(res, 500, { ok: false, error: { code: 'INTERNAL_ERROR', message: 'Lỗi máy chủ tạm thời.' }, requestId }, origin, requestId);
      }
      return;
    }

    // === STATIC SITE SERVING (blocks access to /backend/ internals) ===
    if (pathname === '/backend' || pathname.startsWith('/backend/')) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    let fp = path.resolve(SITE_ROOT, pathname === '/' ? 'index.html' : pathname.slice(1));
    if (!fp.startsWith(SITE_ROOT)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
    if (!fs.existsSync(fp)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(fp).pipe(res);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp();
  app.listen(PORT, HOST, () => {
    console.log(`TAI.WORLD Full-Stack Server running at http://${HOST}:${PORT}/ (API at /api/*)`);
  });
}
