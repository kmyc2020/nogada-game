import { describe, expect, it } from 'vitest';
import maps from '../../data/maps.json';
import { rimeText } from '../../ui/rimeText';
import { buildWalkMap, canStand, findPath } from '../../world/walk';
import { HEARTH, HOME, HOUSES, LAND, LINES, PEOPLE, ROADS, START } from './plan';

const r = maps.walk.radius;
const map = buildWalkMap(LAND, r);

describe('서리 마을', () => {
  it('집 여덟, 길 셋', () => {
    expect(HOUSES).toHaveLength(8);
    expect(ROADS.map((x) => x.id).sort()).toEqual(['cave', 'ridge', 'river']);
  });
  it('들어온 길에서 모든 사람과 나뭇가지와 못가까지 걸어간다', () => {
    for (const p of [HOME, HEARTH, ...PEOPLE, ...ROADS.map((x) => x.twig)]) {
      expect(canStand(LAND, p.x, p.y, r), JSON.stringify(p)).toBe(true);
      expect(findPath(map, START, p), JSON.stringify(p)).not.toBeNull();
    }
  });
  it('사람과 길의 글이 빠짐없이 있다', () => {
    const labels: Record<string, string> = rimeText.labels;
    for (const p of PEOPLE) {
      expect(labels[`who.${p.id}`]).toBeTruthy();
      for (let i = 1; i <= LINES[p.id]; i++) expect(labels[`say.${p.id}.${i}`]).toBeTruthy();
      expect(labels[`say.${p.id}.${LINES[p.id] + 1}`]).toBeUndefined();
    }
    for (const x of ROADS) expect(labels[`road.${x.id}`]).toBeTruthy();
  });
});
