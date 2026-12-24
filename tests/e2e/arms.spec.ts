import { expect, test, type Page } from '@playwright/test';

/** 싸움을 열고 막기를 한 번 누른 뒤 그만둔다 */
async function spar(page: Page) {
  await page.getByTestId('try-fight').click();
  await expect(page.locator('.stage__canvas')).toBeVisible();
  await page.waitForTimeout(500);
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyQ');
  await page.keyboard.press('Escape');
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('try-fight')).toBeVisible();
}

test('맛보기: 방패를 들고, 갈래를 고르고 싸운다(M9-20b)', async ({ page }) => {
  await page.goto('?try=shield');
  await spar(page);
  await page.goto('?try=path.bow_volley');
  await spar(page);
});

test('대장간: 방패를 벗고 들고, 갈래를 고르고, 전설 둘의 힘을 합쳤다 나눈다(M9-20b)', async ({
  page,
}) => {
  await page.goto('?try=arms');
  await page.getByTestId('tab-slot.shield').click();
  await page.getByTestId('tool-tool.shield.wood').click();
  await page.getByTestId('tool-equip').click();
  await page.getByTestId('tool-unequip').click();
  await expect(page.getByTestId('tool-unequip')).toBeHidden();

  await page.getByTestId('tab-slot.weapon').click();
  const paths = page.getByTestId('paths');
  const pick = paths.locator('[data-testid^="pick-"]').first();
  await pick.click();
  await expect(pick).toBeDisabled();

  await page.getByTestId('fuse').locator('[data-testid^="fuse-"]').first().click();
  await expect(page.getByTestId('fused')).toBeVisible();
  await page.getByTestId('fuse-split').click();
  await expect(page.getByTestId('fused')).toBeHidden();
});

test('일옷: 도구점에서 한 벌을 맞추고, 거울 앞에서 갈아입는다(M9-20b)', async ({ page }) => {
  await page.goto('?try=wear');
  await page.getByTestId('tab-wear').click();
  for (const part of ['hat', 'top', 'feet'])
    await page.getByTestId(`buy-wear.miner-${part}`).click();
  await expect(page.getByTestId('say')).toContainText('한 벌을 다 갖췄어요');
  await expect(page.getByTestId('put-wear.miner')).toBeDisabled();
  await page.getByTestId('put-wear.fisher').click();
  await expect(page.getByTestId('put-wear.miner')).toBeEnabled();
  // 광맥에 들어서면 저절로 갈아입는다
  await page.evaluate(() => (location.hash = '#/at/place.mine_shallow'));
  await expect(page.getByTestId('say')).toContainText('광부 옷');
});
