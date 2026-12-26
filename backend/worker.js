// TAI.WORLD & Tài Solar · Cloudflare Workers Edge Adapter (D1 + Telegram Alerts)
// Deploy: `cd backend && npx wrangler deploy`

import { createApiHandler, constantTimeEqual } from './core.mjs';

// Module-level handler keeps rateBuckets, githubCache & uptime alive across warm Worker invocations.
const handleApi = createApiHandler({ runtime: 'cloudflare-workers' });

function safeParseJson(str) {
  try {
    const val = JSON.parse(str);
    return val && typeof val === 'object' ? val : {};
  } catch {
    return {};
  }
}

function createD1Store(db) {
  const nowIso = () => new Date().toISOString();

  return {
    async getStats() {
      if (!db) return { inquiriesReceived: 0, sharedSolarProjects: 0 };
      const [c1, c2] = await Promise.all([
        db.prepare('SELECT COUNT(*) AS total FROM contact_inquiries').first(),
        db.prepare('SELECT COUNT(*) AS total FROM solar_projects WHERE expires_at > ?').bind(nowIso()).first()
      ]);
      return {
        inquiriesReceived: Number(c1?.total || 0),
        sharedSolarProjects: Number(c2?.total || 0)
      };
    },

    async saveInquiry(inq) {
      if (!db) return;
      await db.prepare(
        'INSERT INTO contact_inquiries (id, name, email, organization, message, ip_hash, telegram_delivered) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).bind(inq.id, inq.name, inq.email, inq.organization, inq.message, inq.ipHash, inq.delivered ? 1 : 0).run();
    },

    async findProjectByIdempotency(key) {
      if (!db) return null;
      const now = nowIso();
      const row = await db.prepare(
        'SELECT id, title, kwp, psh, pr, city, payload_json, views, created_at, expires_at FROM solar_projects WHERE idempotency_key = ?'
      ).bind(key).first();
      if (!row) return null;
      // Clean up expired row so reusing the idempotency key won't violate UNIQUE constraint.
      if (row.expires_at <= now) {
        await db.prepare('DELETE FROM solar_projects WHERE id = ?').bind(row.id).run();
        return null;
      }
      return {
        id: row.id, title: row.title, kwp: row.kwp, psh: row.psh, pr: row.pr,
        city: row.city, payload: safeParseJson(row.payload_json), views: row.views,
        createdAt: row.created_at, expiresAt: row.expires_at
      };
    },

    async saveProject(project, idempotencyKey, deleteTokenHash) {
      if (!db) return;
      await db.prepare(
        'INSERT INTO solar_projects (id, idempotency_key, delete_token_hash, title, kwp, psh, pr, city, payload_json, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(
        project.id, idempotencyKey, deleteTokenHash, project.title, project.kwp, project.psh, project.pr,
        project.city, JSON.stringify(project.payload), project.createdAt, project.expiresAt
      ).run();
    },

    async listProjects(limit) {
      if (!db) return [];
      const res = await db.prepare(
        'SELECT id, title, kwp, psh, pr, city, views, created_at, expires_at FROM solar_projects WHERE expires_at > ? ORDER BY created_at DESC LIMIT ?'
      ).bind(nowIso(), limit).all();
      return (res.results || []).map(r => ({
        id: r.id, title: r.title, kwp: r.kwp, psh: r.psh, pr: r.pr,
        city: r.city, views: r.views, createdAt: r.created_at, expiresAt: r.expires_at
      }));
    },

    async getProject(id) {
      if (!db) return null;
      const row = await db.prepare(
        'SELECT id, title, kwp, psh, pr, city, payload_json, views, created_at, expires_at FROM solar_projects WHERE id = ? AND expires_at > ?'
      ).bind(id, nowIso()).first();
      if (!row) return null;
      await db.prepare('UPDATE solar_projects SET views = views + 1 WHERE id = ?').bind(id).run();
      return {
        id: row.id, title: row.title, kwp: row.kwp, psh: row.psh, pr: row.pr,
        city: row.city, payload: safeParseJson(row.payload_json), views: row.views + 1,
        createdAt: row.created_at, expiresAt: row.expires_at
      };
    },

    async deleteProject(id, deleteTokenHash) {
      if (!db) return 'not_found';
      const row = await db.prepare('SELECT delete_token_hash FROM solar_projects WHERE id = ?').bind(id).first();
      if (!row) return 'not_found';
      if (!constantTimeEqual(row.delete_token_hash, deleteTokenHash)) return 'forbidden';
      await db.prepare('DELETE FROM solar_projects WHERE id = ?').bind(id).run();
      return 'deleted';
    }
  };
}

export default {
  async fetch(request, env = {}) {
    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    return handleApi(request, {
      store: createD1Store(env.DB),
      storage: env.DB ? 'd1-bound' : 'stateless',
      env,
      clientIp
    });
  }
};
