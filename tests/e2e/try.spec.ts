import { expect, test } from '@playwright/test';
import { gameState, openPanel, setup } from './helpers';

test('맛보기 대숲: 메뉴에서 열고, 숲에서 나오면 결과가 뜨고, 하던 저장은 그대로다', async ({
  page,
}) => {
  await openPanel(page, 'lab');
  await setup(page, { money: 12_345 });
  await page.evaluate(() => window.__nogadaTest!.flush());
  const saved = await page.evaluate(() => JSON.stringify({ ...localStorage }));

  await page.getByTestId('lab-try-field').click();
  await expect(page.getByTestId('minigame-stage').locator('canvas')).toBeVisible();
  // 아래로 걸어 나가면 끝난다
  await page.keyboard.down('ArrowDown');
  await expect(page.getByTestId('try-result')).toBeVisible();
  await page.keyboard.up('ArrowDown');
  // 창이 판 밑에 깔리지 않고 눌린다
  await page.getByTestId('try-again').click();
  await expect(page.getByTestId('try-result')).toBeHidden();
  await expect(page.getByTestId('minigame-stage').locator('canvas')).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).toBe(saved);

  await page.keyboard.down('ArrowDown');
  await page.getByTestId('try-back').click();
  await page.goto('./?test=1');
  await page.waitForFunction(() => !!window.__nogadaTest);
  expect((await gameState(page)).player.money).toBe(12_345);
});

test('맛보기: 펫을 고르면 그 펫이 거드는 판이 열린다(M8-08e)', async ({ page }) => {
  for (const id of ['pet.pony', 'pet.otter', 'pet.mole', 'pet.goat', 'pet.cat']) {
    await page.goto('?try=pal');
    await page.getByTestId(id).click();
    await expect(page.locator('canvas')).toBeVisible();
  }
});
