/** 특이한 적 여덟(M8-08d ③): 가끔 오늘의 적 하나를 대신해 나오고 귀한 것을 꼭 준다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import { rarityOf } from './rarity';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { odd } = data.fields.params;
const foeOf = (id: string) => combatOf(data.combat).enemies.find((e) => e.id === id)!;
const DAYS = 300;
const odds = new Map(
  data.jobs.explore.sites.flatMap((s) =>
    s.rooms.flatMap((r) => (r.kind === 'fight' && r.odd ? [[r.id, r] as const] : [])),
  ),
);

/** 그날 그 필드에 처음 들어선 상태 */
function enter(day: number, game = data): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'odd', now: 0 }));
  s.player.gradeId = 'grade.g2';
  s.clock.day = day;
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  return reduce(s, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 }, game).state;
}
const days = Array.from({ length: DAYS }, (_, i) => enter(i + 1));
const foesOf = (s: GameState) => s.fields.days['field.bamboo']!.foes;

describe('특이한 적(M8-08d)', () => {
  it('여덟이고 저마다 빛깔과 보통 적에게 없는 버릇이 하나 있다', () => {
    expect(odds.size).toBe(8);
    for (const { foe, odd: like } of odds.values()) {
      const base = data.jobs.explore.sites.flatMap((s) => s.rooms).find((r) => r.id === like)!;
      if (base.kind !== 'fight') throw new Error('싸움터가 아니다');
      const def = foeOf(foe);
      const usual = new Set(foeOf(base.foe).moves.map((m) => m.id));
      expect(def.tint).toBeDefined();
      expect(def.moves.filter((m) => !usual.has(m.id))).toHaveLength(1);
    }
  });

  it('이레에 하루쯤, 한 번에 하나만 나오고 그 숲에 사는 것이다', () => {
    const met = days.map((s) => foesOf(s).filter((f) => odds.has(f.room)));
    expect(Math.max(...met.map((m) => m.length))).toBe(1);
    const share = met.filter((m) => m.length > 0).length / DAYS;
    expect(Math.abs(share - odd.chance)).toBeLessThan(0.07);
    expect(new Set(met.flat().map((f) => f.room))).toEqual(
      new Set(['room.odd_silver_raccoon', 'room.odd_king_hedgehog']),
    );
    for (const f of met.flat())
      expect(f.loot.some((l) => rarityOf(data, l.itemId) === 'rare')).toBe(true);
  });

  it('바뀐 적이 품고 있던 귀환 주문서는 그대로 남는다', () => {
    const none = { ...data.fields.params, odd: { chance: 0, scent: 0 } };
    const plain = { ...data, fields: { ...data.fields, params: none } };
    const scrolls = (s: GameState) => foesOf(s).filter((f) => f.scroll).length;
    for (const [i, s] of days.entries()) expect(scrolls(s)).toBe(scrolls(enter(i + 1, plain)));
  });

  it('이기면 경험치와 사냥꾼 명성이 더 오른다', () => {
    const s = days.find((x) => foesOf(x).some((f) => odds.has(f.room)))!;
    const foe = foesOf(s).findIndex((f) => odds.has(f.room));
    const { state, events } = reduce(
      s,
      { type: 'field/fight', foe, result: { outcome: 'won', hp: 1, ate: 0, bombs: 0 } },
      data,
    );
    expect(events[0]).toMatchObject({ outcome: 'won', rank: 'odd' });
    expect(state.self.xp - s.self.xp).toBe(data.level.xp.odd - data.level.xp.fight);
    expect(state.fame.points[data.fameByJob[data.jobs.explore.id]!.id]).toBe(data.fame.points.odd);
  });
});
