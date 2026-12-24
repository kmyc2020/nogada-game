/** 명장 시험의 낚시(M9-20d): 바람을 읽는 사람은 붙고, 바람을 모르는 사람은 떨어진다 */
import { expect, it } from 'vitest';
import { examLines, examPassed, makeExam } from '../../core/examPlay';
import { landAt, type FishingPlan, type FishingResult } from '../../core/jobs/fishing';
import { getGameData } from '../../data';
import type { InputEvent } from '../engine/types';
import { createFishingScene } from './index';

const data = getGameData();
const exam = data.exams.exams.find((e) => e.test.kind === 'fishing')!;
const STEP = 1000 / 60;

function play(plan: FishingPlan, wise: boolean): FishingResult {
  let done: FishingResult | null = null;
  const scene = createFishingScene(plan, { finish: (r) => (done = r), labels: {} });
  let down = false;
  let downAt = 0;
  for (let t = STEP; t < 600_000 && !done; t += STEP) {
    const v = scene.inspect!() as Record<string, number | string>;
    const cast = plan.casts[(v.castIndex as number) + 1];
    let want = false;
    if (v.phase === 'ready') want = true;
    else if (v.phase === 'charging' && cast) {
      const to = cast.shadows![0]!.distance;
      const gauge = v.gauge as number;
      want = (wise ? landAt(cast, gauge) : gauge) < to && t - downAt < 690;
    } else if (v.phase === 'bite') want = (v.now as number) >= (v.biteAt as number) + 350;
    else if (v.phase === 'reeling') {
      const mid = (plan.safeLow + plan.safeHigh) / 2;
      want = (v.tension as number) < mid + (down ? 8 : -8);
    }
    const events: InputEvent[] = [];
    if (want && !down) {
      events.push({ type: 'press', t: t - STEP / 2, x: 180, y: 320 });
      downAt = t;
    } else if (!want && down)
      events.push({
        type: 'release',
        t: t - STEP / 2,
        x: 180,
        y: 320,
        heldMs: t - downAt,
        cancelled: false,
      });
    down = want;
    scene.update(
      STEP,
      { events, isDown: down, heldMs: 0, x: 180, y: 320, dragDx: 0, moveDx: 0, axis: 0 },
      t,
    );
  }
  return done!;
}

it('바람을 셈해 던지면 붙고, 그림자만 보고 던지면 거의 떨어진다', () => {
  const rate = (wise: boolean) => {
    let n = 0;
    for (let i = 0; i < 30; i++) {
      const at = makeExam(data, exam, `wind${i}`);
      if (at.kind !== 'fishing') throw new Error('낚시 시험이 아님');
      if (examPassed(examLines(exam, at, play(at.plan, wise)))) n++;
    }
    return n / 30;
  };
  const [wise, plain] = [rate(true), rate(false)];
  expect(wise).toBeGreaterThan(0.8);
  expect(plain).toBeLessThan(0.35);
});
