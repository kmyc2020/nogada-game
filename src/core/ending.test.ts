/** M6-05·M6-06: 큰장 건립 → 엔딩 → 자유 플레이, 도감 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { collectibles, collection, isFound, itemSources } from './collection';
import { reduce } from './reducer';
import { makeSaveFile, readSaveText, saveFileToJson } from './save';
import { createInitialState, type GameState } from './state';
import { todos } from './todo';
import { endingWaits, finaleDay, isBuilt } from './works';

const data = getGameData();
const grand = data.works.projects.find((p) => p.finale)!;

const ready = (): GameState => {
  const s = createInitialState(data, { seed: 'end', now: 0 });
  s.player.gradeId = 'grade.g6';
  s.player.money = grand.money + 1000;
  s.inventory = grand.needs.map((n) => ({
    itemId: n.item ?? data.items.find((i) => i.category === n.category)!.id,
    qty: n.qty,
    age: 0,
    quality: n.quality,
  }));
  return s;
};
const act = (s: GameState, a: Parameters<typeof reduce>[1]) => reduce(s, a, data);
const build = (s0: GameState): GameState => {
  let s = act(s0, { type: 'project/fund', projectId: grand.id, amount: grand.money }).state;
  grand.needs.forEach((n, need) => {
    s = act(s, { type: 'project/deliver', projectId: grand.id, need, qty: n.qty }).state;
  });
  for (let i = 0; i < grand.days; i++) s = act(s, { type: 'day/sleep' }).state;
  return s;
};

describe('큰장과 엔딩', () => {
  it('마지막 등급에서만 지을 수 있다', () => {
    const s = ready();
    s.player.gradeId = 'grade.g5';
    const r = act(s, { type: 'project/fund', projectId: grand.id, amount: 1 });
    expect(r.events[0]).toMatchObject({ type: 'action/rejected', reason: 'locked' });
  });

  it('다 지으면 잔치가 기다리고, 보고 나면 깃발이 남아 다시 부르지 않는다', () => {
    const before = ready();
    expect(finaleDay(before, data)).toBeNull();
    expect(act(before, { type: 'ending/see' }).events[0]?.type).toBe('action/rejected');
    const s = build(before);
    expect(isBuilt(s, data, grand.id)).toBe(true);
    expect(finaleDay(s, data)).toBe(1 + grand.days);
    expect(endingWaits(s, data)).toBe(true);
    expect(todos(s, data)[0]).toMatchObject({ kind: 'ending', site: grand.id });
    const seen = act(s, { type: 'ending/see' }).state;
    expect(endingWaits(seen, data)).toBe(false);
    expect(todos(seen, data).some((t) => t.kind === 'ending')).toBe(false);
    // 저장하고 불러와도 그대로이고, 계속 놀 수 있다
    const loaded = readSaveText(saveFileToJson(makeSaveFile(seen, '0.0.0', 0)), data);
    if (!loaded.ok) throw new Error('불러오기 실패');
    expect(endingWaits(loaded.file.state, data)).toBe(false);
    const next = act(loaded.file.state, { type: 'day/sleep' });
    expect(next.state.clock.day).toBe(seen.clock.day + 1);
    expect(endingWaits(next.state, data)).toBe(false);
  });
});

describe('도감', () => {
  it('손에 넣거나 팔아 본 물건이 오르고, 다 팔아도 남는다', () => {
    let s = createInitialState(data, { seed: 'book', now: 0 });
    expect(collection(s, data).items.found).toBe(0);
    s.inventory = [{ itemId: 'fish.goby', qty: 3, age: 0, quality: 0 }];
    expect(isFound(s, 'fish.goby')).toBe(true);
    s = act(s, { type: 'market/sell', itemId: 'fish.goby', age: 0, qty: 3 }).state;
    expect(s.inventory).toHaveLength(0);
    expect(isFound(s, 'fish.goby')).toBe(true);
    expect(collection(s, data).items.found).toBe(1);
  });

  it('도감의 모든 물건은 얻을 곳이 적혀 있다', () => {
    for (const i of collectibles(data))
      expect(itemSources(data, i.id).length, i.id).toBeGreaterThan(0);
  });
});
