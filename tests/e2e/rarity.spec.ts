import { expect, test, type Page } from '@playwright/test';
import type { FishingPlan } from '../../src/core/jobs/fishing';
import { closeRound, gameState, setup, visit, waitForMinigame } from './helpers';

// 등급과 귀한 것(M8-07a). 확률은 단위 테스트가 재고, 여기서는 꼭 나오는 판을 만들어 화면을 본다

/** 레어를 한 번도 못 만나고 아홉 판을 한 것으로(다음 판에 꼭 나온다) */
const dueForRare = (page: Page) =>
  page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    // 비바람이 없는 날로 정한다
    s.meta.seed = 'shot';
    s.clock.day = 9;
    s.happening.id = null;
    s.stats['rounds.job.fishing'] = 9;
    api.replaceState(s);
  });

test('확률이 보이고, 빛나는 그림자를 낚으면 귀한 것 카드와 쓰임새가 뜬다', async ({ page }) => {
  await page.goto('./?test=1');
  await visit(page, 'place.dock');
  await expect(page.getByTestId('find-odds')).toContainText('레어');
  await expect(page.locator('[data-grade=epic]')).toHaveCount(0);
  await dueForRare(page);
  await expect(page.locator('[data-grade=rare]')).toContainText('100%');

  await page.getByTestId('fishing-start').click();
  await waitForMinigame(page, 'job.fishing');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as FishingPlan;
  const { itemId, cast } = plan.find!;
  const { distance } = plan.casts[cast]!.shadows![0]!;
  await page.evaluate((r) => window.__nogadaTest!.minigame.finish(r), {
    casts: cast + 1,
    catches: [{ castIndex: cast, distance, itemId }],
    missed: 0,
    broke: 0,
    escaped: 0,
  });
  const card = page.getByTestId('round-find');
  await expect(card).toContainText('레어!');
  await expect(card).toContainText('요리: 생선');
  await closeRound(page);
  expect((await gameState(page)).stats['finds.rare']).toBe(1);

  await visit(page, 'place.market');
  const tile = page.getByTestId(`lot-${itemId}-0`);
  await expect(tile).toHaveClass(/has-grade/);
  await expect(tile.getByRole('img', { name: '레어' })).toBeVisible();
});

test('반짝이는 싹은 잘 돌보면 귀한 작물이 함께 열린다', async ({ page }) => {
  await page.goto('./?test=1');
  await setup(page, { gradeId: 'grade.g3', money: 5000, day: 6, earned: 5000 });
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    const plant = { cropId: 'crop.spinach', sownDay: 1, find: 'crop.snow_spinach', strain: 0 };
    s.farm.plantings = [
      { ...plant, id: 1, care: [1, 1, 1, 1, 1] },
      { ...plant, id: 2, care: [0, 0, 0, 0, 0] },
    ];
    s.farm.nextId = 3;
    api.replaceState(s);
  });
  await visit(page, 'place.farm');
  await page.getByTestId('plot-0').click();
  await expect(page.getByTestId('farm-sprout')).toContainText('눈꽃 시금치');
  await page.getByTestId('farm-harvest').click();
  await expect(page.getByTestId('say')).toContainText('귀한 작물');
  await expect(page.getByTestId('say')).toContainText('돌봄이 모자라');
  const s = await gameState(page);
  expect(s.inventory.find((l) => l.itemId === 'crop.snow_spinach')?.qty).toBe(1);
});
