/** 처음 하는 놀이의 설명(engine/lesson.ts): 판이 멈추고, 알겠어요를 누르면 이어지고, 다시 하면 안 나온다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  phase: string;
  cast: string;
  teaching?: string;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('설명이 떠 있는 동안 판이 멈추고, 넘기면 다음 고비에서 또 알려 준다', async ({ page }) => {
  await page.goto('./?test=1&try=mishap');
  await expect.poll(async () => (await look(page))?.teaching ?? null).toBe('fish');
  // 그대로 흘렀으면 찌가 움직이고도 남을 시간
  await page.waitForTimeout(1800);
  expect((await look(page))!.cast).toBe('wait');
  await page.locator('.stage__canvas').click();
  await expect.poll(async () => (await look(page))!.teaching ?? null).toBeNull();
  await page.keyboard.down('Space');
  await expect
    .poll(async () => (await look(page))!.teaching ?? null, { timeout: 30_000 })
    .toBe('drag');
  await page.keyboard.up('Space');
  await page.waitForTimeout(800);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await look(page))!.teaching ?? null).toBeNull();
  expect((await look(page))!.phase).toBe('drag');
});
