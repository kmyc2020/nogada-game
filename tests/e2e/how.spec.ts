/** 처음 하는 놀이의 설명(engine/lesson.ts): 판이 멈추고, 넘겨 보고, 멈춤 창에서 다시 본다 */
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
  // 두 장이다: 다음, 이전, 다음, 알겠어요
  for (const key of ['Space', 'ArrowLeft', 'Space']) {
    await page.keyboard.press(key);
    expect((await look(page))!.teaching).toBe('drag');
    await page.waitForTimeout(300);
  }
  await page.keyboard.press('Space');
  await expect.poll(async () => (await look(page))!.teaching ?? null).toBeNull();
  expect((await look(page))!.phase).toBe('drag');
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-how').click();
  await expect.poll(async () => (await look(page))!.teaching ?? null).toBe('drag');
});

test('놀이를 열자마자 설명이 먼저 나온다', async ({ page }) => {
  await page.goto('./?test=1&try=together');
  await expect.poll(async () => (await look(page))?.teaching ?? null).toBe('start');
});
