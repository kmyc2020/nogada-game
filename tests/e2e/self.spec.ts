/** M9-87: 세 번 진화하는 나 첫 판. 장면이 이어지고, 끝나면 대숲만 다시 할 수 있다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  part: string;
  me: { x: number; y: number };
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('처음의 대숲을 거닐고, 결과에서 대숲만 다시 한다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=self');
  await expect.poll(async () => (await look(page))?.part).toBe('first');
  const from = (await look(page))!.me.x;
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await look(page))!.me.x).toBeGreaterThan(from + 15);
  await page.keyboard.up('KeyD');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 60_000, kills: 90, cuts: 40, most: 11 }),
  );
  await expect(page.getByTestId('try-result')).toContainText('90마리');
  await page.getByTestId('try-grove').click();
  await expect.poll(async () => (await look(page))?.part).toBe('last');
});
