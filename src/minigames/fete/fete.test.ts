/** 명절 마당(M9-40c): 글쇠로도 누르기로도 한 바탕 놀 수 있고, 언제든 걸어 나올 수 있다 */
import { describe, expect, it } from 'vitest';
import { HERO } from '../../gfx/figure';
import type { InputFrame, PadKey } from '../engine/types';
import { createFeteScene, GOAL, type FeteKind, type FeteResult } from './index';

const STEP = 1000 / 60;

function yard(kind: FeteKind) {
  let result: FeteResult | null = null;
  const look = { emoji: '🐶', ribbon: null, glow: null, form: 0, rank: 0, coat: null };
  const scene = createFeteScene(
    {
      kind,
      people: Array.from({ length: 8 }, (_, i) => ({ name: `이웃${i}`, look: HERO, line: '좋다' })),
      pets: [{ look, sound: '멍!' }],
      food: { emoji: '🍉', name: '화채' },
    },
    { labels: {}, finish: (r: FeteResult) => (result = r) } as never,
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
        keyPressed: i === 0 ? [...held, ...hit] : [],
      };
      scene.update(STEP, { events: [], pad } as unknown as InputFrame, now);
    }
  };
  const see = () =>
    scene.inspect!() as {
      x: number;
      y: number;
      ate: boolean;
      count: number;
      joined: boolean;
      played: boolean;
      petals: [number, number][];
    };
  return { step, see, result: () => result };
}

describe('명절 마당', () => {
  it('꽃놀이: 떨어진 꽃잎까지 걸어가 줍는다', () => {
    const g = yard('blossom');
    g.step(180);
    for (let i = 0; i < 60 && !g.see().played; i++) g.step(120, [], [], g.see().petals[0]);
    expect(g.see().played).toBe(true);
  });

  it('강놀이: 물에 들어가 스페이스로 물장구를 친다', () => {
    const g = yard('river');
    g.step(60, ['up']);
    for (let i = 0; i < GOAL.river; i++) g.step(40, [], ['attack']);
    expect(g.see().played).toBe(true);
  });

  it('달맞이: 손을 잡으면 돌고, 방향키나 바깥을 누르면 놓는다', () => {
    const g = yard('moon');
    g.step(40, ['up']);
    expect(g.see().joined).toBe(true);
    for (let i = 0; i < 80 && !g.see().played; i++) g.step(60, [], i % 3 ? [] : ['attack']);
    expect(g.see()).toMatchObject({ played: true, joined: true });
    g.step(300, ['down']);
    expect(g.result()).toEqual({ ate: false, played: true });
  });

  it('불놀이: 하늘을 누르면 불꽃이 터진다. 스페이스로도 쏜다', () => {
    const g = yard('fire');
    for (let i = 0; i < 4; i++) g.step(45, [], [], [100 + i * 40, 90]);
    for (let i = 0; i < 4; i++) g.step(45, [], ['attack']);
    expect(g.see().played).toBe(true);
  });

  it('음식 앞에 가면 먹고, 놀이를 안 해도 그냥 나올 수 있다', () => {
    for (const kind of ['blossom', 'river', 'moon', 'fire'] as const) {
      const g = yard(kind);
      g.step(360, [], [], [62, 262]);
      // 달맞이 길목에서 손을 잡았으면 한 번 더 눌러 빠져나온다
      if (!g.see().ate) g.step(360, [], [], [62, 262]);
      expect(g.see().ate, kind).toBe(true);
      for (let i = 0; i < 3 && !g.result(); i++) g.step(360, [], [], [30, 600]);
      expect(g.result(), kind).toMatchObject({ ate: true });
    }
  });
});
