/** 먹으면 바뀌는 몸(M9-107)의 그림: 땅, 종, 바닥에 남는 것, 나와 강아지, 솥. 좌표는 땅의 것 */
import type { BodyId } from '../../core/body';
import { drawBall, dress } from '../../gfx/body';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { drawGround, drawPlace } from '../../world/art';
import { disc, emojiAt } from '../duel/draw';
import {
  FENCES,
  H,
  HEARTH,
  HILL,
  INN,
  ISLE,
  JAR,
  LEDGE,
  PILE,
  PITS,
  POND,
  POT,
  under,
  W,
  WELL,
} from './land';
import { partyHop, type Bell, type Eat } from './play';
import { FOODS, POT_MS, willBe, type Pot } from './pot';
import type { Town } from './town';

const TAU = Math.PI * 2;
const ink = '#3b2a1e';
/** 마당 흙빛. 땅 밖까지 이어 칠한다 */
export const YARD = '#dcc393';
/** 발은 걷는 자리보다 이만큼 아래 */
const FEET = 13;

const LANDS = {
  width: W,
  height: H,
  areas: [
    { kind: 'plaza', x: 0, y: 0, w: 446, h: H },
    { kind: 'road', x: 430, y: 282, w: 140, h: 76 },
    { kind: 'hill', ...HILL },
  ],
} as unknown as Parameters<typeof drawGround>[1];

function rock(g: Ctx, x: number, y: number, r: number, color = '#9aa0a6'): void {
  g.fillStyle = 'rgba(50,50,30,0.28)';
  g.beginPath();
  g.ellipse(x + 3, y + r * 0.62, r * 1.12, r * 0.5, 0, 0, TAU);
  g.fill();
  g.fillStyle = color;
  g.strokeStyle = '#6d747b';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const far = r * (0.94 + ((i * 7) % 4) * 0.045);
    g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far * 0.92);
  }
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.32)';
  g.beginPath();
  g.ellipse(x - r * 0.25, y - r * 0.36, r * 0.44, r * 0.24, -0.4, 0, TAU);
  g.fill();
}

/** 움직이지 않는 땅은 한 번만 굽는다 */
export function bakeLand(k: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(W * k);
  canvas.height = Math.ceil(H * k);
  const g = canvas.getContext('2d')!;
  g.scale(k, k);
  drawGround(g, LANDS, 'season.spring', { x: 0, y: 0, w: W, h: H });
  // 벼랑 위의 턱
  g.fillStyle = '#b9ad84';
  g.beginPath();
  g.ellipse(LEDGE.x, LEDGE.y + 8, LEDGE.r + 9, LEDGE.r + 4, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#cfd69a';
  g.beginPath();
  g.ellipse(LEDGE.x, LEDGE.y, LEDGE.r + 8, LEDGE.r, 0, 0, TAU);
  g.fill();
  // 못
  g.fillStyle = '#c9b98a';
  g.beginPath();
  g.roundRect(POND.x - 7, POND.y - 6, POND.w + 14, POND.h + 14, 34);
  g.fill();
  g.fillStyle = '#4c9bbf';
  g.beginPath();
  g.roundRect(POND.x, POND.y, POND.w, POND.h, 28);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.beginPath();
  g.roundRect(POND.x + 6, POND.y + 5, POND.w - 12, 22, 14);
  g.fill();
  rock(g, ISLE.x, ISLE.y + 4, ISLE.r + 5, '#a9ad9c');
  g.fillStyle = '#9fb873';
  g.beginPath();
  g.ellipse(ISLE.x, ISLE.y, ISLE.r - 3, ISLE.r - 9, 0, 0, TAU);
  g.fill();
  // 골짜기
  for (const p of PITS) {
    g.fillStyle = '#6f5a3e';
    g.fillRect(p.x - 5, p.y - 5, p.w + 10, p.h + 10);
  }
  for (const p of PITS) {
    g.fillStyle = '#1f1a1c';
    g.fillRect(p.x, p.y, p.w, p.h);
  }
  g.fillStyle = '#4b3b2b';
  for (let i = 0; i < 9; i++) {
    const y = 456 + i * 21;
    g.beginPath();
    g.moveTo(850, y);
    g.lineTo(860 + (i % 3) * 4, y + 8);
    g.lineTo(850, y + 17);
    g.fill();
  }
  for (let i = 0; i < 6; i++) {
    const x = 852 + i * 18;
    g.beginPath();
    g.moveTo(x, 400);
    g.lineTo(x + 9, 412 + (i % 3) * 4);
    g.lineTo(x + 18, 400);
    g.fill();
  }
  // 울타리
  for (const f of FENCES) {
    g.fillStyle = 'rgba(60,45,20,0.2)';
    g.fillRect(f.x + 4, f.y, f.w - 2, f.h + 5);
    for (let y = f.y + 6; y < f.y + f.h; y += 21) {
      g.fillStyle = '#8a6238';
      g.fillRect(f.x + 5, y - 6, 20, 19);
      g.fillStyle = '#b98d58';
      g.fillRect(f.x + 5, y - 6, 20, 5);
    }
    g.fillStyle = '#a5774a';
    g.fillRect(f.x + 11, f.y, 7, f.h);
  }
  // 숲의 풀숲
  for (let i = 0; i < 26; i++) {
    const x = 482 + ((i * 97) % 470);
    const y = 24 + ((i * 163) % 600);
    if (under(x, y) || under(x + 14, y) || under(x - 14, y) || under(x, y + 12)) continue;
    g.fillStyle = i % 2 ? '#5d9147' : '#6ba052';
    for (const s of [-8, 0, 8]) {
      g.beginPath();
      g.arc(x + s, y - (s ? 0 : 4), 7, 0, TAU);
      g.fill();
    }
  }
  return canvas;
}

export function drawBell(g: Ctx, b: Bell, now: number, t: number): void {
  const age = t - b.at;
  const dull = t - b.dull;
  const swing =
    age < 1500
      ? Math.sin(age / 75) * 0.75 * (1 - age / 1500)
      : dull < 300
        ? Math.sin(dull / 30) * 0.12
        : Math.sin(now / 900 + b.x) * 0.05;
  g.save();
  g.translate(b.x, b.y);
  if (b.rung) {
    g.globalAlpha = 0.34 + Math.sin(now / 300 + b.x) * 0.1;
    disc(g, 0, 0, 21, '#ffe066');
    g.globalAlpha = 1;
  }
  g.strokeStyle = '#7a5836';
  g.lineWidth = 3.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-13, 14);
  g.lineTo(-13, -15);
  g.lineTo(13, -15);
  g.lineTo(13, 14);
  g.stroke();
  g.translate(0, -14);
  g.rotate(swing);
  g.fillStyle = b.rung ? '#ffd43b' : '#d8a93a';
  g.strokeStyle = b.rung ? '#b97b00' : '#8a6a1c';
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(-9, 19);
  g.quadraticCurveTo(-7.5, 14, -6.5, 8);
  g.quadraticCurveTo(-5.5, 2, 0, 2);
  g.quadraticCurveTo(5.5, 2, 6.5, 8);
  g.quadraticCurveTo(7.5, 14, 9, 19);
  g.closePath();
  g.fill();
  g.stroke();
  disc(g, 0, 20.5, 2.8, '#7a5836');
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillRect(-3.6, 6, 2.2, 8);
  g.restore();
}

/** 바닥에 남은 것: 얼음길·구름·불, 그리고 못의 물결 */
export function drawTrails(g: Ctx, s: Eat, now: number): void {
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 9; i++) {
    const x = POND.x + 14 + ((i * 53) % (POND.w - 46)) + Math.sin(now / 900 + i) * 5;
    const y = POND.y + 26 + ((i * 37) % (POND.h - 38));
    if (Math.hypot(x + 9 - ISLE.x, y - ISLE.y) < ISLE.r + 14) continue;
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 5, y - 4, x + 10, y);
    g.quadraticCurveTo(x + 15, y + 4, x + 20, y);
  }
  g.stroke();
  const ice = s.trails.filter((q) => q.kind === 'ice');
  for (const [r, color] of [
    [2, '#8fc9e8'],
    [0, '#d9f2ff'],
  ] as const)
    for (const q of ice) {
      const k = Math.min(1, (q.until - s.t) / 500);
      disc(g, q.x, q.y + 6, Math.max(0, q.r * (0.35 + 0.65 * k) + r), color);
    }
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [i, q] of ice.entries())
    if (i % 3 === 0) g.fillRect(q.x - 5, q.y + 2 + (i % 2) * 5, 9, 1.6);
  for (const q of s.trails) {
    if (q.kind === 'fire')
      for (let i = 0; i < 3; i++)
        emojiAt(g, '🔥', q.x + (i - 1) * 13, q.y + 2 + Math.sin(now / 60 + i) * 3, 19);
  }
}
/** 노란 구름은 사람보다 위에 */
export function drawFumes(g: Ctx, s: Eat, now: number): void {
  for (const q of s.trails) {
    if (q.kind !== 'fume') continue;
    const age = s.t - q.at;
    const k = Math.min(1, age / 160);
    g.globalAlpha = Math.max(0, Math.min(0.62, (q.until - s.t) / 500));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + now / 1400;
      disc(
        g,
        q.x + Math.cos(a) * q.r * 0.6 * k,
        q.y + Math.sin(a) * q.r * 0.5 * k,
        q.r * 0.42 * k,
        i % 2 ? '#e3d96b' : '#cfc451',
      );
    }
    disc(g, q.x, q.y, q.r * 0.5 * k, '#e9e08a');
    g.globalAlpha = 1;
  }
}

/** 늘 타는 모닥불과 젖은 장작더미, 솥과 물동이 */
export function drawHearth(g: Ctx, now: number): void {
  const { x, y } = HEARTH;
  shadow(g, x, y + 8, 17);
  g.strokeStyle = '#6b4a2b';
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - 13, y + 7);
  g.lineTo(x + 13, y + 2);
  g.moveTo(x - 13, y + 2);
  g.lineTo(x + 13, y + 7);
  g.stroke();
  emojiAt(g, '🔥', x, y - 7 + Math.sin(now / 90) * 1.5, 26 + Math.sin(now / 70) * 2);
}
export function drawPile(g: Ctx, s: Eat, now: number): void {
  const { x, y } = PILE;
  const on = s.t - s.pile < 4000;
  shadow(g, x, y + 14, 26);
  for (const [i, [dx, dy]] of (
    [
      [-13, 10],
      [0, 10],
      [13, 10],
      [-7, 0],
      [7, 0],
      [0, -9],
    ] as const
  ).entries()) {
    disc(g, x + dx, y + dy, 7.4, on ? '#4a3427' : '#6f5641');
    disc(g, x + dx, y + dy, 4.6, on ? '#7a4a2c' : '#a98a68');
    if (!on && i % 2) disc(g, x + dx - 2, y + dy - 4, 1.5, '#bfe6fb');
  }
  if (!on) return;
  for (let i = 0; i < 4; i++)
    emojiAt(g, '🔥', x - 15 + i * 10, y - 8 + Math.sin(now / 70 + i * 2) * 4, 21);
  // 김이 종까지 오른다
  for (let i = 0; i < 4; i++) {
    const q = (now / 900 + i / 4) % 1;
    g.globalAlpha = 0.6 * (1 - q);
    disc(g, x + Math.sin(now / 200 + i) * 7, y - 14 - q * 40, 6 + q * 8, '#ffffff');
  }
  g.globalAlpha = 1;
}
export function drawPotStand(g: Ctx, now: number, busy: number): void {
  const { x, y } = POT;
  shadow(g, x, y + 14, 28);
  g.fillStyle = '#a48a6a';
  g.beginPath();
  g.roundRect(x - 25, y - 3, 50, 21, 6);
  g.fill();
  g.fillStyle = '#57402e';
  g.beginPath();
  g.roundRect(x - 8, y + 5, 16, 13, 4);
  g.fill();
  emojiAt(g, '🔥', x, y + 11, 11 + Math.sin(now / 80) * 1.5);
  g.fillStyle = '#33302f';
  g.beginPath();
  g.ellipse(x, y - 3, 24, 14, 0, 0, Math.PI);
  g.fill();
  g.beginPath();
  g.ellipse(x, y - 6, 24, 9, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#e8c37b';
  g.beginPath();
  g.ellipse(x, y - 6, 20, 6.4, 0, 0, TAU);
  g.fill();
  for (let i = 0; i < 4; i++) {
    const q = (now / (900 - busy * 550) + i * 0.27) % 1;
    disc(g, x - 12 + ((i * 11) % 25), y - 6 + (i % 2) * 2, q * (2.4 + busy * 3), '#f7e2b5');
  }
  // 물동이
  shadow(g, JAR.x, JAR.y + 11, 15);
  g.fillStyle = '#8a5f45';
  g.beginPath();
  g.ellipse(JAR.x, JAR.y, 14, 15, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#6d4934';
  g.beginPath();
  g.ellipse(JAR.x, JAR.y - 12, 10, 4, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#9fd8ee';
  g.beginPath();
  g.ellipse(JAR.x, JAR.y - 12, 7.4, 2.7, 0, 0, TAU);
  g.fill();
}

/** 나. pose는 마을이 늘이거나 감춘 것 */
export function drawHero(g: Ctx, s: Eat, w: Town, now: number): void {
  const { me } = s;
  const { pose } = w;
  if (pose.hidden) return;
  const m = me.move;
  // 막힌 데 내려 되밀리는 동안은 거기서 온다
  let [x, y] = [me.x, me.y];
  const back = me.back ? Math.min(1, (s.t - me.back.at) / 260) : 1;
  if (me.back && back < 1) {
    x = me.back.x + (x - me.back.x) * back;
    y = me.back.y + (y - me.back.y) * back;
  }
  const hurt = s.t - me.hurtAt;
  const lift =
    (m?.lift ?? 0) + pose.lift + (back < 1 ? Math.sin(back * Math.PI) * 16 : 0) + partyHop(s);
  const face = Math.cos(me.dir) < 0 ? -1 : 1;
  const fly = m?.body === 'puff';
  if (!m || m.body !== 'dough')
    shadow(g, x, y + FEET, Math.max(4, (fly ? 15 : 12) * (1 - lift / 110)));
  if (m?.body === 'dough') {
    shadow(g, x, y + FEET, 13);
    const since = s.t - me.bounceAt;
    const k = Math.max(0, 1 - since / 130);
    g.save();
    g.translate(x, y - Math.abs(Math.sin((s.t - m.at) / 90)) * 7);
    drawBall(g, 15, ((s.t - m.at) / 1000) * 15 * face, { dir: me.bounceDir, k });
    g.restore();
    return;
  }
  g.save();
  g.translate(x, y + FEET - lift);
  const on = me.body === 'honey' ? under(x, y) : null;
  // 벽에서는 옆으로 누워 걷는다
  if (on === 'hill' || on === 'house' || on === 'rock') {
    g.translate(0, -12);
    g.rotate(Math.abs(Math.cos(me.dir)) > 0.5 ? -face * 0.35 : -Math.PI / 2 + 0.25);
    g.translate(0, 12);
  }
  if (me.body === 'dough' && hurt < 300) {
    const k = 1 + 0.6 * Math.cos((hurt / 300) * Math.PI * 0.5);
    g.scale(k, 1 / Math.sqrt(k));
  }
  if (pose.stretch) {
    const { dir, k } = pose.stretch;
    g.translate(0, -18);
    g.rotate(dir);
    g.translate((k - 1) * 18, 0);
    g.scale(k, 1 / Math.sqrt(k));
    g.rotate(-dir);
    g.translate(0, 18);
  }
  if (fly) {
    const k = 1.12 + Math.min(0.42, m.lift / 90);
    g.rotate(Math.sin(now / 210) * 0.12);
    g.scale(k, k * 0.94);
  }
  if (m && (m.body === 'ice' || m.body === 'honey' || m.body === null || m.body === 'fire')) {
    g.translate(0, -12);
    if (m.body === 'ice') g.rotate(face * 1.35);
    else g.rotate(face * Math.min(1, m.gone / m.far) * TAU);
    g.translate(0, 12);
  }
  if (m?.body === 'toot') g.rotate(face * 0.5);
  dress(g, me.body, { tall: 44, wide: 27, moving: me.moving, face }, now, () => {
    g.save();
    g.translate(0, -FEET);
    drawFigure(g, HERO, {
      step: me.moving ? Math.sin(now / (me.running ? 48 : 66)) : 0,
      look: Math.cos(me.dir),
      back: Math.sin(me.dir) < -0.75 && !m,
    });
    g.restore();
  });
  g.restore();
}

export function drawPuppy(g: Ctx, s: Eat, now: number): void {
  const { pup, me } = s;
  const { body } = pup;
  const since = s.t - pup.turned;
  let lift = partyHop(s, 5);
  let [x, y] = [pup.x, pup.y];
  if (body === 'dough' && pup.moving) lift += Math.abs(Math.sin(now / 110)) * 15;
  if (body === 'puff') lift += 30 + Math.sin(now / 340) * 5;
  if (body === 'honey') {
    // 내 등에 붙어 있다
    y += 2;
    lift += (me.move?.lift ?? 0) + 6;
  }
  if (since < 260) lift += Math.sin((since / 260) * Math.PI) * 16;
  const slide = body === 'ice' && pup.moving;
  const start = body === 'toot' && Math.floor(now / 2600) % 2 === 0 && now % 2600 < 520;
  shadow(g, x, y + FEET, Math.max(4, 11 - lift / 9));
  if (body === 'puff') {
    // 끈 달린 풍선
    g.strokeStyle = '#8d6b45';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(me.x, me.y - 6 - (me.move?.lift ?? 0));
    g.quadraticCurveTo((me.x + x) / 2, me.y + 14, x, y + 2 - lift);
    g.stroke();
  }
  if (start) x += Math.sin(now / 28) * 1.6;
  const face = start ? -pup.face : pup.face;
  g.save();
  g.translate(x, y + FEET - lift);
  if (slide) {
    g.translate(0, -5);
    g.rotate(pup.face * 0.14 + Math.sin(now / 90) * 0.08);
    g.scale(1.15, 0.72);
  }
  dress(g, body, { tall: 27, wide: 25, moving: pup.moving, face, pet: true }, now, () =>
    drawPup(g, 'pup', 0, 0, now, {
      face,
      moving: pup.moving && !slide,
      sit: !pup.moving && body !== 'puff',
      bare: true,
    }),
  );
  g.restore();
  if (start) disc(g, x - face * -20, y + 6, 5 + ((now % 2600) / 520) * 7, 'rgba(222,210,100,0.55)');
  if (body === 'fire' && now % 1500 < 260)
    for (let i = 0; i < 4; i++)
      disc(
        g,
        x + pup.face * (16 + i * 5 + (now % 1500) / 20),
        y - 6 + Math.sin(i * 3) * 5,
        3 - i * 0.4,
        i % 2 ? '#ffd43b' : '#ff922b',
      );
}

/** 휘두른 자국 */
export function drawSwing(g: Ctx, s: Eat): void {
  const swing = s.h.me.swing;
  if (!swing) return;
  const age = s.h.t - swing.at;
  if (age > 210 || age < 0) return;
  const q = age / 210;
  const half = (55 * Math.PI) / 180;
  const flip = swing.n === 2 ? -1 : 1;
  const wide = (swing.n === 3 ? 17 : 11) * (1 - q * 0.6);
  g.globalAlpha = 1 - q * q;
  g.lineCap = 'round';
  const hot = s.me.body === 'fire';
  for (const [color, w] of [
    [hot ? '#ff922b' : '#bfe3ff', wide + 6],
    ['#ffffff', wide],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    const a = swing.dir - half * flip;
    g.arc(
      s.me.x,
      s.me.y - 4,
      swing.reach - 8,
      a,
      a + half * 2 * flip * Math.min(1, 0.25 + q * 2.6),
      flip < 0,
    );
    g.stroke();
  }
  g.globalAlpha = 1;
}
/** 꿀에 붙은 놈과 나 사이의 늘어진 줄 */
export function drawStrings(g: Ctx, from: { x: number; y: number }, to: { x: number; y: number }) {
  g.strokeStyle = '#f5a614';
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  for (const s of [-4, 4]) {
    g.moveTo(from.x, from.y + s);
    g.quadraticCurveTo((from.x + to.x) / 2, (from.y + to.y) / 2 + 9 + s, to.x, to.y + s);
  }
  g.stroke();
}

/** 솥 위의 김 속에 지금대로면 될 모습이 비친다. 던진 것은 솥으로 날아간다 */
export function drawBrew(
  g: Ctx,
  pot: Pot,
  now: number,
  t: number,
  from: (i: number) => { x: number; y: number },
): void {
  const { x, y } = POT;
  const rim = y - 10;
  const boil = pot.stage === 'boil' ? Math.min(1, (t - pot.at) / POT_MS.boil) : 0;
  if (pot.stage === 'pick' || pot.stage === 'boil') {
    for (let i = 0; i < 6; i++) {
      const q = (now / (1500 - boil * 900) + i / 6) % 1;
      g.globalAlpha = 0.5 * (1 - q);
      disc(
        g,
        x + Math.sin(now / 300 + i * 2) * 14,
        rim - q * 62,
        9 + q * 13,
        ['#ffffff', '#fff3d6'][i % 2]!,
      );
    }
    g.globalAlpha = 1;
    const body: BodyId | null = willBe(pot);
    if (body) {
      g.save();
      g.translate(x, rim - 26 - Math.sin(now / 320) * 3 - boil * 12);
      g.globalAlpha = 0.8;
      disc(g, 0, -22, 34, 'rgba(255,255,255,0.72)');
      g.scale(0.95, 0.95);
      dress(g, body, { tall: 44, wide: 27, moving: true, face: 1 }, now, () => {
        g.save();
        g.translate(0, -FEET);
        drawFigure(g, HERO, { step: Math.sin(now / 90) });
        g.restore();
      });
      g.restore();
    }
  }
  for (const f of pot.flying) {
    const q = Math.min(1, (t - f.at) / POT_MS.fly);
    const p = from(f.i);
    g.save();
    g.translate(p.x + (x - p.x) * q, p.y + (rim - p.y) * q - Math.sin(q * Math.PI) * 46);
    g.rotate(q * 7);
    emojiAt(g, FOODS[f.i]!.icon, 0, 0, 24 - q * 6);
    g.restore();
  }
}
/** 그릇: 솥에서 내 입으로 */
export function drawBowl(g: Ctx, s: Eat, pot: Pot, now: number): void {
  if (pot.stage !== 'bowl' && pot.stage !== 'gulp') return;
  const q = pot.stage === 'bowl' ? Math.min(1, (s.t - pot.at) / POT_MS.bowl) : 1;
  const tip = pot.stage === 'gulp' ? Math.min(1, (s.t - pot.at) / 300) : 0;
  const to = { x: s.me.x, y: s.me.y - 8 };
  g.save();
  g.translate(
    POT.x + (to.x - POT.x) * q,
    POT.y - 14 + (to.y - POT.y + 14) * q - Math.sin(q * Math.PI) * 34,
  );
  g.rotate(tip * 0.5);
  g.fillStyle = '#fffaf0';
  g.strokeStyle = '#8d6b45';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, 0, 13, 0, Math.PI);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#e8c37b';
  g.beginPath();
  g.ellipse(0, 0, 12, 3.4 * (1 - tip * 0.7), 0, 0, TAU);
  g.fill();
  g.restore();
  if (pot.stage === 'gulp') disc(g, to.x + Math.sin(now / 50) * 3, to.y + 6, 2, ink);
}
export function drawInn(g: Ctx, now: number): void {
  drawPlace(g, INN, { locked: false, lit: false }, 'season.spring', now);
}
export function drawWell(g: Ctx): void {
  const { x, y } = WELL;
  shadow(g, x, y + 12, 24);
  disc(g, x, y + 4, 20, '#8d9297');
  g.fillStyle = '#b3b8bd';
  g.beginPath();
  g.ellipse(x, y - 2, 20, 13, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#7b8186';
  g.lineWidth = 1.6;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * 20, y + 1 + Math.sin(a) * 12);
    g.lineTo(x + Math.cos(a) * 20, y + 7 + Math.sin(a) * 15);
    g.stroke();
  }
}
/** 바위는 뒤에 선 것을 가리게 따로 그린다 */
export const drawStoneAt = rock;
