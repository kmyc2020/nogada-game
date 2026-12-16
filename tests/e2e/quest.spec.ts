import { expect, test, type Page } from '@playwright/test';
import { gameState } from './helpers';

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
  await page.goto('./?test=1#/town');
  const card = page.getByTestId('quest-card');
  await expect(card.getByTestId('reputation')).toHaveText('평판 0');
  const offers = card.getByTestId('quest-offers').locator('li');
  const before = await offers.count();
  expect(before).toBeGreaterThanOrEqual(2);

  await offers.first().getByTestId('offer-accept').click();
  await expect(page.getByTestId('town-notice')).toContainText('의뢰를 맡았습니다');
  await expect(card.getByTestId('quest-offers').locator('li')).toHaveCount(before - 1);
  const quest = card.getByTestId('quest-1');
  await expect(quest.getByTestId('quest-deliver')).toBeDisabled();

  // 일터 오늘 카드에 납품 안내가 나온다
  await stockFirstQuest(page);
  await page.getByTestId('nav-work').click();
  await expect(page.getByTestId('today-hints')).toContainText('납품할 수 있는 의뢰 1건');
  await page
    .getByTestId('today-hints')
    .getByRole('link', { name: /납품할 수 있는 의뢰/ })
    .click();

  const s = await gameState(page);
  const reward = s.quests.active[0]!.reward;
  const money = s.player.money;
  await quest.getByTestId('quest-deliver').click();
  await expect(page.getByTestId('town-notice')).toContainText('납품했습니다');
  await expect(card.getByTestId('reputation')).toHaveText('평판 3');
  const after = await gameState(page);
  expect(after.player.money).toBe(money + reward);
  expect(after.quests.active).toHaveLength(0);
  expect(after.inventory).toHaveLength(0);
});

test('기한을 넘기면 정산 리포트에 실패가 나오고 평판이 내려간다. 포기도 한 번 더 묻는다', async ({
  page,
}) => {
  await page.goto('./?test=1#/town');
  const card = page.getByTestId('quest-card');
  const offers = card.getByTestId('quest-offers').locator('li');
  await offers.nth(0).getByTestId('offer-accept').click();
  await offers.nth(0).getByTestId('offer-accept').click();
  await expect(card.getByTestId('quest-active').locator('li')).toHaveCount(2);

  // 두 번째 의뢰는 포기
  const second = card.getByTestId('quest-2');
  await second.getByTestId('quest-abandon').click();
  await card.getByRole('button', { name: '계속 하기' }).click();
  await expect(second.getByTestId('quest-deliver')).toBeVisible();
  await second.getByTestId('quest-abandon').click();
  await second.getByTestId('quest-abandon-confirm').click();
  await expect(card.getByTestId('reputation')).toHaveText('평판 -5');

  // 첫 의뢰는 기한까지 날을 넘겨 실패시킨다
  const due = (await gameState(page)).quests.active[0]!.dueDay;
  await page.evaluate((n) => {
    const api = window.__nogadaTest!;
    for (let i = 1; i < n; i++) api.dispatch({ type: 'day/sleep' });
  }, due);
  await page.getByTestId('nav-work').click();
  await expect(page.getByTestId('today-hints')).toContainText('오늘 밤이 기한인 의뢰 1건');
  await page.getByTestId('sleep').click();
  await page.getByTestId('sleep-yes').click();
  await expect(page.getByTestId('report-quests-failed')).toContainText('평판이 내려갔습니다');
  await page.getByTestId('report-close').click();
  expect((await gameState(page)).player.reputation).toBe(-10);
});
