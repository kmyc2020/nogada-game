/** 마을의 하늘빛(M8-07c, LOOP §2): 시간·날씨·계절·달·하늘의 날. 그림만 그리고 규칙은 건드리지 않는다 */
import type { RegionMap, SkyDef } from '../data';
import type { Ctx } from '../gfx/figure';
import { noise } from './art';
import type { Rect } from './art';

export const NIGHT_HOUR = 18;
type Look = SkyDef['look'];

export interface SkyView {
  hour: number;
  weatherId: string;
  seasonId: string;
  moon: 'full' | 'new' | null;
  skies: readonly Look[];
  rainbow?: boolean;
  /** 해 먹는 어둠을 이긴 마을: 밤에도 해가, 낮에도 달이 함께 뜬다(M8-11a) */
  twin?: boolean;
}

export interface SkyFrame {
  rect: Rect;
  now: number;
  /** 움직임 줄이기: 날리는 것을 그리지 않는다 */
  calm: boolean;
  def: RegionMap;
  me: { x: number; y: number };
}

/** 등불을 켜는 때: 밤이거나 일식 */
export const isLit = (v: SkyView): boolean => v.hour >= NIGHT_HOUR || v.skies.includes('solar');

/** 밖에 나온 사람이 적은 날씨 */
export const isWild = (weatherId: string): boolean =>
  ['weather.rain', 'weather.storm', 'weather.blizzard'].includes(weatherId);

/** 나무와 깃발이 흔들리는 정도 */
export const windOf = (weatherId: string): number =>
  ({ 'weather.storm': 4, 'weather.blizzard': 4, 'weather.wind': 2.6 })[weatherId] ?? 1;

const WEATHER_TINT: Record<string, string> = {
  'weather.cloudy': 'rgba(90,100,120,0.10)',
  'weather.rain': 'rgba(60,80,110,0.20)',
  'weather.storm': 'rgba(40,50,80,0.34)',
  'weather.fog': 'rgba(214,222,230,0.26)',
  'weather.heat': 'rgba(255,176,40,0.13)',
  'weather.snow': 'rgba(205,220,240,0.16)',
  'weather.blizzard': 'rgba(196,212,234,0.36)',
};

export function drawSky(g: Ctx, view: SkyView, f: SkyFrame): void {
  const { rect } = f;
  const { hour: h, weatherId: w, skies } = view;
  const tint = (color: string) => {
    g.fillStyle = color;
    g.fillRect(rect.x, rect.y, rect.w, rect.h);
  };
  const night = h >= NIGHT_HOUR;
  if (WEATHER_TINT[w]) tint(WEATHER_TINT[w]);
  // 달빛: 보름밤은 밝고 그믐밤은 어둡다
  const dark = view.moon === 'full' ? 0.3 : view.moon === 'new' ? 0.56 : 0.44;
  if (skies.includes('solar')) tint('rgba(14,14,46,0.55)');
  else if (h >= 19) tint(`rgba(24,28,74,${dark})`);
  else if (night) tint('rgba(60,40,90,0.28)');
  else if (h >= 17) tint('rgba(255,140,50,0.16)');
  else if (h >= 16) tint('rgba(255,170,80,0.08)');
  if (skies.includes('lunar')) tint(night ? 'rgba(170,20,20,0.24)' : 'rgba(170,20,20,0.10)');
  if (skies.includes('snowmoon')) snowMoon(g, f);
  if (isLit(view)) lamps(g, f);
  if (skies.includes('meteors') && !f.calm) meteors(g, f, night ? 12 : 4);
  drawWeather(g, view, f, tint);
}

/** 등불과 창문 빛 */
function lamps(g: Ctx, { def, me }: SkyFrame) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const glow = (x: number, y: number, r: number, a: number) => {
    const grad = g.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, `rgba(255,190,90,${a})`);
    grad.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (const p of def.props) if (p.kind === 'lamp') glow(p.x, p.y - 40, 74, 0.5);
  for (const p of def.places) {
    const k = p.art.kind;
    if (k === 'lighthouse') glow(p.art.x + p.art.w / 2, p.art.y + 6, 110, 0.55);
    else if (['house', 'hall', 'shop', 'bank', 'stall', 'cart'].includes(k))
      glow(p.at[0], p.at[1] - 24, 62, 0.34);
  }
  glow(me.x, me.y, 60, 0.18);
  g.restore();
}

/** 달과 가려진 해: 화면 위쪽에, 이름표에 가리지 않게 맨 나중에 그린다 */
export function drawDisc(g: Ctx, view: SkyView, { x, y }: { x: number; y: number }, now: number) {
  const { skies, moon } = view;
  const night = view.hour >= NIGHT_HOUR;
  if (view.rainbow && !night) {
    // 비 갠 이튿날의 무지개
    g.lineWidth = 7;
    ['#e8564a', '#f29a3f', '#f7d84c', '#6cc46a', '#4a9be0', '#8a6bd0'].forEach((color, i) => {
      g.globalAlpha = 0.42;
      g.strokeStyle = color;
      g.beginPath();
      g.arc(x, y + 150, 176 - i * 7, Math.PI * 1.12, Math.PI * 1.88);
      g.stroke();
    });
    g.globalAlpha = 1;
  }
  const ring = (r: number, inner: string, outer: string) => {
    const grad = g.createRadialGradient(x, y, r * 0.8, x, y, r * 2.6);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2);
  };
  const ball = (r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  // 큰 하늘의 날이 아니면 해와 달이 나란히
  if (view.twin && !skies.some((s) => ['solar', 'lunar', 'snowmoon'].includes(s))) {
    twins(g, x, y, now);
    return;
  }
  if (skies.includes('solar')) {
    ring(17 + Math.sin(now / 900) * 0.8, 'rgba(255,236,170,0.95)', 'rgba(255,180,60,0)');
    ball(16, '#0d0d22');
    return;
  }
  if (!night && !skies.includes('lunar') && !skies.includes('snowmoon')) return;
  if (skies.includes('lunar')) {
    ring(17, 'rgba(255,90,60,0.7)', 'rgba(255,60,40,0)');
    ball(16, '#c43a26');
  } else if (moon === 'full') {
    const big = skies.includes('snowmoon');
    ring(big ? 22 : 15, 'rgba(255,250,220,0.7)', 'rgba(255,250,220,0)');
    ball(big ? 21 : 14, big ? '#ffffff' : '#fff3c4');
  } else return;
  // 달 얼룩
  g.fillStyle = 'rgba(90,60,40,0.14)';
  for (const [dx, dy, r] of [
    [-5, -3, 4],
    [4, 4, 3],
    [6, -5, 2],
  ] as const) {
    g.beginPath();
    g.arc(x + dx, y + dy, r, 0, 7);
    g.fill();
  }
}

/** 나란히 뜬 해와 달. 한 뼘 떨어져 서로를 비춘다 */
function twins(g: Ctx, x: number, y: number, now: number) {
  const disc = (cx: number, r: number, color: string, halo: string) => {
    const grad = g.createRadialGradient(cx, y, r * 0.7, cx, y, r * 2.3);
    grad.addColorStop(0, halo);
    grad.addColorStop(1, 'rgba(255,240,190,0)');
    g.fillStyle = grad;
    g.fillRect(cx - r * 2.3, y - r * 2.3, r * 4.6, r * 4.6);
    g.fillStyle = color;
    g.beginPath();
    g.arc(cx, y, r, 0, 7);
    g.fill();
  };
  disc(x - 17, 13 + Math.sin(now / 900) * 0.5, '#ffc933', 'rgba(255,190,60,0.75)');
  disc(x + 17, 11, '#fff8dc', 'rgba(230,236,255,0.7)');
  // 초승 그늘
  g.fillStyle = 'rgba(120,130,180,0.28)';
  g.beginPath();
  g.arc(x + 17, y, 11, -1.2, 1.9);
  g.arc(x + 13, y - 2, 11, 1.7, -1, true);
  g.fill();
}

/** 눈 보름: 땅이 하얗게 빛나고 달빛 가루가 떠다닌다 */
function snowMoon(g: Ctx, { rect, now, calm }: SkyFrame) {
  g.fillStyle = 'rgba(226,238,255,0.34)';
  g.fillRect(rect.x, rect.y, rect.w, rect.h);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 46; i++) {
    const x = rect.x + noise(i, 41) * rect.w;
    const rise = calm ? 0 : (now / 1000) * (6 + noise(i, 7) * 10);
    const y = rect.y + rect.h - ((noise(41, i) * rect.h + rise) % rect.h);
    g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(now / 800 + i));
    g.beginPath();
    g.arc(x, y, 1.1 + noise(i, 3) * 1.3, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** 유성우: 별똥이 비스듬히 떨어진다 */
function meteors(g: Ctx, { rect, now }: SkyFrame, count: number) {
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const every = 1500 + noise(i, 12) * 2600;
    const at = now + noise(12, i) * every;
    const k = (at % every) / 620;
    if (k > 1) continue;
    const turn = Math.floor(at / every);
    const x = rect.x + (noise(turn, i) * 1.2 + 0.1) * rect.w - k * 150;
    const y = rect.y + (noise(i, turn) * 0.75 - 0.1) * rect.h + k * 170;
    const tail = 62 * Math.sin(k * Math.PI);
    const grad = g.createLinearGradient(x, y, x + tail * 0.66, y - tail * 0.75);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(160,200,255,0)');
    g.strokeStyle = grad;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + tail * 0.66, y - tail * 0.75);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(x, y, 2.1, 0, 7);
    g.fill();
  }
}

function drawWeather(g: Ctx, view: SkyView, f: SkyFrame, tint: (color: string) => void) {
  const { rect, now, calm } = f;
  switch (view.weatherId) {
    case 'weather.rain':
      return rain(g, f, false);
    case 'weather.storm':
      rain(g, f, true);
      if (!calm && Math.sin(now / 1700) > 0.985) tint('rgba(255,255,255,0.35)');
      return;
    case 'weather.snow':
      return snow(g, f, 60, 4);
    case 'weather.blizzard':
      return snow(g, f, 170, 230);
    case 'weather.fog': {
      for (let i = 0; i < 6; i++) {
        const drift = calm ? 0 : now / 90;
        const x =
          rect.x - 160 + ((noise(i, 21) * 900 + drift * (0.6 + noise(21, i))) % (rect.w + 320));
        const y = rect.y + ((i + 0.5) / 6) * rect.h;
        const fog = g.createRadialGradient(x, y, 10, x, y, 170);
        fog.addColorStop(0, 'rgba(240,244,248,0.4)');
        fog.addColorStop(1, 'rgba(240,244,248,0)');
        g.fillStyle = fog;
        g.fillRect(x - 170, y - 170, 340, 340);
      }
      return;
    }
    case 'weather.wind': {
      if (calm) return;
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i < 9; i++) {
        const x =
          rect.x - 90 + ((noise(i, 4) * 900 + (now / 1000) * (260 + i * 24)) % (rect.w + 180));
        const y = rect.y + noise(4, i) * rect.h;
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 34, y - 9, x + 66, y);
        g.arc(x + 66, y - 6, 6, Math.PI / 2, -Math.PI, true);
      }
      g.stroke();
      return leaves(g, view, f, 26, 210);
    }
    case 'weather.heat': {
      // 아지랑이
      g.strokeStyle = 'rgba(255,246,214,0.4)';
      g.lineWidth = 2.4;
      g.beginPath();
      for (let i = 0; i < 12; i++) {
        const x = rect.x + noise(i, 31) * rect.w;
        const y = rect.y + rect.h - ((noise(31, i) * rect.h + (calm ? 0 : now / 34)) % rect.h);
        g.moveTo(x, y);
        for (let k = 1; k <= 4; k++)
          g.lineTo(x + Math.sin(k * 1.6 + (calm ? 0 : now / 300) + i) * 4, y - k * 9);
      }
      return g.stroke();
    }
    default:
      if (view.seasonId === 'season.spring' || view.seasonId === 'season.autumn')
        leaves(g, view, f, 12, 9);
  }
}

function rain(g: Ctx, { rect, now }: SkyFrame, strong: boolean) {
  g.strokeStyle = 'rgba(215,232,250,0.6)';
  g.lineWidth = 1.3;
  g.beginPath();
  const n = Math.round((rect.w * rect.h) / (strong ? 1700 : 2800));
  for (let i = 0; i < n; i++) {
    const sp = 520 + noise(i, 3) * 260;
    const y = ((noise(i, 1) * 1000 + (now / 1000) * sp) % (rect.h + 40)) - 20;
    const slant = strong ? 9 : 3;
    const x = (noise(2, i) * (rect.w + 80) - (y / rect.h) * slant * 6 + 400) % (rect.w + 40);
    g.moveTo(rect.x + x, rect.y + y);
    g.lineTo(rect.x + x - slant, rect.y + y + 13);
  }
  g.stroke();
}

/** 눈. side가 크면 옆으로 몰아친다 */
function snow(g: Ctx, { rect, now, calm }: SkyFrame, count: number, side: number) {
  const t = calm ? 0 : now / 1000;
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath();
  for (let i = 0; i < count; i++) {
    const fall = (30 + noise(i, 8) * 26) * (side > 100 ? 4 : 1);
    const y = rect.y + ((noise(i, 5) * 900 + t * fall) % (rect.h + 20)) - 10;
    const drift = noise(5, i) * rect.w * 3 - t * side + (calm ? 0 : Math.sin(now / 1100 + i) * 16);
    const x = rect.x + (((drift % rect.w) + rect.w) % rect.w);
    const r = 1.2 + noise(i, 2) * 1.8;
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, 7);
  }
  g.fill();
}

/** 꽃잎·낙엽(여름과 겨울에는 풀잎) */
function leaves(g: Ctx, view: SkyView, { rect, now, calm }: SkyFrame, count: number, side: number) {
  if (calm) return;
  for (let i = 0; i < count; i++) {
    const y = ((noise(i, 5) * 900 + (now / 1000) * (22 + i)) % (rect.h + 20)) - 10;
    const x = (noise(5, i) * rect.w + Math.sin(now / 900 + i) * 22 + (now / 1000) * side) % rect.w;
    g.fillStyle =
      view.seasonId === 'season.spring'
        ? '#ffd3e0'
        : view.seasonId === 'season.autumn'
          ? i % 2
            ? '#d9772f'
            : '#c9a13a'
          : '#8fbf6a';
    g.beginPath();
    g.ellipse(rect.x + x, rect.y + y, 3.4, 1.9, now / 500 + i, 0, 7);
    g.fill();
  }
}

/** 바닷길: 바다가 갈라져 드러난 모랫길(사람보다 아래에 그린다) */
export function drawSeaRoad(g: Ctx, def: RegionMap, now: number): void {
  const road = def.seaRoad;
  if (!road) return;
  const line = (width: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(road[0]![0], road[0]![1]);
    for (let i = 1; i < road.length; i++) {
      const [ax, ay] = road[i - 1]!;
      const [bx, by] = road[i]!;
      const my = (ay + by) / 2;
      g.bezierCurveTo(ax, my, bx, my, bx, by);
    }
    g.stroke();
  };
  g.save();
  g.lineCap = 'round';
  line(78 + Math.sin(now / 900) * 4, 'rgba(255,255,255,0.75)');
  line(68, '#b99a66');
  line(58, '#e8cf9a');
  g.restore();
  // 드러난 조개와 바다풀
  for (let i = 1; i < road.length; i++) {
    const [ax, ay] = road[i - 1]!;
    const [bx, by] = road[i]!;
    for (let k = 0; k < 5; k++) {
      const t = (k + 0.5) / 5;
      const x = ax + (bx - ax) * t + (noise(i, k) - 0.5) * 34;
      const y = ay + (by - ay) * t;
      g.fillStyle = k % 2 ? '#fff4e2' : '#6d9a6a';
      g.beginPath();
      g.ellipse(x, y, k % 2 ? 4 : 6, 2.6, noise(k, i) * 3, 0, 7);
      g.fill();
    }
  }
}
