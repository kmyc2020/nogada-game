/** 용의 숨결(M9-80b). 번호는 docs/design/jobs/max.md §8의 시험 */
import { describe, expect, it } from 'vitest';
import {
  IDLE_INPUT,
  startDuel,
  stepDuel,
  threats,
  type DuelEvent,
  type DuelInput,
  type DuelPlan,
  type DuelState,
} from '../../core/duel';
import { throwHalo } from '../../core/moon';
import { aloneOf } from '../../core/breath';
import { BREATH_MATES, TOP_MATES } from '../../core/duelMate';
import { getGameData } from '../../data';
import { combatOf } from '../../data/foes';
import { breathConfig, breathDuel, DRAGON, RABBIT, TOP } from './breathPlan';

const config = breathConfig(combatOf(getGameData().combat), '성난 물빛 용');
const POWER = BREATH_MATES[DRAGON].breath;
const STEP = 1000 / 60;
const send = (...list: number[]) => ({ mates: list.map((i) => ({ i, out: true })) });
const step = (p: DuelPlan, s: DuelState, input: Partial<DuelInput> = {}) => {
  s.me.hp = s.me.maxHp;
  stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
  return s.events;
};
function until(p: DuelPlan, s: DuelState, done: () => boolean, input: Partial<DuelInput> = {}) {
  const all: DuelEvent[] = [];
  for (let i = 0; i < 6000 && !done(); i++) all.push(...step(p, s, input));
  expect(done()).toBe(true);
  return all;
}
const open = (at: number, seed = 'b') => {
  const p = breathDuel(config, at, seed);
  return { p, s: startDuel(p) };
};

describe('숨결', () => {
  it('인정하기 전에는 차는 대로 혼자 쏘고, 움직이는 적은 여덟에 다섯을 맞는다', () => {
    const { p, s } = open(0);
    step(p, s, send(RABBIT, DRAGON));
    s.foe.hp = s.foe.maxHp = 50000;
    const all = until(p, s, () => s.pack!.tally.breaths === 1 && !s.pack!.breath!.fire);
    expect(all.find((e) => e.type === 'breathIn')).toMatchObject({ with: null });
    expect(all.some((e) => e.type === 'breathEye')).toBe(false);
    expect(all.filter((e) => e.type === 'breathHit' && !e.miss).length).toBeGreaterThanOrEqual(5);
    expect(s.pack!.tally.most).toBeGreaterThanOrEqual(aloneOf(POWER));
  });

  it('⑭ 토끼를 곁에 두면 눈이 뜬다. 누르면 토끼가 묶고, 여덟을 다 맞고, 두 배 반이다', () => {
    const { p, s } = open(1);
    step(p, s, send(DRAGON));
    const before = until(p, s, () => s.pack!.breath!.eyeAt !== null);
    expect(before.some((e) => e.type === 'breathIn')).toBe(false);
    until(p, s, () => s.pack!.breath!.waited > 900);
    step(p, s, send(RABBIT));
    const all = until(p, s, () => s.pack!.tally.breaths === 1 && !s.pack!.breath!.fire);
    expect(all.find((e) => e.type === 'breathIn')).toMatchObject({ with: RABBIT });
    const hits = all.filter((e) => e.type === 'breathHit');
    expect(hits).toHaveLength(8);
    expect(hits.every((e) => !e.miss)).toBe(true);
    const end = all.find((e) => e.type === 'breathEnd')!;
    expect(end.amount).toBeGreaterThan(POWER.hit * POWER.together);
    expect(end.amount).toBeLessThan(POWER.hit * POWER.together * 1.3 + 8);
    // 숫자가 뜰 때까지 묶여 있다
    expect(s.foe.phase).toBe('stunned');
    expect(s.pack!.tally.joint).toBe(1);
  });

  it('눈이 뜨고 5초 안에 안 누르면 그냥 쏜다', () => {
    const { p, s } = open(1);
    step(p, s, send(DRAGON));
    until(p, s, () => s.pack!.breath!.eyeAt !== null);
    const from = s.t;
    until(p, s, () => s.pack!.breath!.fire !== null);
    expect(s.t - from).toBeGreaterThan(4900);
    expect(s.t - from).toBeLessThan(5300);
    expect(s.pack!.breath!.fire!.with).toBeNull();
  });

  it('⑬ 둘 다 내보내 두면 저희끼리 맞춰 쏜다', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const { p, s } = open(1, seed);
      step(p, s, send(RABBIT, DRAGON));
      until(p, s, () => s.outcome !== 'playing' || s.t > 60000, send(RABBIT, DRAGON));
      expect(s.pack!.tally.joint).toBeGreaterThanOrEqual(1);
    }
  });

  it('숨결 중에는 용이 안 다치고 안 불려 온다. 적은 숫자가 뜰 때 끝난다', () => {
    const { p, s } = open(1);
    step(p, s, send(DRAGON));
    until(p, s, () => s.pack!.breath!.eyeAt !== null);
    s.foe.hp = 3000;
    step(p, s, send(RABBIT));
    until(p, s, () => s.pack!.breath!.fire !== null);
    const m = s.pack!.mates[DRAGON]!;
    const { hp } = m;
    const all = until(p, s, () => s.outcome === 'won', { mates: [{ i: DRAGON, out: false }] });
    expect(m.hp).toBe(hp);
    expect(m.mode).toBe('stand');
    expect(all.filter((e) => e.type === 'breathEnd')).toHaveLength(1);
    expect(all.filter((e) => e.type === 'breathHit')).toHaveLength(8);
  });

  it('숨결 중에 초승달이 닿아도 적은 숫자가 뜰 때 끝난다(M9-89)', () => {
    const { p: base } = open(1);
    const p: DuelPlan = { ...base, kit: { ...base.kit!, evo: { level: 1 } } };
    const s = startDuel(p);
    step(p, s, send(DRAGON));
    until(p, s, () => s.pack!.breath!.eyeAt !== null);
    step(p, s, send(RABBIT));
    until(p, s, () => s.pack!.breath!.fire !== null);
    s.foe.hp = 2;
    s.evo!.halos.push({ h: throwHalo(s.foe), mine: true, damage: 50 });
    const all = until(p, s, () => s.outcome === 'won');
    expect(all.filter((e) => e.type === 'breathEnd')).toHaveLength(1);
  });
});

/** 등을 치며 싸우는 사람. eye: 토끼를 곁에 두고 눈이 뜰 때 내보낸다 */
function play(at: number, seed: string, how: 'eye' | 'both') {
  const p = breathDuel(config, at, seed);
  const s = startDuel(p);
  /** 숨결 말고 들어간 피해 */
  let plain = 0;
  const sums: { t: number; n: number; joint: boolean }[] = [];
  while (s.outcome === 'playing' && s.t < 200000) {
    const { me, foe } = s;
    const pack = s.pack!;
    const [rabbit, dragon] = [pack.mates[RABBIT]!, pack.mates[DRAGON]!];
    const to = { x: foe.x - Math.cos(pack.face) * 44, y: foe.y - Math.sin(pack.face) * 44 };
    const hot = threats(p, s).find(
      (t) => t.kind === 'circle' && Math.hypot(t.x - me.x, t.y - me.y) < t.r + 12,
    );
    const away = hot?.kind === 'circle' ? { x: me.x - hot.x || 1, y: me.y - hot.y } : null;
    const go = away ?? { x: to.x - me.x, y: to.y - me.y };
    const n = Math.max(8, Math.hypot(go.x, go.y));
    const mates: { i: number; out: boolean }[] = [];
    if (dragon.mode === 'home') mates.push({ i: DRAGON, out: true });
    const eyed = pack.breath!.eyeAt !== null && s.t - pack.breath!.eyeAt > 700;
    if (rabbit.mode === 'home' && (how === 'both' || eyed)) mates.push({ i: RABBIT, out: true });
    if (how === 'eye' && rabbit.mode === 'stand' && !pack.opening && !pack.breath!.fire)
      mates.push({ i: RABBIT, out: false });
    stepDuel(p, s, STEP, {
      ...IDLE_INPUT,
      moveX: go.x / n,
      moveY: go.y / n,
      eat: me.hp <= 65,
      attackPressed: Math.hypot(foe.x - me.x, foe.y - me.y) < 74,
      mates,
    });
    for (const e of s.events)
      if (e.type === 'breathEnd')
        sums.push({ t: Math.round(s.t / 1000), n: e.amount, joint: e.with !== null });
      else if (e.type === 'hit' || e.type === 'mateBite' || e.type === 'mateTrick')
        plain += e.amount;
  }
  return { s, sums, plain: plain / s.foe.maxHp };
}

it('싸움 1은 숨결 하나로 끝나거나 곧 끝나고, 싸움 2는 함께 쏜 숨결이 이끌며 1분 안팎에 끝난다', () => {
  for (const seed of ['a', 'b', 'c', 'd'])
    for (const how of ['eye', 'both'] as const) {
      const one = play(0, seed, how);
      expect(one.s.outcome).toBe('won');
      expect(one.sums.map((v) => v.joint)).toEqual([false]);
      expect(one.s.t).toBeLessThan(20_000);
      const two = play(1, seed, how);
      expect(two.s.outcome).toBe('won');
      expect(two.s.t).toBeGreaterThan(50_000);
      expect(two.s.t).toBeLessThan(80_000);
      expect(two.sums.every((v) => v.joint && v.n > 5500)).toBe(true);
      expect(two.sums.length).toBeGreaterThanOrEqual(how === 'eye' ? 3 : 2);
      // 평소에 무는 것도 셋에 하나는 넘게 한다
      expect(two.plain).toBeGreaterThan(0.35);
      // 토끼를 아껴 두면 마지막 숨결이 끝낸다
      if (how === 'eye') expect(two.sums.at(-1)!.t).toBe(Math.round(two.s.t / 1000));
    }
});

it('1,000레벨: 숨결 하나가 강한 보스의 체력을 3할 넘게 날리지만 한 방에 끝내지는 않는다', () => {
  const power = TOP_MATES[DRAGON]!.breath!;
  for (const seed of ['a', 'b', 'c', 'd'])
    for (const how of ['eye', 'both'] as const) {
      const { s, sums, plain } = play(TOP, seed, how);
      expect(s.outcome).toBe('won');
      expect(aloneOf(power)).toBeGreaterThan(s.foe.maxHp * 0.3);
      for (const v of sums) expect(v.n).toBeGreaterThan(s.foe.maxHp * (v.joint ? 0.45 : 0.3));
      expect(sums[0]!.joint).toBe(true);
      expect(sums[0]!.n).toBeLessThan(s.foe.maxHp * 0.7);
      expect(plain).toBeGreaterThan(0.25);
      expect(s.t).toBeGreaterThan(24_000);
      expect(s.t).toBeLessThan(45_000);
    }
});
