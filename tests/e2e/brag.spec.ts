/** M9-110: 우기는 잔치 첫 판. 말이 뜨면 되받을 수 있고, 적은 허풍대로 멧돼지가 나온다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  stage: string;
  up: { id: string } | null;
  denied: number;
  caught: number;
  boar: { down: number } | null;
  taps: { x: number; y: number }[];
  view: { width: number };
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('넉살이 우기면 아니거든으로 되받는다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=brag.2');
  await expect
    .poll(async () => (await look(page))?.up?.id ?? null, { timeout: 25_000 })
    .not.toBeNull();
  await expect
    .poll(
      async () => {
        await page.keyboard.press('e');
        const v = (await look(page))!;
        return v.denied + v.caught;
      },
      { timeout: 10_000, intervals: [200] },
    )
    .toBeGreaterThan(0);
});

test('장부에 적으면 적은 대로 멧돼지가 온다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=brag.4');
  await expect
    .poll(async () => (await look(page))?.stage ?? null, { timeout: 20_000 })
    .toBe('pick');
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  await expect
    .poll(
      async () => {
        const v = (await look(page))!;
        const [at, k] = [v.taps[6], box.width / v.view.width];
        if (v.stage === 'pick' && at) await page.mouse.click(box.x + at.x * k, box.y + at.y * k);
        return v.stage;
      },
      { timeout: 10_000, intervals: [250] },
    )
    .toBe('boar');
  expect((await look(page))!.boar).not.toBeNull();
});
