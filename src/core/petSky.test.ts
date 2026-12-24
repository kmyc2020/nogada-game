/** 하늘 날기(M9-05 ③): 하루 한 번, 그날의 섬 셋 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { skyMap, SKY_SIZE } from '../minigames/sky/map';
import type { Action } from './actions';
import { addPet } from './pets';
import { skyBlock, skyIsles } from './petSky';
import { reduce } from './reducer';
import { itemCount } from './selectors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const start = (kind = 'pet.sky_horse') => {
  const s = createInitialState(data, { seed: 'sky', now: 0 });
  addPet(s, data, kind);
  return s;
};
const act = (s: GameState, a: Action) => {
  const r = reduce(s, a, data);
  const e = r.events[0];
  return { ...r, no: e?.type === 'action/rejected' ? e.reason : null };
};

describe('하늘 날기', () => {
  it('하늘을 나는 네 마리만 태워 준다', () => {
    const can = data.pets.pets.filter((p) => skyBlock(start(p.id), data, 1) === null);
    expect(can.map((p) => p.id).sort()).toEqual([
      'pet.baby_dragon',
      'pet.firebird',
      'pet.sky_horse',
      'pet.sky_whale',
    ]);
  });

  it('하루에 한 번 한 시간을 써서 날고, 섬마다 보물을 한 번 꺼낸다', () => {
    const s = start();
    const isles = skyIsles(s, data);
    expect(new Set(isles.map((x) => x.def.id)).size).toBe(3);
    expect(act(s, { type: 'sky/take', isle: isles[0]!.def.id }).no).toBe('nothing-here');
    let now = act(s, { type: 'sky/fly', pet: 1 }).state;
    expect(now.clock.hour).toBe(s.clock.hour + 1);
    for (const { def, loot } of isles) {
      const { itemId, qty } = loot[0]!;
      const had = itemCount(now, itemId);
      const r = act(now, { type: 'sky/take', isle: def.id });
      expect(r.events[0]).toMatchObject({ type: 'sky/taken', isle: def.id, first: true });
      now = r.state;
      // 섬이 남았으면 시간을 더 쓰지 않고 이어 난다
      const more = act(now, { type: 'sky/fly', pet: 1 });
      expect(more.no).toBe(now.pets.sky.got.length < 3 ? null : 'sky-done');
      expect(more.state.clock).toEqual(now.clock);
      expect(more.state.pets.sky).toEqual(now.pets.sky);
      expect(itemCount(now, itemId)).toBe(had + qty);
      expect(act(now, { type: 'sky/take', isle: def.id }).no).toBe('already-done');
    }
    const other = data.pets.sky.isles.find((x) => !isles.some((i) => i.def.id === x.id))!;
    expect(act(now, { type: 'sky/take', isle: other.id }).no).toBe('nothing-here');
    expect(now.pets.sky.seen).toHaveLength(3);
  });

  it('며칠이면 여덟 섬이 모두 한 번은 뜨고, 하루 보물은 지나치게 비싸지 않다', () => {
    const s = structuredClone(start());
    const seen = new Set<string>();
    let sum = 0;
    for (let day = 1; day <= 60; day++) {
      s.clock.day = day;
      for (const { def, loot } of skyIsles(s, data)) {
        if (day <= 20) seen.add(def.id);
        for (const l of loot) sum += data.itemById[l.itemId]!.basePrice! * l.qty;
      }
    }
    expect(seen.size).toBe(8);
    expect(sum / 60).toBeGreaterThan(4000);
    expect(sum / 60).toBeLessThan(9500);
  });

  it('섬·고리·먹구름이 하늘 안에 있고, 먹구름이 섬을 덮지 않는다', () => {
    for (let i = 0; i < 200; i++) {
      const { isles, rings, storms } = skyMap(`s${i}`, 3);
      for (const p of [...isles, ...rings, ...storms]) {
        expect(Math.min(p.x, p.y)).toBeGreaterThan(80);
        expect(Math.max(p.x, p.y)).toBeLessThan(SKY_SIZE - 80);
      }
      expect(storms.length).toBeGreaterThanOrEqual(6);
      for (const a of isles)
        for (const b of storms) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(200);
    }
  });
});
