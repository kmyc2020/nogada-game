import { expect, test } from '@playwright/test';
import { gameState, setup, visit } from './helpers';

// 보따리 장사(M4-01): 고갯길에서 짐을 골라 솔재로 떠나고, 거기서 팔고, 돌아온다

test('G4 전에는 고갯길이 잠겨 있다', async ({ page }) => {
  await visit(page, 'place.road');
  await expect(page.getByTestId('place-locked')).toContainText("'상회 주인'");
  await expect(page.getByTestId('trip-go')).toHaveCount(0);
});

test('짐을 싣고 솔재로 가서 팔고 돌아온다', async ({ page }) => {
  await visit(page, 'place.road');
  await setup(page, {
    gradeId: 'grade.g4',
    money: 1000,
    inventory: [{ itemId: 'fish.mackerel', qty: 12, age: 0, quality: 0 }],
  });
  // 물건을 누르면 실을 수 있는 만큼 실린다. 수량은 고칠 수 있다
  await page.getByTestId('cargo-fish.mackerel').click();
  await expect(page.getByTestId('trip-load')).toContainText('12 /');
  await page.getByTestId('cargo-qty').fill('8');
  await expect(page.getByTestId('trip-load')).toContainText('8 /');
  await expect(page.getByTestId('cargo-known')).toContainText('아직 모릅니다');
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('toast')).toContainText('솔재에 도착했습니다');
  await expect(page.getByTestId('world')).toHaveAttribute('data-region', 'region.soljae');

  // 짐은 솔재로 왔고 나머지는 물빛나루 창고에 있다
  await visit(page, 'place.sol_road');
  await page.getByTestId('tab-depots').click();
  await expect(page.getByTestId('depot-region.mulbitnaru')).toContainText('4');

  // 솔재 장터에서 판다
  await visit(page, 'place.sol_market');
  await page.getByTestId('lot-fish.mackerel-0').click();
  await page.getByTestId('sell-confirm').click();
  await expect(page.getByTestId('say')).toContainText('8개');

  // 특산물을 산다
  await page.getByTestId('tab-buy').click();
  await page.getByTestId('buy-herb.pine_nut').click();
  await page.getByTestId('buy-qty').fill('2');
  await page.getByTestId('buy-confirm').click();
  await expect(page.getByTestId('say')).toContainText('잣 2개');

  // 솔재에는 막장이 있다
  await visit(page, 'place.sol_pit');
  await expect(page.getByTestId('mining-start')).toBeEnabled();

  await visit(page, 'place.sol_road');
  await page.getByTestId('cargo-herb.pine_nut').click();
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('world')).toHaveAttribute('data-region', 'region.mulbitnaru');
  // 다녀온 뒤에는 솔재 값을 안다
  await visit(page, 'place.road');
  await page.getByTestId('cargo-fish.mackerel').click();
  await expect(page.getByTestId('cargo-known')).toContainText('솔재에서');
  await page.getByTestId('tab-prices').click();
  await expect(page.getByTestId('compare-row-herb.pine_nut')).toContainText('오늘 값');
  const s = await gameState(page);
  expect(s.player.regionId).toBe('region.mulbitnaru');
  expect(s.inventory).toEqual([
    { itemId: 'fish.mackerel', qty: 4, age: 0, quality: 0 },
    { itemId: 'herb.pine_nut', qty: 2, age: 0, quality: 0 },
  ]);
});
