/**
 * 이웃이 모이는 자리(M9-40g): 장터 평상(겨울에는 모닥불)과, 한자리에 있는 두 이웃이 나누는 말 엿듣기.
 * 첫 화면 뒤에 받는다. 누가 어디 있는지는 core/whereabouts가, 무슨 말을 하는지는 core/talk가 정한다.
 */
import { shadow, type Ctx } from '../gfx/figure';
import type { NeighborView, WorldView } from './view';
import type { Point } from './walk';
import { drawBonfire } from './works';

/** 두 이웃이 차례로 하는 말: [이웃 ID, 말] */
export type Overheard = readonly (readonly [string, string])[];

interface Talk {
  who: Point;
  text: string;
  until: number;
}
/** 이만큼 다가가면 들리고, 이만큼 멀어지면 그친다 */
const HEAR = 118;
const LEAVE = 190;
const BENCH = { x: 725, y: 678 };

export function createGather(onOverhear?: (a: string, b: string) => Overheard | null) {
  let pair = '';
  let queue: (readonly [string, string])[] = [];
  let mine: Talk | null = null;
  let nextAt = 0;
  return {
    /** 지금 떠 있을 말풍선을 돌려준다. 내가 말을 걸면 두 사람은 하던 말을 멈춘다 */
    update(
      me: Point,
      walkers: readonly { id: string | null; moving: boolean; x: number; y: number }[],
      seats: readonly NeighborView[],
      talk: Talk | null,
      clock: number,
    ): Talk | null {
      const find = (id: string) => walkers.find((w) => w.id === id);
      const far = (w: Point | undefined) => (w ? Math.hypot(w.x - me.x, w.y - me.y) : Infinity);
      if (talk && talk !== mine) {
        queue = [];
        return talk;
      }
      if (pair) {
        const [one, two] = pair.split('+') as [string, string];
        const gone = seats.find((v) => v.id === one)?.mate !== two;
        if (gone || Math.min(far(find(one)), far(find(two))) > LEAVE) {
          pair = '';
          queue = [];
          if (talk) return null;
        }
      }
      if (talk) return talk;
      const line = queue[0];
      if (line) {
        if (clock < nextAt) return null;
        queue.shift();
        const who = find(line[0]);
        if (!who || who.moving) {
          queue = [];
          return null;
        }
        mine = { who, text: line[1], until: clock + 1700 + line[1].length * 75 };
        nextAt = mine.until + 250;
        return mine;
      }
      if (pair || !onOverhear) return null;
      for (const { id, mate } of seats) {
        const a = find(id);
        const b = mate ? find(mate) : undefined;
        if (!a || !b || a.moving || b.moving || far(a) > HEAR) continue;
        pair = `${id}+${mate}`;
        queue = [...(onOverhear(id, mate!) ?? [])];
        nextAt = clock + 350;
        break;
      }
      return null;
    },
  };
}

function drawBench(g: Ctx): void {
  const { x, y } = BENCH;
  shadow(g, x, y + 18, 32);
  g.fillStyle = '#6d4a2c';
  for (const dx of [-28, 22]) g.fillRect(x + dx, y + 6, 6, 12);
  g.fillStyle = '#8a5f38';
  g.fillRect(x - 32, y + 5, 64, 6);
  g.fillStyle = '#c99a63';
  g.fillRect(x - 32, y - 15, 64, 20);
  g.fillStyle = '#b58450';
  for (let i = 1; i < 5; i++) g.fillRect(x - 32, y - 15 + i * 4, 64, 1);
  // 두다 만 장기판
  g.fillStyle = '#e8c88f';
  g.fillRect(x - 8, y - 11, 16, 12);
  g.fillStyle = '#7a4a2a';
  for (const [dx, dy] of [
    [-4, -8],
    [3, -5],
    [-1, -2],
  ] as const)
    g.fillRect(x + dx, y + dy, 2.5, 2.5);
}

export function gatherItems(
  g: Ctx,
  view: WorldView,
  now: number,
  lit: boolean,
): { y: number; draw(): void }[] {
  if (view.regionId !== 'region.mulbitnaru') return [];
  const { x, y } = BENCH;
  // 꺼지지 않는 모닥불(M8-06b)이 바로 곁에 있으면 또 피우지 않는다
  if (view.changes.some((c) => c.art === 'bonfire') && view.seasonId === 'season.winter') return [];
  // 사람이 그 위에 앉은 것처럼 보이게 뒤에 깐다
  return view.seasonId === 'season.winter'
    ? [{ y: y - 26, draw: () => drawBonfire(g, x, y - 22, now, lit) }]
    : [{ y: y - 26, draw: () => drawBench(g) }];
}
