/** M9-107: 먹으면 바뀌는 몸 첫 판. 솥에 셋을 던지면 몸이 바뀌고, 구르면 그 몸의 짓이 나오고, 끝내면 결과가 뜬다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  body: string | null;
  pup: string | null;
  move: { bounces: number } | null;
  pot: { put: string[]; stage: string } | null;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('솥에 셋을 던지면 몸이 바뀌고, 구르면 공이 되고, 끝내면 입어 본 몸이 나온다', async ({
  page,
}) => {
  await page.goto('./?test=1&how=0&try=eat');
  await expect.poll(async () => (await look(page))?.pot?.stage ?? null).toBe('pick');
  // 던진 것이 날아가는 동안에는 셋까지만 받는다. 바뀔 때까지 누른다
  await expect
    .poll(
      async () => {
        await page.keyboard.press('Digit2');
        return (await look(page))!.body;
      },
      { timeout: 15_000 },
    )
    .toBe('dough');
  await expect.poll(async () => (await look(page))!.pup).toBe('dough');
  await expect
    .poll(
      async () => {
        await page.keyboard.press('ShiftLeft');
        return (await look(page))!.move !== null;
      },
      { intervals: [60] },
    )
    .toBe(true);
  const canvas = page.locator('canvas').first();
  const box = (await canvas.boundingBox())!;
  const view = (await page.evaluate(
    () => (window.__nogadaTest!.minigame.inspect() as { view: { width: number } }).view,
  )) as { width: number };
  const k = box.width / view.width;
  await canvas.click({ position: { x: box.width - 54 * k, y: 30 * k } });
  await expect(page.getByText('끓인 솥 1')).toBeVisible();
});
