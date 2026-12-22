import { expect, test } from '@playwright/test';
import { gameState, setup, standIn, visit } from './helpers';

// 먼물섬(M6-03): 이무기를 이기면 배가 뜨고, 섬에서 낚시·장사를 하고 돌아온다

test('이무기를 이기기 전에는 배가 뜨지 않는다', async ({ page }) => {
  await visit(page, 'place.ferry');
  await setup(page, { gradeId: 'grade.g5' });
  await expect(page.getByTestId('place-locked')).toContainText('여울 이무기');
});

test('배를 타고 섬에 갔다가 돌아온다', async ({ page }) => {
  await visit(page, 'place.ferry');
  await setup(page, {
    money: 5000,
    inventory: [{ itemId: 'crop.radish', qty: 10, age: 0, quality: 0 }],
  });
  await standIn(page, 'region.mulbitnaru');
  // 뱃길에는 섬만, 고갯길에는 솔재만 보인다
  await expect(page.getByTestId('trip-to-region.meonmul')).toBeVisible();
  await expect(page.getByTestId('trip-to-region.soljae')).toHaveCount(0);
  await page.getByTestId('cargo-crop.radish').click();
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('toast')).toContainText('먼물섬에 도착했습니다');
  await expect(page.getByTestId('world')).toHaveAttribute('data-region', 'region.meonmul');

  // 채소는 섬에서 비싸다. 낚시 자리도 있다
  await visit(page, 'place.isl_market');
  await page.getByTestId('lot-crop.radish-0').click();
  await page.getByTestId('sell-confirm').click();
  await expect(page.getByTestId('say')).toContainText('10개');
  await visit(page, 'place.isl_rock');
  await expect(page.getByTestId('fishing-start')).toBeEnabled();
  // 먼바다는 등대를 지은 뒤
  await visit(page, 'place.isl_offshore');
  await expect(page.getByTestId('place-locked')).toContainText('먼바다 등대');

  await visit(page, 'place.isl_dock');
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('world')).toHaveAttribute('data-region', 'region.mulbitnaru');
  // 떠났던 뱃나루에 내린다
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.world.position()?.near))
    .toBe('place.ferry');
  expect((await gameState(page)).visits['region.meonmul']).toBeTruthy();
});
