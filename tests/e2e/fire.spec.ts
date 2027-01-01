/** 달래와 불 지피기 첫 판(M9-76b) */
import { expect, test } from '@playwright/test';

interface Look {
  phase: string;
  flame: number;
  soup: number;
}

test('고기 넷을 넣고 꾹 누르면 불이 커져 국이 끓는다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=fire');
  const look = () => page.evaluate(() => window.__nogadaTest?.minigame.inspect() as Look | null);
  await expect.poll(async () => (await look())?.phase).toBe('meat');
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect
    .poll(async () => {
      await page.mouse.down();
      await page.waitForTimeout(60);
      await page.mouse.up();
      return (await look())!.phase;
    })
    .toBe('boil');
  await page.mouse.down();
  await expect.poll(async () => (await look())!.flame, { intervals: [50] }).toBeGreaterThan(0.45);
  await page.mouse.up();
  await expect.poll(async () => (await look())!.soup).toBeGreaterThan(0);
});
