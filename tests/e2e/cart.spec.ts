/** M9-84: 수레 길 첫 판. 눌러서 싣고, 끌면 수레가 따라오고, 끝나면 처음부터 다시 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  pass: number;
  mode: string;
  layers: number;
  me: { x: number; y: number; holding: boolean };
  axle: { x: number; y: number };
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('보따리를 눌러 싣고 끌면 수레가 따라오고, 결과와 다시가 나온다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=cart');
  await expect.poll(async () => (await look(page))?.mode).toBe('load');
  // 판은 가로 360으로 그린다
  const canvas = page.locator('canvas');
  const press = async (x: number, y: number) => {
    const box = (await canvas.boundingBox())!;
    const k = box.width / 360;
    await page.mouse.click(box.x + x * k, box.y + y * k);
  };
  for (let n = 1; n <= 3; n++) {
    await press(62, 448);
    await expect.poll(async () => (await look(page))!.layers).toBe(n);
  }
  await press(180, 590);
  await expect.poll(async () => (await look(page))!.mode).toBe('road');
  const from = (await look(page))!;
  expect(from.me.holding).toBe(true);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await look(page))!.axle.y).toBeLessThan(from.axle.y - 60);
  await page.keyboard.up('KeyW');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({
      ms: 90_000,
      earned: [170, 350, 990],
      spilled: 2,
      regained: 1,
      lost: 0,
    }),
  );
  await expect(page.getByTestId('try-result')).toContainText(
    '첫 길 170냥 → 둘째 350냥 → 셋째 990냥',
  );
  await expect(page.getByTestId('try-result')).toContainText('쏟은 보따리 2개');
  await page.getByTestId('try-third').click();
  await expect.poll(async () => (await look(page))?.pass).toBe(3);
});
