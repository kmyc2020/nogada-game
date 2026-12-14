import { expect, type Page } from '@playwright/test';
import { catchFor, type FishingPlan, type FishingResult } from '../../src/core/jobs/fishing';
// window.__nogadaTest 타입
import type {} from '../../src/ui/testHooks';

/** 테스트 훅으로 게임 상태를 읽는다 */
export const gameState = (page: Page) => page.evaluate(() => window.__nogadaTest!.getState());

/** 미니게임이 열리고 테스트 훅에 등록될 때까지 기다린다 */
export async function waitForMinigame(page: Page, id: string) {
  await expect(page.getByTestId('play')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__nogadaTest!.minigame.active())).toBe(id);
}

/**
 * 일터에서 낚시 한 판을 시작하고, 판 계획으로 가능한 성과(가까이 던져 count마리)를 주입해 끝낸다.
 * 실제 입력 경로는 fishing.spec.ts가 따로 검증한다.
 */
export async function fishWithInjectedResult(
  page: Page,
  count: number,
  accept: (itemId: string) => boolean = () => true,
) {
  await page.getByTestId('nav-work').click();
  await page.getByTestId('fishing-start').click();
  await waitForMinigame(page, 'job.fishing');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as FishingPlan;
  const catches: FishingResult['catches'] = [];
  for (let i = 0; i < plan.casts.length && catches.length < count; i++) {
    const option = catchFor(plan.catches, 0, plan.casts[i]!.catchRoll);
    if (option.power <= plan.rod.maxPower && accept(option.itemId)) {
      catches.push({ castIndex: i, distance: 0, itemId: option.itemId });
    }
  }
  const result: FishingResult = {
    casts: (catches[catches.length - 1]?.castIndex ?? -1) + 1,
    catches,
    spooked: 0,
    missed: 0,
    broke: 0,
    escaped: 0,
  };
  await page.evaluate((r) => window.__nogadaTest!.minigame.finish(r), result);
  await expect(page.getByTestId('play')).toHaveCount(0);
  await expect(page.getByTestId('round-summary')).toBeVisible();
  return catches.map((c) => c.itemId);
}

/** 일터의 오늘 카드에서 잠자기(남은 시간이 있으면 확인) → 정산 리포트를 닫는다 */
export async function sleepViaUi(page: Page) {
  await page.getByTestId('nav-work').click();
  await page.getByTestId('sleep').click();
  const confirm = page.getByTestId('sleep-confirm');
  const report = page.getByTestId('day-report');
  await expect(confirm.or(report)).toBeVisible();
  if (await confirm.isVisible()) await page.getByTestId('sleep-yes').click();
  await expect(report).toBeVisible();
  await page.getByTestId('report-close').click();
  await expect(report).toHaveCount(0);
}
