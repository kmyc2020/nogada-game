/** 함께 놀기(M9-04): 질 수 없고, 글쇠로도 손가락으로도 끝까지 간다 */
import { describe, expect, it } from 'vitest';
import type { InputEvent, InputFrame } from '../engine/types';
import { petPlayFate, type Way } from './fate';
import { createPetPlayScene, type PetPlayResult } from './index';

const STEP = 1000 / 60;
const POINTS = [
  { x: 128, y: 258, way: 'up' },
  { x: 236, y: 268, way: 'right' },
  { x: 206, y: 366, way: 'down' },
  { x: 112, y: 340, way: 'left' },
] as const;

function play() {
  const fate = petPlayFate('t', 3, 9, 1);
  let result: PetPlayResult | null = null;
  const scene = createPetPlayScene(
    {
      look: { emoji: '🐶', ribbon: null, glow: null, form: 0, rank: 0, coat: null },
      name: '몽이',
      sound: '멍!',
      skill: null,
      ...fate,
    },
    { labels: {}, reducedMotion: false, finish: (r: PetPlayResult) => (result = r) } as never,
  );
  let now = 0;
  const step = (f: Partial<InputFrame> = {}, events: Partial<InputEvent>[] = []) => {
    now += STEP;
    const base = { isDown: false, heldMs: 0, x: 180, y: 320, dragDx: 0, moveDx: 0, axis: 0 };
    const all = events.map((e) => ({ t: now, x: 180, y: 320, ...e }));
    scene.update(STEP, { ...base, ...f, events: all } as InputFrame, now);
  };
  const phase = () => scene.inspect!().phase;
  const until = (want: string, f: () => void) => {
    for (let i = 0; i < 2000 && phase() !== want; i++) f();
    expect(phase()).toBe(want);
  };
  const ways = (list: readonly Way[]) =>
    list.forEach((command) => step({}, [{ type: 'command', command } as Partial<InputEvent>]));
  return { fate, step, until, ways, scene, result: () => result };
}

describe('함께 놀기', () => {
  it('좋아하는 데를 바로 찾고 몸짓을 그대로 따라 하면 하트 셋', () => {
    const g = play();
    const love = POINTS[g.fate.spots[0]!]!;
    g.ways([love.way]);
    g.until('show', () => g.step({ isDown: true }));
    g.until('copy', () => g.step());
    g.ways(g.fate.moves);
    g.until('over', () => g.step());
    for (let i = 0; i < 80; i++) g.step();
    expect(g.result()).toBeNull();
    g.step({}, [{ type: 'tap' }]);
    expect(g.result()).toEqual({ hearts: 3 });
  });

  it('손가락으로 문지르고 쓸어도 된다. 틀리면 다시 보여 주고 하트가 준다', () => {
    const g = play();
    const love = POINTS[g.fate.spots[0]!]!;
    let i = 0;
    g.until('show', () => g.step({ isDown: true, x: love.x + (i++ % 2 ? 9 : -9), y: love.y }));
    g.until('copy', () => g.step());
    const wrong = (['up', 'down'] as const).find((w) => w !== g.fate.moves[0])!;
    g.ways([wrong]);
    g.until('show', () => g.step());
    g.until('copy', () => g.step());
    const GO = { up: [0, -60], down: [0, 60], left: [-60, 0], right: [60, 0] } as const;
    for (const w of g.fate.moves) {
      const [dx, dy] = GO[w];
      g.step({}, [
        { type: 'press', x: 180, y: 400 },
        { type: 'release', x: 180 + dx, y: 400 + dy },
      ]);
    }
    g.until('over', () => g.step());
    expect(g.scene.currentResult()).toEqual({ hearts: 2 });
  });

  it('간지러운 데만 문지르면 기쁨이 차지 않고, 그만둬도 하트 하나는 얻는다', () => {
    const g = play();
    g.ways([POINTS[g.fate.spots[3]!]!.way]);
    for (let i = 0; i < 300; i++) g.step({ isDown: true });
    expect(g.scene.inspect!()).toMatchObject({ phase: 'rub', joy: 0 });
    expect(g.scene.currentResult()).toEqual({ hearts: 1 });
  });
});
