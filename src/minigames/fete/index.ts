/**
 * 명절 넷 (M9-40c, IDEAS 29가): 온 마을이 모인 마당을 걸어 다니며 논다. 이기고 지는 것도, 시간도 없다.
 * - 꽃놀이: 날리는 꽃잎을 줍는다 / 강놀이: 이웃과 물장구 / 달맞이: 손잡고 빙빙 / 불놀이: 하늘에 불꽃 쏘기
 * 돌려주는 것은 음식을 먹었는지와 놀이를 한 바탕 다 놀았는지뿐이다.
 */
import { cue } from '../../audio/cue';
import type { PetLook } from '../../core/pets';
import type { FeastDecor } from '../../data/feast';
import type { FeteDef, Look } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { defineMinigame } from '../engine/host';
import type { PadFrame, Scene, SceneContext } from '../engine/types';
import { box, lanternRow, words, write, type Ctx } from '../fair/frame';
import { drawHome, yardItems } from './yard';

export type FeteKind = FeteDef['kind'];
export interface FetePlan {
  kind: FeteKind;
  /** 모인 이웃 여덟과 오늘 하는 말 */
  people: { name: string; look: Look; line: string }[];
  pets: { look: PetLook; sound: string }[];
  food: { emoji: string; name: string };
  /** 내가 여는 잔치(M9-40g): 우리 집 마당이고, 상에 음식 셋이 오른다 */
  yard?: { foods: string[]; decor: FeastDecor };
}
export interface FeteResult {
  ate: boolean;
  played: boolean;
}

/** 한 바탕 논 것으로 치는 만큼 */
export const GOAL: Record<FeteKind, number> = { blossom: 12, river: 10, moon: 3, fire: 8 };

const DOOR = 572;
const WALK = 0.14;
const STALL = { x: 62, y: 262 };
const SIZE = 1.45;
/** 강놀이의 물 */
const WATER = { top: 386, bottom: 540 };
/** 달맞이의 손잡은 동그라미 */
const RING = { x: 180, y: 412, rx: 112, ry: 80 };
const FIRE = { x: 180, y: 356 };
const LAUGHS = 6;

const SPOTS: Record<FeteKind, readonly (readonly [number, number])[]> = {
  blossom: [
    [120, 268],
    [250, 262],
    [306, 306],
    [46, 372],
    [318, 412],
    [52, 480],
    [300, 508],
    [186, 292],
  ],
  river: [
    [66, 424],
    [138, 406],
    [222, 412],
    [300, 430],
    [58, 500],
    [292, 508],
    [226, 500],
    [286, 296],
  ],
  moon: [],
  fire: [
    [98, 318],
    [262, 318],
    [70, 384],
    [290, 384],
    [104, 452],
    [256, 452],
    [314, 296],
    [42, 510],
  ],
};

interface Walker {
  x: number;
  y: number;
  face: number;
  moving: boolean;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
  life: number;
  color: string;
}

const PINKS = ['#ffd3e0', '#ffb3cb', '#ff9dbd'];
const PAPER = ['#ffd45e', '#ff8f6b', '#8fe3c7', '#9cc4ff', '#ff9fd0'];

/** 0~1의 고정된 흩뿌림 */
const spread = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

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

export function createFeteScene(plan: FetePlan, ctx: SceneContext<FeteResult>): Scene<FeteResult> {
  const { kind } = plan;
  const say = words(ctx.labels);
  const goalCount = GOAL[kind];
  let now = 0;
  const me: Walker = { x: 180, y: DOOR - 36, face: 1, moving: false };
  const pets: Walker[] = plan.pets.map((_, i) => ({
    x: 180 + (i % 2 ? 30 : -30) * (1 + i * 0.4),
    y: DOOR - 14,
    face: 1,
    moving: false,
  }));
  const people = plan.people.map((_, i) => {
    const [x, y] = SPOTS[kind][i % Math.max(1, SPOTS[kind].length)] ?? [0, 0];
    return { x, y, face: x < 180 ? 1 : -1, hopAt: -9999, said: false };
  });
  let goal: { x: number; y: number } | null = null;
  let ate = false;
  let bites = 0;
  let count = 0;
  let playedAt = -1;
  let finished = false;
  let bubble: { who: number; text: string; at: number } | null = null;
  const cries: { s: string; x: number; y: number; at: number }[] = [];
  const bits: Bit[] = [];

  // 놀이마다의 것
  const petals: { x: number; y: number; h: number; id: number }[] = [];
  let petalNo = 0;
  const throws: { from: Walker; to: Walker; who: number; at: number; mine: boolean }[] = [];
  let joined = false;
  let spin = 0.00025;
  let way = 1;
  let angle = 0;
  const rockets: { x: number; y: number; sx: number; sy: number; at: number; no: number }[] = [];
  let shots = 0;
  const trail: { x: number; y: number; at: number; cut: boolean }[] = [];

  const inWater = (w: { y: number }) =>
    kind === 'river' && w.y > WATER.top + 6 && w.y < WATER.bottom;
  const cry = (s: string, x: number, y: number) => {
    cries.push({ s, x, y, at: now });
    if (cries.length > 8) cries.shift();
  };
  const burst = (x: number, y: number, n: number, colors: readonly string[], power: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + spread(now + i);
      const v = power * (0.5 + spread(i * 3 + now) * 0.7);
      bits.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        at: now,
        life: 700 + spread(i + now) * 700,
        color: colors[i % colors.length]!,
      });
    }
    if (bits.length > 260) bits.splice(0, bits.length - 260);
  };
  const add = (n = 1) => {
    count += n;
    if (playedAt >= 0 || count < goalCount) return;
    playedAt = now;
    cue('won');
    for (const x of [70, 180, 290]) burst(x, 230, 22, PAPER, 0.16);
    cry(say('cheer'), 180, 250);
  };
  const laugh = (i: number) => {
    const p = people[i]!;
    p.hopAt = now;
    cry(say(`laugh${Math.floor(spread(now + i) * LAUGHS)}`), p.x, p.y - 44);
  };
  /** 이웃에게 말을 건다. 처음에는 오늘의 한마디, 그다음은 웃음 */
  const poke = (i: number) => {
    const p = people[i]!;
    p.face = Math.sign(me.x - p.x) || 1;
    if (p.said && bubble?.who !== i) laugh(i);
    else {
      bubble = bubble?.who === i ? null : { who: i, text: plan.people[i]!.line, at: now };
      p.said = true;
    }
    cue('tap');
  };
  const splash = (i: number) => {
    const p = people[i]!;
    me.face = Math.sign(p.x - me.x) || 1;
    throws.push({ from: { ...me }, to: { ...p, moving: false }, who: i, at: now, mine: true });
    if (!p.said) {
      bubble = { who: i, text: plan.people[i]!.line, at: now + 300 };
      p.said = true;
    }
    cue('splash');
  };
  const eat = () => {
    ate = true;
    bites += 1;
    cue('eat');
    cry(say(bites === 1 ? 'yum' : bites < 4 ? 'more' : 'full'), me.x, me.y - 46);
  };
  const shoot = (x: number, y: number) => {
    rockets.push({ x, y, sx: me.x, sy: me.y - 30, at: now, no: shots++ });
    cue('throw');
  };
  const turn = () => {
    way = -way;
    spin = Math.min(0.0019, spin + 0.0003);
    cue('bell');
    laugh(Math.floor(spread(now) * people.length));
  };
  const leave = (x: number, y: number) => {
    joined = false;
    const a = Math.atan2((y - RING.y) / RING.ry, (x - RING.x) / RING.rx);
    me.x = RING.x + Math.cos(a) * RING.rx * 1.34;
    me.y = Math.min(DOOR - 6, RING.y + Math.sin(a) * RING.ry * 1.5);
  };
  const ringAt = (x: number, y: number) =>
    Math.hypot((x - RING.x) / RING.rx, (y - RING.y) / RING.ry);

  const nearest = (reach: number) =>
    people
      .map((p, i) => ({ i, d: Math.hypot(p.x - me.x, p.y - me.y) }))
      .filter((p) => p.d < reach)
      .sort((a, b) => a.d - b.d)[0]?.i ?? -1;
  const byStall = () => Math.hypot(me.x - STALL.x, me.y - STALL.y - 24) < 48;

  function read(pad: PadFrame | undefined) {
    if (!pad) return;
    for (const p of pad.pressed) {
      if (kind === 'fire' && p.y < 214) {
        shoot(p.x, Math.max(24, p.y));
        continue;
      }
      if (Math.hypot(p.x - STALL.x, p.y - STALL.y + 10) < 36) {
        if (joined) leave(STALL.x, STALL.y);
        if (byStall()) eat();
        else goal = { x: STALL.x + 14, y: STALL.y + 34 };
        continue;
      }
      if (joined && ringAt(p.x, p.y - 10) < 1.45 && p.y < DOOR - 14) {
        turn();
        continue;
      }
      // 이웃 곁에 떨어진 꽃잎은 말을 걸지 않고 주우러 간다
      const leaf = petals.find((q) => q.h < 90 && Math.hypot(q.x - p.x, q.y - q.h - p.y) < 20);
      if (leaf) {
        goal = { x: leaf.x, y: leaf.y };
        continue;
      }
      const who = people.findIndex((q) => Math.hypot(q.x - p.x, q.y - 14 - p.y) < 30);
      if (who >= 0) {
        const q = people[who]!;
        if (kind !== 'river' || who === 7) poke(who);
        else if (Math.hypot(q.x - me.x, q.y - me.y) < 170) splash(who);
        else goal = { x: q.x + (q.x < 180 ? 60 : -60), y: q.y };
        continue;
      }
      if (joined) leave(p.x, p.y);
      goal = { x: p.x, y: p.y };
    }
    const held = pad.pointers[0];
    if (held && Math.hypot(held.x - held.startX, held.y - held.startY) > 12) {
      if (kind === 'fire') {
        // 불놀이에서는 끌면 불빛으로 그림을 그린다
        goal = null;
        const last = trail.at(-1);
        if (!last || last.x !== held.x || last.y !== held.y)
          trail.push({ x: held.x, y: held.y, at: now, cut: !last || now - last.at > 120 });
      } else if (goal) goal = { x: held.x, y: held.y };
    }
    if (joined && pad.keyPressed.some((k) => ['up', 'down', 'left', 'right'].includes(k))) {
      const k = pad.keyPressed;
      leave(
        RING.x + (k.includes('right') ? 99 : k.includes('left') ? -99 : 0),
        RING.y + (k.includes('down') ? 99 : k.includes('up') ? -99 : 0),
      );
    }
    if (pad.keyPressed.includes('attack')) {
      if (joined) turn();
      else if (byStall()) eat();
      else if (kind === 'river' && inWater(me) && nearest(170) >= 0) splash(nearest(170));
      else if (nearest(58) >= 0) poke(nearest(58));
      else if (kind === 'fire')
        shoot(50 + spread(shots * 7 + 1) * 260, 50 + spread(shots * 5 + 2) * 120);
    }
  }

  function walk(b: Walker, x: number, y: number, step: number, stop: number) {
    const [dx, dy] = [x - b.x, y - b.y];
    const d = Math.hypot(dx, dy);
    b.moving = d > stop;
    if (!b.moving) return;
    const go = Math.min(d - stop, step * (inWater(b) ? 0.7 : 1));
    b.x += (dx / d) * go;
    b.y += (dy / d) * go;
    if (Math.abs(dx) > 2) b.face = Math.sign(dx);
  }

  function play(dt: number) {
    if (kind === 'blossom') {
      if (petals.length < 8 && now > petalNo * 260) {
        const n = petalNo++;
        petals.push({
          x: 30 + spread(n * 3 + 1) * 300,
          y: 300 + spread(n * 5 + 2) * 240,
          h: 200,
          id: n,
        });
      }
      for (const p of petals) p.h = Math.max(0, p.h - dt * 0.085);
      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i]!;
        if (p.h > 46 || Math.hypot(p.x - me.x, p.y - me.y) > 27) continue;
        petals.splice(i, 1);
        burst(p.x, p.y - p.h, 6, PINKS, 0.06);
        cue('pick');
        add();
      }
    }
    if (kind === 'river')
      for (let i = throws.length - 1; i >= 0; i--) {
        const t = throws[i]!;
        if (now - t.at < 420) continue;
        throws.splice(i, 1);
        const at = t.mine ? people[t.who]! : me;
        burst(at.x, at.y - 18, 14, ['#d8f4ff', '#a6e1f7', '#ffffff'], 0.09);
        cue('splash');
        if (t.mine) {
          laugh(t.who);
          add();
          // 맞은 이웃이 곧바로 되돌려 준다
          throws.push({
            from: { ...people[t.who]!, moving: false },
            to: { ...me },
            who: t.who,
            at: now + 260,
            mine: false,
          });
        } else cry(say('wet'), me.x, me.y - 46);
      }
    if (kind === 'moon') {
      if (!joined && ringAt(me.x, me.y) < 1.16) {
        joined = true;
        goal = null;
        cue('good');
        cry(say('join'), RING.x, RING.y);
      }
      const pace = joined ? spin : 0.0002;
      if (joined) spin = Math.max(0.0007, spin - dt * 0.00000004);
      angle += way * pace * dt;
      if (joined) add((pace * dt) / (Math.PI * 2));
      const n = people.length + 1;
      const seat = (i: number) => {
        const a = angle + (i / n) * Math.PI * 2;
        return { x: RING.x + Math.cos(a) * RING.rx, y: RING.y + Math.sin(a) * RING.ry, a };
      };
      people.forEach((p, i) => {
        const s = seat(i + 1);
        p.x = s.x;
        p.y = s.y;
        p.face = -Math.sign(Math.sin(s.a) * way) || 1;
      });
      if (joined) {
        const s = seat(0);
        const near = Math.hypot(s.x - me.x, s.y - me.y);
        const k = near < 8 ? 1 : 0.16;
        me.x += (s.x - me.x) * k;
        me.y += (s.y - me.y) * k;
        me.face = -Math.sign(Math.sin(s.a) * way) || 1;
        me.moving = true;
      }
    }
    if (kind === 'fire') {
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]!;
        if (now - r.at < 620) continue;
        rockets.splice(i, 1);
        const color = PAPER[r.no % PAPER.length]!;
        burst(r.x, r.y, 34, [color, '#fff4cf', color], 0.11);
        cue('blast');
        laugh(r.no % people.length);
        add();
      }
      while (trail[0] && now - trail[0].at > 1900) trail.shift();
    }
  }

  return {
    update(dt, input, t) {
      now = t;
      read(input.pad);
      const keys = input.pad?.keys;
      const kx = Number(!!keys?.has('right')) - Number(!!keys?.has('left'));
      const ky = Number(!!keys?.has('down')) - Number(!!keys?.has('up'));
      if (!joined) {
        if (kx || ky) {
          goal = null;
          const n = Math.hypot(kx, ky);
          walk(me, me.x + (kx / n) * 40, me.y + (ky / n) * 40, WALK * dt, 0);
        } else if (goal) {
          walk(me, goal.x, goal.y, WALK * dt, 2);
          if (!me.moving) goal = null;
        } else me.moving = false;
        me.x = Math.max(22, Math.min(338, me.x));
        me.y = Math.max(250, Math.min(DOOR + 8, me.y));
        // 모닥불은 비켜 간다
        const fd = Math.hypot(me.x - FIRE.x, (me.y - FIRE.y) * 1.3);
        if (kind === 'fire' && fd < 46) {
          me.x = FIRE.x + ((me.x - FIRE.x || 1) / (fd || 1)) * 46;
          me.y = FIRE.y + (((me.y - FIRE.y) * 1.3) / (fd || 1)) * 36;
        }
        if (!ate && byStall()) eat();
      }
      play(dt);
      pets.forEach((p, i) => {
        const a = i * 2.4 + 2.2;
        const home = joined ? RING : me;
        const r = joined ? 26 + i * 6 : 34 + i * 10;
        walk(p, home.x + Math.cos(a) * r, home.y + 10 + Math.sin(a) * r * 0.6, WALK * dt * 1.15, 7);
      });
      for (const b of bits) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vy += dt * 0.00012;
      }
      while (bits[0] && now - bits[0].at > 1500) bits.shift();
      if (bubble && now - bubble.at > 4600) bubble = null;
      if (me.y > DOOR && !joined && !finished) {
        finished = true;
        ctx.finish({ ate, played: playedAt >= 0 });
      }
    },
    render(g) {
      const calm = isCalm();
      const night = kind === 'moon' || kind === 'fire';
      backdrop(g, kind, now, calm, !!plan.yard);
      if (plan.yard) drawHome(g, plan.yard.decor, night, calm ? 0 : now);
      if (kind === 'river') river(g, now, calm);
      if (kind === 'moon') {
        g.strokeStyle = 'rgba(255,240,190,0.28)';
        g.lineWidth = 16;
        g.beginPath();
        g.ellipse(RING.x, RING.y + 16, RING.rx, RING.ry, 0, 0, 7);
        g.stroke();
      }

      const items: { y: number; draw(): void }[] = [];
      const person = (
        w: { x: number; y: number; face: number },
        look: Look,
        step: number,
        hop: number,
      ) => {
        const paint = () => {
          g.save();
          g.translate(w.x, w.y - 12 - hop);
          g.scale(SIZE, SIZE);
          drawFigure(g, look, { look: w.face * 0.6, step });
          g.restore();
        };
        if (inWater(w)) {
          g.save();
          g.beginPath();
          g.rect(w.x - 60, w.y - 90, 120, 92);
          g.clip();
          paint();
          g.restore();
          g.strokeStyle = 'rgba(255,255,255,0.8)';
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(w.x, w.y + 2, 19 + (calm ? 0 : Math.sin(now / 400 + w.x) * 2), 5, 0, 0, 7);
          g.stroke();
        } else {
          shadow(g, w.x, w.y + 9, 16);
          paint();
        }
      };
      const cheer = playedAt >= 0 && now - playedAt < 3200;
      people.forEach((p, i) =>
        items.push({
          y: p.y,
          draw() {
            const age = now - p.hopAt;
            const hop = calm
              ? 0
              : age < 520
                ? Math.sin((age / 520) * Math.PI) * 13
                : Math.abs(Math.sin(now / (cheer ? 130 : 480) + i * 1.3)) * (cheer ? 9 : 2);
            person(p, plan.people[i]!.look, kind === 'moon' ? Math.sin(now / 120 + i) : 0, hop);
          },
        }),
      );
      items.push({
        y: me.y + 0.1,
        draw() {
          person(me, HERO, me.moving ? Math.sin(now / 90) : 0, 0);
          if (kind === 'blossom' && count > 0) crown(g, me.x, me.y - 46, Math.min(count, 12));
        },
      });
      pets.forEach((p, i) =>
        items.push({
          y: p.y,
          draw() {
            const { look } = plan.pets[i]!;
            drawPet(g, look.emoji, p.x, p.y - 2, now + i * 300, {
              ...look,
              face: p.face,
              moving: p.moving,
              size: 28,
            });
          },
        }),
      );
      items.push({
        y: STALL.y + 8,
        draw: () => stall(g, plan.yard?.foods ?? [plan.food.emoji], night, now, calm),
      });
      if (plan.yard) items.push(...yardItems(g, plan.yard.decor, night, calm ? 0 : now));
      if (kind === 'fire')
        items.push({ y: FIRE.y, draw: () => bonfire(g, FIRE.x, FIRE.y, now, calm) });
      for (const p of petals)
        items.push({
          y: p.y - 1,
          draw() {
            const x = p.x + Math.sin(p.h / 22 + p.id) * 14 * Math.min(1, p.h / 40);
            shadow(g, p.x, p.y + 5, 7);
            g.fillStyle = 'rgba(255,255,255,0.65)';
            g.beginPath();
            g.arc(x, p.y - p.h, 13, 0, 7);
            g.fill();
            petal(g, x, p.y - p.h, 9, p.h > 0 && !calm ? now / 500 + p.id : p.id, '#ff8fb4');
          },
        });
      items.sort((a, b) => a.y - b.y);
      for (const it of items) it.draw();
      if (kind === 'moon') {
        // 이웃끼리 맞잡은 손
        g.strokeStyle = '#f3c9a0';
        g.lineWidth = 4;
        g.lineCap = 'round';
        const ring = joined ? [me, ...people] : people;
        ring.forEach((p, i) => {
          const q = ring[(i + 1) % ring.length]!;
          if (Math.hypot(q.x - p.x, q.y - p.y) > 100) return;
          g.beginPath();
          g.moveTo(p.x + (q.x - p.x) * 0.24, p.y - 12 + (q.y - p.y) * 0.24);
          g.quadraticCurveTo(
            (p.x + q.x) / 2,
            (p.y + q.y) / 2 - 4,
            p.x + (q.x - p.x) * 0.76,
            p.y - 12 + (q.y - p.y) * 0.76,
          );
          g.stroke();
        });
      }

      for (const t of throws) {
        const k = (now - t.at) / 420;
        if (k < 0) continue;
        for (let i = 0; i < 7; i++) {
          const q = Math.min(1, k * (0.86 + i * 0.03));
          g.fillStyle = i % 2 ? '#e8fbff' : '#8fd8f3';
          g.beginPath();
          g.arc(
            t.from.x + (t.to.x - t.from.x) * q + (spread(i + t.at) - 0.5) * 18,
            t.from.y - 14 + (t.to.y - t.from.y) * q - Math.sin(q * Math.PI) * 34 + (i % 3) * 5,
            3.4 + (i % 3),
            0,
            7,
          );
          g.fill();
        }
      }
      for (const r of rockets) {
        const k = (now - r.at) / 620;
        const y = r.sy + (r.y - r.sy) * k;
        const x = r.sx + (r.x - r.sx) * k;
        g.strokeStyle = 'rgba(255,220,140,0.7)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x - (r.x - r.sx) * 0.08, y + (r.sy - r.y) * 0.08);
        g.lineTo(x, y);
        g.stroke();
      }
      if (trail.length > 1) {
        g.lineCap = 'round';
        for (const [w, c] of [
          [11, '255,150,60'],
          [4, '255,240,190'],
        ] as const)
          for (let i = 1; i < trail.length; i++) {
            const [a, b] = [trail[i - 1]!, trail[i]!];
            if (b.cut) continue;
            g.strokeStyle = `rgba(${c},${Math.max(0, 0.9 * (1 - (now - b.at) / 1900))})`;
            g.lineWidth = w;
            g.beginPath();
            g.moveTo(a.x, a.y);
            g.lineTo(b.x, b.y);
            g.stroke();
          }
      }
      for (const b of bits) {
        const k = (now - b.at) / b.life;
        if (k > 1) continue;
        g.globalAlpha = 1 - k;
        g.fillStyle = b.color;
        g.beginPath();
        g.arc(b.x, b.y, 3.4 * (1 - k * 0.5), 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;

      for (const c of cries) {
        const k = (now - c.at) / 1300;
        if (k > 1 || !c.s) continue;
        g.globalAlpha = Math.min(1, (1 - k) * 2);
        g.font = 'bold 14px system-ui, sans-serif';
        const w = g.measureText(c.s).width + 22;
        const x = Math.max(6, Math.min(354 - w, c.x - w / 2));
        const y = Math.max(52, c.y - 13 - k * 12);
        box(g, x, y, w, 26, 'rgba(255,255,255,0.95)', '#d59bb0', 13);
        write(g, c.s, x + w / 2, y + 13, 14, '#6b2c45');
        g.globalAlpha = 1;
      }
      if (bubble && now >= bubble.at) {
        const p = people[bubble.who]!;
        g.font = 'bold 15px system-ui, sans-serif';
        const rows = wrap(g, bubble.text, 196);
        const h = rows.length * 20 + 32;
        const x = Math.max(8, Math.min(132, p.x - 110));
        const y = Math.max(52, p.y - 58 - h);
        box(g, x, y, 220, h, 'rgba(255,252,242,0.97)', '#b98a5a', 14);
        g.fillStyle = 'rgba(255,252,242,0.97)';
        g.beginPath();
        g.moveTo(p.x - 7, y + h - 1);
        g.lineTo(p.x, y + h + 9);
        g.lineTo(p.x + 7, y + h - 1);
        g.fill();
        write(g, plan.people[bubble.who]!.name, x + 12, y + 14, 13, '#a3562a', 'left');
        rows.forEach((r, i) => write(g, r, x + 12, y + 34 + i * 20, 15, '#33261a', 'left', false));
      }

      const doing = playedAt >= 0 ? say('done') : say(joined ? 'spin' : 'play');
      box(g, 8, 8, 344, 36, 'rgba(255,250,238,0.95)', 'rgba(90,60,30,0.35)');
      const tally = playedAt >= 0 ? '🎉' : `${Math.floor(count)}/${goalCount}`;
      write(g, doing, 20, 26, 14, '#33261a', 'left', true, 268);
      write(g, tally, 340, 26, 15, '#a3562a', 'right');
      box(g, 126, 594, 108, 34, night ? '#5a4632' : '#8a6a48', '#4a3520', 8);
      write(g, `⬇️ ${say('exit')}`, 180, 611, 14, '#fff3dc');
    },
    currentResult: () => ({ ate, played: playedAt >= 0 }),
    inspect: () => ({
      kind,
      x: me.x,
      y: me.y,
      ate,
      count,
      joined,
      played: playedAt >= 0,
      petals: petals.map((p) => [p.x, p.y]),
    }),
  };
}

function petal(g: Ctx, x: number, y: number, r: number, turn: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, r);
  g.bezierCurveTo(-r * 1.2, 0, -r * 0.6, -r, 0, -r * 0.55);
  g.bezierCurveTo(r * 0.6, -r, r * 1.2, 0, 0, r);
  g.fill();
  g.restore();
}

/** 주운 만큼 꽃이 늘어나는 화관 */
function crown(g: Ctx, x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (1 + (i + 0.5) / n);
    g.fillStyle = PINKS[i % PINKS.length]!;
    g.beginPath();
    g.arc(x + Math.cos(a) * 14, y + 12 + Math.sin(a) * 7, 4.4, 0, 7);
    g.fill();
    g.fillStyle = '#ffe27a';
    g.fillRect(x + Math.cos(a) * 14 - 1, y + 11 + Math.sin(a) * 7, 2, 2);
  }
}

function stall(g: Ctx, foods: readonly string[], night: boolean, now: number, calm: boolean): void {
  const { x, y } = STALL;
  shadow(g, x, y + 12, 38);
  g.fillStyle = '#8a5a32';
  g.fillRect(x - 32, y - 44, 4, 54);
  g.fillRect(x + 28, y - 44, 4, 54);
  box(g, x - 36, y - 12, 72, 24, '#b67c46', '#7a4d26', 4);
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 ? '#fff3dc' : '#dd5a48';
    g.beginPath();
    g.moveTo(x - 40 + i * 13.4, y - 58);
    g.lineTo(x - 26.6 + i * 13.4, y - 58);
    g.lineTo(x - 26.6 + i * 13.4, y - 42);
    g.arc(x - 33.3 + i * 13.4, y - 42, 6.7, 0, Math.PI);
    g.fill();
  }
  if (night) {
    g.fillStyle = 'rgba(255,205,110,0.22)';
    g.beginPath();
    g.arc(x, y - 20, 46, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 3; i++) write(g, foods[i % foods.length]!, x - 20 + i * 20, y - 19, 19);
  if (calm) return;
  for (let i = 0; i < 3; i++) {
    const k = (now / 1700 + i / 3) % 1;
    g.fillStyle = `rgba(255,255,255,${0.4 * (1 - k)})`;
    g.beginPath();
    g.arc(x - 18 + i * 18 + Math.sin(k * 6) * 3, y - 30 - k * 18, 3 + k * 4, 0, 7);
    g.fill();
  }
}

function bonfire(g: Ctx, x: number, y: number, now: number, calm: boolean): void {
  const glow = g.createRadialGradient(x, y - 10, 10, x, y - 10, 190);
  glow.addColorStop(0, 'rgba(255,170,70,0.5)');
  glow.addColorStop(1, 'rgba(255,140,50,0)');
  g.fillStyle = glow;
  g.fillRect(x - 200, y - 200, 400, 400);
  g.lineCap = 'round';
  g.lineWidth = 9;
  for (const [a, b, c] of [
    [-26, 24, '#6b4226'],
    [26, -24, '#7d4f2d'],
    [-10, 12, '#5a371f'],
  ] as const) {
    g.strokeStyle = c;
    g.beginPath();
    g.moveTo(x + a, y + 12);
    g.lineTo(x + b, y - 4);
    g.stroke();
  }
  for (const [w, h, c] of [
    [27, 72, '#f2622e'],
    [19, 54, '#ff9a3c'],
    [11, 34, '#ffe08a'],
  ] as const) {
    const f = calm ? 0 : Math.sin(now / 110 + w) * 5;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x - w, y);
    g.quadraticCurveTo(x - w, y - h * 0.5, x + f, y - h - f);
    g.quadraticCurveTo(x + w, y - h * 0.5, x + w, y);
    g.quadraticCurveTo(x, y + 12, x - w, y);
    g.fill();
  }
  if (calm) return;
  for (let i = 0; i < 10; i++) {
    const k = (now / 1900 + i / 10) % 1;
    g.fillStyle = `rgba(255,210,120,${1 - k})`;
    g.fillRect(x + Math.sin(i * 2.3 + k * 4) * 26, y - 40 - k * 110, 3, 3);
  }
}

function river(g: Ctx, now: number, calm: boolean): void {
  const { top, bottom } = WATER;
  const wave = (y: number, k: number) => {
    g.beginPath();
    g.moveTo(-400, y);
    for (let x = -400; x <= 760; x += 20) g.lineTo(x, y + Math.sin(x / 46 + k) * 5);
  };
  g.fillStyle = '#e9d6a6';
  g.fillRect(-400, top - 20, 1160, bottom - top + 40);
  const water = g.createLinearGradient(0, top, 0, bottom);
  water.addColorStop(0, '#8fdcee');
  water.addColorStop(1, '#4fb3d6');
  g.fillStyle = water;
  wave(top, 0);
  for (let x = 760; x >= -400; x -= 20) g.lineTo(x, bottom + Math.sin(x / 38) * 5);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const x = ((i * 67 + (calm ? 0 : now * 0.02)) % 420) - 30;
    const y = top + 18 + ((i * 41) % (bottom - top - 34));
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 11, y - 5, x + 22, y);
    g.stroke();
  }
  // 떠내려가는 종이배
  for (let i = 0; i < 4; i++) {
    const x = ((i * 113 + (calm ? 0 : now * 0.014)) % 440) - 40;
    const y = top + 26 + ((i * 47) % 110) + (calm ? 0 : Math.sin(now / 600 + i) * 2);
    g.fillStyle = PAPER[i % PAPER.length]!;
    g.beginPath();
    g.moveTo(x - 13, y - 5);
    g.lineTo(x + 13, y - 5);
    g.lineTo(x + 8, y + 4);
    g.lineTo(x - 8, y + 4);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(x - 6, y - 5);
    g.lineTo(x, y - 16);
    g.lineTo(x + 6, y - 5);
    g.fill();
  }
}

const LANDS: Record<
  FeteKind,
  { sky: [string, string]; hill: string; ground: string; dot: string }
> = {
  blossom: { sky: ['#a9dcf2', '#fdeef2'], hill: '#b9d99a', ground: '#a9cf86', dot: '#ffc4d6' },
  river: { sky: ['#6fc3ec', '#d9f3fb'], hill: '#7fbf7a', ground: '#93cb7c', dot: '#7db567' },
  moon: { sky: ['#1a2350', '#56508a'], hill: '#33406a', ground: '#5d6b52', dot: '#8d8a58' },
  fire: { sky: ['#0f1534', '#3a3560'], hill: '#4b5a80', ground: '#a9b6cf', dot: '#d8e1f0' },
};

function backdrop(g: Ctx, kind: FeteKind, now: number, calm: boolean, yard: boolean): void {
  // 집 잔치는 아무 철에나 여니 불꽃 놀이라도 눈밭이 아니다
  const land = yard && kind === 'fire' ? { ...LANDS.moon, sky: LANDS.fire.sky } : LANDS[kind];
  const sky = g.createLinearGradient(0, 0, 0, 220);
  sky.addColorStop(0, land.sky[0]);
  sky.addColorStop(1, land.sky[1]);
  g.fillStyle = sky;
  g.fillRect(-400, -200, 1160, 430);
  if (kind === 'moon' || kind === 'fire')
    for (let i = 0; i < 46; i++) {
      g.fillStyle = `rgba(255,255,230,${0.35 + 0.5 * Math.abs(Math.sin((calm ? 0 : now / 900) + i))})`;
      g.fillRect((i * 83) % 360, 46 + ((i * 37) % 130), 2, 2);
    }
  if (kind === 'moon') moonFace(g, 180, 124);
  g.fillStyle = land.hill;
  g.beginPath();
  g.moveTo(-400, 240);
  for (let x = -400; x <= 760; x += 20)
    g.lineTo(x, 196 - Math.sin(x / 58) * 16 - Math.sin(x / 21) * 5);
  g.lineTo(760, 240);
  g.fill();
  g.fillStyle = land.ground;
  g.fillRect(-400, 214, 1160, 640);
  g.fillStyle = land.dot;
  for (let i = 0; i < 46; i++) {
    g.beginPath();
    g.ellipse((i * 71) % 360, 236 + ((i * 53) % 350), 3 + (i % 3), 2, 0, 0, 7);
    g.fill();
  }
  if (kind === 'blossom') blossomTree(g, 180, 262, now, calm);
  else if (kind === 'river')
    for (const [x, s] of [
      [18, 1],
      [342, 1.2],
    ] as const) {
      g.fillStyle = '#7a5434';
      g.fillRect(x - 5, 200, 10, 44);
      g.fillStyle = '#4f9a57';
      g.beginPath();
      g.arc(x, 186, 34 * s, 0, 7);
      g.arc(x + 22, 200, 22 * s, 0, 7);
      g.arc(x - 22, 202, 22 * s, 0, 7);
      g.fill();
    }
  if (kind !== 'blossom') lanternRow(g, 176, now);
}

function moonFace(g: Ctx, x: number, y: number): void {
  const glow = g.createRadialGradient(x, y, 40, x, y, 120);
  glow.addColorStop(0, 'rgba(255,243,190,0.55)');
  glow.addColorStop(1, 'rgba(255,243,190,0)');
  g.fillStyle = glow;
  g.fillRect(x - 130, y - 130, 260, 260);
  g.fillStyle = '#fff3c4';
  g.beginPath();
  g.arc(x, y, 58, 0, 7);
  g.fill();
  // 떡방아 찧는 토끼 그림자
  g.fillStyle = '#ecd48f';
  g.beginPath();
  g.ellipse(x - 14, y + 8, 12, 15, 0, 0, 7);
  g.arc(x - 10, y - 11, 9, 0, 7);
  g.fill();
  for (const dx of [-15, -8]) {
    g.beginPath();
    g.ellipse(x + dx, y - 27, 3.4, 11, dx < -10 ? -0.25 : 0.1, 0, 7);
    g.fill();
  }
  g.fillRect(x + 10, y + 6, 18, 16);
  g.save();
  g.translate(x + 14, y - 8);
  g.rotate(0.5);
  g.fillRect(-2, -16, 4, 30);
  g.fillRect(-9, -22, 18, 9);
  g.restore();
}

function blossomTree(g: Ctx, x: number, y: number, now: number, calm: boolean): void {
  shadow(g, x, y + 2, 60);
  g.strokeStyle = '#7a5138';
  g.lineCap = 'round';
  for (const [w, x1, y1, x2, y2] of [
    [22, 0, 0, -4, -76],
    [12, -4, -60, -66, -118],
    [12, -2, -70, 62, -122],
    [9, -4, -76, 2, -140],
  ] as const) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x + x1, y + y1);
    g.lineTo(x + x2, y + y2);
    g.stroke();
  }
  const sway = calm ? 0 : Math.sin(now / 1500) * 3;
  for (const [i, color] of ['#f58fb1', '#ffadc7', '#ffcadb'].entries()) {
    g.fillStyle = color;
    g.beginPath();
    for (let n = 0; n < 15; n++) {
      const a = spread(n + i * 20) * Math.PI * 2;
      const r = Math.sqrt(spread(n * 3 + i * 7));
      const px = x + Math.cos(a) * r * 124 + sway * (i + 1) * 0.5;
      const py = y - 134 + Math.sin(a) * r * 48 - i * 8;
      g.moveTo(px, py);
      g.arc(px, py, 27 - i * 5, 0, 7);
    }
    g.fill();
  }
  if (calm) return;
  for (let i = 0; i < 26; i++) {
    const k = (now / (5200 + (i % 5) * 700) + i / 26) % 1;
    petal(
      g,
      ((i * 61) % 360) + Math.sin(k * 9 + i) * 20,
      90 + k * 500,
      4,
      k * 12 + i,
      PINKS[i % 3]!,
    );
  }
}

export const feteMinigame = defineMinigame<FetePlan, FeteResult>('fete', createFeteScene, {
  pad: true,
});
