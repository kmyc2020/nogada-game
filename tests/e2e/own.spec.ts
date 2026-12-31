import { expect, test } from '@playwright/test';

test('맛보기: 맛을 섞어 요리를 짓고 이름을 붙이면 그 이름으로 남고, 먹으면 힘이 난다(M9-20a)', async ({
  page,
}) => {
  await page.goto('?try=own');
  await page.getByTestId('tab-own').click();
  for (const id of ['fish.goby', 'fish.goby', 'fish.mackerel'])
    await page.getByTestId(`own-ingredient-${id}`).click();
  await expect(page.getByTestId('own-pair')).toContainText('바다 내음');
  await page.getByTestId('own-start').click();
  await expect(page.getByTestId('play')).toBeVisible();
  await page.locator('.stage__canvas').click();
  await page.keyboard.press('Escape');
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('own-result')).toBeVisible();
  await page.getByTestId('own-name').fill('노을 국밥');
  await page.getByTestId('own-rename').click();
  await page.getByTestId('own-emoji-🥘').click();
  await expect(page.getByTestId('own-result')).toContainText('노을 국밥');
  await page.getByTestId('own-eat').click();
  await expect(page.getByTestId('own-0')).toContainText('노을 국밥');
  await page.getByTestId('tab-cook').click();
  await expect(page.getByTestId('todays-meal')).toContainText('노을 국밥');
});

test('맛보기: 고추 셋을 끓여 먹으면 몸이 바뀌어 마을을 걷고, 물을 마시면 돌아온다(M9-107)', async ({
  page,
}) => {
  await page.goto('?try=body&test=1');
  await page.getByTestId('tab-own').click();
  for (let i = 0; i < 3; i++) await page.getByTestId('own-ingredient-crop.chili').click();
  await page.getByTestId('own-start').click();
  await expect(page.getByTestId('play')).toBeVisible();
  await page.locator('.stage__canvas').click();
  await page.keyboard.press('Escape');
  await page.getByTestId('play-finish').click();
  await page.getByTestId('own-eat').click();
  await page.getByTestId('tab-cook').click();
  await expect(page.getByTestId('todays-body')).toContainText('불 뿜는 몸');
  const body = () => page.evaluate(() => window.__nogadaTest!.world.body());
  await page.getByTestId('place-close').click();
  await expect.poll(body).toMatchObject({ id: 'fire' });
  await page.evaluate(() => (location.hash = '#/at/place.kitchen'));
  await page.getByTestId('drink-water').click();
  await expect(page.getByTestId('todays-body')).toBeHidden();
  await page.getByTestId('place-close').click();
  await expect.poll(body).toBeNull();
});
