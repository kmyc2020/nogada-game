/** 서리 마을과 첫날 밤의 맛보기(M9-64c): 강아지를 따라가 만나고, 대답을 골라 밥상까지 간다 */
import { expect, test, type Page } from '@playwright/test';

interface Look {
  mode: string;
  phase: string;
  part: string;
  me: { x: number; y: number };
  sips: number;
}
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest?.minigame.inspect() as unknown as Look | null);

test('강아지를 따라가 대답을 고르고 국을 먹으면 나뭇가지를 주우러 나온다', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('./?test=1&how=0&try=rime');
  await expect.poll(async () => (await look(page))?.mode, { timeout: 20_000 }).toBe('town');
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await look(page))?.me.y, { intervals: [40] }).toBeLessThan(590);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowLeft');
  await expect
    .poll(async () => (await look(page))?.mode, { intervals: [60], timeout: 15_000 })
    .toBe('meet');
  await page.keyboard.up('ArrowLeft');
  const press = async (key: string, from: string) => {
    await expect.poll(async () => (await look(page))?.part).toBe(from);
    await page.waitForTimeout(400);
    await page.keyboard.press(key, { delay: 40 });
  };
  await press('KeyE', 'rime.1');
  await press('Digit2', 'ask.1');
  await press('KeyE', 'rime.2');
  await press('KeyE', 'rime.3');
  await expect
    .poll(
      async () => {
        await page.keyboard.press('Space', { delay: 40 });
        return (await look(page))?.sips;
      },
      { intervals: [300] },
    )
    .toBe(4);
  await press('Digit1', 'ask.2');
  await press('KeyE', 'rime.4');
  await press('KeyE', 'rime.5');
  await expect.poll(async () => (await look(page))?.phase).toBe('gather');
  await page.evaluate(() =>
    window.__nogadaTest?.minigame.finish({ ms: 1, talked: 0, twigs: 3 } as never),
  );
  await expect(page.getByTestId('rime-river')).toBeVisible();
});
