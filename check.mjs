// Compares Points to Win scoring from ESPN box scores and Sleeper stats for finished games. Public stats only.
import { writeFileSync } from 'node:fs';
import { readGame, points } from './ptw-engine.js';
import { fromSleeper } from './ptw-sleeper.js';
const E = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl', S = 'https://api.sleeper.app/v1';
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(r.status + ' ' + u); return r; };
const people = await (await get(S + '/players/nfl')).json();
const list = Object.entries(people).filter(([, p]) => ['QB', 'RB', 'WR', 'TE', 'K', 'FB'].includes(p.position));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').trim();
const byEspn = new Map(list.filter(([, p]) => p.espn_id).map(([id, p]) => [String(p.espn_id), id]));
const byName = new Map(list.filter(([, p]) => p.team).map(([id, p]) => [norm(p.full_name), id]));
const out = { weeks: {}, keys: [] }, rules = { rec: 1, passTd: 4, int: -2 }, keys = new Set();
for (const week of [12, 13, 14, 15, 16]) {
  const t0 = Date.now(), text = await (await get(`${S}/stats/nfl/regular/2026/${week}`)).text(), t1 = Date.now(), st = JSON.parse(text), t2 = Date.now();
  for (const s of Object.values(st)) for (const k of Object.keys(s)) if (/^(pass|rush|rec|fum|fg|xp|kr|pr|st)_?/.test(k)) keys.add(k);
  const sb = await (await get(`${E}/scoreboard?dates=2026&seasontype=2&week=${week}`)).json();
  const w = out.weeks[week] = { bytes: text.length, fetchMs: t1 - t0, parseMs: t2 - t1, ids: Object.keys(st).length, games: 0, compared: 0, same: 0, unmapped: [], noSleeper: [], diffs: [] };
  for (const ev of sb.events.filter((e) => e.status.type.completed)) {
    const sum = await (await get(`${E}/summary?event=${ev.id}`)).json(); w.games++;
    if (w.games === 1) w.header = { season: sum.header?.season, week: sum.header?.week };
    for (const [id, p] of readGame(sum).players) {
      if (p.dst) continue;
      const pts = points(p, rules), sid = byEspn.get(id) ?? byName.get(norm(p.name));
      if (!sid) { if (pts) w.unmapped.push(`${p.name} ${pts}`); continue; }
      if (!st[sid]) { if (pts) w.noSleeper.push(`${p.name} ${pts}`); continue; }
      const q = fromSleeper(st[sid]), sp = points(q, rules); w.compared++;
      if (Math.abs(sp - pts) < 0.005) { w.same++; continue; }
      const d = {}; for (const k of Object.keys(p)) if (k !== 'name' && k !== 'fgs' && p[k] !== q[k]) d[k] = [p[k], q[k]];
      w.diffs.push({ name: p.name, pos: people[sid].position, espn: pts, sleeper: sp, d, kick: p.fgMade ? [p.fgs, Object.fromEntries(Object.entries(st[sid]).filter(([k]) => /^fg|^xp/.test(k)))] : undefined });
    }
  }
}
out.keys = [...keys].sort(); writeFileSync('result.json', JSON.stringify(out));
