/** M6-01·M6-02: 마을 사업소에서 설비를 사고, 마을 사업에 돈과 물건을 대서 완공한다 */
import { expect, test, type Page } from '@playwright/test';
import { e2eData } from './gameData';
import { closeReport, gameState, goToBed, setup, skipDays, visit } from './helpers';

const { works } = e2eData;

type Lots = NonNullable<Parameters<typeof setup>[1]['inventory']>;
async function rich(page: Page, inventory: Lots = []) {
  await visit(page, 'place.home');
  await setup(page, { gradeId: 'grade.g5', money: 500_000, inventory });
}

test('어선을 사면 밤마다 생선이 들어오고, 쉬게 할 수 있다', async ({ page }) => {
  const boat = works.assets.find((a) => a.id === 'asset.boat')!;
  await rich(page);
  await visit(page, 'place.works');
  await page.getByTestId('works').getByRole('tab', { name: '설비' }).click();
  await page.getByTestId('asset-asset.boat').click();
  await page.getByTestId('asset-buy').click();
  await expect(page.getByTestId('asset-rest')).toBeVisible();
  expect((await gameState(page)).player.money).toBe(500_000 - boat.price);
  await goToBed(page);
  await expect(page.getByTestId('report-works')).toContainText('참돔');
  await closeReport(page);
  await visit(page, 'place.works');
  await page.getByTestId('works').getByRole('tab', { name: '설비' }).click();
  await page.getByTestId('asset-asset.boat').click();
  await page.getByTestId('asset-rest').click();
  expect((await gameState(page)).works.assets['asset.boat']?.resting).toBe(true);
});

test('나루 다리에 돈과 물건을 대면 공사가 시작되고 며칠 뒤 완공된다', async ({ page }) => {
  const bridge = works.projects.find((p) => p.id === 'project.bridge')!;
  await rich(page, [
    { itemId: 'wood.pine', qty: 50, age: 0, quality: 0 },
    { itemId: 'ware.nails', qty: 20, age: 0, quality: 0 },
  ]);
  await visit(page, 'place.works');
  await page.getByTestId('project-project.bridge').click();
  await page.getByTestId('fund').click();
  await page.getByTestId('deliver-0').click();
  await page.getByTestId('deliver-1').click();
  await expect(page.getByTestId('project-building')).toBeVisible();
  await skipDays(page, bridge.days);
  await visit(page, 'place.home');
  await visit(page, 'place.works');
  await expect(page.getByTestId('project-project.bridge')).toContainText('완공');
  await page.getByTestId('project-project.bridge').click();
  await expect(page.getByTestId('project-done')).toBeVisible();
  const s = await gameState(page);
  expect(s.inventory.find((l) => l.itemId === 'wood.pine')?.qty).toBe(10);
});

test('큰상인이 되기 전에는 사업소가 잠겨 있다', async ({ page }) => {
  await visit(page, 'place.home');
  await setup(page, { gradeId: 'grade.g4', money: 1000 });
  await visit(page, 'place.works');
  await expect(page.getByTestId('works')).toHaveCount(0);
});
