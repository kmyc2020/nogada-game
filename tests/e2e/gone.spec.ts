/** 달래가 사라지는 아침의 맛보기(M9-65): 깨어나 말을 걸고 봇짐을 넘긴 뒤 강아지를 따라간다 */
import { expect, test, type Page } from '@playwright/test';

interface Look {
  mode: string;
  errand: string;
  me: { x: number; y: number };
  talking: string | null;
  page: number;
  met: string[];
}
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest?.minigame.inspect() as unknown as Look | null);

test('주막 자리에서 깨어 말을 걸고, 봇짐 네 장을 넘기면 강아지가 부르러 간다', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('./?test=1&how=0&try=gone');
  await expect.poll(async () => (await look(page))?.mode, { timeout: 20_000 }).toBe('town');
  for (const at of [0, 1, 2, 3, -1]) {
    await page.keyboard.press('KeyQ', { delay: 40 });
    await expect.poll(async () => (await look(page))?.page).toBe(at);
  }
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await look(page))?.me.x, { intervals: [40] }).toBeGreaterThan(235);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await look(page))?.me.y, { intervals: [40] }).toBeLessThan(800);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('KeyE', { delay: 40 });
  await expect.poll(async () => (await look(page))?.talking).toBe('tofu');
  await page.keyboard.press('KeyE', { delay: 40 });
  await expect.poll(async () => (await look(page))?.met).toEqual(['tofu']);
  // 한 사람과만 말해도 때가 되면 강아지가 부르러 간다
  await expect
    .poll(async () => (await look(page))?.errand, { timeout: 35_000 })
    .toMatch(/call|dig/);
  await page.evaluate(() =>
    window.__nogadaTest?.minigame.finish({ ms: 1, talked: 1, pages: 4 } as never),
  );
  await expect(page.getByTestId('gone-sled')).toBeVisible();
});
