/** 굴의 저마다 다른 방 여덟의 그림(M9-101 나): 바닥 → 물건 → 어둠. 규칙은 dens.ts */
import type { Ctx } from '../../gfx/figure';
import { shadow } from '../../gfx/figure';
import { disc, emojiAt } from '../duel/draw';
import { drawHole } from '../field/draw';
import { alongPath, BRIDGE, LIGHT, PATH, ROCK, TILE } from './dens';
import { EXIT, ROOM, TAU, type Den, type Horde, type Rock, type Tile } from './horde';

const INK = '#1c1722';
const DEEP = '#0e0a14';
const inner = (g: Ctx) => {
  g.beginPath();
  g.rect(ROOM.wall, ROOM.wall, ROOM.w - ROOM.wall * 2, ROOM.h - ROOM.wall * 2);
  g.clip();
};

/** 바닥이 없는 데: 아래로 갈수록 옅은 안개 */
function abyssBed(g: Ctx, now: number): void {
  g.fillStyle = DEEP;
  g.fillRect(ROOM.wall, ROOM.wall, ROOM.w - ROOM.wall * 2, ROOM.h - ROOM.wall * 2);
  for (let i = 0; i < 9; i++) {
    const x = ((i * 137 + now / 60) % 620) - 30;
    g.fillStyle = 'rgba(130,110,190,0.07)';
    g.beginPath();
    g.ellipse(x, 50 + ((i * 83) % 440), 90, 22, 0, 0, TAU);
    g.fill();
  }
}

function bridge(g: Ctx, now: number): void {
  abyssBed(g, now);
  const line = (wide: number, color: string, dy = 0) => {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.beginPath();
    for (const p of PATH) g.lineTo(p.x, p.y + dy);
    g.stroke();
  };
  g.lineCap = 'square';
  g.lineJoin = 'miter';
  const wide = BRIDGE.half * 2;
  line(wide, '#241a16', 16);
  line(wide, INK);
  line(wide - 6, '#7a5a3c');
  // 널빤지
  g.strokeStyle = 'rgba(40,24,14,0.5)';
  g.lineWidth = 2.5;
  g.lineCap = 'butt';
  g.beginPath();
  for (let i = 0; i + 1 < PATH.length; i++) {
    const [a, b] = [PATH[i]!, PATH[i + 1]!];
    const flat = a.y === b.y;
    const [from, to] = flat
      ? [Math.min(a.x, b.x), Math.max(a.x, b.x)]
      : ([a.y, b.y].sort((p, q) => p - q) as [number, number]);
    const half = BRIDGE.half - 4;
    for (let s = from - (flat ? half : -half); s <= to + (flat ? half : -half); s += 24)
      if (flat) {
        g.moveTo(s, a.y - half);
        g.lineTo(s, a.y + half);
      } else {
        g.moveTo(a.x - half, s);
        g.lineTo(a.x + half, s);
      }
  }
  g.stroke();
  line(wide - 74, 'rgba(255,220,170,0.09)');
}

/** 정해진 자리에 갈라진 금. n이 늘수록 길고 많다 */
function cracks(g: Ctx, t: Tile, n: number): void {
  const [cx, cy] = [t.x + TILE.w / 2, t.y + TILE.h / 2];
  g.strokeStyle = '#120d18';
  g.lineWidth = 1.5 + n * 0.8;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < n * 2 + 1; i++) {
    let a = i * 2.4 + t.x;
    let [x, y] = [cx, cy];
    g.moveTo(x, y);
    for (let k = 0; k < 2 + n; k++) {
      a += Math.sin(i * 7 + k * 3 + t.y) * 0.7;
      x = Math.min(t.x + TILE.w - 4, Math.max(t.x + 4, x + Math.cos(a) * 15));
      y = Math.min(t.y + TILE.h - 4, Math.max(t.y + 4, y + Math.sin(a) * 14));
      g.lineTo(x, y);
    }
  }
  g.stroke();
}
function tiles(g: Ctx, d: Den, t: number, now: number, calm: boolean): void {
  if (!d.tiles.some((o) => o.gone || o.cracks > 0)) return;
  for (const o of d.tiles) {
    if (o.gone) {
      g.fillStyle = DEEP;
      g.fillRect(o.x, o.y, TILE.w, TILE.h);
      // 위쪽 판의 잘린 옆면
      const above = d.tiles.find((p) => p.x === o.x && p.y === o.y - TILE.h);
      if (above && !above.gone) {
        g.fillStyle = '#5a5168';
        g.fillRect(o.x, o.y, TILE.w, 13);
        g.fillStyle = '#332d3d';
        g.fillRect(o.x, o.y + 13, TILE.w, 7);
      }
      g.fillStyle = 'rgba(130,110,190,0.1)';
      g.beginPath();
      g.ellipse(o.x + 65 + Math.sin(now / 900 + o.x) * 14, o.y + 76, 44, 13, 0, 0, TAU);
      g.fill();
      continue;
    }
    if (o.fallAt > 0) {
      const q = 1 - (o.fallAt - t) / TILE.shake;
      g.fillStyle = `rgba(255,70,50,${(0.16 + 0.24 * q + Math.sin(now / 60) * 0.06).toFixed(3)})`;
      g.fillRect(o.x + 2, o.y + 2, TILE.w - 4, TILE.h - 4);
      g.save();
      if (!calm) g.translate(Math.sin(now / 17) * 2.5, Math.cos(now / 21) * 2);
      cracks(g, o, 4);
      g.restore();
    } else if (o.cracks >= 2) cracks(g, o, Math.min(4, Math.floor(o.cracks / 2)));
  }
}

function mouth(g: Ctx, x: number, y: number, open: boolean, now: number): void {
  disc(g, x, y, 37, '#5f5870');
  disc(g, x, y, 31, INK);
  if (!open) return;
  disc(g, x, y, 31, 'rgba(255,70,50,0.24)');
  for (let i = 0; i < 3; i++) {
    const a = now / 700 + (i * TAU) / 3;
    const blink = Math.sin(now / 300 + i * 2) > -0.7;
    if (!blink) continue;
    for (const s of [-3.5, 3.5])
      disc(g, x + Math.cos(a) * 14 + s, y + Math.sin(a) * 11, 2.4, '#ffe066');
  }
}
export function drawRock(g: Ctx, r: Rock): void {
  shadow(g, r.x, r.y + 14, ROCK.r);
  g.save();
  g.translate(r.x, r.y);
  g.rotate(r.turned);
  disc(g, 0, 0, ROCK.r + 2, INK);
  disc(g, 0, 0, ROCK.r - 1, '#9a91a8');
  disc(g, -6, -7, ROCK.r * 0.55, '#b9b1c6');
  g.strokeStyle = '#5b5268';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(3, -16);
  g.lineTo(8, -3);
  g.lineTo(1, 6);
  g.lineTo(7, 17);
  g.stroke();
  for (const [x, y] of [
    [-13, 8],
    [14, 5],
  ] as const)
    disc(g, x, y, 3.2, '#6f667e');
  g.restore();
}

function torch(g: Ctx, t: Den['torches'][number], first: boolean, now: number): void {
  if (first) {
    for (const s of [-0.5, 0.5]) {
      g.save();
      g.translate(t.x, t.y + 9);
      g.rotate(s);
      g.fillStyle = INK;
      g.fillRect(-19, -5, 38, 10);
      g.fillStyle = '#8a5a34';
      g.fillRect(-17, -3, 34, 6);
      g.restore();
    }
    emojiAt(g, '🔥', t.x, t.y - 10 + Math.sin(now / 110) * 2, 38);
    return;
  }
  g.fillStyle = INK;
  g.fillRect(t.x - 6, t.y - 10, 12, 30);
  g.fillStyle = '#8a5a34';
  g.fillRect(t.x - 3.5, t.y - 8, 7, 26);
  disc(g, t.x, t.y - 12, 12, INK);
  disc(g, t.x, t.y - 12, 9, t.lit ? '#ffd43b' : '#4a4356');
  if (t.lit) emojiAt(g, '🔥', t.x, t.y - 26 + Math.sin(now / 100 + t.x) * 2, 28);
}

/** 졸개보다 아래 */
export function drawDenFloor(g: Ctx, h: Horde, now: number, calm: boolean): void {
  const d = h.den!;
  g.save();
  inner(g);
  if (d.id === 'bridge') bridge(g, now);
  if (d.id === 'crumble') tiles(g, d, h.t, now, calm);
  g.restore();
  if (d.id === 'bridge' || d.id === 'gold') {
    g.save();
    g.translate(EXIT.x, EXIT.y);
    g.scale(0.85, 0.85);
    drawHole(g, 0, 0, now, true);
    g.restore();
  }
  for (const m of d.mouths) mouth(g, m.x, m.y, m.open, now);
  for (const r of d.rocks) if (r.plug !== null) drawRock(g, r);
  for (const [i, t] of d.torches.entries()) torch(g, t, i === 0, now);
  // 불이 옮겨붙는 만큼 차오르는 고리
  for (const t of d.torches) {
    if (t.lit || t.warm === 0) continue;
    g.strokeStyle = '#ffd43b';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(t.x, t.y - 4, 26, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, t.warm / LIGHT.need));
    g.stroke();
  }
  for (const f of d.falls) {
    const q = (h.t - f.at) / 500;
    disc(g, f.x, f.y + q * 26, 12 * (1 - q), '#8a7fb0');
  }
}

/** 북재비가 버티는 귀퉁이: 남은 대수 */
export function drawDrums(g: Ctx, h: Horde): void {
  for (const m of h.mobs) {
    if (m.kind !== 'drum' || !m.rooted || m.hp <= 0 || m.mode === 'flat') continue;
    for (let i = 0; i < 4; i++) {
      disc(g, m.x - 18 + i * 12, m.y - 32, 5, INK);
      disc(g, m.x - 18 + i * 12, m.y - 32, 3.4, i < m.hp ? '#ff6b6b' : '#4a4356');
    }
  }
}

let shade: HTMLCanvasElement | null = null;
/** 어둠: 불 곁과 내 둘레만 뚫린다. 그 위에 눈만 떠 있다 */
export function drawDark(g: Ctx, h: Horde, now: number): void {
  const d = h.den!;
  // 반만 한 크기로 그려 늘린다: 가장자리가 번져야 어울린다
  shade ??= document.createElement('canvas');
  const [w, hh] = [ROOM.w / 2, ROOM.h / 2];
  if (shade.width !== w) [shade.width, shade.height] = [w, hh];
  const s = shade.getContext('2d')!;
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = 'source-over';
  s.clearRect(0, 0, w, hh);
  s.fillStyle = 'rgba(9,6,16,0.93)';
  s.fillRect(0, 0, w, hh);
  s.globalCompositeOperation = 'destination-out';
  s.scale(0.5, 0.5);
  const hole = (x: number, y: number, r: number) => {
    const v = s.createRadialGradient(x, y, r * 0.35, x, y, r);
    v.addColorStop(0, 'rgba(0,0,0,1)');
    v.addColorStop(0.7, 'rgba(0,0,0,0.8)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = v;
    s.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const beat = Math.sin(now / 160) * 4;
  const flame = d.flame > h.t;
  hole(h.me.x, h.me.y, (flame ? LIGHT.torch : LIGHT.me) + beat);
  for (const t of d.torches) hole(t.x, t.y, t.lit ? LIGHT.r + 34 + beat : 34);
  g.drawImage(shade, 0, 0, ROOM.w, ROOM.h);
  for (const m of h.mobs) {
    if (m.mode === 'flat' || m.mode === 'down') continue;
    if (Math.sin(now / 900 + m.id * 1.7) > 0.96) continue;
    for (const o of [-4.5, 4.5]) disc(g, m.x + o, m.y - 4, 2.6, '#ffe066');
  }
}
/** 내 손의 불과 남은 시간 */
export function drawFlame(g: Ctx, h: Horde, now: number): void {
  const left = (h.den!.flame - h.t) / LIGHT.ms;
  if (left <= 0) return;
  const { x, y } = h.me;
  if (left > 0.3 || Math.floor(now / 110) % 2 === 0)
    emojiAt(g, '🔥', x + 15, y - 26 + Math.sin(now / 90) * 2, 16 + 8 * left);
}
/** 화면 밖이나 어둠 속의 다음 할 일을 가리킨다 */
export function denGoal(h: Horde): { x: number; y: number } | null {
  const d = h.den!;
  // 허공을 가리키지 않게 다음 모퉁이를
  if (d.id === 'bridge') return alongPath(h.me, EXIT);
  if (d.id === 'gold' && d.left === 0) return EXIT;
  const far = (p: { x: number; y: number }) => Math.hypot(p.x - h.me.x, p.y - h.me.y);
  const list: { x: number; y: number }[] =
    d.id === 'pour'
      ? d.rocks.filter((r) => r.plug === null)
      : d.id === 'dark'
        ? d.torches.filter((t) => (d.flame > h.t ? !t.lit : t.lit))
        : d.id === 'drums' || d.id === 'gold' || d.id === 'shrooms'
          ? h.mobs.filter(
              (m) => (m.rooted || m.kind === 'gold') && m.mode !== 'flat' && m.mode !== 'down',
            )
          : [];
  return list.sort((a, b) => far(a) - far(b))[0] ?? null;
}
