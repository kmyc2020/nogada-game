import { describe, expect, it } from 'vitest';
import { hashOf, parseHash, type Route } from './router';

describe('주소 해석', () => {
  it('빈 주소와 옛 화면 주소는 마을로 간다', () => {
    for (const h of ['', '#', '#/', '#/work', '#/market', '#/town', '#/없는곳'])
      expect(parseHash(h)).toEqual({ kind: 'world' });
  });

  it('장소와 창을 읽고, 쓴 주소를 다시 읽으면 같다', () => {
    const routes: Route[] = [
      { kind: 'at', placeId: 'place.dock' },
      { kind: 'panel', panel: 'map' },
      { kind: 'world' },
    ];
    for (const r of routes) expect(parseHash(hashOf(r))).toEqual(r);
    expect(parseHash('#/at')).toEqual({ kind: 'world' });
    expect(parseHash('#/bag?x=1')).toEqual({ kind: 'panel', panel: 'bag' });
  });
});
