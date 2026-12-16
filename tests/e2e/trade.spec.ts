import { expect, test, type Page } from '@playwright/test';
import { catchFor, type FishingPlan, type FishingResult } from '../../src/core/jobs/fishing';
import { text } from '../../src/ui/text.ko';
import { gameState, waitForMinigame } from './helpers';

/** 등급·돈·재고를 바꾼다(준비용) */
async function setup(
  page: Page,
  patch: { grade?: string; money?: number; items?: { itemId: string; qty: number }[] },
) {
  await page.evaluate((p) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    if (p.grade) s.player.gradeId = p.grade;
    if (p.money !== undefined) s.player.money = p.money;
    for (const { itemId, qty } of p.items ?? [])
      s.inventory.push({ itemId, qty, age: 0, quality: 0 });
    api.replaceState(s);
  }, patch);
}

const countOf = async (page: Page, itemId: string) =>
  (await gameState(page)).inventory
    .filter((l) => l.itemId === itemId)
    .reduce((n, l) => n + l.qty, 0);

test('좌판상은 장터에서 수량을 골라 사들이고, 낸 돈은 미리 보기와 같다', async ({ page }) => {
  await page.goto('./?test=1#/market');
  await expect(page.getByTestId('buy-locked')).toBeVisible();
  await setup(page, { grade: 'grade.g2', money: 5000 });
  const row = page.getByTestId('buy-fish.mackerel');
  await row.getByTestId('buy-open').click();
  const panel = row.getByTestId('buy-panel');
  await panel.getByTestId('buy-qty').fill('3');
  const preview = Number(
    (await panel.getByTestId('buy-preview').textContent())!.replace(/\D/g, ''),
  );
  await panel.getByTestId('buy-confirm').click();
  await expect(page.getByTestId('market-notice')).toContainText('3개');
  const s = await gameState(page);
  expect(s.player.money).toBe(5000 - preview);
  expect(await countOf(page, 'fish.mackerel')).toBe(3);
  await expect(page.getByTestId('market-storage')).toContainText('3 /');
  // 산 물건은 바로 '내 물건 팔기'에 보인다
  await expect(page.getByTestId('lot-fish.mackerel-0')).toBeVisible();
});

test('미끼를 사서 고르면 그 미끼로 판이 열리고, 새로고침 뒤에도 같으며, 끝내면 한 통이 준다', async ({
  page,
}) => {
  await page.goto('./?test=1#/town');
  const shop = page.getByTestId('supply-supply.worm');
  await shop.getByTestId('supply-buy-5').click();
  await expect(shop.getByTestId('supply-have')).toContainText('5개');

  await page.getByTestId('nav-work').click();
  await page.getByTestId('bait-supply.worm').check();
  await page.getByTestId('fishing-start').click();
  await waitForMinigame(page, 'job.fishing');
  let plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as FishingPlan;
  expect(plan.bait).toBe('supply.worm');

  await page.reload();
  await page.getByTestId('job-pending').getByRole('button', { name: text.work.resume }).click();
  await waitForMinigame(page, 'job.fishing');
  plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as FishingPlan;
  expect(plan.bait).toBe('supply.worm');

  const cast = plan.casts[0]!;
  const option = catchFor(plan.catches, 0, cast.catchRoll);
  const result: FishingResult = {
    casts: 1,
    catches:
      option.power <= plan.rod.maxPower
        ? [{ castIndex: 0, distance: 0, itemId: option.itemId }]
        : [],
    missed: 0,
    broke: option.power <= plan.rod.maxPower ? 0 : 1,
    escaped: 0,
    bait: plan.bait,
  };
  await page.evaluate((r) => window.__nogadaTest!.minigame.finish(r), result);
  await expect(page.getByTestId('round-summary')).toBeVisible();
  expect(await countOf(page, 'supply.worm')).toBe(4);
  await expect(page.getByTestId('bait-supply.worm')).toBeChecked();
});

test('창고가 차면 낚시·광맥을 시작할 수 없고, 창고를 늘리면 다시 된다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  await setup(page, { grade: 'grade.g2', money: 5000, items: [{ itemId: 'ore.coal', qty: 100 }] });
  await expect(page.getByTestId('fishing-storage-full')).toBeVisible();
  await expect(page.getByTestId('fishing-start')).toBeDisabled();
  await expect(page.getByTestId('mining-start')).toBeDisabled();

  await page.getByTestId('nav-town').click();
  await page.getByTestId('tool-tool.storage.shed').getByTestId('tool-buy').click();
  await page.getByTestId('nav-work').click();
  await expect(page.getByTestId('fishing-storage-full')).toHaveCount(0);
  await expect(page.getByTestId('fishing-start')).toBeEnabled();
});
