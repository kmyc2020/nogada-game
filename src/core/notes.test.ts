import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { fieldWalk } from '../minigames/field/map';
import { riddles as words } from '../ui/noteText';
import { makePoles } from '../minigames/wild/forest';
import { LEAP } from '../minigames/wild/leap';
import { buildWalkMap, canStand, findPath, placeNear } from '../world/walk';
import { addToInventory } from './inventory';
import { bottleAt, digAt, noteCount, rollNote } from './notes';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { riddles, pictures, fromDay, restDays, easy, prizes, shore, region } = data.notes;
const WELL = riddles[0]!;
const start = (edit?: (s: GameState) => void) => {
  const s = structuredClone(createInitialState(data, { seed: 'note', now: 0 }));
  s.clock.day = fromDay;
  edit?.(s);
  return s;
};
const holding = (id: string, edit?: (s: GameState) => void) =>
  start((s) => {
    s.note = { id, held: true, day: 0, found: [] };
    edit?.(s);
  });
const dig = (s: GameState, x: number, y: number) => reduce(s, { type: 'note/dig', x, y }, data);

describe('떠내려온 쪽지 (M9-30i)', () => {
  it('fromDay부터 떠내려오고, 처음 몇은 사는 마을의 수수께끼다', () => {
    const early = start((s) => (s.clock.day = fromDay - 1));
    expect(rollNote(early, data).id).toBeNull();
    for (let i = 0; i < 20; i++) {
      const s = start((x) => {
        x.meta.seed = `n${i}`;
        x.note.found = pictures.slice(0, easy - 1).map((p) => p.id);
      });
      const { id } = rollNote(s, data);
      expect(riddles.find((r) => r.id === id)?.region).toBe(region);
    }
  });

  it('다 찾으면 더 떠내려오지 않고, 이미 온 병은 줍기 전까지 그대로다', () => {
    const all = [...riddles, ...pictures].map((n) => n.id);
    expect(all).toHaveLength(noteCount(data));
    expect(new Set(all).size).toBe(all.length);
    expect(
      rollNote(
        start((s) => (s.note.found = all)),
        data,
      ).id,
    ).toBeNull();
    const s = start((x) => (x.note = { id: WELL.id, held: false, day: 0, found: [] }));
    expect(rollNote(s, data)).toEqual(s.note);
    expect(shore).toContainEqual(bottleAt(s, data));
    const taken = reduce(s, { type: 'note/take' }, data).state;
    expect(taken.note.held).toBe(true);
    expect(bottleAt(taken, data)).toBeNull();
  });

  it('틀린 곳을 파면 잃는 것이 없고, 맞는 곳을 파면 상자가 나온다', () => {
    const [x, y, w, h] = WELL.box!;
    const s = holding(WELL.id);
    const miss = dig(s, x, y - 1000);
    expect(miss.events).toEqual([{ type: 'note/dug', near: false }]);
    expect({ ...miss.state, log: s.log }).toEqual(s);
    expect(dig(s, x - data.notes.near + 1, y).events).toEqual([{ type: 'note/dug', near: true }]);
    const { state, events } = dig(s, x + w / 2, y + h);
    const e = events.find((v) => v.type === 'note/found')!;
    expect(e).toMatchObject({ id: WELL.id, prize: null });
    expect(state.player.money).toBeGreaterThan(s.player.money);
    expect(state.inventory.length).toBeGreaterThan(0);
    expect(state.note).toEqual({
      id: null,
      held: false,
      day: fromDay + restDays,
      found: [WELL.id],
    });
  });

  it('창고가 차 있으면 쪽지를 그대로 지닌다', () => {
    const s = holding(WELL.id, (x) => addToInventory(x.inventory, 'junk.driftwood', 5000));
    const { state, events } = dig(s, WELL.box![0], WELL.box![1]);
    expect(events).toMatchObject([{ type: 'action/rejected', reason: 'storage-full' }]);
    expect(state.note).toEqual(s.note);
  });

  it('숲을 걷는 중에도 그림의 자리를 파낼 수 있고, 나온 것은 배낭에 든다', () => {
    const pic = pictures.find((p) => p.id === 'note.pic_bamboo')!;
    const home = holding(pic.id, (s) => {
      s.player.gradeId = 'grade.g2';
      s.tools.owned.push('tool.weapon.sword1');
      s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
    });
    const enter = { type: 'field/enter' as const, to: pic.where, foods: [], bombs: 0 };
    const out = reduce(home, enter, data).state;
    expect(out.fields.out?.at).toBe(pic.where);
    const { state, events } = dig(out, ...pic.at);
    const e = events.find((v) => v.type === 'note/found');
    expect(e).toMatchObject({ id: pic.id });
    expect(Object.keys(state.fields.out!.bag)).toHaveLength(1);
  });

  it('모르는 쪽지는 도로 띄워 보내고 다른 날 다른 것을 기다린다', () => {
    const { state } = reduce(holding(WELL.id), { type: 'note/drop' }, data);
    expect(state.note).toEqual({ id: null, held: false, day: fromDay + 1, found: [] });
  });

  it('정해진 수를 찾으면 집 장식을 얻는다', () => {
    for (const p of prizes) {
      const found = [...riddles, ...pictures].slice(1, p.after).map((n) => n.id);
      const s = holding(WELL.id, (x) => (x.note.found = found));
      const e = dig(s, WELL.box![0], WELL.box![1]).events.find((v) => v.type === 'note/found');
      expect(e).toMatchObject({ prize: p.id });
    }
  });

  it('수수께끼마다 글이 있고, 문에 걸리지 않고 파낼 자리까지 걸어갈 수 있다', () => {
    expect(Object.keys(words).sort()).toEqual(riddles.map((r) => r.id).sort());
    for (const r of riddles) {
      const def = data.mapByRegion[r.region]!;
      const walk = buildWalkMap(def, 10);
      const s = holding(r.id, (x) => (x.player.regionId = r.region));
      const [sx, sy] = def.spawn;
      let ok = false;
      for (let x = 20; x < def.width && !ok; x += 14)
        for (let y = 20; y < def.height && !ok; y += 14) {
          if (digAt(s, data, x, y) !== 'found' || placeNear(def, { x, y })) continue;
          if (!canStand(def, x, y, 10)) continue;
          const end = findPath(walk, { x: sx, y: sy }, { x, y })?.at(-1);
          ok = !!end && Math.hypot(end.x - x, end.y - y) < 12;
        }
      expect(ok, r.id).toBe(true);
    }
  });

  it('그림의 자리는 어디나 걸어서 닿는다', () => {
    for (const p of pictures) {
      const field = data.fieldById[p.where];
      const def = (field ?? data.mapByRegion[p.where])!;
      const walk = field ? fieldWalk(field, 11) : buildWalkMap(data.mapByRegion[p.where]!, 10);
      const [x, y] = p.at;
      const end = findPath(walk, { x: def.spawn[0], y: def.spawn[1] }, { x, y })?.at(-1);
      expect(end && Math.hypot(end.x - x, end.y - y), p.id).toBeLessThan(data.notes.reach);
    }
  });

  it('휘는 대나무 곁에는 묻지 않는다. 땅을 파려다 대나무를 껴안는다(M9-98)', () => {
    for (const p of pictures) {
      if (!data.fieldById[p.where]?.owner) continue;
      for (const pole of makePoles())
        expect(Math.hypot(pole.x - p.at[0], pole.y - p.at[1]), p.id).toBeGreaterThan(
          LEAP.grab + 50,
        );
    }
  });
});
