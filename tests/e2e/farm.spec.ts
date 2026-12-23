import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import { closeRound, gameState, setup, skipDays, visit } from './helpers';

// 밭(M3-02): 심기 → 자기 → 거두기 → 장터에서 품질 표시

const becomeShopkeeper = (page: Page) =>
  setup(page, { gradeId: 'grade.g3', money: 50_000, earned: 1500 });

test('돈을 조금 벌기 전에는 밭이 잠겨 있다', async ({ page }) => {
  await visit(page, 'place.farm');
  await expect(page.getByTestId('place-locked')).toContainText('번 돈');
  await expect(page.getByTestId('farm')).toHaveCount(0);
});

test('무를 심고 자라는 날만큼 자면 거둘 수 있고, 거둔 무는 장터에서 팔린다', async ({ page }) => {
  await visit(page, 'place.farm');
  await becomeShopkeeper(page);
  await expect(page.getByTestId('farm')).toBeVisible();
  await expect(page.getByTestId('farm-plots')).toContainText('0 / 4칸');
  const radish = data.cropById['crop.radish']!;
  await page.getByTestId('tab-sow').click();
  // 여름 작물은 봄에 고를 수 없다
  await expect(page.getByTestId('crop-crop.cucumber')).toBeDisabled();
  await page.getByTestId('crop-crop.radish').click();
  await page.getByTestId('farm-sow-plots').fill('2');
  const cost = 2 * (radish.seedPrice + data.farm.rentPerPlotDay * radish.growthDays);
  await expect(page.getByTestId('farm-cost')).toContainText(cost.toLocaleString('ko-KR'));
  const before = (await gameState(page)).player.money;
  await page.getByTestId('farm-sow').click();
  await expect(page.getByTestId('say')).toContainText('2칸에 심었습니다');
  expect((await gameState(page)).player.money).toBe(before - cost);
  await expect(page.getByTestId('plot-1')).toContainText(`${radish.growthDays}일`);
  await expect(page.getByTestId('farm-harvest')).toHaveCount(0);

  await skipDays(page, radish.growthDays);
  await expect(page.getByTestId('plot-0')).toContainText('다 자람');
  await page.getByTestId('farm-harvest').click();
  await expect(page.getByTestId('say')).toContainText('거뒀습니다');
  const s = await gameState(page);
  expect(s.farm.plantings).toHaveLength(0);
  const got = s.inventory.filter((l) => l.itemId === 'crop.radish').reduce((n, l) => n + l.qty, 0);
  expect(got).toBeGreaterThanOrEqual(2 * radish.yield[0]);

  await visit(page, 'place.market');
  await expect(page.getByTestId('lot-crop.radish-0')).toBeVisible();
});

test('품질 좋은 묶음은 장터에 품질 표시와 함께 따로 보인다', async ({ page }) => {
  await visit(page, 'place.market');
  await setup(page, {
    inventory: [
      { itemId: 'crop.radish', qty: 3, age: 0, quality: 0 },
      { itemId: 'crop.radish', qty: 2, age: 0, quality: 2 },
    ],
  });
  await expect(page.getByTestId('lot-crop.radish-0')).toBeVisible();
  const best = page.getByTestId('lot-crop.radish-0-q2');
  await expect(best).toBeVisible();
  await best.click();
  await expect(page.getByTestId('sell-panel')).toContainText(data.market.quality[2]!.name);
});

// 밭 돌보기(M3-03): 자라는 작물이 있을 때 한 판 — 실제 마우스·터치로 칸을 눌러 손을 다 쓰면 끝나고 돌봄이 남는다
interface CareView {
  phase: string;
  left: number;
  taps: number;
  work: (string | null)[];
  layout: { x0: number; y0: number; cell: number; gap: number };
}

test('씨앗을 심으면 돌보기 칸이 열리고, 판을 끝내면 오늘 돌봄 점수가 작물에 남는다', async ({
  page,
}, info) => {
  await visit(page, 'place.farm');
  await becomeShopkeeper(page);
  await expect(page.getByTestId('farm-care')).toHaveCount(0);
  await page.getByTestId('tab-sow').click();
  await page.getByTestId('crop-crop.radish').click();
  await page.getByTestId('farm-sow').click();
  await expect(page.getByTestId('farm-care-today')).toContainText('아직');
  await page.getByTestId('farmcare-start').click();
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.minigame.active()))
    .toBe('job.farmcare');
  const inspect = () =>
    page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as Promise<CareView | null>;
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const touchMode = info.project.name !== 'desktop';
  const cdp = touchMode ? await page.context().newCDPSession(page) : null;
  for (let k = 0; ; k++) {
    const v = (await inspect())!;
    if (v.phase !== 'tending') break;
    const i = v.work.findIndex((w) => w !== null);
    const size = Math.sqrt(v.work.length);
    const { x0, y0, cell, gap } = v.layout;
    const p = {
      x: box.x + ((x0 + (i % size) * (cell + gap) + cell / 2) * box.width) / 360,
      y: box.y + ((y0 + Math.floor(i / size) * (cell + gap) + cell / 2) * box.height) / 640,
    };
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await page.mouse.click(p.x, p.y);
    await expect.poll(async () => (await inspect())?.taps ?? 99).toBe(k + 1);
  }
  await expect(page.getByTestId('play')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByTestId('round-care')).toContainText('점');
  await closeRound(page);
  const s = await gameState(page);
  expect(s.jobs.active).toBeNull();
  expect(s.farm.plantings[0]!.care).toHaveLength(1);
  await expect(page.getByTestId('farm-care-today')).toContainText('오늘 돌봄');
});
