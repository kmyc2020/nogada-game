import { expect, test } from '@playwright/test';
import { closeRound, fishWithInjectedResult, gameState, setup, visit } from './helpers';

// 초반 다양화(M8-02a): 하루 첫 판 덤과 새로 열린 곳 안내

test('그날 첫 판에는 덤이 붙고, 두 번째부터는 붙지 않는다', async ({ page }) => {
  await visit(page, 'place.dock');
  // 고기가 하나씩이면 덤이 안 붙기도 하므로 시드를 정해 둔다
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const st = structuredClone(api.getState());
    st.meta.seed = 'first-bonus';
    api.replaceState(st);
  });
  await expect(page.getByTestId('first-round')).toContainText('50%');
  await fishWithInjectedResult(page, 2, undefined, true);
  await expect(page.getByTestId('round-cheer').last()).toContainText('오늘 첫 판 덤');
  const s = await gameState(page);
  expect(s.today.jobs).toEqual({ 'job.fishing': 1 });
  expect(s.inventory.reduce((n, l) => n + l.qty, 0)).toBeGreaterThan(2);
  await closeRound(page);
  await expect(page.getByTestId('first-round')).toHaveCount(0);

  // 다른 노가다의 첫 판에는 아직 붙는다
  await visit(page, 'place.carry');
  await expect(page.getByTestId('first-round')).toContainText('100%');
});

test('밭이 열리면 한 번 심어 볼 때까지 할 일로 알린다', async ({ page }) => {
  await visit(page, 'place.dock');
  await fishWithInjectedResult(page, 2, undefined, true);
  await closeRound(page);
  await setup(page, { earned: 1500, money: 1000, inventory: [], day: 2 });
  // 달래의 부탁은 이미 들었다(이웃이 부르는 동안에는 이웃이 먼저다)
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const st = structuredClone(api.getState());
    st.neighbors['neighbor.dallae'] = { step: 0, heard: 1, day: 0, bond: 0, told: 0, shown: [] };
    api.replaceState(st);
  });
  await page.evaluate(() => {
    window.location.hash = '#/';
  });
  const todo = page.getByTestId('todo');
  await expect(todo).toContainText('씨앗 심어 보기');
  await todo.click();
  await expect(page.getByTestId('farm')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('tab-sow').click();
  await page.getByTestId('crop-crop.radish').click();
  await page.getByTestId('farm-sow').click();
  await page.evaluate(() => {
    window.location.hash = '#/';
  });
  await expect(todo).not.toContainText('씨앗 심어 보기');
});
