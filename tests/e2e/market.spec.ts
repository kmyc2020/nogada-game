import { expect, test } from '@playwright/test';
import { fishWithInjectedResult, gameState, setup, skipDays, sleepViaUi, visit } from './helpers';

test('잡은 고기를 수량을 골라 팔고, 예상 수입만큼 돈이 들어온다', async ({ page }) => {
  await fishWithInjectedResult(page, 6);
  await visit(page, 'place.market');

  const before = await gameState(page);
  const lot = before.inventory.reduce((a, b) => (b.qty > a.qty ? b : a));
  const tile = page.getByTestId(`lot-${lot.itemId}-0`);
  await expect(tile.locator('.tile__count')).toHaveText(String(lot.qty));
  await tile.click();
  if (lot.itemId.startsWith('fish.'))
    await expect(page.getByTestId('sell-panel')).toContainText('오늘 잡음 · 신선도 100%');

  // 고르면 처음부터 전부가 골라져 있다
  const qty = page.getByTestId('sell-qty');
  const preview = page.getByTestId('sell-preview');
  await expect(qty).toHaveValue(String(lot.qty));
  if (lot.qty > 1) {
    const all = await preview.textContent();
    await page.getByRole('button', { name: '하나 덜' }).click();
    await expect(qty).toHaveValue(String(lot.qty - 1));
    await expect(preview).not.toHaveText(all!);
    await page.getByTestId('sell-all').click();
    await expect(qty).toHaveValue(String(lot.qty));
  }
  await qty.fill('1');
  const expected = Number((await preview.textContent())!.replace(/[^0-9]/g, ''));
  await page.getByTestId('sell-confirm').click();

  await expect(page.getByTestId('say')).toContainText('1개');
  const after = await gameState(page);
  expect(after.player.money - before.player.money).toBe(expected);
  expect(after.today.earned).toBe(expected);
  const remaining = after.inventory.find((l) => l.itemId === lot.itemId && l.age === 0)?.qty ?? 0;
  expect(remaining).toBe(lot.qty - 1);
  await expect(page.getByTestId('status-money')).toContainText(String(after.player.money));
});

test('많이 팔면 그 물건이 시세판에 많이 풀림으로 표시된다', async ({ page }) => {
  await visit(page, 'place.market');
  await setup(page, { inventory: [{ itemId: 'fish.mackerel', qty: 8, age: 0, quality: 0 }] });
  await page.getByTestId('lot-fish.mackerel-0').click();
  await page.getByTestId('sell-confirm').click();
  await page.getByTestId('tab-price').click();
  await expect(page.getByTestId('price-fish.mackerel')).toContainText('많이 풀림');
  const after = await gameState(page);
  expect(after.market[after.player.regionId]!['fish.mackerel']!.pressure).toBe(8);
});

test('하루 지난 고기는 신선도가 떨어진 묶음으로 따로 보이고, 장날이 표시된다', async ({ page }) => {
  await fishWithInjectedResult(page, 2, (id) => id.startsWith('fish.'));
  await sleepViaUi(page);
  await expect(page.getByTestId('status-day')).toHaveText('2일차');
  await fishWithInjectedResult(page, 4);
  await visit(page, 'place.market');
  // 시드가 매번 달라 어종이 다르므로 실제 재고를 기준으로 확인한다(잡동사니는 신선도 없음)
  const fresh = (await gameState(page)).inventory.filter((l) => l.itemId.startsWith('fish.'));
  expect(fresh.some((l) => l.age === 1)).toBe(true);
  for (const lot of fresh) {
    await page.getByTestId(`lot-${lot.itemId}-${lot.age}`).click();
    await expect(page.getByTestId('sell-panel')).toContainText(
      lot.age === 0 ? '오늘 잡음 · 신선도 100%' : '1일 지남 · 신선도 90%',
    );
  }
  await expect(page.getByTestId('market-day')).toContainText('장날까지 3일');

  await skipDays(page, 3);
  await expect(page.getByTestId('status-day')).toHaveText('5일차');
  await expect(page.getByTestId('market-day')).toContainText('오늘은 장날');
  // 시세판: 물건마다 오늘 값과 7일 추이
  await page.getByTestId('tab-price').click();
  await expect(page.getByTestId('price-fish.mackerel').locator('svg')).toHaveCount(1);
});

test('팔 물건이 없으면 안내한다', async ({ page }) => {
  await visit(page, 'place.market');
  await expect(page.getByTestId('sell-empty')).toContainText('팔 물건이 없습니다');
});
