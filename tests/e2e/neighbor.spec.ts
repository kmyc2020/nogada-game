/** M8-01: 이웃 — 마을에서 만나 부탁을 듣고, 건네고, 새 능력을 쓰는지 */
import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../../src/core/state';
import { gameState, visit } from './helpers';

const DALLAE = '@neighbor.dallae';
const put = (page: Page, patch: Partial<GameState>) =>
  page.evaluate((p) => {
    const api = window.__nogadaTest!;
    api.replaceState({ ...structuredClone(api.getState()), ...p });
  }, patch);
/** 이웃을 만날 만큼 번 날 */
const meetDay = (page: Page, more: Partial<GameState> = {}) =>
  put(page, {
    clock: { day: 12, hour: 8 },
    happening: { id: null, gift: 0, rank: 1, done: [], recent: [] },
    stats: { 'rounds.job.fishing': 5, 'money.earned': 3000 },
    ...more,
  });
const lot = (itemId: string, qty: number) => ({ itemId, qty, age: 0, quality: 0 });

test.beforeEach(async ({ page }) => {
  await page.goto('./?test=1');
  await expect(page.getByTestId('world')).toBeVisible();
});

test('할 일 단추로 이웃에게 걸어가 부탁을 듣고, 물건을 구해 건넨다', async ({ page }) => {
  await meetDay(page);
  const todo = page.getByTestId('todo');
  await expect(todo).toContainText('달래');
  await todo.click();
  const talk = page.getByTestId('neighbor');
  await expect(talk).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('neighbor-say')).toContainText('솥');
  await expect(page.getByTestId('neighbor-give')).toBeDisabled();
  await page.getByTestId('neighbor-close').click();
  await expect(talk).toHaveCount(0);
  expect((await gameState(page)).neighbors['neighbor.dallae']).toEqual({
    step: 0,
    heard: 1,
    day: 0,
  });
  // 들은 부탁은 장부에 적힌다
  await page.getByTestId('open-book').click();
  await expect(page.getByTestId('book-neighbor.dallae')).toContainText('0/4');
  await page.keyboard.press('Escape');

  await put(page, { inventory: [lot('fish.goby', 3), lot('fish.horse_mackerel', 2)] });
  await expect(todo).toContainText('건네기');
  await page.evaluate((id) => window.__nogadaTest!.world.warp(id), DALLAE);
  await expect(page.getByTestId('act-use')).toContainText('말 걸기');
  await page.getByTestId('act-use').click();
  await page.getByTestId('neighbor-give').click();
  await expect(page.getByTestId('neighbor-say')).toContainText('펄떡');
  await page.getByTestId('neighbor-close').click();
  const s = await gameState(page);
  expect(s.inventory).toEqual([lot('fish.horse_mackerel', 1)]);
  expect(s.clock.hour).toBe(8);
  // 다음 부탁은 내일: 오늘 다시 말을 걸면 말풍선만 뜬다
  await page.evaluate((id) => window.__nogadaTest!.world.warp(id), DALLAE);
  await page.getByTestId('act-use').click();
  await expect(talk).toHaveCount(0);
});

test('모루의 부탁을 다 들어주면 대장간에서 버릇을 새긴다', async ({ page }) => {
  const sword = 'tool.weapon.sword1';
  const { tools, player } = await gameState(page);
  await meetDay(page, {
    player: { ...player, gradeId: 'grade.g2', money: 5000 },
    neighbors: { 'neighbor.moru': { step: 2, heard: 3, day: 5, bond: 0, told: 0, shown: [] } },
    inventory: [lot('ore.silver', 5), lot('loot.spine', 3), lot('ore.coal', 3)],
    tools: {
      owned: [...tools.owned, sword],
      equipped: { ...tools.equipped, 'slot.weapon': sword },
    },
  });
  await expect(page.getByTestId('todo')).toContainText('모루에게 건네기');
  await page.getByTestId('todo').click();
  await expect(page.getByTestId('neighbor')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('neighbor-give').click();
  await expect(page.getByTestId('neighbor-reward')).toContainText('버릇');
  await page.getByTestId('neighbor-close').click();

  await visit(page, 'place.smith');
  await page.getByTestId('engrave-trait.sling').click();
  await expect(page.getByTestId('gear-trait')).toContainText('돌팔매');
  await expect(page.getByTestId('engrave-trait.sling')).toBeDisabled();
  const s = await gameState(page);
  expect(s.gear.trait).toEqual({ [sword]: 'trait.sling' });
  expect(s.player.money).toBeLessThan(5000);
});
