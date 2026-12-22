import { expect, test } from '@playwright/test';
import { gameState } from './helpers';

// 보따리 장사(M4-01): 짐을 골라 솔재로 떠나고, 거기서 팔고, 돌아온다

test('G4 전에는 길 떠나기 입구가 없고, 주소로 열어도 잠겨 있다', async ({ page }) => {
  await page.goto('./?test=1#/town');
  await expect(page.getByTestId('screen-town')).toBeVisible();
  await expect(page.getByTestId('trade-link')).toHaveCount(0);
  await page.goto('./?test=1#/trade');
  await expect(page.getByTestId('trade-locked')).toBeVisible();
});

test('짐을 싣고 솔재로 가서 팔고 돌아온다', async ({ page }) => {
  await page.goto('./?test=1#/town');
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g4';
    s.player.money = 1000;
    s.inventory = [{ itemId: 'fish.mackerel', qty: 12, age: 0, quality: 0 }];
    api.replaceState(s);
  });
  await page.getByTestId('trade-link').click();
  const row = page.getByTestId('cargo-fish.mackerel');
  await row.getByTestId('cargo-qty').fill('8');
  await expect(page.getByTestId('trip-load')).toContainText('8 /');
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('trade-notice')).toContainText('솔재에 도착했습니다');
  await expect(page.getByTestId('status-region')).toContainText('솔재');
  await expect(page.getByTestId('depot-region.mulbitnaru')).toContainText('4개');

  // 솔재 장터에서 판다
  await page.getByTestId('nav-market').click();
  await expect(page.getByTestId('screen-market')).toContainText('솔재 장터');
  await page.getByTestId('lot-fish.mackerel-0').getByTestId('sell-open').click();
  await page.getByTestId('sell-confirm').click();
  await expect(page.getByTestId('market-notice')).toContainText('8개를 팔아');

  // 의뢰는 물빛나루에서만
  await page.getByTestId('nav-town').click();
  await expect(page.getByTestId('quest-away')).toBeVisible();

  await page.getByTestId('trade-link').click();
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('status-region')).toHaveCount(0);
  const s = await gameState(page);
  expect(s.player.regionId).toBe('region.mulbitnaru');
  expect(s.inventory).toEqual([{ itemId: 'fish.mackerel', qty: 4, age: 0, quality: 0 }]);
});
