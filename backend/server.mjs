// TAI.WORLD & Tài Solar · Lean Local Node.js Adapter + Static Server (0 dependencies)
// Run: node backend/server.mjs (defaults to http://127.0.0.1:4173)

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApiHandler, constantTimeEqual } from './core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, '..');
const SITE_ROOT_PREFIX = SITE_ROOT.endsWith(path.sep) ? SITE_ROOT : SITE_ROOT + path.sep;
const DEFAULT_STORE = path.join(__dirname, 'data', 'store.json');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_RAW_BODY_BYTES = 128 * 1024;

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

function createJsonFileStore(storeFile) {
  let state;
  try {
    const raw = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    state = {
      inquiries: Array.isArray(raw.inquiries) ? raw.inquiries : [],
      solarProjects: raw.solarProjects && typeof raw.solarProjects === 'object' ? raw.solarProjects : {},
      idempotency: raw.idempotency && typeof raw.idempotency === 'object' ? raw.idempotency : {}
    };
  } catch {
    state = { inquiries: [], solarProjects: {}, idempotency: {} };
  }

  function persist() {
    fs.mkdirSync(path.dirname(storeFile), { recursive: true });
    const tmp = `${storeFile}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, storeFile);
  }

  const isAlive = p => p && new Date(p.expiresAt).getTime() > Date.now();
  const stripInternal = ({ deleteTokenHash, ...pub }) => pub;

  return {
    async getStats() {
      const activeProjects = Object.values(state.solarProjects).filter(isAlive).length;
      return { inquiriesReceived: state.inquiries.length, sharedSolarProjects: activeProjects };
    },
    async saveInquiry(inq) {
      state.inquiries.unshift(inq);
      persist();
    },
    async findProjectByIdempotency(key) {
      const id = state.idempotency[key];
      const existing = id ? state.solarProjects[id] : null;
      if (existing && !isAlive(existing)) {
        delete state.solarProjects[id];
        delete state.idempotency[key];
        persist();
        return null;
      }
      return isAlive(existing) ? stripInternal(existing) : null;
    },
    async saveProject(project, idempotencyKey, deleteTokenHash) {
      state.solarProjects[project.id] = { ...project, deleteTokenHash };
      if (idempotencyKey) state.idempotency[idempotencyKey] = project.id;
      persist();
    },
    async listProjects(limit) {
      return Object.values(state.solarProjects)
        .filter(isAlive)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, limit)
        .map(({ id, title, kwp, psh, pr, city, views, createdAt, expiresAt }) => ({
          id, title, kwp, psh, pr, city, views, createdAt, expiresAt
        }));
    },
    async getProject(id) {
      const project = state.solarProjects[id];
      if (!isAlive(project)) return null;
      project.views = (project.views || 0) + 1;
      persist();
      return stripInternal(project);
    },
    async deleteProject(id, deleteTokenHash) {
      const project = state.solarProjects[id];
      if (!project) return 'not_found';
      if (!constantTimeEqual(project.deleteTokenHash, deleteTokenHash)) return 'forbidden';
      delete state.solarProjects[id];
      for (const [k, v] of Object.entries(state.idempotency)) {
        if (v === id) delete state.idempotency[k];
      }
      persist();
      return 'deleted';
    }
  };
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on('data', chunk => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_RAW_BODY_BYTES) {
        settled = true;
        reject(Object.assign(new Error('Body limit exceeded'), { code: 'PAYLOAD_TOO_LARGE' }));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks));
      }
    });
    req.on('error', err => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function isBlockedStaticPath(pathname) {
  const lower = pathname.toLowerCase();
  if (lower === '/backend' || lower.startsWith('/backend/')) return true;
  // Block hidden files/directories like /.git/, /.env, etc.
  return lower.split('/').some(seg => seg.startsWith('.'));
}

export function createApp({
  storeFile = DEFAULT_STORE,
  contactRateLimit = Number(process.env.RATE_LIMIT_CONTACT || 5),
  solarRateLimit = Number(process.env.RATE_LIMIT_SOLAR || 15),
  deleteRateLimit = Number(process.env.RATE_LIMIT_DELETE || 20),
  quiet = false
} = {}) {
  const handleApi = createApiHandler({
    store: createJsonFileStore(storeFile),
    runtime: 'node-local',
    storage: 'json-file',
    contactRateLimit,
    solarRateLimit,
    deleteRateLimit,
    quiet
  });

  return http.createServer(async (req, res) => {
    let url, pathname;
    try {
      const hostHeader = req.headers.host || `${HOST}:${PORT}`;
      url = new URL(req.url || '/', `http://${hostHeader}`);
      pathname = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    // 1. API delegation to shared Fetch core
    if (pathname.startsWith('/api/')) {
      try {
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
        }
        const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(req.method || 'GET');
        const body = hasBody ? await readRawBody(req) : undefined;
        const webReq = new Request(url.toString(), { method: req.method, headers, body });
        const webRes = await handleApi(webReq, { env: process.env, clientIp: req.socket.remoteAddress || '127.0.0.1' });

        res.writeHead(webRes.status, Object.fromEntries(webRes.headers.entries()));
        const buf = Buffer.from(await webRes.arrayBuffer());
        res.end(buf);
      } catch (err) {
        const isTooLarge = err?.code === 'PAYLOAD_TOO_LARGE';
        res.writeHead(isTooLarge ? 413 : 500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          ok: false,
          error: {
            code: isTooLarge ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL_ERROR',
            message: isTooLarge ? 'Dữ liệu vượt giới hạn cho phép.' : 'Lỗi máy chủ tạm thời.'
          }
        }));
      }
      return;
    }

    // 2. Static site serving (blocks /backend & dotfiles case-insensitively)
    if (isBlockedStaticPath(pathname)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    let fp = path.resolve(SITE_ROOT, pathname === '/' ? 'index.html' : pathname.slice(1));
    if (fp !== SITE_ROOT && !fp.startsWith(SITE_ROOT_PREFIX)) {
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
    const headers = {
      'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(fp);
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createApp().listen(PORT, HOST, () => {
    console.log(`TAI.WORLD Full-Stack Server running at http://${HOST}:${PORT}/ (Solar at /solar/, API at /api/*)`);
  });
}
