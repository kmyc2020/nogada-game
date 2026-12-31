import { describe, expect, it } from 'vitest';
import { BODY_IDS } from '../core/body';
import { getGameData } from '../data';
import { strangersSay, townSays } from '../ui/bodyTown';
import { createTownBody, townLand } from './bodied';
import { canStand } from './walk';

const data = getGameData();
const R = data.maps.walk.radius;

describe('바뀐 몸으로 마을을 걷는다', () => {
  it('이웃 모두가 여섯 몸에 저마다 한마디씩 한다', () => {
    const all = Object.keys(data.neighborById).map((id) => townSays[id]);
    expect(all.every((x) => x && BODY_IDS.every((b) => x[b].length > 0))).toBe(true);
    expect(BODY_IDS.every((b) => strangersSay[b].length >= 3)).toBe(true);
  });
  it('몸이 바뀌어도 여느 몸으로 설 수 있던 데는 다 설 수 있다', () => {
    for (const def of Object.values(data.mapByRegion)) {
      const plain = townLand(def, R, { wet: false, steep: false });
      for (const how of [
        { wet: true, steep: false },
        { wet: true, steep: true },
      ]) {
        const free = townLand(def, R, how);
        expect(plain.blocked.every((b, i) => b === 1 || free.blocked[i] === 0)).toBe(true);
      }
    }
  });
  it('마을 어디서 어느 쪽으로 굴러도 설 수 있는 데에 멎는다', () => {
    const def = data.mapByRegion[data.game.start.regionId]!;
    for (const id of BODY_IDS)
      for (let i = 0; i < 24; i++) {
        const me = { x: def.spawn[0], y: def.spawn[1], dir: 0, moving: false };
        const b = createTownBody(id, { def, r: R, me });
        for (let n = 0; n < 6; n++) {
          b.roll((i / 24) * Math.PI * 2 + n * 1.7, n * 4000);
          for (let t = 0; t < 3000 && b.rolling(); t += 16)
            b.step(0.016, n * 4000 + t, { x: 0, y: 0 });
          expect(b.rolling()).toBe(false);
          const land = b.land().def;
          expect(canStand(land, me.x, me.y, R - 1), `${id} ${i} ${n}`).toBe(true);
        }
      }
  });
  it('곁에 가면 한마디 하고, 하던 말은 끊지 않는다', () => {
    const def = data.mapByRegion[data.game.start.regionId]!;
    const me = { x: def.spawn[0], y: def.spawn[1], dir: 0, moving: false };
    const b = createTownBody('toot', { def, r: R, me });
    const w = { x: me.x + 20, y: me.y, id: 'neighbor.neoksal', moving: false };
    const busy = { who: w, text: '흥정 중', until: 9000 };
    expect(b.update([w], busy, 1000)).toBe(busy);
    expect(b.update([w], null, 1000)?.text).toBe(townSays['neighbor.neoksal']!.toot);
    expect(b.update([w], null, 6000)).toBeNull();
  });
});
