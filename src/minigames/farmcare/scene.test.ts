/** M3-03: 밭 돌보기 장면 — 누르기·손 줄기·끝내기·키보드, 성과는 코어 재생을 통과한다 */
import { describe, expect, it } from 'vitest';
import { playFarmcare } from '../../../sim/farmcareBot';
import { getGameData } from '../../data';
import {
  makeFarmcarePlan,
  replayFarmcare,
  type FarmcarePlan,
  type FarmcareResult,
} from '../../core/jobs/farmcare';
import { deriveRng } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { InputEvent, InputFrame } from '../engine/types';
import { createFarmcareScene, farmcareLayout } from './index';

const data = getGameData();
const STEP = 1000 / 60;
const plan = makeFarmcarePlan(
  createInitialState(data, { seed: 'care-scene', now: 0 }),
  data,
  'field.naru',
  1,
  8,
);
const layout = farmcareLayout(plan.size);

function center(i: number) {
  const step = layout.cell + layout.gap;
  return {
    x: layout.x0 + (i % plan.size) * step + layout.cell / 2,
    y: layout.y0 + Math.floor(i / plan.size) * step + layout.cell / 2,
  };
}

function frame(events: InputEvent[]): InputFrame {
  return { events, isDown: false, heldMs: 0, x: 180, y: 320, dragDx: 0, moveDx: 0, axis: 0 };
}

function harness(p: FarmcarePlan = plan) {
  let finished: FarmcareResult | null = null;
  const scene = createFarmcareScene(p, { finish: (r) => (finished = r), labels: {} });
  let t = 0;
  const step = (events: InputEvent[] = []) => {
    t += STEP;
    scene.update(STEP, frame(events.map((e) => ({ ...e, t: t - STEP / 2 }))), t);
  };
  const tap = (i: number) => step([{ type: 'tap', t: 0, ...center(i) }]);
  const quit = () => {
    const r = layout.quitButton;
    step([{ type: 'tap', t: 0, x: r.x + r.w / 2, y: r.y + r.h / 2 }]);
  };
  const wait = (ms: number) => {
    for (let k = 0; k < ms / STEP + 1 && !finished; k++) step();
  };
  return { scene, step, tap, quit, wait, view: () => scene.inspect!(), result: () => finished };
}

describe('밭 돌보기 장면', () => {
  it('봇과 같은 순서로 누르면 손을 다 쓰고 끝나며, 성과는 코어 재생과 같은 점수다', () => {
    const bot = playFarmcare(plan, 0, deriveRng('s', 'bot', 0, 0));
    const h = harness();
    for (const i of bot.taps) h.tap(i);
    expect(h.view().left).toBe(plan.actions - bot.taps.length);
    h.wait(3000);
    expect(h.result()).toEqual(bot);
    const replay = replayFarmcare(plan, h.result());
    expect(replay.ok && Math.round(replay.replay.care * 100)).toBe(h.view().score);
  });

  it('할 일이 모두 없어지면 손이 남아도 바로 끝난다', () => {
    const cells = plan.start.cells.map((c, i) => ({
      ...c,
      dry: i < 2,
      weed: 0 as const,
      bites: 0,
    }));
    const h = harness({ ...plan, start: { cells, bugs: [], turn: 0 } });
    h.tap(0);
    expect(h.result()).toBeNull();
    h.tap(1);
    h.wait(3000);
    expect(h.result()).toEqual({ taps: [0, 1] });
  });

  it('할 일 없는 칸은 손을 쓰지 않는다', () => {
    const h = harness();
    const idle = (h.view().work as (string | null)[]).findIndex((w) => w === null);
    h.tap(idle);
    expect(h.view().left).toBe(plan.actions);
    expect(h.view().note).toBe('idle');
  });

  it('그만하기는 두 번 눌러야 끝나고, 남은 손은 쓰지 않은 채로 끝난다', () => {
    const h = harness();
    const work = (h.view().work as (string | null)[]).findIndex((w) => w !== null);
    h.tap(work);
    h.quit();
    expect(h.view().phase).toBe('tending');
    h.quit();
    expect(h.view().phase).toBe('over');
    h.wait(3000);
    expect(h.result()).toEqual({ taps: [work] });
  });

  it('키보드: 방향키로 고르고 Space로 돌본다', () => {
    const h = harness();
    const target = (h.view().work as (string | null)[]).findIndex((w) => w !== null);
    const start = h.view().cursor as number;
    const dx = (target % plan.size) - (start % plan.size);
    const dy = Math.floor(target / plan.size) - Math.floor(start / plan.size);
    const moves: InputEvent[] = [];
    for (let k = 0; k < Math.abs(dx); k++)
      moves.push({ type: 'command', t: 0, command: dx > 0 ? 'right' : 'left' } as InputEvent);
    for (let k = 0; k < Math.abs(dy); k++)
      moves.push({ type: 'command', t: 0, command: dy > 0 ? 'down' : 'up' } as InputEvent);
    for (const m of moves) h.step([m]);
    expect(h.view().cursor).toBe(target);
    h.step([{ type: 'tap', t: 0, x: 0, y: 0, byKey: true } as InputEvent]);
    expect(h.view().taps).toBe(1);
  });
});
