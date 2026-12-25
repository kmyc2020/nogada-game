import { expect, test } from '@playwright/test';
import { fairText } from '../../src/ui/fairText';
import { e2eData } from './gameData';
import { gameState, setup, visit, waitForMinigame, openGame } from './helpers';

const [cook] = e2eData.fair.contests;
const last = e2eData.game.calendar.seasonLength;

test('큰 장날에 겨루기를 이겨 상을 받고 집에 놓는다(M8-04)', async ({ page }) => {
  await openGame(page);
  await setup(page, { day: last - 3 });
  await visit(page, 'place.fair');
  await expect(page.getByTestId('fair-when')).toHaveText(fairText.window.left(3, last));
  await expect(page.getByTestId(`fair-go-${cook!.id}`)).toHaveCount(0);

  await setup(page, { day: last });
  await page.getByTestId(`fair-go-${cook!.id}`).click();
  await waitForMinigame(page, 'fair');
  // 하다가 나가도 겨루기는 남아 있다
  await page.reload();
  await visit(page, 'place.fair');
  await page.getByTestId('fair-resume').click();
  await waitForMinigame(page, 'fair');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true }));
  await expect(page.getByTestId('fair-prize')).toContainText(cook!.prize.name);
  await page.getByTestId('fair-close').click();
  await expect(page.getByTestId(`fair-go-${cook!.id}`)).toHaveCount(0);

  await visit(page, 'place.home');
  await page.getByTestId('room-enter').click();
  await page.getByTestId('room-decor').click();
  await page.getByTestId(cook!.prize.id).click();
  await page.getByTestId('room-auto').click();
  await expect(page.getByTestId(cook!.prize.id)).toContainText('놓임');
  expect((await gameState(page)).home.put[cook!.prize.id]).toBeTruthy();
});
