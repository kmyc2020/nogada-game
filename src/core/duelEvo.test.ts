import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import { shadowDuel } from '../minigames/self/shadow';
import {
  foeIsAway,
  foeIsOpen,
  foeMove,
  IDLE_INPUT,
  startDuel,
  stepDuel,
  threats,
  type DuelEvent,
  type DuelInput,
  type DuelPlan,
  type DuelState,
} from './duel';
import { isWaking } from './duelEvo';

const config = combatOf(getGameData().combat);
const STEP = 1000 / 60;
const words = { name: '그림자', moons: '셋', halo: '달', behind: '뒤', rage: '물' };
const planOf = (seed = 't', from = 1) => shadowDuel(config, words, seed, from);
const evolved = (): DuelPlan => {
  const p = planOf();
  return { ...p, kit: { ...p.kit!, evo: { level: 1 } } };
};
const run = (p: DuelPlan, s: DuelState, ms: number, input: Partial<DuelInput> = {}) => {
  const events: DuelEvent[] = [];
  for (let t = 0; t < ms; t += STEP) {
    stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
    events.push(...s.events);
  }
  return events;
};
const put = (s: DuelState, gap: number, phase: DuelState['foe']['phase'], ms: number) => {
  Object.assign(s.foe, { x: 180, y: 260, phase, from: 0, until: ms });
  Object.assign(s.me, { x: 180, y: 260 + gap, dir: -Math.PI / 2 });
};
const act = (s: DuelState, move: string, ms: number) =>
  Object.assign(s.foe, { queue: [move], phase: 'windup', from: s.t, until: s.t + ms });
const press = (p: DuelPlan, s: DuelState, ms: number) => [
  ...run(p, s, STEP / 2, { attackPressed: true, attackHeld: true }),
  ...run(p, s, ms),
];

describe('진화한 나', () => {
  it('날리기만 해도 진화 전 칼질의 두 배가 넘고, 붙어서 베면 세 배 반이 넘는다', () => {
    const plain = (): DuelPlan => {
      const { evo: _evo, ...kit } = planOf().kit!;
      return { ...planOf(), kit };
    };
    const dealt = (gap: number, p = evolved()) => {
      const s = startDuel(p);
      put(s, gap, 'gap', 9e9);
      s.foe.phase = 'recover';
      s.foe.queue = ['move.none'];
      s.foe.queue = ['move.moons'];
      const at = s.foe.hp;
      press(p, s, 1500);
      return at - s.foe.hp;
    };
    const near = dealt(40);
    const far = dealt(120);
    const before = dealt(40, plain());
    expect(before).toBeGreaterThan(0);
    expect(far / before).toBeGreaterThan(2);
    expect(near / before).toBeGreaterThan(3.5);
    // 기운이 아직 없는 무기도 두 배가 넘게 세진다
    const p = evolved();
    const club = { ...p, kit: { ...p.kit!, evo: { level: 1 as const, moon: false } } };
    expect(dealt(40, club) / before).toBeGreaterThan(2);
  });
});

describe('그림자의 짓', () => {
  it('둥근 달은 붙어 있으면 안 맞고 떨어져 있으면 맞는다', () => {
    for (const [gap, hurt] of [
      [30, false],
      [110, true],
    ] as const) {
      const p = planOf();
      const s = startDuel(p);
      put(s, gap, 'gap', 9e9);
      act(s, 'move.halo', 200);
      run(p, s, 900);
      expect(s.me.hp < s.me.maxHp).toBe(hurt);
    }
  });
  it('기운 셋은 세 번 날아와 그에게 돌아간다', () => {
    const p = planOf();
    const s = startDuel(p);
    put(s, 110, 'gap', 9e9);
    act(s, 'move.moons', 100);
    const events = run(p, s, 1100);
    expect(events.filter((e) => e.type === 'moon' && !e.mine)).toHaveLength(3);
    s.foe.until = 9e9;
    run(p, s, 2500);
    expect(s.evo!.moons).toHaveLength(0);
    expect(s.me.hp).toBeLessThan(s.me.maxHp);
  });
  it('등 뒤에서: 숨었다가 뒤에 솟고, 솟은 뒤에 한 번 더 알려 주고 벤다', () => {
    const p = planOf();
    const s = startDuel(p);
    put(s, 110, 'gap', 9e9);
    s.foe.queue = ['move.behind'];
    s.foe.until = 1;
    run(p, s, 100);
    expect(foeIsAway(s)).toBe(true);
    const hp = s.foe.hp;
    run(p, s, 540);
    expect(foeIsAway(s)).toBe(false);
    expect(s.foe.y).toBeGreaterThan(s.me.y);
    expect(s.me.hp).toBe(s.me.maxHp);
    expect(threats(p, s)).toHaveLength(1);
    run(p, s, 400);
    expect(s.me.hp).toBeLessThan(s.me.maxHp);
    expect(s.foe.hp).toBe(hp);
  });
  it('모으면 따라 구르고, 그 자리에 놓은 세게는 두 배다', () => {
    const heavy = (mimic: boolean) => {
      const p = planOf();
      const s = startDuel(p);
      put(s, 44, 'gap', 9e9);
      if (!mimic) s.evo!.mimic.readyAt = 9e9;
      const events = run(p, s, 640, { attackHeld: true });
      Object.assign(s.me, { x: s.foe.x, y: s.foe.y + 40 });
      const at = s.foe.hp;
      events.push(...run(p, s, 300));
      return { hurt: at - s.foe.hp, events };
    };
    const [plain, read] = [heavy(false), heavy(true)];
    expect(read.events.some((e) => e.type === 'mimic')).toBe(true);
    expect(read.events.some((e) => e.type === 'read')).toBe(true);
    expect(plain.hurt).toBeGreaterThan(0);
    expect(read.hurt / plain.hurt).toBeCloseTo(2, 0);
  });
});

describe('깨어남', () => {
  it('4분의 1에서 멈추고, 누르기 전에는 시간이 가지 않는다', () => {
    const p = planOf('t', 0.3);
    const s = startDuel(p);
    put(s, 40, 'recover', 9e9);
    s.foe.queue = ['move.moons'];
    let guard = 0;
    while (!isWaking(s) && guard++ < 60) press(p, s, 320);
    expect(isWaking(s)).toBe(true);
    expect(s.foe.hp).toBe(200);
    const { t } = s;
    // 고요한 동안에는 눌러도 아무 일이 없다
    press(p, s, 1000);
    expect(s.evo!.level).toBe(0);
    run(p, s, 20_000);
    expect(s.t).toBe(t);
    expect(s.evo!.wake!.phase).toBe('wait');
    expect(s.me.hp).toBe(s.me.maxHp);
    const events = press(p, s, 100);
    expect(events.some((e) => e.type === 'wake')).toBe(true);
    expect(s.evo!.level).toBe(1);
    expect(s.foe.phase).toBe('stunned');
    run(p, s, 1500);
    expect(s.foe.hp).toBeLessThan(200);
  });
});

/** 예고가 보이면 비키고, 아니면 붙어서 친다. miss만큼은 못 비킨다 */
function play(seed: string, miss: number) {
  const p = planOf(seed);
  const s = startDuel(p);
  let roll = 0;
  let woke = 0;
  let last = '';
  let skip = false;
  const side = seed.length % 2 ? 1 : -1;
  while (s.outcome === 'playing' && s.t < 180_000) {
    const { me, foe } = s;
    const [dx, dy] = [foe.x - me.x, foe.y - me.y];
    const d = Math.hypot(dx, dy) || 1;
    const go = { ...IDLE_INPUT };
    if (isWaking(s)) {
      go.attackPressed = s.evo!.wake!.phase === 'wait';
      stepDuel(p, s, STEP, go);
      if (s.evo!.level > 0) woke = s.t;
      continue;
    }
    const key = `${foe.phase}${foe.from}`;
    if (key !== last) {
      last = key;
      roll = (roll * 16807 + 11 + seed.length * 7 + seed.charCodeAt(0)) % 2147483647;
      skip = (roll % 1000) / 1000 < miss;
    }
    const kind = foeMove(p, s).kind;
    const danger = foe.phase === 'windup' || foe.phase === 'act';
    const near = d < 44;
    if (danger && kind === 'behind' && foe.phase === 'act' && !skip) {
      go.moveX = -dx / d;
      go.moveY = -dy / d;
      go.dash = true;
    } else if (danger && kind === 'moons' && !skip) {
      go.moveX = (-dy / d) * side;
      go.moveY = (dx / d) * side;
    } else if (!near && !foeIsAway(s)) {
      go.moveX = dx / d;
      go.moveY = dy / d;
    }
    if (
      d < 52 &&
      !me.swing &&
      (foeIsOpen(p, s) || (foe.phase === 'windup' ? s.t < foe.from + 250 : foe.phase !== 'act'))
    )
      go.attackPressed = true;
    stepDuel(p, s, STEP, go);
  }
  return { won: s.outcome === 'won', ms: s.t, woke, hp: s.me.hp };
}

it('넷에 셋쯤 비키면 열에 일곱쯤 이기고, 깨어난 뒤는 짧다', () => {
  const runs = Array.from({ length: 24 }, (_, i) => play(`${'abcdefgh'[i % 8]}${i}`, 0.25));
  const won = runs.filter((r) => r.won);
  expect(won.length).toBeGreaterThanOrEqual(14);
  for (const r of won) expect(r.ms - r.woke).toBeLessThan(20_000);
});
