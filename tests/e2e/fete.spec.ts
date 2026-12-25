import { expect, test } from '@playwright/test';
import { birthdayText } from '../../src/ui/feteText';
import { e2eData } from './gameData';
import { gameState, openGame, setup, visit, waitForMinigame } from './helpers';

const { fete, game } = e2eData;
const dayOf = (at: { season: string; day: number }) =>
  game.calendar.seasons.findIndex((s) => s.id === at.season) * game.calendar.seasonLength + at.day;

test('명절날 무대에서 놀면 집 장식을 받고, 그날 안에는 또 놀 수 있다(M9-40c)', async ({ page }) => {
  const [first] = fete.list;
  await openGame(page);
  await setup(page, { day: dayOf(first!) });
  await visit(page, 'place.fair');
  await expect(page.getByTestId('fete-when')).toContainText(first!.name);
  await page.getByTestId('fete-go').click();
  await waitForMinigame(page, 'fete');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ ate: true, played: true }));
  await expect(page.getByTestId('fete-prize')).toContainText(first!.prize.name);
  await page.getByTestId('fete-prize-close').click();
  await expect(page.getByTestId('fete-go')).toBeEnabled();
  expect((await gameState(page)).fete).toMatchObject({
    went: { [first!.id]: dayOf(first!) },
    ate: dayOf(first!),
  });
});

test('생일을 맞은 이웃을 만나 선물을 준다(M9-40c)', async ({ page }) => {
  const at = fete.birthdays.find((b) => b.id === 'neighbor.dallae')!;
  await openGame(page);
  await setup(page, { day: dayOf(at), earned: 100_000 });
  // 이웃이 마을에 나온 뒤에야 걸어갈 수 있다
  await expect(async () => {
    await page.evaluate((id) => window.__nogadaTest!.world.warp(`@${id}`), at.id);
    await expect(page.getByTestId('act-use')).toContainText('말 걸기', { timeout: 500 });
  }).toPass();
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('birthday')).toBeVisible();
  await page.getByTestId('gift-song').click();
  await expect(page.getByTestId('birthday')).toContainText(birthdayText.happy(1));
  await page.getByTestId('birthday-talk').click();
  await expect(page.getByTestId('neighbor')).toBeVisible();
  expect((await gameState(page)).neighbors[at.id]!.bond).toBe(1);
});
