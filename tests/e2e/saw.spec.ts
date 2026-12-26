/** M9-82: 톱질 겨루기 첫 판. 톱을 끌었다 놓으면 켜지고 차례가 넘어온다. 셋째 판은 나무를 골라 켠다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  phase: string;
  left: number;
  front: number;
  pulled: number;
  buttons: { id: string; x: number; y: number }[];
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;
const myTurn = (page: Page) =>
  expect.poll(async () => (await look(page))?.phase ?? null, { timeout: 15_000 }).toBe('me');

test('톱을 끌었다 놓으면 켜지고, 대패가 켜고 나면 다시 내 차례다', async ({ page }) => {
  await page.goto('./?test=1&try=saw');
  await myTurn(page);
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const k = box.width / 360;
  const y = box.y + 420 * k;
  await page.mouse.move(box.x + 280 * k, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 180 * k, y, { steps: 5 });
  await expect.poll(async () => (await look(page))!.pulled).toBe(2);
  await page.mouse.up();
  await expect.poll(async () => (await look(page))!.phase, { timeout: 15_000 }).toBe('raise');
  expect((await look(page))!.left).toBe(13);
  const go = (await look(page))!.buttons.find((b) => b.id === 'go')!;
  await page.mouse.click(box.x + go.x * k, box.y + go.y * k);
  await myTurn(page);
  expect((await look(page))!.left).toBeLessThan(13);
});

test('셋째 판은 글쇠로 나무를 고르고 켠다', async ({ page }) => {
  await page.goto('./?test=1&try=saw.3');
  await myTurn(page);
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await look(page))!.front).toBe(1);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await look(page))!.pulled).toBe(1);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await look(page))!.left).toBe(18);
});
