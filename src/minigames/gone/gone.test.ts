import { describe, expect, it } from 'vitest';
import maps from '../../data/maps.json';
import type { RegionMap } from '../../data';
import { goneText } from '../../ui/goneText';
import { buildWalkMap, canStand, findPath } from '../../world/walk';
import { BED, DIG, LINES, PAGES, PEOPLE, TRAIL, withoutInn } from './plan';

const region = maps.maps.find((m) => m.region === 'region.mulbitnaru') as unknown as RegionMap;
const map = buildWalkMap(withoutInn(region), maps.walk.radius);

describe('달래가 사라지는 아침', () => {
  it('주막 자리는 비어서 그 안에 선다', () => {
    expect(canStand(region, BED.x, BED.y, maps.walk.radius)).toBe(false);
    for (const p of [BED, DIG]) expect(canStand(map.def, p.x, p.y, maps.walk.radius)).toBe(true);
  });
  it('누운 자리에서 모든 사람과 샛길까지 걸어간다', () => {
    for (const p of [...PEOPLE, DIG, TRAIL]) {
      expect(canStand(map.def, p.x, p.y, maps.walk.radius), JSON.stringify(p)).toBe(true);
      const path = findPath(map, BED, p);
      expect(path, JSON.stringify(p)).not.toBeNull();
    }
  });
  it('사람과 봇짐의 글이 빠짐없이 있다', () => {
    const labels: Record<string, string> = goneText.labels;
    for (const p of PEOPLE) {
      expect(labels[`who.${p.id}`]).toBeTruthy();
      for (let i = 1; i <= LINES[p.id]; i++) expect(labels[`say.${p.id}.${i}`]).toBeTruthy();
      expect(labels[`say.${p.id}.${LINES[p.id] + 1}`]).toBeUndefined();
    }
    for (const p of PAGES) {
      expect(labels[`page.${p}`]).toBeTruthy();
      expect(labels[`note.${p}`]).toBeTruthy();
    }
  });
});
