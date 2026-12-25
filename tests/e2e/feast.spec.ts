/** M9-40g: 집에서 잔치를 연다 — 차림을 고르면 올 이웃이 보이고, 놀고 나면 방명록이 는다 */
import { expect, test } from '@playwright/test';
import { addToInventory } from '../../src/core/inventory';
import { e2eData } from './gameData';
import { gameState, openGame, visit, waitForMinigame } from './helpers';

test('음식 셋과 놀이, 꾸밈을 골라 잔치를 연다', async ({ page }) => {
  await openGame(page);
  const s = await gameState(page);
  s.player.money = 5000;
  s.clock.day = 5;
  for (const { id } of e2eData.neighbors.people)
    s.neighbors[id] = { step: 1, heard: 1, day: 0, bond: 0, told: 0, shown: [] };
  const foods = ['fish.mackerel', 'fish.squid', 'crop.radish'];
  for (const id of foods) addToInventory(s.inventory, id, 3);
  await page.evaluate((x) => window.__nogadaTest!.replaceState(x), s);
  await visit(page, 'place.home');
  await page.getByTestId('feast-open').click();
  await expect(page.getByTestId('feast-go')).toBeDisabled();
  for (const id of foods) await page.getByTestId(`feast-${id}`).click();
  await page.getByTestId('feast-river').click();
  await page.getByTestId('feast-flag').click();
  await expect(page.getByTestId('feast-guests')).toContainText('노을');
  await page.getByTestId('feast-go').click();
  await waitForMinigame(page, 'fete');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ ate: true, played: true }));
  const { feast, player } = await gameState(page);
  expect(feast.last).toBe(5);
  expect(player.money).toBeLessThan(5000);
  await expect(page.getByTestId('feast-book')).toContainText(`${feast.came.length}/`);
  await expect(page.getByTestId('feast-missed')).toBeVisible();
  await page.getByTestId('feast-close').click();
  await expect(page.getByTestId('feast-open')).toBeDisabled();
});
