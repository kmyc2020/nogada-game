/** M9-76d: 처음 쓰러지면 등불을 들고 업혀 내려와 저녁 주막에서 깨고, 얻은 것은 보따리로 남는다 */
import { expect, test } from '@playwright/test';
import { gameState, waitForMinigame } from './helpers';

test('쓰러지면 업혀 내려와 주막에서 깨고 벽 지도에 보따리가 뜬다', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('./?test=1&how=0&try=fell');
  await waitForMinigame(page, 'field.walk');
  // 맛보기는 한 대만 맞으면 쓰러지는 몸이다
  interface Look {
    me: { x: number; y: number };
    foes: { x: number; y: number; mode: string }[];
  }
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const;
  await expect
    .poll(
      async () => {
        const at = await page.evaluate(() => ({
          id: window.__nogadaTest!.minigame.active(),
          look: window.__nogadaTest!.minigame.inspect(),
        }));
        const look = at.look as unknown as Look | null;
        if (at.id === 'field.walk' && look) {
          const { me } = look;
          const near = look.foes
            .filter((f) => f.mode !== 'gone')
            .sort(
              (a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y),
            )[0];
          const want = near && [
            near.x < me.x - 10,
            near.x > me.x + 10,
            near.y < me.y - 10,
            near.y > me.y + 10,
          ];
          for (const [i, k] of keys.entries())
            await (want?.[i] ? page.keyboard.down(k) : page.keyboard.up(k));
        }
        return at.id;
      },
      { timeout: 40_000, intervals: [60] },
    )
    .toBe('lantern');
  for (const k of keys) await page.keyboard.up(k);

  await page.evaluate(() => window.__nogadaTest!.minigame.finish());
  await expect(page.getByTestId('fell-say')).toContainText('보따리');
  await page.getByTestId('fell-close').click();
  const s = await gameState(page);
  expect(s.fields.out).toBeNull();
  expect(s.fields.bundles).toHaveLength(1);
  expect(s.clock.hour).toBe(17);
  await expect(page.getByText('쓰러져서 저녁에 깼어요')).toBeVisible();
});

test('벽 지도가 걸린 주막에서 두고 온 보따리를 본다', async ({ page }) => {
  await page.goto('./?test=1&try=fell.inn');
  await page.getByTestId('wall-map').locator('summary').click();
  await expect(page.getByTestId('bundle-maps')).toContainText('도라지 3');
});
