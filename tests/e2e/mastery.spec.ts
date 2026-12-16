import { expect, test, type Page } from '@playwright/test';
import { fishWithInjectedResult, gameState } from './helpers';

/** 숙련 경험치와 이 자리 최근 판 기록을 넣는다(준비용) */
async function setMastery(page: Page, xp: number, recent: Record<string, number>[]) {
  await page.evaluate(
    ({ xp, recent }) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.jobs.mastery['job.fishing'] = xp;
      s.jobs.recent['job.fishing/zone.dock'] = recent.map((items) => ({ items, money: 0 }));
      api.replaceState(s);
    },
    { xp, recent },
  );
}

test('직접 한 판으로 숙련이 쌓이고, 단계가 오르면 알린다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  const panel = page.getByTestId('mastery-job.fishing');
  await expect(panel.getByTestId('mastery-level')).toContainText('아직 없음 · 경험 0판');
  await expect(panel.getByTestId('mastery-level')).toContainText("'손에 익음'까지 8판");
  await expect(panel.getByTestId('quick-locked')).toBeVisible();

  await setMastery(page, 7, []);
  await fishWithInjectedResult(page, 2);
  await expect(page.getByTestId('work-notice')).toContainText(
    "나루 낚시 숙련이 '손에 익음' 단계가 되었습니다.",
  );
  await expect(panel.getByTestId('mastery-level')).toContainText('손에 익음 · 경험 8판');
  const s = await gameState(page);
  expect(s.jobs.mastery['job.fishing']).toBe(8);
  expect(s.jobs.recent['job.fishing/zone.dock']).toHaveLength(1);
});

test('숙련이 능숙함이면 이 자리 최근 판을 기준으로 빠른 작업을 한다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  const panel = page.getByTestId('mastery-job.fishing');
  await setMastery(page, 25, [{ 'fish.goby': 3 }]);
  await expect(panel.getByTestId('quick-need')).toContainText('이 자리 기록 1/3판');

  await setMastery(page, 25, [{ 'fish.goby': 3 }, { 'fish.goby': 3 }, { 'fish.goby': 4 }]);
  // 평균 10/3 × 0.8 ≈ 2.7마리
  await expect(panel.getByTestId('quick-preview')).toContainText('망둥어 약 2.7');
  const before = await gameState(page);
  await panel.getByTestId('quick-job.fishing').click();
  const summary = page.getByTestId('round-summary');
  await expect(summary.getByTestId('round-quick')).toHaveText('빠른 작업');
  const after = await gameState(page);
  const goby = after.inventory
    .filter((l) => l.itemId === 'fish.goby')
    .reduce((n, l) => n + l.qty, 0);
  expect([2, 3]).toContain(goby);
  expect(after.clock.hour).toBeGreaterThan(before.clock.hour);
  // 빠른 작업은 숙련도 최근 기록도 바꾸지 않는다
  expect(after.jobs.mastery['job.fishing']).toBe(25);
  expect(after.jobs.recent['job.fishing/zone.dock']).toHaveLength(3);
});

test('평판 단계와 효과를 마을과 재산에서 보여 준다', async ({ page }) => {
  await page.goto('./?test=1#/town');
  const tier = page.getByTestId('reputation-tier');
  await expect(tier).toContainText('평판 단계: 보통 장꾼');
  await expect(tier).toContainText("'믿을 만한 장꾼'까지 평판 15");

  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.reputation = 20;
    api.replaceState(s);
  });
  await expect(tier).toContainText('평판 단계: 믿을 만한 장꾼');
  await expect(tier).toContainText('의뢰 보수가 5% 오릅니다');
  await page.getByTestId('nav-assets').click();
  await expect(page.getByTestId('stat-reputation')).toHaveText('20 (믿을 만한 장꾼)');
});
