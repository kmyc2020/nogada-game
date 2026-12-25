import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { PALACE } from '../data/palace';
import { FOLK, HINTS, palaceText } from '../ui/palaceText';
import { roomPieces } from './fair';
import { askingOn, isPalaceOpen, palaceBlock, palaceStage } from './palace';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { after, id: prizeId } = data.fete.palace;
const sea = (): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'palace', now: 0 }));
  s.player.regionId = PALACE.region;
  s.stats[`legends.${PALACE.legend}`] = 1;
  return s;
};
const help = (s: GameState, folk = askingOn(s.clock.day)[0]!.id) =>
  reduce(s, { type: 'palace/help', folk }, data);

it('가리키는 것이 모두 있고, 주민마다 말이 있다', () => {
  expect(data.legends.legends.find((l) => l.id === PALACE.legend)?.item).toBe(PALACE.pearl);
  expect(data.regionById[PALACE.region]).toBeTruthy();
  const map = data.maps.maps.find((m) => m.region === PALACE.region)!;
  expect(map.places.some((p) => p.id === PALACE.place)).toBe(true);
  expect(Object.keys(FOLK).sort()).toEqual(PALACE.folk.map((f) => f.id).sort());
  for (const f of PALACE.folk) expect(!!FOLK[f.id]!.lost, f.id).toBe(f.play === 'find');
  expect(Object.keys(HINTS).sort()).toEqual(PALACE.spots.map((s) => s.id).sort());
  expect(palaceText.stages).toHaveLength(PALACE.stages.length);
  expect(PALACE.stages.at(-1)).toBe(after);
});

it('용궁 문에 들어가 본 뒤에 열린다. 진주만 남은 옛 저장도 된다', () => {
  const s = sea();
  expect(isPalaceOpen(s)).toBe(true);
  s.stats = {};
  expect(palaceBlock(s, null)).toBe('locked');
  s.stats[`caught.${PALACE.pearl}`] = 1;
  expect(isPalaceOpen(s)).toBe(true);
});

it('날마다 놀이 셋이 하나씩 나오고, 여섯 주민이 돌아가며 부탁한다', () => {
  const seen = new Set<string>();
  for (let day = 1; day <= 4; day++) {
    const list = askingOn(day);
    expect(list.map((f) => f.play)).toEqual(PALACE.plays);
    list.forEach((f) => seen.add(f.id));
  }
  expect(seen.size).toBe(PALACE.folk.length);
});

it('하루에 하나만 밝아지고, 빠뜨린 날이 있어도 줄지 않는다. 다 밝히면 집 장식', () => {
  let s = sea();
  const piece = () => roomPieces(s, data).find((p) => p.id === prizeId)!.owned;
  const { money } = s.player;
  const stats = structuredClone(s.stats);
  expect(help(s, 'nobody').events[0]!.type).toBe('action/rejected');
  const stages = [palaceStage(0)];
  for (let n = 1; n <= after; n++) {
    const r = help(s);
    expect(r.events[0]).toMatchObject({
      type: 'palace/helped',
      lit: n,
      prize: n === after ? prizeId : null,
    });
    s = structuredClone(r.state);
    expect(help(s).events[0]).toMatchObject({ type: 'action/rejected', reason: 'already-done' });
    stages.push(palaceStage(n));
    expect(piece()).toBe(n === after);
    s.clock.day += 3;
  }
  expect([...new Set(stages)]).toEqual([1, 2, 3, 4, 5]);
  // 다 밝힌 뒤에도 놀 수 있지만 더 오르지 않는다
  expect(help(s).events[0]).toMatchObject({ lit: after, prize: null });
  expect(s.player.money).toBe(money);
  expect(s.stats).toEqual(stats);
});
