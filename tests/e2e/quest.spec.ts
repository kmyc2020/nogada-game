import { expect, test, type Page } from '@playwright/test';
import { backToVillage, closeReport, gameState, goToBed, skipDays, visit } from './helpers';

/** 맡은 첫 의뢰의 물건을 필요한 만큼 재고에 넣는다(준비용) */
async function stockFirstQuest(page: Page) {
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    const q = s.quests.active[0]!;
    s.inventory.push({ itemId: q.itemId, qty: q.qty, age: 0, quality: 0 });
    api.replaceState(s);
  });
}

test('마을 게시판에서 의뢰를 맡고, 물건을 모으면 납품해 보수와 평판을 받는다', async ({ page }) => {
  await visit(page, 'place.board');
  const card = page.getByTestId('quest-card');
  expect((await gameState(page)).player.reputation).toBe(0);
  const offers = card.getByTestId('quest-offers').locator('li');
  const before = await offers.count();
  expect(before).toBeGreaterThanOrEqual(2);

  await offers.first().getByTestId('offer-accept').click();
  await expect(page.getByTestId('say')).toContainText('의뢰를 맡았습니다');
  await expect(card.getByTestId('quest-offers').locator('li')).toHaveCount(before - 1);
  await page.getByTestId('tab-active').click();
  const quest = card.getByTestId('quest-1');
  await expect(quest.getByTestId('quest-deliver')).toBeDisabled();

  // 마을에 납품하라는 안내가 나오고, 누르면 게시판으로 걸어간다
  await stockFirstQuest(page);
  await visit(page, 'place.home');
  await backToVillage(page);
  await expect(page.getByTestId('todo')).toHaveAttribute('data-kind', 'quest-ready');
  await page.getByTestId('todo').click();
  await expect(card).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('tab-active').click();

  const s = await gameState(page);
  const reward = s.quests.active[0]!.reward;
  const money = s.player.money;
  await quest.getByTestId('quest-deliver').click();
  await expect(page.getByTestId('say')).toContainText('납품했습니다');
  await expect.poll(async () => (await gameState(page)).player.reputation).toBe(3);
  const after = await gameState(page);
  expect(after.player.money).toBe(money + reward);
  expect(after.quests.active).toHaveLength(0);
  expect(after.inventory).toHaveLength(0);
});

test('기한을 넘기면 정산 리포트에 실패가 나오고 평판이 내려간다. 포기도 한 번 더 묻는다', async ({
  page,
}) => {
  await visit(page, 'place.board');
  const card = page.getByTestId('quest-card');
  const offers = card.getByTestId('quest-offers').locator('li');
  await offers.nth(0).getByTestId('offer-accept').click();
  await offers.nth(0).getByTestId('offer-accept').click();
  await page.getByTestId('tab-active').click();
  await expect(card.getByTestId('quest-active').locator('li')).toHaveCount(2);

  // 두 번째 의뢰는 포기
  const second = card.getByTestId('quest-2');
  await second.getByTestId('quest-abandon').click();
  await card.getByRole('button', { name: '계속 하기' }).click();
  await expect(second.getByTestId('quest-deliver')).toBeVisible();
  await second.getByTestId('quest-abandon').click();
  await second.getByTestId('quest-abandon-confirm').click();
  await expect.poll(async () => (await gameState(page)).player.reputation).toBe(-5);

  // 첫 의뢰는 기한까지 날을 넘겨 실패시킨다
  const due = (await gameState(page)).quests.active[0]!.dueDay;
  await skipDays(page, due - 1);
  await expect(page.getByTestId('quest-due')).toContainText('오늘');
  await goToBed(page);
  await expect(page.getByTestId('report-quests-failed')).toContainText('평판이 내려갔습니다');
  await closeReport(page);
  expect((await gameState(page)).player.reputation).toBe(-10);
});
