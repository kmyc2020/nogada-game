import { expect, test } from '@playwright/test';
import { e2eData } from './gameData';
import { backToVillage, gameState, openGame, setup, visit, waitForMinigame } from './helpers';

test('원님 자리에 앉아 판결하고 마을 일을 정한다(M9-40h)', async ({ page }) => {
  await openGame(page);
  await setup(page, { day: 10, gradeId: 'grade.g3', reputation: 30 });
  await visit(page, 'place.hall');
  await page.getByTestId('tab-court').click();
  await page.getByTestId('court-go').click();
  await waitForMinigame(page, 'court');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ verdict: { blame: 1, way: 2 } }),
  );
  await expect(page.getByTestId('court-count')).toContainText('1/24');
  await expect(page.getByTestId('court-rest')).toBeVisible();
  await page.getByTestId('rule.play-beach').click();
  expect((await gameState(page)).court).toMatchObject({
    cases: { 'suit.hen': { way: 2, right: true } },
    rules: { 'rule.play': 'beach' },
  });
});

test('철이 바뀌면 둘 가운데 하나를 고르고 마을에 선다(M9-40h)', async ({ page }) => {
  await openGame(page);
  await setup(page, { day: e2eData.game.calendar.seasonLength + 1 });
  await visit(page, 'place.hall');
  await page.getByTestId('tab-court').click();
  await page.getByTestId('pick-1').click();
  await expect(page.getByTestId('court-pick')).toHaveCount(0);
  const [first] = e2eData.court.picks;
  expect((await gameState(page)).court.picks[first!.id]).toMatchObject({ to: 1 });
  await backToVillage(page);
  await expect(page.getByTestId('place-hall')).toHaveCount(0);
});
