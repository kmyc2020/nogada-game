import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { neighborsHere } from './neighbors';
import { createInitialState, type GameState } from './state';
import { whereabouts } from './whereabouts';
import { weatherOn } from './world';

const data = getGameData();
const town = (day: number, hour: number, seed = 'where'): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g4';
  s.clock = { day, hour, minute: 0 };
  Object.assign(s.stats, {
    'money.earned': 60_000,
    'rounds.job.fishing': 5,
    'rounds.job.workshop': 2,
    'rounds.job.haggle': 3,
    'rounds.job.dive': 1,
  });
  return s;
};
const HOURS = [8, 13, 18];

it('나와 있는 이웃은 저마다 자리가 하나씩 있고, 겹쳐 서지 않는다', () => {
  for (let day = 1; day <= 80; day++)
    for (const hour of HOURS) {
      const s = town(day, hour);
      const list = whereabouts(s, data);
      expect(list.map((w) => w.id)).toEqual(neighborsHere(s, data).map((n) => n.id));
      expect(new Set(list.map((w) => w.at.join())).size).toBe(list.length);
      for (const w of list)
        if (w.mate) expect(list.find((x) => x.id === w.mate)!.spot.id).toBe(w.spot.id);
      expect(whereabouts(s, data)).toEqual(list);
    }
});

it('때마다 다른 곳에 있고, 날마다 둘이 만나는 때가 있다', () => {
  const met = new Set<string>();
  const moves: number[] = [];
  for (let day = 1; day <= 80; day++) {
    const parts = HOURS.map((h) => whereabouts(town(day, h), data));
    for (const list of parts)
      for (const w of list) if (w.mate) met.add([w.id, w.mate].sort().join('+'));
    expect(parts.flat().some((w) => w.mate)).toBe(true);
    // 궂은 날에는 처마 밑의 둘 말고는 저마다 일터에 있다
    if (data.neighbors.whereabouts.rain.includes(weatherOn(data, town(day, 8).meta, day).id))
      continue;
    const moved = parts[0]!.filter((w, i) => w.spot.id !== parts[2]![i]!.spot.id);
    moves.push(moved.length);
  }
  expect(Math.min(...moves)).toBeGreaterThanOrEqual(1);
  expect(moves.reduce((a, b) => a + b, 0) / moves.length).toBeGreaterThanOrEqual(4);
  expect(met.size).toBeGreaterThanOrEqual(15);
});

it('비가 오면 트인 자리를 비우고, 겨울에는 물가에 없다', () => {
  let wet = 0;
  for (let day = 1; day <= 80; day++)
    for (const hour of HOURS) {
      const s = town(day, hour);
      const at = whereabouts(s, data).map((w) => w.spot.id);
      if (weatherOn(data, s.meta, day).wet) {
        wet++;
        for (const id of data.neighbors.whereabouts.open) expect(at).not.toContain(id);
      }
      if (day > 60) expect(at).not.toContain('spot.shore');
    }
  expect(wet).toBeGreaterThan(0);
});

it('이웃의 자리는 문 앞이나 사건이 벌어지는 곳과 떨어져 있다', () => {
  for (const spot of data.neighbors.spots) {
    const map = data.mapByRegion[spot.region]!;
    const busy = [
      ...map.places.map((p) => p.at),
      ...data.happenings.kinds.flatMap((k) =>
        k.spots?.[spot.region] ? [k.spots[spot.region]!.at] : [],
      ),
    ];
    for (const [x, y] of spot.at)
      for (const [a, b] of busy)
        expect(Math.hypot(a - x, b - y), `${spot.name} ${a},${b}`).toBeGreaterThan(48);
  }
});
