import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { affairWords } from '../ui/affairText';
import { isPerson } from '../ui/windows/affairArt';
import { buildWalkMap, findPath } from '../world/walk';
import { affairBlock, affairHere, affairKeeps, affairShare, rollAffair } from './affairs';
import { addToInventory } from './inventory';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { list, fromDay, restDays, region } = data.affairs;
const start = (id: string | null, step = 'a', edit?: (s: GameState) => void) => {
  const s = structuredClone(createInitialState(data, { seed: 'affair', now: 0 }));
  s.clock.day = 10;
  s.affair = { id, step: id ? step : '', day: 10, ended: {} };
  edit?.(s);
  return s;
};
/** 고르기에 드는 것을 딱 맞게 쥐여 주고 고른다 */
const pickAt = (id: string, step: string, pick: number) => {
  const def = list.find((a) => a.id === id)!;
  const p = def.steps[step]!.picks[pick]!;
  const s = start(id, step, (x) => {
    if (p.give) addToInventory(x.inventory, p.give.item, p.give.qty);
    x.player.money = (p.pay ?? 0) * affairShare(x, data);
  });
  return { def, p, before: s, ...reduce(s, { type: 'affair/pick', step, pick }, data) };
};
const owned = (s: GameState, id: string) =>
  s.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);

describe('며칠 이어지는 사건 (M9-30h)', () => {
  it('fromDay부터 하나씩 생기고, 여섯을 다 보면 더 생기지 않는다', () => {
    const at = (day: number, ended = {}) => {
      const s = start(null);
      s.clock.day = day;
      s.affair = { id: null, step: '', day: 0, ended };
      return rollAffair(s, data).id;
    };
    expect(at(fromDay - 1)).toBeNull();
    expect(at(fromDay)).not.toBeNull();
    const but = Object.fromEntries(list.slice(1).map((a) => [a.id, 'x']));
    expect(at(40, but)).toBe(list[0]!.id);
    expect(at(40, { ...but, [list[0]!.id]: 'x' })).toBeNull();
  });

  it('모든 단계의 모든 고르기가 다음 단계나 끝으로 이어진다', () => {
    for (const a of list)
      for (const [step, { picks }] of Object.entries(a.steps))
        picks.forEach((p, i) => {
          const { before, state, events } = pickAt(a.id, step, i);
          const label = `${a.id}/${step}/${i}`;
          if (p.give)
            expect(owned(state, p.give.item), label).toBe(
              p.end && a.ends[p.end]!.item?.item === p.give.item ? a.ends[p.end]!.item!.qty : 0,
            );
          if (p.to) {
            expect(state.affair, label).toMatchObject({ id: a.id, step: p.to });
            expect(affairHere(state, data) !== null, label).toBe(!!p.now);
            return;
          }
          const end = a.ends[p.end!]!;
          expect(
            events.some((e) => e.type === 'affair/ended'),
            label,
          ).toBe(true);
          expect(state.player.money, label).toBe(end.pay * affairShare(before, data));
          expect(state.affair.ended[a.id], label).toBe(p.end);
          expect(state.affair.day, label).toBe(10 + restDays + 1);
          if (end.item) expect(owned(state, end.item.item), label).toBe(end.item.qty);
          expect(affairKeeps(state, data).length, label).toBe(end.keep ? 1 : 0);
        });
  });

  it('다음 날로 넘어간 단계는 자고 나야 만나고, 안 가도 기다린다', () => {
    let s = pickAt('affair.boat', 'a', 1).state;
    expect(affairHere(s, data)).toBeNull();
    for (let i = 0; i < 4; i++) {
      s = reduce(s, { type: 'day/sleep' }, data).state;
      expect(affairHere(s, data)?.step).toBe(list[0]!.steps.leak);
    }
  });

  it('물건이나 돈이 모자라거나, 지난 단계를 누르거나, 다른 마을이면 바뀌지 않는다', () => {
    const night = start('affair.boat', 'found');
    const give = reduce(night, { type: 'affair/pick', step: 'found', pick: 0 }, data);
    expect(give.events[0]).toMatchObject({ type: 'action/rejected', reason: 'not-enough-items' });
    expect(give.state).toEqual(night);
    const poor = start('affair.letter', 'reply', (s) => (s.player.money = 0));
    expect(
      affairBlock(
        poor,
        data,
        list.find((a) => a.id === 'affair.letter')!,
        affairHere(poor, data)!.step.picks[1]!,
      ),
    ).toBe('not-enough-money');
    const late = reduce(night, { type: 'affair/pick', step: 'a', pick: 0 }, data);
    expect(late.events[0]).toMatchObject({ type: 'action/rejected' });
    const away = start('affair.boat', 'a', (s) => (s.player.regionId = 'region.soljae'));
    expect(affairHere(away, data)).toBeNull();
  });

  it('말과 단추와 그림이 데이터와 짝이 맞는다', () => {
    expect(Object.keys(affairWords).sort()).toEqual(list.map((a) => a.id).sort());
    for (const a of list) {
      const w = affairWords[a.id]!;
      expect(Object.keys(w.steps).sort()).toEqual(Object.keys(a.steps).sort());
      expect(Object.keys(w.ends).sort()).toEqual(Object.keys(a.ends).sort());
      for (const [id, s] of Object.entries(a.steps)) {
        expect(w.steps[id]!.picks.length, `${a.id}/${id}`).toBe(s.picks.length);
        expect(w.steps[id]!.who.every(isPerson), `${a.id}/${id}`).toBe(true);
      }
    }
  });

  it('서 있는 자리마다 걸어서 닿는다', () => {
    const def = data.maps.maps.find((m) => m.region === region)!;
    const map = buildWalkMap(def, data.maps.walk.radius);
    const [x, y] = def.spawn;
    for (const a of list)
      for (const [id, { at }] of Object.entries(a.steps)) {
        const to = findPath(map, { x, y }, { x: at[0], y: at[1] })?.at(-1);
        expect(to && Math.hypot(to.x - at[0], to.y - at[1]), `${a.id}/${id}`).toBeLessThan(10);
      }
  });
});
