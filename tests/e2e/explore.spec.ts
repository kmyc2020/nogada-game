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

test('닳은 칼은 창 맨 위에서 바로 고치고, 망가진 갑옷은 제 화덕에서 직접 벼린다(M8-09a)', async ({
  page,
}) => {
  const [sword, vest] = ['tool.weapon.sword4', 'tool.armor.vest4'];
  await ready(page, {
    armed: false,
    items: [
      ['ware.steel', 5],
      ['ore.silver', 5],
    ],
  });
  await page.evaluate(
    ([weapon, armor]) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.player.gradeId = 'grade.g5';
      s.player.regionId = 'region.soljae';
      s.tools.owned.push(weapon!, armor!, 'tool.forge.small');
      Object.assign(s.tools.equipped, {
        'slot.weapon': weapon,
        'slot.armor': armor,
        'slot.forge': 'tool.forge.small',
      });
      s.gear.wear = { [weapon!]: 66, [armor!]: 100 };
      api.replaceState(s);
    },
    [sword, vest],
  );
  // 마을이 바뀌면 열려 있던 창이 닫힌다. 다 닫힌 뒤에 새 창을 연다
  await expect(page.locator('[data-place]')).toHaveCount(0);
  await visit(page, 'place.sol_smith');
  const left = page.getByTestId('gear-durability');
  await expect(left).toHaveText('34 · 위태');
  await page.getByTestId(`repair-${sword}`).click();
  await expect(left).toHaveText('100 · 멀쩡');
  await expect(page.getByTestId(`repair-${sword}`)).toHaveCount(0);
  await page.getByTestId('tab-slot.armor').click();
  await expect(left).toHaveText('0 · 망가짐');
  await expect(page.getByTestId('repair')).toContainText('누비옷');
  await page.getByTestId('gear-mend').click();
  const game = () => page.evaluate(() => window.__nogadaTest!.minigame.active());
  await expect.poll(game).toBe('job.workshop');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ choices: [] }));
  await expect(page.getByTestId('round-summary')).toContainText('고쳤습니다');
  await expect(page.getByTestId('round-again')).toBeDisabled();
  expect((await gameState(page)).gear.wear).toEqual({});
});
