/**
 * 걸어 다니는 우리 집(M9-40b). 걷기·스틱·사람·펫 그림은 마을의 것을 그대로 쓴다.
 * 무엇을 어디에 놓을 수 있는지는 core/homeRoom.ts가 정하고, 여기서는 누른 칸만 알린다.
 */
import {
  doorCell,
  fixtures,
  hasLoft,
  HOME_COLS,
  isFloorCell,
  isWallCell,
  LADDER,
  lastRow,
  LOFT_WALL,
  WALL_ROW,
  type Cell,
  type FixtureKind,
} from '../core/homeRoom';
import type { PetLook } from '../core/pets';
import type { Look } from '../data';
import { isCalm } from '../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../gfx/figure';
import { drawPet } from '../gfx/pet';
import { Stick, STICK_R } from '../gfx/stick';
import { drawBubble, drawNameTag, emoji } from './art';
import { buildWalkMap, findPath, nearestFree, slide, type Land, type Point } from './walk';

export interface HomeView {
  wide: number;
  put: { id: string; emoji: string; at: Cell }[];
  pets: (PetLook & { name: string })[];
  guest: { name: string; look: Look; line: string } | null;
  night: boolean;
  walkMul: number;
  /** 꾸미는 중이면 칸을 고른다. can은 고른 것을 놓을 수 있는 칸인지 */
  decor: { picked: string | null; can: ((at: Cell) => boolean) | null } | null;
}
export type HomeTarget = FixtureKind | 'door' | 'guest' | 'pet';

export interface HomeSceneOptions {
  view: HomeView;
  onTarget(target: HomeTarget | null): void;
  /** 사다리·이웃·펫은 장면이 스스로 하고, 나머지는 밖에 알린다 */
  onUse(target: 'bed' | 'chest' | 'stove' | 'mirror' | 'door'): void;
  onCell(at: Cell): void;
}
export interface HomeScene {
  setView(view: HomeView): void;
  setPaused(paused: boolean): void;
  use(): void;
  position(): { cell: Cell; target: HomeTarget | null };
  /** 그 칸의 가운데(화면 px). 시험이 누를 곳을 찾는다 */
  spot(at: Cell): Point;
  destroy(): void;
}

const CELL = 40;
const W = 360;
const FLOOR_Y = 80;
const LOFT_TOP = 640;
const LOFT_Y = 710;
const RADIUS = 9;
const SPEED = 150;
const REACH = 58;
/** 펫이 올라가 자는 꾸미개 */
const CUSHION = 'decor.cushion';

const px = (c: number) => 20 + (c + 0.5) * CELL;
const py = (r: number) =>
  r === WALL_ROW
    ? 38
    : r === LOFT_WALL
      ? LOFT_TOP + 36
      : r > LOFT_WALL
        ? LOFT_Y + (r - LOFT_WALL - 0.5) * CELL
        : FLOOR_Y + (r - 0.5) * CELL;
const at = ([c, r]: Cell): Point => ({ x: px(c), y: py(r) });
const cellAt = (p: Point): Cell => {
  const c = Math.floor((p.x - 20) / CELL);
  if (p.y >= LOFT_TOP)
    return [c, p.y < LOFT_Y ? LOFT_WALL : LOFT_WALL + 1 + Math.floor((p.y - LOFT_Y) / CELL)];
  return [c, p.y < FLOOR_Y ? WALL_ROW : 1 + Math.floor((p.y - FLOOR_Y) / CELL)];
};

const KEYS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};
const USE_KEYS = ['Space', 'Enter', 'KeyE', 'KeyJ'];

interface Roamer {
  x: number;
  y: number;
  face: number;
  path: Point[];
  mode: 'rest' | 'walk' | 'sleep';
  /** 자러 가는 길 */
  bed: boolean;
  until: number;
  loveAt: number;
}

export function createHomeScene(host: HTMLElement, opts: HomeSceneOptions): HomeScene {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  host.appendChild(canvas);
  const g = canvas.getContext('2d')!;
  let { view } = opts;
  let map = makeMap();
  const me = { ...at([3, 5]), y: py(5) - 6, look: 0, back: false };
  let moving = false;
  let path: Point[] = [];
  let goal: HomeTarget | null = null;
  let near: HomeTarget | null = null;
  let nearPet = 0;
  let cursor: Cell | null = null;
  let guestCell: Cell = [4, 4];
  let said = -1e9;
  let clock = 0;
  let last = 0;
  let raf = 0;
  let paused = false;
  let scale = 1;
  const cam = { x: 0, y: 0, ready: false };
  let pets: Roamer[] = [];
  const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

  function makeMap() {
    const { wide } = view;
    const bottom = py(lastRow(wide)) + CELL / 2;
    const end = hasLoft(wide) ? LOFT_Y + 3 * CELL : bottom;
    const sea = (x: number, y: number, w: number, h: number) => ({ kind: 'sea', x, y, w, h });
    const solid = [
      ...fixtures(wide)
        .filter((f) => f.kind !== 'bed')
        .flatMap((f) => f.cells),
      ...view.put.filter((p) => p.id !== CUSHION && isFloorCell(wide, p.at)).map((p) => p.at),
    ];
    const land = {
      width: W,
      height: end + 4,
      areas: [
        sea(0, 0, 20, end + 4),
        sea(W - 20, 0, 20, end + 4),
        sea(0, 0, W, FLOOR_Y),
        ...(hasLoft(wide) ? [sea(0, bottom + 4, W, LOFT_Y - bottom - 4)] : []),
      ],
      places: [],
      props: solid.map((c) => ({ kind: 'crate', ...at(c) })),
    } as unknown as Land;
    return buildWalkMap(land, RADIUS);
  }

  /** 놓은 것이 몸 위로 왔으면 옆으로 비킨다 */
  function settle(p: Point) {
    const next = slide(map, p, 0, 0);
    p.x = next.x;
    p.y = next.y;
  }
  const taken = (c: Cell) => view.put.some((p) => p.at[0] === c[0] && p.at[1] === c[1]);
  function seatGuest() {
    const seats: Cell[] = [
      [4, 4],
      [2, 3],
      [5, 4],
      [2, 4],
      [4, 3],
      [6, 2],
      [2, 5],
      [6, 5],
    ];
    guestCell = seats.find((c) => !taken(c)) ?? [4, 2];
  }
  const beds = (): Point[] => [
    { x: px(0), y: py(1) + 14 },
    { x: px(1), y: py(1) + 14 },
    { x: px(0), y: py(2) + 6 },
    { x: px(1), y: py(2) + 6 },
    ...view.put
      .filter((p) => p.id === CUSHION && p.at[1] >= 1 && p.at[1] < LOFT_WALL)
      .map((p) => at(p.at)),
  ];
  function callPets() {
    const seats = beds().reverse();
    pets = view.pets.map((_, i) => ({
      ...(i === 0 ? seats[0]! : at([pick([1, 2, 4, 5, 6]), pick([2, 3, 4])])),
      face: pick([-1, 1]),
      path: [],
      mode: i === 0 ? 'sleep' : 'rest',
      bed: false,
      until: i === 0 ? 9000 : 600 + i * 900,
      loveAt: -1e9,
    }));
    for (const p of pets) if (p.mode !== 'sleep') settle(p);
  }

  // ── 움직임 ───────────────────────────────────────────────
  function go(to: Point, then: HomeTarget | null) {
    const found = findPath(map, me, to);
    if (!found) return;
    path = found;
    goal = then;
  }
  const stop = () => {
    path = [];
    goal = null;
  };
  const spots = (): { kind: HomeTarget; x: number; y: number }[] => [
    ...fixtures(view.wide).flatMap((f) =>
      f.kind === 'bed'
        ? [{ kind: f.kind, x: (px(0) + px(1)) / 2, y: (py(1) + py(2)) / 2 }]
        : f.cells.map((c) => ({ kind: f.kind, ...at(c) })),
    ),
    { kind: 'door', ...at(doorCell(view.wide)), y: py(lastRow(view.wide)) + 22 },
    ...(view.guest ? [{ kind: 'guest' as const, ...at(guestCell) }] : []),
  ];
  function look() {
    let best: HomeTarget | null = null;
    let d = REACH;
    for (const s of spots()) {
      const far = Math.hypot(s.x - me.x, s.y - me.y) * (s.kind === 'door' ? 1.7 : 1);
      if (far < d) [best, d] = [s.kind, far];
    }
    pets.forEach((p, i) => {
      const far = Math.hypot(p.x - me.x, p.y - me.y) * 1.6;
      if (far < d) {
        [best, d] = ['pet', far];
        nearPet = i;
      }
    });
    if (best === near) return;
    near = best;
    opts.onTarget(near);
  }
  function use(kind = near) {
    if (!kind || view.decor) return;
    stop();
    if (kind === 'guest') said = clock;
    else if (kind === 'pet') {
      const p = pets[nearPet];
      if (p) {
        p.loveAt = clock;
        p.face = me.x > p.x ? 1 : -1;
      }
    } else if (kind === 'ladder') {
      const up = me.y < LOFT_TOP;
      Object.assign(me, at([LADDER.low[0] - 1, up ? LADDER.high[1] : LADDER.low[1]]));
      settle(me);
      cam.ready = false;
      look();
    } else {
      stick.release();
      held.clear();
      opts.onUse(kind);
    }
  }

  function walkPet(p: Roamer, dt: number) {
    if (p.mode === 'walk') {
      let left = 46 * dt;
      while (left > 0 && p.path.length > 0) {
        const to = p.path[0]!;
        const d = Math.hypot(to.x - p.x, to.y - p.y);
        if (Math.abs(to.x - p.x) > 1) p.face = Math.sign(to.x - p.x);
        if (d <= left) {
          p.x = to.x;
          p.y = to.y;
          p.path.shift();
        } else {
          p.x += ((to.x - p.x) / d) * left;
          p.y += ((to.y - p.y) / d) * left;
        }
        left -= d;
      }
      if (p.path.length > 0) return;
      p.mode = p.bed ? 'sleep' : 'rest';
      p.until = clock + (p.bed ? (view.night ? 40000 : 14000) : 1200) + Math.random() * 5000;
      return;
    }
    if (clock < p.until) return;
    p.bed = p.mode === 'rest' && Math.random() < (view.night ? 0.7 : 0.3);
    const free = beds().filter(
      (b) => !pets.some((o) => o !== p && Math.hypot(o.x - b.x, o.y - b.y) < 24),
    );
    if (p.bed && free.length === 0) p.bed = false;
    const to = p.bed
      ? pick(free)
      : at([
          Math.floor(Math.random() * HOME_COLS),
          2 + Math.floor(Math.random() * (lastRow(view.wide) - 1)),
        ]);
    p.path = findPath(map, p, to) ?? [];
    p.mode = 'walk';
  }

  function update(dt: number) {
    const push = stick.vector();
    let [dx, dy] = [push.x, push.y];
    if (!view.decor)
      for (const k of held) {
        dx += KEYS[k]![0];
        dy += KEYS[k]![1];
      }
    const n = Math.hypot(dx, dy);
    const before = { x: me.x, y: me.y };
    const step = SPEED * view.walkMul * dt;
    if (n > 0.05) {
      const k = (step * Math.min(1, n)) / n;
      Object.assign(me, slide(map, me, dx * k, dy * k));
    } else if (path.length > 0) {
      let left = step;
      while (left > 0 && path.length > 0) {
        const to = path[0]!;
        const d = Math.hypot(to.x - me.x, to.y - me.y);
        const k = d <= left ? 1 : left / d;
        me.x += (to.x - me.x) * k;
        me.y += (to.y - me.y) * k;
        if (d <= left) path.shift();
        left -= d;
      }
      if (path.length === 0 && goal) use(goal);
    }
    const mx = me.x - before.x;
    const my = me.y - before.y;
    moving = Math.hypot(mx, my) > 0.1;
    if (moving) {
      me.look = Math.abs(mx) > Math.abs(my) * 0.4 ? Math.sign(mx) : 0;
      me.back = my < 0 && Math.abs(my) > Math.abs(mx) * 1.2;
    }
    if (!isCalm()) for (const p of pets) walkPet(p, dt);
    look();
  }

  // ── 입력: 마을과 같다 ─────────────────────────────────────
  const held = new Set<string>();
  const stick = new Stick();
  let finger: { id: number; x: number; y: number; onBase: boolean } | null = null;
  const base = () => ({ x: 74, y: Math.max(90, host.clientHeight - 70) });
  const local = (e: PointerEvent): Point => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = (e: PointerEvent) => {
    if (paused || finger || e.button > 0) return;
    const p = local(e);
    const b = base();
    const onBase = Math.hypot(p.x - b.x, p.y - b.y) < STICK_R + 14;
    finger = { id: e.pointerId, ...p, onBase };
    if (onBase) {
      stop();
      stick.press(p.x, p.y, b);
    }
    canvas.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (finger?.id !== e.pointerId) return;
    const p = local(e);
    if (!stick.active && Math.hypot(p.x - finger.x, p.y - finger.y) > 12) {
      stop();
      stick.press(finger.x, finger.y);
    }
    stick.move(p.x, p.y);
  };
  const onUp = (e: PointerEvent) => {
    if (finger?.id !== e.pointerId) return;
    const f = finger;
    finger = null;
    const pushed = stick.active;
    stick.release();
    if (pushed || f.onBase || e.type === 'pointercancel') return;
    tap({ x: cam.x + f.x / scale, y: cam.y + f.y / scale });
  };
  function tap(p: Point) {
    const cell = cellAt(p);
    if (view.decor) {
      cursor = cell;
      opts.onCell(cell);
      return;
    }
    const i = pets.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < 20);
    if (i >= 0) {
      const q = pets[i]!;
      nearPet = i;
      if (Math.hypot(q.x - me.x, q.y - me.y) < REACH) use('pet');
      else go(q, 'pet');
      return;
    }
    const s = spots().find((x) => Math.hypot(x.x - p.x, x.y - p.y) < (x.kind === 'bed' ? 40 : 24));
    if (!s) return go(p, null);
    // 가까이 있으면 바로 한다. 눌러 가기는 그 앞까지 걸어가서 한다
    if (Math.hypot(s.x - me.x, s.y - me.y) < REACH) use(s.kind);
    else go(s, s.kind);
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (paused || e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = e.target instanceof HTMLElement && e.target.tagName === 'BUTTON';
    const dir = KEYS[e.code];
    if (dir) {
      e.preventDefault();
      if (view.decor) {
        const [c, r] = cursor ?? cellAt(me);
        const next: Cell = [c + dir[0], r + dir[1]];
        if (isFloorCell(view.wide, next) || isWallCell(view.wide, next)) cursor = next;
        else cursor = [c, r];
      } else {
        held.add(e.code);
        stop();
      }
      // 단추에 초점이 남아 있으면 스페이스가 그 단추를 누른다
      if (onButton) (e.target as HTMLElement).blur();
    } else if (USE_KEYS.includes(e.code) && !onButton && !e.repeat) {
      e.preventDefault();
      if (view.decor) opts.onCell(cursor ?? cellAt(me));
      else use();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => void held.delete(e.code);
  const onBlur = () => {
    held.clear();
    finger = null;
    stick.release();
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  // ── 그리기 ───────────────────────────────────────────────
  function aim() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    scale = Math.max(0.8, Math.min(2.2, w / W, Math.max(1, h / 330)));
    const vw = w / scale;
    const vh = h / scale;
    const loft = me.y >= LOFT_TOP;
    const top = loft ? LOFT_TOP - 14 : 0;
    // 좁은 화면에서는 아래의 스틱과 단추가 집을 가리지 않게 그만큼 더 내려가 보인다
    const covered = (w - W * scale) / 2 < base().x + STICK_R ? 110 / scale : 0;
    const floor = loft ? LOFT_Y + 3 * CELL + 14 : py(lastRow(view.wide)) + CELL / 2 + 22;
    const eye = view.decor && cursor ? at(cursor).y : me.y;
    const end = floor - top + covered <= vh ? floor : floor + covered;
    const y =
      end - top <= vh
        ? top - Math.max(0, Math.min((vh - covered - floor + top) / 2, 26))
        : Math.max(top, Math.min(end - vh, eye - vh / 2));
    cam.x = (W - vw) / 2;
    cam.y = cam.ready && !isCalm() ? cam.y + (y - cam.y) * 0.2 : y;
    cam.ready = true;
  }

  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    aim();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#4b3826';
    g.fillRect(0, 0, w, h);
    const k = scale * dpr;
    g.setTransform(k, 0, 0, k, -cam.x * k, -cam.y * k);
    drawHouse(g, view);
    const items: { y: number; draw: () => void }[] = [];
    for (const p of view.put) {
      const { x, y } = at(p.at);
      const wall = isWallCell(view.wide, p.at);
      const on = view.decor?.picked === p.id;
      const flat = p.id === CUSHION;
      const paint = () => {
        if (on) {
          g.fillStyle = 'rgba(255,214,90,0.75)';
          g.beginPath();
          g.roundRect(x - 19, y - 19, 38, 38, 8);
          g.fill();
        }
        if (view.night && p.emoji === '🏮') glow(x, y);
        if (!wall && !flat) shadow(g, x, y + 14, 14);
        if (flat) cushion(x, y);
        else emoji(g, p.emoji, x, wall ? y : y - 4, wall ? 30 : 32);
      };
      items.push({ y: wall ? -1e4 : flat ? y - 30 : y + 12, draw: paint });
    }
    pets.forEach((p, i) => {
      const def = view.pets[i]!;
      items.push({
        y: p.mode === 'sleep' ? p.y + 20 : p.y + 9,
        draw: () => {
          const lying = p.mode === 'sleep';
          g.save();
          // 자는 펫은 납작하게 눌러 엎드린 모습으로
          if (lying) {
            g.translate(p.x, p.y + 8);
            g.scale(1.08, 0.8);
            g.translate(-p.x, -p.y - 8);
          }
          drawPet(g, def.emoji, p.x, p.y + 2, lying ? 0 : clock, {
            ...def,
            whole: true,
            face: p.face,
            moving: p.mode === 'walk' && p.path.length > 0,
          });
          g.restore();
          if (clock - p.loveAt < 1600) emoji(g, '💗', p.x, p.y - 24 - (clock - p.loveAt) / 90, 16);
          else if (lying) emoji(g, '💤', p.x + 14, p.y - 18 + Math.sin(clock / 600) * 3, 14);
        },
      });
    });
    if (view.guest) {
      const s = at(guestCell);
      const { look: wear, name } = view.guest;
      items.push({
        y: s.y + 12,
        draw: () => {
          person(s.x, s.y, wear, Math.sign(me.x - s.x) * 0.8, 0, false);
          drawNameTag(g, name, clock - said > 6000 ? '💬' : null, s.x, s.y - 32, clock);
        },
      });
    }
    items.push({
      y: me.y + 12.5,
      draw: () =>
        person(me.x, me.y, HERO, me.look, moving ? Math.sin(clock / 90) : 0, me.back && moving),
    });
    items.sort((a, b) => a.y - b.y);
    for (const i of items) i.draw();
    if (view.night) {
      g.fillStyle = 'rgba(30,24,70,0.2)';
      g.fillRect(cam.x, cam.y, w / scale, h / scale);
    }
    if (view.decor) drawCells();
    const rect = { x: cam.x, y: cam.y, w: w / scale, h: h / scale };
    if (view.guest && !view.decor && clock - said < 6000) {
      const s = at(guestCell);
      drawBubble(g, view.guest.line, s.x, s.y - 40, rect);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    stick.draw(g, base());
  }
  function person(x: number, y: number, who: Look, side: number, step: number, back: boolean) {
    g.save();
    g.translate(x, y);
    shadow(g, 0, 14, 10);
    drawFigure(g, who, { look: side, step, back });
    g.restore();
  }
  function glow(x: number, y: number) {
    const light = g.createRadialGradient(x, y, 4, x, y, 70);
    light.addColorStop(0, 'rgba(255,200,90,0.75)');
    light.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = light;
    g.fillRect(x - 70, y - 70, 140, 140);
  }
  function cushion(x: number, y: number) {
    g.fillStyle = '#7a4a9c';
    g.beginPath();
    g.ellipse(x, y + 5, 18, 12, 0, 0, 7);
    g.fill();
    g.fillStyle = '#a874c8';
    g.beginPath();
    g.ellipse(x, y + 2, 17, 11, 0, 0, 7);
    g.fill();
    g.fillStyle = '#f0cf6a';
    g.beginPath();
    g.arc(x, y + 2, 2.4, 0, 7);
    g.fill();
  }
  function drawCells() {
    const { can } = view.decor!;
    const rows = Array.from({ length: 18 }, (_, r) => r);
    for (const r of rows)
      for (let c = 0; c < HOME_COLS; c++) {
        const cell: Cell = [c, r];
        if (!isFloorCell(view.wide, cell) && !isWallCell(view.wide, cell)) continue;
        const { x, y } = at(cell);
        const ok = can?.(cell);
        if (ok) {
          g.fillStyle = 'rgba(120,220,120,0.3)';
          g.fillRect(x - 18, y - 18, 36, 36);
        }
        g.strokeStyle = ok ? 'rgba(40,130,50,0.8)' : 'rgba(70,45,20,0.22)';
        g.lineWidth = 1;
        g.strokeRect(x - 18, y - 18, 36, 36);
      }
    if (cursor) {
      const { x, y } = at(cursor);
      g.strokeStyle = '#e8590c';
      g.lineWidth = 3;
      g.strokeRect(x - 19, y - 19, 38, 38);
    }
  }

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    last = now;
    clock += dt * 1000;
    update(dt);
    draw();
  };
  const observer = new ResizeObserver(() => {
    cam.ready = false;
    draw();
  });
  settle(me);
  seatGuest();
  callPets();
  observer.observe(host);
  raf = requestAnimationFrame(frame);

  return {
    setView(next) {
      const old = view;
      view = next;
      if (old.wide !== next.wide || old.put !== next.put) {
        map = makeMap();
        // 놓은 것 때문에 걷던 길이 막혔을 수 있다
        stop();
        if (nearestFree(map, me) !== null) settle(me);
        for (const p of pets) {
          p.path = [];
          if (p.mode === 'walk') p.mode = 'rest';
          if (p.mode === 'rest') settle(p);
          else if (!beds().some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 6)) p.until = 0;
        }
        seatGuest();
      }
      if (!next.decor) cursor = null;
      else if (!old.decor) {
        held.clear();
        stop();
      }
      if (old.pets.map((p) => p.emoji).join() !== next.pets.map((p) => p.emoji).join()) callPets();
    },
    setPaused(next) {
      if (paused === next) return;
      paused = next;
      onBlur();
      last = 0;
      if (paused) cancelAnimationFrame(raf);
      else raf = requestAnimationFrame(frame);
    },
    use,
    position: () => ({ cell: cellAt(me), target: near }),
    spot(cell) {
      const r = canvas.getBoundingClientRect();
      const p = at(cell);
      return { x: r.left + (p.x - cam.x) * scale, y: r.top + (p.y - cam.y) * scale };
    },
    destroy() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.remove();
    },
  };
}

// ── 집 그림 ────────────────────────────────────────────────

const rect = (g: Ctx, x: number, y: number, w: number, h: number, fill: string, r = 0) => {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};

function boards(g: Ctx, y: number, rows: number, light: string, dark: string) {
  rect(g, 20, y, W - 40, rows * CELL, light);
  g.strokeStyle = dark;
  g.lineWidth = 1;
  for (let i = 0; i <= rows * 2; i++) {
    g.beginPath();
    g.moveTo(20, y + i * 20);
    g.lineTo(W - 20, y + i * 20);
    const x = 20 + ((i * 97) % 300) + 10;
    g.moveTo(x, y + i * 20);
    g.lineTo(x, y + Math.min(rows * CELL, i * 20 + 20));
    g.stroke();
  }
}

function wall(g: Ctx, y: number, h: number, night: boolean, paper: string) {
  rect(g, 12, y, W - 24, h, paper);
  rect(g, 12, y, W - 24, 8, '#7a5230');
  rect(g, 12, y + h - 7, W - 24, 7, '#8a5a30');
  for (const x of [12, 176, W - 20]) rect(g, x, y, 8, h, '#8a5a30');
  // 창살문
  for (const x of [120, 240]) {
    rect(g, x - 17, y + 16, 34, 38, '#8a5a30', 2);
    rect(g, x - 14, y + 19, 28, 32, night ? '#3b4a7a' : '#fdf6e0');
    g.strokeStyle = '#a9794a';
    g.lineWidth = 1.5;
    g.beginPath();
    for (const d of [-7, 0, 7]) {
      g.moveTo(x + d, y + 19);
      g.lineTo(x + d, y + 51);
    }
    for (const d of [28, 42]) {
      g.moveTo(x - 14, y + d);
      g.lineTo(x + 14, y + d);
    }
    g.stroke();
  }
}

function drawHouse(g: Ctx, view: HomeView) {
  const { wide, night } = view;
  const bottom = py(lastRow(wide)) + CELL / 2;
  if (wide >= 2) {
    // 마당: 풀밭과 돌담, 디딤돌
    const y = py(9) - CELL / 2;
    rect(g, 8, y, W - 16, bottom - y + 12, '#a49a86', 4);
    rect(g, 20, y, W - 40, bottom - y, '#a9cf83');
    for (let i = 0; i < 26; i++)
      rect(g, 28 + ((i * 67) % 300), y + 8 + ((i * 41) % 146), 5, 2, '#8cb866');
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#cfc7b4';
      g.beginPath();
      g.ellipse(px(3), y + 20 + i * CELL, 15, 9, 0, 0, 7);
      g.fill();
    }
  }
  if (wide >= 1) {
    const y = py(6) - CELL / 2;
    rect(g, 12, y, W - 24, 3 * CELL + 6, '#7a5230');
    boards(g, y, 3, '#c79255', '#a8753f');
    rect(g, 20, y, W - 40, 5, '#8a5a30');
    if (wide >= 2)
      for (const x of [22, 170, W - 32]) rect(g, x, y + 3 * CELL - 14, 10, 20, '#8a5a30', 2);
  }
  rect(g, 12, 0, 8, FLOOR_Y + 5 * CELL, '#8a5a30');
  rect(g, W - 20, 0, 8, FLOOR_Y + 5 * CELL, '#8a5a30');
  boards(g, FLOOR_Y, 5, '#e6bd7e', '#cf9f5c');
  wall(g, 4, FLOOR_Y - 4, night, '#f3dfb9');
  if (wide < 2) rect(g, 12, bottom, W - 24, 10, '#7a5230', 2);
  // 드나드는 문
  rect(g, px(3) - 22, bottom - 4, 44, 16, wide >= 2 ? '#cfc7b4' : '#f0e2c0', 3);
  emoji(g, '⬇️', px(3), bottom + 4, 13);

  // 이불
  const bed = { x: 24, y: FLOOR_Y + 8 };
  rect(g, bed.x, bed.y, 74, 70, 'rgba(60,40,15,0.18)', 8);
  rect(g, bed.x + 1, bed.y - 2, 72, 68, '#f7f1e4', 8);
  rect(g, bed.x + 8, bed.y + 2, 26, 14, '#ffffff', 6);
  rect(g, bed.x + 40, bed.y + 2, 26, 14, '#ffffff', 6);
  rect(g, bed.x + 1, bed.y + 20, 72, 46, '#d95f76', 8);
  rect(g, bed.x + 1, bed.y + 20, 72, 9, '#7fc0a8', 4);

  // 궤(창고)
  const chest = at([3, 1]);
  shadow(g, chest.x, chest.y + 15, 19);
  rect(g, chest.x - 19, chest.y - 18, 38, 32, '#8f5a2c', 3);
  rect(g, chest.x - 19, chest.y - 18, 38, 10, '#a86d38', 3);
  rect(g, chest.x - 4, chest.y - 11, 8, 10, '#e2b84a', 2);
  for (const x of [-16, 12]) rect(g, chest.x + x, chest.y - 18, 4, 32, '#6f421c');

  // 부뚜막
  const stove = at([5, 1]);
  shadow(g, stove.x, stove.y + 15, 19);
  rect(g, stove.x - 19, stove.y - 10, 38, 25, '#b9a083', 4);
  rect(g, stove.x - 8, stove.y, 16, 15, '#3b2a1c', 6);
  emoji(g, '🔥', stove.x, stove.y + 8, 11);
  emoji(g, '🍲', stove.x, stove.y - 15, 23);

  // 거울
  const glass = at([7, 1]);
  shadow(g, glass.x, glass.y + 14, 13);
  rect(g, glass.x - 11, glass.y + 6, 22, 8, '#8a5a30', 3);
  g.fillStyle = '#8a5a30';
  g.beginPath();
  g.ellipse(glass.x, glass.y - 12, 15, 21, 0, 0, 7);
  g.fill();
  g.fillStyle = '#cfe8ee';
  g.beginPath();
  g.ellipse(glass.x, glass.y - 12, 11, 17, 0, 0, 7);
  g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(glass.x - 5, glass.y - 10);
  g.lineTo(glass.x + 3, glass.y - 21);
  g.stroke();

  if (!hasLoft(wide)) return;
  boards(g, LOFT_Y, 3, '#d3a566', '#b58545');
  wall(g, LOFT_TOP, LOFT_Y - LOFT_TOP, night, '#dcc39a');
  rect(g, 12, LOFT_Y, 8, 3 * CELL, '#8a5a30');
  rect(g, W - 20, LOFT_Y, 8, 3 * CELL, '#8a5a30');
  rect(g, 12, LOFT_Y + 3 * CELL, W - 24, 8, '#7a5230');
  for (const c of [LADDER.low, LADDER.high]) {
    const { x, y } = at(c);
    rect(g, x - 17, y - 17, 34, 34, 'rgba(50,30,10,0.35)', 5);
    for (const s of [-12, 8]) rect(g, x + s, y - 26, 4, 42, '#6f421c', 2);
    for (let i = 0; i < 4; i++) rect(g, x - 12, y - 20 + i * 10, 24, 4, '#a86d38', 1);
  }
}
