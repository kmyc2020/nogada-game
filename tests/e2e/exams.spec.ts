import { expect, test } from '@playwright/test';
import { fireTarget, startFire, stepFire, type FirePlan } from '../../src/core/cooking';
import { examText as t } from '../../src/ui/examText';
import { e2eData } from './gameData';
import { gameState, visit, waitForMinigame, openGame } from './helpers';

const exam = e2eData.exams.exams.find((e) => e.id === 'exam.kitchen')!;

/** 알맞은 불을 따라가며 부친다 */
function steadyFire(plan: FirePlan) {
  const presses: number[] = [];
  let fan = false;
  for (let f = startFire(); f.tick < plan.ticks; f = stepFire(plan, f, fan)) {
    const want = f.heat + f.v * 12 < fireTarget(plan, f.tick);
    if (want !== fan) presses.push(f.tick);
    fan = want;
  }
  return { presses };
}

test('명장 시험을 보고 재주를 배운다(M9-20d)', async ({ page }) => {
  await openGame(page);
  await page.evaluate((need) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g5';
    s.stats['cooked.meals'] = need;
    api.replaceState(s);
  }, exam.need);
  await visit(page, 'place.masters');
  // 해 본 일의 시험이 먼저 골라져 있다
  await expect(page.getByTestId('exam-card')).toContainText(exam.title);

  // 연습은 시간도 기록도 건드리지 않는다
  const before = await gameState(page);
  await page.getByTestId('exam-practice').click();
  await waitForMinigame(page, 'cooking');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish());
  await expect(page.getByTestId('exam-result')).toContainText(t.practiceTitle);
  await page.getByTestId('exam-close').click();
  const after = await gameState(page);
  expect(after.clock).toEqual(before.clock);
  expect(after.exams).toEqual(before.exams);

  await page.getByTestId('exam-go').click();
  await waitForMinigame(page, 'cooking');
  // 하다가 나가도 같은 시험을 이어 본다
  await page.reload();
  await visit(page, 'place.masters');
  await expect(page.getByTestId('exam-go')).toHaveText(t.resume);
  await page.getByTestId('exam-go').click();
  await waitForMinigame(page, 'cooking');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as FirePlan;
  const result = steadyFire(plan);
  await page.evaluate((r) => window.__nogadaTest!.minigame.finish(r), result);
  await expect(page.getByTestId('exam-skill')).toContainText(exam.skill.name);
  await page.getByTestId('exam-close').click();
  await expect(page.getByTestId('exam-go')).toHaveCount(0);
  expect((await gameState(page)).exams).toMatchObject({ passed: [exam.id], at: null, tries: 1 });
});
