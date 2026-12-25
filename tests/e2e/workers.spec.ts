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
  // 찾아온 사람 셋 가운데 하나를 고른다(M9-30f)
  const second = page.getByTestId('worker-call-1');
  await expect(page.getByTestId('worker-call-2')).toBeVisible();
  const name = await second.locator('strong').innerText();
  await second.click();
  await expect(page.getByTestId('say')).toContainText(name);
  await expect(page.getByTestId('workers-count')).toContainText('1 /');
  // 사람마다 버릇이 달라 일당도 다르다
  const { who } = (await gameState(page)).workers.crew[0]!;
  const { quirk } = data.workers.people.find((p) => p.id === who)!;
  const more = data.workers.quirks.find((q) => q.id === quirk)!.wage ?? 0;
  await expect(page.getByTestId('workers-wage')).toContainText(
    String(Math.round(site.wage * (1 + more))),
  );

  await sleepViaUi(page);
  const s = await gameState(page);
  const made = s.lastReport!.workers!.sites[0]!.made;
  expect(made.length).toBeGreaterThan(0);
  expect(s.inventory.reduce((n, l) => n + l.qty, 0)).toBe(made.reduce((n, m) => n + m.qty, 0));

  await visit(page, 'place.workers');
  // 솜씨에 따라 줄어드는 양이 다르다. 화면은 저장에 적힌 만큼을 보여 준다
  const left = s.resources[FISH]! / (site.kind === 'gather' ? site.resource.capacity : 1);
  expect(left).toBeLessThan(0.99);
  await expect(page.getByTestId(`resource-${FISH}`)).toHaveText(`${Math.round(left * 100)}%`);
  await page.getByTestId('worker-1').click();
  // 정든 사람을 잘못 내보내지 않게 두 번 눌러야 한다
  await page.getByTestId('worker-fire-1').click();
  await expect(page.getByTestId('workers-count')).toContainText('1 /');
  await page.getByTestId('worker-fire-1').click();
  await expect(page.getByTestId('workers-count')).toContainText('0 /');
});
