/** M5-03·04: 대장간에서 장비를 갖춘다. 숲을 걷는 것은 field.spec.ts */
import { expect, test } from '@playwright/test';
import { readyToExplore as ready } from './exploreDriver';
import { gameState, visit } from './helpers';

test('마을 문은 좌판상부터 열리고, 무기가 없으면 떠날 수 없다', async ({ page }) => {
  await visit(page, 'place.trail');
  await expect(page.getByTestId('trail-locked')).toContainText('좌판상');
  await ready(page, { armed: false });
  await expect(page.getByTestId('trail-block')).toContainText('대장간');
  await expect(page.getByTestId('field-go')).toBeDisabled();
});

test('대장간에서 무기와 갑옷을 사고 두드려 강화한다', async ({ page }) => {
  await ready(page, {
    armed: false,
    items: [
      ['ore.coal', 9],
      ['loot.spine', 3],
      ['loot.fur', 3],
    ],
  });
  await visit(page, 'place.smith');
  await page.getByTestId('gear-tool.weapon.club1').click();
  await page.getByTestId('gear-buy').click();
  await expect(page.getByTestId('say')).toContainText('참나무 방망이');
  await expect(page.getByTestId('gear-plus')).toHaveText('0/5');
  await page.getByTestId('gear-upgrade').click();
  await expect(page.getByTestId('gear-plus')).toHaveText('1/5');
  await expect(page.getByTestId('gear-power')).toContainText('10.6');
  await page.getByTestId('tab-slot.armor').click();
  await page.getByTestId('gear-buy').click();
  await expect(page.getByTestId('gear-power')).toContainText('60');
  const s = await gameState(page);
  expect(s.gear.plus).toEqual({ 'tool.weapon.club1': 1 });
  expect(s.tools.equipped).toMatchObject({
    'slot.weapon': 'tool.weapon.club1',
    'slot.armor': 'tool.armor.vest1',
  });
});
