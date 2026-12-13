// Try to Cancel: API Worker.
// Static files in /public are served by Workers Static Assets; this Worker
// only answers /api/* and keeps the leaderboard in D1.
//
// Timing is server-authoritative: /api/start hands out a signed token with the
// server's start time, /api/finish measures the elapsed time on the server and
// signs the result, and /api/submit accepts that signed result once.

import {
  signToken, verifyToken, cleanName, nameKey, isBlockedName,
  fasterThanShare, bucketFor, dayKey,
} from './lib.js';

const MAX_MS = 60 * 60 * 1000;           // a run longer than an hour is not a run
const RESULT_TTL = 24 * 60 * 60 * 1000;  // you have a day to put your name on it
const SUBMITS_PER_HOUR = 20;             // per IP
const BOARD_SIZE = 50;
const BOARD_CACHE_SECONDS = 15;
const HIST_CACHE_SECONDS = 60;

const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
});
const fail = (status, error, message) => json({ error, message }, status);

async function readJson(req) {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 4096) return null;
  try { return await req.json(); } catch { return null; }
}

async function ipHash(req, secret) {
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}|${secret}`));
  return [...new Uint8Array(digest).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const minMs = (env) => {
  const n = Number(env.MIN_MS);
  return Number.isFinite(n) && n >= 0 ? n : 25_000;
};

// ---------- cached reads ----------

// Two layers: this isolate's memory, then the data centre's cache. Either can be
// missing (cold isolate, or no Cache API on some setups); then we just hit D1.
const memo = new Map();

async function cached(ctx, key, seconds, load) {
  const now = Date.now();
  const m = memo.get(key);
  if (m && now - m.at < seconds * 1000) return m.data;

  const req = new Request(`https://cache.internal/${key}`);
  try {
    const hit = await caches.default.match(req);
    if (hit) {
      const data = await hit.json();
      memo.set(key, { at: now, data });
      return data;
    }
  } catch { /* cache unavailable */ }

  const data = await load();
  memo.set(key, { at: now, data });
  if (memo.size > 50) memo.delete(memo.keys().next().value);
  ctx.waitUntil(caches.default.put(req, new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${seconds}` },
  })).catch(() => {}));
  return data;
}

const histogram = (env, ctx) => cached(ctx, 'hist', HIST_CACHE_SECONDS, async () => {
  const { results } = await env.DB.prepare('SELECT sec, n FROM buckets').all();
  return results;
});

async function loadBoard(env, scope, day) {
  const stmt = scope === 'today'
    ? env.DB.prepare('SELECT name, ms, clicks FROM best_daily WHERE day = ? ORDER BY ms ASC, updated_at ASC LIMIT ?').bind(day, BOARD_SIZE)
    : env.DB.prepare('SELECT name, ms, clicks FROM best ORDER BY ms ASC, updated_at ASC LIMIT ?').bind(BOARD_SIZE);
  const [rows, counters] = await env.DB.batch([
    stmt,
    env.DB.prepare("SELECT k, v FROM counters WHERE k IN ('attempts', 'finishes')"),
  ]);
  const stats = Object.fromEntries(counters.results.map((r) => [r.k, r.v]));
  return { scope, day, entries: rows.results, stats };
}

// ---------- handlers ----------

async function board(req, env, ctx) {
  const url = new URL(req.url);
  const scope = url.searchParams.get('scope') === 'all' ? 'all' : 'today';
  const day = dayKey(Date.now());
  const data = await cached(ctx, `board/${scope}/${day}`, BOARD_CACHE_SECONDS, () => loadBoard(env, scope, day));
  return json(data, 200, { 'cache-control': `public, max-age=${BOARD_CACHE_SECONDS}` });
}

async function start(req, env, ctx) {
  const token = await signToken({ rid: crypto.randomUUID(), t0: Date.now() }, env.SECRET);
  ctx.waitUntil(env.DB.prepare("UPDATE counters SET v = v + 1 WHERE k = 'attempts'").run());
  return json({ token });
}

async function finish(req, env, ctx) {
  const now = Date.now();
  const body = await readJson(req);
  const run = body && await verifyToken(body.token, env.SECRET);
  if (!run || typeof run.rid !== 'string' || typeof run.t0 !== 'number') {
    return fail(400, 'bad_token', 'This run could not be verified. Start a new one.');
  }
  const ms = now - run.t0;
  if (ms < minMs(env)) return fail(400, 'too_fast', 'That was faster than humanly possible.');
  if (ms > MAX_MS) return fail(400, 'too_slow', 'This run is older than an hour. Start a new one.');

  const clicks = Math.max(0, Math.min(99_999, Math.round(Number(body.clicks) || 0)));
  const sec = bucketFor(ms);
  const hist = await histogram(env, ctx);
  const fasterThan = fasterThanShare(hist, ms);

  ctx.waitUntil(env.DB.batch([
    env.DB.prepare('INSERT INTO buckets (sec, n) VALUES (?, 1) ON CONFLICT(sec) DO UPDATE SET n = n + 1').bind(sec),
    env.DB.prepare("UPDATE counters SET v = v + 1 WHERE k = 'finishes'"),
  ]));

  const result = await signToken({ rid: run.rid, ms, clicks, at: now }, env.SECRET);
  return json({ ms, clicks, fasterThan, result });
}

async function submit(req, env) {
  const now = Date.now();
  const body = await readJson(req);
  if (!body) return fail(400, 'bad_request', 'Send JSON with result and name.');

  const res = await verifyToken(body.result, env.SECRET);
  if (!res || typeof res.rid !== 'string' || typeof res.ms !== 'number') {
    return fail(400, 'bad_result', 'This result could not be verified.');
  }
  if (now - res.at > RESULT_TTL) return fail(400, 'expired', 'This result is more than a day old.');

  const name = cleanName(body.name);
  if (!name) return fail(400, 'bad_name', 'Use 2 to 20 letters, numbers, spaces or _ . - @');
  if (isBlockedName(name)) return fail(400, 'blocked_name', 'Pick a different name.');

  const ip = await ipHash(req, env.SECRET);
  const recent = await env.DB
    .prepare('SELECT COUNT(*) AS c FROM runs WHERE ip_hash = ? AND created_at > ?')
    .bind(ip, now - 60 * 60 * 1000).first();
  if (recent.c >= SUBMITS_PER_HOUR) {
    return fail(429, 'rate_limited', 'That is a lot of cancelling. Try again in an hour.');
  }

  const key = nameKey(name);
  const day = dayKey(now);
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO runs (rid, name, ms, clicks, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(res.rid, name, res.ms, res.clicks, ip, now),
      env.DB.prepare(`INSERT INTO best (name_key, name, ms, clicks, updated_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(name_key) DO UPDATE SET name = excluded.name, ms = excluded.ms,
          clicks = excluded.clicks, updated_at = excluded.updated_at
        WHERE excluded.ms < best.ms`).bind(key, name, res.ms, res.clicks, now),
      env.DB.prepare(`INSERT INTO best_daily (day, name_key, name, ms, clicks, updated_at) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(day, name_key) DO UPDATE SET name = excluded.name, ms = excluded.ms,
          clicks = excluded.clicks, updated_at = excluded.updated_at
        WHERE excluded.ms < best_daily.ms`).bind(day, key, name, res.ms, res.clicks, now),
    ]);
  } catch (err) {
    if (String(err).includes('UNIQUE') || String(err).includes('constraint')) {
      return fail(409, 'already_submitted', 'This run is already on the board.');
    }
    throw err;
  }

  const [bestAll, bestToday] = await env.DB.batch([
    env.DB.prepare('SELECT ms FROM best WHERE name_key = ?').bind(key),
    env.DB.prepare('SELECT ms FROM best_daily WHERE day = ? AND name_key = ?').bind(day, key),
  ]);
  const pbAll = bestAll.results[0].ms;
  const pbToday = bestToday.results[0].ms;
  const [rankAll, rankToday] = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) AS c FROM (SELECT ms FROM best ORDER BY ms LIMIT 100) WHERE ms < ?').bind(pbAll),
    env.DB.prepare('SELECT COUNT(*) AS c FROM (SELECT ms FROM best_daily WHERE day = ? ORDER BY ms LIMIT 100) WHERE ms < ?').bind(day, pbToday),
  ]);
  const rank = (r) => (r.results[0].c < 100 ? r.results[0].c + 1 : null);

  return json({
    name,
    ms: res.ms,
    best: { all: pbAll, today: pbToday },
    rank: { all: rank(rankAll), today: rank(rankToday) },
  });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (!env.SECRET) return fail(500, 'not_configured', 'Set the SECRET variable (see README).');

    const route = `${req.method} ${url.pathname}`;
    try {
      switch (route) {
        case 'GET /api/board': return await board(req, env, ctx);
        case 'POST /api/start': return await start(req, env, ctx);
        case 'POST /api/finish': return await finish(req, env, ctx);
        case 'POST /api/submit': return await submit(req, env);
        default: return fail(404, 'not_found', 'No such endpoint.');
      }
    } catch (err) {
      console.error(route, err);
      return fail(500, 'server_error', 'Something broke on our side. Try again in a moment.');
    }
  },
};
