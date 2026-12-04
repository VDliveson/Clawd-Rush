// Claude Rush leaderboard, a Supabase Edge Function (free tier).
//   GET  -> top 20 scores
//   POST {player, name, score, version, device} -> one row per player (a private id the game makes per device):
//        saves the score and the name, so posting again with a new name renames the row. Returns {rank}.
//   DELETE {player} -> removes that player's row (Settings > Clear all data). Rows from builds without player ids can't be removed this way.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set by Supabase inside the function; no key or password ships with the game.
// ponytail: scores are trusted from the client and there is no rate limit; add a per-IP limit (or signed runs) if it gets abused.
// The game only ever sends its best, so the upsert never lowers a score in practice; guard it in SQL if other clients appear.
const DB = `${Deno.env.get('SUPABASE_URL')}/rest/v1`;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS' };

const db = (path: string, init: RequestInit = {}) =>
  fetch(`${DB}/${path}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...init.headers } });
// Best row per name, highest first: older builds add a row per new best, and rows from before player ids can't be merged.
// ponytail: dedupes the top 200 rows only; a GROUP BY view if the table grows past that.
const board = async () => {
  const r = await db('scores?select=name,score,version,device,created_at&order=score.desc,created_at.asc&limit=200');
  if (!r.ok) return null;
  const seen = new Set<string>();
  return (await r.json() as { name: string; score: number }[]).filter(x => !seen.has(x.name.toLowerCase()) && !!seen.add(x.name.toLowerCase()));
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method === 'GET') {
    const rows = await board();
    return rows ? json(rows.slice(0, 20)) : json({ error: 'read failed' }, 502);
  }
  if (req.method !== 'POST' && req.method !== 'DELETE') return json({ error: 'method not allowed' }, 405);

  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16);
  const score = Number(b?.score);
  const version = String(b?.version ?? '').slice(0, 20);
  const device = ['phone', 'laptop'].includes(b?.device) ? b.device : null; // shown as an icon; old builds send none
  const player = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(b?.player) ? b.player : null; // old builds send none
  if (req.method === 'DELETE') { // the id is private to the device, so only that device can remove its row
    if (!player) return json({ error: 'bad player' }, 400);
    const del = await db(`scores?player=eq.${player}`, { method: 'DELETE' });
    return del.ok ? json({ ok: true }) : json({ error: 'delete failed' }, 502);
  }
  if (!name || !Number.isInteger(score) || score < 1 || score > 1_000_000) return json({ error: 'bad name or score' }, 400);

  const ins = player
    ? await db('scores?on_conflict=player', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ player, name, score, version, device }) })
    : await db('scores', { method: 'POST', body: JSON.stringify({ name, score, version, device }) });
  if (!ins.ok) return json({ error: 'save failed' }, 502);
  const rank = ((await board()) ?? []).filter(x => x.score > score && x.name.toLowerCase() !== name.toLowerCase()).length + 1;
  return json({ rank });
});
