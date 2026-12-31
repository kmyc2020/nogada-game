/** M8-01: 이웃 — 마을에서 만나 부탁을 듣고, 건네고, 새 능력을 쓰는지 */
import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../../src/core/state';
import { gameState, visit, openGame } from './helpers';

const DALLAE = '@neighbor.dallae';
const put = (page: Page, patch: Partial<GameState>) =>
  page.evaluate((p) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    // 넉살의 부름(M9-111)은 할 일 맨 앞에 선다. 그 시험은 ledger-page가 하고 여기서는 마친 것으로 둔다
    s.folk.who['folk.neoksal'] = { step: 2, day: 1, put: 0 };
    api.replaceState({ ...s, ...p });
  }, patch);
/** 이웃을 만날 만큼 번 날 */
const meetDay = (page: Page, more: Partial<GameState> = {}) =>
  put(page, {
    clock: { day: 12, hour: 8, minute: 0 },
    happening: { id: null, gift: 0, rank: 1, done: [], recent: [] },
    stats: { 'rounds.job.fishing': 5, 'money.earned': 3000 },
    ...more,
  });
const lot = (itemId: string, qty: number) => ({ itemId, qty, age: 0, quality: 0 });

test.beforeEach(async ({ page }) => {
  await openGame(page);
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
  expect((await gameState(page)).neighbors['neighbor.dallae']).toMatchObject({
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
  // 첫 하트가 차서 이야기를 하나 더 들려준다(M8-07e)
  await expect(page.getByTestId('hearts')).toHaveAttribute('data-hearts', '1');
  await page.getByTestId('neighbor-more').click();
  await expect(page.getByTestId('neighbor-more')).toHaveCount(0);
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

// ── 새 이웃 넷과 호감 하트(M8-07e) ───────────────────────────
const friend = (bond: number, told: number, step = 3) => ({
  step,
  heard: step,
  day: 1,
  bond,
  told,
  shown: [],
});
const talkTo = async (page: Page, id: string) => {
  // 상태를 바꾼 직후에는 마을에 아직 안 나와 있을 수 있다
  await expect(async () => {
    await page.evaluate((x) => window.__nogadaTest!.world.warp(`@${x}`), id);
    await expect(page.getByTestId('act-use')).toContainText('말 걸기', { timeout: 500 });
  }).toPass();
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('neighbor')).toBeVisible();
};
const G4 = 'grade.g4';

test('하트가 차면 이야기를 듣고 단골 값을 받는다', async ({ page }) => {
  const { player } = await gameState(page);
  await meetDay(page, {
    // 돈이 넉넉하면 밑천 이야기(M9-30f)를 하러 창이 또 열린다
    player: { ...player, gradeId: G4, money: 500 },
    neighbors: { 'neighbor.moru': friend(9, 2) },
  });
  await expect(page.getByTestId('todo')).toContainText('모루');
  await talkTo(page, 'neighbor.moru');
  await expect(page.getByTestId('hearts')).toHaveAttribute('data-hearts', '3');
  await expect(page.getByTestId('neighbor-reward')).toContainText('단골 값');
  await page.getByTestId('neighbor-close').click();
  expect((await gameState(page)).neighbors['neighbor.moru']!.told).toBe(3);
  // 다 들었으니 이제 말풍선만 뜬다
  await page.evaluate(() => window.__nogadaTest!.world.warp('@neighbor.moru'));
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('neighbor')).toHaveCount(0);
});

test('귀한 것을 보여 주면 물건은 남고 하트가 찬다', async ({ page }) => {
  const { player } = await gameState(page);
  await meetDay(page, {
    player: { ...player, gradeId: G4 },
    neighbors: { 'neighbor.noeul': friend(4, 1) },
    inventory: [lot('fish.gold_rockfish', 2)],
  });
  await talkTo(page, 'neighbor.noeul');
  await expect(page.getByTestId('hearts')).toHaveAttribute('data-hearts', '1');
  await page.getByTestId('neighbor-show').getByRole('button').click();
  await expect(page.getByTestId('hearts')).toHaveAttribute('data-hearts', '2');
  await expect(page.getByTestId('neighbor-show')).toHaveCount(0);
  await page.getByTestId('neighbor-more').click();
  await expect(page.getByTestId('neighbor-more')).toHaveCount(0);
  const s = await gameState(page);
  expect(s.inventory).toEqual([lot('fish.gold_rockfish', 2)]);
  expect(s.neighbors['neighbor.noeul']).toMatchObject({ bond: 5, told: 2 });
});

test('대패가 달아 준 전시대에 귀한 것을 올리고 내린다', async ({ page }) => {
  await meetDay(page, {
    neighbors: { 'neighbor.daepae': friend(9, 3) },
    inventory: [lot('fish.gold_rockfish', 2)],
  });
  await visit(page, 'place.home');
  await page.getByTestId('shelf-0').click();
  await page.getByTestId('shelf-pick').getByRole('button').click();
  await expect(page.getByTestId('shelf-0')).toContainText('운 +');
  let s = await gameState(page);
  expect(s.shelf).toMatchObject([{ itemId: 'fish.gold_rockfish' }]);
  expect(s.inventory).toEqual([lot('fish.gold_rockfish', 1)]);
  await page.getByTestId('shelf-0').click();
  s = await gameState(page);
  expect(s.shelf).toEqual([]);
  expect(s.inventory).toEqual([lot('fish.gold_rockfish', 2)]);
});

test('노을의 밤배: 해가 진 뒤 시간을 쓰지 않고 한 판 더 낚는다', async ({ page }) => {
  await meetDay(page, {
    clock: { day: 12, hour: 20, minute: 0 },
    neighbors: { 'neighbor.noeul': friend(9, 3) },
  });
  await expect(page.getByTestId('todo')).toContainText('밤배');
  await visit(page, 'place.dock');
  await expect(page.getByTestId('night-boat')).toBeVisible();
  await page.getByTestId('fishing-start').click();
  await expect(page.getByTestId('play')).toBeVisible();
  expect((await gameState(page)).jobs.active).toMatchObject({ night: true });
});

test('넉살에게 배운 대로 손님의 마지막 값을 한 번 묻는다', async ({ page }) => {
  const { player } = await gameState(page);
  await meetDay(page, {
    player: { ...player, gradeId: G4 },
    neighbors: { 'neighbor.neoksal': friend(9, 3) },
    inventory: [lot('fish.mackerel', 20)],
    meta: { ...(await gameState(page)).meta, seed: 'ask' },
  });
  await visit(page, 'place.stall');
  await page.getByTestId('haggle-start').click();
  const look = () =>
    page.evaluate(() => window.__nogadaTest!.minigame.inspect?.() as Record<string, number | null>);
  await expect.poll(async () => (await look())?.asksLeft).toBe(1);
  await page.keyboard.press('t');
  await expect.poll(async () => (await look()).asksLeft).toBe(0);
  const { counter } = await look();
  expect(counter).toBeGreaterThan(0);
  await page.keyboard.press('f');
  await expect.poll(async () => (await look()).status).toBe('sold');
});
