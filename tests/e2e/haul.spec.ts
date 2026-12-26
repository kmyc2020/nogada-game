/** M9-84: 마을의 수레 터. 창고 물건을 싣고 다른 고장에 닿으면, 닿은 곳의 창에서 결과를 본다 */
import { expect, test } from '@playwright/test';
import { gameState, openGame, visit, waitForMinigame } from './helpers';

test('수레로 솔재에 닿으면 돈이 들어오고 그곳 수레 터에서 결과가 나온다', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g6';
    s.inventory = [{ itemId: 'fish.mackerel', qty: 40, age: 0, quality: 0 }];
    api.replaceState(s);
  });
  const before = await gameState(page);
  await visit(page, 'place.cart');
  await page.getByTestId('cart-to-1').click();

  // 싣다가 그만두면 아무 일도 없다
  await page.getByTestId('cart-go').click();
  await waitForMinigame(page, 'cart');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish());
  await expect(page.getByTestId('play')).toBeHidden();
  expect((await gameState(page)).clock).toEqual(before.clock);

  await page.getByTestId('cart-go').click();
  await waitForMinigame(page, 'cart');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({
      ms: 60_000,
      earned: [1, null, null],
      spilled: 0,
      regained: 0,
      lost: 1,
      done: true,
      loaded: 4,
      kept: [0, 1, 3],
      sacks: 1,
    }),
  );
  await expect(page.getByTestId('cart-result')).toBeVisible();
  await expect(page.locator('[data-place="place.sol_cart"]')).toBeVisible();
  const after = await gameState(page);
  expect(after.player.regionId).toBe('region.soljae');
  expect(after.player.money).toBeGreaterThan(before.player.money);
  await page.getByTestId('cart-ok').click();
  // 실을 것이 없으면 떠나지 못한다
  await expect(page.getByTestId('cart-go')).toBeDisabled();
});
