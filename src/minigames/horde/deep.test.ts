/** 굴의 무리 층(M9-101 가): 펫 열여섯·보스의 공격 여덟·무기 넷이 저마다 제 몫을 하나 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { ARMS, type ArmId } from './arms';
import { BOSS_ACTS } from './boss';
import { chiefOf } from './chiefs';
import { crowdOf, PET_OF } from './deep';
import { PLAIN } from './gifts';
import {
  addMob,
  emptyHorde,
  fillGrid,
  hurtMe,
  toward,
  type BossAct,
  type Horde,
  type HordeEvent,
} from './horde';
import { cut, IDLE, type HordeInput } from './me';
import { stepHorde } from './play';

const DT = 1000 / 60;
const quiet = () => Object.assign(emptyHorde(), { tame: true });
function run(h: Horde, ms: number, act: (h: Horde) => Partial<HordeInput> = () => ({})) {
  const r = createRng('deep');
  const seen: HordeEvent[] = [];
  for (let t = 0; t < ms; t += DT) {
    stepHorde(h, { ...IDLE, ...act(h) }, r, DT);
    seen.push(...h.events);
    h.events.length = 0;
  }
  return seen;
}

describe('굴의 펫 열여섯', () => {
  it.each(Object.values(PET_OF))('%s: 몰려온 열여섯 가운데 넷 넘게 날리거나 붙든다', (id) => {
    const h = quiet();
    const r = createRng('pet');
    h.me.dir = 0;
    for (let i = 0; i < 16; i++)
      addMob(h, 'wrig', { x: 320 + (i % 4) * 26, y: 251 + Math.floor(i / 4) * 26 }, r);
    const pet = { id, x: 280, y: 320, face: 1, moving: false, ready: 0, k: 1, cool: 4000 };
    h.pets = [{ ...pet, form: 0, run: null }];
    const touched = new Set<number>();
    let first = true;
    run(h, 6000, () => {
      // 여우의 불 고리는 가둔 것도 붙든 것이다
      for (const z of h.zones) for (const n of z.ids) touched.add(n);
      for (const m of h.mobs)
        if (!['ring', 'come', 'go', 'wind', 'act'].includes(m.mode)) touched.add(m.id);
      const tricks = first ? [0] : [];
      first = false;
      return { tricks };
    });
    expect(touched.size).toBeGreaterThan(4);
    expect(h.pets[0]!.run).toBeNull();
    expect(h.pets[0]!.ready).toBeGreaterThan(0);
  });

  it('흰 담비: 보스만 남으면 멀리 있어도 보스 발밑에서 솟는다', () => {
    const h = quiet();
    [h.me.x, h.me.y] = [280, 420];
    const boss = addMob(h, 'boss', { x: 280, y: 130 }, createRng('b'));
    boss.hp = 1000;
    const pet = { id: 'weasel' as const, x: 280, y: 440, face: 1, moving: false, ready: 0 };
    h.pets = [{ ...pet, k: 1, cool: 4000, form: 0, run: null }];
    let first = true;
    run(h, 3000, () => {
      const tricks = first ? [0] : [];
      first = false;
      return { tricks };
    });
    expect(boss.hp).toBeLessThan(1000);
  });
});

describe('굴의 보스', () => {
  const fight = (act: BossAct, dodge: boolean) => {
    const h = emptyHorde();
    h.chief = { ...chiefOf({ id: 'foe.fox_tower', name: '', emoji: '' }, 150), acts: [act] };
    const boss = addMob(h, 'boss', { x: 280, y: 200 }, createRng('b'));
    boss.dir = Math.PI / 2;
    h.t = 5000;
    let done = false;
    const seen = run(h, 3500, () => {
      if (boss.mode === 'act') done = true;
      if (!dodge || (boss.mode !== 'wind' && act !== 'fan')) return {};
      // 곧게 오는 것은 옆으로, 나머지는 멀어진다
      const aside = act === 'butt' || act === 'spin' || act === 'fan';
      const away = toward(boss, h.me) + (aside ? Math.PI / 2 : 0.3);
      return { x: Math.cos(away), y: Math.sin(away) };
    });
    return { done, hurts: seen.filter((e) => e.type === 'hurt').length, seen, h };
  };
  const hits = (Object.keys(BOSS_ACTS) as BossAct[]).filter((a) => a !== 'call');
  it.each(hits)('%s: 가만히 있으면 맞고, 예고를 보고 비키면 첫 번은 안 맞는다', (act) => {
    expect(fight(act, false).hurts).toBeGreaterThan(0);
    const { done, seen } = fight(act, true);
    expect(done).toBe(true);
    const from = seen.findIndex((e) => e.type === 'boss' && e.what === act);
    const next = seen.findIndex((e, i) => i > from && e.type === 'warn');
    expect(seen.slice(0, next < 0 ? undefined : next).some((e) => e.type === 'hurt')).toBe(false);
  });
  it('call: 졸개 넷을 부르고, 나를 다치게 하지 않는다', () => {
    const { h, hurts } = fight('call', true);
    expect(h.mobs.length).toBeGreaterThanOrEqual(5);
    expect(hurts).toBeLessThanOrEqual(1);
  });
});

describe('무기 넷', () => {
  const swing = (id: ArmId, at: readonly (readonly [number, number])[], n = 1) => {
    const h = quiet();
    h.arm = ARMS[id];
    h.gifts = { ...PLAIN };
    for (const [x, y] of at) addMob(h, 'wrig', { x: 280 + x, y: 290 + y }, createRng('a'));
    fillGrid(h);
    cut(h, h.me, 0, n);
    run(h, 600);
    return h.mobs.map((m) => m.hp < 1);
  };
  it('창은 한 줄로 멀리, 칼은 앞을 넓게 벤다', () => {
    const far = [74, 0] as const;
    const wide = [26, 34] as const;
    expect(swing('spear', [far, wide])).toEqual([true, false]);
    expect(swing('sword', [far, wide])).toEqual([false, true]);
  });
  it('활은 저 끝까지 닿는다', () => {
    expect(swing('bow', [[180, 0]])).toEqual([true]);
  });
  it('되돌아오는 화살은 벽에 닿아도 돌아와 한 번 더 꿴다', () => {
    const hits = (back: number) => {
      const h = quiet();
      h.arm = ARMS.bow;
      h.gifts = { ...PLAIN, back };
      const m = addMob(h, 'boss', { x: 380, y: 290 }, createRng('a'));
      m.dir = Math.PI;
      m.flipped = 1e9;
      fillGrid(h);
      cut(h, h.me, 0, 0);
      return run(h, 1800).filter((e) => e.type === 'boss' && e.what === 'hit').length;
    };
    expect([hits(0), hits(1)]).toEqual([1, 2]);
  });
  it('비운 방에서는 날아오던 침에 맞지 않는다', () => {
    const h = quiet();
    h.done = true;
    hurtMe(h, 50, null, h.me);
    expect(h.me.hp).toBe(100);
  });
  it('방망이는 둘째에, 칼은 셋째에 날린다', () => {
    const blows = (id: ArmId) => {
      const h = quiet();
      h.arm = ARMS[id];
      for (const y of [270, 290, 310]) addMob(h, 'wrig', { x: 312, y }, createRng('a'));
      let swings = 0;
      for (let i = 0; i < 120; i++) {
        const seen = run(h, DT, () => ({ attack: i % 4 === 0, aim: 0 }));
        swings += seen.filter((e) => e.type === 'swing').length;
        if (seen.some((e) => e.type === 'fly')) return swings;
      }
      return 0;
    };
    expect([blows('club'), blows('sword')]).toEqual([2, 3]);
  });
});

it('층이 깊어지며 졸개의 갈래가 는다', () => {
  const kinds = (floor: number) => new Set(crowdOf(floor, 40, createRng('c'))).size;
  expect([1, 2, 3, 4, 6].map(kinds)).toEqual([2, 3, 4, 5, 6]);
});
