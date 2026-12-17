/** M3-05: 공방 작업 장면 — 버튼·키보드로 손질, 차례를 다 고르면 끝, 성과는 코어 재생과 같은 품질 */
import { describe, expect, it } from 'vitest';
import { playWorkshop } from '../../../sim/workshopBot';
import { getGameData } from '../../data';
import {
  makeWorkshopPlan,
  replayWorkshop,
  type WorkshopPlan,
  type WorkshopResult,
} from '../../core/jobs/workshop';
import { deriveRng } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { InputEvent, InputFrame } from '../engine/types';
import { createWorkshopScene, workshopLayout } from './index';

const data = getGameData();
const STEP = 1000 / 60;
const plan = makeWorkshopPlan(
  createInitialState(data, { seed: 'ws-scene', now: 0 }),
  data,
  data.recipeById['recipe.kimchi']!,
  1,
  8,
);
const layout = workshopLayout();

function frame(events: InputEvent[]): InputFrame {
  return { events, isDown: false, heldMs: 0, x: 180, y: 320, dragDx: 0, moveDx: 0, axis: 0 };
}

function harness(p: WorkshopPlan = plan) {
  let finished: WorkshopResult | null = null;
  const scene = createWorkshopScene(p, { finish: (r) => (finished = r), labels: {} });
  let t = 0;
  const step = (events: InputEvent[] = []) => {
    t += STEP;
    scene.update(STEP, frame(events.map((e) => ({ ...e, t: t - STEP / 2 }))), t);
  };
  const press = (k: number) => {
    const r = layout.buttons[k]!;
    step([{ type: 'tap', t: 0, x: r.x + r.w / 2, y: r.y + r.h / 2 }]);
  };
  const wait = (ms: number) => {
    for (let k = 0; k < ms / STEP + 1 && !finished; k++) step();
  };
  return { scene, step, press, wait, view: () => scene.inspect!(), result: () => finished };
}

describe('공방 작업 장면', () => {
  it('봇과 같은 손질을 누르면 차례가 끝나고, 성과·품질이 코어 재생과 같다', () => {
    const bot = playWorkshop(plan, 0, deriveRng('s', 'bot', 0, 0));
    const h = harness();
    for (const c of bot.choices) h.press(c);
    expect(h.view().phase).toBe('over');
    h.wait(3000);
    expect(h.result()).toEqual(bot);
    const r = replayWorkshop(plan, h.result());
    expect(r.ok && r.replay.quality).toBe(h.view().quality);
  });

  it('키보드: ←·→로 고르고 Space로 손질한다', () => {
    const h = harness();
    expect(h.view().selected).toBe(1);
    h.step([{ type: 'command', t: 0, command: 'right' } as InputEvent]);
    h.step([{ type: 'command', t: 0, command: 'right' } as InputEvent]);
    expect(h.view().selected).toBe(2);
    h.step([{ type: 'tap', t: 0, x: 0, y: 0, byKey: true } as InputEvent]);
    expect(h.view().choices).toEqual([2]);
    h.step([{ type: 'command', t: 0, command: 'left' } as InputEvent]);
    h.step([{ type: 'tap', t: 0, x: 0, y: 0, byKey: true } as InputEvent]);
    expect(h.view().choices).toEqual([2, 1]);
  });

  it('버튼 밖을 누르면 아무 일도 없다', () => {
    const h = harness();
    h.step([{ type: 'tap', t: 0, x: 180, y: 200 }]);
    expect(h.view().turn).toBe(0);
  });
});
