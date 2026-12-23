/** M8-08d: 이정표 돌에서 문을 고르면 그 돌문 앞에 선다 */
import { expect, test } from '@playwright/test';
import { readyToExplore } from './exploreDriver';
import { FIELD, fieldView } from './fieldDriver';
import { gameState, setup, visit, waitForMinigame } from './helpers';

test('이정표 돌에서 멧돼지 문을 고르면 삯을 내고 그 문 앞에 선다', async ({ page }) => {
  await readyToExplore(page);
  await setup(page, { money: 500 });
  await visit(page, 'place.waystone');
  await expect(page.getByTestId('waystone-none')).toBeVisible();
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.fields.doors['door.boar'] = 0;
    api.replaceState(s);
  });
  await page.getByTestId('warp-door.boar').click();
  await waitForMinigame(page, FIELD);
  const { me } = await fieldView(page);
  expect(Math.hypot(me.x - 172, me.y - 676)).toBeLessThan(40);
  const { player } = await gameState(page);
  expect(player.money).toBe(400);
});
