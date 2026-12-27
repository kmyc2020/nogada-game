/** 우기는 잔치(M9-110): 장터·고갯길·내리막·마당을 그린다. 상태만 읽는다 */
import { HERO, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { drawGround, noise } from '../../world/art';
import type { Point } from '../../world/walk';
import { drawSideCart, drawBundle } from '../cart/art';
import { disc, textAt } from '../duel/draw';
import { drawBoar } from '../wild/art';
import {
  drawBaby,
  drawBench,
  drawBody,
  drawCrowd,
  drawFlee,
  drawHat,
  drawItem,
  drawLine,
  drawPumpkin,
  drawShoe,
  drawStand,
  drawTool,
  drawWalker,
  drawWell,
  folk,
  NEOKSAL,
  SOLGIT,
  type BodyLook,
} from './art';
import { bent, has, type BendOn } from './bend';
import { BOAR, HERO as FIGHTER, YARD, type Boast } from './boast';
import { CLIMB, curve, ROAD, RUN, type Chase, type Climb } from './downhill';
import {
  BENCH,
  DOORS,
  GUEST,
  LINE,
  MARKET,
  WELL,
  type Guest,
  type Seller,
  type Stall,
} from './stall';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Label = (key: string) => string;
/** 방금 바뀐 것의 흰 테(0~1) */
type Glow = (on: BendOn) => number;
const SEASON = 'season.autumn';

const AREAS = {
  theme: undefined,
  areas: [
    { kind: 'road', x: -60, y: 232, w: 740, h: 58 },
    { kind: 'road', x: 278, y: 232, w: 64, h: 340 },
    { kind: 'road', x: 130, y: 150, w: 360, h: 230 },
  ],
} as unknown as Parameters<typeof drawGround>[1];
const YARD_AREAS = {
  areas: [{ kind: 'road', x: 24, y: 64, w: YARD - 48, h: YARD - 92 }],
} as unknown as Parameters<typeof drawGround>[1];
export type Land = 'market' | 'yard';
const PAD = 260;
/** 움직이지 않는 땅은 한 번만 그려 둔다 */
export function bakeLand(kind: Land, k: number) {
  const [w, h] = kind === 'market' ? [MARKET.w, MARKET.h] : [YARD, YARD];
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((w + PAD * 2) * k);
  canvas.height = Math.ceil((h + PAD * 2) * k);
  const c = canvas.getContext('2d')!;
  c.scale(k, k);
  c.translate(PAD, PAD);
  const box = { x: -PAD, y: -PAD, w: w + PAD * 2, h: h + PAD * 2 };
  drawGround(c, kind === 'market' ? AREAS : YARD_AREAS, SEASON, box);
  if (kind === 'market') {
    // 장터 둘레의 지붕들
    for (let i = 0; i < 7; i++) {
      const x = -40 + i * 108;
      roof(c, x, 44 + (i % 2) * 6, i);
    }
    for (const [i, x] of [40, 150, 440, 550].entries()) roof(c, x, 540, i + 2);
  } else {
    c.strokeStyle = '#7d5128';
    c.lineWidth = 7;
    c.lineCap = 'round';
    for (let x = 18; x <= YARD - 10; x += 27) {
      for (const y of [58, YARD - 14]) {
        c.beginPath();
        c.moveTo(x, y + 8);
        c.lineTo(x, y - 16);
        c.stroke();
      }
    }
    c.lineWidth = 5;
    c.beginPath();
    for (const y of [47, YARD - 25]) {
      c.moveTo(14, y);
      c.lineTo(YARD - 14, y);
    }
    for (const x of [14, YARD - 14]) {
      c.moveTo(x, 47);
      c.lineTo(x, YARD - 25);
    }
    c.stroke();
  }
  return { canvas, kind, k, x: -PAD, y: -PAD, w: box.w, h: box.h };
}
function roof(g: Ctx, x: number, y: number, i: number) {
  g.fillStyle = '#e6d3ae';
  g.fillRect(x - 38, y - 22, 76, 26);
  g.fillStyle = ['#8a6a4a', '#6d7f8a', '#a5794a'][i % 3]!;
  g.beginPath();
  g.moveTo(x - 54, y - 20);
  g.quadraticCurveTo(x, y - 62, x + 54, y - 20);
  g.fill();
  g.fillStyle = '#6b4520';
  g.fillRect(x - 9, y - 14, 18, 18);
}

function sellerLook(s: Stall, o: Seller, glow: Glow): BodyLook {
  const on = o.side === 'me' ? 'me' : 'them';
  const b = bent(s.bends, on, s.t);
  const fell = s.t < o.downUntil && !has(s.bends, on, 'freeze', s.t);
  return {
    face: o.face,
    moving: o.moving && s.t >= o.downUntil,
    size: b.size,
    fly: b.fly,
    cloud: b.slip,
    red: has(s.bends, on, 'shy', s.t) || has(s.bends, on, 'freeze', s.t),
    glow: glow(on),
    ...(fell && { down: on === 'me' && b.size < 1 ? 'flat' : 'lie' }),
  };
}
export function paintMarket(g: Ctx, s: Stall, label: Label, glow: Glow) {
  const list: { y: number; draw: () => void }[] = [];
  const add = (y: number, draw: () => void) => list.push({ y, draw });
  if (s.next.told) {
    const d = DOORS[s.next.door]!;
    const k = 1 - Math.max(0, (s.next.at - s.t) / GUEST.warn);
    g.globalAlpha = 0.18 + 0.3 * k;
    g.fillStyle = '#3b2a1e';
    g.beginPath();
    g.ellipse(d.x, d.y, 10 + 16 * k, 5 + 7 * k, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }
  add(BENCH.y + BENCH.h, () => drawBench(g, BENCH.x, BENCH.y, BENCH.w, BENCH.h));
  add(WELL.y + 14, () => drawWell(g, WELL.x, WELL.y, WELL.r));
  add(LINE.y + 6, () => drawLine(g, LINE.x, LINE.y, LINE.w, s.t));
  for (const o of [s.me, s.him]) {
    if (o.side === 'him' && !s.himIn) continue;
    const mine = o.side === 'me';
    const key = mine ? 'myStall' : 'theirStall';
    const big = bent(s.bends, key, s.t).size;
    const body = sellerLook(s, o, glow);
    const q = o.act ? Math.min(1, (s.t - o.act.from) / (o.act.until - o.act.from)) : o.hold ? 1 : 0;
    const up = o.act?.kind === 'drop' ? 1 - q : q;
    const high = { x: o.x, y: o.y - 48 * (body.size ?? 1) - 6 - (body.fly ? 30 : 0) };
    const at = {
      x: o.stall.x + (high.x - o.stall.x) * up,
      y: o.stall.y + (high.y - o.stall.y) * up,
    };
    add(o.y, () => drawBody(g, mine ? HERO : NEOKSAL, o.x, o.y, s.t, body));
    add(up > 0.3 ? o.y + 0.1 : o.stall.y + 16, () =>
      drawStand(g, at.x, at.y, {
        mine,
        hold: up > 0.3,
        sway: up > 0.3 && o.moving ? Math.sin(s.t / 75) * 0.1 : 0,
        size: big,
        melt: !mine && has(s.bends, 'them', 'cloud', s.t),
        glow: glow(key),
        sign: label(mine ? 'sign.me' : 'sign.him'),
      }),
    );
  }
  for (const p of s.guests) {
    if (s.t < p.since && p.mode === 'come' && !p.friend) continue;
    add(p.y, () => guest(g, s, p));
  }
  for (const p of s.goods)
    if (s.t >= p.wait)
      add(p.y, () => drawWalker(g, p.x, p.y, s.t + p.id * 90, p.to === 'me' ? -1 : 1));
  list.sort((a, b) => a.y - b.y);
  for (const o of list) o.draw();
}
function guest(g: Ctx, s: Stall, p: Guest) {
  const moving = p.mode === 'come' || p.mode === 'leave';
  if (p.first) drawHat(g, p.x, p.y, s.t, moving, p.face);
  else {
    const look = p.mask ? (p.mask === 'me' ? HERO : NEOKSAL) : folk(p.id);
    drawBody(g, look, p.x, p.y, s.t + p.id * 50, { moving, face: p.face });
  }
  if (p.friend && p.mode !== 'leave') textAt(g, '♥', p.x + 14, p.y - 42, 15, '#e64980');
  if (p.mode === 'pick') {
    const k = Math.min(1, (s.t - p.since) / GUEST.pick);
    g.strokeStyle = '#e59a00';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(p.x, p.y - 54, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    g.stroke();
  }
  if (p.mode === 'lost') textAt(g, '?', p.x, p.y - 52, 20, '#f08c1a');
  if (p.bag !== null) {
    g.save();
    g.translate(p.x + p.face * 12, p.y - 6);
    drawBundle(g, p.bag, 0.5);
    g.restore();
  }
}

// ── 고갯길(옆에서 본 화면) ─────────────────────────────

/** 언덕의 높이 */
const hill = (x: number) => {
  const q = Math.max(0, Math.min(1, x / CLIMB.top));
  return -q * 170 + (x > CLIMB.top ? (x - CLIMB.top) * 0.42 : 0) + Math.sin(x / 90) * 3;
};
export function paintClimb(g: Ctx, c: Climb, w: number, h: number, now: number, calm: boolean) {
  const camX = Math.min(c.x, CLIMB.top) - w * 0.52;
  const base = h * 0.72 - hill(Math.min(c.x, CLIMB.top)) * 0.55;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#f5c98a');
  sky.addColorStop(1, '#fbeccb');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  disc(g, w * 0.8, h * 0.2, 34, '#f59f5a');
  for (const [k, color, up] of [
    [0.15, '#d9b48a', 150],
    [0.35, '#b99a68', 90],
  ] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + 20; x += 20) {
      const q = x + camX * k;
      g.lineTo(x, base - up - Math.sin(q / 90) * 34 - Math.sin(q / 37) * 9);
    }
    g.lineTo(w, h);
    g.fill();
  }
  g.save();
  g.translate(-camX, base);
  g.fillStyle = '#a9b86a';
  g.strokeStyle = '#8d9a52';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(camX - 10, h);
  for (let x = camX - 10; x <= camX + w + 10; x += 14) g.lineTo(x, hill(x));
  g.lineTo(camX + w + 10, h);
  g.fill();
  g.stroke();
  g.fillStyle = '#dcc393';
  g.beginPath();
  for (let x = camX - 10; x <= camX + w + 10; x += 14) g.lineTo(x, hill(x) + 6);
  for (let x = camX + w + 10; x >= camX - 10; x -= 14) g.lineTo(x, hill(x) + 34);
  g.fill();
  for (let i = Math.floor((camX - 60) / 150); i * 150 < camX + w + 60; i++) {
    const x = i * 150 + noise(i, 4) * 60;
    if (noise(i, 1) > 0.45) tree(g, x, hill(x) + 2, 1 + noise(i, 2) * 0.4, i);
    else drawPumpkin(g, x, hill(x) - 7, 10, 'smile');
  }
  // 수레와 사람들
  const y = hill(c.x) + 22;
  const gone = c.phase === 'gone' || c.phase === 'done';
  const flee = gone ? c.since * 0.21 : 0;
  const cartX = gone ? c.x + 30 + flee : c.x - 92;
  const cartY = hill(cartX) + 22;
  g.save();
  g.translate(cartX, cartY - 36);
  g.rotate(gone ? 0.36 : c.phase === 'pull' || c.phase === 'pushed' ? -0.12 : -0.04);
  g.scale(-1, 1);
  drawSideCart(g, 0, 0, -cartX / 20);
  for (let i = 0; i < 5; i++) {
    g.save();
    g.translate((i % 3) * 34 - 34 + (i > 2 ? 17 : 0), i > 2 ? -44 : -20);
    drawBundle(g, i, 1);
    g.restore();
  }
  g.restore();
  if (c.phase === 'pushed') {
    const q = Math.min(1, c.since / 500);
    const x = c.x - 178 - (1 - q) * 90;
    drawBody(g, SOLGIT, x, hill(x) + 24, now, { face: 1, moving: true, size: 1.35 });
  } else if (gone) {
    const x = cartX + 104;
    drawBody(g, SOLGIT, x, hill(x) + 24, now, { face: 1, moving: true, size: 1.35 });
    if (c.since > 500) {
      const q = Math.min(1, (c.since - 500) / 900);
      const fx = c.x + 150 + (54 - 150) * q;
      const fy = hill(fx) + 14 - Math.sin(q * Math.PI) * 90;
      drawItem(g, 'fish', fx, fy, now, q < 1 ? 0.001 : 0);
    }
    if (c.since > 900) {
      const q = Math.min(1, (c.since - 900) / 500);
      const sx = c.x + 118;
      drawShoe(g, sx, hill(sx) + 22 - Math.sin(q * Math.PI) * 30, 1.5);
    }
  } else if (c.phase !== 'pull') {
    const x = c.x + (c.phase === 'creak' ? -26 - c.since * 0.03 : 62);
    drawBody(g, SOLGIT, x, hill(x) + 24, now, { face: c.phase === 'creak' ? 1 : -1, size: 1.35 });
    if (c.phase === 'ask') drawBaby(g, x - 16, hill(x) - 4, 0, 0, 1.2);
  }
  const holds = c.phase === 'rock' || c.phase === 'creak' || gone;
  const sway =
    c.phase === 'rock' && c.rocked > 0 && !calm
      ? Math.sin((c.since / 420) * Math.PI) * Math.max(0, 1 - c.since / 840) * 0.7
      : 0;
  drawBody(g, HERO, c.x, y, now, { face: 1, moving: c.moving, size: 1.35 });
  if (holds) drawBaby(g, c.x + 15, y - 22, sway, c.phase === 'rock' ? 0 : 1, 1.25);
  g.restore();
  if (c.phase !== 'creak') return;
  // 포대기 속을 들여다본다
  const q = Math.min(1, c.since / 260) * Math.min(1, (1900 - c.since) / 160);
  g.save();
  g.translate(w / 2, h * 0.36);
  g.scale(q, q);
  disc(g, 0, 0, 92, '#fff6e0');
  disc(g, 0, 0, 84, '#d9688a');
  if (c.since < 650) {
    g.fillStyle = '#e892ab';
    g.beginPath();
    g.ellipse(0, 0, 58, 50, 0, 0, Math.PI * 2);
    g.fill();
  } else drawPumpkin(g, 0, 2, 58, 'smile');
  g.restore();
}
function tree(g: Ctx, x: number, y: number, k: number, i: number) {
  g.fillStyle = '#7d5a34';
  g.fillRect(x - 5 * k, y - 38 * k, 10 * k, 40 * k);
  const c = ['#d9783a', '#c9a23a', '#b0592f'][Math.abs(i) % 3]!;
  disc(g, x - 14 * k, y - 46 * k, 17 * k, c);
  disc(g, x + 14 * k, y - 46 * k, 17 * k, c);
  disc(g, x, y - 62 * k, 20 * k, c);
}

// ── 내리막 ───────────────────────────────────────────

export interface RoadView {
  w: number;
  h: number;
  /** 내가 서는 높이와 배율 */
  y: number;
  k: number;
}
/** 길 위의 자리를 화면의 자리로 */
export function onRoad(c: Chase, v: RoadView, x: number, at: number): Point {
  const lean = curve(c.me.at) * 0.55;
  return { x: v.w / 2 + (x + curve(at) - lean) * v.k, y: v.y - (at - c.me.at) * v.k };
}
export function paintRoad(g: Ctx, c: Chase, v: RoadView, glow: Glow) {
  g.fillStyle = '#b3b663';
  g.fillRect(0, 0, v.w, v.h);
  const top = c.me.at + v.y / v.k + 40;
  const bottom = c.me.at - (v.h - v.y) / v.k - 40;
  const edge = (side: number, more: number) => {
    for (let at = bottom; at <= top; at += 16) {
      const p = onRoad(c, v, side * (ROAD + more), at);
      g.lineTo(p.x, p.y);
    }
  };
  for (const [more, color] of [
    [12, '#a98a5a'],
    [4, '#dcc393'],
  ] as const) {
    g.fillStyle = color;
    g.beginPath();
    edge(-1, more);
    const right: Point[] = [];
    for (let at = bottom; at <= top; at += 16) right.unshift(onRoad(c, v, ROAD + more, at));
    for (const p of right) g.lineTo(p.x, p.y);
    g.fill();
  }
  // 비탈의 층계: 빨리 지나가는 줄이 있어야 달리는 것 같다
  g.strokeStyle = 'rgba(120,90,45,0.35)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = Math.floor(bottom / 46); i * 46 < top; i++) {
    const x = (noise(i, 3) - 0.5) * ROAD * 1.5;
    const p = onRoad(c, v, x, i * 46);
    const len = 14 + noise(i, 8) * 26;
    g.moveTo(p.x - len, p.y);
    g.quadraticCurveTo(p.x, p.y + 5, p.x + len, p.y);
  }
  g.stroke();
  const cry = has(c.bends, 'me', 'cloud', c.t);
  const list: { at: number; draw: () => void }[] = [];
  for (let i = Math.floor(bottom / 84); i * 84 < top; i++)
    for (const s of [-1, 1]) {
      const x = s * (ROAD + 40 + noise(i, s + 3) * 60);
      const at = i * 84 + noise(i, s + 7) * 40;
      const p = onRoad(c, v, x, at);
      const n = noise(i, s + 11);
      list.push({
        at,
        draw: () =>
          n > 0.62
            ? drawPumpkin(g, p.x - s * 14, p.y, 13 * v.k, cry ? 'cry' : 'smile', c.t)
            : tree(g, p.x, p.y, (1 + n * 0.5) * v.k, i),
      });
    }
  for (const it of c.items) {
    const air = c.t < it.lands ? (c.t - it.born) / (it.lands - it.born) : 0;
    const p = onRoad(c, v, it.x, it.at);
    list.push({ at: it.at, draw: () => drawItem(g, it.kind, p.x, p.y, c.t, air) });
  }
  if (c.hay !== null) {
    const q = 1 - (c.hay - c.t) / 700;
    const p = onRoad(c, v, -ROAD - 60 + (ROAD + 60 + c.her.x) * q, c.her.at + 26);
    list.push({ at: c.her.at + 26, draw: () => hay(g, p.x, p.y, q * 9) });
  } else if (c.t < c.her.stopUntil) {
    const p = onRoad(c, v, c.her.x, c.her.at + 40);
    list.push({ at: c.her.at + 60, draw: () => hay(g, p.x, p.y, 0) });
  }
  const her = onRoad(c, v, c.her.x, c.her.at);
  list.push({
    at: c.her.at,
    draw: () =>
      drawFlee(g, her.x, her.y, c.t, {
        left: Math.max(0, RUN.need - c.back),
        arm: c.arm !== null,
        still: c.t < c.her.stopUntil,
        tag: has(c.bends, 'me', 'heavy', c.t),
        heavy: has(c.bends, 'cart', 'heavy', c.t),
        glow: Math.max(glow('cart'), glow('them')),
      }),
  });
  const me = onRoad(c, v, c.me.x, c.me.at);
  const slip = c.t < c.me.slipUntil;
  list.push({
    at: c.me.at,
    draw: () =>
      drawBody(g, HERO, me.x, me.y, c.t, {
        moving: !slip,
        back: !slip,
        size: 1.15,
        cloud: cry,
        red: has(c.bends, 'me', 'shy', c.t),
        glow: glow('me'),
        ...(slip && { down: 'lie' as const }),
      }),
  });
  // 이름표에 속은 길가의 둘이 붙잡는다
  if (has(c.bends, 'me', 'heavy', c.t))
    for (const s of [-1, 1])
      list.push({
        at: c.me.at - 8,
        draw: () =>
          drawBody(g, folk(s + 2), me.x + s * 21, me.y + 9, c.t, { moving: true, face: -s }),
      });
  list.sort((a, b) => b.at - a.at);
  for (const o of list) o.draw();
}
function hay(g: Ctx, x: number, y: number, turn: number) {
  disc(g, x, y - 12, 17, '#c9972f');
  disc(g, x, y - 12, 14, '#e6c05a');
  g.save();
  g.translate(x, y - 12);
  g.rotate(turn);
  g.strokeStyle = '#a87c22';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 3; i++) {
    g.moveTo(-11, i * 6 - 6);
    g.lineTo(11, i * 6 - 6);
  }
  g.stroke();
  g.restore();
}

// ── 허풍의 마당 ───────────────────────────────────────

export function paintYard(g: Ctx, s: Boast, now: number, cheer: number) {
  // 구경꾼: 하나 쓰러질 때마다 조용해지고, 다 이기면 모두 뛴다
  const quiet = s.end === 'won' && cheer === 0;
  const up = cheer > 0 ? 1 : quiet ? 0 : 0.35 * (1 - s.down / Math.max(1, s.count));
  g.save();
  g.translate(10, 0);
  drawCrowd(g, YARD - 20, 26, now, 13, up);
  g.restore();
  const list: { y: number; draw: () => void }[] = [];
  for (const b of s.boars) {
    const wait = b.mode === 'enter';
    if (wait && b.until - s.t > 600) continue;
    const over = b.mode === 'fallen' ? Math.min(1, 1 - (b.until - s.t - 1200) / 400) : 0;
    list.push({
      y: b.y,
      draw: () => {
        if (b.mode === 'paw') {
          // 어디로 달려올지 바닥에
          const k = 1 - (b.until - s.t) / BOAR.paw;
          g.save();
          g.translate(b.x, b.y);
          g.rotate(b.dir);
          g.fillStyle = `rgba(212,61,61,${(0.15 + 0.25 * k).toFixed(2)})`;
          g.fillRect(16, -BOAR.r * 0.8, 230 * k, BOAR.r * 1.6);
          g.restore();
        }
        drawBoar(g, b.x, b.y + 12, now, {
          dir: b.dir,
          moving: b.mode === 'dash' || b.mode === 'roam' || wait,
          scrape: b.mode === 'paw',
          over,
          hit: s.t - b.flash < 110,
          r: BOAR.r,
        });
        if (b.mode === 'dizzy' || b.mode === 'pant')
          for (let i = 0; i < 3; i++) {
            const a = now / 220 + (i * Math.PI * 2) / 3;
            if (b.mode === 'dizzy')
              textAt(g, '★', b.x + Math.cos(a) * 20, b.y - 40 + Math.sin(a) * 6, 14, '#f5b301');
            else if (i < 2)
              disc(g, b.x + Math.cos(b.dir) * 30, b.y - 14 - i * 9 - ((now / 60) % 8), 5, '#fff');
          }
        if (b.mode === 'fallen' || b.hp >= BOAR.hp) return;
        g.fillStyle = 'rgba(59,42,30,0.7)';
        g.fillRect(b.x - 23, b.y - 55, 46, 7);
        g.fillStyle = '#e8593b';
        g.fillRect(b.x - 22, b.y - 54, (44 * Math.max(0, b.hp)) / BOAR.hp, 5);
      },
    });
  }
  const { me } = s;
  const swing = (s.t - me.swingAt) / 200;
  list.push({
    y: me.y,
    draw: () => {
      if (s.t < me.safeUntil && s.t >= me.rollUntil && Math.floor(s.t / 90) % 2) return;
      const air = s.t < me.fly.until ? Math.sin(((me.fly.until - s.t) / 380) * Math.PI) * 34 : 0;
      if (s.t < me.rollUntil) {
        g.save();
        g.translate(me.x, me.y - 12);
        g.rotate(((s.t - me.rollAt) / FIGHTER.roll) * Math.PI * 2 * me.face);
        drawBody(g, HERO, 0, 12, s.t, { size: 0.9 });
        g.restore();
        return;
      }
      const dir = swing < 1 ? me.swingDir : me.face > 0 ? -0.9 : -2.2;
      drawBody(g, HERO, me.x, me.y - air, s.t, {
        face: me.face,
        moving: me.moving,
        ...((s.end === 'lost' || air > 0) && { down: 'lie' as const }),
      });
      if (!s.end || s.end === 'won')
        drawTool(g, s.tool, me.x, me.y - air, dir, swing < 1 ? swing : -1);
    },
  });
  if (s.pup) {
    const p = s.pup;
    list.push({
      y: p.y + 1,
      draw: () =>
        drawPup(g, 'pup', p.x, p.y, now, {
          face: s.me.x > p.x ? 1 : -1,
          moving: me.moving || p.at !== null,
        }),
    });
  }
  list.sort((a, b) => a.y - b.y);
  for (const o of list) o.draw();
}
