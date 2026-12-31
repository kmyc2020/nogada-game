/** 굴의 무리 싸움에서 넋 무기(M9-105): 저마다 쓸어버리고, 무기에 걸린 힘도 함께 나온다 */
import { describe, expect, it } from 'vitest';
import type { DenId } from '../../core/abyssDens';
import { createRng } from '../../core/rng';
import type { HandId, SoulId } from '../../core/souls';
import { ARMS } from '../horde/arms';
import { chiefOf } from '../horde/chiefs';
import { crowdOf } from '../horde/deep';
import { startDen } from '../horde/dens';
import { PLAIN, type Gifts } from '../horde/gifts';
import { addMob, emptyHorde, toward, type Horde, type HordeEvent, type Kind } from '../horde/horde';
import { chargeOf, IDLE, type HordeInput } from '../horde/me';
import { isClear, stepHorde } from '../horde/play';
import { wield } from './wield';

const DT = 1000 / 60;
const SOULS: SoulId[] = ['tusk', 'tongue', 'scale'];
const HANDS: HandId[] = ['sword', 'spear', 'club'];

function open(id: SoulId, hand: HandId, gifts: Partial<Gifts> = {}): Horde {
  const h = Object.assign(emptyHorde(), { tame: true });
  h.arm = ARMS[hand];
  h.soul = wield({ id, hand });
  h.gifts = { ...PLAIN, ...gifts };
  return h;
}
function run(h: Horde, ms: number, act: (h: Horde) => Partial<HordeInput> = () => ({})) {
  const r = createRng('wield');
  const seen: HordeEvent[] = [];
  for (let t = 0; t < ms; t += DT) {
    stepHorde(h, { ...IDLE, ...act(h) }, r, DT);
    seen.push(...h.events);
    h.events.length = 0;
  }
  return seen;
}
/** 그쪽으로 꾹 눌렀다 뗀 뒤 지켜본다. 물었으면 뱉는다 */
function letGo(h: Horde, ms = 2500, aim = 0): HordeEvent[] {
  const seen = run(h, chargeOf(h) + 60, () => ({ held: true, attack: h.t === 0, aim }));
  return [...seen, ...run(h, ms, () => ({ aim, attack: h.soul!.deed?.stage === 'hold' }))];
}
const put = (h: Horde, kind: Kind, x: number, y: number) =>
  addMob(h, kind, { x: h.me.x + x, y: h.me.y + y }, createRng('put'));
/** 앞에 열둘 */
function crowd(h: Horde) {
  for (let i = 0; i < 12; i++) put(h, 'wrig', 60 + (i % 4) * 24, -24 + Math.floor(i / 4) * 24);
}

describe('넋 셋이 무리를 쓸어버린다', () => {
  it.each(SOULS.flatMap((s) => HANDS.map((k) => [s, k] as const)))('%s × %s', (soul, hand) => {
    const h = open(soul, hand);
    crowd(h);
    const were = h.mobs.map((m) => m.id);
    letGo(h, 5200);
    const down = were.filter((id) => !h.mobs.some((m) => m.id === id && m.mode !== 'flat'));
    // 혀는 하나를 물어 던지는 것이라 적다
    expect(down.length).toBeGreaterThanOrEqual(soul === 'tongue' ? 2 : 6);
    expect(h.mobs.every((m) => m.until < 1e8)).toBe(true);
    expect(h.soul!.deed).toBeNull();
  });
  it.each(SOULS)('%s: 보스에게도 듣는다', (soul) => {
    const h = open(soul, 'sword');
    h.chief = chiefOf({ id: 'foe.fox_tower', name: '', emoji: '' }, 150);
    const boss = put(h, 'boss', 130, 0);
    boss.hp = 150;
    boss.until = 1e9;
    letGo(h);
    expect(boss.hp).toBeLessThan(149);
    expect(boss.mode).not.toBe('held');
  });
});

describe('무기에 걸린 힘이 함께 나온다', () => {
  it.each(SOULS)('%s: 메아리와 번개는 한 번 뗄 때 한 번', (soul) => {
    const h = open(soul, 'sword');
    h.powers.add('echo').add('bolt');
    crowd(h);
    // 벽 곁의 구경꾼
    for (const y of [-70, 70]) put(h, 'wrig', 225, y);
    const seen = letGo(h);
    expect(seen.filter((e) => e.type === 'echo')).toHaveLength(1);
    const bolts = seen.filter((e) => e.type === 'bolt').length;
    expect(bolts).toBeGreaterThan(0);
    expect(bolts).toBeLessThanOrEqual(PLAIN.links);
  });
  it('터지는 불꽃: 박힌 놈이 터지고, 나는 안 다친다', () => {
    const h = open('tusk', 'sword', { burst: true });
    crowd(h);
    const seen = letGo(h);
    expect(seen.filter((e) => e.type === 'pop').length).toBeGreaterThan(0);
    expect(h.me.hp).toBe(100);
  });
  it('구른 뒤 첫 한 대는 넋의 짓도 세다', () => {
    const left = (fang: number) => {
      const h = open('tusk', 'sword', { fang });
      h.chief = chiefOf({ id: 'foe.fox_tower', name: '', emoji: '' }, 150);
      const boss = put(h, 'boss', 130, 0);
      Object.assign(boss, { hp: 150, until: 1e9 });
      run(h, chargeOf(h) + 60, () => ({ held: true, attack: h.t === 0, aim: 0 }));
      h.me.fresh = 1e9;
      run(h, 1500, () => ({ aim: 0 }));
      return boss.hp;
    };
    expect(left(1)).toBeLessThan(left(0));
  });
});

describe('붙들면 안 되는 것', () => {
  it('업둥이와 박힌 북은 끌려가지 않고 맞는다', () => {
    for (const soul of SOULS) {
      const h = open(soul, 'spear');
      const tote = put(h, 'tote', 110, 0);
      const was = tote.hp;
      letGo(h, 900);
      expect(tote.hp).toBeLessThan(was);
      expect(tote.mode).not.toBe('held');
      const d = open(soul, 'spear');
      const drum = put(d, 'drum', 110, 0);
      Object.assign(drum, { rooted: true, mode: 'held', until: Infinity, hp: 4 });
      const { x } = drum;
      letGo(d, 900);
      expect([drum.x, drum.hp < 4]).toEqual([x, true]);
    }
  });
  it('뻥버섯은 물고 있는 동안 안 터지고, 뱉은 데서 터진다', () => {
    const h = open('tongue', 'sword');
    put(h, 'pop', 120, 0);
    run(h, chargeOf(h) + 60, () => ({ held: true, attack: h.t === 0, aim: 0 }));
    const held = run(h, 1500, () => ({ aim: 0 }));
    expect(h.soul!.deed?.stage).toBe('hold');
    expect(held.some((e) => e.type === 'pop')).toBe(false);
    const after = run(h, 2000, () => ({ aim: 0, attack: h.soul!.deed?.stage === 'hold' }));
    expect(after.some((e) => e.type === 'pop')).toBe(true);
    expect(h.me.hp).toBe(100);
  });
  it('쏟아지는 방의 바위는 넋의 짓에 굴러간다', () => {
    for (const soul of SOULS) {
      const h = open(soul, 'spear');
      const d = startDen(h, 'pour', 3, 10, createRng('r'));
      h.mobs = [];
      d.rocks = [{ x: h.me.x + 110, y: h.me.y, vx: 0, vy: 0, turned: 0, plug: null }];
      const seen = letGo(h, 400);
      expect(seen.some((e) => e.type === 'den' && e.what === 'kick')).toBe(true);
    }
  });
});

/** 아무렇게나 노는 사람: 가까운 놈 쪽으로 걸으며 꾹 눌렀다 떼기만 한다 */
const mash = (h: Horde): Partial<HordeInput> => {
  const { me } = h;
  const next = h.mobs
    .filter((m) => m.mode !== 'flat' && m.mode !== 'down')
    .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
  const aim = next ? toward(me, next) : 0;
  const on = h.t % (chargeOf(h) + 260);
  return {
    x: Math.cos(aim) * 0.6,
    y: Math.sin(aim) * 0.6,
    attack: on < DT,
    held: on < chargeOf(h) + 60,
    dash: Math.floor(h.t / DT) % 190 === 0,
  };
};
const sound = (h: Horde) => {
  expect(Number.isFinite(h.me.x + h.me.y + h.me.hp)).toBe(true);
  const carried = new Set([
    ...(h.soul!.deed?.stuck ?? []),
    ...(h.soul!.deed?.line?.caught ?? []).map((c) => c.id),
  ]);
  // 놓친 채 얼어붙은 것이 없다
  const lost = h.mobs.filter((m) => m.mode === 'held' && m.until === 1e9 && !carried.has(m.id));
  expect(lost.length - h.later.length).toBeLessThanOrEqual(0);
};
it.each(SOULS)('%s 하나로 보통 층을 다 비운다', (soul) => {
  for (const floor of [3, 8, 14]) {
    const h = open(soul, soul === 'tusk' ? 'sword' : soul === 'tongue' ? 'spear' : 'club');
    h.tame = false;
    h.hurt = 0;
    h.queue = crowdOf(floor, 36, createRng(`c${floor}`));
    let t = 0;
    for (; t < 240 && !isClear(h); t++) run(h, 1000, mash);
    sound(h);
    expect(isClear(h)).toBe(true);
    expect(t).toBeLessThan(150);
  }
});
const DENS: DenId[] = ['shrooms', 'tops', 'pour', 'gold', 'bridge', 'drums', 'crumble', 'dark'];
it.each(DENS)('%s 방에서 마구 써도 얼어붙거나 갇히지 않는다', (id) => {
  for (const soul of SOULS) {
    const h = open(soul, 'sword');
    h.tame = false;
    h.hurt = 0;
    startDen(h, id, 12, 30, createRng(id));
    for (let i = 0; i < 40; i++) {
      run(h, 1000, mash);
      sound(h);
    }
    // 다시 걸을 수 있다
    run(h, 3600, () => ({}));
    const { x, y } = h.me;
    run(h, 500, () => ({ x: x > 280 ? -1 : 1, y: y > 260 ? -0.4 : 0.4 }));
    expect(Math.hypot(h.me.x - x, h.me.y - y)).toBeGreaterThan(5);
  }
});
