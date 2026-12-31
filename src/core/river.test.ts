import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { riverData, type IceSite, type RiverRoom } from '../data/river';
import { flickFoes } from './flick';
import { reduce } from './reducer';
import {
  batFriend,
  bellyAt,
  KIT_PET,
  riverMarks,
  bearFriend,
  giantFriend,
  smeltFriend,
  riverFish,
  riverOpen,
  riverTold,
} from './river';
import { riverKit } from './riverKit';
import { makeSaveFile, readSaveText, saveFileToJson } from './save';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const won = (s: GameState, room: RiverRoom) => reduce(s, { type: 'river/won', room }, data);
const qty = (s: GameState) =>
  s.inventory.filter((x) => riverData.fish.includes(x.itemId)).reduce((n, x) => n + x.qty, 0);
function arrive() {
  const fresh = createInitialState(data, { seed: 'river', now: 0 });
  const s = reduce(fresh, { type: 'debug/set-grade', gradeId: 'grade.g4' }, data).state;
  const trip = reduce(s, { type: 'travel/go', to: riverData.region }, data).state;
  expect(won(trip, 0).state).toEqual(trip);
  return reduce(trip, { type: 'debug/set-grade', gradeId: 'grade.g5' }, data).state;
}

it('첫날 상태에서 큰상인이 되면 첫 판부터 차례로 열리고, 곰을 이기면 온천에 알까기 상대로 온다', () => {
  const s = arrive();
  expect([0, 1, 2].map((r) => riverOpen(s, r as RiverRoom))).toEqual([true, false, false]);
  expect(won(s, 1).state).toEqual(s);
  expect(flickFoes(s).map((f) => f.id)).toEqual(['granpa', 'kid']);
  expect(reduce(s, { type: 'flick/won', id: 'bear' }, data).state).toEqual(s);
  const told = reduce(s, { type: 'river/start', room: 0 }, data).state;
  expect([riverTold(s, 0), riverTold(told, 0), riverTold(told, 1)]).toEqual([false, true, false]);
  const end = won(won(won(told, 0).state, 1).state, 2);
  expect(end.events).toContainEqual({ type: 'river/prize', first: true, item: null, full: false });
  expect(bearFriend(end.state)).toBe(true);
  expect(flickFoes(end.state).map((f) => f.id)).toEqual(['granpa', 'kid', 'bear']);
  expect(end.state.clock).toEqual(s.clock);
  expect(end.state.player.money).toBe(s.player.money);
  const saved = readSaveText(saveFileToJson(makeSaveFile(end.state, '1.63.0', 1)), data);
  expect(saved.ok && bearFriend(saved.file.state)).toBe(true);
});

it('곰은 다음 날부터 하루 한 마리씩 그날 낚은 것을 주고, 창고가 차면 몫이 남는다', () => {
  let s = won(won(won(arrive(), 0).state, 1).state, 2).state;
  expect(riverFish(s)).toBeNull();
  expect(qty(won(s, 2).state)).toBe(qty(s));
  s = reduce(s, { type: 'day/sleep' }, data).state;
  const fish = riverFish(s)!;
  expect(data.itemById[fish]).toBeDefined();
  const one = won(s, 2);
  expect(one.events).toContainEqual({ type: 'river/prize', first: false, item: fish, full: false });
  expect(qty(one.state)).toBe(qty(s) + 1);
  expect(qty(won(one.state, 2).state)).toBe(qty(s) + 1);
  const stuffed = structuredClone(s);
  stuffed.inventory.push({ itemId: fish, qty: 999999, age: 0, quality: 0 });
  const r = won(stuffed, 2);
  expect(r.events).toContainEqual({ type: 'river/prize', first: false, item: null, full: true });
  expect(riverFish(r.state)).toBe(fish);
});

it('들고 가는 힘은 해 본 판보다 약해지지 않고 두 배를 넘지 않는다', () => {
  const s = structuredClone(arrive());
  expect(riverKit(s, data)).toBeNull();
  const arms = data.tools.filter((t) => t.slot === data.gear.forge.slot);
  expect(arms.length).toBeGreaterThan(3);
  for (const { id } of arms) {
    s.tools.equipped[data.gear.forge.slot] = id;
    const kit = riverKit(s, data)!;
    expect(kit.might).toBeGreaterThanOrEqual(1);
    expect(kit.might).toBeLessThanOrEqual(2);
    expect(kit.hurt).toBeLessThanOrEqual(1);
  }
});

it('얼음 동굴도 차례로 열리고, 곰과 박쥐를 다 이겨야 큰 빙어가 나온다', () => {
  const go = (s: GameState, site: IceSite, room: RiverRoom) =>
    reduce(s, { type: 'river/won', site, room }, data);
  let s = arrive();
  expect([0, 1, 2].map((r) => riverOpen(s, r as RiverRoom, 'cave'))).toEqual([true, false, false]);
  for (const r of [0, 1, 2] as const) s = go(s, 'cave', r).state;
  expect([batFriend(s), bearFriend(s), riverOpen(s, 0, 'smelt')]).toEqual([true, false, false]);
  expect(go(s, 'smelt', 0).state).toEqual(s);
  for (const r of [0, 1, 2] as const) s = go(s, 'river', r).state;
  // 박쥐는 다음 날부터 주운 것을 주고, 큰 빙어는 처음부터 뱉는다
  expect([riverFish(s, 'cave'), riverOpen(s, 0, 'smelt')]).toEqual([null, true]);
  const gift = riverFish(s, 'smelt')!;
  const count = (x: GameState, id: string) =>
    x.inventory.filter((i) => i.itemId === id).reduce((n, i) => n + i.qty, 0);
  const end = go(s, 'smelt', 0);
  expect(end.events).toContainEqual({
    type: 'river/prize',
    first: true,
    item: gift,
    full: false,
    kit: true,
  });
  expect(count(end.state, gift)).toBe(count(s, gift) + 1);
  expect(smeltFriend(end.state)).toBe(true);
  expect(count(go(end.state, 'smelt', 0).state, gift)).toBe(count(end.state, gift));
  s = reduce(end.state, { type: 'day/sleep' }, data).state;
  expect(riverFish(s, 'cave')).not.toBeNull();
});

it('눈보라 능선은 무기 없이도 차례로 열리고, 눈거인은 다음 날부터 하루 하나씩 준다', () => {
  const go = (s: GameState, room: RiverRoom) =>
    reduce(s, { type: 'river/won', site: 'ridge', room }, data);
  let s = arrive();
  expect(go(s, 2).state).toEqual(s);
  s = go(go(s, 0).state, 1).state;
  expect(giantFriend(s)).toBe(false);
  s = go(s, 2).state;
  expect([giantFriend(s), riverFish(s, 'ridge'), riverOpen(s, 0, 'smelt')]).toEqual([
    true,
    null,
    false,
  ]);
  s = reduce(s, { type: 'day/sleep' }, data).state;
  const gift = riverFish(s, 'ridge')!;
  const end = go(s, 2);
  expect(end.events).toContainEqual({ type: 'river/prize', first: false, item: gift, full: false });
  expect(riverFish(end.state, 'ridge')).toBeNull();
});

it('삼켜진 방을 기억하고, 흰 담비는 처음 한 번만 따라온다. 뱃속이 없던 때 이긴 저장도 다음에 얻는다', () => {
  const s = structuredClone(arrive());
  expect(reduce(s, { type: 'river/gulped', room: 0 }, data).state).toEqual(s);
  for (const site of ['river', 'cave'] as const)
    for (const r of [0, 1, 2] as const) s.stats[riverMarks.wonKey(r, site)] = 1;
  s.stats['smelt.0'] = 4;
  expect(bellyAt(s)).toBeNull();
  const inside = reduce(s, { type: 'river/gulped', room: 1 }, data).state;
  expect(bellyAt(inside)).toBe(1);
  const out = reduce(inside, { type: 'river/won', site: 'smelt', room: 0 }, data);
  const kits = (x: GameState) => x.pets.owned.filter((p) => p.kind === KIT_PET);
  expect([bellyAt(out.state), kits(out.state).length]).toEqual([null, 1]);
  expect(out.events).toContainEqual(expect.objectContaining({ first: false, kit: true }));
  const gone = structuredClone(out.state);
  gone.pets.owned = gone.pets.owned.filter((p) => p.kind !== KIT_PET);
  gone.stats[`pets.sent.${KIT_PET}`] = 1;
  for (const x of [out.state, gone]) {
    const next = reduce(x, { type: 'river/won', site: 'smelt', room: 0 }, data);
    expect(kits(next.state)).toHaveLength(kits(x).length);
  }
});
