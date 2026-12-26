/** 끝없는 굴의 규칙 (M8-11a) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import { tipsOf } from '../data/foeTips';
import {
  ABYSS_HOLE,
  abyssCombat,
  abyssField,
  abyssStarts,
  bandOf,
  boonOffer,
  boonSum,
  floorFoes,
  isAbyssOpen,
  lordBeaten,
  startPicks,
  TRIAL_STAT,
  trialLeft,
  wearsRobe,
  type AbyssRun,
} from './abyss';
import type { Action } from './actions';
import { maxHpOf } from './field';
import { fieldTripFor } from './fieldPlan';
import { standIn } from './field.testkit';
import { maxPlus } from './gear';
import { xpForLevel } from './growth';
import { addToInventory } from './inventory';
import { addPet, duelPet, helpRate, petLevel, petOf } from './pets';
import { lastLevel } from './petUp';
import { statValue } from './progression';
import { itemCount } from './selectors';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { fieldWalk } from '../minigames/field/map';
import { canStand, findPath } from '../world/walk';

const data = getGameData();
const SHARD = data.abyss.lord.prize;

function atHole(open = true): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'deep', now: 0 }));
  const weapon = 'tool.weapon.sword5';
  s.player.gradeId = 'grade.g6';
  s.player.regionId = 'region.meonmul';
  s.tools.owned.push(weapon);
  s.tools.equipped['slot.weapon'] = weapon;
  if (open) s.fields.doors['door.charcoal'] = 1;
  const t = standIn(s, data, data.fieldById[data.abyss.at]!);
  t.fields.out!.hp = maxHpOf(t, data);
  return t;
}
const act = (s: GameState, action: Action) => reduce(s, action, data);
const inside = (run: Partial<AbyssRun> = {}): GameState => {
  const s = atHole();
  s.fields.out!.abyss = { floor: 1, day: 1, boons: [], picks: 0, beaten: [], trial: null, ...run };
  return s;
};
const win = (hp: number) => ({ outcome: 'won' as const, hp, ate: 0, bombs: 0 });
/** 그 층의 적을 모두 이긴다 */
function clear(s: GameState) {
  let now = s;
  const events = [];
  for (const f of floorFoes(s, data)) {
    const { doors } = fieldTripFor(now, data)!;
    const result = win(now.fields.out!.hp);
    const r = act(
      now,
      doors[0]
        ? { type: 'field/door', door: doors[0].id, result }
        : { type: 'field/fight', foe: f.index, result },
    );
    now = r.state;
    events.push(...r.events);
  }
  return { state: now, events };
}
const no = (r: ReturnType<typeof act>) =>
  r.events.find((e) => e.type === 'action/rejected')?.reason ?? null;

describe('끝없는 굴', () => {
  it('최종 보스를 하나 이겨야 열리고, 처음에는 1층부터만 된다', () => {
    expect(isAbyssOpen(atHole(false), data)).toBe(false);
    expect(no(act(atHole(false), { type: 'abyss/enter', floor: 1 }))).toBe('locked');
    expect(no(act(atHole(), { type: 'abyss/enter', floor: 11 }))).toBe('locked');
    const { state } = act(atHole(), { type: 'abyss/enter', floor: 1 });
    expect(state.fields.out!.abyss).toMatchObject({ floor: 1, picks: 0 });
    expect(state.clock.minute + state.clock.hour * 60).toBeGreaterThan(0);
  });

  it('아주 깊은 이정표에서도 고를 힘이 바닥나 갇히지 않는다', () => {
    const s = atHole();
    s.fields.abyss = 700;
    let { state } = act(s, { type: 'abyss/enter', floor: 701 });
    while (state.fields.out!.abyss!.picks > 0) {
      const [boon] = boonOffer(state, data);
      expect(boon).toBeDefined();
      state = act(state, { type: 'abyss/pick', boon: boon!.id }).state;
    }
    expect(boonOffer(state, data)).toEqual([]);
    const { state: next } = act(clear(state).state, { type: 'abyss/down', boon: null });
    expect(next.fields.out!.abyss!.floor).toBe(702);
  });

  it('이정표: 다섯 층마다의 큰 놈을 이기면 다음에 그 아래부터 시작하고, 그만큼 힘을 고르고 들어간다', () => {
    const s = atHole();
    s.fields.abyss = 27;
    expect(abyssStarts(s, data)).toEqual([1, 6, 11, 16, 21, 26]);
    let r = act(s, { type: 'abyss/enter', floor: 21 });
    expect(r.state.fields.out!.abyss!.picks).toBe(startPicks(data, 21));
    while (r.state.fields.out!.abyss!.picks > 0)
      r = act(r.state, { type: 'abyss/pick', boon: boonOffer(r.state, data)[0]!.id });
    expect(r.state.fields.out!.abyss!.boons).toHaveLength(startPicks(data, 21));
    expect(no(act(r.state, { type: 'abyss/pick', boon: data.abyss.boons[0]!.id }))).toBe(
      'nothing-here',
    );
  });

  it('적을 다 이겨야 내려가고, 고를 수 있는 셋 가운데 하나만 받는다', () => {
    const s = inside();
    const first = boonOffer(s, data)[0]!.id;
    expect(no(act(s, { type: 'abyss/down', boon: first }))).toBe('nothing-here');
    const { state, events } = clear(s);
    expect(events.find((e) => e.type === 'abyss/cleared')).toMatchObject({ floor: 1, best: true });
    expect(state.fields.abyss).toBe(1);
    const offer = boonOffer(state, data).map((b) => b.id);
    expect(new Set(offer).size).toBe(3);
    const other = data.abyss.boons.find((b) => !offer.includes(b.id))!.id;
    expect(no(act(state, { type: 'abyss/down', boon: other }))).toBe('nothing-here');
    expect(no(act(state, { type: 'abyss/down', boon: null }))).toBe('nothing-here');
    const down = act(state, { type: 'abyss/down', boon: offer[0]! }).state;
    expect(down.fields.out!.abyss).toMatchObject({ floor: 2, boons: [offer[0]], beaten: [] });
  });

  it('땅은 스무 층마다 바뀌고, 101층부터는 둘씩 섞인다', () => {
    const at = (floor: number) => bandOf(data, floor).traits.join('+');
    expect([1, 20, 21, 41, 61, 81, 99].map(at)).toEqual([
      '',
      '',
      'mist',
      'split',
      'ice',
      'blank',
      'blank',
    ]);
    const { mixes } = data.abyss;
    const mixed = mixes.map((_, i) => at(101 + i * 20));
    expect(new Set(mixed).size).toBe(mixes.length);
    for (const t of mixed) expect(t.split('+')).toHaveLength(2);
    expect(at(101 + mixes.length * 20)).toBe(mixed[0]);
  });
  it('열 층마다 보스가 정수를 주고, 이긴 층은 다시 세지 않는다', () => {
    const { state, events } = clear(inside({ floor: 10 }));
    expect(events.find((e) => e.type === 'abyss/cleared')).toMatchObject({
      floor: 10,
      essence: { grade: 'rare', qty: 4 },
    });
    expect(state.pets.essence.rare).toBe(4);
    expect(no(act(state, { type: 'field/door', door: 'abyss.boss', result: win(1) }))).toBe(
      'nothing-here',
    );
  });

  it('힘은 굴 안에서만 듣고, 올라가면 사라진다', () => {
    const s = inside({ boons: ['boon.hide', 'boon.arm', 'boon.arm'] });
    const plain = { ...s, fields: { ...s.fields, out: { ...s.fields.out!, abyss: null } } };
    expect(maxHpOf(s, data)).toBeGreaterThan(maxHpOf(plain, data));
    expect(boonSum(s, data, 'attack')).toBeCloseTo(0.4);
    const deep = fieldTripFor(s, data)!.fighter;
    expect(deep.attackMul / fieldTripFor(plain, data)!.fighter.attackMul).toBeCloseTo(1.4);
    s.fields.out!.hp = maxHpOf(s, data);
    const up = act(s, { type: 'abyss/up' }).state;
    expect(up.fields.out!.abyss).toBeNull();
    expect(up.fields.out!.hp).toBeLessThanOrEqual(maxHpOf(up, data));
  });

  it('굴에서는 땅 위의 일을 하지 못하지만, 먹고 야영하고 주문서로 돌아올 수는 있다', () => {
    const s = inside({ floor: 3 });
    expect(no(act(s, { type: 'field/pick', node: 0 }))).toBe('nothing-here');
    expect(no(act(s, { type: 'field/go', to: 'field.pools' }))).toBe('nothing-here');
    const camped = act(s, { type: 'field/camp' }).state;
    expect(camped.fields.out!.abyss).toMatchObject({ floor: 3, day: 1 });
    expect(floorFoes(camped, data)).toEqual(floorFoes(s, data));
    addToInventory(s.inventory, data.fields.params.scroll, 1);
    expect(act(s, { type: 'field/scroll' }).state.fields.out).toBeNull();
  });

  it('지면 마을로 실려 온다', () => {
    const s = inside();
    const result = { outcome: 'lost' as const, hp: 0, ate: 0, bombs: 0 };
    const r = act(s, { type: 'field/fight', foe: 0, result });
    expect(r.state.fields.out).toBeNull();
    expect(r.state.fields.abyss).toBe(0);
  });

  it('깊을수록 세지고 많이 준다', () => {
    const at = (floor: number) => floorFoes(inside({ floor }), data);
    const top = (floor: number) => Math.max(...at(floor).map((f) => f.hp));
    expect(top(31)).toBeGreaterThan(top(11) * 2);
    expect(at(71)[0]!.damage).toBeGreaterThan(at(11)[0]!.damage * 1.5);
  });

  it('백스무 층까지 어느 층이든 적과 다음 구멍에 걸어서 닿는다', () => {
    for (let floor = 1; floor <= 120; floor++) {
      const s = inside({ floor });
      const field = abyssField(s, data)!;
      const walk = fieldWalk(field, 11);
      const [x, y] = field.spawn;
      expect(canStand(walk.def, x, y, 11), `${floor}층 시작`).toBe(true);
      for (const [tx, ty] of [ABYSS_HOLE, ...floorFoes(s, data).map((f) => f.at)])
        expect(findPath(walk, { x, y }, { x: tx, y: ty + 12 }), `${floor}층 ${tx},${ty}`).not.toBe(
          null,
        );
    }
  });

  it('섞인 보스는 몸의 공격과 넋의 공격을 모두 쓴다', () => {
    for (let floor = 10; floor <= 200; floor += 10) {
      const s = inside({ floor });
      const [boss] = floorFoes(s, data);
      const def = combatOf(abyssCombat(s, data)).enemies.find((e) => e.id === boss!.foeId)!;
      const ids = new Set(def.moves.map((m) => m.id));
      expect(ids.size).toBe(def.moves.length);
      for (const stage of [def, def.rage!, def.last!])
        for (const p of stage.phrases) for (const m of p.moves) expect(ids.has(m), m).toBe(true);
      expect(tipsOf(boss!.foeId).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('백 층의 보스는 해 먹는 어둠이고, 99층까지 비우면 그 앞에서 시작할 수 있다', () => {
    expect(floorFoes(inside({ floor: 100 }), data).map((f) => f.foeId)).toEqual(['foe.sun_eater']);
    expect(floorFoes(inside({ floor: 110 }), data)[0]!.foeId).toContain('&');
    const s = atHole();
    s.fields.abyss = 98;
    expect(abyssStarts(s, data)).not.toContain(100);
    s.fields.abyss = 99;
    expect(abyssStarts(s, data).slice(-2)).toEqual([96, 100]);
  });

  it('이길 때마다 해 조각을 창고에 넣어 주고, 처음 이긴 것은 한 번만 알린다', () => {
    const cleared = (s: GameState) => {
      const { state, events } = clear(s);
      return { state, e: events.find((x) => x.type === 'abyss/cleared') };
    };
    const first = cleared(inside({ floor: 100 }));
    expect(first.e).toMatchObject({ prize: { itemId: SHARD, qty: 1 }, first: true });
    expect(itemCount(first.state, SHARD)).toBe(1);
    expect(lordBeaten(first.state)).toBe(true);
    const next = structuredClone(first.state);
    next.fields.out!.abyss = { floor: 200, day: 1, boons: [], picks: 0, beaten: [], trial: null };
    const again = cleared(next);
    expect(again.e).toMatchObject({ prize: { qty: 2 }, first: false });
    expect(itemCount(again.state, SHARD)).toBe(3);
    expect(cleared(inside({ floor: 90 })).e).not.toHaveProperty('prize');
  });
});

describe('해 조각을 쓰는 곳', () => {
  it('다 두드린 장비를 끝없이 더 두드린다. 조각이 없으면 여기까지다', () => {
    const s = structuredClone(createInitialState(data, { seed: 'sun', now: 0 }));
    const id = 'tool.weapon.sword5';
    s.player.regionId = 'region.meonmul';
    s.tools.owned.push(id);
    s.tools.equipped['slot.weapon'] = id;
    s.gear.plus[id] = maxPlus(data);
    const up = (x: GameState) => act(x, { type: 'gear/upgrade', toolId: id });
    expect(no(up(s))).toBe('max-plus');
    addToInventory(s.inventory, SHARD, 2);
    const two = up(up(s).state);
    expect(two.state.gear.plus[id]).toBe(maxPlus(data) + 2);
    expect(two.state.player.money).toBe(s.player.money);
    expect(itemCount(two.state, SHARD)).toBe(0);
    expect(statValue(two.state, data, 'combat.attack')).toBeGreaterThan(
      statValue(s, data, 'combat.attack'),
    );
    expect(no(up(two.state))).toBe('max-plus');
  });

  it('끝까지 올린 초전설 펫만 상한이 더 오르고, 그만큼 힘이 커진다', () => {
    const s = structuredClone(createInitialState(data, { seed: 'sun', now: 0 }));
    addToInventory(s.inventory, SHARD, 5);
    const def = data.petById['pet.firebird']!;
    const last = lastLevel(data, { def });
    const { no: bird } = addPet(s, data, def.id, { exp: xpForLevel(data, last + 100) });
    const raise = (x: GameState) => act(x, { type: 'pet/raise', pet: bird });
    expect(no(raise(s))).toBe('no-essence');
    s.pets.owned.find((p) => p.no === bird)!.cap = data.pets.grades.mythic.raise.cost.length;
    const pet = (x: GameState) => petOf(x, data, bird)!;
    expect(petLevel(data, pet(s))).toBe(last);
    const r = raise(s);
    expect(petLevel(data, pet(r.state))).toBe(last + 100);
    expect(itemCount(r.state, SHARD)).toBe(4);
    expect(duelPet(data, pet(r.state)).power).toBeCloseTo(duelPet(data, pet(s)).power * 1.05);
    expect(helpRate(data, pet(r.state))).toBeCloseTo(helpRate(data, pet(s)) * 1.05);
    // 레어 펫은 끝까지 올려도 조각을 쓰지 않는다
    const rare = data.pets.pets.find((p) => p.rarity === 'rare')!;
    const more = structuredClone(s);
    const { no: other } = addPet(more, data, rare.id);
    more.pets.owned.find((p) => p.no === other)!.cap = data.pets.grades.rare.raise.cost.length;
    expect(no(act(more, { type: 'pet/raise', pet: other }))).toBe('cap-max');
  });
});

describe('다섯 문 이어 달리기 (M8-11b)', () => {
  const { foes, rest } = data.abyss.trial;
  const ready = () => {
    const s = atHole();
    for (const f of data.fields.fields)
      for (const d of f.doors) if (d.guard?.rank === 'final') s.fields.doors[d.id] = 1;
    return s;
  };
  const reject = (s: GameState, a: Action) =>
    act(s, a).events.find((e) => e.type === 'action/rejected') ?? null;
  /** 문마다 맞은 수를 주고 끝까지 달린다 */
  const race = (from: GameState, hits: number[]) => {
    let now = act(from, { type: 'abyss/trial' }).state;
    let last;
    hits.forEach((n, i) => {
      if (i > 0) now = act(now, { type: 'abyss/down', boon: null }).state;
      const door = fieldTripFor(now, data)!.doors[0]!;
      expect(door.foeId).toBe(foes[i]);
      const r = act(now, { type: 'field/door', door: door.id, result: { ...win(20), hits: n } });
      last = r.events.find((e) => e.type === 'trial/passed');
      now = r.state;
    });
    return { now, last };
  };

  it('최종 보스 다섯을 모두 이겨야 시작할 수 있다', () => {
    const s = atHole();
    expect(trialLeft(s, data)).toHaveLength(4);
    expect(reject(s, { type: 'abyss/trial' })).toMatchObject({ reason: 'locked' });
    const late = ready();
    late.clock.hour = 21;
    expect(reject(late, { type: 'abyss/trial' })).toMatchObject({ reason: 'not-enough-time' });
  });

  it('체력을 이어 가며 잇달아 싸우고, 야영하거나 힘을 고를 수 없다', () => {
    const { now } = race(ready(), [3]);
    expect(reject(now, { type: 'field/camp' })).not.toBeNull();
    expect(reject(now, { type: 'abyss/down', boon: data.abyss.boons[0]!.id })).not.toBeNull();
    const next = act(now, { type: 'abyss/down', boon: null }).state;
    expect(next.fields.out!.hp).toBe(20 + Math.round(maxHpOf(now, data) * rest));
    // 싸우기 전에는 다음으로 못 간다
    expect(reject(next, { type: 'abyss/down', boon: null })).not.toBeNull();
    // 끝없는 굴의 기록은 그대로다
    expect(next.fields.abyss).toBe(0);
  });

  it('다 이기면 맞은 수가 기록되고 무지개 옷을 얻는다. 더 적게 맞아야 기록이 바뀐다', () => {
    const one = race(ready(), [1, 2, 0, 3, 4]);
    expect(one.last).toMatchObject({ won: true, first: true, best: true, hits: 10 });
    expect(wearsRobe(one.now)).toBe(true);
    expect(reject(one.now, { type: 'abyss/down', boon: null })).not.toBeNull();
    const back = act(one.now, { type: 'abyss/up' }).state;
    const two = race(back, [5, 5, 5, 5, 5]);
    expect(two.last).toMatchObject({ first: false, best: false });
    expect(two.now.stats[TRIAL_STAT.best]).toBe(10);
    const three = race(act(two.now, { type: 'abyss/up' }).state, [0, 0, 0, 0, 0]);
    expect(three.now.stats).toMatchObject({ [TRIAL_STAT.best]: 0, [TRIAL_STAT.wins]: 3 });
    const off = act(three.now, { type: 'self/robe', on: false }).state;
    expect(wearsRobe(off)).toBe(false);
    expect(reject(atHole(), { type: 'self/robe', on: true })).not.toBeNull();
  });
});
