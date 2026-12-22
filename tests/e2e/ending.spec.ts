/** M6-05·M6-06: 큰장을 짓고 엔딩 잔치를 본 뒤 이어서 논다. 도감에는 손에 넣은 것이 남는다 */
import { expect, test } from '@playwright/test';
import { e2eData } from './gameData';
import { gameState, openPanel, setup, skipDays, visit } from './helpers';

const grand = e2eData.works.projects.find((p) => p.finale)!;

test('큰장을 다 지으면 잔치가 열리고, 본 뒤에는 새로고침해도 이어서 논다', async ({ page }) => {
  await visit(page, 'place.home');
  await setup(page, {
    gradeId: 'grade.g6',
    money: 400_000,
    inventory: [
      { itemId: 'ware.nails', qty: 10, age: 0, quality: 2 },
      { itemId: 'gem.ruby', qty: 20, age: 0, quality: 0 },
      { itemId: 'gem.pearl', qty: 5, age: 0, quality: 0 },
      { itemId: 'loot.dragon', qty: 1, age: 0, quality: 0 },
    ],
  });
  await visit(page, 'place.grand');
  await page.getByTestId('fund').click();
  for (let i = 0; i < grand.needs.length; i++) await page.getByTestId(`deliver-${i}`).click();
  await expect(page.getByTestId('project-building')).toBeVisible();
  await expect(page.getByTestId('ending')).toHaveCount(0);

  await skipDays(page, grand.days);
  await visit(page, 'place.home');
  await visit(page, 'place.grand');
  await expect(page.getByTestId('ending-line')).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByTestId('ending-next').click();
  await expect(page.getByTestId('ending-stats')).toContainText(`${1 + grand.days}일`);
  await page.getByTestId('ending-next').click();
  await expect(page.getByTestId('ending')).toHaveCount(0);

  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await visit(page, 'place.grand');
  await expect(page.getByTestId('project-done')).toBeVisible();
  await expect(page.getByTestId('ending')).toHaveCount(0);
  await page.getByTestId('ending-again').click();
  await expect(page.getByTestId('ending')).toBeVisible();
  expect((await gameState(page)).flags['ending.seen']).toBe(true);
});

test('도감에는 손에 넣은 물건이 그림으로 보이고, 모르는 것은 얻을 곳을 알려 준다', async ({
  page,
}) => {
  await visit(page, 'place.home');
  await setup(page, { inventory: [{ itemId: 'fish.goby', qty: 1, age: 0, quality: 0 }] });
  await openPanel(page, 'book');
  await expect(page.getByTestId('net-worth')).toBeVisible();
  await page.getByTestId('tab-items').click();
  await expect(page.getByTestId('found-fish.goby')).toContainText('망둥어');
  await page.getByTestId('found-gem.pearl').click();
  await expect(page.getByTestId('collection-item')).toContainText('해녀 바위');
});
