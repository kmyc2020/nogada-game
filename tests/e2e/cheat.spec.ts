import { expect, test } from '@playwright/test';
import { gameState, openGame, openPanel } from './helpers';

test('치트: 설정에서 열어 모두 켜고 돈과 등급을 받는다', async ({ page }) => {
  await openGame(page);
  await openPanel(page, 'menu');
  await page.getByTestId('cheat-link').click();
  const panel = page.getByTestId('panel-cheat');
  await expect(panel).toBeVisible();
  const before = await gameState(page);
  await panel.getByTestId('cheat-all').click();
  await expect(panel.getByTestId('cheat-open')).toBeChecked();
  await panel.getByTestId('cheat-money-1000000').click();
  await panel.getByTestId('cheat-grade').click();
  const s = await gameState(page);
  expect(s.player.money).toBe(before.player.money + 1_000_000);
  expect(s.player.gradeId).toBe('grade.g2');
  await panel.getByTestId('cheat-all').click();
  await expect.poll(async () => Object.keys((await gameState(page)).flags)).toEqual([]);
});
