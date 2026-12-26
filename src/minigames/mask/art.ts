/** 도적 옷(M9-109)의 그림: 옷 입은 나와 강아지, 절하는 졸개, 코 고는 두목, 문과 길목, 솥뚜껑. 좌표는 땅의 것 */
import type { Look } from '../../data/schema';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import type { Point } from '../../world/walk';
import { LOOKS } from '../cart/art';
import { disc, textAt } from '../duel/draw';
import type { Bump } from './greet';
import { CHIEF, GATE, LINE, NECK } from './land';
import type { Barrel, Chaser } from './run';
import { BOW, type Bower } from './play';

const TAU = Math.PI * 2;
export const FEET = 14;
const CLOTH = '#4a4038';
const HOOD = '#1f1c1b';
const IRON = '#2f2f33';
const MINE: Look = { shirt: CLOTH, hat: 'none' };
/** 옷을 입기 전 */
const PLAIN: Look = { shirt: '#2f6f8f', hat: 'straw' };
const GANG: readonly Look[] = [
  { shirt: '#6b5a48', hat: 'none' },
  { shirt: '#5a6048', hat: 'scarf' },
  { shirt: '#6b4a48', hat: 'none' },
];
export const gangLook = (id: number): Look => GANG[id % GANG.length]!;
export const BRO = ['kku', 'sal', 'deop'] as const;

function line(g: Ctx, color: string, wide: number, ...at: number[]) {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < at.length; i += 2) g.lineTo(at[i]!, at[i + 1]!);
  g.stroke();
}
function oval(g: Ctx, x: number, y: number, rx: number, ry: number, color: string, turn = 0) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, TAU);
  g.fill();
}

/** 검은 두건: 이마를 덮고 뒤에 매듭 */
function hood(g: Ctx, face: number, flap = 0) {
  g.fillStyle = HOOD;
  g.beginPath();
  g.arc(0, -14, 9, Math.PI * 1.02, -Math.PI * 0.02);
  g.closePath();
  g.fill();
  g.fillRect(-9, -16.5, 18, 3);
  g.beginPath();
  g.moveTo(-face * 7, -17);
  g.lineTo(-face * 16, -20 - flap);
  g.lineTo(-face * 13, -15);
  g.lineTo(-face * 17, -11 + flap);
  g.fill();
}

// ── 솥뚜껑 ───────────────────────────────────────────

export function drawLid(g: Ctx, x: number, y: number, r: number, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  oval(g, 0, 1.5, r, r * 0.92, '#17171a');
  oval(g, 0, 0, r, r * 0.9, IRON);
  g.strokeStyle = '#55555c';
  g.lineWidth = 1.6;
  g.beginPath();
  g.ellipse(0, 0, r * 0.68, r * 0.6, 0, 0, TAU);
  g.stroke();
  oval(g, -r * 0.4, -r * 0.42, r * 0.2, r * 0.1, 'rgba(255,255,255,0.35)', -0.6);
  oval(g, 0, 0, r * 0.22, r * 0.2, '#6b6b73');
  oval(g, -1, -1, r * 0.1, r * 0.08, '#a5a5ad');
  g.restore();
}

// ── 나와 강아지 ─────────────────────────────────────────

export interface MePose {
  worn: boolean;
  /** 0~1: 입느라 도는 중 */
  spin: number;
  moving: boolean;
  running: boolean;
  toe: boolean;
  face: number;
  up: boolean;
  /** 솥뚜껑을 들고 있나, 친 지 얼마나 됐나 */
  lid: boolean;
  rang: number;
  rolled: number;
  hum: number;
  /** 던져져 날아가는 높이와 돈 각 */
  lift: number;
  turned: number;
  sit: boolean;
  bump: { id: Bump; k: number } | null;
}
export function drawMe(g: Ctx, p: Point, o: MePose, now: number) {
  const { face } = o;
  const pace = o.toe ? 190 : o.running ? 62 : 105;
  const swing = o.moving ? Math.sin(now / pace) : 0;
  shadow(g, p.x, p.y + FEET, Math.max(4, 12 - o.lift / 12));
  g.save();
  g.translate(p.x, p.y - o.lift);
  if (o.rolled > 0) {
    g.translate(0, 5);
    g.rotate(o.rolled * TAU * face);
    g.scale(0.86, 0.78);
  }
  if (o.turned) g.rotate(o.turned);
  if (o.sit) {
    g.translate(0, 6);
    g.scale(1.12, 0.8);
  }
  // 옷을 입으면 걸음부터 바뀐다: 어깨를 흔드는 팔자걸음
  if (o.worn && o.moving && !o.toe && o.rolled <= 0) {
    g.translate(swing * 3, 0);
    g.rotate(swing * (o.running ? 0.1 : 0.07));
  }
  if (o.toe) {
    g.translate(0, o.moving ? -Math.abs(swing) * 3 : 0);
    g.scale(0.96, o.moving ? 1.05 : 0.97);
  }
  if (o.spin > 0) g.scale(Math.cos(o.spin * TAU) || 0.02, 1);
  if (o.hum < 420) {
    // 에헴: 가슴을 내민다
    const k = Math.sin((o.hum / 420) * Math.PI);
    g.scale(1 + k * 0.16, 1 + k * 0.08);
    g.translate(0, -k * 2);
  }
  const lidUp = o.lid && o.rang < 260;
  if (o.lid && !lidUp) drawLid(g, -face * 7, -3, 17);
  const body = () => {
    drawFigure(g, o.worn ? MINE : PLAIN, {
      look: o.sit ? 0 : o.up ? 0 : face,
      step: o.lift > 0 ? Math.sin(now / 40) : swing,
      back: o.up && !o.bump,
      blink: o.sit || o.hum < 420,
    });
    if (!o.worn) return;
    // 눈 밑의 검댕
    if (!o.up) line(g, 'rgba(20,16,14,0.7)', 2, face * 2.4 - 5, -9.5, face * 2.4 + 5, -9.5);
    hood(g, face, o.moving ? swing * 2 : 0);
  };
  if (o.bump) drawBumper(g, o.bump.id, o.bump.k, MINE, body);
  else body();
  if (lidUp) {
    const k = o.rang / 260;
    drawLid(g, 0, -34 - Math.sin(k * Math.PI) * 6, 18, Math.sin(o.rang / 18) * 0.2 * (1 - k));
    line(g, CLOTH, 5, -8, -4, -11, -26);
    line(g, CLOTH, 5, 8, -4, 11, -26);
  }
  g.restore();
}

export function drawPuppyHere(
  g: Ctx,
  p: Point & { face: number; moving: boolean },
  o: { worn: boolean; carry: boolean; lift: number; turned: number; sniff: boolean },
  now: number,
) {
  shadow(g, p.x, p.y + FEET, Math.max(3, 10 - o.lift / 12));
  g.save();
  g.translate(p.x + (o.sniff ? Math.sin(now / 24) * 1.2 : 0), p.y + FEET - o.lift);
  if (o.turned) {
    g.translate(0, -10);
    g.rotate(o.turned);
    g.translate(0, 10);
  }
  drawPup(g, 'pup', 0, 0, now, { face: p.face, moving: p.moving, sit: !p.moving, bare: true });
  if (o.worn) {
    // 작은 두건
    g.fillStyle = HOOD;
    const x = p.face * 8;
    const y = p.moving ? -20 : -22;
    g.beginPath();
    g.arc(x, y, 6.2, Math.PI, 0);
    g.fill();
    g.beginPath();
    g.moveTo(x - p.face * 5, y - 1);
    g.lineTo(x - p.face * 12, y - 4);
    g.lineTo(x - p.face * 11, y + 3);
    g.fill();
  }
  if (o.carry) drawOutfit(g, p.face * 15, -8, 0.7);
  g.restore();
}
export function drawOutfit(g: Ctx, x: number, y: number, k = 1, sway = 0) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.rotate(sway);
  g.fillStyle = CLOTH;
  g.beginPath();
  g.moveTo(-15, -3);
  g.lineTo(-6, -4);
  g.lineTo(0, 1);
  g.lineTo(6, -4);
  g.lineTo(15, -3);
  g.lineTo(17, 9);
  g.lineTo(10, 9);
  g.lineTo(10, 25);
  g.lineTo(-10, 25);
  g.lineTo(-10, 9);
  g.lineTo(-17, 9);
  g.fill();
  line(g, '#8d7a5c', 2.4, -10, 15, 10, 15);
  line(g, '#6a5d50', 1.8, -5, -3, 2, 7);
  g.restore();
}
export function drawClothesline(g: Ctx, at: Point | null, now: number) {
  const { x0, x1, y } = LINE;
  for (const x of [x0, x1]) {
    shadow(g, x, y + 24, 6);
    line(g, '#7a5a3a', 4, x, y + 24, x, y - 28);
    line(g, '#7a5a3a', 3, x - 6, y - 24, x + 6, y - 24);
  }
  g.strokeStyle = '#d8c9a4';
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(x0, y - 25);
  g.quadraticCurveTo((x0 + x1) / 2, y - 15, x1, y - 25);
  g.stroke();
  const wave = Math.sin(now / 520) * 0.06;
  // 구멍 난 버선과 잠방이
  g.save();
  g.translate(772, y - 20);
  g.rotate(wave * 1.6);
  g.fillStyle = '#f1ead9';
  g.fillRect(-3, 0, 6, 13);
  g.fillRect(-3, 9, 11, 5);
  disc(g, 5, 12, 1.8, '#8a7a5a');
  g.restore();
  g.save();
  g.translate(832, y - 21);
  g.rotate(-wave);
  g.fillStyle = '#c94f4f';
  g.fillRect(-8, 0, 16, 7);
  g.fillRect(-8, 5, 6, 11);
  g.fillRect(2, 5, 6, 11);
  disc(g, -3, 5, 1.6, '#ffe3e3');
  disc(g, 4, 9, 1.6, '#ffe3e3');
  g.restore();
  if (!at) return;
  drawOutfit(g, 802, y - 15, 1.05, wave);
  g.fillStyle = HOOD;
  g.beginPath();
  g.roundRect(797, y - 27, 11, 6, 3);
  g.fill();
}

// ── 절 ────────────────────────────────────────────

/** 허리를 꺾은 만큼(0~1) */
export function bent(b: Bower, t: number, stuck: boolean): number {
  const age = t - b.at;
  const hold = b.deep ? BOW.deep : BOW.hold;
  if (age < BOW.ms) return Math.sin(((age / BOW.ms) * Math.PI) / 2);
  if (stuck || age < BOW.ms + hold) return 1;
  return Math.max(0, 1 - (age - BOW.ms - hold) / 240);
}
export interface BowPose {
  look: Look;
  k: number;
  deep: boolean;
  /** 나를 보는 쪽 */
  side: number;
  sx?: number;
  sy?: number;
  blink?: boolean;
  step?: number;
}
/** 허리에서 꺾는다: 다리는 그대로, 위 절반만 돌린다 */
export function drawBow(g: Ctx, x: number, y: number, o: BowPose) {
  shadow(g, x, y + FEET, 12 * (o.sx ?? 1));
  g.save();
  g.translate(x, y + FEET);
  g.scale(o.sx ?? 1, o.sy ?? 1);
  g.translate(0, -FEET);
  if (o.k < 0.02) {
    drawFigure(g, o.look, { look: o.side, blink: o.blink ?? false, step: o.step ?? 0 });
    g.restore();
    return;
  }
  line(g, '#4a3b2a', 5, -4, 5, -4, 14);
  line(g, '#4a3b2a', 5, 4, 5, 4, 14);
  g.translate(0, 6);
  g.rotate(o.side * o.k * (o.deep ? 1.95 : 1.5));
  g.translate(0, -6);
  g.save();
  g.beginPath();
  g.rect(-40, -70, 80, 79);
  g.clip();
  drawFigure(g, o.look, { look: o.side * 0.4, blink: true });
  g.restore();
  // 두 손은 앞으로 모은다
  const arm = o.side * 6;
  line(g, o.look.shirt, 4.5, arm, -3, arm + o.side * 7, 3);
  g.restore();
  if (o.k > 0.9) {
    // 바닥을 쓴 숨
    g.globalAlpha = 0.35;
    disc(g, x + o.side * (o.deep ? 21 : 27), y + 15, 3.4, '#e9dcc0');
    g.globalAlpha = 1;
  }
}
/** 창 두 자루가 X로 막아선다. k: 0 비켜섬 ~ 1 막음 */
export function drawSpears(g: Ctx, a: Point, b: Point, k: number) {
  for (const [p, s] of [
    [a, 1],
    [b, -1],
  ] as const) {
    const x = p.x + s * 11;
    const tilt = s * (0.05 + k * 0.92);
    g.save();
    g.translate(x, p.y + 12);
    g.rotate(tilt);
    line(g, '#7a5a3a', 3.4, 0, 0, 0, -66);
    g.fillStyle = '#c3ccd4';
    g.beginPath();
    g.moveTo(-4, -64);
    g.lineTo(0, -80);
    g.lineTo(4, -64);
    g.fill();
    line(g, '#c94f4f', 3, 0, -63, 4, -56);
    g.restore();
  }
}

/** 마당의 셋이 하던 짓 */
export function drawJob(g: Ctx, x: number, y: number, job: string, now: number, busy: boolean) {
  if (job === 'potato') {
    oval(g, x + 21, y + 11, 11, 5, '#8a6a44');
    for (const [dx, dy] of [
      [16, 7],
      [23, 6],
      [20, 3],
      [27, 9],
    ] as const)
      oval(g, x + dx, y + dy, 4.4, 3.4, '#d9b06a');
    if (busy) {
      oval(g, x + 11, y + 1, 4.6, 3.8, '#efd08f');
      const k = Math.sin(now / 120) * 3;
      line(g, '#c3ccd4', 2.4, x + 5 + k, y - 1, x + 12 + k, y - 3);
    }
  } else if (job === 'arm') {
    // 제 왼팔과 오른팔이 겨룬다
    if (!busy) return;
    const k = Math.sin(now / 380) * 5 + Math.sin(now / 47) * 0.9;
    line(g, '#6b4a48', 4.6, x - 9, y - 2, x + k - 3, y - 9);
    line(g, '#6b4a48', 4.6, x + 9, y - 2, x + k + 3, y - 9);
    disc(g, x + k, y - 10, 4, '#f7d9b9');
    if (now % 900 < 500) disc(g, x + 11, y - 21, 2.2, '#74c0fc');
  } else drawCat(g, x + 20, y + 8, now, busy);
}
export function drawCat(g: Ctx, x: number, y: number, now: number, calm = true) {
  const tail = Math.sin(now / (calm ? 420 : 90)) * 5;
  line(g, '#e08a3c', 3.4, x + 8, y + 2, x + 15, y - 3, x + 14 + tail * 0.5, y - 12);
  oval(g, x, y + 1, 10, 6.4, '#e89a4c');
  disc(g, x - 8, y - 4, 5.6, '#e89a4c');
  g.fillStyle = '#e89a4c';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(x - 8 + s * 4.6, y - 5);
    g.lineTo(x - 8 + s * 4.4, y - 13);
    g.lineTo(x - 8 + s * 0.6, y - 9);
    g.fill();
  }
  for (const s of [-1, 1])
    if (calm) line(g, '#5a3a1e', 1.3, x - 8 + s * 2.4 - 1.3, y - 4, x - 8 + s * 2.4 + 1.3, y - 4);
    else disc(g, x - 8 + s * 2.4, y - 4.6, 1.8, '#2b2118');
  line(g, '#c06f28', 1.6, x - 1, y - 4, x - 1, y + 1);
  line(g, '#c06f28', 1.6, x + 4, y - 4, x + 4, y + 1);
}

// ── 어깨 인사 ─────────────────────────────────────────

/**
 * 부딪칠 데를 내민 몸. 어깨는 왼쪽으로 기울고, 팔꿈치는 오른쪽으로 꺾고, 엉덩이는 돌아서 내민다.
 * k: 내민 만큼. 부딪칠 데에 주황 별이 붙는다
 */
export function drawBumper(
  g: Ctx,
  id: Bump,
  k: number,
  look: Look,
  body: (() => void) | null = null,
  mark = true,
) {
  g.save();
  if (id === 'shoulder') {
    g.translate(-k * 5, 0);
    g.rotate(-k * 0.42);
    (body ?? (() => drawFigure(g, look, { look: -1 })))();
    oval(g, -10, -4, 5 * k, 5.4 * k, look.shirt);
    if (mark) star(g, -16, -6, 6.5 * k);
  } else if (id === 'elbow') {
    g.translate(k * 2, 0);
    g.rotate(k * 0.12);
    (body ?? (() => drawFigure(g, look, { look: 1 })))();
    line(g, look.shirt, 6, 8, -4, 8 + k * 14, -7);
    line(g, look.shirt, 5.4, 8 + k * 14, -7, 8 + k * 4, -14);
    disc(g, 8 + k * 3, -15, 3.2, '#f7d9b9');
    if (mark) star(g, 12 + k * 15, -6, 6.5 * k);
  } else {
    // 돌아서서 엉덩이
    g.rotate(k * 0.2);
    drawFigure(g, look, { back: true });
    g.fillStyle = look.shirt;
    g.beginPath();
    g.ellipse(-4 - k, 7 + k, 6 + k * 2.5, 6 + k * 2, 0, 0, TAU);
    g.ellipse(5 + k, 7 + k, 6 + k * 2.5, 6 + k * 2, 0, 0, TAU);
    g.fill();
    line(g, 'rgba(0,0,0,0.35)', 1.6, 0.5, 3, 0.5, 13);
    if (mark) star(g, 15 + k * 2, 9, 6.5 * k);
  }
  g.restore();
}
function star(g: Ctx, x: number, y: number, r: number) {
  if (r < 0.5) return;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    const far = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }
  g.closePath();
  g.lineWidth = 2.4;
  g.strokeStyle = '#fff';
  g.stroke();
  g.fillStyle = '#f08c1a';
  g.fill();
}
export function drawBro(
  g: Ctx,
  i: 0 | 1 | 2,
  x: number,
  y: number,
  o: {
    bump?: { id: Bump; k: number } | null;
    bow?: number;
    step?: number;
    side?: number;
    asks?: boolean;
  },
  now: number,
) {
  const { look, sx, sy } = LOOKS[BRO[i]!];
  if (o.bow) {
    drawBow(g, x, y, { look, k: o.bow, deep: true, side: o.side ?? 1, sx, sy });
    return;
  }
  shadow(g, x, y + FEET, 12 * sx);
  g.save();
  g.translate(x, y + FEET);
  g.scale(sx, sy);
  g.translate(0, -FEET);
  if (o.bump) drawBumper(g, o.bump.id, o.bump.k, look);
  else
    drawFigure(g, look, {
      look: o.side ?? 0,
      step: o.step ?? 0,
      // 막내는 늘 존다
      blink: i === 0 && !o.asks && now % 2100 < 700,
    });
  g.restore();
}

// ── 문과 길목 ─────────────────────────────────────────

/** 통나무 문 두 짝. k: 0 닫힘 ~ 1 열림 */
export function drawGateDoor(g: Ctx, k: number) {
  const half = (GATE.right - GATE.left) / 2;
  for (const s of [-1, 1]) {
    const hinge = s < 0 ? GATE.left : GATE.right;
    const wide = half * (1 - k * 0.78);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const w = wide / n;
      const x = hinge - s * (i + 0.5) * w;
      const drop = k * (i / n) * 16;
      g.fillStyle = i % 2 ? '#7d5a35' : '#8f6a40';
      g.beginPath();
      g.moveTo(x - w / 2, GATE.y + 12 + drop);
      g.lineTo(x - w / 2, GATE.y - 34 + drop);
      g.lineTo(x, GATE.y - 44 + drop);
      g.lineTo(x + w / 2, GATE.y - 34 + drop);
      g.lineTo(x + w / 2, GATE.y + 12 + drop);
      g.fill();
    }
    g.fillStyle = '#5a3f22';
    for (const y of [-22, 0]) {
      g.beginPath();
      g.moveTo(hinge, GATE.y + y);
      g.lineTo(hinge - s * wide, GATE.y + y + k * 14);
      g.lineTo(hinge - s * wide, GATE.y + y + 5 + k * 14);
      g.lineTo(hinge, GATE.y + y + 5);
      g.fill();
    }
  }
}
/** 빗장. 막내가 매달려 있다. shook: 뎅에 튄 뒤 지난 시간 */
export function drawBolt(g: Ctx, rings: number, shook: number, fly: number, now: number) {
  const jump = shook < 360 ? Math.sin((shook / 360) * Math.PI) * 14 : 0;
  g.save();
  g.translate(GATE.x, GATE.y - 12 - jump - fly * 160 + fly * fly * 90);
  g.rotate((shook < 360 ? Math.sin(shook / 24) * 0.06 : 0) + fly * 4 + rings * 0.05);
  line(g, '#4a3118', 15, -84, 0, 84, 0);
  line(g, '#a87840', 10, -84, -1, 84, -1);
  line(g, '#c79a5c', 2, -80, -4, 80, -4);
  g.restore();
  if (fly > 0) return;
  // 막내가 두 손으로 매달려 버둥댄다
  const { look, sx, sy } = LOOKS.kku;
  g.save();
  g.translate(GATE.x + 34, GATE.y + 14 - jump);
  g.rotate(Math.sin(now / 130) * 0.16);
  g.scale(sx, sy);
  line(g, look.shirt, 5, -8, -4, -9, -28);
  line(g, look.shirt, 5, 8, -4, 9, -28);
  drawFigure(g, look, { step: Math.sin(now / 90), blink: false });
  g.restore();
}
/** 길목에 팔을 벌리고 늘어선 다섯(인사 전에는 둘) */
export function drawNeck(
  g: Ctx,
  state: 'two' | 'stand' | 'ears' | 'passed' | 'aside',
  age: number,
  now: number,
) {
  const n = state === 'two' || state === 'aside' ? 2 : 5;
  for (let i = 0; i < n; i++) {
    const x =
      state === 'aside'
        ? NECK.x + (i ? 60 : -60)
        : n === 2
          ? NECK.x + (i ? 30 : -30)
          : NECK.x + (i - 2) * 37;
    const y = n === 2 ? 572 : NECK.y + 2;
    const look = gangLook(i + 1);
    shadow(g, x, y + FEET, 12);
    g.save();
    g.translate(x, y);
    if (state === 'ears' || (state === 'passed' && age < 1400)) {
      const down = state === 'ears';
      g.translate(Math.sin(now / 30 + i) * (down ? 1.4 : 0), down ? 5 : 0);
      if (down) g.scale(1.08, 0.82);
      drawFigure(g, look, { blink: down, back: !down });
      if (down) ears(g, look);
      g.restore();
      continue;
    }
    if (state !== 'aside') {
      const sway = Math.sin(now / 170 + i) * 2;
      // 가랑이를 벌리고 선다
      line(g, '#4a3b2a', 5, -4, 5, -9, 14);
      line(g, '#4a3b2a', 5, 4, 5, 9, 14);
      line(g, look.shirt, 5.4, -7, -3, -19, -6 + sway);
      line(g, look.shirt, 5.4, 7, -3, 19, -6 - sway);
      disc(g, -20, -6 + sway, 3, '#f7d9b9');
      disc(g, 20, -6 - sway, 3, '#f7d9b9');
    }
    drawFigure(g, look, { look: state === 'aside' ? (i ? -1 : 1) : 0 });
    g.restore();
  }
}
function ears(g: Ctx, look: Look) {
  for (const s of [-1, 1]) {
    line(g, look.shirt, 5, s * 8, -2, s * 12, -11);
    disc(g, s * 9, -13, 3.6, '#f7d9b9');
  }
}

// ── 두목 ──────────────────────────────────────────

export interface ChiefPose {
  phase: 'loud' | 'catch' | 'quiet' | 'woken';
  /** 그 때가 시작하고 지난 시간 */
  age: number;
  brows: number;
  lid: boolean;
  /** 솥뚜껑이 들린 만큼 */
  hold: number;
}
/** 배가 부푼 만큼: 드르렁에 숨을 따라 오르내리고, 컥에서 부푼 채 멈추고, 조용할 때는 꺼진 채 멎는다 */
export const bellyOf = (o: ChiefPose): number =>
  o.phase === 'loud'
    ? 1 + 0.13 * (0.5 - 0.5 * Math.cos((o.age / 900) * TAU))
    : o.phase === 'catch'
      ? 1.16
      : 0.98;
function tiger(g: Ctx, w: number, h: number) {
  g.save();
  g.clip();
  for (let i = 0; i < 5; i++) {
    const y = -h * 0.8 + (i * h * 1.6) / 4;
    line(g, '#3a2a18', 3, -w, y - 3, -w * 0.35, y + 2);
    line(g, '#3a2a18', 3, w, y - 3, w * 0.35, y + 2);
  }
  g.restore();
}
export function drawBed(g: Ctx) {
  oval(g, CHIEF.x, CHIEF.y + 16, 74, 31, '#7a5a3a');
  oval(g, CHIEF.x, CHIEF.y + 14, 68, 27, '#d6b178');
}
export function drawSleeper(g: Ctx, o: ChiefPose, now: number) {
  const { x, y } = CHIEF;
  // 가죽 깔개
  drawBed(g);
  const b = bellyOf(o);
  g.save();
  g.translate(x, y);
  // 발
  for (const s of [-1, 1]) {
    line(g, '#4a3b2a', 10, 24, 14 + s * 7, 44, 15 + s * 10);
    disc(g, 47, 14 + s * 11, 7, '#f7d9b9');
  }
  // 머리와 베개
  g.save();
  g.translate(-15, -2);
  g.scale(1.12, 1.12);
  oval(g, -38, 10, 18, 12, '#8c5a5a');
  disc(g, -34, 4, 15, '#f2cda8');
  g.fillStyle = '#3b2f26';
  g.beginPath();
  g.arc(-36, 1, 15.5, Math.PI * 0.75, Math.PI * 1.75);
  g.fill();
  // 수염
  g.fillStyle = '#4a3526';
  g.beginPath();
  g.ellipse(-26, 13, 12, 8, 0.4, 0, TAU);
  g.fill();
  const open = o.phase === 'loud' ? 2 + (b - 1) * 26 : o.phase === 'catch' ? 5 : 1;
  oval(g, -25, 10, 4, open, '#7a2f2f');
  if (o.phase === 'loud') {
    // 콧방울
    disc(g, -18, 2, 3 + (b - 1) * 34, 'rgba(190,228,250,0.75)');
  }
  // 눈썹: 꿈틀할 때마다 하나씩 치켜 올라간 채 남는다
  for (const [i, ex] of [-33, -22].entries()) {
    const up = o.brows > i ? 5 : 0;
    line(g, '#2b2118', 3.4, ex - 4, -3 - up, ex + 4, -4 - up * 1.4);
    if (o.brows > i) disc(g, ex, 2, 1.4, '#2b2118');
    else line(g, '#2b2118', 1.8, ex - 3, 2, ex + 3, 2);
  }
  g.restore();
  // 배
  g.fillStyle = '#e09a3a';
  g.beginPath();
  g.ellipse(9, 6 - (b - 1) * 34, 31 * (0.6 + b * 0.4), 24 * b * b, 0, 0, TAU);
  g.fill();
  g.save();
  g.translate(9, 6 - (b - 1) * 34);
  g.beginPath();
  g.ellipse(0, 0, 31 * (0.6 + b * 0.4), 24 * b * b, 0, 0, TAU);
  tiger(g, 34, 26 * b);
  g.restore();
  // 배꼽 위의 손
  line(g, '#c9833a', 9, -20, 12, -4, 20);
  disc(g, -1, 20, 5.6, '#f2cda8');
  if (o.lid) {
    const wob = o.phase === 'loud' ? Math.sin((o.age / 900) * TAU) * 0.09 : 0;
    const up = o.hold * 9;
    drawLid(
      g,
      12 + (o.hold > 0 ? Math.sin(now / 40) * o.hold : 0),
      -6 - (b - 1) * 62 - up,
      22,
      wob,
    );
  }
  g.restore();
  // 소리를 꺼도 알 수 있게 글자로도
  const k = (o.age % 900) / 900;
  if (o.phase === 'loud') {
    g.globalAlpha = 0.95;
    textAt(g, '드르렁', x - 56, y - 40 - k * 6, 15 + k * 9, '#4b6a8a');
    g.globalAlpha = 1;
  } else if (o.phase === 'catch') textAt(g, '컥', x - 56, y - 42, 32, '#f08c1a');
}
/** 벌떡 일어난 두목. 바지춤을 붙들고 있다 */
export function drawChiefUp(
  g: Ctx,
  x: number,
  y: number,
  o: { side: number; step: number; ears: boolean; pants: boolean; bed: boolean },
  now: number,
) {
  if (o.bed) drawBed(g);
  const look: Look = { shirt: '#c9833a', hat: 'none', beard: true };
  shadow(g, x, y + 20, 22);
  g.save();
  g.translate(x + (o.ears ? Math.sin(now / 24) * 2 : 0), y - 6);
  g.scale(1.75, 1.6 * (o.ears ? 0.88 : 1));
  drawFigure(g, look, { look: o.side, step: o.step, blink: o.ears });
  g.fillStyle = '#4a3526';
  g.beginPath();
  g.ellipse(o.side * 2.5, -7.5, 7, 4.2, 0, 0, TAU);
  g.fill();
  oval(g, o.side * 2.5, -8, 2.8, 1.8 + Math.abs(o.step), '#7a2f2f');
  line(g, '#2b2118', 2, o.side * 2.5 - 6, -18, o.side * 2.5 - 1.5, -16);
  line(g, '#2b2118', 2, o.side * 2.5 + 6, -18, o.side * 2.5 + 1.5, -16);
  // 배와 줄무늬
  g.save();
  g.translate(0, 2);
  g.fillStyle = '#e09a3a';
  g.beginPath();
  g.ellipse(0, 0, 11.5, 9.5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(0, 0, 11.5, 9.5, 0, 0, TAU);
  tiger(g, 13, 9);
  g.restore();
  if (o.ears) ears(g, look);
  else if (o.pants) {
    line(g, '#c9833a', 5, -9, -2, -7, 8);
    line(g, '#c9833a', 5, 9, -2, 7, 8);
    g.fillStyle = '#c94f4f';
    g.fillRect(-8, 8, 16, 5);
    disc(g, -3, 10, 1.2, '#ffe3e3');
    disc(g, 4, 11, 1.2, '#ffe3e3');
  } else {
    const a = Math.sin(now / 80) * 3;
    line(g, '#c9833a', 5, -9, -2, -15, -12 + a);
    line(g, '#c9833a', 5, 9, -2, 15, -12 - a);
  }
  g.restore();
}
export function drawBottle(g: Ctx, b: Point & { at: number; dir: number }, t: number) {
  const age = t - b.at;
  const k = Math.min(1, age / 900);
  const on = age < 900;
  const x = b.x + (age < 1e6 ? b.dir * 16 * (1 - (1 - k) ** 2) : 0);
  g.save();
  g.translate(x, b.y + 12);
  shadow(g, 0, 1, 9);
  g.rotate((on ? b.dir * k * 7 : 0) + (b.x % 3) - 1);
  g.fillStyle = '#5f7a4a';
  g.beginPath();
  g.roundRect(-8, -5, 13, 10, 4);
  g.fill();
  g.fillRect(4, -2.2, 6, 4.4);
  oval(g, 10.5, 0, 1.8, 3, '#c9a36a');
  oval(g, -3, -2.4, 3.4, 1.2, 'rgba(255,255,255,0.5)');
  g.restore();
}

// ── 쫓아오는 무리 ───────────────────────────────────────

export function drawChaser(g: Ctx, c: Chaser, now: number, me: Point, still = false) {
  if (c.mode === 'wait') return;
  if (c.chief) {
    drawChiefUp(
      g,
      c.x,
      c.y,
      {
        side: c.face,
        step: c.mode === 'run' && !still ? Math.sin(now / 70) : 0,
        ears: c.mode === 'ears',
        pants: c.mode !== 'cling',
        bed: false,
      },
      now,
    );
    return;
  }
  const look = gangLook(c.id);
  const runs = c.mode === 'run' || c.mode === 'astray';
  if (c.mode !== 'cling') shadow(g, c.x, c.y + FEET, 11);
  g.save();
  g.translate(c.x, c.y);
  if (c.mode === 'cling') {
    // 바짓가랑이를 붙들고 끌려온다
    const s = c.x < me.x ? 1 : -1;
    g.translate(-s * 5, 6);
    g.rotate(s * (0.9 + Math.sin(now / 60 + c.id) * 0.12));
    g.scale(0.86, 0.86);
    line(g, look.shirt, 5, -5, -4, -5, -19);
    line(g, look.shirt, 5, 5, -4, 5, -19);
    drawFigure(g, look, { step: Math.sin(now / 50 + c.id), look: s * 0.5 });
    g.restore();
    return;
  }
  if (c.mode === 'down') {
    g.translate(0, 9);
    g.rotate(c.face * 1.45);
    drawFigure(g, look, { blink: true });
    g.restore();
    for (let i = 0; i < 3; i++) {
      const a = now / 200 + (i * TAU) / 3;
      textAt(g, '★', c.x + Math.cos(a) * 13, c.y - 8 + Math.sin(a) * 4, 11, '#f5b301');
    }
    return;
  }
  if (c.mode === 'ears') {
    g.translate(Math.sin(now / 26 + c.id) * 1.6, 5);
    g.scale(1.08, 0.8);
    drawFigure(g, look, { blink: true });
    ears(g, look);
    g.restore();
    return;
  }
  if (still) {
    // 달래 앞이다. 멈춰 서서 숨만 몰아쉰다
    g.scale(1, 1 + Math.sin(now / 130 + c.id) * 0.04);
    drawFigure(g, look, { look: 0.8 });
    g.restore();
    return;
  }
  g.rotate(c.face * 0.16);
  drawFigure(g, look, { look: c.face, step: Math.sin(now / 58 + c.id * 2) });
  const up = Math.sin(now / 75 + c.id * 3) * 4;
  line(g, look.shirt, 5, -7, -3, -13, -14 + up);
  line(g, look.shirt, 5, 7, -3, 13, -14 - up);
  // 든 것이 저마다 다르다: 창, 주걱, 빈손, 고양이
  if (c.id % 4 === 0) {
    line(g, '#7a5a3a', 3, 13, -8 - up, 16, -38 - up);
    line(g, '#c3ccd4', 4.6, 16, -38 - up, 16.6, -45 - up);
  } else if (c.id % 4 === 1) {
    line(g, '#a87840', 3, -13, -14 + up, -15, -28 + up);
    oval(g, -15.4, -31 + up, 4, 5.4, '#c79a5c');
  } else if (c.id === 6) drawCat(g, 6, -30 - up, now, false);
  g.restore();
  if (runs && c.mode === 'astray') textAt(g, '?', c.x, c.y - 32, 17, '#f08c1a');
}
/** 뭉쳐 오는 먼지 덩이 */
export function drawDust(g: Ctx, gang: readonly Chaser[], now: number) {
  for (const c of gang) {
    if (c.mode !== 'run' && c.mode !== 'astray') continue;
    for (let i = 0; i < 3; i++) {
      const q = (now / 520 + i / 3 + c.id * 0.17) % 1;
      g.globalAlpha = 0.5 * (1 - q);
      disc(
        g,
        c.x - c.face * (6 + q * 16) + Math.sin(c.id * 5 + i) * 7,
        c.y + 13 - q * 13,
        5 + q * 11,
        i % 2 ? '#e8d6b0' : '#d3bd92',
      );
    }
  }
  g.globalAlpha = 1;
}
export function drawBarrel(g: Ctx, b: Barrel, t: number, now: number) {
  const left = b.at - t;
  if (left > 0) {
    // 굴러 올 길이 그늘지고, 술통이 하늘에서 떨어진다
    const k = 1 - left / 900;
    g.save();
    g.globalAlpha = 0.16 + 0.2 * k + (now % 220 < 110 ? 0.08 : 0);
    line(g, '#d43d3d', 32, b.x, b.y, b.x + b.dx * 300, b.y + b.dy * 300);
    g.restore();
    const lift = (1 - k) * 330;
    shadow(g, b.x, b.y + 10, 7 + k * 9);
    keg(g, b.x, b.y - lift, k * 9);
    return;
  }
  shadow(g, b.x, b.y + 13, 17);
  keg(g, b.x, b.y, b.turned);
}
function keg(g: Ctx, x: number, y: number, turned: number) {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#8f5f30';
  g.beginPath();
  g.roundRect(-18, -13, 36, 26, 9);
  g.fill();
  g.save();
  g.clip();
  // 도는 널빤지
  for (let i = 0; i < 4; i++) {
    const q = (turned / TAU + i / 4) % 1;
    line(g, '#6b4520', 2, -18, -13 + q * 26, 18, -13 + q * 26);
  }
  g.restore();
  line(g, '#4a4a50', 3.4, -10, -13, -10, 13);
  line(g, '#4a4a50', 3.4, 10, -13, 10, 13);
  g.restore();
}

// ── 달래와 저녁빛 ───────────────────────────────────────

export function drawDalle(g: Ctx, x: number, y: number, lid: boolean, talk: boolean, now: number) {
  shadow(g, x, y + FEET, 12);
  g.save();
  g.translate(x, y);
  const look: Look = { shirt: '#d9688a', hat: 'none' };
  drawFigure(g, look, { look: -1, blink: !talk && now % 3200 < 130 });
  // 앞치마와 땋은 머리
  g.fillStyle = '#fff6e0';
  g.beginPath();
  g.roundRect(-6.5, 0, 13, 10, 3);
  g.fill();
  line(g, '#3b2f26', 4, 7, -12, 11, -5, 9, 2);
  disc(g, 9, 3, 2.4, '#c94f4f');
  if (lid) {
    line(g, look.shirt, 5, -7, -3, -13, -18);
    drawLid(g, -14, -26, 15, Math.sin(now / 300) * 0.05);
  }
  g.restore();
}
/** 저녁빛 한 겹과 등잔 둘레의 밝은 데 */
export function drawEvening(g: Ctx, box: { x: number; y: number; w: number; h: number }) {
  g.fillStyle = 'rgba(40,20,50,0.12)';
  g.fillRect(box.x, box.y, box.w, box.h);
}
export function drawLight(g: Ctx, x: number, y: number, r: number, now: number) {
  const R = r * (1 + Math.sin(now / 210 + x) * 0.03);
  const halo = g.createRadialGradient(x, y, 4, x, y, R);
  halo.addColorStop(0, 'rgba(255,214,130,0.42)');
  halo.addColorStop(1, 'rgba(255,190,90,0)');
  g.fillStyle = halo;
  g.fillRect(x - R, y - R, R * 2, R * 2);
}
/** 뎅: 둥근 물결 셋 */
export function drawRings(g: Ctx, x: number, y: number, age: number) {
  for (let i = 0; i < 3; i++) {
    const q = (age - i * 70) / 320;
    if (q < 0 || q > 1) continue;
    g.globalAlpha = 1 - q;
    g.strokeStyle = i % 2 ? '#fff3bf' : '#ffd43b';
    g.lineWidth = 9 * (1 - q) + 2;
    g.beginPath();
    g.arc(x, y, 30 + 80 * (1 - (1 - q) ** 2), 0, TAU);
    g.stroke();
  }
  g.globalAlpha = 1;
}
