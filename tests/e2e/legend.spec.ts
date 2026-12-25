import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../../src/core/state';
import { gameState, openPanel, setup, visit, waitForMinigame, openGame } from './helpers';

// 전설·실마리 수첩·비법 2·3단·조합 사전(M8-07f). 규칙은 단위 테스트가 보고 여기서는 화면을 본다

/** 맑은 가을 아침, 세 분야의 명인. change로 나머지를 정한다 */
async function morning(page: Page, change: (s: GameState) => void = () => {}) {
  await openGame(page);
  await setup(page, { gradeId: 'grade.g5', money: 90_000, day: 53, hour: 8, earned: 90_000 });
  await page.evaluate((src) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.meta.seed = 'shot';
    s.happening.id = null;
    for (const f of ['fame.fisher', 'fame.miner', 'fame.farmer']) s.fame.points[f] = 60;
    for (const j of ['fishing', 'mining', 'haggle', 'workshop']) s.stats[`rounds.job.${j}`] = 20;
    s.inventory = [
      { itemId: 'fish.mackerel', qty: 6, age: 0, quality: 0 },
      { itemId: 'crop.radish', qty: 6, age: 0, quality: 0 },
      { itemId: 'supply.riceball', qty: 4, age: 0, quality: 0 },
      { itemId: 'supply.moss', qty: 4, age: 0, quality: 0 },
      { itemId: 'ore.copper', qty: 8, age: 0, quality: 0 },
      { itemId: 'loot.fur', qty: 2, age: 0, quality: 0 },
    ];
    (new Function(`return (${src})`)() as (s: GameState) => void)(s);
    api.replaceState(s);
  }, change.toString());
}

test('실마리 수첩: 아는 실마리만 보이고, 다 모으면 자리·때·방법이 적힌다', async ({ page }) => {
  await morning(page, (s) => {
    s.legends.clues = { 'legend.moon_bream': [0, 1, 2, 3], 'legend.night_sky': [0] };
  });
  await openPanel(page, 'book');
  await page.getByRole('tab', { name: /실마리/ }).click();
  const bream = page.getByTestId('clues-legend.moon_bream');
  await expect(bream).toContainText('달 먹은 참돔');
  await expect(bream.getByTestId('exact-2')).toContainText('보름날 저녁');
  await expect(bream.getByTestId('legend-when')).toContainText('25%');
  const sky = page.getByTestId('clues-legend.night_sky');
  await expect(sky).toContainText('이름 모를 전설');
  await expect(sky).not.toContainText('밤하늘 원석을');
  await expect(sky.getByTestId('exact-1')).toHaveCount(0);
});

test('조합 사전: 초성으로 찾고, 바로 솥에 넣는다. 별표는 남는다', async ({ page }) => {
  await morning(page, (s) => {
    s.kitchen.known = { 'meal.lunch_box': 1 };
  });
  await openPanel(page, 'book');
  await page.getByRole('tab', { name: /조합/ }).click();
  await expect(page.getByTestId('combo-hidden')).toContainText('못 찾은 음식 12가지');
  await page.getByTestId('combo-search').fill('ㄷㅅㄹ');
  const lunch = page.getByTestId('combo-meal.lunch_box');
  await expect(lunch).toBeVisible();
  await expect(page.locator('[data-testid^="combo-meal"]')).toHaveCount(1);
  await lunch.click();
  await page.getByTestId('combo-star').click();
  await page.getByTestId('combo-only-star').click();
  await expect(lunch).toBeVisible();
  await page.getByTestId('combo-go').click();
  await expect(page.locator('[data-place="place.kitchen"]')).toBeVisible();
  await expect(page.locator('[data-place="place.kitchen"]')).toContainText('도시락');
  await openPanel(page, 'book');
  await page.getByRole('tab', { name: /조합/ }).click();
  await expect(page.getByTestId('combo-meal.lunch_box')).toContainText('★');
});

test('밭: 짝과 섞어 심고 이끼 거름을 준 뒤, 가지를 옮겨 붙인다', async ({ page }) => {
  await morning(page);
  await visit(page, 'place.farm');
  await page.getByTestId('tab-sow').click();
  await page.getByTestId('crop-crop.radish').click();
  await page.getByTestId('mate-crop.cabbage').click();
  await page.getByTestId('farm-moss').click();
  await page.getByTestId('farm-sow').click();
  await expect(page.getByTestId('plot-1')).toContainText('배추');
  const s = await gameState(page);
  expect(s.farm.plantings.map((p) => [p.cropId, p.moss])).toEqual([
    ['crop.radish', true],
    ['crop.cabbage', true],
  ]);
  expect(s.inventory.find((l) => l.itemId === 'supply.moss')?.qty).toBe(2);
  await page.getByTestId('plot-0').click();
  await page.getByTestId('farm-graft').click();
  await expect(page.getByTestId('graft-pick')).toBeVisible();
  await page.getByTestId('plot-1').click();
  const after = await gameState(page);
  expect(after.farm.plantings).toHaveLength(1);
  expect(after.today.graft).toBe(true);
});

test('대장간에서 구리로 반짝이 미끼를 만들고, 저녁 바다에서 등불을 켠다', async ({ page }) => {
  await morning(page, (s) => {
    s.clock.hour = 18;
    s.legends.clues = { 'legend.moon_bream': [0, 1, 2, 3] };
  });
  await visit(page, 'place.smith');
  await page.getByRole('tab').last().click();
  await page.getByTestId('supply-supply.glint').click();
  await expect(page.getByTestId('supply-inputs')).toContainText('구리');
  await page.getByTestId('supply-buy').click();
  const made = await gameState(page);
  expect(made.inventory.some((l) => l.itemId === 'supply.glint')).toBe(true);
  await visit(page, 'place.breakwater');
  const dark = page.getByTestId('fishing-dark');
  await expect(dark).toHaveAttribute('aria-pressed', 'true');
  await dark.click();
  await expect(dark).toHaveAttribute('aria-pressed', 'false');
  await dark.click();
  await page.getByTestId('fishing-start').click();
  await waitForMinigame(page, 'job.fishing');
  expect((await gameState(page)).jobs.active?.dark).toBe(true);
});

test('전설을 만날 수 있는 날은 자리와 확률을 알려 주고, 판에는 별빛이 샌다', async ({ page }) => {
  await morning(page, (s) => {
    s.player.regionId = 'region.soljae';
    s.legends.clues = { 'legend.night_sky': [0, 1, 2, 3] };
    s.legends.misses = { 'legend.night_sky': 9 };
  });
  await visit(page, 'place.sol_pit');
  await expect(page.getByTestId('legend-odds')).toContainText(
    '밤하늘 원석을 만날 수 있어요! 확률 100%',
  );
  await page.getByTestId('mining-start').click();
  await waitForMinigame(page, 'job.mining');
  const view = await page.evaluate(() => window.__nogadaTest!.minigame.inspect());
  expect(
    (view as unknown as { layout: { liftButton: object | null } }).layout.liftButton,
  ).not.toBeNull();
});
