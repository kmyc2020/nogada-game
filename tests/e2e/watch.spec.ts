import { expect, test } from '@playwright/test';
import { watchText } from '../../src/ui/fairText';
import { e2eData } from './gameData';
import { gameState, visit, waitForMinigame, openGame } from './helpers';

const { watch, world } = e2eData;
const DAY = world.moon.period * 2 + world.moon.new;

test('그믐 저녁에 이웃과 망루에 올라 마을을 지킨다(M9-20c)', async ({ page }) => {
  await openGame(page);
  await page.evaluate(
    ({ day, hour }) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.player.gradeId = 'grade.g5';
      s.clock.day = day;
      s.clock.hour = hour;
      s.inventory.push({ itemId: 'wood.pine', qty: 4, age: 0, quality: 0 });
      api.replaceState(s);
    },
    { day: DAY, hour: watch.fromHour },
  );
  await visit(page, 'place.watch');
  await expect(page.getByTestId('watch-when')).toContainText(watchText.coming(0));
  await page.getByTestId('watch-give').click();
  await expect(page.getByTestId('watch-prep')).toContainText(watchText.prep(watch.prep + 1));
  // 연습은 아무것도 바꾸지 않는다
  await page.getByTestId('watch-practice').click();
  await waitForMinigame(page, 'fair');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true, lights: 5 }));
  await expect(page.getByTestId('watch-go')).toBeEnabled();
  expect((await gameState(page)).watch.wins).toBe(0);

  await page.getByTestId('watch-go').click();
  await waitForMinigame(page, 'fair');
  // 하다가 나가도 같은 밤을 이어 지킨다
  await page.reload();
  await visit(page, 'place.watch');
  await page.getByTestId('watch-resume').click();
  await waitForMinigame(page, 'fair');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true, lights: 3 }));
  await expect(page.getByTestId('watch-prize')).toContainText(watch.levels[0]!.prize.name);
  await page.getByTestId('watch-close').click();
  await expect(page.getByTestId('watch-go')).toBeDisabled();
  expect((await gameState(page)).watch).toMatchObject({ wins: 1, won: DAY, at: null });
});
