import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { withTrait } from './duel';
import { combatOf } from '../data/foes';
import { fighterOf } from './fighter';
import {
  canHeat,
  forgeCost,
  forgedShape,
  forgeSeed,
  gainAt,
  SPOTS,
  shapeMods,
  shapeWord,
  startForge,
  strike,
  willCrack,
  withShape,
  type ForgeGame,
  type Spot,
  type Strike,
} from './forge';
import { reduce } from './reducer';
import { createInitialState } from './state';
import { addToInventory } from './inventory';

const data = getGameData();
const { forge } = data.gear;
const SWORD = 'tool.weapon.sword1';

function smithy() {
  const s = createInitialState(data, { seed: 'forge', now: 0 });
  s.player.money = 100_000;
  s.tools.owned.push(SWORD);
  s.tools.equipped[forge.slot] = SWORD;
  for (const { item } of forge.items) addToInventory(s.inventory, item, 20);
  return s;
}
const play = (seed: string, pick: (g: ForgeGame) => Strike) => {
  let g = startForge(forge, seed);
  while (!g.over) g = strike(g, pick(g));
  return g;
};

describe('달구고 두드리기(M9-20a)', () => {
  it('식을수록 덜 늘고, 빛나는 자리는 두 배, 같은 자리 세 번째는 금이 간다', () => {
    let g: ForgeGame = { ...startForge(forge, 'a'), glow: Array<Spot>(15).fill(2) };
    expect(gainAt(g, 0)).toBe(forge.gain[0]);
    expect(gainAt(g, 2)).toBe(forge.gain[0]! * 2);
    g = strike(strike(g, 0), 0);
    expect(willCrack(g, 0)).toBe(true);
    const before = g.points[0];
    g = strike(g, 0);
    expect(g.points[0]).toBe(before - forge.crackLoss);
    expect(g.beat!.crack).toBe(true);
    expect(willCrack(g, 0)).toBe(false);
  });

  it('다시 달구면 금 걱정이 풀리고, 달굼이 다하면 끝난다', () => {
    let g = strike(strike(startForge(forge, 'b'), 1), 1);
    expect(willCrack(g, 1)).toBe(true);
    g = strike(g, 'heat');
    expect([g.heat, g.hit, willCrack(g, 1)]).toEqual([1, 0, false]);
    expect(canHeat(g)).toBe(false);
    g = strike(strike(g, 0), 'heat');
    g = strike(g, 0);
    expect(strike(g, 'heat')).toBe(g);
  });

  it('한쪽만 노리면 끝 단계에 닿고, 막 두드리면 못 닿는다', () => {
    let top = 0;
    let wild = 0;
    for (let i = 0; i < 200; i++) {
      const aim = play(`s${i}`, (g) => (willCrack(g, 0) ? 1 : 0));
      const mash = play(`s${i}`, () => 0);
      if (aim.points[0] >= forge.tiers[2]) top++;
      if (mash.points[0] >= forge.tiers[2]) wild++;
    }
    expect(top).toBeGreaterThan(140);
    expect(wild).toBeLessThan(60);
  });

  it('값을 내고 코어가 모양을 다시 계산한다. 마음에 안 들면 있던 모양을 둔다', () => {
    const s = smithy();
    const strikes: Strike[] = [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0];
    const cost = forgeCost(s, data, data.toolById[SWORD]!);
    const want = forgedShape(forge, forgeSeed(s, SWORD), strikes);
    const one = reduce(s, { type: 'gear/forge', toolId: SWORD, strikes, keep: true }, data);
    expect(one.state.gear.shape[SWORD]).toEqual(want);
    expect(one.state.player.money).toBe(s.player.money - cost.money);
    expect(forgeSeed(one.state, SWORD)).not.toBe(forgeSeed(s, SWORD));
    const two = reduce(
      one.state,
      { type: 'gear/forge', toolId: SWORD, strikes: [2], keep: false },
      data,
    );
    expect(two.state.gear.shape[SWORD]).toEqual(want);
    expect(two.state.player.money).toBe(one.state.player.money - cost.money);
  });

  it('재료가 없거나 무기가 아니면 두드릴 수 없다', () => {
    const s = smithy();
    s.inventory = [];
    const go = (toolId: string) =>
      reduce(s, { type: 'gear/forge', toolId, strikes: [0], keep: true }, data);
    expect(go(SWORD).state).toBe(s);
    expect(go('tool.rod.bamboo').state).toBe(s);
  });

  it('모양이 싸움에 나온다: 무거우면 모아치기, 날카로우면 치기, 길면 닿는 거리', () => {
    const s = smithy();
    const base = combatOf(data.combat);
    const armed = (shape: [number, number, number]) => {
      s.gear.shape[SWORD] = shape;
      const f = fighterOf(s, data)!;
      return withShape(withTrait(base, f.trait), f.shape).weapons[0]!;
    };
    const plain = base.weapons[0]!;
    expect(armed([0, 0, 0])).toBe(plain);
    expect(armed([3, 0, 0]).heavy.damage).toBeGreaterThan(plain.heavy.damage * 1.2);
    expect(armed([0, 3, 0]).light.damage).toBeGreaterThan(plain.light.damage * 1.1);
    const long = armed([0, 0, 3]);
    expect(long.light.reach).toBeGreaterThan(plain.light.reach);
    expect(long.light.damage).toBe(plain.light.damage);
    for (const spot of SPOTS) {
      const shape: [number, number, number] = [1, 1, 1];
      shape[spot] = 2;
      expect(shapeWord(data, shape)).toBe(forge.ways[spot]!.word);
    }
    expect(shapeWord(data, [2, 2, 2])).toBe(forge.even);
  });

  it('활은 끝을 두드리면 화살이 빨라지고 가까이서도 덜 약하다', () => {
    const bow = (tip: number) =>
      withShape(combatOf(data.combat), shapeMods(data, [0, 0, tip])).weapons.find((w) => w.bow)!
        .bow!;
    expect(bow(3).speed).toBeGreaterThan(bow(0).speed);
    expect(bow(3).near).toBeLessThan(bow(0).near);
  });
});
