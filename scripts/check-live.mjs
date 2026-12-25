// Checks the site against real ESPN and National Weather Service data in a real browser.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { readPlays, readBox, inText } from './measure-live-speed.mjs';
await mkdir('results', { recursive: true });
const out = {};
try {
  const s = await (await fetch('https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873140')).json();
  const plays = readPlays(s), box = readBox(s);
  const named = plays.filter((p) => [...box.keys()].some((n) => inText(n, p.text)));
  out.espn = { plays: plays.length, players: box.size, playsMatchedToPlayer: named.length, samplePlay: plays[10], sampleBox: [...box][0] };
} catch (e) { out.espn = { error: String(e) }; }
const b = await chromium.launch();
for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 900 }]]) {
  const pg = await b.newPage({ viewport, timezoneId: 'America/Phoenix' });
  const errors = []; pg.on('pageerror', (e) => errors.push(String(e))); pg.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await pg.goto('http://localhost:8123/weather/'); await pg.waitForTimeout(15000);
  const r = { games: await pg.locator('.game').allInnerTexts() };
  await pg.screenshot({ path: `results/weather-${name}.png`, fullPage: true });
  await pg.locator('.game').first().click(); await pg.waitForTimeout(6000);
  r.detail = await pg.locator('#dBody').innerText();
  await pg.screenshot({ path: `results/detail-${name}.png` });
  for (const p of ['', 'defense/', 'handcuffs/']) { await pg.goto('http://localhost:8123/' + p); await pg.waitForTimeout(2500); await pg.screenshot({ path: `results/${p.replace('/', '') || 'home'}-${name}.png` }); }
  out[name] = { ...r, errors };
}
await b.close();
await writeFile('results/check.json', JSON.stringify(out, null, 2));
