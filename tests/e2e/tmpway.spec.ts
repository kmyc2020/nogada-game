import { test } from '@playwright/test';
import { e2eData as data } from './gameData';
import { standIn } from '../../src/core/field.testkit';
import { FIELD } from './fieldDriver';
import { gameState, openGame, waitForMinigame } from './helpers';
const K: any = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
for (const [n, w, h] of [['s', 360, 640], ['w', 1280, 800]] as const)
  for (const way of data.ways.list)
    test(n + way.id, async ({ page }) => {
      test.setTimeout(150000);
      await page.setViewportSize({ width: w, height: h });
      page.on('pageerror', (e) => console.log('PERR', e.stack?.slice(0, 600))); page.on('console', (m) => m.type() === 'error' && console.log('CERR', m.text().slice(0, 500)));
      await openGame(page);
      const s = structuredClone(await gameState(page));
      s.player.gradeId = 'grade.g5';
      s.player.regionId = data.trailById[data.fieldById[way.field]!.site]!.region;
      s.clock.day = data.game.calendar.seasons.findIndex((x) => x.id === way.season) * 20 + 2;
      const there = standIn(s, data, { ...data.fieldById[way.field]! });
      for (const d of Object.values(there.fields.days)) for (const f of d.foes) f.done = true;
      await page.evaluate((t) => { window.__nogadaTest!.replaceState(t); window.__nogadaTest!.flush(); }, there); await page.reload();
      await page.waitForTimeout(1500); console.log(JSON.stringify((await gameState(page)).fields.out)); await waitForMinigame(page, FIELD);
      const dir = '/tmp/claude-0/s/342372702149/scratchpad/way/' + n + way.id;
      const { walkNear } = await import('./fieldDriver');
      await walkNear(page, { x: way.at[0], y: way.at[1] }, 40);
      await page.screenshot({ path: dir + '-1.png' });
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(400);
      await page.screenshot({ path: dir + '-2.png' });
      await page.getByTestId('way-go').click();
      await waitForMinigame(page, 'way');
      await page.waitForTimeout(500);
      const look = () => page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as any;
      let held: string | null = null;
      const hold = async (k: string | null) => {
        if (k === held) return;
        if (held) await page.keyboard.up(K[held]);
        if (k) await page.keyboard.down(K[k]);
        held = k;
      };
      const t0 = Date.now(); let shots = 0;
      for (;;) {
        const v = await look();
        if (v.phase === 'view') break;
        if (Date.now() - t0 > 3500 * (shots + 1) && shots < 4) await page.screenshot({ path: `${dir}-3${shots++}.png` });
        if (Date.now() - t0 > 120000) { console.log('STUCK', JSON.stringify(v).slice(0, 300)); return; }
        if (v.phase === 'go') {
          if (way.id === 'way.ice') { if (!v.moving && v.hint) await page.keyboard.press(K[v.hint[0]]); }
          else if (way.id === 'way.leaf') await hold(!v.wind ? 'up' : v.wind.x > 0 ? 'right' : v.wind.x < 0 ? 'left' : v.wind.y > 0 ? 'down' : 'up');
          else { const g = v.me.y > -100 ? v.gaps[0] : v.gaps[Math.max(0, Math.floor((-v.me.y + 40) / v.gapY - 0.35))] ?? 200; const o = g - v.me.x - v.vx * 0.3; await hold(o > 8 ? 'right' : o < -8 ? 'left' : null); }
        }
        await page.waitForTimeout(40);
      }
      const end = await look();
      console.log(n, way.id, 'sec', (Date.now() - t0) / 1000, 'bumps', end.bumps, 'found', end.found);
      await hold(null);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: dir + '-4.png' });
      await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1600); await page.keyboard.up('ArrowUp');
      await page.waitForTimeout(500);
      await page.screenshot({ path: dir + '-5.png' });
      await page.keyboard.press('Space');
      await page.waitForTimeout(900);
      await page.screenshot({ path: dir + '-6.png' });
    });
