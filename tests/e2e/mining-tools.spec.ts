import { expect, test, type Page } from '@playwright/test';
import type { MiningPlan } from '../../src/core/jobs/mining';
import type { MiningLayout } from '../../src/minigames/mining';
import { gameState, waitForMinigame } from './helpers';

/** M2-03: 광맥 도구(안전모)·화약·깊은 층을 실제 입력으로 */

interface View {
  phase: string;
  blastMode: boolean;
  blastPick: number | null;
  blastsLeft: number;
  blastsUsed: number;
  helmetSaves: number[];
  rockfall: boolean;
  cursor: number;
  layout: MiningLayout;
}

const DYNAMITE = 'supply.dynamite';
const inspect = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as Promise<View | null>;

/** G2로 올리고 돈을 준다(디버그 액션: 승급 과정은 다른 E2E가 본다) */
async function setupG2(page: Page) {
  await page.goto('./?test=1#/town');
  await page.evaluate(() => {
    const t = window.__nogadaTest!;
    t.dispatch({ type: 'debug/set-grade', gradeId: 'grade.g2' });
    t.dispatch({ type: 'debug/grant', money: 10_000 });
  });
}

async function buyDynamiteViaShop(page: Page, times: number) {
  const shop = page.getByTestId(`supply-${DYNAMITE}`);
  await shop.scrollIntoViewIfNeeded();
  for (let k = 0; k < times; k++) await shop.getByTestId('supply-buy-1').click();
  await expect(shop.getByTestId('supply-have')).toContainText(`${times}개`);
}

async function startDeep(page: Page) {
  await page.getByTestId('nav-work').click();
  await page.getByRole('radio', { name: /뒷산 깊은 층/ }).check();
  await page.getByTestId('mining-start').click();
  await waitForMinigame(page, 'job.mining');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as MiningPlan;
  expect(plan.size).toBe(8);
  const view = (await inspect(page))!;
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const sx = box.width / 360;
  const sy = box.height / 640;
  const toPage = (x: number, y: number) => ({ x: box.x + x * sx, y: box.y + y * sy });
  const L = view.layout;
  const cell = (i: number) =>
    toPage(
      L.x0 + (i % plan.size) * (L.cell + L.gap) + L.cell / 2,
      L.y0 + Math.floor(i / plan.size) * (L.cell + L.gap) + L.cell / 2,
    );
  const button = (r: { x: number; y: number; w: number; h: number }) =>
    toPage(r.x + r.w / 2, r.y + r.h / 2);
  return { plan, view, cell, button };
}

async function touch(page: Page, p: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
  await page.waitForTimeout(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const dynamiteLeft = async (page: Page) =>
  (await gameState(page)).inventory
    .filter((l) => l.itemId === DYNAMITE)
    .reduce((n, l) => n + l.qty, 0);

async function quitRound(page: Page, press: (p: { x: number; y: number }) => Promise<void>) {
  const v = (await inspect(page))!;
  const q = v.layout.quitButton;
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const s = box.width / 360;
  const p = { x: box.x + (q.x + q.w / 2) * s, y: box.y + (q.y + q.h / 2) * s };
  await press(p);
  await press(p);
  await expect(page.getByTestId('play')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByTestId('round-summary')).toBeVisible();
}

test('마을에서 화약을 사서, 깊은 층에서 화약 모드로 고른 칸을 두 번 눌러 터뜨린다', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'small', '터치는 mobile로 확인');
  const isTouch = info.project.name !== 'desktop';
  const press = isTouch
    ? (p: { x: number; y: number }) => touch(page, p)
    : (p: { x: number; y: number }) => page.mouse.click(p.x, p.y);
  await setupG2(page);
  await buyDynamiteViaShop(page, 2);
  const { plan, view, cell, button } = await startDeep(page);
  expect(plan.blasts).toBe(2);
  await press(button(view.layout.blastButton!));
  await expect.poll(async () => (await inspect(page))?.blastMode).toBe(true);
  const target = plan.revealed[0]!;
  await press(cell(target));
  await expect.poll(async () => (await inspect(page))?.blastPick).toBe(target);
  expect((await inspect(page))!.blastsUsed).toBe(0);
  await press(cell(target));
  await expect.poll(async () => (await inspect(page))?.blastsUsed).toBe(1);
  const after = (await inspect(page))!;
  if (after.phase !== 'over') await quitRound(page, press);
  else {
    await expect(page.getByTestId('play')).toHaveCount(0, { timeout: 10_000 });
  }
  await expect(page.getByTestId('round-blasts')).toContainText('1번');
  expect(await dynamiteLeft(page)).toBe(1);
  expect((await gameState(page)).stats[`used.${DYNAMITE}`]).toBe(1);
});

test('키보드: B로 화약 모드, Space로 커서 자리에서 터뜨린다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '키보드는 desktop');
  await setupG2(page);
  await buyDynamiteViaShop(page, 1);
  await startDeep(page);
  await page.keyboard.press('b');
  await expect.poll(async () => (await inspect(page))?.blastMode).toBe(true);
  await page.keyboard.press(' ');
  await expect.poll(async () => (await inspect(page))?.blastsUsed).toBe(1);
  await expect.poll(async () => (await inspect(page))?.blastMode).toBe(false);
});

test('안전모를 쓰면 금 간 돌을 쳐도 판이 이어지고, 결과에 막은 낙석이 나온다', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', '마우스 한 장치로 충분');
  await setupG2(page);
  const helmet = page.getByTestId('tool-tool.helmet.leather');
  await helmet.scrollIntoViewIfNeeded();
  await helmet.getByTestId('tool-buy').click();
  await expect(helmet.getByTestId('tool-equipped')).toBeVisible();
  const { plan, cell } = await startDeep(page);
  expect(plan.helmets).toBe(1);
  const crack = plan.cells.findIndex((c) => c.cracked);
  await page.mouse.click(cell(crack).x, cell(crack).y);
  await expect.poll(async () => (await inspect(page))?.helmetSaves).toEqual([crack]);
  expect((await inspect(page))!.rockfall).toBe(false);
  await quitRound(page, (p) => page.mouse.click(p.x, p.y));
  await expect(page.getByTestId('round-helmet')).toContainText('1번');
});
