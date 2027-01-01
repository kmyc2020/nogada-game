/** 달래와 소금 붓기 첫 판(M9-76b) */
import { expect, test } from '@playwright/test';

interface Look {
  phase: string;
  stage: number;
  x: number;
  poured: number;
}

test('나물 셋을 넣고 누르면 소금이 쏟아지고, 마우스를 따라 손이 움직인다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=salt');
  const look = () => page.evaluate(() => window.__nogadaTest?.minigame.inspect() as Look | null);
  await expect.poll(async () => (await look())?.phase).toBe('greens');
  const box = (await page.locator('canvas').boundingBox())!;
  const [mid, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(mid, y);
  await expect
    .poll(async () => {
      await page.mouse.down();
      await page.waitForTimeout(60);
      await page.mouse.up();
      return (await look())!.phase;
    })
    .toBe('pour');
  await page.mouse.move(mid - 50, y, { steps: 4 });
  await expect.poll(async () => (await look())!.x).toBeLessThan(-25);
  const before = (await look())!.poured;
  await page.mouse.move(mid, y, { steps: 4 });
  await page.mouse.down();
  await expect
    .poll(async () => {
      const s = (await look())!;
      return s.phase === 'taste' || s.stage > 0 || s.poured > before + 100;
    })
    .toBe(true);
  await page.mouse.up();
});
