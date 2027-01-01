/** 달래와 의자 고치기(M9-76b): 앉기 전에 못 박기 */
import { expect, test } from '@playwright/test';

interface Look {
  phase: string;
  nail: number;
  depth: number;
  power: number;
  aim: number;
  falls: number;
}

test('초록 칸에서 떼면 못이 들어가고, 끝까지 누르고 있으면 의자가 무너진다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=chair');
  const look = () => page.evaluate(() => window.__nogadaTest?.minigame.inspect() as Look | null);
  await expect.poll(async () => (await look())?.phase).toBe('saw');
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect
    .poll(async () => {
      await page.mouse.down();
      await page.waitForTimeout(50);
      await page.mouse.up();
      return (await look())!.phase;
    })
    .toBe('enter');
  await expect.poll(async () => (await look())!.phase).toBe('fix');
  await page.mouse.down();
  await page.waitForFunction(() => {
    const s = window.__nogadaTest?.minigame.inspect() as Look | null;
    return !!s && s.power > s.aim - 0.05;
  });
  await page.mouse.up();
  await expect.poll(async () => (await look())!.nail + (await look())!.depth).toBeGreaterThan(0);
  await page.mouse.down();
  await expect.poll(async () => (await look())!.falls, { timeout: 15_000 }).toBe(1);
  await page.mouse.up();
});
