/** M9-113: 낚싯바늘 첫 판. 바늘을 던져 줄이 나가고, 끝나면 한 장면만 다시 할 수 있다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  no: number;
  stage: string | null;
  bag: string[];
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('바늘로 하나 낚고, 결과에서 한 장면만 다시 한다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=rod.2');
  await expect.poll(async () => (await look(page))?.no).toBe(2);
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await look(page))!.stage).not.toBeNull();
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({
      ms: 60_000,
      bag: ['key', 'lid'],
      casts: 7,
      hats: 2,
      at: 4,
    }),
  );
  await expect(page.getByTestId('try-result')).toContainText('60초');
  await page.getByTestId('try-from-3').click();
  await expect.poll(async () => (await look(page))?.no).toBe(3);
});
