import { expect, test } from '@playwright/test';
import { innText } from '../../src/ui/fairText';
import { e2eData } from './gameData';
import { gameState, visit, waitForMinigame, openGame } from './helpers';

const [first, second] = e2eData.inn.rivals;

test('저녁 주막에서 지면 귀띔을 듣고, 이기면 다음 장사가 나선다(M9-03)', async ({ page }) => {
  await openGame(page);
  await visit(page, 'place.inn');
  const go = page.getByTestId(`inn-go-${first!.id}`);
  await expect(go).toBeDisabled();
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.clock.hour = 17;
    api.replaceState(s);
  });
  await go.click();
  await waitForMinigame(page, 'fair');
  // 하다가 나가도 잡던 샅바는 남아 있다
  await page.reload();
  await visit(page, 'place.inn');
  await page.getByTestId('inn-resume').click();
  await waitForMinigame(page, 'fair');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: false }));
  await expect(page.getByTestId('inn-heard')).toContainText(first!.tips[0]);
  await page.getByTestId('inn-close').click();
  await expect(page.getByTestId('inn-tips')).toContainText(first!.tips[0]);

  await go.click();
  await waitForMinigame(page, 'fair');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true }));
  await page.getByTestId('inn-close').click();
  await expect(page.getByTestId('inn-rung')).toContainText(
    innText.rung(1, e2eData.inn.rivals.length),
  );
  await expect(page.getByTestId('inn-next')).toContainText(second!.name);
  expect((await gameState(page)).inn.wins[first!.id]).toBe(1);
});
