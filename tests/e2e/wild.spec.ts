/** M9-96: 숲의 주인 첫 판. 대나무를 당겨 물을 건너고, 세 장면이 저마다 바로 열린다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  act: number;
  part: string;
  me: { x: number; y: number };
  move: { mode: string };
  use: string | null;
  leaps: number;
  lord: { mode: string } | null;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('굵은 대나무를 당겼다 놓으면 물을 건너고 숲의 주인이 나온다', async ({ page }) => {
  await page.goto('./?test=1&try=wild');
  await expect.poll(async () => (await look(page))?.use ?? null).toBe('pull');
  await page.keyboard.down('KeyE');
  await expect.poll(async () => (await look(page))?.move.mode).toBe('hug');
  // 뒤로 당기며 1초를 버틴다
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(1100);
  await page.keyboard.up('KeyE');
  await page.keyboard.up('ArrowDown');
  await expect.poll(async () => (await look(page))?.leaps).toBe(1);
  await expect.poll(async () => (await look(page))?.move.mode).toBe('walk');
  const s = (await look(page))!;
  expect(s.me.y).toBeLessThan(1000);
  expect(s.lord).not.toBeNull();
});

test('셋째 장면에서는 멧돼지가 나를 보고 달아나고, 끝나면 세 장이 나란히 나온다', async ({
  page,
}) => {
  await page.goto('./?test=1&try=wild.2');
  await expect.poll(async () => (await look(page))?.act).toBe(2);
  await page.goto('./?test=1&try=wild.3');
  await expect.poll(async () => (await look(page))?.act).toBe(3);
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await look(page))?.lord?.mode, { timeout: 15_000 }).toBe('bolt');
  await page.keyboard.up('ArrowUp');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 60_000, best: 4, bowled: 9, from: 3 }),
  );
  const result = page.getByTestId('try-result');
  await expect(result).toContainText('한 번에 이어 난 수 4');
  await page.getByTestId('try-only-2').click();
  await expect.poll(async () => (await look(page))?.act).toBe(2);
});
