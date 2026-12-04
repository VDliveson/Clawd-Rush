// Claude Rush leaderboard, a Supabase Edge Function (free tier).
//   GET  -> top 20 scores
//   POST {player, name, score, version} -> one row per player (a private id the game makes per device):
//        saves the score and the name, so posting again with a new name renames the row. Returns {rank}.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set by Supabase inside the function; no key or password ships with the game.
// ponytail: scores are trusted from the client and there is no rate limit; add a per-IP limit (or signed runs) if it gets abused.
// The game only ever sends its best, so the upsert never lowers a score in practice; guard it in SQL if other clients appear.
const DB = `${Deno.env.get('SUPABASE_URL')}/rest/v1`;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };

const db = (path: string, init: RequestInit = {}) =>
  fetch(`${DB}/${path}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...init.headers } });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method === 'GET') {
    const r = await db('scores?select=name,score,version,created_at&order=score.desc,created_at.asc&limit=20');
    return r.ok ? json(await r.json()) : json({ error: 'read failed' }, 502);
  }
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16);
  const score = Number(b?.score);
  const version = String(b?.version ?? '').slice(0, 20);
  const player = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(b?.player) ? b.player : null; // old builds send none
  if (!name || !Number.isInteger(score) || score < 1 || score > 1_000_000) return json({ error: 'bad name or score' }, 400);

  const ins = player
    ? await db('scores?on_conflict=player', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ player, name, score, version }) })
    : await db('scores', { method: 'POST', body: JSON.stringify({ name, score, version }) });
  if (!ins.ok) return json({ error: 'save failed' }, 502);
  const higher = await db(`scores?select=id&score=gt.${score}`, { method: 'HEAD', headers: { Prefer: 'count=exact' } });
  const rank = Number(higher.headers.get('content-range')?.split('/')[1] ?? 0) + 1; // "0-19/57" or "*/57"
  return json({ rank });
});
