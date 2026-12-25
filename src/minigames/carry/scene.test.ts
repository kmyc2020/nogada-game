import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import {
  carryPay,
  checkCarryResult,
  makeCarryPlan,
  type CarryPlan,
  type CarryResult,
} from '../../core/jobs/carry';
import { createInitialState } from '../../core/state';
import type { InputEvent, InputFrame } from '../engine/types';
import { NO_HAPPENING } from '../../core/happenings';
import { createCarryScene } from './index';
import { loadLayout } from './layout';

const data = getGameData();
const STEP = 1000 / 60;
const planFor = (errandId: string) =>
  makeCarryPlan(createInitialState(data, { seed: 'carry', now: 0 }), data, errandId, 1, 8);
const plan = planFor('errand.rice_sacks');

function frame(over: Partial<InputFrame> = {}): InputFrame {
  return {
    events: [],
    isDown: false,
    heldMs: 0,
    x: 180,
    y: 320,
    dragDx: 0,
    moveDx: 0,
    axis: 0,
    ...over,
  };
}

function harness(p: CarryPlan = plan) {
  let finished: CarryResult | null = null;
  const scene = createCarryScene(p, { finish: (r) => (finished = r), labels: {} });
  let t = 0;
  const step = (over: Partial<InputFrame> = {}) => {
    t += STEP;
    scene.update(STEP, frame(over), t);
  };
  const start = () =>
    step({ events: [{ type: 'tap', t: t + STEP / 2, x: 180, y: 320 } as InputEvent] });
  const view = () => scene.inspect!() as Record<string, unknown> & { off: number; t: number };
  return { scene, step, start, view, result: () => finished };
}

/** 마우스로 받치는 사람 흉내: 반응 지연 뒤 기운 쪽으로, 손 빠르기 한계 안에서 */
function playByMouse(h: ReturnType<typeof harness>, p: CarryPlan) {
  const history: { off: number; vel: number }[] = [];
  let prevOff = 0;
  for (let k = 0; k < 60 * 60 && !h.result(); k++) {
    const v = h.view();
    const vel = (v.off - prevOff) / (STEP / 1000);
    prevOff = v.off;
    history.push({ off: v.off, vel });
    const seen = history[Math.max(0, history.length - 1 - 18)]!;
    // 기운 반대쪽으로 미는 양(rad) → 마우스 거리(px)
    const want = -(seen.off * 1.8 + seen.vel * 0.3);
    const maxStep = (1.5 * STEP) / 1000;
    const push = Math.max(-maxStep, Math.min(maxStep, want));
    h.step({ moveDx: push / p.physics.pointerSensitivity });
  }
}

describe('짐 나르기 장면', () => {
  it('화면의 좌우 단추: 누르고 있는 쪽으로 밀고, 끄는 것은 세지 않는다', () => {
    const h = harness();
    h.step({ isDown: true, x: 50, events: [{ type: 'press', t: 1, x: 50, y: 450 }] });
    h.step({ isDown: true, x: 50 });
    // 출발하려고 누른 손은 아직 밀지 않는다
    expect(h.view()).toMatchObject({ phase: 'walking', held: 0, support: 0 });
    h.step();
    h.step({ isDown: true, x: 50, moveDx: 200 });
    expect(h.view().held).toBe(-1);
    const one = h.view().support as number;
    expect(one).toBeGreaterThan(0);
    expect(one).toBeLessThan(0.1);
    h.step({ isDown: true, x: 310 });
    expect(h.view().held).toBe(1);
    h.step();
    expect(h.view().held).toBe(0);
  });

  it('걷는 동안 Space는 좌우 단추가 아니다', () => {
    const h = harness();
    h.start();
    h.step();
    h.step({ isDown: true, events: [{ type: 'press', t: 1, x: 180, y: 320, byKey: true }] });
    h.step({ isDown: true });
    expect(h.view().held).toBe(0);
    h.step();
    h.step({ isDown: true, x: 310, events: [{ type: 'press', t: 1, x: 310, y: 450 }] });
    expect(h.view().held).toBe(1);
  });

  it('좌우 단추만으로도 짐을 하나도 안 떨어뜨리고 나를 수 있다', () => {
    const h = harness();
    h.start();
    h.step();
    let before = 0;
    const seen: number[] = [];
    for (let k = 0; k < 60 * 60 && !h.result(); k++) {
      const { off } = h.view();
      seen.push(off + (off - before) * 12);
      before = off;
      // 0.2초 늦게 보고, 기운 반대쪽 단추를 누른다
      const was = seen[Math.max(0, seen.length - 13)]!;
      const isDown = Math.abs(was) > plan.physics.dropLean * 0.15;
      h.step(isDown ? { isDown, x: was > 0 ? 50 : 310 } : {});
    }
    expect(h.result()!.delivered).toBe(plan.boxes);
  });

  it('누르기 전에는 출발하지 않고, 마우스 움직임만으로는 출발하지 않는다', () => {
    const h = harness();
    for (let k = 0; k < 120; k++) h.step({ moveDx: 3 });
    expect(h.view().phase).toBe('ready');
    expect(h.view().t).toBe(0);
    h.start();
    expect(h.view().phase).toBe('walking');
    expect(h.view().t).toBeGreaterThan(0);
  });

  it('방향키로도 출발하고, → 키를 누르는 동안 짐이 오른쪽으로 밀린다(받침은 반대로)', () => {
    const h = harness();
    h.step({ axis: 1 });
    expect(h.view().phase).toBe('walking');
    const before = h.view().support as number;
    for (let k = 0; k < 30; k++) h.step({ axis: 1 });
    const moved = (h.view().support as number) - before;
    expect(moved).toBeCloseTo(-(plan.physics.keySpeed * 30 * STEP) / 1000, 5);
  });

  it('미는 쪽으로 짐이 기운다: 오른쪽으로 기운 짐은 ←로 밀면 바로 선다', () => {
    const h = harness();
    h.start();
    const before = h.view().off;
    h.step({ moveDx: -10 });
    // 받침이 오른쪽으로 옮겨진 만큼 짐과 받침의 기울기 차(off)가 왼쪽으로 줄어든다
    expect(h.view().off - before).toBeLessThan(-9 * plan.physics.pointerSensitivity);
  });

  it('마우스·끌기 이동(moveDx)이 감도만큼 받침을 반대로 옮긴다', () => {
    const h = harness();
    h.start();
    const before = h.view().support as number;
    h.step({ moveDx: 10 });
    expect((h.view().support as number) - before).toBeCloseTo(
      -10 * plan.physics.pointerSensitivity,
      6,
    );
  });

  it('손을 놓고 있으면 상자가 하나씩 떨어지지만 판은 길 끝까지 이어진다', () => {
    const h = harness();
    h.start();
    let maxDrops = 0;
    for (let k = 0; k < 60 * 40 && !h.result(); k++) {
      h.step();
      const drops = (h.view().drops as number[]).length;
      expect(drops - maxDrops).toBeLessThanOrEqual(1);
      maxDrops = drops;
    }
    const r = h.result();
    expect(r).not.toBeNull();
    expect(r!.drops.length).toBeGreaterThan(0);
    expect(r!.delivered + r!.drops.length).toBe(plan.boxes);
    expect(checkCarryResult(plan, r)).toEqual({ ok: true });
  });

  it('잘 받치면 상자를 다 나르고 덤까지 받는다(성과는 코어 검증 통과)', () => {
    const p = planFor('errand.fish_crates');
    const h = harness(p);
    h.start();
    playByMouse(h, p);
    const r = h.result();
    expect(r).not.toBeNull();
    expect(checkCarryResult(p, r)).toEqual({ ok: true });
    expect(r!.delivered).toBe(p.boxes);
    expect(carryPay(p, r!)).toBeGreaterThan(p.boxes * p.payPerBox);
  });

  it('길 중간에 끝내면 배달한 상자가 없고, 성과는 여전히 올바르다', () => {
    const h = harness();
    h.start();
    for (let k = 0; k < 120; k++) h.step();
    const r = h.scene.currentResult();
    expect(r.delivered).toBe(0);
    expect(checkCarryResult(plan, r)).toEqual({ ok: true });
  });

  it('턱이 다가오면 미리 알려 준다', () => {
    const bump = plan.bumps[0]!;
    const h = harness();
    h.start();
    let warned = false;
    while ((h.view().t as number) < bump.atMs && !h.result()) {
      // 넘어지지 않게 기운 만큼 바로 반대로 민다(경고만 본다)
      h.step({ moveDx: -(h.view().off as number) / plan.physics.pointerSensitivity });
      if (h.view().message === (bump.dir > 0 ? 'bumpRight' : 'bumpLeft')) warned = true;
    }
    expect(warned).toBe(true);
  });
});

describe('급한 이삿짐: 싣기 (M8-01)', () => {
  const state = createInitialState(data, { seed: 'load', now: 0 });
  const moving = makeCarryPlan(
    { ...state, happening: { ...NO_HAPPENING, id: 'happening.moving' } },
    data,
    'errand.rice_sacks',
    9,
    8,
  );
  const tapAt = (h: ReturnType<typeof harness>, x: number, y: number) => {
    h.step({ events: [{ type: 'tap', t: 0, x, y } as InputEvent], x, y });
    h.step();
  };

  it('짐을 골라 싣고, 다시 누르면 내리고, 다 실어야 떠난다', () => {
    const h = harness(moving);
    const { crates, depart } = loadLayout(moving.pile!.length);
    const mid = (r: { x: number; y: number; w: number; h: number }) =>
      [r.x + r.w / 2, r.y + r.h / 2] as const;
    tapAt(h, ...mid(crates[2]!));
    expect(h.view().load).toEqual([2]);
    tapAt(h, ...mid(crates[2]!));
    expect(h.view().load).toEqual([]);
    for (let i = 0; i < moving.boxes - 1; i++) tapAt(h, ...mid(crates[i]!));
    tapAt(h, ...mid(depart));
    expect(h.view().phase).toBe('loading');
    tapAt(h, ...mid(crates[moving.boxes]!));
    tapAt(h, ...mid(depart));
    expect(h.view().phase).not.toBe('loading');
    expect((h.view().load as number[]).length).toBe(moving.boxes);
  });
});
