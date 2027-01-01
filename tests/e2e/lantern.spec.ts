/** 업혀 내려오는 밤(M9-76d): 등불로 돌과 눈빛을 비추며 마을로 */
import { expect, test } from '@playwright/test';

interface Look {
  phase: string;
  leg: number;
  falls: number;
  scared: number;
  look: { x: number; y: number };
  view: { w: number; h: number };
}

test.beforeEach(async ({ page }) => {
  await page.goto('./?test=1&how=0&try=lantern');
  // 말은 눌러서 넘긴다
  await expect
    .poll(
      async () => {
        await page.keyboard.press('Space', { delay: 40 });
        return page.evaluate(() => (window.__nogadaTest?.minigame.inspect() as Look | null)?.phase);
      },
      { timeout: 20_000, intervals: [300] },
    )
    .toBe('walk');
});

test('비출 곳을 비추면 다치지 않고 첫 굽이를 지난다', async ({ page }) => {
  test.setTimeout(60_000);
  const look = () =>
    page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown as Look);
  const box = (await page.locator('canvas').boundingBox())!;
  await expect
    .poll(
      async () => {
        const s = await look();
        await page.mouse.move(
          box.x + (s.look.x * box.width) / s.view.w,
          box.y + (s.look.y * box.height) / s.view.h,
        );
        return s.leg;
      },
      { timeout: 40_000, intervals: [80] },
    )
    .toBe(1);
  const s = await look();
  expect(s.falls).toBe(0);
  expect(s.scared).toBeGreaterThan(0);
});

test('방향키로 위만 비추면 돌에 걸려 쉬었다가 다시 간다', async ({ page }) => {
  test.setTimeout(60_000);
  const look = () =>
    page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown as Look);
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await look()).falls, { timeout: 40_000 }).toBe(1);
  await page.keyboard.up('ArrowUp');
  await expect.poll(async () => (await look()).phase).toBe('walk');
  expect((await look()).leg).toBe(0);
});
