import { expect, test } from '@playwright/test';
import { gameState, setup, visit } from './helpers';

// 요리(M8-02b): 재료 셋을 끓여 만들고, 먹으면 그날 힘이 난다

const stock = [
  { itemId: 'fish.goby', age: 0, quality: 0, qty: 6 },
  { itemId: 'sea.abalone', age: 0, quality: 0, qty: 3 },
];

test('재료 셋을 골라 불을 보면 새 음식이 나오고, 먹으면 하루 효과가 붙는다', async ({ page }) => {
  await visit(page, 'place.kitchen');
  await setup(page, { earned: 2000, inventory: stock });
  const goby = page.getByTestId('ingredient-fish.goby');
  await goby.click();
  await goby.click();
  // 잘못 넣은 재료는 솥에서 뺀다
  await page.getByTestId('pot-1').click();
  await expect(page.getByTestId('cook-start')).toHaveCount(0);
  await goby.click();
  await goby.click();
  await expect(page.getByTestId('cook-auto')).toHaveCount(0);
  await page.getByTestId('cook-start').click();
  await page.waitForFunction(() => window.__nogadaTest!.minigame.active() === 'cooking');
  // 실제로 눌러 불을 한 번 키운다
  const stage = page.locator('canvas').last();
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect
    .poll(() =>
      page.evaluate(() => (window.__nogadaTest!.minigame.inspect() as { heat: number }).heat),
    )
    .toBeGreaterThan(0.3);
  await page.mouse.up();
  await page.evaluate(() => window.__nogadaTest!.minigame.finish(undefined));
  await expect(page.getByTestId('cook-dish')).toContainText('소박한 생선구이');
  await page.getByTestId('cook-eat').click();
  await expect(page.getByTestId('todays-meal')).toContainText('소박한 생선구이');
  const s = await gameState(page);
  expect(s.kitchen.meal).toEqual({ day: s.clock.day, itemId: 'meal.grilled_fish', tier: 0 });
  expect(s.inventory.find((l) => l.itemId === 'fish.goby')?.qty).toBe(3);

  // 만들어 본 음식은 알아서 끓일 수 있고, 배부른 날에는 싸 둔다
  for (let i = 0; i < 3; i++) await goby.click();
  await page.getByTestId('cook-auto').click();
  await expect(page.getByTestId('cook-eat')).toHaveCount(0);
  await page.getByTestId('cook-keep').click();
  await page.getByTestId('meal-meal.grilled_fish').click();
  await expect(page.getByTestId('meal-eat')).toBeDisabled();
  await page.getByTestId('tab-book').click();
  await expect(page.getByTestId('dish-meal.grilled_fish')).toContainText('생선구이');
});

test('비싼 재료를 넣으면 높은 등급이 된다', async ({ page }) => {
  await visit(page, 'place.kitchen');
  await setup(page, { earned: 2000, inventory: stock });
  for (let i = 0; i < 3; i++) await page.getByTestId('ingredient-sea.abalone').click();
  await expect(page.getByTestId('pot-preview')).toContainText('귀한');
});

test('돈을 조금 벌기 전에는 부뚜막이 잠겨 있다', async ({ page }) => {
  await visit(page, 'place.kitchen');
  await expect(page.getByTestId('place-locked')).toBeVisible();
});
