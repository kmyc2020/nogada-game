import { expect, test } from '@playwright/test';
import { e2eData as data } from './gameData';
import { gameState, setup, sleepViaUi, visit } from './helpers';

// 일꾼(M4-04): 고용 → 밤 정산 생산·일당 → 자원량 → 내보내기

const FISH = 'worksite.fishery';

test('G4 전에는 일꾼을 고용할 수 없다', async ({ page }) => {
  await visit(page, 'place.workers');
  await expect(page.getByTestId('place-locked')).toContainText("'상회 주인'");
  await expect(page.getByTestId(`worker-hire-${FISH}`)).toHaveCount(0);
});

test('어부를 고용하면 밤에 생선이 들어오고 일당이 나간다', async ({ page }) => {
  await visit(page, 'place.workers');
  await setup(page, { gradeId: 'grade.g4', money: 50_000 });
  const site = data.workers.sites.find((s) => s.id === FISH)!;
  await expect(page.getByTestId(`resource-${FISH}`)).toHaveText('100%');
  // 다른 지역의 일터는 그 지역에 가야 고용한다
  await expect(page.getByTestId('worker-hire-worksite.vein')).toHaveCount(0);
  await expect(page.getByTestId('worksite-worksite.vein')).toContainText('솔재');
  await page.getByTestId(`worker-hire-${FISH}`).click();
  await expect(page.getByTestId('say')).toContainText('어부');
  await expect(page.getByTestId('workers-count')).toContainText('1 /');
  await expect(page.getByTestId('workers-wage')).toContainText(String(site.wage));

  await sleepViaUi(page);
  const s = await gameState(page);
  const made = s.lastReport!.workers!.sites[0]!.made;
  expect(made.length).toBeGreaterThan(0);
  expect(s.inventory.reduce((n, l) => n + l.qty, 0)).toBe(made.reduce((n, m) => n + m.qty, 0));

  await visit(page, 'place.workers');
  await expect(page.getByTestId(`resource-${FISH}`)).toHaveText('98%');
  await page.getByTestId('worker-fire-1').click();
  await expect(page.getByTestId('workers-count')).toContainText('0 /');
});
