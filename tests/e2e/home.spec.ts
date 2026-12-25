import { expect, test, type Page } from '@playwright/test';
import { gameState, openGame, setup, visit } from './helpers';

type Cell = [number, number];
const where = (page: Page) => page.evaluate(() => window.__nogadaTest!.home()!.position());
/** 방 안의 그 칸을 누른다. 화면이 따라 움직이는 동안에는 멎기를 기다린다 */
async function tapCell(page: Page, cell: Cell) {
  const spot = () => page.evaluate((c) => window.__nogadaTest!.home()!.spot(c), cell);
  let p = await spot();
  await expect
    .poll(async () => {
      const before = p;
      await page.waitForTimeout(60);
      p = await spot();
      return Math.hypot(p.x - before.x, p.y - before.y);
    })
    .toBeLessThan(0.5);
  await page.mouse.click(p.x, p.y);
}

test('우리 집 방 안을 걷고, 꾸미개를 사서 원하는 칸에 놓고 옮기고 치운다(M9-40b)', async ({
  page,
}) => {
  await openGame(page);
  await setup(page, { money: 10_000 });
  await visit(page, 'place.home');
  await page.getByTestId('room-enter').click();
  await expect(page.getByTestId('home-room')).toBeVisible();

  // 눌러 가기와 방향키
  await tapCell(page, [2, 3]);
  await expect.poll(async () => (await where(page)).cell).toEqual([2, 3]);
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await where(page)).cell[0]).toBeGreaterThan(3);
  await page.keyboard.up('ArrowRight');

  await page.getByTestId('room-decor').click();
  await page.getByTestId('decor.plant').click();
  await page.getByTestId('room-buy').click();
  await tapCell(page, [4, 4]);
  expect((await gameState(page)).home.put).toEqual({ 'decor.plant': [4, 4] });
  // 놓인 것을 눌러 집고, 붙박이 위에는 못 놓고, 벽으로 옮긴다
  await tapCell(page, [4, 4]);
  await expect(page.getByTestId('decor.plant')).toHaveAttribute('aria-pressed', 'true');
  await tapCell(page, [3, 1]);
  expect((await gameState(page)).home.put).toEqual({ 'decor.plant': [4, 4] });
  await tapCell(page, [6, 0]);
  expect((await gameState(page)).home.put).toEqual({ 'decor.plant': [6, 0] });
  await tapCell(page, [6, 0]);
  await page.getByTestId('room-clear').click();
  expect((await gameState(page)).home.put).toEqual({});
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('room-tray')).toHaveCount(0);

  // 거울을 누르면 걸어가서 거울을 본다. 창으로 바로 자는 길도 그대로다
  await tapCell(page, [7, 1]);
  await expect(page.getByTestId('home-room')).toHaveCount(0);
  await expect(page.getByTestId('sleep')).toHaveCount(0);
  await page.getByRole('tab').first().click();
  await expect(page.getByTestId('sleep')).toBeVisible();
  // 이불까지 걸어가서 잔다
  await page.getByTestId('room-enter').click();
  await tapCell(page, [0, 2]);
  await page.getByTestId('sleep-yes').click();
  await expect.poll(async () => (await gameState(page)).clock.day).toBe(2);
});

test('집을 다락까지 넓히고 사다리로 오르내린다(M9-40b)', async ({ page }) => {
  await openGame(page);
  await setup(page, {
    gradeId: 'grade.g5',
    money: 500_000,
    inventory: [
      ['wood.pine', 50],
      ['ware.nails', 5],
      ['ore.copper', 10],
      ['wood.oak', 40],
      ['ware.chest', 2],
    ].map(([itemId, qty]) => ({ itemId: `${itemId}`, qty: Number(qty), age: 0, quality: 0 })),
  });
  await visit(page, 'place.home');
  for (let i = 0; i < 3; i++) await page.getByTestId('home-widen-go').click();
  await expect(page.getByTestId('home-widen-go')).toHaveCount(0);
  await page.getByTestId('room-enter').click();
  await tapCell(page, [7, 3]);
  await expect.poll(async () => (await where(page)).cell).toEqual([6, 15]);
  await expect.poll(async () => (await where(page)).target).toBe('ladder');
  await page.getByTestId('room-use').click();
  await expect.poll(async () => (await where(page)).cell).toEqual([6, 3]);
});
