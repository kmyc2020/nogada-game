/** 엄니 거는 날(M9-76e): 달래의 멧돼지 흉내와 건배 */
import { expect, test, type Page } from '@playwright/test';

interface Look {
  phase: string;
  cheer: number;
  guests: number;
  act: number;
  boar: { mode: string; dir: number; x: number; y: number; age: number };
  me: { x: number; y: number };
  clinks: number;
  bills: number;
  spills: number;
  on: { kind: string; wait: number }[];
}
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest?.minigame.inspect() as unknown as Look | null);
/** 말은 눌러서 넘긴다 */
const start = async (page: Page, name: string) => {
  await page.goto(`./?test=1&how=0&try=${name}`);
  await expect
    .poll(
      async () => {
        await page.keyboard.press('Space', { delay: 40 });
        return (await look(page))?.phase;
      },
      { timeout: 20_000, intervals: [300] },
    )
    .toBe('play');
};

test('붉은 길에서 비키면 박고, 어질할 때 치면 환호가 찬다', async ({ page }) => {
  test.setTimeout(60_000);
  await start(page, 'tusk');
  await expect.poll(async () => (await look(page))?.boar.mode, { intervals: [60] }).toBe('wind');
  await page.keyboard.down('ArrowRight');
  await expect
    .poll(async () => (await look(page))?.boar.mode, { timeout: 15_000, intervals: [40] })
    .toBe('dizzy');
  await page.keyboard.up('ArrowRight');
  const s = (await look(page))!;
  expect(s.cheer).toBeGreaterThan(0);
  expect(s.guests).toBe(6);
});

test('가만히 있으면 손님이 다 나가고, 진 대목부터 다시 한다', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page, 'tusk');
  await expect.poll(async () => (await look(page))?.guests, { timeout: 60_000 }).toBe(0);
  await expect(page.getByTestId('try-result')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('try-retry').click();
  await expect.poll(async () => (await look(page))?.guests).toBe(6);
});

test('테가 닿을 때 잔을 치고, 장부는 그냥 둔다', async ({ page }) => {
  test.setTimeout(60_000);
  await start(page, 'tusk.toast');
  await expect
    .poll(
      async () => {
        const s = (await look(page))!;
        const c = s.on.find((x) => x.kind !== 'book');
        if (c && c.wait < 90) await page.keyboard.press('Space');
        return s.clinks;
      },
      { timeout: 40_000, intervals: [25] },
    )
    .toBeGreaterThanOrEqual(8);
  expect((await look(page))!.bills).toBe(0);
});
