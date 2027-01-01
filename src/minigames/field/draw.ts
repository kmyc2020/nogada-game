/** 필드 그림: 대나무, 두드릴 것, 모닥불, 싸움터 테두리 */
import { ARENA } from '../../core/duel';
import { shadow, type Ctx } from '../../gfx/figure';
import { drawGlow } from '../../gfx/glow';
import { noise } from '../../world/art';
import { isCalm } from '../../gfx/comfort';
import { disc, drawSnow, emojiAt, foeAt, textAt } from '../duel/draw';
import type { FieldNodeArt } from '../../core/field';
import type { FieldDef, RoadEventId } from '../../data';
import type { Look, WandererDef } from '../../data/schema';
import { weapon } from '../fair/blade';
import { person } from '../fair/frame';

const STALKS = [
  [-7, 58, '#6f9b45'],
  [6, 66, '#7fae50'],
  [0, 74, '#8bbb5a'],
] as const;

/** 대나무 그림의 크기(px)와 뿌리 자리 */
const BAMBOO = { w: 68, h: 102, x: 34, y: 94 };
const KINDS = 5;
/** 바람에 흔들리는 모양 수와 가장 많이 기우는 정도(px) */
const SWAYS = 7;
const SWAY = 2.4;
let sprites: { k: number; list: HTMLCanvasElement[] } | null = null;

/** 뿌리는 두고 위로 갈수록 기운다 */
const tilt = (g: Ctx, lean: number) => g.transform(1, 0, -lean / 70, 1, 0, 0);

/**
 * 줄기와 잎이 많아 프레임마다 그리면 폰이 버벅인다. 생김새와 기운 정도마다 한 번 그려 두고
 * 화소에 맞춰 그대로 붙인다(늘리거나 기울여 붙이면 느린 폰에서 세 배 느리다).
 */
function bambooSprites(k: number): HTMLCanvasElement[] {
  if (sprites?.k === k) return sprites.list;
  const list = Array.from({ length: KINDS * SWAYS }, (_, n) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(BAMBOO.w * k);
    canvas.height = Math.ceil(BAMBOO.h * k);
    const c = canvas.getContext('2d')!;
    c.scale(k, k);
    c.translate(BAMBOO.x, BAMBOO.y);
    tilt(c, (((n % SWAYS) / (SWAYS - 1)) * 2 - 1) * SWAY);
    paintBamboo(c, Math.floor(n / SWAYS) + 1);
    return canvas;
  });
  sprites = { k, list };
  return list;
}

function paintBamboo(g: Ctx, seed: number): void {
  shadow(g, 0, 0, 14);
  g.lineCap = 'round';
  for (const [dx, tall, color] of STALKS) {
    const h = tall * (0.86 + noise(seed + dx, seed * 7) * 0.28);
    const tx = dx * 1.5 + (noise(seed, dx) - 0.5) * 5;
    g.strokeStyle = color;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(dx, 0);
    g.quadraticCurveTo(dx, -h * 0.6, tx, -h);
    g.stroke();
    // 마디
    g.strokeStyle = 'rgba(50,80,30,0.45)';
    g.lineWidth = 1.5;
    g.beginPath();
    for (let q = 0.2; q < 0.95; q += 0.2) {
      const mx = dx + (tx - dx) * q * q;
      g.moveTo(mx - 3, -h * q);
      g.lineTo(mx + 3, -h * q);
    }
    g.stroke();
    // 잎
    g.fillStyle = dx === 0 ? '#6ea043' : '#5c8c38';
    for (let i = 0; i < 5; i++) {
      const a = -0.5 + i * 0.95 + noise(dx, seed) * 0.6;
      g.beginPath();
      g.ellipse(tx + Math.cos(a) * 9, -h + 5 + Math.sin(a) * 7, 9, 3, a, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** 대나무 한 무더기. bend는 사람이 헤치고 지나갈 때 휘는 정도(px) */
export function drawBamboo(g: Ctx, x: number, y: number, now: number, bend: number): void {
  const m = g.getTransform();
  const list = bambooSprites(m.a);
  const wind = Math.round(((Math.sin(now / 1100 + x * 0.7) + 1) / 2) * (SWAYS - 1));
  const kind = list[Math.floor(noise(x, y) * KINDS) * SWAYS + wind]!;
  g.save();
  if (bend === 0) {
    const px = m.a * (x - BAMBOO.x) + m.e;
    const py = m.d * (y - BAMBOO.y) + m.f;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(kind, Math.round(px), Math.round(py));
  } else {
    g.translate(x, y);
    tilt(g, bend);
    g.drawImage(kind, -BAMBOO.x, -BAMBOO.y, BAMBOO.w, BAMBOO.h);
  }
  g.restore();
}

export function drawNode(
  g: Ctx,
  art: FieldNodeArt,
  x: number,
  y: number,
  shake: number,
  item: string,
) {
  const dx = shake * 3;
  shadow(g, x, y + 10, 20);
  if (art === 'log' || art === 'spring' || art === 'persimmon') {
    drawGift(g, art, x + dx, y, item);
    return;
  }
  if (art === 'mushroom') {
    disc(g, x - 11 + dx, y + 8, 8, '#4c7d39');
    disc(g, x + 11 + dx, y + 8, 8, '#639a4b');
    emojiAt(g, item, x + dx, y - 3, 28);
    return;
  }
  if (art === 'mud') {
    // 숨구멍에서 거품이 오르는 뻘 더미
    disc(g, x - 9 + dx, y + 6, 11, '#8f7c5c');
    disc(g, x + 9 + dx, y + 6, 11, '#8f7c5c');
    disc(g, x + dx, y + 1, 14, '#a28e6b');
    for (const [hx, hy] of [
      [-6, -2],
      [5, 1],
      [0, 7],
    ] as const)
      disc(g, x + hx + dx, y + hy, 2.4, '#4f4330');
    const up = (Math.abs(x * 7 + y) % 1000) / 1000;
    disc(g, x - 6 + dx, y - 8 - up * 5, 3, 'rgba(235,245,250,0.75)');
    disc(g, x + 6 + dx, y - 6 - up * 3, 2, 'rgba(235,245,250,0.75)');
    return;
  }
  if (art === 'cache') {
    drawBox(g, x + dx, y, item);
    return;
  }
  if (art === 'rock') {
    disc(g, x + dx, y - 2, 18, '#8b8577');
    disc(g, x - 9 + dx, y + 4, 11, '#7a7467');
    disc(g, x - 4 + dx, y - 8, 9, '#a7a192');
    disc(g, x + 7 + dx, y - 3, 3.5, '#2e2b28');
    disc(g, x + 1 + dx, y + 5, 2.6, '#2e2b28');
    return;
  }
  disc(g, x - 11 + dx, y, 13, '#4c7d39');
  disc(g, x + 11 + dx, y, 13, '#4c7d39');
  disc(g, x + dx, y - 9, 15, '#639a4b');
  emojiAt(g, item, x - 7 + dx, y - 5, 12);
  emojiAt(g, item, x + 8 + dx, y + 1, 12);
}

/** 큰 날씨가 지나간 자리(M9-50a): 쓰러진 고목, 작은 샘, 까치밥을 남긴 감나무 */
function drawGift(g: Ctx, art: 'log' | 'spring' | 'persimmon', x: number, y: number, item: string) {
  if (art === 'log') {
    g.lineCap = 'round';
    for (const [color, w, dy] of [
      ['#5a3b22', 24, 2],
      ['#8a6238', 17, -1],
      ['#a67c4a', 5, -6],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x - 32, y + dy + 4);
      g.lineTo(x + 28, y + dy - 4);
      g.stroke();
    }
    disc(g, x + 31, y - 4, 11, '#5a3b22');
    disc(g, x + 31, y - 4, 9, '#e0be88');
    disc(g, x + 31, y - 4, 5.5, '#c79b62');
    disc(g, x + 31, y - 4, 2.5, '#8a6238');
    for (const [dx, dy] of [
      [-30, -10],
      [-38, -2],
      [-12, -14],
    ] as const)
      disc(g, x + dx, y + dy, 7, '#5c9c55');
    return;
  }
  if (art === 'spring') {
    g.fillStyle = '#8b8577';
    g.beginPath();
    g.ellipse(x, y + 5, 34, 17, 0, 0, 7);
    g.fill();
    g.fillStyle = '#5fb3dc';
    g.beginPath();
    g.ellipse(x, y + 4, 28, 12.5, 0, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(x - 3, y + 4, 14, 5.5, 0, 0, 7);
    g.stroke();
    emojiAt(g, item, x - 27, y - 7, 21);
    emojiAt(g, item, x + 27, y - 4, 18);
    return;
  }
  g.strokeStyle = '#6d4a2c';
  g.lineCap = 'round';
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(x, y + 9);
  g.lineTo(x, y - 24);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x, y - 14);
  g.lineTo(x - 24, y - 36);
  g.moveTo(x, y - 20);
  g.lineTo(x + 23, y - 42);
  g.moveTo(x, y - 22);
  g.lineTo(x - 2, y - 52);
  g.stroke();
  for (const [dx, dy] of [
    [-24, -31],
    [-12, -22],
    [22, -36],
    [12, -26],
    [-2, -47],
  ] as const) {
    disc(g, x + dx, y + dy, 6.5, '#e8752a');
    disc(g, x + dx - 1.5, y + dy - 2, 2, '#ffc48a');
    disc(g, x + dx, y + dy - 6, 2.4, '#5c8a45');
  }
}

/** 나무 궤짝 */
function drawBox(g: Ctx, x: number, y: number, item: string): void {
  g.strokeStyle = '#5f3f22';
  g.lineWidth = 2;
  for (const [color, w, top, h] of [
    ['#9a6a3c', 38, -10, 24],
    ['#b98350', 42, -17, 10],
  ] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x - w / 2, y + top, w, h, 4);
    g.fill();
    g.stroke();
  }
  emojiAt(g, item, x, y + 2, 16);
}

/** 우두머리의 돌문. open이면 어둠 속에 눈이 빛난다 */
export function drawDoor(
  g: Ctx,
  x: number,
  y: number,
  now: number,
  o: {
    open: boolean;
    lit: boolean;
    elite: boolean;
    emoji: string;
    /** 큰 사냥의 문: 성질의 빛깔과 찾은 흔적. 모자라면 쇠사슬이 걸려 있다 */
    hunt: { color: string; emoji: string; found: number; need: number } | null;
  },
): void {
  // 정예의 문은 작고 푸른 돌, 푸른 등불이다
  const c = o.elite
    ? { wall: '#66788a', rim: '#4a5a6b', stone: '#94a8ba', flame: '#74c0fc', glow: '116,192,252' }
    : { wall: '#7d7869', rim: '#5d594d', stone: '#a19b89', flame: '#ffb84d', glow: '255,190,90' };
  // 큰 사냥의 문은 더 크고 검으며, 테두리 돌이 보스의 성질로 빛난다
  if (o.hunt) Object.assign(c, { wall: '#4a4440', rim: '#2e2a28', stone: o.hunt.color });
  const sealed = o.hunt && o.hunt.found < o.hunt.need;
  const k = o.elite ? 0.84 : o.hunt ? 1.18 : 1;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.translate(-x, -y);
  shadow(g, x, y + 2, 44);
  g.fillStyle = c.wall;
  g.beginPath();
  g.roundRect(x - 42, y - 74, 84, 76, [40, 40, 4, 4]);
  g.fill();
  g.strokeStyle = c.rim;
  g.lineWidth = 3;
  g.stroke();
  for (const [sx, sy, r] of [
    [-34, -22, 7],
    [-30, -50, 8],
    [0, -70, 8],
    [30, -50, 8],
    [34, -22, 7],
  ] as const)
    disc(g, x + sx, y + sy, r, c.stone);
  g.fillStyle = o.open ? '#1d1a18' : '#6d4c2c';
  g.beginPath();
  g.roundRect(x - 26, y - 54, 52, 56, [26, 26, 0, 0]);
  g.fill();
  if (o.open) {
    const blink = Math.sin(now / 700) > 0.94 ? 0.3 : 1;
    for (const dx of [-8, 8]) {
      g.fillStyle = '#ff8f3a';
      g.beginPath();
      g.ellipse(x + dx, y - 26, 4, 3 * blink, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    g.strokeStyle = '#4d331c';
    g.beginPath();
    g.moveTo(x, y - 54);
    g.lineTo(x, y + 2);
    g.stroke();
  }
  if (o.hunt && sealed) {
    // 가위표로 건 쇠사슬과, 문에 난 흔적
    g.strokeStyle = '#adb5bd';
    g.lineWidth = 4;
    g.setLineDash([5, 3]);
    g.beginPath();
    g.moveTo(x - 25, y - 44);
    g.lineTo(x + 25, y - 6);
    g.moveTo(x + 25, y - 44);
    g.lineTo(x - 25, y - 6);
    g.stroke();
    g.setLineDash([]);
    for (let i = 0; i < o.hunt.need; i++) {
      const tx = x + (i - (o.hunt.need - 1) / 2) * 22;
      disc(g, tx, y - 25, 10, i < o.hunt.found ? '#fff3bf' : '#5c5650');
      g.globalAlpha = i < o.hunt.found ? 1 : 0.35;
      emojiAt(g, o.hunt.emoji, tx, y - 24, 13);
      g.globalAlpha = 1;
    }
  }
  disc(g, x, y - 88, 15, '#8d6b45');
  disc(g, x, y - 88, 12.5, '#f7e7c2');
  emojiAt(g, o.emoji, x, y - 87, 17);
  // 앞까지 와 본 문은 등불이 켜져 있다
  for (const dx of [-54, 54]) {
    g.fillStyle = '#5b4530';
    g.fillRect(x + dx - 2, y - 30, 4, 30);
    if (o.lit) disc(g, x + dx, y - 36, 15 + Math.sin(now / 160 + dx), `rgba(${c.glow},0.28)`);
    disc(g, x + dx, y - 36, 6, o.lit ? c.flame : '#8b8577');
  }
  g.restore();
}

/** 숨은 곳. key = 아직 못 연 곳에 떠 있는 열쇠 그림, full = 안에 든 것이 있다 */
export function drawSecret(
  g: Ctx,
  art: FieldDef['secrets'][number]['art'],
  x: number,
  y: number,
  now: number,
  o: { open: boolean; full: boolean; key: string | null },
): void {
  const shine = o.open && o.full;
  let top = 60;
  if (art === 'wall') {
    shadow(g, x, y + 2, 38);
    if (o.open) hole(g, x, y, 28, 40);
    for (const [dx, dy, r, c] of [
      [-30, -8, 13, '#7a7467'],
      [30, -9, 14, '#6d685c'],
      ...(o.open
        ? []
        : ([
            [-13, -12, 16, '#8b8577'],
            [14, -13, 17, '#96907f'],
            [0, -32, 16, '#a7a192'],
            [-19, -34, 12, '#8b8577'],
            [20, -36, 11, '#7f796b'],
          ] as const)),
    ] as const)
      disc(g, x + dx, y + dy, r, c);
    if (!o.open) {
      g.strokeStyle = '#3f3a33';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(x - 6, y - 44);
      g.lineTo(x + 3, y - 30);
      g.lineTo(x - 5, y - 19);
      g.lineTo(x + 5, y - 4);
      g.stroke();
    }
  } else if (art === 'burrow') {
    shadow(g, x, y + 3, 32);
    disc(g, x, y - 10, 30, '#8a6a45');
    disc(g, x - 20, y - 2, 15, '#7b5d3b');
    disc(g, x + 20, y - 2, 15, '#97764e');
    if (o.open) hole(g, x, y, 17, 22);
    else {
      // 누가 파다 만 자국
      g.strokeStyle = '#5b4226';
      g.lineWidth = 3;
      g.beginPath();
      for (const dx of [-8, 0, 8]) {
        g.moveTo(x + dx - 2, y - 20);
        g.lineTo(x + dx + 2, y - 4);
      }
      g.stroke();
    }
    top = 50;
  } else if (art === 'nest') {
    shadow(g, x, y + 2, 16);
    g.strokeStyle = '#6b5640';
    g.lineCap = 'round';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 2, y - 66);
    g.stroke();
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x + 1, y - 40);
    g.lineTo(x - 24, y - 60);
    g.moveTo(x + 1, y - 50);
    g.lineTo(x + 24, y - 74);
    g.stroke();
    g.fillStyle = '#a07f4d';
    g.beginPath();
    g.ellipse(x + 2, y - 74, 21, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#5d4527';
    g.beginPath();
    g.ellipse(x + 2, y - 78, 15, 6, 0, 0, Math.PI * 2);
    g.fill();
    if (o.full) disc(g, x + 2, y - 79, 4 + Math.sin(now / 300), '#bfe6ff');
    top = 104;
  } else if (art === 'islet') {
    g.fillStyle = '#c9b27c';
    g.beginPath();
    g.ellipse(x, y, 34, 17, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#86a75a';
    g.beginPath();
    g.ellipse(x, y - 4, 26, 12, 0, 0, Math.PI * 2);
    g.fill();
    drawBox(g, x, y - 12, o.full ? '✨' : '');
    top = 46;
  } else if (art === 'ledge') {
    g.fillStyle = '#8f8a78';
    g.beginPath();
    g.ellipse(x, y, 32, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#7fa35a';
    g.beginPath();
    g.ellipse(x, y - 4, 28, 10, 0, 0, Math.PI * 2);
    g.fill();
    for (const dx of [-15, 0, 15]) emojiAt(g, o.full ? '🌿' : '🌱', x + dx, y - 13, 18);
    top = 46;
  } else if (art === 'crack') {
    // 눈 덮인 바위 사이의 틈
    shadow(g, x, y + 2, 34);
    for (const [dx, dy, r, c] of [
      [-21, -14, 19, '#7f8d9a'],
      [21, -13, 18, '#73818e'],
      [-19, -28, 13, '#8c9aa6'],
      [20, -28, 12, '#808e9b'],
    ] as const)
      disc(g, x + dx, y + dy, r, c);
    g.fillStyle = '#25303a';
    g.beginPath();
    g.moveTo(x - 7, y + 2);
    g.lineTo(x - 3, y - 36);
    g.lineTo(x + 4, y - 36);
    g.lineTo(x + 8, y + 2);
    g.fill();
    g.fillStyle = '#f7fbfd';
    g.beginPath();
    g.ellipse(x - 20, y - 38, 15, 6, -0.15, 0, Math.PI * 2);
    g.ellipse(x + 21, y - 38, 14, 6, 0.15, 0, Math.PI * 2);
    g.fill();
    if (o.open && o.full) emojiAt(g, '🌱', x + 1, y - 4 + Math.sin(now / 500), 15);
    top = 58;
  } else if (art === 'meteor') {
    // 연기 나는 구덩이와 아직 달아 있는 별똥
    for (const [rx, ry, dy, c] of [
      [46, 22, 0, '#6f5a45'],
      [38, 17, -1, '#4c3b2d'],
      [28, 12, 1, '#2f2520'],
    ] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, y + dy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
    for (const [dx, dy, r] of [
      [-44, 6, 6],
      [43, 9, 7],
      [-30, 19, 5],
      [27, 20, 5],
    ] as const)
      disc(g, x + dx, y + dy, r, '#7d6750');
    if (o.full) {
      disc(g, x, y - 6, 26 + Math.sin(now / 240) * 3, 'rgba(255,146,43,0.35)');
      disc(g, x, y - 6, 14, '#5a4a4a');
      disc(g, x - 3, y - 9, 9, '#ff922b');
      disc(g, x - 5, y - 11, 4.5, '#ffe066');
    }
    for (let i = 0; i < 4; i++) {
      const q = (now / 2600 + i / 4) % 1;
      disc(
        g,
        x + Math.sin(now / 700 + i * 2) * 8 + (i - 1.5) * 9,
        y - 12 - q * 62,
        6 + q * 9,
        `rgba(235,232,226,${0.42 * (1 - q)})`,
      );
    }
    top = 66;
  } else if (art === 'bloom') {
    // 달빛을 받는 눈 무더기와 푸른 꽃
    shadow(g, x, y + 4, 30);
    g.fillStyle = '#eef6fb';
    g.beginPath();
    g.ellipse(x, y, 32, 14, 0, 0, Math.PI * 2);
    g.fill();
    if (o.full) {
      disc(g, x, y - 26, 34 + Math.sin(now / 420) * 4, 'rgba(165,216,255,0.34)');
      g.strokeStyle = '#4d9c84';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, y - 2);
      g.quadraticCurveTo(x - 5, y - 16, x, y - 28);
      g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.sin(now / 900) * 0.08;
        g.fillStyle = i % 2 ? '#74c0fc' : '#d0ebff';
        g.beginPath();
        g.ellipse(x + Math.cos(a) * 9, y - 30 + Math.sin(a) * 9, 8, 4.5, a, 0, Math.PI * 2);
        g.fill();
      }
      disc(g, x, y - 30, 4.5, '#fff3bf');
    } else disc(g, x, y - 5, 5, '#c9dbe6');
    for (let i = 0; i < 5; i++) {
      const q = (now / 3400 + i / 5) % 1;
      const drift = Math.sin(now / 800 + i * 1.7) * 16;
      disc(g, x + drift, y - 6 - q * 58, 2.2, `rgba(255,255,255,${0.9 * (1 - q)})`);
    }
    top = 62;
  } else {
    // 너구리 창고: 발자국을 읽을 줄 모르면 낙엽 더미로만 보인다
    shadow(g, x, y + 4, 26);
    for (const [dx, dy, r, c] of [
      [-15, 0, 13, '#a9793c'],
      [15, 0, 13, '#8f6431'],
      [0, -7, 17, '#bb8a48'],
    ] as const)
      disc(g, x + dx, y + dy, r, c);
    if (o.open) drawBox(g, x, y - 10, o.full ? '✨' : '');
    else for (const dx of [-26, 27]) emojiAt(g, '🐾', x + dx, y + 16, 12);
    top = 46;
  }
  if (shine) disc(g, x, y - 18, 30 + Math.sin(now / 260) * 4, 'rgba(255,220,120,0.26)');
  if (!o.key) return;
  badge(g, o.key, x, y - top - 10, now);
}

/** 떠돌이 고수: 칼을 짚고 서서 다가오는 사람을 본다 */
export function drawMaster(
  g: Ctx,
  look: Look,
  arm: WandererDef['arm'],
  x: number,
  y: number,
  meX: number,
  now: number,
): void {
  const side = meX < x ? -1 : 1;
  person(g, look, x, y + Math.sin(now / 600) * 0.8, 1.15, { look: side });
  g.save();
  g.translate(x + side * 13, y + 4);
  g.scale(0.42, 0.42);
  weapon(g, arm, 0, 0, -0.25, side);
  g.restore();
  badge(g, '🗡️', x, y - 46, now);
}

/** 노가다 자리: 고기 떼가 도는 물 또는 반짝이는 광맥 */
export function drawWork(g: Ctx, kind: 'water' | 'vein', x: number, y: number, now: number): void {
  if (kind === 'water') {
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 2;
    for (const at of [0, 0.5]) {
      const q = (now / 2200 + at) % 1;
      g.globalAlpha = 1 - q;
      g.beginPath();
      g.ellipse(x, y, 10 + q * 26, 5 + q * 12, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    const a = now / 900;
    emojiAt(g, '🐟', x + Math.cos(a) * 14, y + Math.sin(a) * 5, 17);
    badge(g, '🎣', x, y - 44, now);
    return;
  }
  shadow(g, x, y + 2, 34);
  for (const [dx, dy, r, c] of [
    [-19, -10, 17, '#6f6a60'],
    [18, -11, 18, '#7d776b'],
    [0, -24, 21, '#8d8779'],
  ] as const)
    disc(g, x + dx, y + dy, r, c);
  for (const [dx, dy, c] of [
    [-15, -13, '#ffd76a'],
    [3, -30, '#c9d6e8'],
    [16, -10, '#ffd76a'],
    [-3, -14, '#e2986a'],
  ] as const)
    disc(g, x + dx, y + dy, 3.4 + Math.sin(now / 340 + dx) * 0.8, c);
  badge(g, '⛏️', x, y - 64, now);
}

function badge(g: Ctx, emoji: string, x: number, y: number, now: number) {
  const by = y + Math.sin(now / 420) * 2;
  disc(g, x, by, 17, '#2b6777');
  disc(g, x, by, 14.5, '#fffaf0');
  emojiAt(g, emoji, x, by + 1, 18);
}

function hole(g: Ctx, x: number, y: number, r: number, h: number) {
  g.fillStyle = '#1d1a18';
  g.beginPath();
  g.roundRect(x - r, y - h, r * 2, h + 2, [r, r, 3, 3]);
  g.fill();
}

/** 숨은 곳이 열릴 때 피어오르는 먼지. q는 0~1 */
export function drawBoom(g: Ctx, x: number, y: number, q: number, bomb: boolean): void {
  g.save();
  g.globalAlpha = 1 - q;
  if (bomb && q < 0.4) disc(g, x, y, 20 + q * 90, 'rgba(255,200,90,0.8)');
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    const d = 12 + q * (bomb ? 62 : 34);
    disc(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7 - q * 14, 11 * (1 - q * 0.5), '#cbbfa6');
  }
  g.restore();
}

/** 끝없는 굴의 구멍(M8-11a): 닫혀 있으면 돌무더기로 막혔고, 열리면 빛이 새고 사다리가 놓인다 */
export function drawHole(g: Ctx, x: number, y: number, now: number, open: boolean): void {
  g.fillStyle = '#5f594d';
  g.beginPath();
  g.ellipse(x, y, 50, 27, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#17120f';
  g.beginPath();
  g.ellipse(x, y + 2, 41, 20, 0, 0, Math.PI * 2);
  g.fill();
  if (!open) {
    for (const [dx, dy, r, c] of [
      [-22, 2, 15, '#7d776b'],
      [20, 1, 16, '#6f6a60'],
      [-2, 8, 15, '#8d8779'],
      [2, -9, 17, '#9b9586'],
    ] as const)
      disc(g, x + dx, y + dy, r, c);
    return;
  }
  const glow = 0.3 + Math.sin(now / 380) * 0.08;
  g.fillStyle = `rgba(150,110,255,${glow.toFixed(3)})`;
  g.beginPath();
  g.ellipse(x, y + 4, 34, 15, 0, 0, Math.PI * 2);
  g.fill();
  // 사다리 머리가 위로 나와 있다
  g.strokeStyle = '#c89a5b';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  for (const dx of [-11, 11]) {
    g.moveTo(x + dx, y - 34);
    g.lineTo(x + dx, y + 12);
  }
  for (const dy of [-25, -11, 3]) {
    g.moveTo(x - 11, y + dy);
    g.lineTo(x + 11, y + dy);
  }
  g.stroke();
  for (let i = 0; i < 5; i++) {
    const q = (now / 2600 + i / 5) % 1;
    disc(
      g,
      x + Math.sin(now / 700 + i * 2.1) * 26,
      y - q * 54,
      2.4,
      `rgba(200,180,255,${(0.9 * (1 - q)).toFixed(2)})`,
    );
  }
}

/** 쓰러진 자리에 남은 보따리(M9-76d). 들썩이며 은은히 빛난다 */
export function drawBundle(g: Ctx, x: number, y: number, now: number): void {
  drawGlow(g, x, y - 12, 34, '#ffd43b', now);
  shadow(g, x, y + 4, 19);
  const k = 1 + Math.sin(now / 420) * 0.03;
  g.save();
  g.translate(x, y + 4);
  g.scale(1 / k, k);
  g.strokeStyle = '#3b2a1e';
  g.lineWidth = 3;
  g.fillStyle = '#c2453a';
  g.beginPath();
  g.ellipse(0, -14, 20, 15, 0, 0, 7);
  g.stroke();
  g.fill();
  for (const [px, py] of [
    [-10, -18],
    [1, -9],
    [11, -17],
    [-5, -24],
  ] as const)
    disc(g, px, py, 2.6, '#f6d9b8');
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * 9, -32, 10, 5.5, s * -0.5, 0, 7);
    g.stroke();
    g.fill();
  }
  disc(g, 0, -29, 5, '#9c2f27');
  g.restore();
}

export function drawFire(g: Ctx, x: number, y: number, now: number, lit: boolean): void {
  shadow(g, x, y + 8, 20);
  g.strokeStyle = '#6d4a2c';
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - 13, y + 8);
  g.lineTo(x + 13, y + 1);
  g.moveTo(x + 13, y + 8);
  g.lineTo(x - 13, y + 1);
  g.stroke();
  if (!lit) return;
  disc(g, x, y - 4, 34 + Math.sin(now / 130) * 2, 'rgba(255,190,90,0.22)');
  emojiAt(g, '🔥', x, y - 9 + Math.sin(now / 90), 26);
}

export function drawSignpost(g: Ctx, x: number, y: number, title: string): void {
  shadow(g, x, y, 9);
  g.fillStyle = '#7a5a3a';
  g.fillRect(x - 2.5, y - 26, 5, 27);
  g.font = '800 13px system-ui, sans-serif';
  const w = g.measureText(title).width + 18;
  g.fillStyle = '#7a5a3a';
  g.beginPath();
  g.roundRect(x - w / 2 - 2, y - 46, w + 4, 25, 6);
  g.fill();
  g.fillStyle = '#f3dfb4';
  g.beginPath();
  g.roundRect(x - w / 2, y - 44, w, 21, 5);
  g.fill();
  textAt(g, title, x, y - 33, 13, '#4a3520', false);
}

/** 싸움터: 둘레를 어둡게 하고, 둘 사이에서 테두리가 퍼져 나온다. k는 0(없음)~1(다 그어짐) */
export function drawRing(
  g: Ctx,
  view: { x: number; y: number; w: number; h: number },
  origin: { x: number; y: number },
  from: { x: number; y: number },
  k: number,
): void {
  const ease = 1 - (1 - k) ** 3;
  const mix = (a: number, b: number) => a + (b - a) * ease;
  const l = mix(from.x, origin.x + ARENA.left - 8);
  const r = mix(from.x, origin.x + ARENA.right + 8);
  const t = mix(from.y, origin.y + ARENA.top - 8);
  const b = mix(from.y, origin.y + ARENA.bottom + 8);
  const round = 46 * ease;
  g.fillStyle = `rgba(24,38,16,${0.42 * ease})`;
  g.beginPath();
  g.rect(view.x, view.y, view.w, view.h);
  g.roundRect(l, t, r - l, b - t, round);
  g.fill('evenodd');
  g.fillStyle = `rgba(236,222,170,${0.32 * ease})`;
  g.beginPath();
  g.roundRect(l, t, r - l, b - t, round);
  g.fill();
  g.strokeStyle = 'rgba(120,88,48,0.75)';
  g.lineWidth = 9;
  g.stroke();
  g.strokeStyle = '#f3dfae';
  g.lineWidth = 4;
  g.setLineDash([16, 10]);
  g.stroke();
  g.setLineDash([]);
}

/** 굴속에서 내 둘레가 보이는 반지름(px)과 그 밖의 어둡기 */
const LAMP = { near: 90, far: 330, dark: 0.78 };

/**
 * 필드마다의 공기(M8-08b). 안개골에는 안개가 흐르고, 굴속은 내 둘레만 밝다.
 * 어둠은 길을 감추지 않는다: 멀리 있는 모닥불과 빛나는 돌은 어둠 위로 비쳐 길잡이가 된다.
 */
export function paintAir(
  g: Ctx,
  view: { width: number; height: number },
  map: Pick<FieldDef, 'theme' | 'props'>,
  o: {
    cam: { x: number; y: number };
    now: number;
    me: { x: number; y: number };
    fire: { x: number; y: number } | null;
    /** 싸움터가 그어진 정도. 싸울 때는 밝힌다 */
    ring: number;
    /** 높은 산의 오늘 하늘 */
    sky?: string | undefined;
    /** 끝없는 굴 속. 어느 층이든 굴처럼 어둡다(M8-11a) */
    deep?: boolean;
  },
): void {
  const { cam, now } = o;
  if (o.sky === 'weather.snow' || o.sky === 'weather.blizzard')
    drawSnow(g, view, now, { cam, wild: o.sky === 'weather.blizzard' });
  const { width: w, height: h } = view;
  if (map.theme === 'mist') {
    // 구름 한 덩이마다 빠르기가 달라 깊이가 느껴진다
    for (let i = 0; i < 7; i++) {
      const span = w + 420;
      const drift = i * 211 + now * 0.011 * (1 + (i % 3) * 0.5) - cam.x * (0.6 + (i % 3) * 0.25);
      const x = (((drift % span) + span) % span) - 210;
      const tall = h + 200;
      const y = ((((i * 173 - cam.y * 0.8) % tall) + tall) % tall) - 100;
      g.fillStyle = `rgba(236,242,243,${(0.17 * (1 - o.ring * 0.6)).toFixed(3)})`;
      g.beginPath();
      g.ellipse(x, y, 190, 44, 0, 0, Math.PI * 2);
      g.ellipse(x + 70, y + 26, 130, 34, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  const night = map.theme === 'night';
  if (map.theme !== 'cave' && !night && !o.deep) return;
  const x = o.me.x - cam.x;
  const y = o.me.y - cam.y;
  // 달밤은 굴속보다 훨씬 밝다. 멀리까지 푸르스름하게 보인다
  const dim = (night && !o.deep ? 0.42 : LAMP.dark) * (1 - o.ring * 0.75);
  const dark = g.createRadialGradient(x, y, LAMP.near, x, y, LAMP.far);
  dark.addColorStop(0, 'rgba(10,16,28,0)');
  dark.addColorStop(0.55, `rgba(10,16,28,${(dim * 0.5).toFixed(3)})`);
  dark.addColorStop(1, `rgba(10,16,28,${dim.toFixed(3)})`);
  g.fillStyle = dark;
  g.fillRect(0, 0, w, h);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const glow = (gx: number, gy: number, r: number, rgb: string, a: number) => {
    const px = gx - cam.x;
    const py = gy - cam.y;
    if (px < -r || py < -r || px > w + r || py > h + r) return;
    const light = g.createRadialGradient(px, py, 0, px, py, r);
    light.addColorStop(0, `rgba(${rgb},${a.toFixed(3)})`);
    light.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = light;
    g.fillRect(px - r, py - r, r * 2, r * 2);
  };
  if (o.fire) glow(o.fire.x, o.fire.y, 130 + Math.sin(now / 140) * 5, '255,170,80', 0.5);
  for (const p of map.props)
    if (p.kind === 'crystal')
      glow(
        p.x,
        p.y - 12,
        58,
        '120,190,230',
        (0.34 + 0.08 * Math.sin(now / 700 + p.x)) * (1 - o.ring * 0.7),
      );
    else if (p.kind === 'moonbell')
      glow(p.x, p.y - 14, 44, '240,235,150', 0.26 + 0.07 * Math.sin(now / 900 + p.x));
    else if (p.kind === 'moon') glow(p.x, p.y, 190, '200,210,255', 0.42);
    else if (night && p.kind === 'lamp') glow(p.x, p.y - 40, 90, '255,190,100', 0.42);
  // 반딧불이
  for (let i = 0; night && i < 14; i++) {
    const fx = i * 197 + Math.sin(now / 2300 + i * 2) * 60;
    const fy = i * 131 + Math.cos(now / 1900 + i) * 40;
    const px = (((fx - cam.x) % (w + 40)) + w + 40) % (w + 40);
    const py = (((fy - cam.y) % (h + 40)) + h + 40) % (h + 40);
    const lit = Math.max(0, Math.sin(now / 620 + i * 1.7));
    glow(px + cam.x, py + cam.y, 11, '225,245,140', 0.75 * lit);
  }
  g.restore();
}

/** 짐을 지고 가다 만나는 일(core/road)의 모습. 다리는 고친 뒤에도 남는다 */
export function drawRoad(
  g: Ctx,
  id: RoadEventId,
  x: number,
  y: number,
  now: number,
  done: boolean,
): void {
  const bob = Math.sin(now / 260) * 2;
  const mark = () => {
    if (!done) textAt(g, id === 'path' ? '?' : '!', x, y - 58 + bob, 26, '#d9480f');
  };
  g.save();
  switch (id) {
    case 'bridge': {
      // 마른 도랑과 그 위의 널다리
      g.fillStyle = '#6d8f9c';
      g.strokeStyle = '#5a4a35';
      g.lineWidth = 4;
      g.beginPath();
      g.ellipse(x, y, 88, 24, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      for (let i = -3; i <= 3; i++) {
        if (!done && Math.abs(i) < 2) continue;
        g.save();
        g.translate(x + i * 15, y);
        g.rotate(done ? 0 : i * 0.09);
        g.fillStyle = '#b0834f';
        g.fillRect(-6, -34, 12, 68);
        g.strokeStyle = '#6b4a2b';
        g.lineWidth = 2;
        g.strokeRect(-6, -34, 12, 68);
        g.restore();
      }
      break;
    }
    case 'bandits':
      for (const [dx, dy, arm, hat, shirt] of [
        [-30, -4, 'bow', 'scarf', '#4d6b3c'],
        [30, -2, 'net', 'none', '#5b4b7a'],
        [0, 8, 'club', 'scarf', '#7a5c3e'],
      ] as const) {
        shadow(g, x + dx, y + dy + 16, 14);
        const raise = 0.5 + Math.sin(now / 260 + dx) * 0.4;
        foeAt(g, { emoji: '', look: { shirt, hat }, arm }, x + dx, y + dy, 42, { raise });
      }
      break;
    case 'caravan':
      // 매여 있는 소와 짐수레, 그 앞을 막아선 도적 둘
      shadow(g, x - 6, y + 14, 30);
      emojiAt(g, '🐂', x + 22, y - 8, 36);
      emojiAt(g, '📦', x - 16, y - 12, 24);
      emojiAt(g, '📦', x - 34, y - 6, 24);
      emojiAt(g, '📦', x - 25, y - 28, 22);
      if (done) break;
      for (const [dx, arm, shirt] of [
        [-52, 'club', '#7a5c3e'],
        [52, 'bow', '#4d6b3c'],
      ] as const) {
        shadow(g, x + dx, y + 24, 14);
        const raise = 0.5 + Math.sin(now / 260 + dx) * 0.4;
        foeAt(g, { emoji: '', look: { shirt, hat: 'scarf' }, arm }, x + dx, y + 8, 42, { raise });
      }
      break;
    case 'raccoons':
      for (const [dx, dy, size, at] of [
        [-30, -4, 28, 0],
        [30, 0, 28, 2],
        [0, 8, 36, 4],
      ] as const) {
        shadow(g, x + dx, y + dy + size * 0.4, size * 0.4);
        emojiAt(g, '🦝', x + dx, y + dy + Math.sin(now / 200 + at) * 2, size);
      }
      break;
    case 'trader':
      shadow(g, x, y + 16, 20);
      emojiAt(g, '🐂', x + 28, y, 34);
      emojiAt(g, '🧔', x - 8, y - 4 + bob, 34);
      emojiAt(g, '🧳', x - 32, y + 8, 22);
      break;
    case 'rain':
      emojiAt(g, '🛖', x, y - 6, 58);
      g.strokeStyle = 'rgba(70,110,150,0.55)';
      g.lineWidth = 2;
      for (let i = 0; i < 26; i++) {
        const rx = x - 120 + ((i * 53) % 240);
        const ry = y - 110 + ((i * 37 + now / 3) % 160);
        g.beginPath();
        g.moveTo(rx, ry);
        g.lineTo(rx - 4, ry + 13);
        g.stroke();
      }
      break;
    case 'child':
      shadow(g, x, y + 14, 12);
      emojiAt(g, '🧒', x, y + bob * 0.5, 32);
      emojiAt(g, '💧', x + 14, y - 8 + ((now / 40) % 16), 11);
      break;
    case 'path':
      emojiAt(g, '🌿', x - 20, y + 2, 32);
      emojiAt(g, '🌿', x + 20, y + 2, 32);
      g.fillStyle = 'rgba(60,45,25,0.55)';
      g.beginPath();
      g.ellipse(x, y, 12, 20, 0, 0, Math.PI * 2);
      g.fill();
      break;
  }
  mark();
  g.restore();
}

/** 철에만 열리는 길의 들머리(M9-50b): 매인 뗏목 / 언 물가의 팻말 / 낙엽 더미 밑의 굴 */
export function drawWay(
  g: Ctx,
  id: 'way.raft' | 'way.ice' | 'way.leaf',
  x: number,
  y: number,
  now: number,
): void {
  const bob = isCalm() ? 0 : Math.sin(now / 520);
  if (id === 'way.raft') {
    g.strokeStyle = '#8b6b3c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x + 34, y + 24);
    g.quadraticCurveTo(x + 22, y + 20, x + 14, y + bob * 2);
    g.stroke();
    g.fillStyle = '#6a4a2c';
    g.fillRect(x + 31, y + 8, 7, 24);
    for (let i = -2; i <= 2; i++) {
      g.fillStyle = i % 2 ? '#a9753d' : '#bb8748';
      g.beginPath();
      g.roundRect(x - 34 + Math.abs(i) * 2, y + i * 9 - 5 + bob * 2, 60 - Math.abs(i) * 4, 10, 5);
      g.fill();
    }
    g.fillStyle = '#e8d3a0';
    for (const dx of [-22, 10]) g.fillRect(x + dx, y - 22 + bob * 2, 4, 44);
    emojiAt(g, '🐸', x - 6, y - 14 + bob * 3, 19);
  } else if (id === 'way.ice') {
    g.fillStyle = '#cfe8f4';
    g.beginPath();
    g.ellipse(x, y, 92, 34, 0, 0, 7);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.beginPath();
    for (const [dx, dy] of [
      [-50, 8],
      [-12, -10],
      [34, 6],
    ] as const) {
      g.moveTo(x + dx - 13, y + dy + 6);
      g.lineTo(x + dx + 13, y + dy - 6);
    }
    g.stroke();
    g.fillStyle = '#7a5a36';
    g.fillRect(x + 50, y - 12, 6, 38);
    g.fillStyle = '#d8b47c';
    g.beginPath();
    g.roundRect(x + 30, y - 38, 46, 28, 5);
    g.fill();
    emojiAt(g, '⛸️', x + 53, y - 24, 19);
  } else {
    for (const [dx, dy, r, c] of [
      [-34, -4, 21, '#a8562a'],
      [34, -4, 21, '#b5642e'],
      [-18, -28, 22, '#c9752f'],
      [19, -29, 21, '#d6913a'],
      [0, -40, 18, '#c0602b'],
    ] as const)
      disc(g, x + dx, y + dy, r, c);
    hole(g, x, y, 22, 30);
    for (let i = 0; i < 6; i++) {
      // 굴에서 새어 나오는 바람에 낙엽이 날린다
      const k = isCalm() ? i / 6 : (now / 2200 + i / 6) % 1;
      g.globalAlpha = Math.sin(k * Math.PI);
      g.fillStyle = i % 2 ? '#e8a23a' : '#d9662b';
      g.beginPath();
      g.ellipse(x + (i - 2.5) * 11 * (0.4 + k), y - 8 + k * 38, 7, 4, k * 8 + i, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  }
}
