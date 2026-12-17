import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import { gameState } from './helpers';

// 밭(M3-02): 심기 → 자기 → 거두기 → 장터에서 품질 표시

async function becomeShopkeeper(page: Page) {
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g3';
    s.player.money = 50_000;
    api.replaceState(s);
  });
}

test('G3 전에는 밭 카드가 없다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  await expect(page.getByTestId('job-fishing')).toBeVisible();
  await expect(page.getByTestId('farm')).toHaveCount(0);
});

test('무를 심고 자라는 날만큼 자면 거둘 수 있고, 거둔 무는 장터에서 팔린다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  await becomeShopkeeper(page);
  const farm = page.getByTestId('farm');
  await expect(farm).toBeVisible();
  await expect(page.getByTestId('farm-plots')).toContainText('0 / 4칸');
  const radish = data.cropById['crop.radish']!;
  // 여름 작물은 봄에 고를 수 없다
  await expect(page.getByTestId('crop-crop.cucumber')).toBeDisabled();
  await page.getByTestId('crop-crop.radish').check();
  await farm.getByRole('button', { name: '+' }).click();
  await expect(page.getByTestId('farm-sow-plots')).toHaveText('2');
  const cost = 2 * (radish.seedPrice + data.farm.rentPerPlotDay * radish.growthDays);
  await expect(page.getByTestId('farm-cost')).toContainText(cost.toLocaleString('ko-KR'));
  const before = (await gameState(page)).player.money;
  await page.getByTestId('farm-sow').click();
  await expect(page.getByTestId('farm-notice')).toContainText('2칸에 심었습니다');
  expect((await gameState(page)).player.money).toBe(before - cost);
  await expect(page.getByTestId('farm-plantings')).toContainText(`${radish.growthDays}일 뒤 익음`);
  await expect(page.getByTestId('farm-harvest')).toHaveCount(0);

  for (let i = 0; i < radish.growthDays; i++)
    await page.evaluate(() => window.__nogadaTest!.dispatch({ type: 'day/sleep' }));
  await expect(page.getByTestId('farm-plantings')).toContainText('익음');
  await page.getByTestId('farm-harvest').click();
  await expect(page.getByTestId('farm-notice')).toContainText('거뒀습니다');
  const s = await gameState(page);
  expect(s.farm.plantings).toHaveLength(0);
  const got = s.inventory.filter((l) => l.itemId === 'crop.radish').reduce((n, l) => n + l.qty, 0);
  expect(got).toBeGreaterThanOrEqual(2 * radish.yield[0]);

  await page.getByTestId('nav-market').click();
  await expect(page.getByTestId('lot-crop.radish-0')).toBeVisible();
});

test('품질 좋은 묶음은 장터에 품질 표시와 함께 따로 보인다', async ({ page }) => {
  await page.goto('./?test=1#/market');
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.inventory.push({ itemId: 'crop.radish', qty: 3, age: 0, quality: 0 });
    s.inventory.push({ itemId: 'crop.radish', qty: 2, age: 0, quality: 2 });
    api.replaceState(s);
  });
  await expect(page.getByTestId('lot-crop.radish-0')).toBeVisible();
  const best = page.getByTestId('lot-crop.radish-0-q2');
  await expect(best.getByTestId('lot-quality')).toHaveText(data.market.quality[2]!.name);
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
  await page.goto('./?test=1#/work');
  await becomeShopkeeper(page);
  await expect(page.getByTestId('farm-care')).toHaveCount(0);
  await page.getByTestId('crop-crop.radish').check();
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
  const s = await gameState(page);
  expect(s.jobs.active).toBeNull();
  expect(s.farm.plantings[0]!.care).toHaveLength(1);
  await expect(page.getByTestId('farm-care-today')).toContainText('오늘 돌봄');
});
