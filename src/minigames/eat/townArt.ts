/** 먹으면 바뀌는 몸(M9-107)의 마을 그림: 사람 셋과 우물·처마가 바뀐 몸을 보고 하는 짓 */
import type { BodyId } from '../../core/body';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import type { Look } from '../../data/schema';
import { disc, emojiAt, textAt } from '../duel/draw';
import { drawStrings } from './art';
import { INN, WELL } from './land';
import type { Eat } from './play';
import type { Folk, Town, Who } from './town';

const TAU = Math.PI * 2;
const FEET = 13;
const LOOKS: Partial<Record<Who, { look: Look; k: number }>> = {
  dalle: { look: { shirt: '#d9688a', hat: 'none' }, k: 1 },
  kong: { look: { shirt: '#7fae4a', hat: 'none' }, k: 0.75 },
  hani: { look: { shirt: '#5a7fc4', hat: 'none' }, k: 1 },
};
function limb(g: Ctx, x: number, y: number, tx: number, ty: number, color: string, wide = 4) {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(tx, ty);
  g.stroke();
}
const steam = (g: Ctx, x: number, y: number, now: number, n: number, tall: number, r: number) => {
  for (let i = 0; i < n; i++) {
    const q = (now / 1000 + i / n) % 1;
    g.globalAlpha = 0.6 * (1 - q);
    disc(g, x + Math.sin(now / 240 + i * 2) * r, y - q * tall, r * (0.5 + q), '#ffffff');
  }
  g.globalAlpha = 1;
};

export function drawFolk(g: Ctx, f: Folk, s: Eat, now: number): void {
  const { look, k } = LOOKS[f.who]!;
  const { act } = f;
  const age = act ? s.t - act.at : 0;
  const key = act ? (`${f.who}.${act.body}` as `${Who}.${BodyId}`) : null;
  const sit = key === 'kong.toot' && age > 250;
  shadow(g, f.x, f.y + FEET, Math.max(3, 12 * k - f.lift / 9));
  g.save();
  g.translate(f.x, f.y + FEET - f.lift);
  g.scale(k, k);
  g.rotate(f.lean);
  if (sit) {
    g.translate(0, 5);
    g.scale(1.1, 0.8);
  }
  g.translate(0, -FEET);
  const near = act && f.who !== 'well';
  const face = near ? (s.me.x < f.x ? -1 : 1) : f.face;
  drawFigure(g, look, {
    look: f.moving || near ? face * 0.8 : 0,
    step: f.moving ? Math.sin(now / 80) : 0,
    blink: sit || key === 'hani.fire' || (!act && now % 3400 < 130),
  });
  if (act && key) props(g, key, act.body, age, face, now);
  g.restore();
  if (key === 'kong.dough' && age < 1150)
    limb(
      g,
      f.x,
      f.y - 2,
      s.me.x + Math.cos(act!.dir + Math.PI) * 26,
      s.me.y + Math.sin(act!.dir + Math.PI) * 26 - 4,
      '#f1c9a0',
      4,
    );
  if (key === 'hani.honey') drawStrings(g, { x: f.x, y: f.y }, { x: s.me.x, y: s.me.y });
  if (key === 'kong.puff')
    limb(g, f.x + 3, f.y - 14 - f.lift, s.me.x, s.me.y - 16 - f.lift, '#8d6b45', 1.8);
}

/** 사람의 자리(가운데가 0, 발이 13)에 덧그리는 것 */
function props(
  g: Ctx,
  key: `${Who}.${BodyId}`,
  _body: BodyId,
  age: number,
  face: number,
  now: number,
): void {
  switch (key) {
    case 'dalle.fire': {
      // 꼬챙이의 고구마가 노릇노릇
      const q = Math.min(1, age / 1500);
      limb(g, face * 8, 2, face * 27, -5, '#8a6238', 3);
      g.save();
      g.translate(face * 32, -7);
      g.rotate(0.3);
      g.fillStyle = q < 0.6 ? '#9c4a63' : '#b5702f';
      g.beginPath();
      g.ellipse(0, 0, 10, 6, 0, 0, TAU);
      g.fill();
      if (q > 0.6) {
        g.fillStyle = '#ffd36b';
        g.beginPath();
        g.ellipse(0, -1, 6, 3, 0, 0, TAU);
        g.fill();
      }
      g.restore();
      if (q > 0.6) steam(g, face * 32, -14, now, 3, 18, 4);
      return;
    }
    case 'dalle.dough':
      // 콩고물을 탈탈
      limb(g, face * 8, 2, face * 21, -6 + Math.sin(age / 60) * 6, '#f1c9a0');
      for (let i = 0; i < 8; i++) {
        const q = (age / 500 + i / 8) % 1;
        disc(g, face * (22 + ((i * 13) % 22)), -12 + q * 24, 2.3, i % 2 ? '#e0b45c' : '#f3d58f');
      }
      return;
    case 'dalle.puff':
      g.save();
      g.translate(face * 10, 0);
      g.rotate(face * (-1.1 + Math.min(1, age / 220) * 1.5 + Math.sin(age / 80) * 0.12));
      limb(g, 0, 0, 0, -34, '#8a6238', 3.4);
      g.fillStyle = '#d9b45a';
      g.beginPath();
      g.moveTo(-4, -31);
      g.lineTo(-10, -50);
      g.lineTo(10, -50);
      g.lineTo(4, -31);
      g.fill();
      g.restore();
      return;
    case 'dalle.ice':
      limb(g, 6, 0, 15, -17, '#f1c9a0');
      g.fillStyle = '#a5774a';
      g.fillRect(3, -22, 26, 4);
      emojiAt(g, '🍲', 16, -29, 14);
      return;
    case 'dalle.honey':
      limb(g, face * 8, 0, face * 23, -3 + (Math.floor(age / 500) % 2) * 9, '#f1c9a0');
      return;
    case 'kong.fire':
      // 앞머리가 그을렸다
      disc(g, -5, -19, 4.6, 'rgba(40,34,30,0.72)');
      disc(g, 5, -20, 4, 'rgba(40,34,30,0.72)');
      steam(g, 0, -27, now, 2, 14, 3);
      return;
    case 'kong.honey':
      g.fillStyle = '#e8697a';
      g.beginPath();
      g.ellipse(face * 10, -5 + Math.sin(age / 70) * 3, 6, 3.2, 0, 0, TAU);
      g.fill();
      return;
    case 'kong.toot':
      textAt(g, 'ㅋㅋㅋ', Math.sin(age / 70) * 2, -36, 17, '#e59a00');
      return;
    case 'hani.fire':
      // 눈썹 자리만 허옇다
      for (const x of [-4.5, 4.5]) {
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.fillRect(x - 3, -18, 6, 2.6);
      }
      disc(g, -9, -8, 3, 'rgba(40,34,30,0.5)');
      limb(g, face * 8, 3, 2, -15, '#f1c9a0', 3.4);
      return;
    case 'hani.puff':
      textAt(g, '?', face * 5, -36 + Math.sin(age / 90) * 3, 18, '#3b2a1e');
      return;
    case 'hani.ice':
      if (age < 620) {
        // 멋있게
        limb(g, -8, 1, -18, -10, '#5a7fc4');
        limb(g, 8, 1, 17, 8, '#5a7fc4');
        emojiAt(g, '✨', 15, -22, 13);
      } else
        for (const a of [0, 2.1, 4.2])
          emojiAt(g, '⭐', Math.cos(now / 160 + a) * 14, -26 + Math.sin(now / 160 + a) * 4, 9);
      return;
    default:
  }
}

/** 우물과 처마가 하는 짓. 사람보다 앞에 그린다 */
export function drawThings(g: Ctx, s: Eat, w: Town, now: number): void {
  const { x, y } = WELL;
  const well = w.folk.well.act;
  const age = well ? s.t - well.at : 0;
  const level = y - 2;
  const water = (color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, level, 14.5, 8.5, 0, 0, TAU);
    g.fill();
  };
  water(well?.body === 'ice' ? '#dff4ff' : '#3f86a8');
  switch (well?.body) {
    case 'fire':
      for (let i = 0; i < 5; i++)
        disc(
          g,
          x - 9 + i * 4.6,
          level + (i % 2) * 3,
          1.5 + ((now / 110 + i * 0.7) % 1) * 3.4,
          '#cdeaf6',
        );
      steam(g, x, level, now, 6, 52, 8);
      break;
    case 'ice':
      g.strokeStyle = '#8fc9e8';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x - 9, level - 2);
      g.lineTo(x + 1, level + 1);
      g.lineTo(x + 8, level - 4);
      g.stroke();
      emojiAt(g, '❄️', x, level - 24 - Math.sin(now / 200) * 2, 15);
      break;
    case 'toot':
      // 메아리가 세 번, 작아지며 올라온다
      for (let i = 0; i < 3; i++) {
        const q = (age - i * 520) / 1000;
        if (q < 0 || q > 1) continue;
        g.globalAlpha = 1 - q;
        textAt(g, '뿡…', x + i * 9 - 8, level - 14 - q * 40, 20 - i * 5, '#8a7a1c');
        g.globalAlpha = 1;
      }
      break;
    default:
  }
  if (w.bucket) {
    drawStrings(g, { x: s.me.x, y: s.me.y }, w.bucket);
    g.fillStyle = '#a5774a';
    g.fillRect(w.bucket.x - 9, w.bucket.y - 5, 18, 16);
    g.fillStyle = '#6d4934';
    g.fillRect(w.bucket.x - 9, w.bucket.y - 1, 18, 3);
  }
  for (const p of w.prints) {
    g.globalAlpha = Math.min(0.85, (5000 - (s.t - p.at)) / 900);
    disc(g, p.x, p.y, 4.6, '#e89a10');
    for (let i = 0; i < 4; i++)
      disc(g, p.x - 5 + i * 3.4, p.y - 6 - (i % 3 ? 1.6 : 0), 1.8, '#e89a10');
    g.globalAlpha = 1;
  }
  inn(g, s, w, now);
}
function inn(g: Ctx, s: Eat, w: Town, now: number): void {
  const { x, y, w: wide } = INN.art;
  const act = w.folk.inn.act;
  const eave = y + 30;
  const body = act?.body;
  // 처마 끝의 시래기 다발
  for (const i of [0, 1, 2]) {
    const hx = x + 16 + i * 13;
    const sway = body === 'toot' ? Math.sin(now / 34 + i) * 0.4 : Math.sin(now / 700 + i) * 0.07;
    g.save();
    g.translate(hx, eave);
    g.rotate(sway);
    g.strokeStyle = body === 'fire' ? '#3a2c22' : '#6f8f3d';
    g.lineWidth = 2.6;
    const long = body === 'fire' ? 8 : 15;
    g.beginPath();
    for (const d of [-3, 0, 3]) {
      g.moveTo(0, 0);
      g.lineTo(d, long);
    }
    g.stroke();
    g.restore();
    if (body === 'fire') steam(g, hx, eave, now + i * 300, 2, 20, 3);
  }
  if (!act) {
    if (w.folk.dalle.act?.body === 'toot') windows(g, s.t - w.folk.dalle.act.at);
    return;
  }
  const age = s.t - act.at;
  if (body === 'ice') {
    const grow = Math.min(1, age / 900) * Math.min(1, (act.until - s.t) / 500);
    g.fillStyle = '#e2f5ff';
    g.strokeStyle = '#7cc0e8';
    g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      const ix = x + 8 + (i * (wide - 16)) / 8;
      const long = (13 + ((i * 7) % 5) * 4) * grow;
      g.beginPath();
      g.moveTo(ix - 4, eave - 2);
      g.lineTo(ix + 4, eave - 2);
      g.lineTo(ix, eave - 2 + long);
      g.closePath();
      g.fill();
      g.stroke();
    }
  }
  if (body === 'toot') {
    windows(g, age);
    g.strokeStyle = 'rgba(90,70,40,0.6)';
    g.lineWidth = 2;
    for (const d of [-1, 1]) {
      g.beginPath();
      g.arc(
        x + wide / 2,
        y + 54,
        20 + ((now / 30) % 8),
        d > 0 ? -0.5 : Math.PI - 0.5,
        d > 0 ? 0.5 : Math.PI + 0.5,
      );
      g.stroke();
    }
  }
}
/** 창을 다 연다 */
function windows(g: Ctx, age: number): void {
  const { x, y, w } = INN.art;
  const open = Math.min(1, age / 260);
  for (const s of [-1, 1]) {
    const wx = x + w / 2 + s * 33;
    g.fillStyle = '#3a2a1e';
    g.fillRect(wx - 8, y + 41, 16, 15);
    g.fillStyle = '#e9d3a4';
    g.fillRect(wx - 8 - 10 * open, y + 40, 8, 17);
    g.fillRect(wx + 10 * open, y + 40, 8, 17);
  }
}
