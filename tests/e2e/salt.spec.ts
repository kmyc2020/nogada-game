/** 달래와 소금 붓기(M9-76b): 달래 몰래 퍼내기 */
import { expect, test } from '@playwright/test';

interface Look {
  phase: string;
  mode: string;
  level: number;
  scooped: number;
  caught: number;
}

test('꾹 누르면 몰래 퍼내고, 달래가 볼 때까지 누르고 있으면 들켜 소금이 확 는다', async ({
  page,
}) => {
  await page.goto('./?test=1&how=0&try=salt');
  const look = () => page.evaluate(() => window.__nogadaTest?.minigame.inspect() as Look | null);
  await expect.poll(async () => (await look())?.phase).toBe('greens');
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect
    .poll(async () => {
      await page.mouse.down();
      await page.waitForTimeout(60);
      await page.mouse.up();
      return (await look())!.phase;
    })
    .toBe('pour');
  await page.mouse.down();
  await expect.poll(async () => (await look())!.scooped).toBeGreaterThan(0);
  await expect
    .poll(async () => (await look())!.caught, { intervals: [60], timeout: 12_000 })
    .toBe(1);
  expect((await look())!.level).toBeGreaterThan(0.45);
  await page.mouse.up();
});
