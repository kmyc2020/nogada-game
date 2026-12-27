/** M9-82: 톱질·값 싸움이 마을에 들어간 것. 대패에게 걸어가 겨루고, 이기면 공방이 열리고, 배운 재주로 숲의 나무를 넘긴다 */
import { expect, test, type Page } from '@playwright/test';

const look = (page: Page) =>
  page.evaluate(() => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown) as Promise<{
    phase?: string;
    pulled?: number;
    felled?: { landed: boolean }[];
  } | null>;
const locked = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.getState().stats['rivals.daepae'] ?? 0);

test('첫날 대패와 겨루고, 그만두면 마을로 돌아온다. 이기면 공방이 열린다', async ({ page }) => {
  await page.goto('./?test=1&try=rival');
  await page.getByTestId('rival-go').click({ timeout: 20_000 });
  // 배우는 나무부터 시작한다
  await expect.poll(async () => (await look(page))?.phase ?? null, { timeout: 15_000 }).toBe('me');
  await page.getByRole('button', { name: /일시정지/ }).click();
  await page.getByRole('button', { name: /지금 끝내기/ }).click();
  await expect(page.getByTestId('world')).toBeVisible();
  expect(await locked(page)).toBe(0);
  // 이기면 건조대와 칼을 받고, 등급 없이도 그길로 대숲 창이 열린다
  await page.goto('./?test=1&try=rival');
  await page.getByTestId('rival-go').click({ timeout: 20_000 });
  await expect.poll(async () => (await look(page))?.phase ?? null, { timeout: 15_000 }).toBe('me');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: 1, lost: 0 }));
  await expect(page.getByTestId('rival-gifts')).toBeVisible();
  expect(await locked(page)).toBe(1);
  await page.getByTestId('rival-use').click();
  await expect(page.getByTestId('place-close')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('place-locked')).toHaveCount(0);
});

test('배운 재주: 나무 앞에서 공격하면 나무가 넘어간다', async ({ page }) => {
  await page.goto('./?test=1&try=field.fell');
  await expect
    .poll(async () => (await look(page))?.phase ?? null, { timeout: 15_000 })
    .toBe('walk');
  // 곁에 떨어진 것이 있으면 그것부터 줍는다
  await expect(async () => {
    await page.keyboard.press('Space');
    await expect
      .poll(async () => (await look(page))?.felled?.[0]?.landed, { timeout: 1500 })
      .toBe(true);
  }).toPass({ timeout: 15_000 });
});
