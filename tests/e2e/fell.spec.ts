/** M9-76d: 처음 쓰러지면 등불을 들고 업혀 내려와 저녁 주막에서 깨고, 얻은 것은 보따리로 남는다 */
import { expect, test } from '@playwright/test';
import { FIELD, fieldView, tapGround } from './fieldDriver';
import { gameState, waitForMinigame } from './helpers';

test('쓰러지면 업혀 내려와 주막에서 깨고 벽 지도에 보따리가 뜬다', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('./?test=1&how=0&try=fell');
  await waitForMinigame(page, FIELD);
  // 맛보기는 한 대만 맞으면 쓰러지는 몸이다. 가장 가까운 적에게 길을 찾아 걸어가고, 싸움이 붙으면 가만히 서서 맞는다.
  // 방향키로 곧장 쫓으면 나무에 걸리고, 느린 기계에서는 적 앞을 오락가락하며 끝없이 비킨다
  let was = { x: NaN, y: NaN };
  await expect
    .poll(
      async () => {
        const id = await page.evaluate(() => window.__nogadaTest!.minigame.active());
        if (id !== FIELD) return id;
        const look = await fieldView(page);
        if (look?.phase !== 'walk') return id;
        const { me } = look;
        const far = (f: { x: number; y: number }) => Math.hypot(f.x - me.x, f.y - me.y);
        const near = look.foes.filter((f) => f.mode !== 'gone').sort((x, y) => far(x) - far(y))[0];
        if (near && Math.hypot(me.x - was.x, me.y - was.y) <= 2) await tapGround(page, near);
        was = me;
        return id;
      },
      { timeout: 40_000, intervals: [300] },
    )
    .toBe('lantern');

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
