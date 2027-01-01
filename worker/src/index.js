import { Buffer } from 'node:buffer';

const MAX_PHOTO = 1_300_000;      // D1 rows top out at 2 MB, and base64 adds a third
const MAX_TOTAL = 320_000_000;    // stay under D1's 500 MB free database limit
const MAX_POSTS = 2000;
const ID = /^[0-9a-f-]{36}$/;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Device, X-Admin',
  'Access-Control-Max-Age': '86400',
};
const json = (data, status = 200) => new Response(
  typeof data === 'string' ? data : JSON.stringify(data),
  { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const fail = (status, error) => json({ error }, status);
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Buffer.from(d).toString('hex');
}
const bump = (db) => db.prepare("UPDATE meta SET v = v + 1 WHERE k = 'version'");

let cached = { v: -1, body: '' };

async function feed(url, env) {
  const v = await env.DB.prepare("SELECT v FROM meta WHERE k = 'version'").first('v');
  if (Number(url.searchParams.get('v')) === v) return json({ v, same: true });
  if (cached.v !== v) {
    const [posts, photos] = await env.DB.batch([
      env.DB.prepare('SELECT id, name, bar, note, created_at AS t FROM posts ORDER BY created_at'),
      env.DB.prepare('SELECT id, post_id, w, h FROM photos ORDER BY created_at'),
    ]);
    const byId = new Map(posts.results.map((p) => [p.id, { ...p, photos: [] }]));
    for (const { post_id, ...ph } of photos.results) byId.get(post_id)?.photos.push(ph);
    cached = { v, body: JSON.stringify({ v, posts: [...byId.values()] }) };
  }
  return json(cached.body);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const [, root, kind, id, sub] = url.pathname.split('/');
    if (root !== 'api') return fail(404, 'Not found');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    try {
      if (req.method === 'GET' && kind === 'feed') return await feed(url, env);

      if (req.method === 'GET' && kind === 'photo' && ID.test(id)) {
        const b64 = await env.DB.prepare('SELECT b64 FROM blobs WHERE id = ?').bind(id).first('b64');
        if (!b64) return fail(404, 'No such photo');
        return new Response(Buffer.from(b64, 'base64'), { headers: {
          ...CORS, 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=86400',
        } });
      }

      // Everything below changes data.
      const { success } = await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') ?? 'local' });
      if (!success) return fail(429, 'Too many uploads at once. Give it a minute.');

      const device = req.headers.get('X-Device') ?? '';
      if (!ID.test(device)) return fail(400, 'Missing device id');
      const owner = await sha(device);

      if (req.method === 'POST' && kind === 'posts' && !id) {
        const b = await req.json().catch(() => null);
        const name = clean(b?.name, 40), bar = clean(b?.bar, 60), note = clean(b?.note, 280);
        if (!ID.test(b?.id ?? '') || !name || !bar) return fail(400, 'Need a name and a bar');
        const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM posts').first('n');
        if (n >= MAX_POSTS) return fail(507, 'The tour is full');
        // Ids come from the phone, so a retry on bad bar wifi never double-posts.
        await env.DB.batch([
          env.DB.prepare('INSERT OR IGNORE INTO posts VALUES (?,?,?,?,?,?)')
            .bind(b.id, name, bar, note, owner, Date.now()),
          bump(env.DB),
        ]);
        return json({ ok: true });
      }

      if (kind === 'posts' && ID.test(id ?? '')) {
        const post = await env.DB.prepare('SELECT owner FROM posts WHERE id = ?').bind(id).first();
        const admin = !!env.ADMIN_KEY && req.headers.get('X-Admin') === env.ADMIN_KEY;
        if (!post) return fail(404, 'That check-in is gone');
        if (post.owner !== owner && !admin) return fail(403, 'Not your check-in');

        if (req.method === 'PUT' && ID.test(sub ?? '')) {
          if (Number(req.headers.get('Content-Length')) > MAX_PHOTO) return fail(413, 'Photo too big');
          const buf = Buffer.from(await req.arrayBuffer());
          if (buf.length > MAX_PHOTO) return fail(413, 'Photo too big');
          if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return fail(415, 'JPEG photos only');
          const dup = await env.DB.prepare('SELECT 1 AS x FROM photos WHERE id = ?').bind(sub).first();
          if (dup) return json({ ok: true });
          const used = await env.DB.prepare("SELECT v FROM meta WHERE k = 'bytes'").first('v');
          if (used + buf.length > MAX_TOTAL) return fail(507, 'Photo storage is full');
          const dim = (k) => Math.min(5000, Math.max(1, parseInt(url.searchParams.get(k), 10) || 1));
          await env.DB.batch([
            env.DB.prepare('INSERT INTO photos VALUES (?,?,?,?,?,?)')
              .bind(sub, id, dim('w'), dim('h'), buf.length, Date.now()),
            env.DB.prepare('INSERT INTO blobs VALUES (?,?)').bind(sub, buf.toString('base64')),
            env.DB.prepare("UPDATE meta SET v = v + ? WHERE k = 'bytes'").bind(buf.length),
            bump(env.DB),
          ]);
          return json({ ok: true });
        }

        if (req.method === 'DELETE' && !sub) {
          await env.DB.batch([
            env.DB.prepare("UPDATE meta SET v = v - (SELECT COALESCE(SUM(bytes),0) FROM photos WHERE post_id = ?) WHERE k = 'bytes'").bind(id),
            env.DB.prepare('DELETE FROM blobs WHERE id IN (SELECT id FROM photos WHERE post_id = ?)').bind(id),
            env.DB.prepare('DELETE FROM photos WHERE post_id = ?').bind(id),
            env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id),
            bump(env.DB),
          ]);
          return json({ ok: true });
        }
      }
      return fail(404, 'Not found');
    } catch (e) {
      console.error(e);
      return fail(500, 'Something broke. Try again.');
    }
  },
};
