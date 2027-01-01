/** 주막이 없는 아침의 마을 그림(M9-65): 진짜 물빛나루에서 주막만 빼고, 그 자리에 풀을 기른다 */
import type { RegionMap } from '../../data';
import type { Look } from '../../data/schema';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import {
  drawBubble,
  drawGround,
  drawNameTag,
  drawPlace,
  drawProp,
  drawWaves,
  noise,
  type Rect,
} from '../../world/art';
import type { Point } from '../../world/walk';
import { disc } from '../duel/draw';
import type { StageView } from '../engine/types';
import { BED, DIG, LOT, PEOPLE, SNOW, type Person } from './plan';

const SEASON = 'season.spring';
/** 발은 걷는 자리보다 이만큼 아래에 있다 */
export const FEET = 13;
const FLAT = new Set(['spot', 'farm', 'lot', 'ring', 'trail', 'gate']);
const PUP_K = BUILD.friend.k * 1.15;
const WALK_PACE = 62;
const TAU = Math.PI * 2;

interface Walker extends Point {
  look: Look;
  path: readonly (readonly [number, number])[];
  to: number;
  face: number;
  step: number;
}
interface Blade extends Point {
  tall: number;
  lean: number;
  tone: string;
}
export interface PupLook extends Point {
  face: number;
  moving: boolean;
  sit: boolean;
  dig: boolean;
}
export interface TownLook {
  now: number;
  me: Point & { face: number; moving: boolean; back: boolean };
  pup: PupLook;
  /** 0이면 누워 있고 1이면 다 일어섰다 */
  up: number;
  /** 판 구덩이의 깊이 0~1, 그 안의 것이 아직 있나 */
  hole: number;
  stick: boolean;
  /** 뒷산에 눈이 내린다 */
  snow: boolean;
  near: Person | null;
  names: Record<Person['id'], string>;
  talk: { who: Point; text: string } | null;
  bark: string | null;
}
interface Item {
  y: number;
  draw(): void;
}

/** 부러진 국자의 손잡이. 원점은 가운데 */
export function drawHandle(g: Ctx, x: number, y: number, k: number, turn: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(k, k);
  g.fillStyle = '#3a2718';
  g.beginPath();
  g.roundRect(-16, -3.6, 30, 7.2, 3);
  g.fill();
  g.fillStyle = '#b07a45';
  g.beginPath();
  g.roundRect(-14.5, -2.2, 27, 4.4, 2);
  g.fill();
  // 부러진 끝
  g.fillStyle = '#e8c48f';
  g.beginPath();
  g.moveTo(12, -3.2);
  g.lineTo(18, -1.4);
  g.lineTo(14.5, 0);
  g.lineTo(19, 1.8);
  g.lineTo(12, 3.2);
  g.fill();
  disc(g, -11, 0, 1.3, '#3a2718');
  g.restore();
}

export function createGoneTown(region: RegionMap, calm: boolean) {
  const { width: W, height: H } = region;
  let ground: HTMLCanvasElement | null = null;
  const walkers: Walker[] = region.walkers.slice(0, 2).map((w) => ({
    look: w.look,
    path: w.path,
    x: w.path[0]![0],
    y: w.path[0]![1],
    to: 1,
    face: 1,
    step: 0,
  }));
  const blades: Blade[] = [];
  for (let y = LOT.y; y < LOT.y + LOT.h; y += 8)
    for (let x = LOT.x; x < LOT.x + LOT.w; x += 7) {
      const n = noise(x, y);
      const at = { x: x + n * 6, y: y + noise(y, x) * 6 };
      // 내가 누웠던 자리와 강아지가 팔 자리는 눌려 있다
      const flat =
        Math.hypot((at.x - BED.x) / 30, (at.y - BED.y - 6) / 15) < 1 ||
        Math.hypot(at.x - DIG.x, at.y - DIG.y - FEET) < 15;
      // 가장자리는 들쭉날쭉하게
      const edge = Math.min(at.x - LOT.x, LOT.x + LOT.w - at.x, at.y - LOT.y, LOT.y + LOT.h - at.y);
      if (flat || (edge < 12 && n > 0.45)) continue;
      blades.push({
        ...at,
        tall: 15 + noise(x + 3, y + 7) * 13,
        lean: (n - 0.5) * 7,
        tone: ['#5f9440', '#73a84c', '#4f8338', '#8ab65a'][Math.floor(n * 4) % 4]!,
      });
    }

  function step(dtMs: number, me: Point, now: number) {
    for (const w of walkers) {
      if (Math.hypot(me.x - w.x, me.y - w.y) < 44) {
        w.step = 0;
        w.face = Math.sign(me.x - w.x) || w.face;
        continue;
      }
      const [tx, ty] = w.path[w.to]!;
      const d = Math.hypot(tx - w.x, ty - w.y);
      const go = (WALK_PACE * dtMs) / 1000;
      if (d <= go) {
        w.to = (w.to + 1) % w.path.length;
        continue;
      }
      w.x += ((tx - w.x) / d) * go;
      w.y += ((ty - w.y) / d) * go;
      if (Math.abs(tx - w.x) > 4) w.face = Math.sign(tx - w.x);
      w.step = Math.sin(now / 100);
    }
  }

  function groundCanvas(): HTMLCanvasElement {
    if (ground) return ground;
    ground = document.createElement('canvas');
    ground.width = W;
    ground.height = H;
    drawGround(ground.getContext('2d')!, region, SEASON, { x: 0, y: 0, w: W, h: H });
    return ground;
  }

  /** 풀 한 포기. 몸이 닿으면 눕는다 */
  function blade(g: Ctx, b: Blade, s: TownLook) {
    const dx = b.x - s.me.x;
    const dy = b.y - (s.me.y + FEET);
    const d = Math.hypot(dx, dy * 1.6);
    const push = s.up > 0.5 && d < 20 ? (1 - d / 20) * 15 * (Math.sign(dx) || 1) : 0;
    const wind = calm ? 0 : Math.sin(s.now / 620 + b.x * 0.05 + b.y * 0.03) * 2.4;
    const tip = b.lean + wind + push;
    const tall = b.tall - Math.abs(push) * 0.5;
    g.fillStyle = b.tone;
    g.beginPath();
    for (const [o, k] of [
      [-2.6, 0.72],
      [0, 1],
      [2.6, 0.8],
    ] as const) {
      g.moveTo(b.x + o - 1.9, b.y);
      g.quadraticCurveTo(
        b.x + o + tip * 0.3,
        b.y - tall * k * 0.6,
        b.x + o * 2 + tip,
        b.y - tall * k,
      );
      g.quadraticCurveTo(b.x + o + tip * 0.3 + 1.6, b.y - tall * k * 0.5, b.x + o + 1.9, b.y);
    }
    g.fill();
  }

  function hole(g: Ctx, k: number, stick: boolean) {
    if (k <= 0) return;
    const y = DIG.y + FEET;
    g.fillStyle = '#a5794a';
    g.beginPath();
    g.ellipse(DIG.x + 13, y - 1, 11 * k, 6 * k, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#4a331f';
    g.beginPath();
    g.ellipse(DIG.x, y, 12 * k, 6 * k, 0, 0, TAU);
    g.fill();
    if (stick && k > 0.95) drawHandle(g, DIG.x, y - 5, 0.9, -0.9);
  }

  function hero(g: Ctx, s: TownLook) {
    const { me } = s;
    const lie = 1 - s.up;
    shadow(g, me.x, me.y + FEET, 12 + lie * 6);
    g.save();
    g.translate(me.x, me.y + lie * 9);
    g.rotate(-lie * 1.45);
    drawFigure(g, HERO, {
      look: me.face,
      step: me.moving ? Math.sin(s.now / 65) : 0,
      back: me.back && me.moving,
      blink: lie > 0.9,
    });
    g.restore();
  }

  function pup(g: Ctx, s: TownLook) {
    const { pup: p, now } = s;
    const paw = p.dig && !calm ? Math.sin(now / 45) * 2 : 0;
    drawPup(g, 'friend', p.x + paw, p.y + FEET, calm && !p.moving ? 0 : now, {
      face: p.face,
      moving: p.moving || p.dig,
      sit: p.sit,
      k: PUP_K,
      nod: p.dig ? 0.5 : p.sit ? -0.15 : 0,
    });
    if (!p.dig || calm) return;
    for (let i = 0; i < 5; i++) {
      const k = (now / 420 + i / 5) % 1;
      disc(
        g,
        p.x - p.face * (8 + k * 26),
        p.y + FEET - Math.sin(k * Math.PI) * (16 + i * 3),
        2.6 * (1 - k * 0.5),
        '#7a5632',
      );
    }
  }

  /** 뒷산 한 자리에만 내리는 눈 */
  function snowfall(g: Ctx, now: number) {
    const { x, y } = SNOW;
    g.fillStyle = 'rgba(150,170,196,0.9)';
    for (const [dx, dy, rx, ry] of [
      [-30, -78, 34, 15],
      [26, -80, 38, 17],
      [0, -90, 34, 17],
    ] as const) {
      g.beginPath();
      g.ellipse(x + dx, y + dy + 22, rx, ry, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.93)';
    g.beginPath();
    g.ellipse(x, y + 26, 62, 30, 0, 0, TAU);
    g.ellipse(x - 34, y + 36, 30, 16, 0, 0, TAU);
    g.ellipse(x + 38, y + 38, 30, 15, 0, 0, TAU);
    g.fill();
    for (let i = 0; i < 44; i++) {
      const k = ((calm ? 0 : now / 2600) + i * 0.381) % 1;
      const px = x - 58 + ((i * 41.3) % 116) + Math.sin(k * 7 + i) * 5;
      disc(g, px, y - 52 + k * 92, 1.7 + (i % 3) * 0.6, '#ffffff');
    }
  }

  function draw(g: Ctx, view: StageView, cam: Point, s: TownLook) {
    const { now } = s;
    const rect: Rect = { x: cam.x, y: cam.y, w: view.width, h: view.height };
    g.save();
    g.translate(-cam.x, -cam.y);
    g.drawImage(groundCanvas(), 0, 0);
    drawWaves(g, region, rect, calm ? 0 : now);
    // 누웠던 자리는 맨땅이다
    g.fillStyle = '#b9905c';
    g.beginPath();
    g.ellipse(BED.x, BED.y + 8, 27, 12, 0, 0, TAU);
    g.fill();
    hole(g, s.hole, s.stick);
    const seen = (x: number, y: number, w: number, h: number) =>
      x < rect.x + rect.w + 40 &&
      x + w > rect.x - 40 &&
      y < rect.y + rect.h + 40 &&
      y + h > rect.y - 60;
    const items: Item[] = [];
    for (const p of region.props)
      if (seen(p.x - 40, p.y - 80, 80, 90))
        items.push({ y: p.y, draw: () => drawProp(g, p, SEASON, now, calm ? 0 : 1) });
    for (const p of region.places) {
      const { x, y, w, h, kind } = p.art;
      if (!seen(x - 20, y - 40, w + 40, h + 50)) continue;
      const show = () => drawPlace(g, p, { locked: false, lit: false }, SEASON, now);
      if (FLAT.has(kind)) show();
      else items.push({ y: y + h, draw: show });
    }
    const person = (p: Point, look: Look, face: number, step: number) => () => {
      shadow(g, p.x, p.y + FEET, 11);
      g.save();
      g.translate(p.x, p.y);
      drawFigure(g, look, { look: face, step });
      g.restore();
    };
    for (const w of walkers)
      if (seen(w.x - 20, w.y - 40, 40, 60))
        items.push({ y: w.y + FEET, draw: person(w, w.look, w.face, w.step) });
    for (const p of PEOPLE)
      if (seen(p.x - 20, p.y - 40, 40, 60)) {
        const d = Math.hypot(s.me.x - p.x, s.me.y - p.y);
        const face = d < 120 ? Math.sign(s.me.x - p.x) || 1 : -1;
        items.push({ y: p.y + FEET, draw: person(p, p.look, face, 0) });
      }
    if (seen(LOT.x, LOT.y - 30, LOT.w, LOT.h + 30))
      for (const b of blades) items.push({ y: b.y, draw: () => blade(g, b, s) });
    items.push({ y: s.me.y + FEET, draw: () => hero(g, s) });
    items.push({ y: s.pup.y + FEET + 0.5, draw: () => pup(g, s) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    if (s.snow) snowfall(g, now);
    if (s.near) drawNameTag(g, s.names[s.near.id], null, s.near.x, s.near.y - 37, now);
    if (s.bark) drawBubble(g, s.bark, s.pup.x, s.pup.y - 16, rect);
    if (s.talk) drawBubble(g, s.talk.text, s.talk.who.x, s.talk.who.y - 30, rect);
    g.restore();
  }

  return { step, draw, width: W, height: H };
}
