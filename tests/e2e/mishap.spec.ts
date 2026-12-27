/** M9-83: 끌려가는 배 첫 판. 감고 있으면 배가 튀어 나가고, 뱃전에서는 솟은 머리를 눌러 친다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  phase: string;
  mode: string;
  hits: number;
  head: { x: number; y: number };
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('꾹 눌러 감고 있으면 끌려간다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=mishap');
  await expect
    .poll(async () => (await look(page))?.phase ?? null, { timeout: 15_000 })
    .toBe('fish');
  await page.keyboard.down('Space');
  await expect.poll(async () => (await look(page))!.phase, { timeout: 30_000 }).toBe('drag');
  await page.keyboard.up('Space');
});

test('뱃전에서 솟은 머리를 누르면 맞는다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=mishap.3');
  await expect
    .poll(async () => (await look(page))?.phase ?? null, { timeout: 15_000 })
    .toBe('side');
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const k = box.width / 360;
  await expect
    .poll(
      async () => {
        const v = (await look(page))!;
        if (v.mode === 'up') await page.mouse.click(box.x + v.head.x * k, box.y + v.head.y * k);
        return v.hits;
      },
      { timeout: 25_000, intervals: [60] },
    )
    .toBeGreaterThan(0);
});
