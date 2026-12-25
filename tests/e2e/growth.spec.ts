import { expect, test } from '@playwright/test';
import {
  backToVillage,
  fishWithInjectedResult,
  gameState,
  setup,
  visit,
  openGame,
} from './helpers';

// 내 레벨과 집 거울(M8-07b). 숫자 규칙은 단위 테스트가 보고, 여기서는 화면으로 끝까지 해 본다

test('한 판 하면 경험치가 차고, 레벨이 오르면 거울에서 찍고 되돌린다', async ({ page }) => {
  await openGame(page);
  await setup(page, { day: 9 });
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.meta.seed = 'shot';
    s.happening.id = null;
    s.self.xp = 69; // 2레벨 바로 앞
    api.replaceState(s);
  });
  await expect(page.getByTestId('status-level')).toHaveText('Lv.1');
  await fishWithInjectedResult(page, 2, () => true, true);
  await expect(page.getByTestId('round-growth')).toContainText('경험치 +');
  await expect(page.getByTestId('round-level-up')).toBeVisible();
  await page.getByTestId('round-close').click();
  await backToVillage(page);
  await expect(page.getByTestId('status-level')).toContainText('✨1');

  await visit(page, 'place.home');
  await page.getByTestId('tab-mirror').click();
  await expect(page.getByTestId('points-left')).toContainText('1점');
  await page.getByTestId('stat-body').click();
  await expect(page.getByTestId('stat-detail')).toContainText('오뚝이');
  await page.getByTestId('spend-1').click();
  await expect(page.getByTestId('points-body')).toHaveText('1');
  await expect(page.getByTestId('spend-1')).toBeDisabled();
  expect((await gameState(page)).self.points.body).toBe(1);

  await page.getByTestId('self-reset').click();
  await expect(page.getByTestId('points-body')).toHaveText('0');
  await page.getByTestId('self-auto').click();
  await expect(page.getByTestId('points-left')).toContainText('없음');
  await expect(page.getByTestId('self-auto')).toHaveAttribute('aria-pressed', 'true');
});

test('재주를 익히면 별이 켜진다', async ({ page }) => {
  await openGame(page);
  await setup(page, {});
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.self = { xp: 2000, points: { ...s.self.points, might: 9 }, auto: false };
    api.replaceState(s);
  });
  await visit(page, 'place.home');
  await page.getByTestId('tab-mirror').click();
  await expect(page.locator('.is-learned')).toHaveCount(0);
  await page.getByTestId('spend-1').click();
  await expect(page.locator('.is-learned')).toContainText('묵직한 돌팔매');
  // 거울이 화면 옆으로 넘치지 않는다
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(over).toBeLessThanOrEqual(0);
});
