/**
 * 마을 그림 도구 (MV-02): 땅·건물·소품을 간단한 도형으로 그린다. 상태를 바꾸지 않는다.
 */
import { drawClouds, drawRainbow, drawSky } from './skyIsle';
import { drawGlow } from '../gfx/glow';
import type { FieldDef, Place, RegionMap } from '../data';
import { textScale } from '../gfx/comfort';
import { drawFigure, shadow, type Ctx } from '../gfx/figure';
import { drawPet } from '../gfx/pet';
import { drawGrand, type WorkLook } from './works';

export const FONT = "system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

interface Palette {
  grass: string;
  tuft: string;
  hill: string;
  hillDark: string;
  leaf: string;
  pine: string;
  flower: string[];
}
const PALETTES: Record<string, Palette> = {
  'season.spring': {
    grass: '#93c270',
    tuft: '#7fb05d',
    hill: '#6c9a56',
    hillDark: '#5b8648',
    leaf: '#f0a9bf',
    pine: '#3f7a4f',
    flower: ['#fff3b0', '#ffc4d6', '#ffffff'],
  },
  'season.summer': {
    grass: '#7fb85c',
    tuft: '#6ba54a',
    hill: '#5b8f47',
    hillDark: '#4b7c3a',
    leaf: '#4f9a45',
    pine: '#2f6e43',
    flower: ['#ffe066', '#ff8f70', '#ffffff'],
  },
  'season.autumn': {
    grass: '#b9b266',
    tuft: '#a49c50',
    hill: '#98864a',
    hillDark: '#84733c',
    leaf: '#d9772f',
    pine: '#4a7345',
    flower: ['#e8c1e8', '#fff1c9', '#d98cc0'],
  },
  'season.winter': {
    grass: '#e3ebe9',
    tuft: '#cddad8',
    hill: '#c5d3d2',
    hillDark: '#a9bab9',
    leaf: '#b7a894',
    pine: '#5a8474',
    flower: ['#d3e2ee', '#ffffff', '#c9dbe6'],
  },
};
/** 필드의 땅 빛깔(M8-08b). 없는 것은 계절 빛깔을 그대로 쓴다. 굴속과 갯벌은 철을 타지 않는다 */
type LandTheme = NonNullable<Terrain['theme']>;
const LANDS: Partial<Record<LandTheme, Partial<Palette> & { cliff?: [string, string] }>> = {
  shore: { grass: '#c3b08c', tuft: '#ad9a76', hill: '#8fa068', hillDark: '#7c8d57' },
  mist: { cliff: ['#76807a', '#626c67'] },
  snow: {
    grass: '#e6eef3',
    tuft: '#c9d8e2',
    hill: '#c3d2de',
    hillDark: '#aabccb',
    cliff: ['#8b9aa8', '#74838f'],
  },
  cave: {
    grass: '#8a98a3',
    tuft: '#7a8894',
    hill: '#3a4551',
    hillDark: '#313b46',
    cliff: ['#5b6875', '#4a5662'],
  },
};
/** 달그늘은 낮에도 달밤이라 땅에 푸른빛을 덮는다 */
const NIGHT_TINT = 'rgba(38,58,108,0.36)';
/** 안개 낀 골짜기는 제 철 빛깔에 푸른 잿빛을 섞는다 */
const MIST_TINT = 'rgba(112,140,146,0.34)';

export const paletteOf = (seasonId: string): Palette =>
  PALETTES[seasonId] ?? PALETTES['season.spring']!;

/** 자리로 정해지는 난수(그릴 때마다 같은 무늬) */
export const noise = (x: number, y: number): number => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function emoji(g: Ctx, text: string, x: number, y: number, size: number, alpha = 1): void {
  const before = g.globalAlpha;
  g.globalAlpha = before * alpha;
  g.font = `${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  g.fillText(text, x, y);
  g.globalAlpha = before;
}

const box = (g: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) => {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};

/** 색을 밝게(+)·어둡게(−) */
export function shade(hex: string, by: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + by)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ── 땅 ─────────────────────────────────────────────────────

const GROUND_ORDER = [
  ['hill'],
  ['sand'],
  ['sea'],
  ['sky'],
  ['cloud'],
  ['rainbow'],
  ['road', 'plaza'],
  ['stone'],
  ['pier'],
] as const;

/** 땅 그림에 필요한 것 */
type Terrain = Pick<RegionMap, 'width' | 'height' | 'areas'> & {
  theme?: FieldDef['theme'];
};

/** 땅 구역 가운데 보이는 것. 지도 끝에 닿은 땅은 바깥까지 이어 그린다 */
function areasIn(def: Terrain, kinds: readonly string[], view: Rect) {
  const edge = 400;
  return def.areas
    .filter((a) => kinds.includes(a.kind))
    .map((a) => {
      const l = a.x <= 0 ? edge : 0;
      const r = a.x + a.w >= def.width ? edge : 0;
      const t = a.y <= 0 ? edge : 0;
      const b = a.y + a.h >= def.height ? edge : 0;
      return { kind: a.kind, x: a.x - l, y: a.y - t, w: a.w + l + r, h: a.h + t + b };
    })
    .filter((a) => overlaps({ x: a.x - 20, y: a.y - 20, w: a.w + 40, h: a.h + 40 }, view));
}

/**
 * 움직이지 않는 땅. 무거워서 장면이 넓게 한 번 그려 두고 옮겨 붙인다(M7-06).
 * 파도와 바다 위 부두는 `drawWaves`가 프레임마다 그린다
 */
export function drawGround(g: Ctx, def: Terrain, seasonId: string, view: Rect) {
  const land = def.theme && LANDS[def.theme];
  const pal = { ...paletteOf(seasonId), ...land };
  const [cliff, crack] = land?.cliff ?? ['#8c7a5c', '#76664b'];
  const bare = def.theme === 'cave';
  const white = def.theme === 'snow';
  const rim = bare ? '#75818b' : white ? '#b3c0ca' : '#c3a877';
  const dirt = seasonId === 'season.winter' ? '#e6d9be' : '#dcc393';
  const path = bare ? '#a3adb3' : white ? '#cfd9e0' : dirt;
  g.fillStyle = pal.grass;
  g.fillRect(view.x, view.y, view.w, view.h);
  // 풀포기
  g.strokeStyle = pal.tuft;
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  g.beginPath();
  const S = 34;
  for (let gy = Math.floor(view.y / S); gy <= (view.y + view.h) / S; gy++)
    for (let gx = Math.floor(view.x / S); gx <= (view.x + view.w) / S; gx++) {
      if (noise(gx, gy) < 0.45) continue;
      const x = (gx + noise(gy, gx + 9)) * S;
      const y = (gy + noise(gx + 3, gy + 5)) * S;
      g.moveTo(x - 3, y - 4);
      g.lineTo(x - 1, y);
      g.moveTo(x + 3, y - 5);
      g.lineTo(x + 1, y);
    }
  g.stroke();

  for (const kinds of GROUND_ORDER) {
    const list = areasIn(def, kinds, view);
    const kind = kinds[0];
    if (kind === 'road') {
      for (const a of list) box(g, a.x - 2, a.y - 2, a.w + 4, a.h + 4, 12, rim);
      for (const a of list) box(g, a.x, a.y, a.w, a.h, 10, path);
      for (const a of list) {
        g.fillStyle = bare || white ? 'rgba(60,75,90,0.25)' : 'rgba(140,110,60,0.22)';
        for (let i = 0; i < (a.w * a.h) / 1500; i++) {
          const x = a.x + noise(i, a.x + a.y) * (a.w - 12) + 6;
          const y = a.y + noise(a.y + a.w, i) * (a.h - 12) + 6;
          g.fillRect(x, y, 3, 2);
        }
      }
    }
    if (kind === 'cloud') drawClouds(g, list);
    for (const a of list) {
      if (kind === 'hill') {
        g.fillStyle = pal.hill;
        g.fillRect(a.x, a.y, a.w, a.h);
        g.fillStyle = pal.hillDark;
        for (let x = a.x; x < a.x + a.w; x += 46) {
          const n = noise(x, a.h);
          const top = a.y + a.h - 60 - n * 90;
          // 얇은 비탈과 굴 벽에서는 무늬가 밖으로 나가지 않게 한다
          if (top - 36 < a.y) continue;
          g.beginPath();
          g.arc(x + 23, top, 22 + n * 14, Math.PI, 0);
          g.fill();
        }
        // 절벽
        g.fillStyle = cliff;
        g.fillRect(a.x, a.y + a.h - 12, a.w, 14);
        g.fillStyle = crack;
        for (let x = a.x; x < a.x + a.w; x += 17)
          g.fillRect(x + noise(x, 1) * 8, a.y + a.h - 10 + noise(x, 2) * 5, 9, 3);
      } else if (kind === 'sand') {
        g.fillStyle = '#ecd8a4';
        g.fillRect(a.x, a.y, a.w, a.h);
        g.fillStyle = '#dcc48b';
        for (let i = 0; i < 120; i++)
          g.fillRect(a.x + noise(i, 7) * a.w, a.y + 4 + noise(7, i) * (a.h - 8), 2, 2);
      } else if (kind === 'sea') {
        g.fillStyle = '#4c9bbf';
        g.fillRect(a.x, a.y, a.w, a.h);
        g.fillStyle = '#5fadd0';
        g.fillRect(a.x, a.y, a.w, 26);
      } else if (kind === 'sky') drawSky(g, a);
      else if (kind === 'rainbow') drawRainbow(g, a);
      else if (kind === 'stone') drawStone(g, a);
      else if (kind === 'pier') drawPier(g, a);
    }
  }
  if (def.theme === 'mist') {
    g.fillStyle = MIST_TINT;
    g.fillRect(view.x, view.y, view.w, view.h);
  }
  if (def.theme === 'night') {
    g.fillStyle = NIGHT_TINT;
    g.fillRect(view.x, view.y, view.w, view.h);
  }
}

function drawStone(g: Ctx, a: Rect) {
  g.fillStyle = '#bdb8ab';
  g.fillRect(a.x, a.y, a.w, a.h);
  g.strokeStyle = '#9b968a';
  g.lineWidth = 1.5;
  g.beginPath();
  for (let y = a.y; y < a.y + a.h; y += 14) {
    g.moveTo(a.x, y);
    g.lineTo(a.x + a.w, y);
    const off = Math.round((y - a.y) / 14) % 2 ? 11 : 0;
    for (let x = a.x + off; x < a.x + a.w; x += 22) {
      g.moveTo(x, y);
      g.lineTo(x, Math.min(a.y + a.h, y + 14));
    }
  }
  g.stroke();
}

function drawPier(g: Ctx, a: Rect) {
  g.fillStyle = '#7a5836';
  g.fillRect(a.x - 3, a.y, a.w + 6, a.h + 5);
  g.fillStyle = '#b98d58';
  g.fillRect(a.x, a.y, a.w, a.h);
  g.strokeStyle = '#96703f';
  g.lineWidth = 1.5;
  g.beginPath();
  for (let y = a.y + 11; y < a.y + a.h; y += 11) {
    g.moveTo(a.x, y);
    g.lineTo(a.x + a.w, y);
  }
  g.stroke();
}

/** 프레임마다: 바다의 파도와, 파도가 덮은 방파제·부두를 다시 그린다 */
export function drawWaves(g: Ctx, def: Terrain, view: Rect, now: number) {
  const seas = areasIn(def, ['sea'], view);
  if (seas.length === 0) return;
  for (const a of seas) drawSea(g, a, view, now);
  const wet = (a: Rect) => seas.some((s) => overlaps(a, s));
  for (const a of areasIn(def, ['stone'], view)) if (wet(a)) drawStone(g, a);
  for (const a of areasIn(def, ['pier'], view)) if (wet(a)) drawPier(g, a);
  for (const a of areasIn(def, ['rainbow'], view)) drawRainbow(g, a);
}

function drawSea(g: Ctx, a: Rect, view: Rect, now: number) {
  // 파도 거품
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 3;
  g.beginPath();
  const left = Math.max(a.x, view.x - 10);
  const right = Math.min(a.x + a.w, view.x + view.w + 10);
  for (let x = left; x <= right; x += 8) {
    const y = a.y + 2 + Math.sin(x / 26 + now / 900) * 3 + Math.sin(now / 1400) * 2;
    if (x === left) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.32)';
  g.lineWidth = 2;
  g.beginPath();
  for (let y = a.y + 34; y < a.y + a.h; y += 30)
    for (let x = Math.floor(left / 84) * 84; x < right; x += 84) {
      const px = x + noise(x, y) * 50 + Math.sin(now / 1100 + y) * 7;
      const py = y + noise(y, x) * 16;
      g.moveTo(px, py);
      g.quadraticCurveTo(px + 7, py - 4, px + 14, py);
      g.quadraticCurveTo(px + 21, py + 4, px + 28, py);
    }
  g.stroke();
}

// ── 소품 ────────────────────────────────────────────────────

export function drawProp(
  g: Ctx,
  p: RegionMap['props'][number],
  seasonId: string,
  now: number,
  wind: number,
) {
  const pal = paletteOf(seasonId);
  const { x, y } = p;
  const sway = Math.sin(now / 900 + x) * wind;
  switch (p.kind) {
    case 'tree': {
      shadow(g, x, y, 17);
      box(g, x - 4, y - 22, 8, 23, 3, '#7a5a3a');
      const bare = seasonId === 'season.winter';
      if (bare) {
        g.strokeStyle = '#7a5a3a';
        g.lineWidth = 3;
        g.beginPath();
        for (const [dx, dy] of [
          [-14, -40],
          [13, -42],
          [-4, -48],
        ] as const) {
          g.moveTo(x, y - 20);
          g.lineTo(x + dx + sway, y + dy);
        }
        g.stroke();
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.ellipse(x - 13 + sway, y - 41, 6, 3, 0, 0, 7);
        g.ellipse(x + 13 + sway, y - 43, 6, 3, 0, 0, 7);
        g.fill();
        return;
      }
      g.fillStyle = shade(pal.leaf, -22);
      g.beginPath();
      g.arc(x + sway, y - 32, 19, 0, 7);
      g.fill();
      g.fillStyle = pal.leaf;
      g.beginPath();
      g.arc(x - 8 + sway, y - 36, 12, 0, 7);
      g.arc(x + 8 + sway, y - 38, 12, 0, 7);
      g.arc(x + sway, y - 45, 11, 0, 7);
      g.fill();
      return;
    }
    case 'pine': {
      shadow(g, x, y, 14);
      box(g, x - 3, y - 12, 6, 13, 2, '#6d5135');
      for (let i = 0; i < 3; i++) {
        const w = 17 - i * 4;
        const by = y - 9 - i * 12;
        g.fillStyle = i % 2 ? shade(pal.pine, 12) : pal.pine;
        g.beginPath();
        g.moveTo(x - w, by);
        g.lineTo(x + w, by);
        g.lineTo(x + sway * (i + 1) * 0.5, by - 19);
        g.fill();
      }
      if (seasonId === 'season.winter') {
        g.fillStyle = '#fff';
        g.beginPath();
        g.moveTo(x - 5 + sway, y - 43);
        g.lineTo(x + 5 + sway, y - 43);
        g.lineTo(x + sway * 1.5, y - 52);
        g.fill();
      }
      return;
    }
    case 'bush':
      shadow(g, x, y, 12);
      g.fillStyle = pal.pine;
      g.beginPath();
      g.arc(x - 6, y - 6, 8, 0, 7);
      g.arc(x + 6, y - 6, 8, 0, 7);
      g.arc(x, y - 10, 8, 0, 7);
      g.fill();
      return;
    case 'flower':
      for (let i = 0; i < 5; i++) {
        const fx = x + (noise(x, i) - 0.5) * 26;
        const fy = y + (noise(i, y) - 0.5) * 16;
        g.fillStyle = pal.flower[i % pal.flower.length]!;
        g.beginPath();
        g.arc(fx, fy, 2.6, 0, 7);
        g.fill();
        g.fillStyle = '#e8a33a';
        g.fillRect(fx - 0.8, fy - 0.8, 1.6, 1.6);
      }
      return;
    case 'rock':
      shadow(g, x, y, 12);
      g.fillStyle = '#9d978a';
      g.beginPath();
      g.moveTo(x - 12, y);
      g.lineTo(x - 8, y - 11);
      g.lineTo(x + 3, y - 14);
      g.lineTo(x + 12, y - 4);
      g.lineTo(x + 10, y + 1);
      g.fill();
      g.fillStyle = '#b8b2a4';
      g.beginPath();
      g.moveTo(x - 8, y - 11);
      g.lineTo(x + 3, y - 14);
      g.lineTo(x + 1, y - 7);
      g.fill();
      return;
    case 'boat': {
      const by = y + Math.sin(now / 800 + x) * 2.5;
      g.save();
      g.translate(x, by);
      g.rotate(Math.sin(now / 1100 + x) * 0.04);
      g.fillStyle = '#8a5a34';
      g.beginPath();
      g.moveTo(-32, -8);
      g.lineTo(32, -8);
      g.quadraticCurveTo(24, 12, 12, 12);
      g.lineTo(-14, 12);
      g.quadraticCurveTo(-26, 12, -32, -8);
      g.fill();
      g.fillStyle = '#b57c4a';
      g.fillRect(-32, -10, 64, 5);
      g.fillStyle = '#6d5135';
      g.fillRect(-2, -46, 4, 38);
      g.fillStyle = '#f4ead2';
      g.beginPath();
      g.moveTo(3, -45);
      g.quadraticCurveTo(26, -28, 3, -14);
      g.fill();
      g.restore();
      return;
    }
    case 'well':
      shadow(g, x, y + 2, 17);
      box(g, x - 14, y - 12, 28, 15, 5, '#a59f92');
      g.fillStyle = '#2f5f78';
      g.beginPath();
      g.ellipse(x, y - 11, 10, 4, 0, 0, 7);
      g.fill();
      g.fillStyle = '#7a5a3a';
      g.fillRect(x - 15, y - 36, 3, 28);
      g.fillRect(x + 12, y - 36, 3, 28);
      g.fillStyle = '#a5552f';
      g.beginPath();
      g.moveTo(x - 20, y - 34);
      g.lineTo(x + 20, y - 34);
      g.lineTo(x, y - 48);
      g.fill();
      return;
    case 'lamp':
      shadow(g, x, y, 6);
      g.fillStyle = '#5b4632';
      g.fillRect(x - 1.5, y - 38, 3, 38);
      box(g, x - 6, y - 48, 12, 13, 3, '#c9483a');
      g.fillStyle = '#ffe7a3';
      g.fillRect(x - 3.5, y - 45, 7, 7);
      return;
    case 'reed':
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const dx = (i - 2.5) * 4.5;
        const tall = 24 + noise(x + i, y) * 16;
        const top = dx * 1.3 + sway * 2.2;
        g.strokeStyle = i % 2 ? '#9a9a58' : '#83874c';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x + dx, y);
        g.quadraticCurveTo(x + dx, y - tall * 0.6, x + top, y - tall);
        g.stroke();
        if (i % 2 === 0) continue;
        g.strokeStyle = '#8f6a43';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(x + top, y - tall);
        g.lineTo(x + top + sway * 0.5, y - tall - 7);
        g.stroke();
      }
      return;
    case 'silver':
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const dx = (i - 2.5) * 4;
        const tall = 24 + noise(x + i, y) * 14;
        const top = dx * 1.5 + sway * 3 + 4;
        g.strokeStyle = i % 2 ? '#7f9384' : '#93a694';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x + dx, y);
        g.quadraticCurveTo(x + dx, y - tall * 0.6, x + top, y - tall);
        g.stroke();
        // 바람에 눕는 흰 이삭
        g.strokeStyle = i % 2 ? '#e8edf2' : '#cfd9e4';
        g.lineWidth = 3.4;
        g.beginPath();
        g.moveTo(x + top, y - tall);
        g.quadraticCurveTo(x + top + 3, y - tall - 6, x + top + 7 + sway, y - tall - 7);
        g.stroke();
      }
      return;
    case 'moonbell':
      for (let i = 0; i < 3; i++) {
        const fx = x + (i - 1) * 9;
        const fy = y - 11 - noise(x, i) * 8 + Math.sin(now / 900 + x + i) * 0.6;
        g.strokeStyle = '#5d7f63';
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(x + (i - 1) * 4, y);
        g.lineTo(fx, fy);
        g.stroke();
        g.fillStyle = '#f6efa6';
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2 + 0.4;
          g.beginPath();
          g.arc(fx + Math.cos(a) * 2.8, fy + Math.sin(a) * 2.8, 2.7, 0, 7);
          g.fill();
        }
        g.fillStyle = '#fffdf0';
        g.beginPath();
        g.arc(fx, fy, 1.8, 0, 7);
        g.fill();
      }
      return;
    case 'moon': {
      // 우물에 뜬 달. 물결에 흔들린다
      for (const [r, a] of [
        [66, 0.12],
        [52, 0.2],
        [40, 0.92],
      ] as const) {
        g.fillStyle = `rgba(250,244,200,${a})`;
        g.beginPath();
        g.ellipse(x + Math.sin(now / 1500) * 2, y, r, r * 0.78, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = 'rgba(214,204,150,0.6)';
      for (const [dx, dy, r] of [
        [-14, -8, 7],
        [12, 6, 9],
        [6, -16, 4],
      ] as const) {
        g.beginPath();
        g.ellipse(x + dx, y + dy, r, r * 0.7, 0, 0, 7);
        g.fill();
      }
      g.strokeStyle = 'rgba(120,170,200,0.55)';
      g.lineWidth = 2;
      g.beginPath();
      for (let i = -1; i <= 1; i++) {
        const w = 24 + 8 * Math.sin(now / 800 + i * 2);
        g.moveTo(x - w, y + i * 17 + 4);
        g.lineTo(x + w * 0.6, y + i * 17 + 4);
      }
      g.stroke();
      return;
    }
    case 'shell':
      for (let i = 0; i < 3; i++) {
        const sx = x + (noise(x, i) - 0.5) * 30;
        const sy = y + (noise(i, y) - 0.5) * 16;
        g.fillStyle = i === 1 ? '#e9c7b8' : '#f3ead6';
        g.beginPath();
        g.arc(sx, sy, 4.4, Math.PI, 0);
        g.lineTo(sx, sy + 3.4);
        g.fill();
        g.strokeStyle = 'rgba(120,90,70,0.5)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(sx, sy + 3);
        g.lineTo(sx, sy - 4);
        g.stroke();
      }
      return;
    case 'pagoda': {
      shadow(g, x, y + 1, 17);
      const tiers = 3 + Math.floor(noise(x, y) * 3);
      let ty = y;
      for (let i = 0; i < tiers; i++) {
        const w = 32 - i * (22 / tiers);
        const h = 11 - i;
        box(g, x - w / 2 + (noise(x, i) - 0.5) * 4, ty - h, w, h, 4, i % 2 ? '#a29f95' : '#8d8a80');
        ty -= h - 1;
      }
      g.fillStyle = 'rgba(94,128,84,0.75)';
      g.beginPath();
      g.ellipse(x - 7, y - 4, 7, 3, 0, 0, 7);
      g.fill();
      return;
    }
    case 'tent': {
      // 막대에 거적을 걸친 천막
      shadow(g, x, y + 2, 32);
      g.fillStyle = noise(x, y) > 0.5 ? '#a98755' : '#98794d';
      g.beginPath();
      g.moveTo(x, y - 46);
      g.lineTo(x + 32, y + 4);
      g.lineTo(x - 32, y + 4);
      g.fill();
      g.fillStyle = '#4a3823';
      g.beginPath();
      g.moveTo(x, y - 30);
      g.lineTo(x + 11, y + 4);
      g.lineTo(x - 11, y + 4);
      g.fill();
      g.strokeStyle = '#6b4f2e';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x - 6, y - 54);
      g.lineTo(x + 32, y + 4);
      g.moveTo(x + 6, y - 54);
      g.lineTo(x - 32, y + 4);
      g.stroke();
      return;
    }
    case 'stake':
      // 끝을 깎아 박은 통나무 셋
      shadow(g, x, y + 2, 16);
      for (const dx of [-10, 0, 10]) {
        g.fillStyle = dx ? '#7d5a35' : '#8f6a40';
        g.beginPath();
        g.moveTo(x + dx - 5, y + 3);
        g.lineTo(x + dx - 5, y - 30);
        g.lineTo(x + dx, y - 40);
        g.lineTo(x + dx + 5, y - 30);
        g.lineTo(x + dx + 5, y + 3);
        g.fill();
      }
      g.fillStyle = '#5a3f22';
      g.fillRect(x - 16, y - 20, 32, 4);
      return;
    case 'crate':
      shadow(g, x, y + 2, 13);
      box(g, x - 11, y - 17, 22, 19, 3, '#b98a50');
      g.strokeStyle = '#7d5a30';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - 9, y - 15);
      g.lineTo(x + 9, y);
      g.moveTo(x + 9, y - 15);
      g.lineTo(x - 9, y);
      g.stroke();
      return;
    case 'icefall': {
      // 비탈에서 흘러내리다 그대로 얼어붙은 폭포
      for (let i = 0; i < 9; i++) {
        const fx = x - 60 + i * 15;
        const long = 78 + noise(x + i, y) * 34;
        const ice = g.createLinearGradient(0, y - 104, 0, y - 104 + long);
        ice.addColorStop(0, '#dff3fb');
        ice.addColorStop(0.6, i % 2 ? '#9fd3ea' : '#b9e2f2');
        ice.addColorStop(1, '#eefaff');
        g.fillStyle = ice;
        g.beginPath();
        g.moveTo(fx - 10, y - 104);
        g.lineTo(fx + 10, y - 104);
        g.lineTo(fx + 5, y - 104 + long * 0.7);
        g.lineTo(fx, y - 104 + long);
        g.lineTo(fx - 6, y - 104 + long * 0.66);
        g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.beginPath();
      for (let i = 0; i < 7; i++) g.ellipse(x - 60 + i * 20, y + 2, 18, 9, 0, 0, 7);
      g.fill();
      return;
    }
    case 'spike': {
      shadow(g, x, y, 13);
      for (const [dx, w, h, color] of [
        [-8, 5, 17, '#56636f'],
        [8, 5, 21, '#4d5965'],
        [0, 8, 34, '#66747f'],
      ] as const) {
        const tall = h * (0.8 + noise(x, y + dx) * 0.4);
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x + dx - w, y);
        g.quadraticCurveTo(x + dx - 1, y - tall * 0.5, x + dx, y - tall);
        g.quadraticCurveTo(x + dx + 1, y - tall * 0.5, x + dx + w, y);
        g.fill();
      }
      return;
    }
    case 'beam':
      shadow(g, x - 30, y, 7);
      shadow(g, x + 30, y, 7);
      g.fillStyle = '#6b4c30';
      g.fillRect(x - 34, y - 62, 8, 62);
      g.fillRect(x + 26, y - 62, 8, 62);
      g.fillStyle = '#8a6540';
      g.fillRect(x - 32, y - 62, 3, 62);
      g.fillRect(x + 28, y - 62, 3, 62);
      box(g, x - 42, y - 70, 84, 11, 3, '#7d5a38');
      return;
    case 'crystal': {
      shadow(g, x, y, 11);
      const hue = noise(x, y) > 0.5 ? ['#7fd6e8', '#c5f3fa'] : ['#b6a0ee', '#e4d8ff'];
      for (const [dx, w, h] of [
        [-7, 5, 15],
        [7, 5, 18],
        [0, 6, 26],
      ] as const) {
        g.fillStyle = hue[0]!;
        g.beginPath();
        g.moveTo(x + dx - w, y);
        g.lineTo(x + dx - w + 1, y - h + 6);
        g.lineTo(x + dx, y - h);
        g.lineTo(x + dx + w - 1, y - h + 6);
        g.lineTo(x + dx + w, y);
        g.fill();
        g.fillStyle = hue[1]!;
        g.beginPath();
        g.moveTo(x + dx - w + 2, y - 1);
        g.lineTo(x + dx - w + 2.5, y - h + 7);
        g.lineTo(x + dx, y - h + 2);
        g.lineTo(x + dx, y - 1);
        g.fill();
      }
      return;
    }
  }
}

// ── 건물 ────────────────────────────────────────────────────

export interface PlaceLook {
  locked: boolean;
  /** 저녁이면 창에 불이 켜진다 */
  lit: boolean;
  /** 내 가게면 진열한 물건 */
  goods?: readonly string[];
  mine?: boolean;
  /** 밭: 심은 작물 */
  plots?: { total: number; crops: readonly PlotLook[] };
  /** 동료 마당 */
  yard?: { level: number; pets: readonly { emoji: string; glow: string | null }[] };
  /** 명장 마루: 붙은 시험의 수. 그만큼 등이 켜진다 */
  passed?: number;
  /** 망루: 그믐까지 남은 날. 멀었으면 null */
  night?: number | null;
  /** 장날 무대에 걸린 등의 수 */
  fair?: number;
  /** 큰장 터 */
  work?: WorkLook;
}
export interface PlotLook {
  emoji: string;
  /** 0(방금 심음)~1(다 자람) */
  growth: number;
  /** 반짝이는 싹이면 그 등급 빛깔(M8-07a) */
  glow?: string;
}

function wall(g: Ctx, r: Rect, top: number, color = '#f0e2c2') {
  box(g, r.x + 5, r.y + top, r.w - 10, r.h - top, 3, color);
  g.fillStyle = '#a58a63';
  g.fillRect(r.x + 5, r.y + r.h - 5, r.w - 10, 5);
  g.fillStyle = '#8d6b45';
  g.fillRect(r.x + 5, r.y + top, 4, r.h - top);
  g.fillRect(r.x + r.w - 9, r.y + top, 4, r.h - top);
}

/** 기와·초가 지붕: 처마가 살짝 들린다 */
function roof(g: Ctx, r: Rect, h: number, color: string, snow: boolean) {
  const { x, y, w } = r;
  g.fillStyle = shade(color, -35);
  g.beginPath();
  g.moveTo(x - 5, y + h + 3);
  g.quadraticCurveTo(x + w / 2, y + h - 6, x + w + 5, y + h + 3);
  g.lineTo(x + w - 13, y + 2);
  g.lineTo(x + 13, y + 2);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - 4, y + h - 2);
  g.quadraticCurveTo(x + w / 2, y + h - 11, x + w + 4, y + h - 2);
  g.lineTo(x + w - 14, y);
  g.lineTo(x + 14, y);
  g.fill();
  g.strokeStyle = shade(color, -22);
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    g.moveTo(x + 14 + (w - 28) * t, y + 1);
    g.lineTo(x - 4 + (w + 8) * t, y + h - 6);
  }
  g.stroke();
  box(g, x + 11, y - 3, w - 22, 6, 3, shade(color, 22));
  if (snow) {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.moveTo(x + 2, y + h * 0.62);
    g.quadraticCurveTo(x + w / 2, y + h * 0.42, x + w - 2, y + h * 0.62);
    g.lineTo(x + w - 13, y - 3);
    g.lineTo(x + 13, y - 3);
    g.fill();
  }
}

function door(g: Ctx, x: number, bottom: number, w = 18, h = 27) {
  box(g, x - w / 2 - 2, bottom - h - 2, w + 4, h + 2, 3, '#6d4f31');
  box(g, x - w / 2, bottom - h, w, h, 2, '#d9b77f');
  g.strokeStyle = '#8d6b45';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(x, bottom - h);
  g.lineTo(x, bottom);
  g.moveTo(x - w / 2, bottom - h / 2);
  g.lineTo(x + w / 2, bottom - h / 2);
  g.stroke();
}

function windowPane(g: Ctx, x: number, y: number, lit: boolean) {
  box(g, x - 8, y - 7, 16, 14, 2, '#6d4f31');
  g.fillStyle = lit ? '#ffd978' : '#cfe3e8';
  g.fillRect(x - 6, y - 5, 12, 10);
  g.fillStyle = '#6d4f31';
  g.fillRect(x - 0.7, y - 5, 1.4, 10);
}

function awning(g: Ctx, x: number, y: number, w: number, h: number, color: string) {
  const n = Math.max(4, Math.round(w / 14));
  const s = w / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? '#fff6e3' : color;
    g.beginPath();
    g.moveTo(x + i * s, y);
    g.lineTo(x + (i + 1) * s, y);
    g.lineTo(x + (i + 1) * s, y + h);
    g.arc(x + (i + 0.5) * s, y + h, s / 2, 0, Math.PI);
    g.fill();
  }
}

/** 밑천을 댄 이웃 가게(M9-30f): 꽃 화분 → 등 → 금 간판 */
export function drawBacked(g: Ctx, a: Place['art'], stage: number, now: number) {
  const bottom = a.y + a.h;
  for (const [i, x] of [a.x + 3, a.x + a.w - 3].entries()) {
    box(g, x - 6, bottom - 6, 12, 9, 2, '#a8623a');
    for (const [k, c] of ['#e8574a', '#f6d33c', '#f7b7c6'].entries()) {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x - 5 + k * 5, bottom - 10 - ((k + i) % 2) * 3, 3.2, 0, 7);
      g.fill();
    }
  }
  if (stage >= 2) {
    const y = a.y + a.h * 0.42;
    const n = Math.max(3, Math.round(a.w / 24));
    for (let i = 0; i < n; i++) {
      const x = a.x + 6 + (i * (a.w - 12)) / (n - 1);
      const dy = Math.sin(now / 480 + i) * 1.2;
      g.fillStyle = 'rgba(255,205,100,0.35)';
      g.beginPath();
      g.arc(x, y + 6 + dy, 9, 0, 7);
      g.fill();
      g.fillStyle = i % 2 ? '#f2b441' : '#e8574a';
      g.beginPath();
      g.ellipse(x, y + 6 + dy, 4.5, 6, 0, 0, 7);
      g.fill();
    }
  }
  if (stage >= 3) {
    const cx = a.x + a.w / 2;
    box(g, cx - 19, a.y - 13, 38, 15, 3, '#8a5a1f');
    box(g, cx - 16, a.y - 10, 32, 9, 2, '#f7d254');
    const k = (now / 1400) % 2;
    if (k < 1) {
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(cx - 16 + k * 28, a.y - 10, 4, 9);
    }
  }
}

export function drawPlace(g: Ctx, place: Place, look: PlaceLook, seasonId: string, now: number) {
  const a = place.art;
  const color = a.color ?? '#8a6a4a';
  const snow = seasonId === 'season.winter';
  const bottom = a.y + a.h;
  const cx = a.x + a.w / 2;
  const doorX = Math.max(a.x + 20, Math.min(a.x + a.w - 20, place.at[0]));
  const ground = () => {
    g.fillStyle = 'rgba(60,50,20,0.2)';
    g.beginPath();
    g.ellipse(cx, bottom, a.w / 2 + 5, 9, 0, 0, 7);
    g.fill();
  };
  switch (a.kind) {
    case 'house':
    case 'hall':
    case 'shop':
    case 'bank': {
      ground();
      const rh = a.h * (a.kind === 'hall' ? 0.4 : 0.46);
      wall(g, a, rh - 6, a.kind === 'bank' ? '#e6e9e6' : '#f0e2c2');
      if (a.kind === 'hall') {
        // 두 겹 지붕
        roof(g, { x: a.x + 18, y: a.y - 16, w: a.w - 36, h: 0 }, 22, color, snow);
      }
      roof(g, a, rh, color, snow);
      door(g, doorX, bottom, a.kind === 'hall' ? 26 : 19, a.kind === 'hall' ? 32 : 28);
      const wy = a.y + rh + (a.h - rh) * 0.45;
      for (const wx of [a.x + 21, a.x + a.w - 21])
        if (Math.abs(wx - doorX) > 20) windowPane(g, wx, wy, look.lit && !look.locked);
      if (a.kind === 'bank') {
        g.fillStyle = '#c9cec9';
        for (const px of [a.x + 9, a.x + 34, a.x + a.w - 40, a.x + a.w - 15])
          g.fillRect(px, a.y + rh - 4, 6, a.h - rh + 2);
      }
      if (a.kind === 'shop') {
        awning(g, a.x + 2, a.y + rh - 6, a.w - 4, 8, color);
        if (look.goods && look.goods.length > 0) {
          box(g, a.x + 6, bottom - 9, a.w - 12, 11, 2, '#a9794a');
          look.goods
            .slice(0, 5)
            .forEach((e, i, list) =>
              emoji(
                g,
                e,
                a.x + 18 + (i * (a.w - 36)) / Math.max(1, list.length - 1),
                bottom - 12,
                14,
              ),
            );
        }
      }
      if (look.mine) {
        g.fillStyle = '#6d4f31';
        g.fillRect(a.x + a.w - 6, a.y - 22, 2.5, 34);
        g.fillStyle = '#d64545';
        const f = Math.sin(now / 300) * 2;
        g.beginPath();
        g.moveTo(a.x + a.w - 4, a.y - 22);
        g.quadraticCurveTo(a.x + a.w + 6, a.y - 24 + f, a.x + a.w + 16, a.y - 18 + f);
        g.lineTo(a.x + a.w - 4, a.y - 9);
        g.fill();
      }
      break;
    }
    case 'wagon': {
      ground();
      // 채를 땅에 내려놓은 두 바퀴 수레와 보따리 셋
      const deck = bottom - 20;
      g.strokeStyle = '#7d5128';
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(a.x + 14, deck + 5);
      g.lineTo(a.x - 9, bottom - 1);
      g.stroke();
      place.scene.shelf.slice(0, 3).forEach((e, i) => {
        const x = a.x + 16 + [0, 24, 12][i]!;
        const y = deck - [10, 10, 25][i]!;
        box(g, x, y, 23, 16, 5, ['#c94f4f', '#4b6a8a', '#3f8f6f'][i]!);
        emoji(g, e, x + 11.5, y + 12, 10);
      });
      box(g, a.x + 8, deck, a.w - 8, 9, 3, '#a9743f');
      for (const [r, tone] of [
        [12, '#5b3a1c'],
        [8.5, '#c99a5b'],
        [3, '#5b3a1c'],
      ] as const) {
        g.fillStyle = tone;
        g.beginPath();
        g.arc(a.x + a.w / 2 + 5, bottom - 9, r, 0, 7);
        g.fill();
      }
      break;
    }
    case 'stall':
    case 'cart': {
      ground();
      if (a.kind === 'cart') {
        for (const wx of [a.x + 16, a.x + a.w - 16]) {
          g.fillStyle = '#5b4632';
          g.beginPath();
          g.arc(wx, bottom - 4, 9, 0, 7);
          g.fill();
          g.fillStyle = '#b58a55';
          g.beginPath();
          g.arc(wx, bottom - 4, 4, 0, 7);
          g.fill();
        }
      }
      g.fillStyle = '#7a5a3a';
      g.fillRect(a.x + 4, a.y + 12, 4, a.h - 12);
      g.fillRect(a.x + a.w - 8, a.y + 12, 4, a.h - 12);
      box(g, a.x + 2, bottom - 23, a.w - 4, a.kind === 'cart' ? 14 : 22, 3, '#b58352');
      g.fillStyle = '#d6a873';
      g.fillRect(a.x, bottom - 26, a.w, 6);
      place.scene.shelf
        .slice(0, 4)
        .forEach((e, i, list) =>
          emoji(g, e, a.x + 16 + (i * (a.w - 32)) / Math.max(1, list.length - 1), bottom - 30, 15),
        );
      box(g, a.x - 5, a.y, a.w + 10, 15, 4, shade(color, -20));
      awning(g, a.x - 5, a.y + 11, a.w + 10, 6, color);
      break;
    }
    case 'board': {
      ground();
      g.fillStyle = '#6d4f31';
      g.fillRect(a.x + 5, a.y + 6, 5, a.h - 6);
      g.fillRect(a.x + a.w - 10, a.y + 6, 5, a.h - 6);
      box(g, a.x, a.y + 4, a.w, a.h - 18, 3, '#a9794a');
      box(g, a.x - 4, a.y - 3, a.w + 8, 9, 4, '#7a5a3a');
      const notes = ['#fff8e1', '#ffe9ec', '#e6f4ff'];
      for (let i = 0; i < 3; i++) {
        g.save();
        g.translate(a.x + 11 + i * ((a.w - 22) / 2), a.y + 19);
        g.rotate((noise(i, 3) - 0.5) * 0.3);
        g.fillStyle = notes[i]!;
        g.fillRect(-6, -8, 12, 16);
        g.fillStyle = '#b9a98a';
        g.fillRect(-4, -4, 8, 1.5);
        g.fillRect(-4, 0, 8, 1.5);
        g.fillStyle = '#d64545';
        g.fillRect(-1, -8, 2.5, 2.5);
        g.restore();
      }
      break;
    }
    case 'gate': {
      // 장승 둘과 길 안내판
      for (const [px, c] of [
        [a.x + 7, '#a86b3c'],
        [a.x + a.w - 7, '#96603a'],
      ] as const) {
        shadow(g, px, bottom - 4, 9);
        box(g, px - 6, a.y + 10, 12, a.h - 14, 4, c);
        box(g, px - 9, a.y + 5, 18, 7, 3, '#4a3b2a');
        g.fillStyle = '#fff';
        g.fillRect(px - 4, a.y + 19, 3, 4);
        g.fillRect(px + 1.5, a.y + 19, 3, 4);
        g.fillStyle = '#5b2f20';
        g.fillRect(px - 4, a.y + 30, 8, 3);
      }
      break;
    }
    case 'cave': {
      g.fillStyle = '#8f8777';
      g.beginPath();
      g.moveTo(a.x - 8, bottom);
      g.lineTo(a.x + 2, a.y + 16);
      g.lineTo(a.x + a.w * 0.35, a.y - 6);
      g.lineTo(a.x + a.w * 0.75, a.y);
      g.lineTo(a.x + a.w + 2, a.y + 22);
      g.lineTo(a.x + a.w + 8, bottom);
      g.fill();
      g.fillStyle = '#a69e8d';
      g.beginPath();
      g.moveTo(a.x + 2, a.y + 16);
      g.lineTo(a.x + a.w * 0.35, a.y - 6);
      g.lineTo(a.x + a.w * 0.5, a.y + 14);
      g.lineTo(a.x + a.w * 0.2, a.y + 26);
      g.fill();
      const w = a.w * 0.5;
      g.fillStyle = '#2b2520';
      g.beginPath();
      g.moveTo(cx - w / 2, bottom);
      g.lineTo(cx - w / 2, a.y + a.h * 0.52);
      g.arc(cx, a.y + a.h * 0.52, w / 2, Math.PI, 0);
      g.lineTo(cx + w / 2, bottom);
      g.fill();
      g.fillStyle = '#9a7146';
      g.fillRect(cx - w / 2 - 4, a.y + a.h * 0.42, 7, a.h * 0.58);
      g.fillRect(cx + w / 2 - 3, a.y + a.h * 0.42, 7, a.h * 0.58);
      g.fillRect(cx - w / 2 - 8, a.y + a.h * 0.36, w + 16, 7);
      if (look.locked) {
        g.strokeStyle = '#c99a5e';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(cx - w / 2, a.y + a.h * 0.58);
        g.lineTo(cx + w / 2, bottom - 6);
        g.moveTo(cx + w / 2, a.y + a.h * 0.58);
        g.lineTo(cx - w / 2, bottom - 6);
        g.stroke();
      } else emoji(g, '🏮', cx + w / 2 + 1, a.y + a.h * 0.62, 13);
      break;
    }
    case 'stage': {
      // 장날이 다가오면 등이 하나씩 걸리고, 그날은 모두 켜진다
      const lit = look.fair ?? 0;
      const party = lit >= 10;
      ground();
      box(g, a.x, bottom - 24, a.w, 24, 3, '#a87443');
      box(g, a.x - 3, bottom - 28, a.w + 6, 8, 3, '#cf9a5e');
      g.fillStyle = '#8a4a3a';
      g.fillRect(a.x + 3, a.y, 5, a.h - 26);
      g.fillRect(a.x + a.w - 8, a.y, 5, a.h - 26);
      g.fillStyle = party ? '#d8452b' : '#b98a68';
      g.beginPath();
      g.moveTo(a.x - 6, a.y + 8);
      g.quadraticCurveTo(cx, a.y - 16, a.x + a.w + 6, a.y + 8);
      g.lineTo(a.x + a.w + 6, a.y + 14);
      g.quadraticCurveTo(cx, a.y - 4, a.x - 6, a.y + 14);
      g.fill();
      if (party) emoji(g, '🥁', cx, bottom - 38, 20);
      for (let i = 0; i < lit; i++) {
        const row = i < 5 ? 0 : 1;
        const x = a.x + 11 + (i % 5) * 16;
        const y = a.y + 17 + row * 13 + (party ? Math.sin(now / 300 + i) * 1.5 : 0);
        g.fillStyle = party ? '#ffcf4a' : '#e8894a';
        g.beginPath();
        g.ellipse(x, y, 5, 6, 0, 0, 7);
        g.fill();
      }
      break;
    }
    case 'waystone': {
      // 이끼 낀 선돌에 길 그림이 새겨져 있다
      shadow(g, cx, bottom - 2, 20);
      g.fillStyle = '#7f8b88';
      g.beginPath();
      g.moveTo(a.x + 3, bottom);
      g.lineTo(a.x + 6, a.y + 12);
      g.quadraticCurveTo(cx, a.y - 8, a.x + a.w - 6, a.y + 12);
      g.lineTo(a.x + a.w - 3, bottom);
      g.fill();
      g.fillStyle = '#9aa6a2';
      g.beginPath();
      g.moveTo(a.x + 7, bottom - 3);
      g.lineTo(a.x + 10, a.y + 13);
      g.quadraticCurveTo(cx - 2, a.y - 2, a.x + a.w - 11, a.y + 12);
      g.lineTo(a.x + a.w - 9, bottom - 3);
      g.fill();
      g.strokeStyle = '#ffe08a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx, bottom - 9);
      g.lineTo(cx, a.y + 13);
      g.moveTo(cx - 7, a.y + 20);
      g.lineTo(cx, a.y + 12);
      g.lineTo(cx + 7, a.y + 20);
      g.stroke();
      g.fillStyle = '#6f9a58';
      g.beginPath();
      g.ellipse(cx - 9, bottom - 2, 9, 4, 0, 0, 7);
      g.ellipse(cx + 10, bottom - 1, 7, 3, 0, 0, 7);
      g.fill();
      break;
    }
    case 'trail': {
      for (const dx of [-34, 34]) {
        shadow(g, cx + dx, bottom - 2, 14);
        g.fillStyle = shade(paletteOf(seasonId).pine, -10);
        for (let i = 0; i < 3; i++) {
          const w = 20 - i * 5;
          g.beginPath();
          g.moveTo(cx + dx - w, bottom - 6 - i * 14);
          g.lineTo(cx + dx + w, bottom - 6 - i * 14);
          g.lineTo(cx + dx, bottom - 30 - i * 14);
          g.fill();
        }
      }
      g.fillStyle = 'rgba(30,40,25,0.55)';
      g.beginPath();
      g.ellipse(cx, a.y + 14, 20, 16, 0, 0, 7);
      g.fill();
      break;
    }
    case 'pile': {
      ground();
      if (place.scene.shelf[0] === '🪵') {
        for (let row = 0; row < 3; row++)
          for (let i = 0; i < 5 - row; i++) {
            const px = a.x + 10 + row * 8 + i * ((a.w - 20) / 4.4);
            const py = bottom - 8 - row * 13;
            g.fillStyle = '#7a5a3a';
            g.beginPath();
            g.arc(px, py, 8, 0, 7);
            g.fill();
            g.fillStyle = '#d6b07a';
            g.beginPath();
            g.arc(px, py, 5.5, 0, 7);
            g.fill();
            g.strokeStyle = '#a9794a';
            g.lineWidth = 1;
            g.beginPath();
            g.arc(px, py, 2.5, 0, 7);
            g.stroke();
          }
      } else {
        const crate = (px: number, py: number, s: number) => {
          box(g, px, py, s, s, 2, '#b98a55');
          g.strokeStyle = '#8d6b45';
          g.lineWidth = 2;
          g.strokeRect(px + 2, py + 2, s - 4, s - 4);
          g.beginPath();
          g.moveTo(px + 2, py + 2);
          g.lineTo(px + s - 2, py + s - 2);
          g.stroke();
        };
        crate(a.x, bottom - 23, 23);
        crate(a.x + 24, bottom - 23, 23);
        crate(a.x + 48, bottom - 20, 20);
        crate(a.x + 12, bottom - 46, 23);
      }
      break;
    }
    case 'farm':
      drawFarm(g, a, look, seasonId, now);
      break;
    case 'lot':
      drawGrand(g, place.art, look.work ?? 'none', now);
      return;
    case 'ridge': {
      // 눈보라 능선: 뾰족한 봉우리와 비스듬히 오르는 길, 꼭대기에서 날리는 눈
      const k = a.h / 114;
      const face = (c: string, ...p: number[]) => {
        g.fillStyle = c;
        g.beginPath();
        for (let i = 0; i < p.length; i += 2) g.lineTo(cx + p[i]!, bottom + p[i + 1]! * k);
        g.fill();
      };
      face('#8ea9cc', -29, 2, -17, -44, -9, -62, 1, -112, 10, -72, 19, -48, 29, 2);
      face('#dfeaf6', -29, 2, -17, -44, -9, -62, 1, -112, 3, -70, -3, -40, 2, 2);
      face('#ffffff', -13, -53, -9, -62, 1, -112, 10, -72, 14, -61, 7, -66, 2, -56, -5, -64);
      g.strokeStyle = '#f7fbff';
      g.lineWidth = 5;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      for (const [x, y] of [
        [0, 1],
        [13, -14],
        [-12, -30],
        [9, -46],
        [-3, -58],
      ] as const)
        g.lineTo(cx + x, bottom + y * k);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 1.8;
      g.beginPath();
      for (let i = 0; i < 4; i++) {
        const q = (now / 1500 + i / 4) % 1;
        const y = bottom - 106 * k + i * 6 + Math.sin(q * 6 + i) * 2;
        g.moveTo(cx + 4 + q * 26, y);
        g.lineTo(cx + 12 + q * 28, y - 2);
      }
      g.stroke();
      break;
    }
    case 'icecave': {
      // 얼음 동굴의 입: 푸른 얼음 바위, 캄캄한 속, 처마의 고드름
      const top = a.y;
      const face = (c: string, ...p: number[]) => {
        g.fillStyle = c;
        g.beginPath();
        for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
        g.fill();
      };
      const [l, r] = [a.x, a.x + a.w];
      face(
        '#8fc3dd',
        l - 7,
        bottom,
        l,
        top + 26,
        l + 15,
        top + 4,
        cx + 5,
        top - 8,
        r - 8,
        top + 9,
        r + 2,
        top + 32,
        r + 7,
        bottom,
      );
      face(
        '#bfe2f2',
        l - 7,
        bottom,
        l,
        top + 26,
        l + 15,
        top + 4,
        l + 21,
        top + 28,
        l + 10,
        bottom,
      );
      face(
        '#e8f6fd',
        l + 15,
        top + 4,
        cx + 5,
        top - 8,
        r - 8,
        top + 9,
        cx + 7,
        top + 17,
        l + 21,
        top + 28,
      );
      g.fillStyle = '#1f4274';
      g.beginPath();
      g.moveTo(cx - 20, bottom);
      g.lineTo(cx - 20, top + 40);
      g.arc(cx, top + 40, 20, Math.PI, 0);
      g.lineTo(cx + 20, bottom);
      g.fill();
      for (const [x, k] of [
        [-15, 9],
        [-8, 14],
        [9, 12],
        [15, 8],
      ] as const)
        face(
          '#e8f6fd',
          cx + x - 3.5,
          top + 25 + Math.abs(x) * 0.5,
          cx + x + 3.5,
          top + 25 + Math.abs(x) * 0.5,
          cx + x,
          top + 25 + k + Math.abs(x) * 0.5,
        );
      for (const [x, k] of [
        [l - 4, 1],
        [r + 3, 1.3],
      ] as const) {
        face('#74b6dd', x - 6 * k, bottom + 3, x, bottom - 20 * k, x + 6 * k, bottom + 3);
        face('#e8f6fd', x - 6 * k, bottom + 3, x, bottom - 20 * k, x - 1, bottom + 3);
      }
      break;
    }
    case 'ice': {
      // 언 강: 두꺼운 얼음과 눈 둑, 금과 낚시 구멍
      const pool = (dx: number, dy: number, k: number, c: string) => {
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(cx + dx, a.y + a.h / 2 + dy, (a.w / 2) * k, (a.h / 2) * k, 0, 0, 7);
        g.fill();
      };
      pool(0, 4, 1.06, '#8fa3b2');
      pool(0, 0, 1.06, '#f4f9fd');
      pool(0, 1, 0.94, '#7fb6d2');
      pool(0, -1, 0.92, '#bfe2f2');
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.beginPath();
      for (const [x, y, w] of [
        [-30, -12, 16],
        [-22, -7, 9],
        [14, -16, 13],
        [-12, 17, 15],
      ] as const) {
        g.moveTo(cx + x, a.y + a.h / 2 + y);
        g.lineTo(cx + x + w, a.y + a.h / 2 + y - 5);
      }
      g.stroke();
      // 둘레에 솟은 얼음 덩이
      for (const [x, y, k] of [
        [-49, 10, 0.8],
        [-42, -1, 1.2],
        [-31, -10, 0.9],
        [33, -11, 0.8],
        [43, -3, 1.3],
        [50, 9, 0.8],
      ] as const) {
        const [px, py] = [cx + x, a.y + 24 + y];
        for (const [c, l, r] of [
          ['#8fc3dd', 0, 7],
          ['#e8f6fd', -7, 0],
        ] as const) {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(px + l * k, py + 2);
          g.lineTo(px - k, py - 17 * k);
          g.lineTo(px + r * k, py + 3);
          g.fill();
        }
      }
      const [hx, hy] = [cx + 21, a.y + 38];
      g.fillStyle = '#f4f9fd';
      g.beginPath();
      g.ellipse(hx, hy, 12, 7, 0, 0, 7);
      g.fill();
      g.fillStyle = '#1f4058';
      g.beginPath();
      g.ellipse(hx, hy, 9, 4.8, 0, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(191,226,242,0.6)';
      g.beginPath();
      g.ellipse(hx - 2, hy - 1 + Math.sin(now / 500), 4, 1.2, 0, 0, 7);
      g.fill();
      break;
    }
    case 'skiff': {
      // 막둥이의 배: 모래에 걸친 배, 이불, 줄을 맨 기둥 둘. 줄에 걸린 것은 folk.ts가 그린다
      const y = bottom - 12;
      g.fillStyle = 'rgba(20,50,70,0.22)';
      g.beginPath();
      g.ellipse(cx, bottom - 1, a.w / 2 + 3, 9, 0, 0, Math.PI * 2);
      g.fill();
      for (const s of [-1, 1]) box(g, cx + s * 66 - 2.5, a.y, 5, a.h - 8, 2, '#7a5232');
      g.strokeStyle = '#fff6e0';
      g.lineWidth = 1.6;
      g.beginPath();
      for (const dy of [4, 29]) {
        g.moveTo(cx - 66, a.y + dy);
        g.quadraticCurveTo(cx, a.y + dy + 10, cx + 66, a.y + dy);
      }
      g.stroke();
      g.fillStyle = '#8a5f34';
      g.beginPath();
      g.moveTo(cx - 74, y - 14);
      g.quadraticCurveTo(cx, y + 3, cx + 74, y - 14);
      g.quadraticCurveTo(cx + 52, y + 13, cx, y + 13);
      g.quadraticCurveTo(cx - 52, y + 13, cx - 74, y - 14);
      g.fill();
      g.strokeStyle = '#6b4520';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx - 62, y - 4);
      g.quadraticCurveTo(cx, y + 10, cx + 62, y - 4);
      g.stroke();
      g.fillStyle = '#d98a9a';
      g.beginPath();
      g.moveTo(cx + 8, y - 1);
      g.quadraticCurveTo(cx + 12, y - 13, cx + 32, y - 13);
      g.quadraticCurveTo(cx + 52, y - 14, cx + 56, y - 6);
      g.quadraticCurveTo(cx + 32, y + 3, cx + 8, y - 1);
      g.fill();
      break;
    }
    case 'sled': {
      // 썰매 터: 눈 둔덕과 그 위에 비탈 쪽으로 걸친 썰매, 표지 깃대
      const mound = (dx: number, dy: number, rx: number, ry: number, c: string) => {
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(cx + dx, bottom + dy, rx, ry, 0, Math.PI, 0);
        g.fill();
      };
      mound(3, 2, a.w / 2 + 3, 46, '#c3d3e4');
      mound(-2, 1, a.w / 2, 44, '#f4f9fd');
      mound(-24, 2, 17, 17, '#ffffff');
      mound(27, 2, 15, 13, '#e3edf7');
      g.strokeStyle = '#b9cbdf';
      g.lineWidth = 2;
      g.lineCap = 'round';
      // 내려간 자국 두 줄
      g.beginPath();
      for (const s of [-5, 5]) {
        g.moveTo(cx + 10 + s, bottom - 28);
        g.quadraticCurveTo(cx + 13 + s, bottom - 12, cx + 6 + s, bottom + 1);
      }
      g.stroke();
      g.save();
      g.translate(cx + 7, bottom - 37);
      g.rotate(0.16);
      g.strokeStyle = '#7a4a26';
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(-20, 6);
      g.lineTo(18, 6);
      g.quadraticCurveTo(27, 5, 25, -4);
      g.moveTo(-12, 5);
      g.lineTo(-12, -2);
      g.moveTo(10, 5);
      g.lineTo(10, -2);
      g.stroke();
      box(g, -20, -5, 38, 5, 2, '#9a6330');
      box(g, -20, -8, 38, 5, 2, '#c98a4b');
      g.restore();
      // 깃대와 천
      g.strokeStyle = '#6b4630';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(a.x + 13, bottom - 6);
      g.lineTo(a.x + 13, a.y - 4);
      g.stroke();
      const wave = Math.sin(now / 300) * 2;
      g.fillStyle = '#3f6fa8';
      g.beginPath();
      g.moveTo(a.x + 14, a.y - 4);
      g.quadraticCurveTo(a.x + 25, a.y - 7 + wave, a.x + 36, a.y + 3 + wave);
      g.lineTo(a.x + 14, a.y + 11);
      g.fill();
      break;
    }
    case 'spa': {
      // 돌을 두른 탕에서 김이 오른다
      const [rx, ry, cy] = [a.w / 2 - 6, a.h * 0.3, bottom - a.h * 0.34];
      for (let i = 0; i < 14; i++) {
        const t = (i / 14) * Math.PI * 2;
        g.fillStyle = i % 2 ? '#8b949c' : '#76808a';
        g.beginPath();
        g.ellipse(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, 8, 6, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = '#6cc6cd';
      g.beginPath();
      g.ellipse(cx, cy, rx - 3, ry - 2, 0, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 4; i++) {
        const k = (now / 3200 + i / 4) % 1;
        g.globalAlpha = Math.sin(k * Math.PI);
        g.beginPath();
        g.arc(cx - 16 + i * 11, cy - 4 - k * 30, 5 + k * 5, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
      break;
    }
    case 'sky':
      break;
    case 'hearth': {
      ground();
      box(g, a.x, a.y + 18, a.w, a.h - 18, 4, '#b58a5c');
      box(g, a.x - 2, a.y + 14, a.w + 4, 8, 3, '#cda577');
      g.fillStyle = '#2a1a14';
      g.beginPath();
      g.arc(cx, bottom - 1, 10, Math.PI, 0);
      g.fill();
      g.fillStyle = '#f7a23b';
      g.beginPath();
      g.arc(cx, bottom - 1, 5 + Math.sin(now / 160), Math.PI, 0);
      g.fill();
      g.fillStyle = '#3a3a40';
      g.beginPath();
      g.ellipse(cx, a.y + 13, 16, 11, 0, 0, Math.PI);
      g.fill();
      g.fillStyle = '#54545c';
      g.beginPath();
      g.ellipse(cx, a.y + 13, 18, 5, 0, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 3; i++) {
        const p = (now / 1800 + i / 3) % 1;
        g.beginPath();
        g.arc(cx + Math.sin(now / 400 + i * 2) * 4, a.y + 6 - p * 22, 2.5 + p * 4, 0, 7);
        g.fill();
      }
      break;
    }
    case 'ferry':
      drawFerry(g, a, now);
      break;
    case 'masters': {
      // 벽 없는 마루. 처마의 여덟 등이 붙은 시험만큼 켜진다
      shadow(g, cx, bottom, a.w / 2 + 6);
      box(g, a.x, bottom - 14, a.w, 14, 3, '#b98a55');
      g.fillStyle = '#7a4a2a';
      for (let i = 0; i < 4; i++) g.fillRect(a.x + 6 + (i * (a.w - 17)) / 3, a.y + 16, 5, a.h - 28);
      g.fillStyle = shade(color, look.locked ? 20 : 0);
      g.beginPath();
      g.moveTo(a.x - 10, a.y + 20);
      g.quadraticCurveTo(a.x + 10, a.y + 10, a.x + 18, a.y - 8);
      g.lineTo(a.x + a.w - 18, a.y - 8);
      g.quadraticCurveTo(a.x + a.w - 10, a.y + 10, a.x + a.w + 10, a.y + 20);
      g.fill();
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i < (look.passed ?? 0) ? '#ffcf5a' : '#8d8478';
        g.beginPath();
        g.arc(a.x + 4 + (i * (a.w - 8)) / 7, a.y + 26, 4, 0, Math.PI * 2);
        g.fill();
      }
      emoji(g, '📜', cx, bottom - 22, 17);
      break;
    }
    case 'tower': {
      // 네 다리 망루. 그믐이 다가오면 깃발이 걸리고 그날은 횃불을 켠다
      const night = look.night ?? null;
      shadow(g, cx, bottom, a.w / 2 + 4);
      g.strokeStyle = '#6b4a2a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(a.x + 4, bottom);
      g.lineTo(a.x + 12, a.y + 40);
      g.moveTo(a.x + a.w - 4, bottom);
      g.lineTo(a.x + a.w - 12, a.y + 40);
      g.stroke();
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(a.x + 6, bottom - 6);
      g.lineTo(a.x + a.w - 11, a.y + 46);
      g.moveTo(a.x + a.w - 6, bottom - 6);
      g.lineTo(a.x + 11, a.y + 46);
      g.stroke();
      box(g, a.x + 3, a.y + 26, a.w - 6, 16, 3, '#a87443');
      g.fillStyle = '#6b4a2a';
      g.fillRect(a.x + 7, a.y + 6, 4, 22);
      g.fillRect(a.x + a.w - 11, a.y + 6, 4, 22);
      emoji(g, '🔔', cx, a.y + 20, 13);
      g.fillStyle = shade(color, look.locked ? 20 : 0);
      g.beginPath();
      g.moveTo(a.x - 3, a.y + 9);
      g.lineTo(cx, a.y - 12);
      g.lineTo(a.x + a.w + 3, a.y + 9);
      g.fill();
      if (night !== null) {
        g.fillStyle = night === 0 ? '#c8372d' : '#4a4f7a';
        g.beginPath();
        g.moveTo(cx, a.y - 26);
        g.lineTo(cx + 16, a.y - 21 + Math.sin(now / 300) * 1.6);
        g.lineTo(cx, a.y - 15);
        g.fill();
        g.fillStyle = '#6b4a2a';
        g.fillRect(cx - 1.5, a.y - 27, 3, 17);
      }
      if (night === 0) for (const x of [a.x - 6, a.x + a.w + 6]) emoji(g, '🔥', x, bottom - 10, 15);
      break;
    }
    case 'ring': {
      // 둥근 모래판과 금줄, 네 빛깔 깃발
      const cy = a.y + a.h * 0.58;
      for (const [k, color] of [
        [1, '#8c6a40'],
        [0.92, '#d3b27c'],
      ] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(cx, cy, (a.w / 2) * k, a.h * 0.42 * k, 0, 0, 7);
        g.fill();
      }
      g.strokeStyle = '#fbf3df';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(cx, cy, a.w * 0.34, a.h * 0.26, 0, 0, 7);
      g.stroke();
      ['#4b8fd0', '#c98a3a', '#6fae6a', '#e8c04a'].forEach((color, i) => {
        const x = a.x + 6 + ((a.w - 12) / 3) * i;
        const top = a.y + (i % 3 ? -6 : 4);
        g.fillStyle = '#7a5a36';
        g.fillRect(x - 1, top, 2, 24);
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x, top);
        g.lineTo(x + 12, top + 4 + Math.sin(now / 320 + i) * 1.6);
        g.lineTo(x, top + 9);
        g.fill();
      });
      break;
    }
    case 'yard':
      drawYard(g, a, look, seasonId, now);
      break;
    case 'spot': {
      if (place.window.type === 'dive') {
        // 태왁과 망사리
        g.fillStyle = '#e8893a';
        g.beginPath();
        g.arc(cx - 4, a.y + 14, 12, 0, 7);
        g.fill();
        g.fillStyle = '#f7c08a';
        g.beginPath();
        g.ellipse(cx - 8, a.y + 9, 4.5, 2.8, -0.5, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(122,96,54,0.85)';
        g.beginPath();
        g.ellipse(cx + 14, a.y + 20, 9, 8, 0, 0, 7);
        g.fill();
        g.strokeStyle = '#f2e3b8';
        g.lineWidth = 1.6;
        g.stroke();
        break;
      }
      // 앉은뱅이 걸상과 물통
      box(g, cx - 18, a.y + 30, 15, 8, 2, '#8d6b45');
      box(g, cx + 8, a.y + 27, 11, 12, 3, '#5f8fa8');
      g.strokeStyle = '#6d4f31';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx - 14, bottom - 4);
      g.lineTo(cx - 34, bottom + 18);
      g.stroke();
      g.fillStyle = '#e5484d';
      g.beginPath();
      g.arc(cx - 36, bottom + 24 + Math.sin(now / 500) * 2, 3.5, 0, 7);
      g.fill();
      break;
    }
    case 'lighthouse': {
      shadow(g, cx, bottom, a.w / 2 + 6);
      g.fillStyle = '#f6f1e6';
      g.beginPath();
      g.moveTo(a.x, bottom);
      g.lineTo(a.x + 6, a.y + 14);
      g.lineTo(a.x + a.w - 6, a.y + 14);
      g.lineTo(a.x + a.w, bottom);
      g.fill();
      g.fillStyle = color;
      g.fillRect(a.x + 4, a.y + 26, a.w - 8, 11);
      g.fillRect(a.x + 2, a.y + 50, a.w - 4, 11);
      box(g, a.x + 5, a.y, a.w - 10, 15, 3, look.lit ? '#ffe27a' : '#cfe3e8');
      g.fillStyle = shade(color, -30);
      g.beginPath();
      g.moveTo(a.x + 1, a.y + 1);
      g.lineTo(a.x + a.w - 1, a.y + 1);
      g.lineTo(cx, a.y - 13);
      g.fill();
      break;
    }
  }
}

/** 사람을 태우는 돛배: 물결에 조금씩 흔들린다 */
function drawFerry(g: Ctx, a: Rect, now: number) {
  const s = a.w / 120;
  g.save();
  g.translate(a.x + a.w / 2, a.y + a.h - 18 + Math.sin(now / 850 + a.x) * 2.5);
  g.rotate(Math.sin(now / 1200 + a.y) * 0.025);
  g.scale(s, s);
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.ellipse(0, 14, 60, 8, 0, 0.1, Math.PI - 0.1);
  g.stroke();
  g.fillStyle = '#8a5a34';
  g.beginPath();
  g.moveTo(-58, -14);
  g.quadraticCurveTo(0, -4, 58, -18);
  g.quadraticCurveTo(46, 15, 26, 15);
  g.lineTo(-30, 15);
  g.quadraticCurveTo(-48, 13, -58, -14);
  g.fill();
  g.strokeStyle = '#c89560';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-58, -14);
  g.quadraticCurveTo(0, -4, 58, -18);
  g.stroke();
  box(g, -3, -78, 5, 70, 1, '#6d5135');
  // 네모돛: 바람에 조금 부푼다
  const puff = 5 + Math.sin(now / 1100) * 3;
  g.fillStyle = '#f6ecd2';
  g.beginPath();
  g.moveTo(-28, -74);
  g.lineTo(28, -74);
  g.quadraticCurveTo(30 + puff, -50, 24, -28);
  g.lineTo(-24, -28);
  g.quadraticCurveTo(-30 + puff, -50, -28, -74);
  g.fill();
  g.strokeStyle = '#c94f4f';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-26 + puff / 2, -58);
  g.lineTo(28 + puff / 2, -58);
  g.moveTo(-25 + puff / 2, -44);
  g.lineTo(27 + puff / 2, -44);
  g.stroke();
  g.restore();
}

/** 동료 마당: 울타리 안 풀밭. 단계가 오르면 집과 놀이 기구가 생긴다 */
function drawYard(g: Ctx, a: Rect, look: PlaceLook, seasonId: string, now: number) {
  const { level, pets } = look.yard ?? { level: 0, pets: [] };
  const snow = seasonId === 'season.winter';
  const bottom = a.y + a.h;
  const top = a.y + 22;
  box(g, a.x, top, a.w, bottom - top, 8, snow ? '#dfe5dc' : '#a9c987');
  g.fillStyle = snow ? '#cfd6cc' : '#c9b184';
  g.beginPath();
  g.ellipse(a.x + a.w / 2, bottom - 18, a.w * 0.34, 11, 0, 0, 7);
  g.fill();
  const rail = (y: number) => {
    g.strokeStyle = '#8d6b45';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(a.x + 1, y);
    g.lineTo(a.x + a.w - 1, y);
    g.moveTo(a.x + 1, y + 6);
    g.lineTo(a.x + a.w - 1, y + 6);
    g.stroke();
    g.fillStyle = '#b98a55';
    for (let i = 0; i <= 6; i++)
      box(g, a.x - 1 + (i * (a.w - 3)) / 6, y - 5, 4.5, 15, 2, '#b98a55');
  };
  rail(top - 3);
  // 동료 집. 펫 마을이 되면 한 채가 더 선다
  const house = (hx: number, hy: number, roof: string) => {
    box(g, hx + 3, hy + 13, 28, 20, 2, '#e2c08d');
    g.fillStyle = '#5b3f28';
    g.beginPath();
    g.arc(hx + 17, hy + 26, 7, Math.PI, 0);
    g.lineTo(hx + 24, hy + 33);
    g.lineTo(hx + 10, hy + 33);
    g.fill();
    g.fillStyle = snow ? '#f4f6f8' : roof;
    g.beginPath();
    g.moveTo(hx - 2, hy + 15);
    g.lineTo(hx + 17, hy - 2);
    g.lineTo(hx + 36, hy + 15);
    g.fill();
  };
  if (level >= 1) house(a.x + 8, a.y + 12, '#c0582b');
  if (level >= 3) house(a.x + a.w - 42, a.y + 6, '#4b8fbf');
  if (level >= 2) {
    // 시소와 공
    const sx = a.x + a.w - 24;
    const sy = a.y + 40;
    g.fillStyle = '#6d4f31';
    g.beginPath();
    g.moveTo(sx - 6, sy + 6);
    g.lineTo(sx, sy - 4);
    g.lineTo(sx + 6, sy + 6);
    g.fill();
    g.save();
    g.translate(sx, sy - 5);
    g.rotate(Math.sin(now / 700) * 0.28);
    box(g, -19, -2, 38, 4, 2, '#4b8fbf');
    g.restore();
    const roll = Math.sin(now / 900) * 16;
    emoji(g, '⚽', a.x + a.w / 2 + roll, bottom - 14, 11);
  }
  pets.forEach((look, i) => {
    const n = pets.length;
    const span = a.w - 34;
    const base = a.x + 17 + (n === 1 ? span / 2 : (i * span) / (n - 1));
    const wander = Math.sin(now / (1500 + i * 260) + i * 2) * 7;
    const moving = Math.abs(Math.cos(now / (1500 + i * 260) + i * 2)) > 0.55;
    drawPet(g, look.emoji, base + wander, bottom - 20 - (i % 2) * 13, now + i * 300, {
      ...look,
      face: Math.cos(now / (1500 + i * 260) + i * 2),
      moving,
      size: 18,
    });
  });
  rail(bottom - 7);
}

function drawFarm(g: Ctx, a: Rect, look: PlaceLook, seasonId: string, now: number) {
  const snow = seasonId === 'season.winter';
  box(g, a.x, a.y, a.w, a.h, 6, snow ? '#c9b9a4' : '#a77f52');
  // 울타리
  g.strokeStyle = '#d6b07a';
  g.lineWidth = 3;
  g.strokeRect(a.x + 2, a.y + 2, a.w - 4, a.h - 4);
  g.fillStyle = '#b98a55';
  for (let x = a.x + 2; x <= a.x + a.w; x += (a.w - 4) / 10) {
    g.fillRect(x - 2, a.y - 5, 4, 12);
    g.fillRect(x - 2, a.y + a.h - 8, 4, 12);
  }
  const { total, crops } = look.plots ?? { total: 0, crops: [] };
  if (total === 0) {
    // 묵은 밭: 잡초만 무성
    for (let i = 0; i < 22; i++) {
      const x = a.x + 20 + noise(i, 1) * (a.w - 40);
      const y = a.y + 24 + noise(1, i) * (a.h - 44);
      emoji(g, '🌾', x, y, 15, 0.55);
    }
    return;
  }
  const cols = Math.max(2, Math.ceil(total / 2));
  const rows = Math.ceil(total / cols);
  const pw = (a.w - 24) / cols;
  const ph = (a.h - 28) / rows;
  for (let i = 0; i < total; i++) {
    const x = a.x + 12 + (i % cols) * pw + 4;
    const y = a.y + 14 + Math.floor(i / cols) * ph + 4;
    box(g, x, y, pw - 8, ph - 8, 5, snow ? '#9c876d' : '#7d5733');
    g.strokeStyle = 'rgba(50,30,10,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    for (let k = 1; k < 4; k++) {
      g.moveTo(x + 5, y + (k * (ph - 8)) / 4);
      g.lineTo(x + pw - 13, y + (k * (ph - 8)) / 4);
    }
    g.stroke();
    const crop = crops[i];
    if (!crop) continue;
    const ripe = crop.growth >= 1;
    if (crop.glow) drawGlow(g, x + (pw - 8) / 2, y + (ph - 8) / 2, (ph - 8) * 0.55, crop.glow, now);
    for (let k = 0; k < 6; k++) {
      const px = x + ((k % 3) + 0.5) * ((pw - 8) / 3);
      const py = y + (Math.floor(k / 3) + 0.55) * ((ph - 8) / 2);
      const bob = ripe ? Math.sin(now / 350 + k) * 1.5 : 0;
      if (ripe) emoji(g, crop.emoji, px, py - 3 + bob, 17);
      else emoji(g, crop.growth < 0.4 ? '🌱' : '🌿', px, py - 2, 9 + crop.growth * 8);
    }
  }
}

/** 이름표와 할 일 표시 */
export function drawLabel(
  g: Ctx,
  place: Place,
  opts: {
    locked: boolean;
    mark: string | null;
    near: boolean;
    now: number;
    hero: { x: number; y: number };
  },
) {
  const a = place.art;
  const cx = a.x + a.w / 2;
  const y = a.y - (a.kind === 'hall' ? 30 : a.kind === 'lighthouse' ? 26 : 14);
  const label = place.name;
  g.font = `700 12px ${FONT}`;
  g.textBaseline = 'middle';
  const icon = opts.locked ? '🔒' : place.emoji;
  const w = g.measureText(label).width + 28;
  // 캐릭터를 가리면 비켜 준다(흐리게)
  const hides = Math.abs(opts.hero.x - cx) < w / 2 + 10 && Math.abs(opts.hero.y - y) < 32;
  g.save();
  if (hides && !opts.near) g.globalAlpha = 0.3;
  const k = textScale();
  g.translate(cx, y + 10);
  g.scale(k, k);
  g.translate(-cx, -y - 10);
  g.fillStyle = opts.near ? '#fff6d8' : 'rgba(255,250,240,0.9)';
  g.beginPath();
  g.roundRect(cx - w / 2, y - 10, w, 20, 10);
  g.fill();
  g.strokeStyle = opts.near ? '#d9772f' : 'rgba(120,95,60,0.55)';
  g.lineWidth = opts.near ? 2.4 : 1.2;
  g.stroke();
  g.textAlign = 'left';
  g.fillStyle = opts.locked ? '#8b8375' : '#3a2f22';
  g.fillText(label, cx - w / 2 + 21, y + 0.5);
  emoji(g, icon, cx - w / 2 + 12, y, 12);
  if (opts.mark) {
    const by = y - 25 + Math.abs(Math.sin(opts.now / 320)) * -5;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(cx, by, 13, 0, 7);
    g.moveTo(cx - 4, by + 11);
    g.lineTo(cx, by + 18);
    g.lineTo(cx + 4, by + 11);
    g.fill();
    g.strokeStyle = '#e8590c';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, by, 13, 0, 7);
    g.stroke();
    emoji(g, opts.mark, cx, by + 0.5, 15);
  }
  g.restore();
}

/** 길잡이 화살표: 캐릭터 둘레에서 갈 곳을 가리킨다 */
export function drawGuide(g: Ctx, x: number, y: number, angle: number, now: number) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.translate(40 + Math.sin(now / 220) * 4, 0);
  g.beginPath();
  g.moveTo(16, 0);
  g.lineTo(-3, -13);
  g.lineTo(-3, -5.5);
  g.lineTo(-15, -5.5);
  g.lineTo(-15, 5.5);
  g.lineTo(-3, 5.5);
  g.lineTo(-3, 13);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 6;
  g.strokeStyle = '#6b3410';
  g.stroke();
  g.fillStyle = '#ffd24a';
  g.fill();
  g.restore();
}

/** 말풍선(주민이 하는 말). 폭에 맞춰 줄을 나눈다 */
/** 이름 있는 이웃의 머리 위: 이름과 부탁 표시(M8-01) */
export function drawNameTag(
  g: Ctx,
  name: string,
  mark: string | null,
  x: number,
  y: number,
  now: number,
) {
  const k = textScale();
  g.font = `700 ${11.5 * k}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 3.5;
  g.strokeStyle = 'rgba(60,40,15,0.85)';
  g.fillStyle = '#ffe9a8';
  g.strokeText(name, x, y);
  g.fillText(name, x, y);
  if (mark) emoji(g, mark, x, y - 17 * k + Math.sin(now / 260) * 2, 19);
}

export function drawBubble(g: Ctx, text: string, x: number, y: number, view: Rect) {
  const k = textScale();
  g.font = `600 ${12.5 * k}px ${FONT}`;
  const max = Math.min(210 * k, view.w - 40);
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 20;
  const row = 17 * k;
  const h = lines.length * row + 12;
  const bx = Math.max(view.x + 6, Math.min(view.x + view.w - w - 6, x - w / 2));
  const by = y - h - 9;
  g.fillStyle = '#fffdf6';
  g.strokeStyle = '#8d6b45';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(bx, by, w, h, 9);
  g.stroke();
  g.fill();
  g.beginPath();
  g.moveTo(x - 6, by + h - 1);
  g.lineTo(x, by + h + 8);
  g.lineTo(x + 6, by + h - 1);
  g.fill();
  g.fillStyle = '#3a2f22';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, bx + 10, by + 6 + row * (i + 0.53)));
}

export { drawFigure, shadow };
