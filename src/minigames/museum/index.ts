/**
 * 걸어 들어가는 전시관(M9-40e, IDEAS 23가): 도감에 오른 것이 저절로 놓이고, 빈자리는 그림자로 보인다.
 * 스틱·방향키로 걷거나 전시품을 누르면 그 앞으로 간다. 돈도 시간도 들지 않고 돌려주는 것도 없다.
 */
import { cue } from '../../audio/cue';
import type { Exhibit, Museum } from '../../core/museum';
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow } from '../../gfx/figure';
import { Stick, STICK_R } from '../../gfx/stick';
import type { Look } from '../../data/schema';
import { GUESTS, museumText as t, type Guest } from '../../ui/museumText';
import { findPath, slide, type Point } from '../../world/walk';
import { defineMinigame } from '../engine/host';
import type { PadFrame, Scene, SceneContext, StageView } from '../engine/types';
import { box, write, type Ctx } from '../fair/frame';
import { drawCase, drawRoom, icon } from './art';
import {
  buildHall,
  CASE_W,
  DEEP,
  frontOf,
  GAP,
  HALL_W,
  MID,
  slotNear,
  WALL_H,
  type Case,
  type Slot,
} from './layout';

export interface MuseumPlan {
  museum: Museum;
  /** 전시품마다 적을 한 줄(크기, 횟수) */
  notes: Record<string, string>;
  seed: string;
  /** 손가락으로 하는 화면이면 스틱을 늘 보인다 */
  touch: boolean;
}
export type MuseumResult = Record<string, never>;

const WALK = 0.19;
const GUEST_WALK = 0.07;
const SIZE = 1.45;
/** 이만큼 끌면 누른 것이 아니라 스틱이다 */
const DRAG = 14;
const TALK_MS = 5200;

interface Body extends Point {
  face: number;
  back: boolean;
  moving: boolean;
  path: Point[];
}
interface Visitor extends Body {
  who: Guest;
  /** 보러 가는(보고 있는) 전시품 */
  see: { c: Case; s: Slot } | null;
  /** 이때까지 서 있는다 */
  until: number;
  say: string | null;
  saidAt: number;
}

/** 낱말 단위로 줄을 바꾼다 */
function wrap(g: Ctx, s: string, max: number): string[] {
  const rows: string[] = [];
  for (const word of s.split(' ')) {
    const last = rows.at(-1);
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= max)
      rows[rows.length - 1] = `${last} ${word}`;
    else rows.push(word);
  }
  return rows;
}

export function createMuseumScene(
  plan: MuseumPlan,
  ctx: SceneContext<MuseumResult>,
): Scene<MuseumResult> {
  const { museum } = plan;
  const hall = buildHall(museum);
  const rng = createRng(plan.seed, 'museum');
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng.next() * list.length)]!;
  const opened = museum.rooms.filter((r) => r.open).length;
  const top = hall.rooms[opened - 1]!.top;
  const shut = museum.rooms[opened];
  const door = { x: MID, y: hall.height };
  const keeper = { x: MID + 86, y: hall.height - 62 };
  const shown = hall.cases
    .filter((c) => c.room < opened)
    .flatMap((c) => c.slots.filter((s) => s.ex.have).map((s) => ({ c, s })));

  let now = 0;
  let finished = false;
  const me: Body = {
    x: MID,
    y: hall.height - 48,
    face: 0,
    back: true,
    moving: false,
    path: [],
  };
  const stick = new Stick();
  let stickId: number | null = null;
  let downs = new Map<number, Point>();
  let held = { x: 0, y: 0 };
  let view: StageView = { width: 360, height: 640 };
  let home = { x: 74, y: 640 - 78 };
  let cam = { x: 0, y: 0 };
  let near: { c: Case; s: Slot } | null = null;
  let keeperSaidAt = 0;

  const guests: Visitor[] = [];
  for (let i = 0; i < museum.guests && shown.length > 0; i++) {
    const see = pick(shown);
    guests.push({
      who: GUESTS[i % GUESTS.length]!,
      ...frontOf(see.c, see.s),
      face: 0,
      back: true,
      moving: false,
      path: [],
      see,
      until: 1500 + i * 1700,
      say: null,
      saidAt: -TALK_MS,
    });
  }

  const roomAt = (y: number) =>
    Math.max(
      0,
      hall.rooms.findIndex((r) => y >= r.top && y < r.bottom),
    );
  const talk = (v: Visitor) => {
    if (!v.see) return;
    v.say = v.who.says[v.see.c.kind](v.see.s.ex.name!);
    v.saidAt = now;
  };
  const speak = (v: Visitor) => {
    cue('tap');
    // 말을 걸면 멈춰 서서 보던(보러 가던) 것 이야기를 한다
    v.path = [];
    v.moving = false;
    v.until = now + TALK_MS;
    v.face = Math.sign(me.x - v.x) || 1;
    v.back = false;
    talk(v);
  };
  const greet = () => {
    cue('tap');
    keeperSaidAt = now;
  };

  /** 다음에 볼 것: 되도록 주인공이 있는 방에서, 아무도 안 보는 것으로 */
  const wander = (v: Visitor) => {
    const free = shown.filter(
      (x) => x.s !== v.see?.s && !guests.some((o) => o !== v && o.see?.s === x.s),
    );
    const here = free.filter((x) => x.c.room === roomAt(me.y));
    const from = here.length > 0 && rng.next() < 0.65 ? here : free;
    if (from.length === 0) {
      v.until = now + 6000;
      talk(v);
      return;
    }
    v.see = pick(from);
    v.path = findPath(hall.map, v, frontOf(v.see.c, v.see.s)) ?? [];
    v.say = null;
  };

  function follow(b: Body, far: number): void {
    let left = far;
    b.moving = b.path.length > 0;
    while (left > 0 && b.path.length > 0) {
      const to = b.path[0]!;
      const [dx, dy] = [to.x - b.x, to.y - b.y];
      const d = Math.hypot(dx, dy);
      if (Math.abs(dx) > 1) b.face = Math.sign(dx);
      b.back = dy < -Math.abs(dx);
      if (d <= left) {
        b.x = to.x;
        b.y = to.y;
        b.path.shift();
        left -= d;
      } else {
        b.x += (dx / d) * left;
        b.y += (dy / d) * left;
        left = 0;
      }
    }
  }

  const go = (to: Point) => {
    me.path = findPath(hall.map, me, to) ?? [];
  };

  function tap(sx: number, sy: number): void {
    const [x, y] = [sx + cam.x, sy + cam.y];
    const v = guests.find((o) => Math.abs(o.x - x) < 24 && y < o.y + 20 && y > o.y - 52);
    if (v) return speak(v);
    if (Math.abs(keeper.x - x) < 26 && Math.abs(keeper.y - 16 - y) < 38) return greet();
    if (y > door.y - 20 && Math.abs(x - MID) < 60) return go({ x: MID, y: door.y - 10 });
    for (const c of hall.cases) {
      if (c.room >= opened || x < c.x || x > c.x + CASE_W || y > c.y + 6 || y < c.y - 88) continue;
      const s = c.slots.find((o) => Math.abs(o.x - x) <= o.w / 2 + 3);
      if (s) return go(frontOf(c, s));
    }
    go({ x, y });
  }

  function read(pad: PadFrame | undefined): void {
    if (!pad) return;
    for (const p of pad.pressed) {
      if (stickId === null && Math.hypot(p.x - home.x, p.y - home.y) < STICK_R + 8) {
        stickId = p.id;
        stick.press(p.x, p.y, home);
      } else downs.set(p.id, { x: p.x, y: p.y });
    }
    const alive = new Set<number>();
    for (const p of pad.pointers) {
      alive.add(p.id);
      if (p.id === stickId) stick.move(p.x, p.y);
      else if (
        stickId === null &&
        downs.has(p.id) &&
        Math.hypot(p.x - p.startX, p.y - p.startY) > DRAG
      ) {
        downs.delete(p.id);
        stickId = p.id;
        stick.press(p.startX, p.startY);
        stick.move(p.x, p.y);
      }
    }
    if (stickId !== null && !alive.has(stickId)) {
      stickId = null;
      stick.release();
    }
    const rest = new Map<number, Point>();
    for (const [id, p] of downs)
      if (alive.has(id)) rest.set(id, p);
      else tap(p.x, p.y);
    downs = rest;
    if (pad.keyPressed.includes('attack')) {
      const v = guests
        .map((o) => ({ o, d: Math.hypot(o.x - me.x, o.y - me.y) }))
        .sort((a, b) => a.d - b.d)[0];
      if (Math.hypot(keeper.x - me.x, keeper.y - me.y) < 90) greet();
      else if (v && v.d < 120) speak(v.o);
    }
    const k = pad.keys;
    const x = Number(k.has('right')) - Number(k.has('left'));
    const y = Number(k.has('down')) - Number(k.has('up'));
    const n = Math.hypot(x, y) || 1;
    held = x || y ? { x: x / n, y: y / n } : stick.vector();
  }

  const follows = () => {
    const { width: w, height: h } = view;
    return {
      x: w >= HALL_W ? (HALL_W - w) / 2 : Math.max(0, Math.min(HALL_W - w, me.x - w / 2)),
      // 아래쪽 스틱에 문이 가리지 않게 바닥 밑을 조금 비운다
      y: Math.max(top - 60, Math.min(hall.height - h + (plan.touch ? 96 : 46), me.y - h * 0.56)),
    };
  };
  cam = follows();

  const keeperLine = () =>
    museum.found === 0
      ? t.keeper.empty
      : museum.found >= museum.total
        ? t.keeper.all
        : museum.guests >= 5
          ? t.keeper.many
          : t.keeper.some;

  return {
    update(dt, input, at) {
      now = at;
      read(input.pad);
      if (held.x || held.y) {
        me.path = [];
        const to = slide(hall.map, me, held.x * WALK * dt, held.y * WALK * dt);
        me.moving = Math.hypot(to.x - me.x, to.y - me.y) > 0.1;
        me.x = to.x;
        me.y = to.y;
        if (Math.abs(held.x) > 0.25) me.face = Math.sign(held.x);
        me.back = held.y < -Math.abs(held.x);
      } else follow(me, WALK * dt);
      if (!me.moving && near && me.y > near.c.y) me.back = true;
      const seen = near?.s;
      near = slotNear(hall, me.x, me.y);
      if (near && near.s !== seen && near.s.ex.have) cue(near.c.kind === 'tank' ? 'bubble' : 'tap');
      for (const v of guests) {
        if (v.path.length > 0) {
          follow(v, GUEST_WALK * dt);
          if (v.path.length === 0) {
            v.moving = false;
            v.back = true;
            v.until = now + 5200 + rng.next() * 5200;
            talk(v);
          }
        } else if (now > v.until) wander(v);
      }
      cam = follows();
      if (!finished && me.y > door.y - 16 && Math.abs(me.x - MID) < 46) {
        finished = true;
        ctx.finish({});
      }
    },
    render(g, stage) {
      view = stage;
      const { width: w, height: h } = stage;
      home = { x: 74, y: h - 78 };
      cam = follows();
      const t0 = isCalm() ? 0 : now;
      g.fillStyle = '#2b231c';
      g.fillRect(0, 0, w, h);
      g.save();
      g.translate(-cam.x, -cam.y);
      const sees = (y0: number, y1: number) => y1 > cam.y && y0 < cam.y + h;
      museum.rooms.forEach((r, i) => {
        const at = hall.rooms[i]!;
        if (r.open && sees(at.top, at.bottom)) drawRoom(g, r, at, museum.rooms[i + 1], i === 0, t0);
      });
      const things: { y: number; draw(): void }[] = [];
      for (const c of hall.cases)
        if (c.room < opened && sees(c.y - 100, c.y + 20))
          things.push({ y: c.y - DEEP / 2, draw: () => drawCase(g, c, t0) });
      const body = (b: Body, look: Look) => {
        things.push({
          y: b.y,
          draw: () => {
            shadow(g, b.x, b.y + 3, 14);
            g.save();
            g.translate(b.x, b.y - 14 * SIZE + 3);
            g.scale(SIZE, SIZE);
            drawFigure(g, look, {
              look: b.face * 0.6,
              back: b.back,
              step: b.moving ? Math.sin(now / 90) : 0,
              blink: now % 3600 < 130,
            });
            g.restore();
          },
        });
      };
      for (const v of guests) if (sees(v.y - 60, v.y + 20)) body(v, v.who.look);
      body(
        { ...keeper, face: Math.sign(me.x - keeper.x), back: false, moving: false, path: [] },
        { shirt: '#8a5b7a', hat: 'gat' },
      );
      body(me, HERO);
      things.sort((a, b) => a.y - b.y);
      for (const x of things) x.draw();
      if (near) {
        // 보고 있는 것의 테두리
        const { c, s } = near;
        g.strokeStyle = '#ffcf4a';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(s.x - s.w / 2 - 1, c.y - 86, s.w + 2, 88, 8);
        g.stroke();
      }
      if (cam.y + h > door.y - 30) {
        box(g, MID - 50, door.y + 4, 100, 30, '#5a4632', '#33261a', 8);
        write(g, t.out, MID, door.y + 19.5, 14, '#fff3dc');
      }
      for (const v of guests)
        if (
          v.say &&
          now - v.saidAt < TALK_MS &&
          sees(v.y - 150, v.y) &&
          Math.abs(v.x - cam.x - w / 2) < w / 2 + 10
        )
          bubble(g, v.who.name, v.say, v.x, v.y - 56, w);
      if (now - keeperSaidAt < TALK_MS && !near)
        bubble(g, t.keeper.name, keeperLine(), keeper.x, keeper.y - 56, w);
      g.restore();

      hud(g, w);
      if (plan.touch || stick.active) stick.draw(g, home);
    },
    currentResult: () => ({}),
    inspect: () => ({
      x: me.x,
      y: me.y,
      room: roomAt(me.y),
      guests: guests.length,
      near: near?.s.ex.id ?? null,
      cam,
      rooms: opened,
      slots: hall.cases
        .filter((c) => c.room < opened)
        .flatMap((c) => c.slots.map((s) => ({ id: s.ex.id, ...frontOf(c, s) }))),
    }),
  };

  function bubble(g: Ctx, name: string, say: string, x: number, y: number, w: number): void {
    const max = Math.min(230, w - 40);
    g.font = 'bold 14px system-ui, sans-serif';
    const rows = wrap(g, say, max - 24);
    const wide = Math.max(...rows.map((r) => g.measureText(r).width), g.measureText(name).width);
    const bw = wide + 24;
    const bh = rows.length * 19 + 30;
    const lo = Math.max(cam.x, 0) + 6;
    const hi = Math.min(cam.x + w, HALL_W) - bw - 6;
    const bx = Math.max(lo, Math.min(hi, x - bw / 2));
    box(g, bx, y - bh, bw, bh, 'rgba(255,253,245,0.97)', '#b98a5a', 12);
    g.fillStyle = 'rgba(255,253,245,0.97)';
    g.beginPath();
    g.moveTo(x - 7, y - 1);
    g.lineTo(x + 7, y - 1);
    g.lineTo(x, y + 8);
    g.fill();
    write(g, name, bx + 12, y - bh + 14, 12, '#a3562a', 'left');
    rows.forEach((r, i) => write(g, r, bx + 12, y - bh + 33 + i * 19, 14, '#33261a', 'left'));
  }

  /** 위쪽 카드: 앞에 선 것의 이름과 실마리, 아니면 지금 방 */
  function hud(g: Ctx, w: number): void {
    const cw = Math.min(400, w - 16);
    const x = (w - cw) / 2;
    const atDoor = shut && me.y < top + WALL_H + 70 && Math.abs(me.x - MID) < GAP.w;
    if (atDoor) {
      box(g, x, 8, cw, 58, 'rgba(255,250,238,0.97)', '#b98a5a', 12);
      write(g, t.shut(shut.def.name), w / 2, 26, 16);
      write(
        g,
        t.more(shut.def.opens - museum.found),
        w / 2,
        48,
        14,
        '#6b5a45',
        'center',
        false,
        cw - 20,
      );
      return;
    }
    if (!near) {
      const r = museum.rooms[roomAt(me.y)]!;
      box(g, w / 2 - 100, 8, 200, 32, 'rgba(255,250,238,0.92)', '#b98a5a', 16);
      write(
        g,
        `${r.def.emoji} ${t.room(r.def.name, r.found, r.exhibits.length)}`,
        w / 2,
        24.5,
        14,
        '#3a2a18',
        'center',
        true,
        184,
      );
      return;
    }
    const { ex } = near.s;
    g.font = '14px system-ui, sans-serif';
    const rows = wrap(g, note(ex), cw - 84).slice(0, 3);
    const ch = 44 + rows.length * 19;
    box(
      g,
      x,
      8,
      cw,
      ch,
      'rgba(255,250,238,0.97)',
      ex.have ? (ex.glow ?? '#b98a5a') : '#8d8478',
      12,
    );
    icon(g, ex, x + 36, 8 + ch / 2, 34, 'rgba(30,24,40,0.55)');
    write(g, ex.name ?? t.unknown, x + 70, 27, 17, '#2b2118', 'left', true, cw - 84);
    rows.forEach((r, i) => write(g, r, x + 70, 50 + i * 19, 14, '#6b5a45', 'left', false));
  }

  function note(ex: Exhibit): string {
    if (ex.have) return plan.notes[ex.id] ?? t.held;
    if (ex.name === null) return t.unheard;
    const from = ex.from.slice(0, 3).map((f) => `${f.emoji} ${f.name}`);
    return from.length > 0 ? t.hint(from.join(', ')) : t.hintNone;
  }
}

export const museumMinigame = defineMinigame<MuseumPlan, MuseumResult>(
  'museum',
  createMuseumScene,
  { pad: true },
);
