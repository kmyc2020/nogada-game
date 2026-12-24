/** 끝없는 굴의 규칙 (M8-11a) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import {
  ABYSS_HOLE,
  abyssCombat,
  abyssField,
  abyssStarts,
  boonOffer,
  boonSum,
  floorFoes,
  isAbyssOpen,
  startPicks,
  type AbyssRun,
} from './abyss';
import type { Action } from './actions';
import { maxHpOf } from './field';
import { fieldTripFor } from './fieldPlan';
import { standIn } from './field.testkit';
import { addToInventory } from './inventory';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { fieldWalk } from '../minigames/field/map';
import { canStand, findPath } from '../world/walk';

const data = getGameData();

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
  s.fields.out!.abyss = { floor: 1, day: 1, boons: [], picks: 0, beaten: [], ...run };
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

  it('이정표: 열 층의 보스를 이기면 다음에 그 아래부터 시작하고, 그만큼 힘을 고르고 들어간다', () => {
    const s = atHole();
    s.fields.abyss = 27;
    expect(abyssStarts(s, data)).toEqual([1, 11, 21]);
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
      expect(def.tips!.length).toBeGreaterThanOrEqual(3);
    }
  });
});
