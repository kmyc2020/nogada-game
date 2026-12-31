/** 얼음 동굴의 그림(jobs/cave.md §5): 둥근 얼음벽, 얼음덩이와 기둥, 캄캄한 방, 고드름, 메아리 박쥐 */
import type { Ctx } from '../../gfx/figure';
import { disc, emojiAt, textAt } from '../duel/draw';
import { drawWarn } from './art';
import { BAT, cryAt, type Bat } from './bat';
import { BLOCK, DARK, MID, type Block, type Pillar } from './cave';
import { TAU, type Horde, type Mob } from './horde';

const INK = '#2b2233';
const speck = (i: number, k = 1): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, a = 0) => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), a, 0, TAU);
  g.fill();
};
const lump = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, a = 0) => {
  oval(g, x, y, rx + 2.5, ry + 2.5, INK, a);
  oval(g, x, y, rx, ry, fill, a);
};
const shape = (g: Ctx, fill: string, ...p: number[]) => {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
  g.closePath();
  g.fill();
};
const line = (g: Ctx, color: string, width: number, ...p: number[]) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
  g.stroke();
};

// ── 동굴 ─────────────────────────────────────────────

const ALL = { x: -260, y: -260, w: 1080, h: 1040 } as const;
const WEDGES = 44;
/** 벽의 높이: 위쪽은 앞면이 보이고 아래쪽은 턱만 보인다 */
const tall = (a: number) => 20 + Math.max(0, -Math.sin(a)) * 46;
function paint(g: Ctx, r: number): void {
  g.fillStyle = '#0c1630';
  g.fillRect(ALL.x, ALL.y, ALL.w, ALL.h);
  for (let i = 0; i < 90; i++) {
    const [x, y] = [ALL.x + speck(i) * ALL.w, ALL.y + speck(i, 2) * ALL.h];
    const s = 26 + speck(i, 3) * 46;
    shape(
      g,
      i % 3 ? '#13224a' : '#182b58',
      x,
      y - s,
      x + s * 0.7,
      y + s * 0.4,
      x - s * 0.6,
      y + s * 0.5,
    );
  }
  const { x: cx, y: cy } = MID;
  // 바닥
  oval(g, cx, cy, r + 3, r + 3, '#2f5f8f');
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.clip();
  const floor = g.createRadialGradient(cx - 40, cy - 60, 20, cx, cy, r);
  floor.addColorStop(0, '#d5ebf7');
  floor.addColorStop(0.7, '#a9cfe6');
  floor.addColorStop(1, '#7fb0d3');
  g.fillStyle = floor;
  g.fillRect(cx - r, cy - r, r * 2, r * 2);
  for (let i = 0; i < 34; i++) {
    const a = speck(i, 4) * TAU;
    const far = Math.sqrt(speck(i, 5)) * r;
    const [x, y] = [cx + Math.cos(a) * far, cy + Math.sin(a) * far];
    if (i % 3) oval(g, x, y, 20 + speck(i, 6) * 22, 6 + speck(i, 7) * 6, 'rgba(255,255,255,0.34)');
    else
      line(
        g,
        'rgba(86,142,186,0.5)',
        1.6,
        x - 16,
        y + 9,
        x - 2,
        y - 3,
        x + 6,
        y + 1,
        x + 17,
        y - 10,
      );
  }
  // 벽 그늘
  g.lineWidth = 26;
  g.strokeStyle = 'rgba(40,84,132,0.28)';
  g.beginPath();
  g.arc(cx, cy, r - 6, 0, TAU);
  g.stroke();
  g.restore();
  // 벽: 결이 저마다 다른 얼음 조각을 둘러 세운다
  for (let i = 0; i < WEDGES; i++) {
    const [a, b] = [(i / WEDGES) * TAU, ((i + 1) / WEDGES) * TAU];
    const [ta, tb] = [tall(a) + speck(i, 8) * 9, tall(b) + speck(i + 1, 8) * 9];
    const at = (w: number, far: number): [number, number] => [
      cx + Math.cos(w) * far,
      cy + Math.sin(w) * far,
    ];
    const tone = ['#5b9fcd', '#74b6dd', '#4d8dbd', '#8cc8e8'][Math.floor(speck(i, 9) * 4)]!;
    shape(g, tone, ...at(a, r), ...at(b, r), ...at(b, r + tb), ...at(a, r + ta));
    line(g, 'rgba(235,250,255,0.85)', 2.4, ...at(a, r + ta), ...at(b, r + tb));
    line(g, 'rgba(24,58,102,0.35)', 1.4, ...at(a, r + 1), ...at(a, r + ta));
    const mid = (a + b) / 2;
    line(g, 'rgba(255,255,255,0.4)', 2, ...at(mid, r + 6), ...at(mid + 0.02, r + ta * 0.7));
    if (i % 4 === 1) {
      // 벽 위로 솟은 수정
      const [x, y] = at(mid, r + ta + 2);
      const s = 12 + speck(i, 11) * 16;
      shape(g, '#a9dcf2', x - s * 0.4, y + 6, x, y - s * 1.4, x + s * 0.4, y + 6);
      shape(g, '#e3f6ff', x - s * 0.4, y + 6, x, y - s * 1.4, x - s * 0.05, y + 6);
    }
  }
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(20,48,90,0.55)';
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.stroke();
}
let baked: { canvas: HTMLCanvasElement; r: number; k: number } | null = null;
function ground(g: Ctx, r: number): void {
  if (typeof document === 'undefined') return paint(g, r);
  const k = Math.min(2, Math.max(1, Math.ceil(g.getTransform().a * 4) / 4));
  if (baked?.r !== r || baked.k !== k) {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [ALL.w * k, ALL.h * k];
    const to = canvas.getContext('2d')!;
    to.setTransform(k, 0, 0, k, -ALL.x * k, -ALL.y * k);
    paint(to, r);
    baked = { canvas, r, k };
  }
  g.drawImage(baked.canvas, ALL.x, ALL.y, ALL.w, ALL.h);
}

/** 졸개보다 아래에 깔리는 모두 */
export function drawCave(g: Ctx, h: Horde, now: number): void {
  const f = h.floe!;
  const c = f.cave!;
  ground(g, f.plates[0]!.r);
  for (const o of c.icicles) {
    // 떨어질 자리의 그림자: 다가올수록 짙고 또렷하다
    const q = Math.min(1, (h.t - o.from) / (o.at - o.from));
    oval(g, o.x, o.y + 4, DARK.icicle * (1.25 - q * 0.3), 18, `rgba(16,34,72,${0.2 + q * 0.4})`);
  }
  for (const p of c.pillars) if (p.back > 0) stump(g, p, h.t);
  for (const b of c.blocks) blockAt(g, b, now);
  for (const p of [...c.pillars].sort((a, b) => a.y - b.y)) if (p.back === 0) pillar(g, p);
}

function blockAt(g: Ctx, b: Block, now: number): void {
  const v = Math.hypot(b.vx, b.vy);
  if (v > 120) {
    const a = Math.atan2(b.vy, b.vx);
    for (let i = 3; i > 0; i--) {
      const d = i * v * 0.035;
      const [x, y] = [b.x - Math.cos(a) * d, b.y - Math.sin(a) * d];
      disc(g, x, y, BLOCK.r * (1 - i * 0.12), `rgba(235,250,255,${0.42 - i * 0.1})`);
    }
  } else {
    // 칠 수 있는 것은 숨 쉬듯 반짝인다
    const q = 0.5 + 0.5 * Math.sin(now / 320 + b.x);
    disc(g, b.x, b.y + 2, BLOCK.r + 7, `rgba(255,255,255,${0.14 + q * 0.2})`);
  }
  oval(g, b.x + 2, b.y + 15, BLOCK.r + 2, 14, 'rgba(20,48,92,0.35)');
  g.save();
  g.translate(b.x, b.y - 5);
  g.rotate(b.turned);
  const box = (r: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(-r, -r, r * 2, r * 2, r * 0.42);
    g.fill();
  };
  box(BLOCK.r - 1, INK);
  box(BLOCK.r - 3.5, '#8ed0ee');
  box(BLOCK.r - 9, '#bfe8f8');
  line(g, 'rgba(255,255,255,0.95)', 4, -13, -5, -13, -13, -5, -13);
  line(g, 'rgba(60,128,176,0.7)', 2, 4, 12, 9, 4, 6, -3);
  g.restore();
}
function pillar(g: Ctx, p: Pillar): void {
  oval(g, p.x + 3, p.y + 10, p.r + 6, 15, 'rgba(20,48,92,0.4)');
  const r = p.r;
  const top = p.y - 58;
  shape(
    g,
    INK,
    p.x - r - 2,
    p.y + 6,
    p.x - r + 7,
    top + 6,
    p.x,
    top - 16,
    p.x + r - 7,
    top + 4,
    p.x + r + 2,
    p.y + 6,
  );
  lump(g, p.x, p.y + 6, r, 12, '#5fa8d3');
  shape(
    g,
    '#7cc3e6',
    p.x - r + 1,
    p.y + 6,
    p.x - r + 9,
    top + 7,
    p.x,
    top - 11,
    p.x + r - 9,
    top + 6,
    p.x + r - 1,
    p.y + 6,
  );
  shape(
    g,
    '#c9eefb',
    p.x - r + 3,
    p.y + 8,
    p.x - r + 10,
    top + 8,
    p.x,
    top - 11,
    p.x - 5,
    p.y + 12,
  );
  line(g, 'rgba(255,255,255,0.9)', 3, p.x - 9, p.y - 6, p.x - 6, top + 14);
  line(g, 'rgba(50,112,164,0.6)', 2, p.x + 8, p.y + 4, p.x + 5, p.y - 24, p.x + 9, p.y - 38);
}
/** 부서진 자리: 다시 자라는 만큼 싹이 커진다 */
function stump(g: Ctx, p: Pillar, t: number): void {
  const q = Math.max(0, Math.min(1, 1 - (p.back - t) / 9000));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.4;
    const far = p.r * (0.7 + speck(i, 21) * 0.7);
    const [x, y] = [p.x + Math.cos(a) * far, p.y + 5 + Math.sin(a) * far * 0.6];
    shape(g, i % 2 ? '#8ed0ee' : '#d9f3ff', x - 5, y + 3, x + 1, y - 6, x + 6, y + 3);
  }
  const tip = 6 + q * 34;
  shape(g, '#a9dcf2', p.x - 5 - q * 9, p.y + 6, p.x, p.y - tip, p.x + 5 + q * 9, p.y + 6);
}

// ── 캄캄한 방 ─────────────────────────────────────────

let shade: HTMLCanvasElement | null = null;
/** 0이면 다 보이고 1이면 캄캄하다 */
const gloom = (h: Horde): number => {
  const c = h.floe!.cave!;
  return c.dark ? Math.min(1, Math.max(0, (h.t - c.litUntil + 500) / 500)) : 0;
};
export function drawGloom(g: Ctx, h: Horde, now: number): void {
  const c = h.floe!.cave!;
  const k = gloom(h);
  for (const r of c.rings) {
    const far = ((h.t - r.at) * DARK.wave) / 1000;
    for (const [d, w, a] of [
      [0, 9, 0.75],
      [-26, 5, 0.4],
      [-50, 3, 0.22],
    ] as const) {
      if (far + d <= 0) continue;
      g.strokeStyle = `rgba(214,243,255,${(a * Math.max(0, 1 - far / 700)).toFixed(3)})`;
      g.lineWidth = w;
      g.beginPath();
      g.arc(r.x, r.y, far + d, 0, TAU);
      g.stroke();
    }
  }
  if (k <= 0 || typeof document === 'undefined') return;
  // 반만 한 크기로 그려 늘린다
  shade ??= document.createElement('canvas');
  const [w, hh] = [ALL.w / 3, ALL.h / 3];
  if (shade.width !== w) [shade.width, shade.height] = [w, hh];
  const s = shade.getContext('2d')!;
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = 'source-over';
  s.clearRect(0, 0, w, hh);
  s.fillStyle = `rgba(5,9,24,${(0.94 * k).toFixed(3)})`;
  s.fillRect(0, 0, w, hh);
  s.globalCompositeOperation = 'destination-out';
  s.setTransform(1 / 3, 0, 0, 1 / 3, -ALL.x / 3, -ALL.y / 3);
  const r = DARK.r * 1.25 + Math.sin(now / 170) * 3;
  const v = s.createRadialGradient(h.me.x, h.me.y, r * 0.35, h.me.x, h.me.y, r);
  v.addColorStop(0, 'rgba(0,0,0,1)');
  v.addColorStop(0.65, 'rgba(0,0,0,0.85)');
  v.addColorStop(1, 'rgba(0,0,0,0)');
  s.fillStyle = v;
  s.fillRect(h.me.x - r, h.me.y - r, r * 2, r * 2);
  g.drawImage(shade, ALL.x, ALL.y, ALL.w, ALL.h);
  g.globalAlpha = k;
  for (const m of h.mobs) {
    if (m.mode === 'flat' || m.mode === 'down') continue;
    if (Math.sin(now / 900 + m.id * 1.7) > 0.96) continue;
    for (const o of [-4.5, 4.5]) disc(g, m.x + o, m.y - 4, 2.6, '#ffe066');
  }
  g.globalAlpha = 1;
}
/** 천장에서 내려오는 고드름. 마지막 0.22초에 떨어진다 */
export function drawIcicles(g: Ctx, h: Horde, now: number): void {
  for (const o of h.floe!.cave!.icicles) {
    const left = o.at - h.t;
    const up = left > 220 ? 190 : (left / 220) ** 1.5 * 190;
    const shiver = left > 220 ? Math.sin(now / 24 + o.x) * 2.5 : 0;
    g.save();
    g.globalAlpha = left > 220 ? 0.35 + 0.4 * (1 - left / DARK.warn) : 1;
    g.translate(o.x + shiver, o.y - up);
    shape(g, INK, -15, -66, 15, -66, 0, 11);
    shape(g, '#8ed0ee', -11, -63, 11, -63, 0, 4);
    shape(g, '#e3f6ff', -11, -63, -1, -63, 0, 4);
    g.restore();
  }
}
/** 고드름이 다시 자란 만큼: 언제 또 떨어지는지 늘 보인다 */
export function drawIceReady(g: Ctx, h: Horde, x: number, y: number): void {
  const c = h.floe!.cave!;
  if (!c.dark) return;
  const all = DARK.warn + DARK.grow;
  const q = Math.min(1, Math.max(0, 1 - (c.iceReady - h.t) / all));
  g.fillStyle = 'rgba(20,16,26,0.75)';
  g.beginPath();
  g.roundRect(x, y, 76, 22, 11);
  g.fill();
  g.save();
  g.translate(x + 15, y + 4);
  shape(g, q < 1 ? '#7d8aa0' : '#bfe8f8', -6, 0, 6, 0, 0, 15);
  g.restore();
  g.fillStyle = '#4a4356';
  g.fillRect(x + 28, y + 8, 40, 7);
  g.fillStyle = q < 1 ? '#74a9c9' : '#d9f6ff';
  g.fillRect(x + 28, y + 8, 40 * q, 7);
}

// ── 하얀 길 ──────────────────────────────────────────

/** 벽에서 꺾이는 데까지. 덩이와 박쥐가 갈 길은 굵고 노랗다 */
export function drawCaveRays(g: Ctx, h: Horde, now: number): void {
  const { aim } = h.floe!;
  if (!aim) return;
  g.save();
  g.lineCap = 'round';
  const order = [...aim.rays].sort((a, b) => (a.big ? 1 : 0) - (b.big ? 1 : 0));
  for (const r of order) {
    const wide = r.big ? 7 : 3.6;
    g.setLineDash(r.nth ? [4, 10] : [13, 9]);
    g.lineDashOffset = -now / 20;
    for (const [color, w] of [
      ['rgba(16,40,84,0.6)', wide + 3.6],
      [r.big ? '#ffe066' : '#ffffff', wide],
    ] as const) {
      g.globalAlpha = 1 - r.nth * 0.2;
      line(g, color, w - r.nth * 0.6, r.from.x, r.from.y, r.to.x, r.to.y);
    }
    g.setLineDash([]);
    // 꺾이는 데의 별
    if (r.nth > 0) star(g, r.from.x, r.from.y, r.big ? 11 : 7, now / 300);
  }
  g.restore();
  if (aim.n === 0) return;
  const { me } = h;
  g.fillStyle = 'rgba(12,34,66,0.88)';
  g.beginPath();
  g.roundRect(me.x - 28, me.y - 62, 56, 27, 13);
  g.fill();
  emojiAt(g, '💥', me.x - 12, me.y - 48, 16);
  textAt(g, `${aim.n}`, me.x + 12, me.y - 48, 18, '#ffffff', false);
}
function star(g: Ctx, x: number, y: number, r: number, turn: number): void {
  g.fillStyle = '#74e4ff';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + turn;
    const far = i % 2 ? r * 0.42 : r;
    g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }
  g.closePath();
  g.fill();
}

// ── 메아리 박쥐 ────────────────────────────────────────

/** 덮칠 그림자, 울 때 설 자리, 둥근 소리 */
export function caveWarn(g: Ctx, h: Horde): void {
  const b = h.floe!.cave!.bat;
  if (!b) return;
  if (b.does === 'hang')
    drawWarn(g, b.spot, 0, BAT.reach, Math.PI, Math.min(1, (h.t - b.at) / BAT.hang));
  const wall = h.floe!.plates[0]!.r;
  if (b.does === 'swell') {
    const q = Math.min(1, (h.t - b.at) / BAT.swell);
    safe(g, b.base, wall, 0.18 + q * 0.3);
  }
  for (const c of b.cries) {
    const r = cryAt(h, c);
    if (r === null) {
      // 벽이 빛나며 메아리를 모은다
      const q = Math.max(0, 1 - (c.at - h.t) / BAT.echo);
      if (c.at - h.t > BAT.echo) continue;
      safe(g, c.base, wall, 0.15 + q * 0.3);
      arcs(g, wall - 5, c.base, 10, `rgba(190,120,255,${(0.2 + q * 0.6).toFixed(2)})`);
      continue;
    }
    if (r < 4) continue;
    safe(g, c.base, wall, 0.3);
    const back = c.inward || ((h.t - c.at) * BAT.wave) / 1000 > wall;
    arcs(g, r, c.base, 19, 'rgba(60,20,90,0.45)');
    arcs(g, r, c.base, 12, back ? '#c99bff' : '#ff8f9c');
    arcs(g, r, c.base, 4, '#ffffff');
  }
}
/** 틈으로 들어설 자리: 초록 부채 */
function safe(g: Ctx, base: number, wall: number, alpha: number): void {
  for (let i = 0; i < BAT.gaps; i++) {
    const a = base + (i * TAU) / BAT.gaps;
    g.fillStyle = `rgba(105,219,124,${alpha.toFixed(2)})`;
    g.beginPath();
    g.moveTo(MID.x, MID.y);
    g.arc(MID.x, MID.y, wall, a - BAT.gap * 0.9, a + BAT.gap * 0.9);
    g.closePath();
    g.fill();
  }
}
function arcs(g: Ctx, r: number, base: number, wide: number, color: string): void {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.lineCap = 'round';
  for (let i = 0; i < BAT.gaps; i++) {
    const a = base + (i * TAU) / BAT.gaps;
    g.beginPath();
    g.arc(MID.x, MID.y, Math.max(0, r), a + BAT.gap, a + TAU / BAT.gaps - BAT.gap);
    g.stroke();
  }
}

const FUR = '#7a68a6';
const DARKFUR = '#54467c';
const SKIN = '#b9a5de';
function wing(g: Ctx, side: number, flap: number): void {
  g.save();
  g.scale(side, 1);
  g.translate(20, -4);
  g.rotate(-flap);
  const out = (fill: string, k: number) => {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(-6, 6 * k);
    g.quadraticCurveTo(22, -34 * k, 58 * k, -22 * k);
    g.quadraticCurveTo(60 * k, 2, 50 * k, 18 * k);
    g.quadraticCurveTo(42, 8, 34 * k, 22 * k);
    g.quadraticCurveTo(26, 10, 16, 22 * k);
    g.quadraticCurveTo(6, 14, -6, 14);
    g.closePath();
    g.fill();
  };
  out(INK, 1.08);
  out(DARKFUR, 1);
  line(g, SKIN, 2.4, 0, 2, 28, -14, 54, -20);
  line(g, SKIN, 2, 28, -14, 34, 16);
  g.restore();
}
/** 몸통. 눈과 부리: 0 여느 때, 1 놀람(박힘), 2 어질어질, 3 울기 */
function body(g: Ctx, mood: 0 | 1 | 2 | 3, now: number): void {
  for (const s of [-1, 1]) {
    shape(g, INK, s * 8, -22, s * 30, -54, s * 32, -14);
    shape(g, FUR, s * 11, -22, s * 28, -48, s * 29, -16);
    shape(g, '#e9a9c4', s * 16, -24, s * 26, -42, s * 26, -20);
  }
  lump(g, 0, 0, 33, 30, FUR);
  oval(g, 0, 11, 21, 16, SKIN);
  for (const s of [-1, 1]) {
    lump(g, s * 12, -7, 10, 11, '#ffffff');
    if (mood === 2) {
      const a = now / 140;
      line(g, INK, 2.4, s * 12 - 5, -7 + Math.sin(a) * 3, s * 12, -11, s * 12 + 5, -7, s * 12, -3);
    } else if (mood === 3) line(g, INK, 3.4, s * 6, -9, s * 13, -5, s * 19, -10);
    else {
      const wide = mood === 1 ? 3.2 : 5;
      disc(g, s * 12 + (mood === 1 ? Math.sin(now / 60) * 2 : -s * 2.5), -5, wide, INK);
      if (mood === 0) line(g, INK, 4, s * 3, -17, s * 21, -21);
    }
  }
  if (mood === 3) {
    lump(g, 0, 13, 13, 12, '#7a1f3d');
    oval(g, 0, 19, 8, 5, '#ff9fb2');
    shape(g, '#ffb84d', -13, 5, 13, 5, 0, -3);
  } else {
    shape(g, INK, -10, 3, 10, 3, 0, 25);
    shape(g, '#ffb84d', -7, 4, 7, 4, 0, 20);
    shape(g, '#ffd98a', -7, 4, -1, 4, 0, 20);
  }
  for (const s of [-1, 1]) shape(g, '#ffffff', s * 9, 9, s * 14, 9, s * 12, 15);
}
export function drawBat(g: Ctx, h: Horde, m: Mob, now: number): void {
  const b: Bat = h.floe!.cave!.bat!;
  const dead = h.over === 'won';
  const t = h.t - b.at;
  const q = Math.min(1, t / Math.max(1, b.until - b.at));
  const lift =
    b.does === 'hang'
      ? Math.max(0, 46 + Math.min(1, q * 2.2) * 90 - Math.max(0, (q - 0.86) / 0.14) * 136)
      : b.does === 'fly'
        ? 46 * Math.min(1, t / 300)
        : b.does === 'home'
          ? 46 * Math.max(0.2, 1 - q * 3)
          : 0;
  if (!dead)
    oval(g, m.x, m.y + 24, 32 - lift * 0.06, 11, `rgba(14,28,64,${lift > 70 ? 0.55 : 0.38})`);
  g.save();
  if (h.t - m.hitAt < 80 && !dead) g.translate(Math.sin(now) * 3, 0);
  g.translate(m.x, m.y - lift);
  if (dead) {
    g.translate(0, 14);
    g.rotate(Math.PI);
    wing(g, -1, -0.5);
    wing(g, 1, -0.5);
    body(g, 2, now);
  } else if (b.does === 'ball') {
    // 날개로 제 몸을 감싼 공: 부딪힌 쪽으로 찌그러진다
    const v = Math.atan2(b.v.vy, b.v.vx);
    for (let i = 4; i > 0; i--)
      disc(
        g,
        -Math.cos(v) * i * 17,
        -Math.sin(v) * i * 17,
        32 - i * 5,
        `rgba(255,224,102,${0.36 - i * 0.07})`,
      );
    const s = Math.max(0, 1 - (h.t - b.squash.at) / 160);
    g.rotate(b.squash.dir);
    g.scale(1 - s * 0.45, 1 + s * 0.35);
    g.rotate(-b.squash.dir + now / 70);
    lump(g, 0, 0, 35, 35, DARKFUR);
    line(g, SKIN, 3, -26, -14, 0, 4, 26, -14);
    line(g, SKIN, 3, 0, 4, 0, 30);
    oval(g, 0, -15, 21, 13, FUR);
    for (const e of [-1, 1]) disc(g, e * 9, -15, 5.5, '#ffffff');
    for (const e of [-1, 1]) disc(g, e * 9, -15, 2, INK);
  } else if (b.does === 'stuck') {
    // 부리가 박혀 거꾸로 서서 버둥거린다
    const w = Math.sin(now / 45);
    g.translate(0, -6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      line(g, 'rgba(40,92,140,0.8)', 2, 0, 24, Math.cos(a) * 20, 24 + Math.sin(a) * 9);
    }
    g.rotate(w * 0.13);
    wing(g, -1, 0.5 + Math.sin(now / 40) * 0.6);
    wing(g, 1, 0.5 - Math.sin(now / 40) * 0.6);
    for (const s of [-1, 1]) {
      const kick = Math.sin(now / 50 + s) * 8;
      line(g, INK, 6, s * 10, -26, s * 13 + kick, -46);
      line(g, '#ffb84d', 3, s * 10, -26, s * 13 + kick, -46);
    }
    body(g, 1, now);
  } else if (b.does === 'swell' || b.does === 'cry') {
    const k = b.does === 'swell' ? 1 + q * 0.32 + Math.sin(now / 40) * 0.02 * q : 1.08;
    g.scale(k, b.does === 'cry' ? k + Math.sin(now / 45) * 0.05 : k);
    wing(g, -1, b.does === 'cry' ? 0.7 : -0.2);
    wing(g, 1, b.does === 'cry' ? 0.7 : -0.2);
    body(g, b.does === 'cry' ? 3 : 0, now);
    if (b.does === 'swell')
      for (const s of [-1, 1]) oval(g, s * 25, 8, 7 + q * 7, 6 + q * 6, '#e9a9c4');
  } else {
    const flap = b.does === 'dizzy' ? -0.6 : Math.sin(now / 90) * 0.75;
    if (b.does === 'dizzy') g.rotate(Math.sin(now / 200) * 0.2);
    wing(g, -1, flap);
    wing(g, 1, flap);
    body(g, b.does === 'dizzy' ? 2 : 0, now);
  }
  g.restore();
  if (dead || b.does === 'dizzy' || b.does === 'stuck')
    for (let i = 0; i < 3; i++) {
      const a = now / 170 + (i / 3) * TAU;
      textAt(g, '★', m.x + Math.cos(a) * 36, m.y - 52 + Math.sin(a) * 8, 18, '#ffd43b');
    }
}
