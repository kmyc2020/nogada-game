/**
 * 마을 사람의 사건(M9-91)이 마을에 남기는 그림: 언덕 위 원님 댁, 밤에 담 위에서 부르는 사람, 우리 집 곁의 감나무.
 * 뒤에서 받는다(scene.ts). 규칙과 저장은 모른다.
 */
import { folkData } from '../data/folk';
import { riverData, type RiverJunk } from '../data/river';
import { sledData } from '../data/sled';
import { CATCHES, rodData } from '../data/rod';
import type { DockLook } from '../core/rod';
import { drawCaught } from '../minigames/rod/catchArt';
import { drawSweeper } from '../minigames/rod/wildArt';
import type { SnowmanLook } from '../core/sled';
import { drawHats } from '../minigames/sled/art';
import { drawFigure, shadow, type Ctx } from '../gfx/figure';
import { DOL, drawFruit, drawString } from '../minigames/folk/wall/people';
import { textScale } from '../gfx/comfort';
import { rivalOf } from '../data/rivals';
import { drawPicture } from '../minigames/brag/art';
import { drawMade, MADE } from '../minigames/rival/sawArt';
import type { InnMarks } from '../core/together';
import { innGlow, innItems } from './innArt';
import { drawBubble, FONT, type Rect } from './art';

export interface FolkView {
  /** 이 마을에 원님 댁이 있다 */
  manor: boolean;
  /** 담 위에서 부르는 사람을 미룬 횟수. 아무도 안 부르면 null */
  put: number | null;
  /** 감나무가 자란 만큼. 안 심었으면 null */
  tree: number | null;
  /** 내 좌판 위에 세운 넉살의 좌판이 우스워진 만큼(0 = 없음) */
  silly: number;
  /** 장터에 걸린 잔치 장부 첫 장: 내 말대로면 true. 아직이면 null */
  page: boolean | null;
  /** 언 강가에서 낚시하는 곰의 줄 끝에 걸린 것. 아직 안 왔으면 null */
  bear: RiverJunk | null;
  /** 동굴 앞에 매달린 박쥐, 강 밑을 맴도는 빛 */
  bat: boolean;
  smelt: boolean;
  /** 몸이 뒤바뀐 채 능선에서 내려온 눈거인 */
  giant: boolean;
  /** 썰매 터 앞의 눈사람. 아직 안 내려가 봤으면 null */
  snowman: SnowmanLook | null;
  /** 막둥이가 다녀온 뒤의 나루(M9-113). 아직 안 갔으면 null */
  dock: DockLook | null;
  /** 저녁의 일이 달래 주막에 남긴 것(M9-76). 아직이면 null */
  inn: InnMarks | null;
  /** 이 마을의 맞수(M9-82): 이긴 나무로 만든 것(없으면 0)과 오늘 저녁까지 벌칙을 하는 쪽 */
  rivals: readonly {
    id: string;
    at: readonly [number, number] | null;
    made: number;
    forfeit: 'me' | 'him' | null;
  }[];
}
interface Point {
  x: number;
  y: number;
}
interface Item {
  y: number;
  draw(): void;
}
/** 원님 댁의 왼쪽 위와 크기. 언덕이라 걸어 들어갈 수 없다 */
const M = { x: 12, y: 104, w: 150, h: 106 };
const WALL = M.y + 76;
const [AT_X] = folkData.wall.at;

const box = (g: Ctx, color: string, x: number, y: number, w: number, h: number, r = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const dot = (g: Ctx, color: string, x: number, y: number, rx: number, ry = rx) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
};

/** 기와지붕: 처마 끝이 들린 팔작지붕 */
function tiled(g: Ctx, x: number, y: number, w: number, h: number, snow: boolean) {
  g.fillStyle = '#3d4552';
  g.beginPath();
  g.moveTo(x - 9, y + h - 5);
  g.quadraticCurveTo(x + w / 2, y + h + 5, x + w + 9, y + h - 5);
  g.lineTo(x + w - 16, y);
  g.lineTo(x + 16, y);
  g.fill();
  g.strokeStyle = '#566072';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 1; i < 12; i++) {
    const k = i / 12;
    g.moveTo(x + 16 + (w - 32) * k, y + 2);
    g.lineTo(x - 9 + (w + 18) * k, y + h - 2);
  }
  g.stroke();
  box(g, snow ? '#f4f8fc' : '#2c333e', x + 11, y - 4, w - 22, 7, 3);
  if (snow) box(g, 'rgba(244,248,252,0.85)', x + 15, y + 2, w - 30, 8, 4);
  for (const s of [x + 11, x + w - 11]) dot(g, '#2c333e', s, y - 3, 5);
}

function manor(g: Ctx, winter: boolean, lit: boolean) {
  const { x, y, w, h } = M;
  // 마당
  box(g, winter ? '#e6ecf0' : '#c9b48a', x + 2, y + 44, w - 4, h - 46, 4);
  // 본채: 벽, 기둥, 창
  box(g, '#efe4cc', x + 14, y + 24, w - 28, 34);
  for (let i = 0; i <= 4; i++) box(g, '#6b4630', x + 13 + i * 30, y + 24, 5, 34);
  for (const i of [0, 2, 3]) {
    const wx = x + 21 + i * 30;
    box(g, lit ? '#ffd98a' : '#fbf6e6', wx, y + 33, 19, 17, 1);
    g.strokeStyle = '#8a6040';
    g.lineWidth = 1;
    g.beginPath();
    for (const k of [6, 13]) {
      g.moveTo(wx + k, y + 33);
      g.lineTo(wx + k, y + 50);
    }
    g.moveTo(wx, y + 41);
    g.lineTo(wx + 19, y + 41);
    g.stroke();
  }
  box(g, '#7a5236', x + 51, y + 31, 19, 27, 1);
  box(g, '#9a7048', x + 10, y + 56, w - 20, 5, 1);
  tiled(g, x + 8, y, w - 16, 28, winter);
  // 처마에 줄줄이 매단 곶감
  g.save();
  g.scale(0.5, 0.5);
  for (let i = 0; i < 9; i++) drawString(g, (x + 20 + i * 13.6) * 2, (y + 22) * 2, 0, 3);
  g.restore();
}

/** 앞 담과 솟을대문. 담 위에 사람이 앉으므로 따로 그린다 */
function wall(g: Ctx, winter: boolean) {
  const { x, w } = M;
  const bottom = M.y + M.h;
  const gate = x + w - 34;
  dot(g, 'rgba(50,45,20,0.2)', x + w / 2, bottom + 1, w / 2 + 6, 6);
  box(g, '#b9a688', x, WALL, w, bottom - WALL, 2);
  for (let i = 0; i < 30; i++) {
    const row = i % 3;
    const sx = x + 5 + Math.floor(i / 3) * 15 + row * 5;
    if (sx > x + w - 9) continue;
    dot(g, i % 2 ? '#94846c' : '#a69478', sx + 3, WALL + 10 + row * 8, 6, 3.2);
  }
  for (let i = 0; i < w / 8; i++) dot(g, '#3d4552', x + 4 + i * 8, WALL + 2, 4.6, 4);
  box(g, winter ? '#f4f8fc' : '#4b5566', x - 4, WALL - 5, w + 8, 6, 3);
  // 솟을대문
  box(g, '#6b4630', gate - 3, WALL - 8, 32, bottom - WALL + 8, 1);
  box(g, '#8f3f33', gate + 1, WALL, 24, bottom - WALL, 1);
  box(g, '#5e2820', gate + 12, WALL, 2, bottom - WALL);
  for (const dx of [8, 18]) dot(g, '#e0b64a', gate + dx, WALL + 16, 2);
  tiled(g, gate - 6, WALL - 21, 38, 14, winter);
}

const LEAF: Record<string, readonly [string, string]> = {
  'season.spring': ['#7fb35a', '#96c86c'],
  'season.summer': ['#4f8f45', '#64a855'],
  'season.autumn': ['#c9702e', '#e08d3e'],
};

/** 감나무. grown은 0 싹 ~ steps 다 자란 나무 */
function persimmon(g: Ctx, x: number, y: number, grown: number, seasonId: string, now: number) {
  const sway = Math.sin(now / 900) * (0.6 + grown * 0.3);
  const [dark, light] = LEAF[seasonId] ?? ['#d8e2ea', '#f4f8fc'];
  const bare = seasonId === 'season.winter';
  if (grown === 0) {
    // 흙을 덮은 자리와 떡잎 둘
    shadow(g, x, y + 2, 9);
    dot(g, '#7a5232', x, y, 11, 5);
    dot(g, '#92663f', x, y - 1.5, 8, 3.4);
    g.strokeStyle = '#6f9f48';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x, y - 2);
    g.quadraticCurveTo(x + sway * 0.6, y - 9, x + sway, y - 13);
    g.stroke();
    for (const s of [-1, 1]) {
      g.save();
      g.translate(x + sway, y - 13);
      g.rotate(s * 0.55);
      dot(g, s < 0 ? '#7fb84e' : '#93cb60', s * 5.5, -1, 6, 3);
      g.restore();
    }
    return;
  }
  const k = grown / folkData.tree.steps;
  const tall = 14 + k * 26;
  const r = 7 + k * 13;
  shadow(g, x, y + 2, r);
  g.strokeStyle = '#6a4a30';
  g.lineCap = 'round';
  g.lineWidth = 2.5 + k * 4;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + sway * 0.4, y - tall);
  g.stroke();
  const top = y - tall - r * 0.4;
  if (bare) {
    g.lineWidth = 1.5 + k * 1.5;
    g.beginPath();
    for (const [dx, dy] of [
      [-1, -0.5],
      [1, -0.6],
      [-0.5, -1],
      [0.6, -1.1],
    ] as const) {
      g.moveTo(x + sway * 0.4, y - tall * 0.72);
      g.lineTo(x + dx * r + sway, y - tall * 0.8 + dy * r);
    }
    g.stroke();
    for (const s of [-1, 1])
      dot(g, light, x + s * r * 0.75 + sway, y - tall - r * 0.35, r * 0.4, 2);
  } else {
    for (const [dx, dy, s, c] of [
      [-0.62, 0.25, 0.72, dark],
      [0.62, 0.25, 0.72, dark],
      [0, -0.35, 0.88, light],
    ] as const)
      dot(g, c, x + dx * r + sway, top + dy * r, r * s);
  }
  // 가을에는 감이 열리고, 겨울에는 까치밥 하나가 남는다
  const fruit = seasonId === 'season.autumn' ? grown * 2 - 1 : bare && grown > 1 ? 1 : 0;
  for (let i = 0; i < fruit; i++) {
    const a = i * 2.4 + 0.6;
    drawFruit(g, x + Math.cos(a) * r * 0.8 + sway, top + Math.sin(a) * r * 0.55 + 3, 2.4 + k);
  }
}

/** 동굴 처마에 거꾸로 매달려 자는 메아리 박쥐. 다가가면 한쪽 눈을 뜬다 */
function perched(g: Ctx, x: number, y: number, awake: boolean, now: number) {
  const sway = Math.sin(now / 900) * 0.07;
  g.save();
  g.translate(x, y);
  g.rotate(sway);
  g.scale(1.15, 1.15);
  g.strokeStyle = '#ffb84d';
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.beginPath();
  for (const s of [-3, 3]) {
    g.moveTo(s, -2);
    g.lineTo(s, 5);
  }
  g.stroke();
  // 접은 날개
  dot(g, '#2b2233', 0, 15, 12.5, 14);
  dot(g, '#6f5da6', 0, 15, 11, 12.5);
  g.fillStyle = '#9d8ad0';
  g.beginPath();
  g.moveTo(-3, 5);
  g.lineTo(3, 5);
  g.lineTo(0, 26);
  g.fill();
  dot(g, '#9d8ad0', 0, 26, 9, 7.5);
  g.fillStyle = '#9d8ad0';
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(s * 2, 30);
    g.lineTo(s * 10, 41);
    g.lineTo(s * 9, 26);
  }
  g.fill();
  for (const s of [-1, 1]) {
    if (awake && s > 0) {
      dot(g, '#ffffff', s * 4, 27, 3.4, 3.4);
      dot(g, '#2b2233', s * 4, 27, 1.6, 1.6);
    } else {
      g.strokeStyle = '#2b2233';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(s * 2, 27);
      g.lineTo(s * 6.5, 27);
      g.stroke();
    }
  }
  g.fillStyle = '#ffb84d';
  g.beginPath();
  g.moveTo(-2.2, 23.5);
  g.lineTo(2.2, 23.5);
  g.lineTo(0, 19.5);
  g.fill();
  g.restore();
}

/** 머리를 맨 밑에 깔고 쌓인 눈거인. 눈만 나를 따라온다 */
function mixedGiant(g: Ctx, x: number, y: number, toHero: number, now: number) {
  const sway = Math.sin(now / 620) * 1.2;
  shadow(g, x, y + 1, 20);
  const ball = (dx: number, dy: number, r: number) => {
    dot(g, '#7f9cc4', x + dx, y + dy, r + 1.4);
    dot(g, '#ffffff', x + dx, y + dy, r);
    dot(g, '#dfe9f5', x + dx + r * 0.2, y + dy + r * 0.4, r * 0.7, r * 0.45);
  };
  ball(0, -11, 12);
  const look = Math.max(-1, Math.min(1, toHero / 60)) * 1.8;
  for (const s of [-1, 1]) dot(g, '#2f3640', x + s * 4.6 + look, y - 12, 1.8);
  g.strokeStyle = '#2f3640';
  g.lineWidth = 1.8;
  g.lineCap = 'round';
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(x + s * 7.5, y - 17);
    g.lineTo(x + s * 2.6, y - 15.5);
  }
  g.stroke();
  g.fillStyle = '#ef8432';
  g.beginPath();
  g.moveTo(x - 2 + look, y - 9);
  g.lineTo(x + 2 + look, y - 9);
  g.lineTo(x + look * 2, y - 4.5);
  g.fill();
  ball(sway * 0.5, -36, 17);
  for (const s of [-1, 1]) dot(g, '#8a5a34', x + s * 7 + sway * 0.5, y - 23, 5.5, 3.6);
  // 배는 맨 위에. 팔도 거기 붙어 있다
  g.strokeStyle = '#6b4a32';
  g.lineWidth = 2.6;
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(x + s * 11 + sway, y - 62);
    g.lineTo(x + s * 25 + sway, y - 70 + Math.sin(now / 300 + s) * 3);
  }
  g.stroke();
  ball(sway, -61, 13.5);
  g.strokeStyle = '#d9480f';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x - 9 + sway, y - 69);
  g.quadraticCurveTo(x + sway, y - 65, x + 9 + sway, y - 69);
  g.stroke();
  for (const dy of [-61, -55]) dot(g, '#2f3640', x + sway, y + dy, 1.6);
}

/** 언 강 밑을 천천히 도는 큰 빙어의 빛 */
function underlight(g: Ctx, x: number, y: number, now: number) {
  const a = now / 2600;
  const [px, py] = [x + Math.cos(a) * 30, y + Math.sin(a) * 13];
  for (const [r, k] of [
    [16, 0.16],
    [10, 0.26],
    [5, 0.6],
  ] as const) {
    g.globalAlpha = k + Math.sin(now / 400) * 0.05;
    dot(g, '#ffb84d', px, py, r * 1.5, r * 0.75);
  }
  g.globalAlpha = 1;
}

/** 얼음에 앉아 낚시하는 곰. 이따금 줄을 들어 올려 보면 물고기가 아니다 */
function angler(g: Ctx, x: number, y: number, junk: RiverJunk, now: number) {
  const beat = (now % 7000) / 7000;
  // 뒤의 4할 동안 줄을 들고 들여다본다
  const up = beat < 0.6 ? 0 : Math.min(1, (beat - 0.6) / 0.06, (1 - beat) / 0.06);
  const fur = '#9a6238';
  const dark = '#7d4a2a';
  g.lineCap = 'round';
  shadow(g, x, y + 16, 21);
  dot(g, dark, x - 9, y + 14, 8, 5);
  dot(g, dark, x + 11, y + 14, 8, 5);
  dot(g, fur, x, y + 2, 19, 17);
  dot(g, '#e3bd8d', x + 4, y + 5, 11, 11);
  // 낚싯대와 줄
  const tip = { x: x + 47, y: y - 20 - up * 16 };
  const hole = { x: x + 47, y: y + 3 };
  g.strokeStyle = '#6b4630';
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(x + 16, y + 3);
  g.quadraticCurveTo(x + 34, y - 8 - up * 8, tip.x, tip.y);
  g.stroke();
  const end = hole.y - up * 23 + (up ? 0 : Math.sin(now / 300) * 1.5);
  g.strokeStyle = 'rgba(50,60,70,0.75)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(tip.x, tip.y);
  g.lineTo(tip.x, end);
  g.stroke();
  if (up > 0.2) {
    g.save();
    g.translate(tip.x + Math.sin(now / 130) * 1.6, end);
    catchArt(g, junk);
    g.restore();
  } else dot(g, '#e0573a', tip.x, end, 2.6);
  // 팔
  g.strokeStyle = fur;
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(x + 8, y - 2);
  g.lineTo(x + 19, y + 2 - up * 2);
  g.stroke();
  // 머리와 털모자. 걸린 것을 보면 고개가 갸웃한다
  g.save();
  g.translate(x + 2, y - 17);
  g.rotate(up * 0.24);
  for (const s of [-1, 1]) dot(g, fur, s * 11, -8, 5);
  dot(g, fur, 0, 0, 14.5, 12.5);
  dot(g, '#f1d3a8', 5, 4.5, 7, 5);
  dot(g, '#2a1c14', 7, 2, 2.8, 2);
  for (const s of [-1, 1]) {
    dot(g, '#ffffff', 4 + s * 6, -2, 2.8);
    dot(g, '#2a1c14', 4.8 + s * 6, -2 + (up ? -0.6 : 0.8), 1.5);
  }
  dot(g, '#3f5f8a', 0, -10.5, 11, 5.5);
  box(g, '#e9eef4', -11.5, -10, 23, 4.6, 2.3);
  dot(g, '#e9eef4', 0, -16.5, 3.4);
  g.restore();
}
/** 눈사람. 내가 썰매에서 마지막에 얹고 온 것을 쓰고 있다 */
function snowman(g: Ctx, x: number, y: number, { hats, flag }: SnowmanLook, now: number) {
  shadow(g, x, y + 1, 19);
  g.lineCap = 'round';
  // 가지 팔. 오른팔이 깃발을 든다
  g.strokeStyle = '#6b4a32';
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(x - 13, y - 20);
  g.lineTo(x - 26, y - 30);
  g.moveTo(x + 13, y - 20);
  g.lineTo(x + 25, y - 28);
  g.stroke();
  if (flag) {
    const wave = Math.sin(now / 260) * 2;
    g.beginPath();
    g.moveTo(x + 25, y - 14);
    g.lineTo(x + 25, y - 58);
    g.stroke();
    g.fillStyle = '#e0573a';
    g.beginPath();
    g.moveTo(x + 26, y - 58);
    g.quadraticCurveTo(x + 36, y - 60 + wave, x + 47, y - 52 + wave);
    g.quadraticCurveTo(x + 36, y - 48 + wave, x + 26, y - 44);
    g.fill();
  }
  dot(g, '#d3e0ee', x, y - 11, 18, 14);
  dot(g, '#ffffff', x - 1, y - 13, 17, 13);
  dot(g, '#d3e0ee', x, y - 34, 13);
  dot(g, '#ffffff', x - 1, y - 35, 12);
  for (const s of [-1, 1]) dot(g, '#2f3640', x + s * 4.5, y - 37, 1.7);
  g.fillStyle = '#ef8432';
  g.beginPath();
  g.moveTo(x - 1, y - 35);
  g.lineTo(x + 11, y - 32);
  g.lineTo(x - 1, y - 30.5);
  g.fill();
  for (const dy of [-18, -11]) dot(g, '#2f3640', x, y + dy, 1.5);
  if (!hats.length) return;
  g.save();
  g.translate(x, y - 20);
  drawHats(g, hats, now, Math.sin(now / 700) * 0.6);
  g.restore();
}
function catchArt(g: Ctx, junk: RiverJunk) {
  if (junk === 'boot') {
    box(g, '#5a4632', -4, 0, 8, 12, 2);
    box(g, '#5a4632', -4, 8, 14, 6, 3);
    box(g, '#3b2d20', -4, 12.5, 14, 2.5, 1);
    box(g, '#7a6248', -5, 0, 10, 3, 1.5);
  } else if (junk === 'tofu') {
    box(g, '#fffdf2', -10, 1, 20, 13, 2);
    box(g, '#e6dfc8', -10, 11, 20, 3, 1.5);
    g.strokeStyle = '#e6dfc8';
    g.lineWidth = 1;
    g.beginPath();
    for (const dx of [-3.5, 3.5]) {
      g.moveTo(dx, 1);
      g.lineTo(dx, 12);
    }
    g.stroke();
  } else {
    dot(g, '#2b2b33', 0, 9, 13, 3.6);
    box(g, '#2b2b33', -6.5, 0, 13, 9, 3);
    box(g, '#8a3f3f', -6.5, 5.5, 13, 2.5);
  }
}

/** 부르는 사람이 있는 자리. 미룬 뒤에는 담 위에서 뛰며 부른다 */
function caller(put: number, now: number) {
  const hop = put > 0 ? Math.abs(Math.sin(now / 170)) * 15 : 0;
  return { x: AT_X, y: WALL - 16 - hop + (put > 0 ? -2 : Math.sin(now / 420) * 0.8) };
}
function drawCaller(g: Ctx, put: number, now: number, heroX: number) {
  const at = caller(put, now);
  g.save();
  g.translate(at.x, at.y);
  const wave = Math.sin(now / (put > 0 ? 90 : 150));
  // 손짓하는 손
  g.strokeStyle = DOL.shirt;
  g.lineWidth = 4.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(8, -2);
  g.lineTo(14, -10 + wave * 3);
  g.stroke();
  dot(g, '#f7d9b9', 14.5, -12 + wave * 3, 3);
  drawFigure(g, DOL, {
    look: Math.max(-1, Math.min(1, (heroX - at.x) / 60)),
    blink: Math.sin(now / 700) > 0.985,
  });
  g.restore();
}

/** 내 좌판(place.stall)의 지붕 위에 기둥을 세우고 앉힌 넉살의 좌판(M9-111). 날마다 하나씩 더 붙는다 */
const S = { x: 805, foot: 703, top: 606 };
function silly(g: Ctx, n: number, now: number) {
  const { x, foot, top } = S;
  const sway = Math.sin(now / 700) * 1.2;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    box(g, '#7a5232', x + s * 54 - 3, top, 6, foot - top, 2);
    box(g, '#5e3e26', x + s * 54 - 5, foot - 5, 10, 6, 2);
  }
  // 다리 사이를 잇는 마루와 자주 천
  box(g, '#a9743f', x - 62, top - 2, 124, 9, 3);
  box(g, '#8a3f7a', x - 62, top + 5, 124, 7);
  for (let i = 0; i < 13; i++) dot(g, '#8a3f7a', x - 57 + i * 9.5, top + 12, 4.8, 4);
  for (const [dx, c] of [
    [-40, '#f08c1a'],
    [-31, '#e8741a'],
    [30, '#5f9f4f'],
    [40, '#74b060'],
  ] as const)
    dot(g, c, x + dx, top - 7, 6);
  // 간판
  const sign = (sx: number, sy: number, w: number, word: string, tilt: number) => {
    g.save();
    g.translate(sx, sy);
    g.rotate(tilt + (sway * Math.PI) / 360);
    box(g, '#6b4520', -w / 2 - 1.5, -8.5, w + 3, 17, 3);
    box(g, '#fff6e0', -w / 2, -7, w, 14, 2);
    g.fillStyle = '#6a2f5c';
    g.font = `700 10px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(word, 0, 0.5);
    g.restore();
  };
  if (n >= 2)
    for (const [dx, dy, w, word, tilt] of [
      [-60, 24, 30, '더 쌈', -0.2],
      [60, 26, 30, '진짜', 0.22],
      [-58, 46, 38, '옆집 말고', 0.12],
      [60, 48, 34, '여기요', -0.14],
      [-59, 68, 28, '위로', -0.1],
      [59, 70, 38, '위를 보게', 0.16],
      [0, 24, 34, '아니 위', 0.05],
    ] as const)
      sign(x + dx, top + dy, w, word, tilt);
  if (n >= 6) {
    // 하늘에 띄운 부채 모양 연
    const [kx, ky] = [x - 34 + sway * 5, top - 76 + sway * 2];
    g.strokeStyle = 'rgba(90,70,50,0.7)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x - 50, top);
    g.quadraticCurveTo(x - 64, top - 40, kx, ky + 12);
    g.stroke();
    fan(g, kx, ky + 12, 22, '#d9688a');
  }
  if (n >= 4) fan(g, x + 40, top - 2, 34 + sway, '#b0559c');
  if (n >= 3) {
    // 북 치는 원숭이 인형
    const hit = Math.sin(now / 130);
    const mx = x + 14;
    dot(g, '#8a5a34', mx, top - 12, 7, 9);
    dot(g, '#8a5a34', mx, top - 26, 7.5, 7);
    for (const s of [-1, 1]) dot(g, '#c99a6c', mx + s * 7.5, top - 27, 3);
    dot(g, '#e8c49a', mx, top - 24.5, 5, 4.6);
    for (const s of [-1, 1]) dot(g, '#2f2118', mx + s * 2, top - 26, 1);
    dot(g, '#c94f4f', mx, top - 33, 5, 2.6);
    box(g, '#c94f4f', mx - 9, top - 14, 18, 11, 3);
    dot(g, '#fff0d0', mx, top - 14, 9, 3.2);
    g.strokeStyle = '#8a5a34';
    g.lineWidth = 2.6;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(mx + s * 7, top - 17);
      g.lineTo(mx + s * 5, top - 16 - (s * hit > 0 ? 7 : 1));
      g.stroke();
    }
  }
  if (n >= 5) {
    // 기둥 사이에 건 등 줄
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      const ly = top + 17 + Math.sin(k * Math.PI) * 9;
      dot(g, i % 2 ? '#f5b301' : '#e0573a', x - 48 + k * 96, ly + 4, 4.2, 5);
      box(g, '#6b4520', x - 50 + k * 96, ly - 2, 4, 2);
    }
  }
  sign(x - 14, top - 20, 40, '넉살네', -0.03);
}
function fan(g: Ctx, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, r, -Math.PI * 0.9, -Math.PI * 0.1);
  g.fill();
  g.strokeStyle = 'rgba(255,246,224,0.8)';
  g.lineWidth = 1.2;
  g.beginPath();
  for (let i = 1; i < 6; i++) {
    const a = -Math.PI * (0.9 - i * 0.133);
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.stroke();
}
/** 장터 곁의 받침에 세운 그림. 이기면 그날 그대로, 지면 넉살의 말대로 */
function picture(g: Ctx, mine: boolean) {
  const [x, y] = folkData.stall.picture;
  shadow(g, x, y + 1, 20);
  g.strokeStyle = '#6b4520';
  g.lineWidth = 3.5;
  g.lineCap = 'round';
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(x + s * 6, y - 60);
    g.lineTo(x + s * 17, y);
  }
  g.stroke();
  g.save();
  g.translate(x - 20, y - 62);
  g.scale(0.4, 0.4);
  drawPicture(g, { kind: 'market', won: mine });
  g.restore();
}

/** 막둥이의 배에 맨 줄 둘. 낚은 것이 차례대로 제자리에 걸린다. 다 걸리면 깃발 */
function catches(g: Ctx, bag: DockLook['bag'], now: number) {
  const [x, y] = rodData.boat;
  // 닭은 왼쪽 기둥 위에 올라앉는다
  if (bag.includes('chicken')) drawCaught(g, 'chicken', x - 66, y - 53, now);
  CATCHES.filter((id) => id !== 'chicken').forEach((id, i) => {
    if (!bag.includes(id)) return;
    const row = i < 6 ? 0 : 1;
    const k = ((i % 6) + 0.5) / 6;
    drawCaught(g, id, x - 63 + k * 126, y - 50 + row * 25 + Math.sin(k * Math.PI) * 5, now);
  });
  if (bag.length < CATCHES.length) return;
  const wave = Math.sin(now / 260) * 2;
  g.strokeStyle = '#6b4630';
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(x + 66, y - 50);
  g.lineTo(x + 66, y - 88);
  g.stroke();
  for (const [i, c] of ['#e0573a', '#f5b301', '#3f8f86'].entries()) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x + 66, y - 88 + i * 8);
    g.quadraticCurveTo(x + 50, y - 90 + i * 8 + wave, x + 32, y - 86 + i * 8 + wave);
    g.lineTo(x + 32, y - 78 + i * 8 + wave);
    g.quadraticCurveTo(x + 50, y - 82 + i * 8 + wave, x + 66, y - 80 + i * 8);
    g.fill();
  }
}

interface Env {
  now: number;
  lit: boolean;
  seasonId: string;
  heroX: number;
  heroY: number;
}
export function folkItems(g: Ctx, v: FolkView, { now, lit, seasonId, heroX, heroY }: Env): Item[] {
  const winter = seasonId === 'season.winter';
  const out: Item[] = [];
  if (v.tree !== null) {
    const [x, y] = folkData.tree.at;
    out.push({ y, draw: () => persimmon(g, x, y, v.tree!, seasonId, now) });
  }
  if (v.bear) {
    const [x, y] = riverData.seat;
    const junk = v.bear;
    out.push({ y: y + 18, draw: () => angler(g, x, y, junk, now) });
  }
  if (v.bat) {
    const [x, y] = riverData.cave.perch;
    const near = Math.hypot(heroX - x, heroY - y - 50) < 70;
    out.push({ y: y + 42, draw: () => perched(g, x, y, near, now) });
  }
  if (v.smelt) {
    const [x, y] = riverData.seat;
    out.push({ y: y - 30, draw: () => underlight(g, x + 26, y - 6, now) });
  }
  if (v.giant) {
    const [x, y] = riverData.ridge.seat;
    out.push({ y, draw: () => mixedGiant(g, x, y, heroX - x, now) });
  }
  if (v.snowman) {
    const [x, y] = sledData.snowman;
    const look = v.snowman;
    out.push({ y, draw: () => snowman(g, x, y, look, now) });
  }
  if (v.dock) {
    const { bag, sweeper } = v.dock;
    // 배 바로 앞에
    out.push({ y: rodData.boat[1] + 1, draw: () => catches(g, bag, now) });
    if (sweeper) {
      const [x, y] = rodData.sweeper;
      const beat = (now % 1500) / 700;
      out.push({
        y,
        draw: () =>
          drawSweeper(g, { x, y }, now, {
            walk: false,
            stroke: beat < 1 ? beat : null,
            dodge: null,
          }),
      });
    }
  }
  for (const { at, made } of v.rivals) {
    const id = MADE[made - 1];
    if (!at || !id) continue;
    const [x, y] = at;
    out.push({
      y,
      draw() {
        shadow(g, x, y + 1, 19);
        drawMade(g, id, x, y - 18, 0.56);
      },
    });
  }
  if (v.inn) out.push(...innItems(g, v.inn, now));
  if (v.silly > 0) out.push({ y: S.foot, draw: () => silly(g, v.silly, now) });
  if (v.page !== null && v.manor)
    out.push({ y: folkData.stall.picture[1], draw: () => picture(g, v.page!) });
  if (!v.manor) return out;
  const front = M.y + M.h - 6;
  out.push({ y: front - 2, draw: () => manor(g, winter, lit) });
  // 담 뒤에서 몸을 내밀고 있다
  if (v.put !== null) out.push({ y: front - 1, draw: () => drawCaller(g, v.put!, now, heroX) });
  out.push({ y: front, draw: () => wall(g, winter) });
  return out;
}

/** 어둠 위에: 창문 빛과, 빛을 받은 사람과 부르는 말 */
export function drawFolkNight(
  g: Ctx,
  v: FolkView,
  words: { quiet: string; loud: string; feet: string; swept: string },
  view: Rect,
  { now, lit, heroX, heroY }: Env,
): void {
  // 비질하는 사람은 가까이 가면 한마디 한다
  const [sx, sy] = rodData.sweeper;
  if (v.dock?.sweeper && Math.hypot(heroX - sx, heroY - sy) < 90)
    drawBubble(g, now % 9000 < 4500 ? words.feet : words.swept, sx, sy - 44, view);
  if (lit && v.inn?.hole) innGlow(g);
  if (!v.manor || M.x > view.x + view.w || M.y > view.y + view.h || M.y + M.h < view.y) return;
  if (lit) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, r, a] of [
      [44, M.y + 42, 46, 0.3],
      [118, M.y + 42, 52, 0.34],
      [AT_X, WALL - 14, v.put === null ? 0 : 52, 0.3],
    ] as const) {
      if (r === 0) continue;
      const glow = g.createRadialGradient(x, y, 2, x, y, r);
      glow.addColorStop(0, `rgba(255,190,90,${a})`);
      glow.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = glow;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.restore();
  }
  if (v.put === null) return;
  if (lit) {
    g.save();
    g.beginPath();
    g.rect(0, 0, 400, WALL - 5);
    g.clip();
    g.globalAlpha = 0.7;
    drawCaller(g, v.put, now, heroX);
    g.restore();
  }
  // 화면 위쪽 글판에 가리지 않게 말풍선은 옆에 둔다
  if (v.put === 0 && now % 4600 > 3300) return;
  const text = v.put > 0 ? words.loud : words.quiet;
  const k = textScale();
  const [x, y, h] = [AT_X + 24, WALL - 24, 24 * k];
  g.font = `600 ${12.5 * k}px ${FONT}`;
  const w = g.measureText(text).width + 18;
  g.fillStyle = '#fffdf6';
  g.strokeStyle = '#8d6b45';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x, y - h, w, h, 9);
  g.stroke();
  g.fill();
  g.beginPath();
  g.moveTo(x + 1, y - h * 0.62);
  g.lineTo(x - 8, y - h * 0.3);
  g.lineTo(x + 1, y - h * 0.25);
  g.fill();
  g.fillStyle = '#4a3420';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(text, x + 9, y - h / 2 + 0.5);
}

/** 겨루기에 진 쪽의 벌칙(M9-82): 저녁까지 톱밥을 이고 다니거나, 이긴 사람을 외친다 */
export function drawForfeits(
  g: Ctx,
  rivals: FolkView['rivals'],
  at: { me: Point; of(id: string): Point | null; talking: boolean },
  view: Rect,
  now: number,
): void {
  for (const r of rivals) {
    const who = r.forfeit === 'me' ? at.me : r.forfeit === 'him' ? at.of(r.id) : null;
    if (!who || !r.forfeit) continue;
    const { shout } = rivalOf(r.id)!;
    const { x, y } = who;
    if (!shout) {
      const bob = Math.sin(now / 160) * 0.7;
      dot(g, '#c9914a', x, y - 21, 11, 4);
      dot(g, '#e6bd7c', x, y - 24 + bob, 8.5, 5);
      dot(g, '#f4d9a4', x - 1, y - 27.5 + bob, 5, 3.4);
      // 걸을 때마다 부스러기가 흘러내린다
      for (let i = 0; i < 3; i++) {
        const k = (now / 900 + i / 3) % 1;
        g.globalAlpha = 1 - k;
        box(g, '#e6bd7c', x - 10 + i * 9 + Math.sin(k * 6 + i) * 3, y - 20 + k * 30, 2.6, 1.8);
      }
      g.globalAlpha = 1;
    } else if (!at.talking && now % 5200 < 1900 && Math.hypot(x - at.me.x, y - at.me.y) < 220)
      drawBubble(g, shout[r.forfeit], x, y - (r.forfeit === 'me' ? 28 : 50), view);
  }
}
