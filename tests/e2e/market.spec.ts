import { expect, test } from '@playwright/test';
import { fishWithInjectedResult, gameState, sleepViaUi } from './helpers';

test('잡은 고기를 수량을 골라 팔고, 예상 수입만큼 돈이 들어온다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  await fishWithInjectedResult(page, 6);
  await page.getByTestId('nav-market').click();
  await expect(page.getByTestId('screen-market')).toBeVisible();

  const before = await gameState(page);
  const lot = before.inventory.reduce((a, b) => (b.qty > a.qty ? b : a));
  const card = page.getByTestId(`lot-${lot.itemId}-0`);
  await expect(card).toContainText(`${lot.qty}개 있음`);
  if (lot.itemId.startsWith('fish.')) await expect(card).toContainText('오늘 잡음 · 신선도 100%');
  await card.getByTestId('sell-open').click();

  const qty = card.getByTestId('sell-qty');
  await expect(qty).toHaveValue(String(lot.qty));
  const previewAll = await card.getByTestId('sell-preview').textContent();
  if (lot.qty > 1) {
    await card.getByRole('button', { name: '하나 덜' }).click();
    await expect(qty).toHaveValue(String(lot.qty - 1));
    await expect(card.getByTestId('sell-preview')).not.toHaveText(previewAll!);
    await card.getByRole('button', { name: '전부' }).click();
    await expect(qty).toHaveValue(String(lot.qty));
  }
  await qty.fill('1');
  const preview = (await card.getByTestId('sell-preview').textContent())!;
  const expected = Number(preview.replace(/[^0-9]/g, ''));
  await card.getByTestId('sell-confirm').click();

  await expect(page.getByTestId('market-notice')).toContainText('1개를 팔아');
  const after = await gameState(page);
  expect(after.player.money - before.player.money).toBe(expected);
  expect(after.today.earned).toBe(expected);
  const remaining = after.inventory.find((l) => l.itemId === lot.itemId && l.age === 0)?.qty ?? 0;
  expect(remaining).toBe(lot.qty - 1);
  await expect(page.getByTestId('status-money')).toContainText(String(after.player.money));
});

test('많이 팔면 그 물건이 시세판에 많이 풀림으로 표시된다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  await fishWithInjectedResult(page, 6);
  await page.getByTestId('nav-market').click();
  const s = await gameState(page);
  const lot = s.inventory.reduce((a, b) => (b.qty > a.qty ? b : a));
  test.skip(lot.qty < 2, '같은 물건이 2개 이상일 때');
  const card = page.getByTestId(`lot-${lot.itemId}-0`);
  // 2개 이상 팔아야 표시 기준(5%)을 넘는다(개당 값 하락 자체는 코어 단위 테스트가 확인)
  await card.getByTestId('sell-open').click();
  await card.getByTestId('sell-qty').fill(String(lot.qty));
  await card.getByTestId('sell-confirm').click();
  await expect(page.getByTestId(`price-${lot.itemId}`)).toContainText('많이 풀림');
  const after = await gameState(page);
  expect(after.market[after.player.regionId]![lot.itemId]!.pressure).toBe(lot.qty);
});

test('하루 지난 고기는 신선도가 떨어진 묶음으로 따로 보이고, 장날이 표시된다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  const isFish = (id: string) => id.startsWith('fish.');
  await fishWithInjectedResult(page, 2, isFish);
  await sleepViaUi(page);
  await expect(page.getByTestId('status-day')).toHaveText('2일차');
  await fishWithInjectedResult(page, 4);
  await page.getByTestId('nav-market').click();
  // 시드가 매번 달라 어종이 다르므로 실제 재고를 기준으로 확인한다(잡동사니는 신선도 없음)
  const s = await gameState(page);
  const fresh = s.inventory.filter((l) => l.itemId.startsWith('fish.'));
  expect(fresh.some((l) => l.age === 1)).toBe(true);
  for (const lot of fresh) {
    await expect(page.getByTestId(`lot-${lot.itemId}-${lot.age}`)).toContainText(
      lot.age === 0 ? '오늘 잡음 · 신선도 100%' : '1일 지남 · 신선도 90%',
    );
  }
  await expect(page.getByTestId('market-day')).toContainText('다음 장날까지 3일');

  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) window.__nogadaTest!.dispatch({ type: 'day/sleep' });
  });
  await expect(page.getByTestId('status-day')).toHaveText('5일차');
  await expect(page.getByTestId('market-day')).toContainText('오늘은 장날');
  // 시세판: 물건마다 오늘 값과 어제 대비, 7일 추이
  const row = page.getByTestId('price-fish.mackerel');
  await expect(row).toContainText('냥');
  await expect(row.locator('svg.spark')).toHaveCount(1);
});

test('팔 물건이 없으면 안내한다', async ({ page }) => {
  await page.goto('./?test=1#/market');
  await expect(page.getByTestId('sell-list')).toContainText('팔 물건이 없습니다');
  await expect(page.getByTestId('price-board')).toBeVisible();
});
