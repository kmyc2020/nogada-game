/** 낙엽 굴: 바닥도 벽도 낙엽에 덮여 있다. 걸으면 발치의 낙엽이 흩어지며 길과 돌벽이 드러난다. 가만히 서면 바람이 나가는 쪽을 알려 준다 */
import { cue } from '../../audio/cue';
import type { Rng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import type { StageView } from '../engine/types';
import { person, write, type Ctx } from '../fair/frame';
import { HEADINGS, pull, STEPS, type Point, type Trail, type TrailTools } from './frame';

const CELL = 42;
const COLS = 11;
const ROWS = 17;
/** 굴은 다른 길보다 넓다. 가운데를 맞춘다 */
const LEFT = (400 - COLS * CELL) / 2;
const BODY = 11;
const PACE = 128;
const SWEEP = 40;
const LAMP = 172;
const STILL_MS = 900;
const TINTS = ['#c8632b', '#d98a2f', '#b5482a', '#e0a83c', '#a8662f', '#cf7a35'];

export type Maze = boolean[][];
/** 참이면 지나가는 칸. 홀수 칸이 방이고 그 사이를 튼다. 막다른 곳 몇 개는 터서 돌아가는 길도 만든다 */
export function makeMaze(rng: Rng): Maze {
  const open: Maze = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false));
  const stack: [number, number][] = [[5, ROWS - 2]];
  open[ROWS - 2]![5] = true;
  while (stack.length > 0) {
    const [x, y] = stack.at(-1)!;
    const ways = HEADINGS.map((h) => STEPS[h]).filter(
      ([dx, dy]) => open[y + dy * 2]?.[x + dx * 2] === false && x + dx * 2 > 0 && y + dy * 2 > 0,
    );
    const go = rng.pick(ways);
    if (!go) {
      stack.pop();
      continue;
    }
    const [dx, dy] = go;
    open[y + dy]![x + dx] = open[y + dy * 2]![x + dx * 2] = true;
    stack.push([x + dx * 2, y + dy * 2]);
  }
  for (let i = 0; i < 5; i++) {
    const y = rng.int(1, 7) * 2;
    const x = rng.int(0, 4) * 2 + 1;
    open[y]![x] = true;
  }
  // 드는 곳과 나가는 곳
  open[ROWS - 1]![5] = open[0]![5] = true;
  return open;
}

/** 나가는 곳까지 남은 칸 수 */
export function farMap(maze: Maze): number[][] {
  const far = maze.map((row) => row.map(() => Infinity));
  let edge: [number, number][] = [[5, 0]];
  far[0]![5] = 0;
  while (edge.length > 0) {
    const next: typeof edge = [];
    for (const [x, y] of edge)
      for (const h of HEADINGS) {
        const [nx, ny] = [x + STEPS[h][0], y + STEPS[h][1]];
        if (!maze[ny]?.[nx] || far[ny]![nx]! < Infinity) continue;
        far[ny]![nx] = far[y]![x]! + 1;
        next.push([nx, ny]);
      }
    edge = next;
  }
  return far;
}

interface Leaf extends Point {
  vx: number;
  vy: number;
  turn: number;
  size: number;
  tint: string;
}

export function leafTrail(tools: TrailTools): Trail {
  const { say, rng, shout } = tools;
  const maze = makeMaze(rng);
  const far = farMap(maze);
  const mid = (x: number, y: number): Point => ({
    x: LEFT + (x + 0.5) * CELL,
    y: (y + 0.5 - ROWS) * CELL,
  });
  const cellOf = (p: Point) =>
    [Math.floor((p.x - LEFT) / CELL), Math.floor(p.y / CELL) + ROWS] as const;
  const isWall = (x: number, y: number) => y < ROWS && maze[y]?.[x] !== true;
  const me: Point = { ...mid(5, ROWS - 1) };
  let face = { x: 0, y: -1 };
  let moving = false;
  let stillAt = 0;
  let rustleAt = 0;
  let over = false;
  let now = 0;
  // 막다른 곳마다 다람쥐가 도토리를 숨겨 두었다(다섯까지)
  const ends: Point[] = [];
  maze.forEach((row, y) =>
    row.forEach((ok, x) => {
      if (!ok || y < 2 || y > ROWS - 3) return;
      const doors = HEADINGS.filter((h) => maze[y + STEPS[h][1]]?.[x + STEPS[h][0]]);
      if (doors.length === 1) ends.push(mid(x, y));
    }),
  );
  const acorns = ends
    .map((p) => ({ ...p, at: rng.next(), got: false }))
    .sort((a, b) => a.at - b.at)
    .slice(0, 5);
  const got = () => acorns.filter((a) => a.got).length;
  /** 낙엽은 줄마다 나눠 두고 곁의 것만 움직이고 그린다 */
  const rows: Leaf[][] = Array.from({ length: ROWS + 1 }, (_, y) =>
    Array.from({ length: COLS * 11 }, () => ({
      x: LEFT + rng.range(0, COLS) * CELL,
      y: (y - ROWS + rng.next()) * CELL,
      vx: 0,
      vy: 0,
      turn: rng.range(0, 7),
      size: rng.range(9, 14),
      tint: rng.pick(TINTS)!,
    })),
  );
  const near = (y: number, span: number) => {
    const at = Math.floor(y / CELL) + ROWS;
    return rows.slice(Math.max(0, at - span), Math.max(0, at + span + 1));
  };

  function sweep(dt: number) {
    const foot = { x: me.x, y: me.y + 8 };
    for (const row of near(me.y, 3))
      for (const l of row) {
        const d = Math.hypot(l.x - foot.x, l.y - foot.y);
        if (d < SWEEP && moving) {
          const a = d > 1 ? Math.atan2(l.y - foot.y, l.x - foot.x) : rng.range(0, 7);
          const kick = 40 + (SWEEP - d) * 6;
          l.vx = Math.cos(a) * kick;
          l.vy = Math.sin(a) * kick;
        }
        if (!l.vx && !l.vy) continue;
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        l.turn += dt * 7;
        l.vx *= 1 - Math.min(1, dt * 7);
        l.vy *= 1 - Math.min(1, dt * 7);
        if (Math.hypot(l.vx, l.vy) < 4) l.vx = l.vy = 0;
      }
  }

  const free = (x: number, y: number) =>
    [-BODY, BODY].every((dx) =>
      [-BODY, BODY].every((dy) => {
        const [cx, cy] = cellOf({ x: x + dx, y: y + 6 + dy });
        return !isWall(cx, cy) && cy < ROWS;
      }),
    );

  /** 가만히 섰을 때 바람이 부는 쪽 */
  function windTo(): Point | null {
    const [x, y] = cellOf({ x: me.x, y: me.y + 6 });
    const here = far[y]?.[x] ?? Infinity;
    const h = HEADINGS.find((k) => (far[y + STEPS[k][1]]?.[x + STEPS[k][0]] ?? Infinity) < here);
    if (h) return { x: STEPS[h][0], y: STEPS[h][1] };
    return y <= 0 ? { x: 0, y: -1 } : null;
  }

  return {
    at: 0.52,
    me: () => me,
    done: () => over,
    found: got,
    update(dt, input, t) {
      now = t;
      const to = pull(input, tools, me);
      const len = Math.hypot(to.x, to.y);
      moving = len > 0.15;
      if (moving) {
        face = to;
        stillAt = now;
        const nx = me.x + to.x * PACE * dt;
        const ny = me.y + to.y * PACE * dt;
        const okX = free(nx, me.y);
        if (okX) me.x = nx;
        const okY = free(me.x, ny);
        if (okY) me.y = ny;
        // 모서리에 걸리면 길 가운데로 조금 비켜 준다
        const [cx, cy] = cellOf({ x: me.x, y: me.y + 6 });
        const c = mid(cx, cy);
        const ease = 70 * dt;
        if (!okX && Math.abs(to.x) > 0.5 && Math.abs(c.y - 6 - me.y) > 1) {
          const y = me.y + Math.sign(c.y - 6 - me.y) * ease;
          if (Math.abs(to.y) < 0.4 && free(me.x, y)) me.y = y;
        }
        if (!okY && Math.abs(to.y) > 0.5 && Math.abs(c.x - me.x) > 1) {
          const x = me.x + Math.sign(c.x - me.x) * ease;
          if (Math.abs(to.x) < 0.4 && free(x, me.y)) me.x = x;
        }
        if (now > rustleAt) {
          rustleAt = now + 420;
          cue('dig');
        }
      }
      sweep(dt);
      for (const a of acorns)
        if (!a.got && Math.hypot(a.x - me.x, a.y - me.y) < 26) {
          a.got = true;
          cue('pick');
          shout(say(`acorn${got() % 3}`), { x: me.x, y: me.y - 44 }, '#ffe0a0');
        }
      if (me.y < -ROWS * CELL + 16) over = true;
    },
    draw(g, rect, t0) {
      const t = isCalm() ? 0 : t0;
      g.fillStyle = '#2c2119';
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
      const seen = (p: Point) => Math.hypot(p.x - me.x, p.y - me.y) < LAMP + 40;
      // 드러난 바닥과 돌벽
      for (let y = 0; y < ROWS; y++)
        for (let x = 0; x < COLS; x++) {
          const p = mid(x, y);
          if (!seen(p)) continue;
          g.fillStyle = (x + y) % 2 ? '#8b6a45' : '#94724b';
          g.fillRect(p.x - CELL / 2, p.y - CELL / 2, CELL + 0.5, CELL + 0.5);
        }
      for (let y = 0; y < ROWS; y++)
        for (let x = 0; x < COLS; x++) {
          const p = mid(x, y);
          if (isWall(x, y) && seen(p)) drawWall(g, p, x * 7 + y * 3);
        }
      for (const a of acorns)
        if (!a.got && seen(a)) {
          write(g, '🌰', a.x, a.y + 4, 21);
        }
      for (const row of near(me.y, 5)) for (const l of row) if (seen(l)) drawLeaf(g, l);
      // 낙엽 위로 다람쥐 귀가 쫑긋
      acorns.forEach((a, i) => {
        if (a.got || !seen(a)) return;
        write(g, '🐿️', a.x + 10, a.y - 12 - Math.max(0, Math.sin(t / 400 + i * 2)) * 7, 20);
      });
      if (now - stillAt > STILL_MS) drawWind(g, windTo());
      person(g, HERO, me.x, me.y - 8, 1.1, {
        look: face.x,
        back: face.y < -0.5,
        step: moving ? Math.sin(now / 80) : 0,
      });
    },
    veil(g, view, at, k) {
      drawDark(g, view, at, k * (isCalm() ? 1 : 1 + Math.sin(now / 210) * 0.012));
    },
    inspect: () => ({ maze, far, cell: cellOf(me), acorns, wind: windTo() }),
  };

  function drawWind(g: Ctx, to: Point | null) {
    if (!to) return;
    const t = isCalm() ? 500 : now - stillAt;
    for (let i = 0; i < 6; i++) {
      const k = (t / 1300 + i / 6) % 1;
      const side = ((i % 3) - 1) * 11 + Math.sin(k * 7 + i) * 4;
      g.globalAlpha = Math.sin(k * Math.PI);
      drawLeaf(g, {
        x: me.x + to.x * (18 + k * 74) + to.y * side,
        y: me.y + to.y * (18 + k * 74) + to.x * side,
        turn: k * 9 + i,
        size: 10,
        tint: '#ffd76b',
      });
    }
    g.globalAlpha = 1;
  }
}

function drawLeaf(g: Ctx, l: Omit<Leaf, 'vx' | 'vy'>) {
  const [c, s] = [Math.cos(l.turn), Math.sin(l.turn)];
  g.fillStyle = l.tint;
  g.beginPath();
  g.ellipse(l.x, l.y, l.size, l.size * 0.55, l.turn, 0, 7);
  g.fill();
  g.strokeStyle = 'rgba(70,30,10,0.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(l.x - c * l.size, l.y - s * l.size);
  g.lineTo(l.x + c * l.size, l.y + s * l.size);
  g.stroke();
}

function drawWall(g: Ctx, p: Point, n: number) {
  g.fillStyle = '#4b4038';
  g.fillRect(p.x - CELL / 2, p.y - CELL / 2, CELL + 0.5, CELL + 0.5);
  for (const [dx, dy, r] of [
    [-9, 7, 11],
    [9, 8, 11],
    [0, -7, 13],
  ] as const) {
    g.fillStyle = n % 2 ? '#75675a' : '#6b5e52';
    g.beginPath();
    g.ellipse(p.x + dx, p.y + dy, r, r * 0.8, 0, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(255,230,190,0.16)';
    g.beginPath();
    g.ellipse(p.x + dx - 2, p.y + dy - 3, r * 0.6, r * 0.35, 0, 0, 7);
    g.fill();
  }
}

/** 등불이 닿는 데까지만 보인다 */
function drawDark(g: Ctx, view: StageView, at: Point, k: number) {
  const glow = g.createRadialGradient(at.x, at.y, LAMP * 0.45 * k, at.x, at.y, LAMP * k);
  glow.addColorStop(0, 'rgba(24,14,8,0)');
  glow.addColorStop(0.7, 'rgba(24,14,8,0.5)');
  glow.addColorStop(1, 'rgba(24,14,8,1)');
  g.fillStyle = glow;
  g.fillRect(0, 0, view.width, view.height);
}
