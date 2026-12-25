/** 언 강: 한 번 밀면 무언가에 닿을 때까지 미끄러진다. 얇은 얼음은 지나가도 되지만 그 위에 멈추면 퐁당 빠진다. 서두를 것이 없다 */
import maps from '../../data/wayMaps.json';
import { cue } from '../../audio/cue';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import type { InputFrame } from '../engine/types';
import { person, write, type Ctx } from '../fair/frame';
import {
  HEADINGS,
  STEPS,
  WIDE,
  type Heading,
  type Point,
  type Trail,
  type TrailTools,
} from './frame';

export type IceMap = readonly string[];
export const ICE_MAPS: readonly (readonly IceMap[])[] = maps.ice;
const CELL = 46;
const COLS = 7;
const ROWS = 8;
const LEFT = (WIDE - COLS * CELL) / 2;
/** 단과 단 사이의 눈밭 */
const REST = 96;
const SPEED = 330;
const SINK_MS = 1100;
const SWIPE = 22;

type Cell = readonly [number, number];
export const cellAt = (map: IceMap, [x, y]: Cell): string => map[y]?.[x] ?? '#';
export function findCell(map: IceMap, what: string): Cell {
  const y = map.findIndex((row) => row.includes(what));
  return [map[y]!.indexOf(what), y];
}

/** 민 쪽으로 멈출 때까지 지나는 칸들 */
export function glide(map: IceMap, from: Cell, to: Heading): Cell[] {
  const [dx, dy] = STEPS[to];
  const path: Cell[] = [];
  let at = from;
  for (;;) {
    const next: Cell = [at[0] + dx, at[1] + dy];
    if (cellAt(map, next) === '#') return path;
    path.push((at = next));
    if ('_g'.includes(cellAt(map, at))) return path;
  }
}

/** 풀이: 여기서 나가는 곳까지 미는 차례. 없으면 null */
export function solveIce(map: IceMap, from: Cell): Heading[] | null {
  const seen = new Set([from.join()]);
  let edge: { at: Cell; way: Heading[] }[] = [{ at: from, way: [] }];
  while (edge.length > 0) {
    const next: typeof edge = [];
    for (const { at, way } of edge)
      for (const h of HEADINGS) {
        const end = glide(map, at, h).at(-1);
        if (!end || seen.has(end.join()) || cellAt(map, end) === '~') continue;
        if (cellAt(map, end) === 'g') return [...way, h];
        seen.add(end.join());
        next.push({ at: end, way: [...way, h] });
      }
    edge = next;
  }
  return null;
}

export function iceTrail(tools: TrailTools): Trail {
  const { say, rng, shout } = tools;
  const stages = ICE_MAPS.map((list) => list[rng.int(0, list.length - 1)]!);
  const topOf = (n: number) => -n * (ROWS * CELL + REST);
  const place = (n: number, [x, y]: Cell): Point => ({
    x: LEFT + (x + 0.5) * CELL,
    y: topOf(n) + (y + 0.5) * CELL,
  });
  let stage = 0;
  let cell = findCell(stages[0]!, 's');
  const me = place(0, cell);
  let route: Cell[] = [];
  let face: Heading = 'up';
  /** 다음 단까지 눈밭을 걸어 올라간다 */
  let stroll: Point[] = [];
  let sinkAt: number | null = null;
  const swiped = new Set<number>();
  /** 미끄러지는 동안 미리 누른 쪽 */
  let queued: Heading | null = null;
  let sinks = 0;
  let over = false;
  let now = 0;
  const mittens = new Set<number>();
  const cracks = new Set<string>();

  function heading(input: InputFrame): Heading | null {
    const pad = input.pad;
    const key = pad?.keyPressed.find((k): k is Heading => k in STEPS);
    if (key) return key;
    const lifted = input.events.some((e) => e.type === 'release' && !e.cancelled);
    if (!pad?.pointers.length && !lifted) swiped.clear();
    // 끌면 그쪽으로, 짧게 누르면 나에게서 누른 쪽으로
    for (const p of pad?.pointers ?? []) {
      const [dx, dy] = [p.x - p.startX, p.y - p.startY];
      if (swiped.has(p.id) || Math.hypot(dx, dy) < SWIPE) continue;
      swiped.add(p.id);
      return toward(dx, dy);
    }
    for (const e of input.events) {
      if (e.type !== 'release' || e.cancelled) continue;
      const done = swiped.size > 0;
      swiped.clear();
      if (done) continue;
      const p = tools.toWorld(e);
      return toward(p.x - me.x, p.y - me.y);
    }
    return null;
  }
  const toward = (dx: number, dy: number): Heading =>
    Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';

  function land() {
    const map = stages[stage]!;
    const kind = cellAt(map, cell);
    if (kind === '~') {
      sinkAt = now;
      sinks += 1;
      cue('splash');
      shout(say(`sink${sinks % 3}`), { x: me.x, y: me.y - 46 }, '#1f5c86');
    } else if (kind === 'g') {
      cue('pick');
      if (stage === stages.length - 1) {
        stroll = [{ x: me.x, y: me.y - 90 }];
        return;
      }
      const from = place(stage, cell);
      stage += 1;
      cell = findCell(stages[stage]!, 's');
      const to = place(stage, cell);
      const mid = from.y - CELL / 2 - REST / 2;
      stroll = [{ x: from.x, y: mid }, { x: to.x, y: mid }, to];
      shout(say(`stage${stage}`), { x: 200, y: mid - 30 }, '#1f5c86');
    } else cue('tap');
  }

  return {
    at: 0.62,
    me: () => me,
    done: () => over,
    found: () => mittens.size,
    update(dt, input, t) {
      now = t;
      queued = heading(input) ?? queued;
      if (sinkAt !== null) {
        queued = null;
        if (now - sinkAt < SINK_MS) return;
        // 뭍에서 다시. 잃는 것은 없다
        sinkAt = null;
        cell = findCell(stages[stage]!, 's');
        Object.assign(me, place(stage, cell));
        return;
      }
      if (stroll[0]) {
        queued = null;
        const to = stroll[0];
        const d = Math.hypot(to.x - me.x, to.y - me.y);
        const go = Math.min(d, 140 * dt);
        if (d > 0.5) {
          face = toward(to.x - me.x, to.y - me.y);
          me.x += ((to.x - me.x) / d) * go;
          me.y += ((to.y - me.y) / d) * go;
        } else {
          stroll.shift();
          if (!stroll[0] && cellAt(stages[stage]!, cell) === 'g') over = true;
        }
        return;
      }
      if (route.length === 0 && queued) {
        face = queued;
        queued = null;
        route = glide(stages[stage]!, cell, face);
        if (route.length > 0) cue('dash');
      }
      let left = SPEED * dt;
      while (route[0] && left > 0) {
        const to = place(stage, route[0]);
        const d = Math.hypot(to.x - me.x, to.y - me.y);
        const go = Math.min(d, left);
        left -= go;
        if (go < d) {
          me.x += ((to.x - me.x) / d) * go;
          me.y += ((to.y - me.y) / d) * go;
          break;
        }
        Object.assign(me, to);
        cell = route.shift()!;
        const kind = cellAt(stages[stage]!, cell);
        if (kind === '~') cracks.add(`${stage}/${cell}`);
        if (kind === 'o' && !mittens.has(stage)) {
          mittens.add(stage);
          cue('pick');
          shout(say(`mitten${stage}`), { x: me.x, y: me.y - 44 }, '#a33b5e');
        }
        if (route.length === 0) land();
      }
    },
    draw(g, rect, t0) {
      const t = isCalm() ? 0 : t0;
      g.fillStyle = '#eef4f8';
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
      drawWoods(g, rect);
      stages.forEach((map, n) => drawStage(g, map, n, t));
      drawMe(g, t);
      if (!isCalm()) {
        g.fillStyle = 'rgba(255,255,255,0.9)';
        for (let i = 0; i < 40; i++) {
          const x = rect.x + ((i * 83.1 + Math.sin(t / 900 + i) * 16 + rect.w) % rect.w);
          const y = rect.y + ((i * 57.7 + t * (0.03 + (i % 4) * 0.008)) % rect.h);
          g.beginPath();
          g.arc(x, y, 1.6 + (i % 3) * 0.7, 0, 7);
          g.fill();
        }
      }
    },
    inspect: () => ({
      stage,
      cell,
      sinks,
      moving: route.length > 0 || stroll.length > 0 || sinkAt !== null,
      hint: solveIce(stages[stage]!, cell),
    }),
  };

  function drawStage(g: Ctx, map: IceMap, n: number, t: number) {
    const top = topOf(n);
    g.fillStyle = '#c9dbe6';
    g.beginPath();
    g.roundRect(LEFT - 12, top - 10, COLS * CELL + 24, ROWS * CELL + 22, 22);
    g.fill();
    g.fillStyle = '#a9d3e8';
    g.beginPath();
    g.roundRect(LEFT - 5, top - 4, COLS * CELL + 10, ROWS * CELL + 8, 16);
    g.fill();
    map.forEach((row, y) =>
      [...row].forEach((kind, x) => {
        const p = place(n, [x, y]);
        g.fillStyle = (x + y) % 2 ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.26)';
        g.fillRect(p.x - CELL / 2, p.y - CELL / 2, CELL, CELL);
        if ((x * 5 + y * 3) % 7 === 0) {
          g.strokeStyle = 'rgba(255,255,255,0.8)';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(p.x - 10, p.y + 8);
          g.lineTo(p.x + 6, p.y - 8);
          g.stroke();
        }
        if (kind === '~') drawThin(g, p, cracks.has(`${n}/${[x, y]}`), t);
        if (kind === '_') {
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.ellipse(p.x, p.y + 2, 22, 17, 0, 0, 7);
          g.fill();
        }
        if (kind === 'g' || kind === 's') {
          g.fillStyle = '#f7fbfd';
          g.beginPath();
          g.roundRect(p.x - 19, p.y - 19, 38, 38, 12);
          g.fill();
          if (kind === 'g') write(g, '🚩', p.x + 4, p.y - 10 + Math.sin(t / 300) * 2, 26);
        }
        if (kind === 'o' && !mittens.has(n)) write(g, '🧤', p.x, p.y + Math.sin(t / 350) * 2, 24);
      }),
    );
    // 바위는 아래 것이 위를 가리게 나중에
    map.forEach((row, y) =>
      [...row].forEach((kind, x) => {
        if (kind === '#') drawSnowRock(g, place(n, [x, y]));
      }),
    );
  }

  function drawMe(g: Ctx, t: number) {
    const [dx, dy] = STEPS[face];
    if (sinkAt !== null) {
      const k = Math.min(1, (now - sinkAt) / SINK_MS);
      g.fillStyle = '#3f7fa5';
      g.beginPath();
      g.ellipse(me.x, me.y + 6, 22, 15, 0, 0, 7);
      g.fill();
      g.save();
      g.beginPath();
      g.rect(me.x - 30, me.y - 60, 60, 66);
      g.clip();
      person(g, HERO, me.x, me.y + 10 + Math.sin(k * 20) * 3, 1.15, { look: Math.sin(k * 24) });
      g.restore();
      write(g, '🥶', me.x + 26, me.y - 34, 20);
      return;
    }
    const gliding = route.length > 0;
    if (gliding) {
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 3;
      for (const s of [-6, 6]) {
        g.beginPath();
        g.moveTo(me.x + dy * s - dx * 12, me.y + 12 + dx * s - dy * 12);
        g.lineTo(me.x + dy * s - dx * 40, me.y + 12 + dx * s - dy * 40);
        g.stroke();
      }
    }
    person(g, HERO, me.x, me.y - 8, 1.15, {
      look: dx,
      back: face === 'up',
      turn: gliding ? dx * 0.22 + Math.sin(t / 60) * 0.05 : 0,
      step: stroll.length > 0 ? Math.sin(now / 80) : gliding ? 0.6 : 0,
    });
  }
}

function drawThin(g: Ctx, p: Point, cracked: boolean, t: number) {
  g.fillStyle = '#5fa3c9';
  g.beginPath();
  g.roundRect(p.x - 20, p.y - 20, 40, 40, 13);
  g.fill();
  g.fillStyle = `rgba(200,236,250,${0.4 + Math.sin(t / 500 + p.x) * 0.08})`;
  g.beginPath();
  g.roundRect(p.x - 15, p.y - 15, 30, 30, 10);
  g.fill();
  g.strokeStyle = '#f4fbff';
  g.lineWidth = cracked ? 3 : 1.8;
  g.beginPath();
  for (const [ax, ay, bx, by] of [
    [0, 0, -14, -9],
    [0, 0, 13, -12],
    [0, 0, 7, 15],
    [0, 0, -11, 11],
  ] as const) {
    g.moveTo(p.x + ax, p.y + ay);
    g.lineTo(p.x + bx, p.y + by);
  }
  g.stroke();
}

function drawSnowRock(g: Ctx, { x, y }: Point) {
  g.fillStyle = 'rgba(40,70,95,0.22)';
  g.beginPath();
  g.ellipse(x, y + 14, 23, 10, 0, 0, 7);
  g.fill();
  g.fillStyle = '#7c8790';
  g.beginPath();
  g.ellipse(x, y + 1, 20, 18, 0, 0, 7);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(x - 1, y - 9, 19, 11, 0, 0, 7);
  g.fill();
}

function drawWoods(g: Ctx, rect: { x: number; y: number; w: number; h: number }) {
  for (let y = Math.floor(rect.y / 58) * 58; y < rect.y + rect.h + 100; y += 58)
    for (let i = 0; i < Math.ceil(Math.max(0, -rect.x) / 60) + 1; i++)
      for (const side of [-1, 1]) {
        const n = Math.sin(y * 3.7 + i * 17.3 + side * 5);
        const x = side < 0 ? 4 - i * 60 + n * 9 : WIDE - 4 + i * 60 + n * 9;
        if (n < -0.55) continue;
        g.fillStyle = '#6a5748';
        g.fillRect(x - 3, y - 6, 6, 10);
        for (const [dy, w] of [
          [-4, 21],
          [-20, 16],
          [-34, 11],
        ] as const) {
          g.fillStyle = '#5f8278';
          g.beginPath();
          g.moveTo(x - w, y + dy);
          g.lineTo(x, y + dy - 24);
          g.lineTo(x + w, y + dy);
          g.fill();
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.moveTo(x - w * 0.55, y + dy - 11);
          g.lineTo(x, y + dy - 25);
          g.lineTo(x + w * 0.55, y + dy - 11);
          g.fill();
        }
      }
}
