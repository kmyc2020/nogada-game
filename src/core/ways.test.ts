import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { fillFieldProps } from '../data/fieldProps';
import { fieldWalk } from '../minigames/field/map';
import { canStand, findPath } from '../world/walk';
import type { Action } from './actions';
import { roomPieces } from './fair';
import { standIn } from './field.testkit';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { minutesLeftOf } from './time';
import { isWayOpen, wayHere, wayNews, wayVisit } from './ways';

const data = getGameData();
fillFieldProps(data);
const { seasonLength, seasons } = data.game.calendar;
const YEAR = seasonLength * seasons.length;
const dayOf = (season: string) => seasons.findIndex((s) => s.id === season) * seasonLength + 1;

function at(way: (typeof data.ways.list)[number], day = dayOf(way.season)): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'ways', now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.clock.day = day;
  return standIn(s, data, data.fieldById[way.field]!);
}
const go = (s: GameState, id: string) => reduce(s, { type: 'field/way', id } as Action, data);

describe.each(data.ways.list)('철에만 열리는 길: $name', (way) => {
  it('그 철에만 보인다', () => {
    expect(wayHere(at(way), data)).toBe(way);
    for (const s of seasons)
      if (s.id !== way.season) {
        const off = at(way, dayOf(s.id));
        expect(wayHere(off, data)).toBeNull();
        expect(go(off, way.id).events).toEqual([
          { type: 'action/rejected', action: 'field/way', reason: 'nothing-here' },
        ]);
      }
  });

  it('처음 가면 장식을 받고 시간이 흐르며, 다시 가도 막지 않되 장식은 한 번뿐이다', () => {
    const s = at(way);
    const piece = (x: GameState) => roomPieces(x, data).find((p) => p.id === way.prize.id)!;
    expect(piece(s).owned).toBe(false);
    const r = go(s, way.id);
    expect(r.events).toContainEqual({ type: 'field/way-done', id: way.id, prize: way.prize.id });
    expect(piece(r.state).owned).toBe(true);
    expect(minutesLeftOf(s, data) - minutesLeftOf(r.state, data)).toBe(data.ways.minutes);
    expect(r.state.player.money).toBe(s.player.money);
    const again = go(r.state, way.id);
    expect(again.events).toContainEqual({ type: 'field/way-done', id: way.id, prize: null });
    expect(wayVisit(r.state, data, way.id)).toBe('again');
  });

  it('놓쳐도 다음 해에 또 열린다', () => {
    const next = dayOf(way.season) + YEAR;
    expect(isWayOpen(data, way, next)).toBe(true);
    const r = go(at(way), way.id);
    const later = structuredClone(r.state);
    later.clock.day = next;
    expect(wayVisit(later, data, way.id)).toBe('back');
    expect(wayNews(later, data)).toBe(way);
  });

  it('들머리까지 길이 닿고 다른 것과 겹치지 않는다', () => {
    const field = data.fieldById[way.field]!;
    const walk = fieldWalk(field, 11);
    const [x, y] = way.at;
    expect(canStand(walk.def, x, y + 12, 11)).toBe(true);
    const [sx, sy] = field.spawn;
    const path = findPath(walk, { x: sx, y: sy + 12 }, { x, y: y + 12 });
    const end = path?.at(-1);
    expect(end && Math.hypot(end.x - x, end.y - y - 12)).toBeLessThan(12);
    const others = [
      field.fire,
      field.meets.at,
      ...field.doors.map((d) => d.at),
      ...field.secrets.map((v) => v.at),
      ...(field.work ? [field.work.at] : []),
      ...(field.road ? [field.road.at] : []),
      ...field.nodes.spots,
      ...field.foes.spots,
    ];
    for (const o of others) expect(Math.hypot(o[0]! - x, o[1]! - y), String(o)).toBeGreaterThan(75);
    // 들어서려는데 싸움이 붙지 않게 짐승이 사는 자리와는 더 떨어뜨린다
    for (const [fx, fy] of field.foes.spots)
      expect(Math.hypot(fx - x, fy - y)).toBeGreaterThan(130);
  });
});
