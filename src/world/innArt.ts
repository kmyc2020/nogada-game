/**
 * 저녁의 일이 달래 주막에 남긴 것(M9-76): 굴뚝의 연기, 마당의 의자와 저녁 손님, 문짝에 난 사람 모양 구멍.
 * 자리는 maps.json의 주막 그림에 맞춘 것이다.
 */
import type { InnMarks } from '../core/together';
import { togetherData } from '../data/together';
import { drawBoard } from '../gfx/signArt';
import { drawFigure, shadow, type Ctx } from '../gfx/figure';

const INN = { x: 128, y: 790, w: 92, h: 68 };
const DOOR = { x: 150, bottom: INN.y + INN.h };
const TOP = { x: INN.x + INN.w - 24, y: INN.y - 2 };
/** 마당의 자리. BITE는 이빨 자국이 난 의자라 비어 있다. 뒤의 둘은 엄니를 건 뒤에 는다 */
const BITE = 4;
const SEATS = [
  { x: 248, y: 826 },
  { x: 286, y: 826 },
  { x: 254, y: 856 },
  { x: 292, y: 856 },
  { x: 276, y: 878 },
  { x: 216, y: 884 },
  { x: 312, y: 884 },
] as const;
const LOOKS = [
  { shirt: '#6f8f5a', hat: 'straw' },
  { shirt: '#8a6fb0', hat: 'gat' },
  { shirt: '#b0653f', hat: 'none' },
  { shirt: '#4f7f95', hat: 'scarf' },
  { shirt: '#c05a48', hat: 'scarf' },
  { shirt: '#7d7a70', hat: 'straw' },
] as const;
const WOOD = '#a9743f';
const DARK = '#6b4630';

const box = (g: Ctx, color: string, x: number, y: number, w: number, h: number, r = 1) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};

function chimney(g: Ctx, now: number) {
  const { x, y } = TOP;
  box(g, DARK, x - 7, y - 16, 14, 22, 2);
  box(g, '#8f6a4c', x - 5, y - 14, 10, 19);
  box(g, DARK, x - 9, y - 19, 18, 5, 2);
  // 뭉게뭉게. 위로 갈수록 커지고 옅어진다
  for (let i = 0; i < 6; i++) {
    const k = (now / 4200 + i / 6) % 1;
    g.fillStyle = `rgba(245,243,238,${(0.72 * (1 - k)).toFixed(3)})`;
    g.beginPath();
    g.arc(x + Math.sin(k * 5 + i) * 5 + k * 20, y - 22 - k * 62, 5 + k * 12, 0, 7);
    g.fill();
  }
}

/** 배를 내밀고 팔다리를 벌린 맏형 모양 */
function man(g: Ctx, color: string, grow: number) {
  const { x, bottom } = DOOR;
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, bottom - 21, 4 + grow, 4 + grow, 0, 0, 7);
  g.fill();
  g.beginPath();
  g.ellipse(x, bottom - 12, 7 + grow, 7 + grow, 0, 0, 7);
  g.fill();
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(x + s * 8, bottom - 15, 4 + grow, 2 + grow, -s * 0.7, 0, 7);
    g.ellipse(x + s * 4, bottom - 4, 2.4 + grow, 4 + grow, 0, 0, 7);
    g.fill();
  }
}

/** 문 위에 건 멧돼지 엄니 */
function tusks(g: Ctx) {
  const { x } = DOOR;
  const y = DOOR.bottom - 33;
  box(g, DARK, x - 12, y - 3, 24, 5, 2);
  for (const s of [-1, 1])
    for (const [color, wide] of [
      [DARK, 5.5],
      ['#fff4d6', 3.2],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x + s * 4, y + 1);
      g.quadraticCurveTo(x + s * 14, y + 5, x + s * 14, y - 7);
      g.stroke();
    }
}

function chair(g: Ctx, x: number, y: number, bite: boolean) {
  shadow(g, x, y, 10);
  for (const s of [-9, 6]) box(g, DARK, x + s, y - 9, 3, 10);
  box(g, DARK, x - 11, y - 12, 22, 5);
  box(g, WOOD, x - 10, y - 11, 20, 3);
  if (!bite) return;
  // 오른쪽 다리를 누가 갉아 놓았다
  g.fillStyle = '#e9d3a8';
  for (const k of [0, 3, 6]) {
    g.beginPath();
    g.arc(x + 9, y - 6 + k, 1.7, 0, 7);
    g.fill();
  }
}

/** 의자를 고치기 전에 손님이 앉던 통나무 */
function log(g: Ctx, x: number, y: number) {
  shadow(g, x, y, 11);
  box(g, DARK, x - 11, y - 10, 22, 10, 5);
  box(g, WOOD, x - 9, y - 9, 18, 5, 3);
}

function guest(g: Ctx, i: number, x: number, y: number, now: number) {
  const sip = (now / 1000 + i * 1.7) % 5;
  g.save();
  g.translate(x, y - 20);
  drawFigure(g, LOOKS[i]!, { look: i % 2 ? -1 : 1, blink: sip < 0.12 });
  // 국그릇. 가끔 들이켠다
  const up = sip > 3.6 ? Math.sin(((sip - 3.6) / 1.4) * Math.PI) * 8 : 0;
  box(g, '#f3ead8', -6, 1 - up, 12, 5, 3);
  g.restore();
}

/** 문 앞의 강아지 그릇 */
function bowl(g: Ctx) {
  const x = DOOR.x + 24;
  const y = DOOR.bottom + 3;
  for (const [c, rx, ry, up] of [
    [DARK, 7, 4, 0],
    ['#c0582b', 5.8, 3, 0.6],
    ['#f3dcae', 4.2, 1.8, 1.4],
  ] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y - up, rx, ry, 0, 0, 7);
    g.fill();
  }
}

/** 마당 한쪽에서 빨랫줄을 물고 우물거리는 염소 */
const GOAT = { x: 262, y: 846 };
function goat(g: Ctx, now: number) {
  const chew = Math.sin(now / 110) * 1.2;
  const oval = (c: string, x: number, y: number, rx: number, ry: number, turn = 0) => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, 7);
    g.fill();
  };
  const stroke = (c: string, w: number, path: () => void) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    path();
    g.stroke();
  };
  g.save();
  g.translate(GOAT.x, GOAT.y);
  shadow(g, 0, 0, 16);
  // 입에서 땅으로 늘어진 빨래
  stroke(DARK, 1.5, () => {
    g.moveTo(-20, -19 + chew);
    g.quadraticCurveTo(-30, -2, -48, 0);
  });
  for (const [c, x, y] of [
    ['#f7f3ea', -31, -8],
    ['#d9688a', -41, -2],
  ] as const) {
    box(g, DARK, x - 1, y - 1, 11, 11, 2);
    box(g, c, x, y, 9, 9, 1);
  }
  for (const x of [-10, -5, 6, 11]) box(g, DARK, x - 1.5, -9, 4, 10, 1);
  oval(DARK, 15, -19, 5, 3.4, -0.6);
  oval(DARK, 0, -15, 17, 10.5);
  oval('#fffaf0', 0, -15, 15.4, 9);
  oval('#e6d2b0', 5, -17, 5, 3.4);
  g.translate(-15, -23 + chew);
  for (const x of [0, 4])
    for (const [c, w] of [
      [DARK, 4.4],
      ['#c9a66b', 2.2],
    ] as const)
      stroke(c, w, () => {
        g.moveTo(x, -4);
        g.quadraticCurveTo(x + 1, -12, x + 8, -13);
      });
  oval(DARK, 0, 1, 8.6, 6.6, -0.25);
  oval('#fffaf0', 0, 1, 7.2, 5.2, -0.25);
  oval(DARK, 6, -1, 6, 2.8, 0.35);
  oval('#f0c8b0', 6, -1, 4.6, 1.6, 0.35);
  oval(DARK, -2, 0, 1.3, 1.5);
  g.restore();
}

export function innItems(g: Ctx, m: InnMarks, now: number): { y: number; draw(): void }[] {
  const out = [
    {
      y: INN.y + INN.h + 1,
      draw() {
        chimney(g, now);
        if (m.hole) {
          man(g, '#8d6b45', 1.3);
          man(g, '#2a2030', 0);
        }
        if (m.tusk) tusks(g);
        if (m.bowl) bowl(g);
        if (m.sign) {
          g.save();
          g.translate(DOOR.x + 22, DOOR.bottom - 46);
          g.scale(0.52, 0.52);
          drawBoard(g, togetherData.signs[m.sign - 1]!, m.sign);
          g.restore();
        }
      },
    },
  ];
  if (m.goat) out.push({ y: GOAT.y, draw: () => goat(g, now) });
  SEATS.slice(0, m.tusk ? 7 : m.chairs ? 5 : m.guests).forEach(({ x, y }, i) => {
    // 앉은 손님의 차례. 빈 의자는 건너뛴다
    const who = i > BITE ? i - 1 : i;
    out.push({
      y,
      draw() {
        if (m.chairs) chair(g, x, y, i === BITE);
        else log(g, x, y);
        if (i !== BITE && who < m.guests) guest(g, who, x, y, now);
      },
    });
  });
  return out;
}

/** 어두워지면 구멍으로 안의 불빛이 샌다 */
export function innGlow(g: Ctx): void {
  const { x, bottom } = DOOR;
  const glow = g.createRadialGradient(x, bottom - 12, 2, x, bottom - 12, 40);
  glow.addColorStop(0, 'rgba(255,200,100,0.45)');
  glow.addColorStop(1, 'rgba(255,200,100,0)');
  g.fillStyle = glow;
  g.fillRect(x - 40, bottom - 52, 80, 80);
  man(g, '#ffd978', 0);
}
