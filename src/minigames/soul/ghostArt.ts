/** 대장간의 넋 셋(M9-104·105): 멧돼지·두꺼비·이무기. 맞을수록 납작해진다. 규칙은 모른다 */
import type { SoulId } from '../../core/souls';
import { shadow, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc } from '../duel/draw';
import { stars } from './deedArt';
import type { Lash, Pour } from './smithy';

const TAU = Math.PI * 2;
const GHOST_C = '#7fd4ff';
const EDGE = '#1f6e9c';
const SKIN: Record<SoulId, string> = { tusk: GHOST_C, tongue: '#9be08f', scale: '#6fe0d0' };
const RIM: Record<SoulId, string> = { tusk: EDGE, tongue: '#2f7a3d', scale: '#12756f' };
/** 눈 둘의 자리 */
const EYES: Record<SoulId, readonly (readonly [number, number])[]> = {
  tusk: [
    [0, -5],
    [11, -5],
  ],
  tongue: [
    [-6, -17],
    [11, -17],
  ],
  scale: [
    [3, -8],
    [14, -8],
  ],
};

export interface GhostLook {
  kind: SoulId;
  tall: number;
  dir: number;
  mood: 'mad' | 'dizzy' | 'what' | 'puff' | 'door';
  burning: boolean;
  /** 떠는 정도 0~1 */
  shiver: number;
  fast: boolean;
  /** 맞은 뒤 지난 ms: 고무처럼 되튄다 */
  hit: number;
}
function smoke(g: Ctx, now: number, o: GhostLook): void {
  // 꼬리 같은 연기 셋
  for (let i = 0; i < 3; i++) {
    const w = Math.sin(now / 170 + i * 1.6) * 5;
    g.globalAlpha = 0.5 - i * 0.13;
    disc(g, -19 - i * (o.fast ? 15 : 9), 3 + w, 9 - i * 2, o.burning ? '#ff922b' : SKIN[o.kind]);
  }
}
function boar(g: Ctx, now: number, o: GhostLook): void {
  g.globalAlpha = 0.86;
  g.fillStyle = o.burning ? '#ffa94d' : GHOST_C;
  g.strokeStyle = o.burning ? '#a33c08' : '#1f6e9c';
  g.lineWidth = 2.6;
  g.beginPath();
  g.ellipse(0, 0, 21, 18, 0, 0, TAU);
  g.fill();
  g.stroke();
  // 갈기
  g.fillStyle = o.burning ? '#ffe066' : '#d8f1ff';
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    g.moveTo(-13 + i * 7, -14 - (i % 2) * 2);
    g.lineTo(-13 + i * 7 + (Math.sin(now / 120 + i) * 2 - 3), -26);
    g.lineTo(-7 + i * 7, -15);
  }
  g.fill();
  g.globalAlpha = 1;
  // 귀
  g.fillStyle = o.burning ? '#e8590c' : '#4fb0de';
  for (const e of [-6, 9]) {
    g.beginPath();
    g.moveTo(e - 4, -14);
    g.lineTo(e, -23);
    g.lineTo(e + 5, -13);
    g.fill();
  }
  // 코와 엄니
  g.fillStyle = '#b9e8ff';
  g.strokeStyle = '#1f6e9c';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(17, 4, 8, 7, 0, 0, TAU);
  g.fill();
  g.stroke();
  disc(g, 16, 4, 1.7, '#1f6e9c');
  disc(g, 20, 4, 1.7, '#1f6e9c');
  g.fillStyle = '#ffffff';
  for (const t of [9, 21]) {
    g.beginPath();
    g.moveTo(t - 3, 10);
    g.quadraticCurveTo(t + 3, 8, t + 5, -3);
    g.quadraticCurveTo(t + 7, 9, t, 13);
    g.fill();
    g.stroke();
  }
}
/** 두꺼비: 납작한 몸, 위로 솟은 눈두덩, 귀밑까지 찢어진 입 */
function toad(g: Ctx, now: number, o: GhostLook): void {
  const skin = o.burning ? '#ffa94d' : SKIN.tongue;
  g.globalAlpha = 0.9;
  g.fillStyle = skin;
  g.strokeStyle = o.burning ? '#a33c08' : RIM.tongue;
  g.lineWidth = 2.6;
  // 뒷다리
  for (const x of [-17, 15]) {
    g.beginPath();
    g.ellipse(x, 13, 9, 5.5, 0, 0, TAU);
    g.fill();
    g.stroke();
  }
  g.beginPath();
  g.ellipse(0, 2, 24, 15, 0, 0, TAU);
  g.fill();
  g.stroke();
  for (const [x, y] of EYES.tongue) {
    g.beginPath();
    g.arc(x, y + 1, 7.5, 0, TAU);
    g.fill();
    g.stroke();
  }
  // 목이 불룩거린다
  g.fillStyle = '#e9ffd9';
  g.beginPath();
  g.ellipse(5, 10, 13, 5 + Math.sin(now / 150) * 1.6, 0, 0, TAU);
  g.fill();
  for (const [x, y, r] of [
    [-14, -3, 3],
    [-8, 5, 2.4],
    [-17, 4, 2],
  ] as const)
    disc(g, x, y, r, o.burning ? '#e8590c' : '#5fae5f');
  g.lineCap = 'round';
  g.lineWidth = 2.8;
  g.beginPath();
  g.moveTo(-9, 0);
  g.quadraticCurveTo(6, o.mood === 'mad' ? 9 : 5, 21, -1);
  g.stroke();
  disc(g, 13, -4, 1.3, RIM.tongue);
  disc(g, 17, -4, 1.3, RIM.tongue);
}
/** 이무기: 물결치는 몸, 짧은 뿔과 긴 수염 */
function snake(g: Ctx, now: number, o: GhostLook): void {
  const skin = o.burning ? '#ffa94d' : SKIN.scale;
  const rim = o.burning ? '#a33c08' : RIM.scale;
  const step = o.fast ? 13 : 9;
  g.globalAlpha = 0.9;
  for (const [grow, color] of [
    [2.4, rim],
    [0, skin],
  ] as const)
    for (let i = 5; i > 0; i--)
      disc(
        g,
        -4 - i * step,
        6 + Math.sin(now / (o.fast ? 70 : 170) - i * 1.1) * (o.fast ? 4 : 6),
        12 - i * 1.6 + grow,
        color,
      );
  g.fillStyle = skin;
  g.strokeStyle = rim;
  g.lineWidth = 2.6;
  g.beginPath();
  g.ellipse(4, -2, 18, 15, 0, 0, TAU);
  g.fill();
  g.stroke();
  // 뿔
  g.fillStyle = '#fff3c4';
  for (const x of [-4, 8]) {
    g.beginPath();
    g.moveTo(x - 3, -14);
    g.quadraticCurveTo(x - 7, -22, x - 9, -27);
    g.quadraticCurveTo(x + 1, -23, x + 4, -15);
    g.fill();
    g.stroke();
  }
  // 주둥이
  g.fillStyle = '#d5fff5';
  g.beginPath();
  g.ellipse(18, 4, 9, 6.5, 0, 0, TAU);
  g.fill();
  g.stroke();
  disc(g, 21, 1.5, 1.4, rim);
  disc(g, 16, 1.5, 1.4, rim);
  g.lineCap = 'round';
  g.lineWidth = 2.2;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(20, 7);
    g.quadraticCurveTo(28, 9 + s * 3, 32, 6 + s * 7 + Math.sin(now / 130 + s) * 3);
    g.stroke();
  }
}
const BODY = { tusk: boar, tongue: toad, scale: snake };
function eyes(g: Ctx, now: number, o: GhostLook): void {
  for (const [e, up] of EYES[o.kind]) {
    const back = e === EYES[o.kind][0]![0];
    if (o.mood === 'dizzy') {
      g.strokeStyle = '#0d3c58';
      g.lineWidth = 1.8;
      g.beginPath();
      for (let a = 0; a < 9; a += 0.4)
        g.lineTo(e + Math.cos(a + now / 90) * a * 0.55, up + Math.sin(a + now / 90) * a * 0.55);
      g.stroke();
      continue;
    }
    disc(g, e, up, o.mood === 'what' ? 5.4 : 4.2, '#ffffff');
    disc(g, e + (o.mood === 'what' ? 0 : 1.2), up, o.mood === 'what' ? 1.8 : 2.3, '#0d2c42');
    if (o.mood === 'what') continue;
    g.strokeStyle = '#0d3c58';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    if (o.mood === 'puff') {
      g.moveTo(e - 5, up - 4);
      g.lineTo(e + 5, up - 4);
    } else {
      g.moveTo(e - 5, up + (back ? -7 : -2));
      g.lineTo(e + 5, up + (back ? -2 : -7));
    }
    g.stroke();
  }
}
/** 화난 넋. 납작해질수록 볼이 옆으로 퍼진다 */
export function drawGhost(g: Ctx, x: number, y: number, now: number, o: GhostLook): void {
  const side = Math.cos(o.dir) < 0 ? -1 : 1;
  const bounce =
    o.hit < 260 ? Math.sin((o.hit / 260) * Math.PI * 2) * -0.28 * (1 - o.hit / 260) : 0;
  const tall = Math.max(0.1, o.tall * (1 + bounce));
  const wide = 1 / Math.sqrt(Math.max(0.3, tall)) - bounce * 0.4;
  shadow(g, x, y + 17, 19 * wide);
  g.save();
  g.translate(x + Math.sin(now / 16) * o.shiver * 2.5, y + 17);
  if (o.burning)
    disc(g, 0, -18, 34, `rgba(255,120,40,${(0.35 + Math.sin(now / 60) * 0.12).toFixed(2)})`);
  g.scale(side * wide, tall);
  g.translate(0, -19);
  if (o.kind !== 'scale') smoke(g, now, o);
  BODY[o.kind](g, now, o);
  g.globalAlpha = 1;
  eyes(g, now, o);
  g.restore();
  if (o.mood === 'dizzy') stars(g, { x, y: y + 8 - 18 * o.tall }, now);
}
/** 세 번 납작해진 전병. 파닥거린다 */
export function drawPancake(g: Ctx, x: number, y: number, now: number, kind: SoulId): void {
  const flap = Math.sin(now / 55);
  g.save();
  g.translate(x, y);
  g.rotate(flap * 0.12);
  g.fillStyle = SKIN[kind];
  g.strokeStyle = RIM[kind];
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(-34, flap * 7);
  g.quadraticCurveTo(-16, -9 - flap * 4, 0, -7);
  g.quadraticCurveTo(16, -9 - flap * 4, 34, flap * 7);
  g.quadraticCurveTo(16, 9 - flap * 3, 0, 9);
  g.quadraticCurveTo(-16, 9 - flap * 3, -34, flap * 7);
  g.fill();
  g.stroke();
  g.strokeStyle = '#0d3c58';
  g.lineWidth = 2.4;
  for (const e of [-9, 9]) {
    g.beginPath();
    g.moveTo(e - 4, -3);
    g.lineTo(e + 4, 2);
    g.moveTo(e + 4, -3);
    g.lineTo(e - 4, 2);
    g.stroke();
  }
  if (kind === 'tongue') tongue(g, 3, 5, 13 + flap * 3);
  else disc(g, 0, 4, 3.4, '#ffffff');
  g.restore();
}

/** 내민 혀 */
export function tongue(g: Ctx, x: number, y: number, long: number): void {
  g.fillStyle = '#ff8fa0';
  g.strokeStyle = '#a33c55';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x - 5, y, 11, long, [0, 0, 6, 6]);
  g.fill();
  g.stroke();
}
/** 뻗은 혀. 쇠에 붙으면 끝이 벌겋게 지글거린다 */
export function drawLash(g: Ctx, l: Lash, from: Point, now: number, hot: boolean): void {
  const a = Math.atan2(l.y - from.y, l.x - from.x);
  const slack = l.stage === 'out' ? 0 : l.stage === 'stuck' ? 3 : 8;
  const wave = Math.sin(now / 45) * slack;
  const mid = {
    x: (from.x + l.x) / 2 - Math.sin(a) * wave,
    y: (from.y + l.y) / 2 + Math.cos(a) * wave,
  };
  g.lineCap = 'round';
  for (const [w, color] of [
    [12, '#a33c55'],
    [8, '#ff8fa0'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.quadraticCurveTo(mid.x, mid.y, l.x, l.y);
    g.stroke();
  }
  disc(g, l.x, l.y, 10.5, '#a33c55');
  disc(g, l.x, l.y, 8.5, hot ? '#ff5a2a' : '#ff8fa0');
  disc(g, l.x - 2, l.y - 3, 2.6, 'rgba(255,255,255,0.7)');
}
/** 넋이 낸 물길. 끝이 화덕에 닿았으면 김이 오른다 */
export function drawPour(g: Ctx, w: Pour, t: number, now: number): void {
  g.save();
  g.globalAlpha = Math.max(0, Math.min(1, (w.until - t) / 500));
  g.lineCap = 'round';
  const line = (color: string, width: number) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(w.from.x, w.from.y + 10);
    g.lineTo(w.to.x, w.to.y + 4);
    g.stroke();
  };
  line('rgba(255,255,255,0.7)', 30);
  line('#4fb3d9', 25);
  line('#9be3ee', 13);
  g.setLineDash([14, 18]);
  g.lineDashOffset = -now / 4;
  line('rgba(255,255,255,0.9)', 3);
  g.setLineDash([]);
  if (w.steam)
    for (let i = 0; i < 6; i++) {
      const q = (now / 700 + i / 6) % 1;
      const x = w.to.x + Math.sin(i * 2.4 + now / 300) * 14;
      disc(g, x, w.to.y - q * 58, 9 + q * 13, `rgba(240,248,255,${(0.75 * (1 - q)).toFixed(2)})`);
    }
  g.restore();
}
