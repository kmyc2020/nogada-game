/** 얼음 고장(M9-60d): 눈 고개에 가 본 뒤, 장작은 하루에 하나, 빠뜨려도 식지 않는다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { FROST } from '../data/frost';
import frostPiece from '../data/frostPiece.json';
import { roomPieces } from './fair';
import { frostNext, frostStage } from './frost';
import type { FrostNews } from './frostState';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
function ready(): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'frost', now: 0 }));
  s.player.regionId = 'region.soljae';
  s.fields.days[FROST.field] = { day: 1, foes: [], nodes: [], rested: false, fed: false };
  return s;
}
const act = (s: GameState, news: FrostNews) => {
  const r = reduce(s, { type: 'frost/did', news }, data);
  return { s: r.state, no: r.events.some((e) => e.type === 'action/rejected') };
};

describe('북쪽 얼음 고장', () => {
  it('눈 고개에 가 본 뒤에 솔재에서 간다', () => {
    const s = ready();
    s.fields.days = {};
    expect(act(s, { log: true }).no).toBe(true);
    const far = ready();
    far.player.regionId = 'region.naru';
    expect(act(far, { log: true }).no).toBe(true);
    expect(act(ready(), { log: true }).no).toBe(false);
  });

  it('장작은 하루에 하나. 며칠 빠뜨려도 식지 않고, 다 따뜻해지면 등불을 받는다', () => {
    let s = ready();
    const { money } = s.player;
    const { hour } = s.clock;
    s = act(s, { log: true }).s;
    s = act(s, { log: true }).s;
    expect(s.frost.logs).toBe(1);
    expect(frostStage(1)).toBe(1);
    for (let i = 1; i < frostPiece.logs; i++) {
      expect(roomPieces(s, data).find((p) => p.id === frostPiece.id)!.owned).toBe(false);
      s = structuredClone(s);
      s.clock.day += 5;
      s = act(s, { log: true }).s;
    }
    expect(frostNext(s.frost.logs)).toBeNull();
    expect(roomPieces(s, data).find((p) => p.id === frostPiece.id)!.owned).toBe(true);
    expect(frostPiece.logs).toBe(FROST.stages.at(-1));
    expect(s.player.money).toBe(money);
    expect(s.clock.hour).toBe(hour);
  });

  it('놀이는 장작을 쓰지 않고 가장 좋은 것만 남는다', () => {
    let s = act(ready(), { fish: { smelt: 12 }, sled: 20 }).s;
    s = act(s, { fish: { smelt: 9, spot: 9999, none: 3 }, sled: 11, song: 4 }).s;
    expect(s.frost).toEqual({
      day: 0,
      logs: 0,
      fish: { smelt: 12, spot: FROST.fish.find((f) => f.id === 'spot')!.size[1] },
      sled: 20,
      song: 4,
    });
  });

  it('사람마다 단계 수만큼 말이 있다', () => {
    for (const f of FROST.folk) expect(f.lines).toHaveLength(FROST.stages.length + 1);
  });
});
