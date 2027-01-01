/** 빨래 줄다리기(M9-76f): 우물거릴 때 당겨 한 장씩 걷는다 */
import { expect, test, type Page } from '@playwright/test';

interface Look {
  phase: string;
  saved: number;
  spare: number;
  blocks: number;
  ready: boolean;
  goat: { mode: string; age: number };
}
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest?.minigame.inspect() as unknown as Look | null);
const start = async (page: Page, name = 'laundry') => {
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

test('강아지가 길을 막고, 줄이 초록일 때 당기면 한 장씩 걷는다', async ({ page }) => {
  test.setTimeout(60_000);
  await start(page);
  await expect
    .poll(
      async () => {
        const s = (await look(page))!;
        if (s.goat.mode === 'run' && s.ready) await page.keyboard.press('Shift', { delay: 40 });
        if (s.goat.mode === 'chew' || s.goat.mode === 'stun')
          await page.keyboard.press('Space', { delay: 40 });
        return s.saved;
      },
      { timeout: 40_000, intervals: [120] },
    )
    .toBeGreaterThanOrEqual(2);
  expect((await look(page))!.blocks).toBeGreaterThan(0);
});

test('버틸 때마다 당기면 앞치마를 뺏기고, 그 빨래부터 다시 한다', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page, 'laundry.apron');
  await expect
    .poll(
      async () => {
        const s = await look(page);
        if (s?.goat.mode === 'brace') await page.keyboard.press('Space', { delay: 40 });
        return s?.phase;
      },
      { timeout: 75_000, intervals: [100] },
    )
    .not.toBe('play');
  await expect(page.getByTestId('try-result')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('try-retry').click();
  await expect.poll(async () => (await look(page))?.spare).toBe(3);
  expect((await look(page))!.saved).toBe(4);
});
