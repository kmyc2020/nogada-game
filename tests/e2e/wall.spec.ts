/** M9-91: 곶감 서리 첫 판. 저장 없이 바로 열리고, 목말을 타고 한 줄을 따고, 이어지는 판도 바로 열린다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  part: string;
  step: string;
  ride?: { x: number; tilt: number; got: number; spot: number };
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('어깨를 대면 돌쇠가 올라타고, 기우는 쪽으로 걸어 첫 줄을 딴다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=wall');
  await expect.poll(async () => (await look(page))?.part).toBe('ride');
  // 말은 눌러서 넘기고, 고르기에서는 어깨를 댄다
  await expect
    .poll(
      async () => {
        const s = (await look(page))!;
        if (s.step === 'talk') await page.keyboard.press('Space');
        if (s.step === 'ask') await page.keyboard.press('Digit1');
        return s.step;
      },
      { timeout: 15_000 },
    )
    .toBe('ride');
  let held = '';
  await expect
    .poll(
      async () => {
        const { ride } = (await look(page))!;
        if (!ride) return -1;
        // 줄 밑까지 걷고, 거기서는 기울기가 커질 때만 따라 걷는다
        const off = ride.spot - ride.x;
        const want = Math.abs(off) > 12 ? (off > 0 ? 'ArrowRight' : 'ArrowLeft') : '';
        if (want !== held) {
          if (held) await page.keyboard.up(held);
          if (want) await page.keyboard.down(want);
          held = want;
        }
        return ride.got;
      },
      { timeout: 30_000, intervals: [60] },
    )
    .toBeGreaterThan(0);
});

test('골목과 장독은 바로 열리고, 끝나면 딴 줄과 한 번 더가 나온다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=wall.3');
  await expect.poll(async () => (await look(page))?.part).toBe('yard');
  await page.goto('./?test=1&how=0&try=wall.2');
  await expect.poll(async () => (await look(page))?.part).toBe('alley');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 200_000, got: 6, left: 4, most: 21 }),
  );
  const result = page.getByTestId('try-result');
  await expect(result).toContainText('곶감 4줄');
  await expect(result).toContainText('6줄');
  await page.getByTestId('try-again').click();
  await expect.poll(async () => (await look(page))?.part).toBe('ride');
});
