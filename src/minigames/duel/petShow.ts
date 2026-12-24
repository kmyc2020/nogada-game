/** 전설부터의 싸움 재주 연출(M9-04): 등급과 자란 만큼 크고 화려하다. 규칙에는 닿지 않는다 */
import type { DuelPet } from '../../core/pets';
import { ARENA } from '../../core/duel';

type G = CanvasRenderingContext2D;
interface At {
  x: number;
  y: number;
}
export const SHOW_MS = 1100;
const TAU = Math.PI * 2;

const ring = (g: G, { x, y }: At, r: number, width: number, color: string, flat = 1) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, r), Math.max(0, r * flat), 0, 0, TAU);
  g.stroke();
};
const ray = (g: G, { x, y }: At, a: number, from: number, to: number, width: number) => {
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from);
  g.lineTo(x + Math.cos(a) * to, y + Math.sin(a) * to);
  g.stroke();
};

/** age = 재주를 부린 뒤의 시간. 흐리게 사라지는 그림이라 위험한 자리를 가리지 않는다 */
export function drawPetShow(
  g: G,
  pet: DuelPet,
  age: number,
  { me, foe, from }: { me: At; foe: At; from: At },
): void {
  if (pet.rank < 3 || age < 0 || age > SHOW_MS) return;
  const k = age / SHOW_MS;
  const fade = 1 - k;
  const big = 1 + pet.form * 0.22 + (pet.rank > 3 ? 0.25 : 0);
  const main = pet.glow ?? '#ffd43b';
  g.save();
  g.lineCap = 'round';
  // 싸움터에 펫의 빛깔이 한 번 스친다
  g.globalAlpha = 0.24 * fade;
  g.fillStyle = main;
  g.beginPath();
  g.roundRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top, 14);
  g.fill();
  g.globalAlpha = 0.85 * fade;
  const count = 6 + pet.form * 3;
  if (pet.kind === 'ram') {
    // 별똥처럼 내리꽂히고, 닿은 자리에서 빛살이 터진다
    const fly = Math.min(1, k * 3);
    const tip = { x: from.x + (foe.x - from.x) * fly, y: from.y + (foe.y - from.y) * fly };
    for (const [w, c] of [
      [18 * big, main],
      [8 * big, '#fff3bf'],
      [3 * big, '#ffffff'],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = w * fade;
      g.beginPath();
      g.moveTo(from.x, from.y - 60 * (1 - fly));
      g.quadraticCurveTo((from.x + foe.x) / 2, Math.min(from.y, foe.y) - 50, tip.x, tip.y);
      g.stroke();
    }
    if (fly < 1) return g.restore();
    const out = (k - 0.33) / 0.67;
    for (let i = 0; i < count; i++) {
      g.strokeStyle = i % 2 ? '#fff3bf' : main;
      const a = (i / count) * TAU + 0.3;
      ray(g, foe, a, 18 + out * 40 * big, 30 + out * 78 * big, 5 * (1 - out) + 0.5);
    }
    ring(g, foe, 20 + out * 70 * big, 7 * (1 - out), main);
  } else if (pet.kind === 'splash') {
    // 발밑에서 물기둥이 솟는다
    const rise = Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5);
    for (let i = 0; i < 3 + pet.form; i++) {
      const x = foe.x + (i - (2 + pet.form) / 2) * 20 * big;
      const h = (70 + (i % 2) * 34) * big * rise;
      const wide = 9 * big * (0.6 + fade * 0.4);
      const water = g.createLinearGradient(0, foe.y + 16, 0, foe.y + 16 - h);
      water.addColorStop(0, '#1c7ed6');
      water.addColorStop(0.6, main);
      water.addColorStop(1, '#ffffff');
      g.fillStyle = water;
      g.beginPath();
      g.roundRect(x - wide, foe.y + 16 - h, wide * 2, h, wide);
      g.fill();
    }
    ring(g, { x: foe.x, y: foe.y + 16 }, 30 + k * 90 * big, 6 * fade, '#a5d8ff', 0.4);
    ring(g, { x: foe.x, y: foe.y + 16 }, 14 + k * 60 * big, 4 * fade, '#ffffff', 0.4);
  } else if (pet.kind === 'swirl') {
    // 적을 감고 도는 빛줄기
    for (let i = 0; i < 3 + pet.form; i++) {
      g.strokeStyle = i % 2 ? '#ffffff' : main;
      g.lineWidth = (5 - i * 0.4) * fade + 0.6;
      g.beginPath();
      for (let n = 0; n <= 26; n++) {
        const t = n / 26;
        const a = t * 5 + k * 9 + (i / (3 + pet.form)) * TAU;
        const r = (62 - t * 40) * big * (1 - k * 0.35);
        g.lineTo(foe.x + Math.cos(a) * r, foe.y + Math.sin(a) * r * 0.75);
      }
      g.stroke();
    }
  } else if (pet.kind === 'bark') {
    // 소리가 겹겹이 퍼진다
    for (let i = 0; i < 3 + pet.form; i++) {
      const t = k * 1.5 - i * 0.12;
      if (t <= 0 || t >= 1) continue;
      ring(g, from, 16 + t * 190 * big, 8 * (1 - t) + 1, i % 2 ? '#ffffff' : main);
    }
  } else {
    // 발밑에서 땅이 솟아 나를 감싼다
    ring(g, me, 26 * big + Math.sin(k * Math.PI) * 10, 6 * fade + 1, main);
    for (let i = 0; i < count; i++) {
      g.strokeStyle = i % 2 ? '#fff3bf' : main;
      ray(g, me, (i / count) * TAU + k, 24, 24 + Math.sin(k * Math.PI) * 34 * big, 4 * fade + 0.6);
    }
  }
  g.restore();
}

/** 이어 때리는 순간: 하늘에서 빛기둥이 내려온다 */
export function drawAfter(g: G, pet: DuelPet, age: number, at: At): void {
  if (age < 0 || age > 480) return;
  const k = age / 480;
  const main = pet.glow ?? '#ffd43b';
  const wide = (20 + pet.form * 9) * (1 - k);
  g.save();
  g.globalAlpha = 0.9 * (1 - k);
  const beam = g.createLinearGradient(at.x - wide, 0, at.x + wide, 0);
  beam.addColorStop(0, `${main}00`);
  beam.addColorStop(0.3, main);
  beam.addColorStop(0.5, '#ffffff');
  beam.addColorStop(0.7, main);
  beam.addColorStop(1, `${main}00`);
  g.fillStyle = beam;
  g.fillRect(at.x - wide, ARENA.top - 40, wide * 2, at.y - ARENA.top + 50);
  ring(g, { x: at.x, y: at.y + 10 }, 18 + k * (60 + pet.form * 22), 8 * (1 - k), main, 0.5);
  ring(g, { x: at.x, y: at.y + 10 }, 8 + k * 44, 4 * (1 - k), '#ffffff', 0.5);
  g.restore();
}

/** 신난 동안 내 몸을 도는 빛과, 막아 줄 방울 */
export function drawBlessing(
  g: G,
  pet: DuelPet,
  now: number,
  me: At,
  fury: boolean,
  shield: boolean,
) {
  const main = pet.glow ?? '#ffd43b';
  g.save();
  if (fury)
    for (let i = 0; i < 6; i++) {
      const t = (now / 700 + i / 6) % 1;
      g.globalAlpha = (1 - t) * 0.9;
      g.fillStyle = i % 2 ? '#ffd43b' : '#ff6b35';
      g.beginPath();
      g.arc(
        me.x + Math.cos(i * 2.1 + now / 400) * 17,
        me.y + 14 - t * 40,
        3.4 * (1 - t) + 1,
        0,
        TAU,
      );
      g.fill();
    }
  if (shield) {
    g.globalAlpha = 0.55 + Math.sin(now / 220) * 0.15;
    ring(g, me, 25, 2.6, '#ffffff');
    ring(g, me, 28, 3.4, main);
  }
  g.restore();
}
