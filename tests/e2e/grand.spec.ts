/** 큰장 자리 짜기·이웃 밑천·내 상단(M9-30f) */
import { expect, test } from '@playwright/test';
import { closeReport, gameState, goToBed, openGame, setup, visit } from './helpers';

test('큰장의 빈자리에 장사꾼을 앉히면 짝을 알려 주고 손님이 는다', async ({ page }) => {
  await page.goto('?try=grand');
  await expect(page.getByTestId('grand-guests')).toBeVisible();
  const guests = async () =>
    Number((await page.getByTestId('grand-guests').innerText()).replace(/\D/g, ''));
  const before = await guests();
  // 떡집·국밥집 줄의 빈자리에 찻집을 앉혔다가 떡집과 자리를 바꿔 본다
  await page.getByTestId('stall-3').click();
  await page.getByTestId('merchant-tea').click();
  await expect(page.getByTestId('grand-says')).toContainText('찻집');
  await expect.poll(guests).toBeGreaterThan(before);
  await page.getByTestId('stall-2').click();
  await page.getByTestId('merchant-tea').click();
  await expect(page.getByTestId('say')).toContainText('잘 어울려요');
  await page.getByTestId('stall-clear').click();
  await expect(page.getByTestId('grand-says')).toHaveCount(0);
});

test('이웃 가게에 밑천을 대면 한 단계씩 자란다', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.clock = { day: 12, hour: 8, minute: 0 };
    s.happening.id = null;
    s.player.money = 5000;
    s.stats['money.earned'] = 3000;
    s.neighbors['neighbor.moru'] = { step: 3, heard: 3, day: 1, bond: 5, told: 2, shown: [] };
    api.replaceState(s);
  });
  await expect(async () => {
    await page.evaluate(() => window.__nogadaTest!.world.warp('@neighbor.moru'));
    await expect(page.getByTestId('act-use')).toContainText('말 걸기', { timeout: 500 });
  }).toPass();
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('backing')).toContainText('0/3');
  await page.getByTestId('neighbor-back').click();
  await expect(page.getByTestId('neighbor-say')).toContainText('꽃이라니');
  const s = await gameState(page);
  expect(s.player.money).toBe(2000);
  expect(s.trade.backed).toEqual({ 'neighbor.moru': 1 });
});

test('지점을 열어 이웃에게 맡기고, 보낸 짐은 하룻밤 뒤 보고에 뜬다', async ({ page }) => {
  await visit(page, 'place.road');
  await setup(page, {
    gradeId: 'grade.g5',
    money: 100_000,
    inventory: [{ itemId: 'fish.mackerel', qty: 20, age: 0, quality: 0 }],
  });
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.neighbors['neighbor.moru'] = {
      step: 0,
      heard: 0,
      day: 0,
      bond: 9999,
      told: 0,
      shown: [],
      ...s.neighbors['neighbor.moru'],
    };
    s.neighbors['neighbor.moru'].bond = 9999;
    s.trade.branches['region.soljae'] = { head: null, sold: 0 };
    api.replaceState(s);
  });
  await page.getByTestId('tab-house').click();
  await page.getByTestId('house-open').click();
  await expect(page.getByTestId('say')).toContainText('지점이 생겼습니다');
  await page.getByTestId('head-neighbor.moru').click();
  await expect(page.getByTestId('house-head')).toContainText('모루');
  // 솔재 지점은 맡은 이가 없어 아직 못 보낸다
  await expect(page.getByTestId('send-region.soljae')).toContainText('맡은 이가 없습니다');
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    const { head } = s.trade.branches['region.mulbitnaru']!;
    s.trade.branches['region.mulbitnaru']!.head = null;
    s.trade.branches['region.soljae']!.head = head;
    api.replaceState(s);
  });
  await page.getByTestId('house-cargo-fish.mackerel').click();
  await page.getByTestId('house-send-region.soljae').click();
  await expect(page.getByTestId('say')).toContainText('떠났습니다');
  expect((await gameState(page)).inventory).toHaveLength(0);
  await goToBed(page);
  await expect(page.getByTestId('report-trade')).toContainText('솔재');
  await closeReport(page);
});
