import { expect, test } from '@playwright/test';
import { gameState, setup, skipDays, visit } from './helpers';

// 뒤뜰(M9-30e): 밭 창의 한 탭에서 나무·짐승·벌통을 눌러 돌보고 한 번에 거둔다
test('나무를 심고 닭과 벌통을 들여, 며칠 뒤 한 번에 거둔다', async ({ page }) => {
  await visit(page, 'place.farm');
  await setup(page, { gradeId: 'grade.g3', money: 50_000, earned: 1500 });
  await page.getByTestId('tab-grove').click();
  await page.getByTestId('tree-0').click();
  await page.getByTestId('sapling-tree.plum').click();
  await page.getByTestId('grove-plant').click();
  await expect(page.getByTestId('say')).toContainText('매실나무를 심었어요');

  await page.getByTestId('pen-0').click();
  await page.getByTestId('grove-buy').click();
  await expect(page.getByTestId('say')).toContainText('뒤뜰에 왔어요');
  await page.getByTestId('grove-stroke').click();
  await expect(page.getByTestId('grove-stroke')).toBeDisabled();
  await page.getByTestId('grove-name').fill('달걀이');
  await page.getByTestId('grove-rename').click();
  await expect(page.getByTestId('pen-0')).toContainText('달걀이');

  await page.getByTestId('hive-0').click();
  await page.getByTestId('flower-flower.rape').click();
  await page.getByTestId('grove-hive-go').click();
  await expect(page.getByTestId('grove-gather')).toHaveCount(0);

  await skipDays(page, 7);
  await page.getByTestId('grove-gather').click();
  await expect(page.getByTestId('say')).toContainText('거뒀어요');
  const s = await gameState(page);
  const have = (id: string) =>
    s.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);
  expect(have('crop.green_plum')).toBe(8);
  expect(have('crop.hen_egg')).toBe(8);
  expect(have('crop.honey_rape')).toBe(4);
  await expect(page.getByTestId('grove-gather')).toHaveCount(0);

  // 되돌릴 수 없는 일은 두 번 눌러야 한다
  await page.getByTestId('tree-0').click();
  await page.getByTestId('grove-fell').click();
  expect((await gameState(page)).grove.trees[0]).not.toBeNull();
  await page.getByTestId('grove-fell').click();
  expect((await gameState(page)).grove.trees[0]).toBeNull();
});
