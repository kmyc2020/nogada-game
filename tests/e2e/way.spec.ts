/** M9-50b: 철에만 열리는 길. 숲의 들머리에서 들어서고, 길을 건너 풍경을 보고, 그 자리로 돌아온다 */
import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import { standIn } from '../../src/core/field.testkit';
import { FIELD, walkNear } from './fieldDriver';
import { gameState, openGame, waitForMinigame } from './helpers';

type Seen = {
  phase: string;
  took: boolean;
  moving: boolean;
  hint: string[] | null;
  me: { x: number; y: number };
};
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown) as Promise<Seen>;
const KEYS: Record<string, string> = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
};

test('언 강을 건너 고드름 발을 얻고 숲으로 돌아온다', async ({ page }) => {
  // 숲을 정말로 걷는 데 17초, 강을 건너는 데 11초라 다 하면 30초에 닿는다
  test.setTimeout(90_000);
  const way = data.ways.list.find((w) => w.id === 'way.ice')!;
  const { seasons, seasonLength } = data.game.calendar;
  await openGame(page);
  const s = structuredClone(await gameState(page));
  s.player.gradeId = 'grade.g5';
  s.player.regionId = 'region.soljae';
  s.tools.owned.push('tool.weapon.sword3');
  s.tools.equipped[data.jobs.explore.toolSlot] = 'tool.weapon.sword3';
  s.clock.day = seasons.findIndex((x) => x.id === way.season) * seasonLength + 1;
  const there = standIn(s, data, data.fieldById[way.field]!);
  for (const day of Object.values(there.fields.days)) for (const f of day.foes) f.done = true;
  await page.evaluate((to) => {
    window.__nogadaTest!.replaceState(to);
    window.__nogadaTest!.flush();
  }, there);
  await page.reload();
  await waitForMinigame(page, FIELD);
  // 이끼 늪 가운데의 바위 언덕을 오른쪽으로 돌아 다리로
  await walkNear(page, { x: 400, y: 640 }, 40);
  await walkNear(page, { x: 300, y: 960 }, 40);
  await walkNear(page, { x: 300, y: 1165 }, 20);
  await walkNear(page, { x: way.at[0], y: way.at[1] }, 40);
  await page.keyboard.press('KeyE');
  await page.getByTestId('way-go').click();
  await waitForMinigame(page, 'way');
  await expect(async () => {
    const s = await look(page);
    if (s.phase === 'go' && !s.moving && s.hint) await page.keyboard.press(KEYS[s.hint[0]!]!);
    expect(s.phase).toBe('view');
  }).toPass({ timeout: 60_000, intervals: [120] });
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await look(page)).took).toBe(true);
  await page.keyboard.up('ArrowUp');
  await expect(async () => {
    await page.keyboard.press('Space');
    await expect(page.getByTestId('field-toast')).toContainText(way.prize.name, { timeout: 500 });
  }).toPass();
  await waitForMinigame(page, FIELD);
  const back = await look(page);
  expect(Math.hypot(back.me.x - way.at[0], back.me.y - way.at[1])).toBeLessThan(80);
});
