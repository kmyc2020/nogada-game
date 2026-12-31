/** 얼음 위의 싸움의 그림: 물, 판, 구멍, 풍덩, 하얀 길, 갈고리 곰(jobs/ice.md §6) */
import { shadow, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc, emojiAt, textAt } from '../duel/draw';
import { drawLane, drawWarn, type Stamps } from './art';
import { BEAR, type Bear } from './bear';
import { caveWarn, drawCave, drawCaveRays } from './caveArt';
import { gap, KINDS, TAU, toward, type Horde, type Mob } from './horde';
import { THIN, TILT, type Floe, type Plate } from './ice';
import { CLASH } from './iceRooms';
import { CHARGE } from './mob';
import { drawBank, drawDeep, smeltWarn } from './smeltArt';

const INK = '#2b2233';
/** 같은 씨에는 늘 같은 0~1 */
const speck = (i: number, k = 1): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, a = 0) => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, TAU);
  g.fill();
};
const lump = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, a = 0) => {
  oval(g, x, y, rx + 2.5, ry + 2.5, INK, a);
  oval(g, x, y, rx, ry, fill, a);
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

// ── 물과 판 ──────────────────────────────────────────

const SEA = { x: -260, y: -260, w: 1080, h: 1040 } as const;
function water(g: Ctx, now: number): void {
  const deep = g.createLinearGradient(0, SEA.y, 0, SEA.y + SEA.h);
  deep.addColorStop(0, '#0d2747');
  deep.addColorStop(1, '#0a1a33');
  g.fillStyle = deep;
  g.fillRect(SEA.x, SEA.y, SEA.w, SEA.h);
  // 물에 비친 오로라
  g.save();
  g.globalCompositeOperation = 'lighter';
  ['#2fbf9a', '#3f7fd6', '#7a5cd0'].forEach((tone, i) => {
    const y = 40 + i * 190 + Math.sin(now / 2300 + i * 2) * 22;
    const band = g.createLinearGradient(0, y - 80, 0, y + 80);
    band.addColorStop(0, `${tone}00`);
    band.addColorStop(0.5, `${tone}45`);
    band.addColorStop(1, `${tone}00`);
    g.fillStyle = band;
    g.fillRect(SEA.x, y - 80, SEA.w, 160);
  });
  g.restore();
  g.strokeStyle = 'rgba(190,230,255,0.2)';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    const x = SEA.x + ((speck(i) * SEA.w + now * 0.006 * (1 + speck(i, 5))) % SEA.w);
    const y = SEA.y + speck(i, 2) * SEA.h;
    const len = 8 + speck(i, 3) * 16;
    g.globalAlpha = 0.35 + 0.5 * Math.sin(now / 900 + i * 1.3) ** 2;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + len / 2, y - 3, x + len, y);
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** 둥글되 조금 울퉁불퉁하다. 어긋나는 것은 2px이라 밟는 자리와 안 틀어진다 */
function rim(g: Ctx, r: number, n: number): void {
  g.beginPath();
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * TAU;
    const far = r + Math.sin(a * 5 + n) * 1.3 + Math.sin(a * 9 + n * 2) * 0.9;
    g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
  }
  g.closePath();
}
/** 기운 만큼(0~1): 확 기울었다가 되돌아온다 */
const lean = (p: Plate, t: number) => {
  if (!p.tilt) return 0;
  const q = (t - p.tilt.from) / TILT.ms;
  return q < 0.14 ? q / 0.14 : q < 0.72 ? 1 : Math.max(0, 1 - (q - 0.72) / 0.28);
};
function plate(g: Ctx, p: Plate, n: number, t: number): void {
  const k = lean(p, t);
  const dir = p.tilt?.dir ?? 0;
  const [cx, cy] = [Math.cos(dir) * k, Math.sin(dir) * k];
  const layer = (dx: number, dy: number, fill: string, grow = 0) => {
    g.save();
    g.translate(p.x + dx, p.y + dy);
    rim(g, p.r + grow, n);
    g.fillStyle = fill;
    g.fill();
    g.restore();
  };
  layer(0, 21, 'rgba(98,190,226,0.18)', 7);
  // 들린 쪽은 옆면이 두껍게 드러난다
  layer(-cx * 10, 13 - cy * 9, '#3f86b4');
  layer(-cx * 6, 8 - cy * 6, '#6fb4d9');
  layer(0, 0, '#ffffff', 1.5);
  g.save();
  g.translate(p.x, p.y);
  rim(g, p.r - 2.5, n);
  g.clip();
  g.fillStyle = '#dcedf8';
  g.fillRect(-p.r, -p.r, p.r * 2, p.r * 2);
  for (let i = 0; i < p.r / 5; i++) {
    const a = speck(i, n + 2) * TAU;
    const far = Math.sqrt(speck(i, n + 3)) * p.r;
    const [x, y] = [Math.cos(a) * far, Math.sin(a) * far];
    if (i % 3) oval(g, x, y, 18 + speck(i, 5) * 16, 9 + speck(i, 6) * 7, 'rgba(255,255,255,0.6)');
    else {
      line(g, 'rgba(150,196,226,0.75)', 2, x - 11, y + 6, x + 2, y - 8);
      line(g, 'rgba(150,196,226,0.75)', 2, x - 3, y + 7, x + 5, y - 2);
    }
  }
  if (k > 0) {
    // 눌린 쪽은 물이 차오르고 들린 쪽은 환하다
    const shade = g.createLinearGradient(-cx * p.r, -cy * p.r, cx * p.r, cy * p.r);
    shade.addColorStop(0, 'rgba(255,255,255,0.75)');
    shade.addColorStop(0.45, 'rgba(120,180,220,0.1)');
    shade.addColorStop(1, 'rgba(20,70,130,0.62)');
    g.fillStyle = shade;
    g.fillRect(-p.r, -p.r, p.r * 2, p.r * 2);
  }
  g.restore();
}
function hole(g: Ctx, x: number, y: number, r: number, left: number): void {
  const k = r * Math.min(1, Math.max(0, left) / 600);
  oval(g, x, y, k + 4, k + 4, '#ffffff');
  oval(g, x, y, k + 1, k + 1, '#6fb4d9');
  g.save();
  g.beginPath();
  g.arc(x, y, k, 0, TAU);
  g.clip();
  oval(g, x, y, k, k, '#3f86b4');
  oval(g, x, y + 9, k, k, '#0c2342');
  line(g, 'rgba(190,230,255,0.35)', 2, x - k * 0.4, y + 6, x, y + 3, x + k * 0.3, y + 6);
  g.restore();
}
function thin(g: Ctx, p: Point, i: number): void {
  oval(g, p.x, p.y, THIN.r, THIN.r, 'rgba(126,186,222,0.95)');
  g.strokeStyle = 'rgba(38,92,140,0.85)';
  g.lineWidth = 1.8;
  g.beginPath();
  for (let n = 0; n < 7; n++) {
    const a = (n / 7) * TAU + i;
    const bend = a + (speck(n + i * 9, 3) - 0.5) * 0.9;
    g.moveTo(p.x, p.y);
    g.lineTo(p.x + Math.cos(a) * 14, p.y + Math.sin(a) * 14);
    g.lineTo(p.x + Math.cos(bend) * 31, p.y + Math.sin(bend) * 31);
  }
  g.stroke();
}

/** 졸개보다 아래에 깔리는 모두 */
export function drawFloe(g: Ctx, h: Horde, now: number): void {
  const f = h.floe!;
  if (f.cave) return drawCave(g, h, now);
  water(g, now);
  if (f.smelt) drawBank(g, h, now);
  f.plates.forEach((p, i) => plate(g, p, i, h.t));
  f.thin.forEach((p, i) => thin(g, p, i));
  for (const o of f.holes) hole(g, o.x, o.y, o.r, o.until - h.t);
  swell(g, h, f);
  if (f.smelt) drawDeep(g, h, now);
}
/** 부딪히기 전의 물결과, 떨어질 가장자리 */
function swell(g: Ctx, h: Horde, f: Floe): void {
  const c = f.clash;
  if (!c || h.t - c.at > CLASH.warn + CLASH.go) return;
  const q = Math.min(1, (h.t - c.at) / CLASH.warn);
  const [a, b] = [f.plates[c.a]!, f.plates[c.b]!];
  for (const [p, o] of [
    [a, b],
    [b, a],
  ] as const) {
    const w = toward(p, o);
    g.strokeStyle = `rgba(34,120,200,${(0.22 + q * 0.35).toFixed(2)})`;
    g.lineWidth = CLASH.rim;
    g.lineCap = 'butt';
    g.beginPath();
    g.arc(p.x, p.y, p.r - CLASH.rim / 2, 0, TAU);
    g.stroke();
    // 뒤에서 미는 물결
    for (let i = 0; i < 3; i++) {
      const far = p.r + 14 + (((h.t - c.at) / 9 + i * 16) % 48);
      g.strokeStyle = `rgba(230,246,255,${(0.75 - (far - p.r) / 90).toFixed(2)})`;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(p.x, p.y, far, w + Math.PI - 0.55, w + Math.PI + 0.55);
      g.stroke();
    }
  }
}

/** 물에 빠진 놈: 튀어 나가 가라앉는다 */
export function drawSinks(g: Ctx, h: Horde, st: Stamps): void {
  for (const s of h.floe!.sinks) {
    if (s.kind === 'boss') continue;
    const t = h.t - s.at;
    const v = Math.max(1, Math.hypot(s.vx, s.vy));
    const far = Math.min(26, v * 0.16) / v;
    const out = Math.min(1, t / 200);
    g.save();
    g.translate(s.x + s.vx * far * out, s.y + s.vy * far * out);
    if (t < 200) {
      g.translate(0, -Math.sin(out * Math.PI) * 14);
      g.rotate(out * (s.vx >= 0 ? 1.4 : -1.4));
      st.draw(g, s.kind, 0, 1, false);
    } else {
      const q = Math.min(1, (t - 200) / 950);
      oval(g, 0, 8, 17 * (1 - q * 0.4), 6 * (1 - q * 0.4), `rgba(210,238,255,${0.4 * (1 - q)})`);
      g.globalAlpha = 1 - q ** 3;
      g.beginPath();
      g.rect(-40, -60, 80, 70);
      g.clip();
      g.translate(0, 12 + q * 24 - Math.sin(q * 9) * 5 * (1 - q));
      st.draw(g, s.kind, Math.PI / 2, (Math.floor(t / 90) % 2) as 0 | 1, false);
    }
    g.restore();
  }
}

/** 세게 치면 갈 하얀 길과, 빠질 수 */
export function drawRays(g: Ctx, h: Horde, now: number): void {
  if (h.floe!.cave) return drawCaveRays(g, h, now);
  const { aim } = h.floe!;
  if (!aim) return;
  g.save();
  g.lineCap = 'round';
  for (const r of aim.rays) {
    g.setLineDash(r.nth ? [3, 9] : [12, 8]);
    g.lineDashOffset = -now / 22;
    for (const [color, wide] of [
      ['rgba(20,50,96,0.55)', 7 - r.nth],
      ['#ffffff', 3.6 - r.nth * 0.7],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(r.from.x, r.from.y);
      g.lineTo(r.to.x, r.to.y);
      g.stroke();
    }
    g.setLineDash([]);
    if (!r.wet) continue;
    g.strokeStyle = '#74e4ff';
    g.lineWidth = 3.4;
    g.beginPath();
    g.ellipse(r.to.x, r.to.y, 10, 6, 0, 0, TAU);
    g.stroke();
  }
  g.restore();
  // 판이 기울 쪽
  g.save();
  g.translate(h.me.x, h.me.y);
  g.rotate(aim.dir);
  g.translate(74 + Math.sin(now / 90) * 4, 0);
  for (const [grow, color] of [
    [4, 'rgba(20,50,96,0.8)'],
    [0, '#ffe066'],
  ] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(26 + grow * 1.4, 0);
    g.lineTo(-8 - grow, -19 - grow);
    g.lineTo(0 - grow, 0);
    g.lineTo(-8 - grow, 19 + grow);
    g.fill();
  }
  g.restore();
  if (aim.n === 0) return;
  g.fillStyle = 'rgba(12,34,66,0.88)';
  g.beginPath();
  g.roundRect(h.me.x - 28, h.me.y - 62, 56, 27, 13);
  g.fill();
  emojiAt(g, '💦', h.me.x - 12, h.me.y - 48, 16);
  textAt(g, `${aim.n}`, h.me.x + 12, h.me.y - 48, 18, '#ffffff', false);
}

/** 졸개 위에 얹는 예고: 배밀이의 길, 쿵이의 자리, 곰의 짓 */
export function drawIceWarn(g: Ctx, h: Horde, m: Mob): boolean {
  if (m.kind === 'belly') {
    if (m.mode !== 'wind') return true;
    const q = 1 - (m.until - h.t) / KINDS.belly.wind;
    drawLane(g, m.aim, m.aim.dir, 0, (CHARGE.belly.speed * CHARGE.belly.ms) / 1000, 15, q);
    return true;
  }
  if (m.kind === 'thud') {
    if (m.mode !== 'wind' && m.mode !== 'act') return true;
    const q = m.mode === 'act' ? 1 : 1 - (m.until - h.t) / KINDS.thud.wind;
    drawWarn(g, m.aim, 0, CHARGE.thud.r, Math.PI, q);
    return true;
  }
  if (m.kind !== 'boss') return false;
  if (h.floe!.cave) {
    caveWarn(g, h);
    return true;
  }
  if (h.floe!.smelt) {
    smeltWarn(g, h);
    return true;
  }
  const b = h.floe!.bear!;
  const q = Math.min(1, (h.t - b.at) / Math.max(1, b.until - b.at));
  if (b.does === 'hook') drawLane(g, m, b.dir, 40, BEAR.long - 40, BEAR.wide, q);
  else if (b.does === 'sweep') drawWarn(g, m, 0, BEAR.reach, Math.PI, q);
  return true;
}

// ── 갈고리 곰 ─────────────────────────────────────────

function hat(g: Ctx, k = 1): void {
  g.save();
  g.scale(k, k);
  for (const s of [-1, 1]) lump(g, 18 * s, 6, 6, 11, '#7d4a2a', s * -0.25);
  lump(g, 0, -4, 20, 14, '#c0483f');
  lump(g, 0, 4, 22, 6.5, '#f3e6d2');
  lump(g, 0, -19, 5.5, 5.5, '#f3e6d2');
  g.restore();
}
/** 갈고리: 원점은 줄이 매인 고리 */
function hook(g: Ctx, dir: number): void {
  g.save();
  g.rotate(dir);
  for (const [c, w] of [
    [INK, 8],
    ['#dfe7ee', 4.5],
  ] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-8, 0);
    g.lineTo(6, 0);
    g.arc(6, 8, 8, -Math.PI / 2, Math.PI * 0.85);
    g.stroke();
  }
  g.restore();
}
function rope(g: Ctx, from: Point, to: Point): void {
  line(g, INK, 4.5, from.x, from.y, to.x, to.y);
  line(g, '#e9d8a6', 2.4, from.x, from.y, to.x, to.y);
}

export function drawBear(g: Ctx, h: Horde, m: Mob, now: number, dead: boolean): void {
  const b = h.floe!.bear!;
  if (b.does === 'dunk') return afloat(g, h, b, now, dead);
  const t = h.t - b.at;
  const q = Math.min(1, t / Math.max(1, b.until - b.at));
  const back = b.does === 'teeter' || Math.sin(m.dir) < -0.6;
  const [lx, ly] = [Math.cos(m.dir), Math.sin(m.dir)];
  shadow(g, m.x, m.y + 34, 40);
  g.save();
  g.translate(m.x, m.y);
  if (b.does === 'climb') {
    // 물에서 솟는다
    g.beginPath();
    g.rect(-90, -120, 180, 156);
    g.clip();
    g.translate(0, (1 - q) ** 2 * 110);
  } else if (b.does === 'shake') g.translate(0, -Math.abs(Math.sin(t / 95)) * 24);
  else if (b.does === 'teeter') g.rotate(Math.sin(now / 90) * 0.2);
  else if (b.does === 'flail') {
    g.translate(0, 12);
    g.scale(1.12, 0.8);
    g.rotate(Math.sin(now / 80) * 0.12);
  } else if (b.does === 'sweep' && q > 0.4) g.rotate(Math.sin(now / 24) * 0.04);
  else g.translate(0, m.moving ? -Math.abs(Math.sin(now / 170)) * 4 : Math.sin(now / 420));
  const white = h.t - m.hitAt < 90;
  const fur = white ? '#ffffff' : '#9a6238';
  const wave = b.does === 'teeter' || b.does === 'flail';
  // 발
  for (const s of [-1, 1])
    lump(
      g,
      19 * s,
      33 + (m.moving ? Math.sin(now / 90) * 4 * s : 0),
      13,
      8,
      white ? '#fff' : '#7d4a2a',
    );
  lump(g, 0, 6, 36, 31, fur);
  if (!back) oval(g, lx * 5, 13, 22, 19, white ? '#ffffff' : '#e3bd8d');
  // 팔
  for (const s of [-1, 1]) {
    const up = wave ? -22 + Math.sin(now / 55 + s * 2) * 17 : b.does === 'hook' ? -16 : 5;
    line(g, INK, 19, 29 * s, -2, 44 * s, up);
    line(g, fur, 14, 29 * s, -2, 44 * s, up);
  }
  // 머리
  const [hx, hy] = [lx * 9, -27 + ly * 5];
  for (const s of [-1, 1]) lump(g, hx + 21 * s, hy - 12, 8, 8, fur);
  lump(g, hx, hy, 27, 23, fur);
  if (!back) {
    lump(g, hx + lx * 7, hy + 9, 12, 8.5, white ? '#ffffff' : '#f1d3a8');
    oval(g, hx + lx * 9, hy + 5, 5, 3.6, INK);
    for (const s of [-1, 1]) {
      const ex = hx + lx * 8 + 11 * s;
      if (b.does === 'flail') {
        line(g, INK, 3, ex - 4, hy - 6, ex + 4, hy + 2);
        line(g, INK, 3, ex + 4, hy - 6, ex - 4, hy + 2);
      } else {
        disc(g, ex, hy - 2, 4.6, '#fff');
        disc(g, ex + lx * 1.4, hy - 1 + ly, 2.6, INK);
        if (b.does === 'hook' || b.does === 'sweep')
          line(g, INK, 3.4, ex - 6 * s * -1, hy - 9, ex - 5 * s, hy - 5);
      }
    }
  }
  g.save();
  g.translate(hx, hy - 16);
  hat(g, 1.12);
  g.restore();
  g.restore();
  // 낚싯대: 젖혔다가 휘두른다
  if (!wave && b.does !== 'climb') {
    const w = b.does === 'hook' || b.does === 'throw' || b.does === 'drag' ? b.dir : m.dir;
    const pull = b.does === 'hook' ? Math.PI - Math.max(0, q - 0.85) * 8 : 0;
    const spin = b.does === 'sweep' ? -1.9 * Math.min(1, q * 1.6) + Math.max(0, q - 0.88) * 52 : 0;
    const a = w + (b.does === 'hook' ? pull : spin);
    const hand = { x: m.x + Math.cos(w) * 24 + 12, y: m.y - 8 + Math.sin(w) * 16 };
    const long = b.does === 'sweep' ? 66 : 46;
    const end = { x: hand.x + Math.cos(a) * long, y: hand.y + Math.sin(a) * long - 10 };
    line(g, INK, 9, hand.x, hand.y, end.x, end.y);
    line(g, '#c98f4e', 5, hand.x, hand.y, end.x, end.y);
    const at = b.tip ?? (b.does === 'drag' ? b.caught : null) ?? { x: end.x, y: end.y + 22 };
    rope(g, end, at);
    g.save();
    g.translate(at.x, at.y);
    hook(g, b.tip ? b.dir : 0.6);
    g.restore();
    if (b.prize && !b.tip && b.does === 'walk') emojiAt(g, b.prize, at.x + 3, at.y + 14, 22);
  } else if (b.does === 'climb' && b.prize && q > 0.4) {
    disc(g, m.x, m.y - 88, 20, 'rgba(255,255,255,0.85)');
    emojiAt(g, b.prize, m.x, m.y - 88, 26);
  }
  if (b.does === 'teeter')
    for (const s of [-1, 1])
      emojiAt(g, '💧', m.x + s * (34 + ((now / 18) % 16)), m.y - 52 + ((now / 14) % 22), 14);
  if (b.does === 'flail')
    for (let i = 0; i < 3; i++) {
      const a = now / 170 + (i / 3) * TAU;
      textAt(g, '★', m.x + Math.cos(a) * 34, m.y - 58 + Math.sin(a) * 8, 18, '#ffd43b');
    }
}
/** 물속: 모자만 떠 있다 */
function afloat(g: Ctx, h: Horde, b: Bear, now: number, dead: boolean): void {
  if (!b.sank) return;
  const t = h.t - b.at;
  const { x, y } = b.sank;
  for (let i = 0; i < 3; i++) {
    const q = ((t / 700 + i / 3) % 1) as number;
    g.strokeStyle = `rgba(230,246,255,${(0.6 * (1 - q)).toFixed(2)})`;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(x, y + 6, 26 + q * 42, 13 + q * 22, 0, 0, TAU);
    g.stroke();
    if (!dead)
      disc(g, x + Math.sin(i * 9 + now / 200) * 18, y - q * 22, 4 * (1 - q) + 1, '#d6f0ff');
  }
  g.save();
  g.translate(x, y + Math.sin(now / 200) * 4);
  g.rotate(Math.sin(now / 310) * 0.16);
  hat(g, 1.2);
  g.restore();
}

// ── 나 ──────────────────────────────────────────────

/** 물속이라 몸이 안 보이나 */
export const isUnder = (h: Horde) => {
  const s = h.floe?.sunk;
  return !!s && (h.t - s.at) / (s.until - s.at) < 0.6;
};
/** 나에게 걸린 줄, 빠졌을 때의 뽀글, 코끝의 고드름 */
export function drawIceMe(g: Ctx, h: Horde): void {
  const f = h.floe!;
  const { me } = h;
  const boss = h.mobs.find((m) => m.kind === 'boss');
  if (f.reel && boss && f.bear) rope(g, { x: boss.x, y: boss.y - 8 }, me);
  if (f.sunk) {
    const { from } = f.sunk;
    const pet = h.pets[f.sunk.pet];
    if (pet && !isUnder(h)) rope(g, { x: pet.x, y: pet.y }, me);
    for (let i = 0; i < 5; i++) {
      const q = ((h.t - f.sunk.at) / 520 + i / 5) % 1;
      disc(g, from.x + Math.sin(i * 7) * 13, from.y + 6 - q * 20, 5 * (1 - q) + 1.5, '#e3f6ff');
    }
    return;
  }
  if (h.t >= f.coldUntil) return;
  const k = Math.min(1, (f.coldUntil - h.t) / 1500);
  const x = me.x + Math.cos(me.dir) * 5;
  g.fillStyle = '#d9f3ff';
  g.strokeStyle = '#4c8fc4';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(x - 3, me.y - 7);
  g.lineTo(x + 3, me.y - 7);
  g.lineTo(x, me.y - 7 + 12 * k);
  g.closePath();
  g.fill();
  g.stroke();
}
/** 방을 비우면 나오는 김 나는 돌: 몸을 녹이면 다음 판이다 */
export function drawWarmStone(g: Ctx, p: Point, now: number, me: Point): void {
  const near = Math.max(0, 1 - gap(p, me) / 160);
  disc(g, p.x, p.y, 40 + Math.sin(now / 260) * 3, `rgba(255,150,60,${0.2 + near * 0.2})`);
  lump(g, p.x, p.y + 5, 25, 16, '#6d5a57');
  oval(g, p.x - 4, p.y, 16, 8, '#d9694a');
  oval(g, p.x - 5, p.y - 1, 9, 4, '#ffb067');
  g.lineWidth = 4;
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const q = (now / 1500 + i / 3) % 1;
    g.strokeStyle = `rgba(255,255,255,${(0.75 * Math.sin(q * Math.PI)).toFixed(2)})`;
    const [x, y] = [p.x - 12 + i * 12, p.y - 10 - q * 30];
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 7, y - 7, x, y - 14);
    g.stroke();
  }
}
