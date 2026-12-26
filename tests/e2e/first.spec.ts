/** M9-72: 새로 짠 첫 5분 첫 판. 쫓기에서 움직이고, 주막에서 눌러 넘기고 고르고, 결과까지 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  mode: string;
  me: { x: number; y: number };
  has: boolean;
  line: number;
  part: string;
  key: string | null;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('배에서 내려 강아지가 보따리를 물면 쫓아갈 수 있고, 끝나면 결과가 뜬다', async ({ page }) => {
  await page.goto('./?test=1&try=first');
  await expect.poll(async () => (await look(page))?.mode, { timeout: 15_000 }).toBe('chase');
  const from = (await look(page))!.me;
  await page.keyboard.down('KeyW');
  await expect
    .poll(async () => Math.abs((await look(page))!.me.y - from.y), { timeout: 15_000 })
    .toBeGreaterThan(20);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ ms: 60_000, name: '보따리' }));
  await expect(page.getByTestId('try-result')).toBeVisible();
});

test('주막에 걸어 들어가 말을 눌러 넘기고, 국 맛을 골라 답한다', async ({ page }) => {
  await page.goto('./?test=1&try=first.4');
  await expect.poll(async () => (await look(page))?.mode).toBe('way');
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await look(page))!.mode, { timeout: 15_000 }).toBe('inn');
  await page.keyboard.up('KeyW');
  // 판은 가로 360으로 그린다
  const canvas = page.locator('canvas');
  const press = async (x: number, y: number) => {
    const box = (await canvas.boundingBox())!;
    const k = box.width / 360;
    await page.mouse.click(box.x + x * k, box.y + y * k);
  };
  await expect(async () => {
    const now = (await look(page))!;
    if (now.part === 'eat') await page.keyboard.press('KeyE');
    else if (now.part === 'say') await press(180, 300);
    expect(now.part).toBe('pick');
  }).toPass({ timeout: 25_000, intervals: [150] });
  // 고르는 자리에서는 다른 데를 눌러도 넘어가지 않는다
  await press(180, 300);
  await page.waitForTimeout(400);
  expect((await look(page))!.part).toBe('pick');
  await press(180, 598);
  await expect.poll(async () => (await look(page))!.key).toBe('inn.7');
});
