/** M9-82: 톱질 겨루기 첫 판. 톱을 끌었다 놓으면 켜지고 차례가 넘어온다. 셋째 판은 나무를 골라 켠다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  phase: string;
  step: number;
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

const press = async (page: Page, id: string) => {
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const k = box.width / 360;
  const b = (await look(page))!.buttons.find((o) => o.id === id)!;
  await page.mouse.click(box.x + b.x * k, box.y + b.y * k);
};

test('배우는 나무: 시킨 만큼 끌고 꽉 잡으면 이기고 진짜 나무로 간다', async ({ page }) => {
  await page.goto('./?test=1&try=saw');
  const step = async (n: number, count: number) => {
    await expect.poll(async () => (await look(page))?.step, { timeout: 15_000 }).toBe(n);
    await myTurn(page);
    for (let i = 0; i < count; i++) await page.keyboard.press('ArrowLeft');
    await expect.poll(async () => (await look(page))!.pulled).toBe(count);
    await page.keyboard.press('Space');
  };
  const phase = (name: string) =>
    expect.poll(async () => (await look(page))!.phase, { timeout: 15_000 }).toBe(name);
  await step(1, 3);
  await phase('think');
  await press(page, 'ok');
  await phase('raise');
  await press(page, 'hold');
  await step(3, 3);
  await step(5, 2);
  await phase('end');
  await press(page, 'next');
  await expect.poll(async () => (await look(page))!.left).toBe(15);
});

test('톱을 끌었다 놓으면 켜지고, 대패가 켜고 나면 다시 내 차례다', async ({ page }) => {
  await page.goto('./?test=1&try=saw');
  await myTurn(page);
  await press(page, 'skip');
  await expect.poll(async () => (await look(page))!.left).toBe(15);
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
