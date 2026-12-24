/** 눈마루 온천(M9-04 ④): 걸어 들어가면 펫이 따라 들어오고, 이야기를 다 들어야 센다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { HERO } from '../../gfx/figure';
import { STORIES } from '../../ui/spaText';
import type { InputFrame, PadKey } from '../engine/types';
import { createSpaScene, type SpaResult } from './index';

const STEP = 1000 / 60;

function bath(pets = 3) {
  let result: SpaResult | null = null;
  const look = { emoji: '🐶', ribbon: null, glow: null, form: 0, rank: 0, coat: null };
  const scene = createSpaScene(
    {
      pets: Array.from({ length: pets }, () => ({ look, name: '몽이', sound: '멍!' })),
      guest: { name: '달래', look: HERO },
      story: ['하나', '둘', '셋'],
      night: false,
    },
    { labels: {}, finish: (r: SpaResult) => (result = r) } as never,
  );
  let now = 0;
  const step = (n: number, held: PadKey[] = [], hit: PadKey[] = [], at?: [number, number]) => {
    for (let i = 0; i < n; i++) {
      now += STEP;
      const p = at && { id: 1, x: at[0], y: at[1], startX: at[0], startY: at[1] };
      const pad = {
        pointers: p ? [p] : [],
        pressed: p && i === 0 ? [p] : [],
        keys: new Set(held),
        keyPressed: i === 0 ? hit : [],
      };
      scene.update(STEP, { events: [], pad } as unknown as InputFrame, now);
    }
  };
  const see = () =>
    scene.inspect!() as { wet: boolean; line: number; heard: boolean; pets: boolean[] };
  return { step, see, result: () => result };
}

describe('눈마루 온천', () => {
  it('글쇠로 걸어 들어가 이야기를 다 듣고 걸어 나온다', () => {
    const g = bath();
    expect(g.see()).toMatchObject({ wet: false, line: -1 });
    g.step(130, ['up']);
    expect(g.see().wet).toBe(true);
    g.step(240);
    expect(g.see().pets).toEqual([true, true, true]);
    for (let i = 0; i < 3; i++) g.step(2, [], ['attack']);
    expect(g.see().heard).toBe(true);
    g.step(400, ['down']);
    expect(g.result()).toEqual({ heard: true });
  });

  it('눌러서 걷고 말풍선을 눌러 넘긴다. 도중에 나가면 세지 않는다', () => {
    const g = bath(0);
    g.step(200, [], [], [180, 320]);
    expect(g.see()).toMatchObject({ wet: true, line: 0 });
    g.step(2, [], [], [180, 480]);
    expect(g.see().line).toBe(1);
    g.step(400, [], [], [180, 620]);
    expect(g.result()).toEqual({ heard: false });
  });

  it('이야기하는 이웃은 모두 있는 사람이고, 저마다 두 번씩 온다', () => {
    const ids = getGameData().neighbors.people.map((p) => p.id);
    for (const id of ids) expect(STORIES.filter((s) => s.who === id)).toHaveLength(2);
    expect(STORIES).toHaveLength(ids.length * 2);
  });
});
