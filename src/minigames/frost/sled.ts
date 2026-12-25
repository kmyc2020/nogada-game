/** 눈썰매(M9-60d): 구불구불한 눈길을 내려가며 눈꽃을 받는다. 눈더미에 폭 박혀도 잠깐 느려질 뿐이다 */
import { cue } from '../../audio/cue';
import type { PetLook } from '../../core/pets';
import { createRng } from '../../core/rng';
import { FROST } from '../../data/frost';
import { drawFigure, HERO } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { frostText } from '../../ui/frostText';
import type { StageView } from '../engine/types';
import { box, write, type Ctx } from '../fair/frame';
import { speck } from '../sand/art';
import { Panel, type Board } from '../sand/panel';
import { disc, drawLanterns, drawQuit, drawSled, hitsQuit, say, sparkle } from './art';

const t = frostText.sled;
const { length: LONG, flakes: ALL } = FROST.sled;
/** 길 한가운데에서 갓길까지 */
const HALF = 150;
const FAST = 0.4;
const PULLED = 0.46;
const TURN = 0.3;
const CATCH = 34;
const PLOP_MS = 800;

export interface Slope {
  flakes: { x: number; y: number }[];
  drifts: { x: number; y: number }[];
}
/** 눈길의 가운데 */
export const bend = (y: number): number => Math.sin(y / 430) * 74 + Math.sin(y / 190 + 1) * 26;

export function makeSlope(seed: string): Slope {
  const rng = createRng(seed, 'frost.sled');
  const gap = (LONG - 900) / ALL;
  const flakes = Array.from({ length: ALL }, (_, i) => {
    const y = 600 + i * gap;
    return { x: bend(y) + rng.int(-22, 22), y };
  });
  // 눈더미는 눈꽃 줄기 옆에 놓아 줄기를 따라가면 비켜 간다
  const drifts = Array.from({ length: 13 }, (_, i) => {
    const y = 760 + i * 420 + rng.int(-60, 60);
    const side = rng.next() < 0.5 ? -1 : 1;
    return { x: Math.max(-HALF, Math.min(HALF, bend(y) + side * rng.int(84, 112))), y };
  });
  return { flakes, drifts };
}

export function createSledding(
  seed: string,
  pets: readonly PetLook[],
  lanterns: boolean,
  touch: boolean,
  /** 다 내려온 순간이나 그만둘 때의 눈꽃 */
  won: (score: number) => void,
  done: (again: boolean) => void,
): Board {
  const { flakes, drifts } = makeSlope(seed);
  const got = new Map<number, number>();
  const hit = new Set<number>();
  const top = pets.length ? PULLED : FAST;
  const sled = { x: 0, y: 200, vx: 0, v: 0.15 };
  let plopAt = -9999;
  let panel: Panel | null = null;
  let scale = 1;
  let wide = 360;
  const trail: [number, number][] = [];

  return {
    update(dt, pad, now) {
      if (panel) return panel.update(pad, now);
      const press = pad.pressed[0];
      if (press && hitsQuit(press)) {
        won(got.size);
        return done(false);
      }
      const p = pad.pointers[0];
      let want = Number(pad.keys.has('right')) - Number(pad.keys.has('left'));
      if (p) {
        const to = (p.x - wide / 2) / scale - sled.x;
        want = Math.abs(to) < 6 ? 0 : Math.max(-1, Math.min(1, to / 40));
      }
      sled.vx += (want * TURN - sled.vx) * Math.min(1, dt / 90);
      const stuck = now - plopAt < PLOP_MS;
      sled.v += ((stuck ? 0.07 : top) - sled.v) * Math.min(1, dt / (stuck ? 60 : 500));
      sled.x = Math.max(-HALF - 14, Math.min(HALF + 14, sled.x + sled.vx * dt));
      sled.y += sled.v * dt;
      flakes.forEach((f, i) => {
        if (got.has(i) || Math.hypot(f.x - sled.x, f.y - sled.y) > CATCH) return;
        got.set(i, now);
        cue((['ice0', 'ice1', 'ice2', 'ice3', 'ice4'] as const)[got.size % 5]!);
      });
      drifts.forEach((d, i) => {
        if (hit.has(i) || Math.abs(d.x - sled.x) > 32 || Math.abs(d.y - sled.y) > 20) return;
        hit.add(i);
        plopAt = now;
        cue('thud');
      });
      if (sled.y < LONG) return;
      cue(got.size >= ALL * 0.8 ? 'great' : 'good');
      won(got.size);
      const close = () => done(false);
      panel = new Panel(
        {
          who: t.title,
          say: t.end(got.size, ALL),
          choices: [
            { label: frostText.ok, do: close },
            { label: t.again, do: () => done(true) },
          ],
        },
        close,
        now,
      );
    },
    render(g, view, now) {
      draw(g, view, now);
      panel?.render(g, view);
    },
    inspect: () => ({
      board: 'sled',
      x: sled.x,
      y: sled.y,
      got: got.size,
      /** 다음 눈꽃이 놓인 쪽 */
      next: flakes.find((f) => f.y > sled.y)?.x ?? 0,
      choices: panel?.inspect() ?? null,
    }),
  };

  function draw(g: Ctx, { width: w, height: h }: StageView, now: number): void {
    wide = w;
    scale = Math.max(1, Math.min(1.7, Math.min(w / 360, h / 430)));
    const cam = sled.y - (h * 0.32) / scale;
    const rows = h / scale;
    const side = w / 2 / scale;
    const snow = g.createLinearGradient(0, 0, 0, h);
    snow.addColorStop(0, '#9fb9dd');
    snow.addColorStop(1, '#d3e2f3');
    g.fillStyle = snow;
    g.fillRect(0, 0, w, h);
    g.save();
    g.scale(scale, scale);
    g.translate(side, -cam);
    // 눈길
    g.fillStyle = '#f7fbff';
    g.beginPath();
    for (let y = cam - 20; y <= cam + rows + 20; y += 20) g.lineTo(-HALF - 18 + edge(y), y);
    for (let y = cam + rows + 20; y >= cam - 20; y -= 20) g.lineTo(HALF + 18 + edge(y + 900), y);
    g.fill();
    // 썰매 자국
    g.strokeStyle = 'rgba(120,155,205,0.5)';
    g.lineWidth = 3;
    if (trail.at(-1)?.[1] !== sled.y) trail.push([sled.x, sled.y]);
    while (trail.length && trail[0]![1] < cam - 20) trail.shift();
    for (const s of [-11, 11]) {
      g.beginPath();
      for (const [x, y] of trail) g.lineTo(x + s, y + 14);
      g.stroke();
    }
    for (let i = Math.floor(cam / 60) - 1; i * 60 < cam + rows; i++) {
      // 눈결과 갓길의 나무
      disc(g, (speck(i) - 0.5) * HALF * 1.8, i * 60, 15, 3, 'rgba(150,180,220,0.3)');
      for (const s of [-1, 1]) {
        const far = HALF + 42 + speck(i, s + 3) * 90;
        if (far < side + 40)
          pine(g, s * far, i * 60 + speck(i, s + 7) * 30, 0.8 + speck(i, 9) * 0.5);
        const more = far + 150;
        if (more < side + 40) pine(g, s * more, i * 60 + 20, 0.9 + speck(i, 5) * 0.6);
      }
    }
    if (lanterns)
      for (let i = Math.floor(cam / 640); i * 640 < cam + rows + 80; i++)
        if (i > 0) drawLanterns(g, [-HALF - 24, i * 640], [HALF + 24, i * 640], now);
    drifts.forEach((d, i) => {
      if (d.y < cam - 40 || d.y > cam + rows + 40) return;
      const flat = hit.has(i) ? 0.55 : 1;
      disc(g, d.x + 4, d.y + 12, 36, 10, 'rgba(80,115,170,0.35)');
      disc(g, d.x, d.y, 33, 21 * flat, '#ffffff');
      disc(g, d.x - 15, d.y + 6, 19, 12 * flat, '#ffffff');
      disc(g, d.x + 9, d.y + 6, 17, 9 * flat, '#dbe8f6');
    });
    flakes.forEach((f, i) => {
      if (f.y < cam - 70 || f.y > cam + rows + 40) return;
      const at = got.get(i);
      const k = at === undefined ? 0 : (now - at) / 450;
      if (k >= 1) return;
      g.globalAlpha = 1 - k;
      const y = f.y - k * 40;
      disc(g, f.x, y, 19, 19, 'rgba(120,190,255,0.28)');
      flake(g, f.x, y, 13 + k * 8, now / 900 + i);
      g.globalAlpha = 1;
    });
    // 끝의 깃발
    if (LONG < cam + rows + 100) {
      box(g, -HALF, LONG + 40, HALF * 2, 12, '#d8483c', '#ffffff', 6);
      for (const x of [-HALF, HALF]) {
        g.fillStyle = '#7b4b2a';
        g.fillRect(x - 3, LONG - 30, 6, 80);
      }
    }
    const stuck = now - plopAt < PLOP_MS;
    const lean = sled.vx * -1.3;
    // 앞에서 끄는 동료들
    const team = pets.slice(0, 3);
    team.forEach((look, i) => {
      const px = sled.x + sled.vx * 90 + (i - (team.length - 1) / 2) * 34;
      const py = sled.y + 78 + (i % 2) * 10;
      g.strokeStyle = '#7b4b2a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(sled.x, sled.y + 24);
      g.lineTo(px, py);
      g.stroke();
      drawPet(g, look.emoji, px, py, now + i * 90, {
        ...look,
        face: sled.vx < 0 ? -1 : 1,
        moving: !panel && !stuck,
        size: 24,
      });
    });
    if (!stuck && !panel)
      for (let i = 0; i < 8; i++) {
        const k = (now / 380 + i / 8) % 1;
        g.globalAlpha = 0.8 * (1 - k);
        const s = i % 2 ? 1 : -1;
        disc(g, sled.x + s * (14 + k * 24), sled.y - 10 - k * 34, 3 + k * 7, 3 + k * 6, '#ffffff');
      }
    g.globalAlpha = 1;
    g.save();
    g.translate(sled.x, sled.y);
    g.rotate(lean);
    disc(g, 4, 6, 22, 30, 'rgba(80,115,170,0.3)');
    drawSled(g);
    g.translate(0, stuck ? 10 : -4);
    g.scale(1.35, 1.35);
    drawFigure(g, HERO, { look: Math.max(-1, Math.min(1, sled.vx * 5)), blink: stuck });
    g.restore();
    if (stuck) {
      disc(g, sled.x, sled.y + 22, 40, 19, '#ffffff');
      disc(g, sled.x - 18, sled.y + 28, 20, 13, '#e4eefa');
      write(g, t.plop, sled.x + 46, sled.y - 34, 24, '#3f5f9a');
    }
    g.restore();

    box(g, w - 128, 10, 118, 44, 'rgba(255,255,255,0.92)', '#5f7fae', 14);
    write(g, t.flakes(got.size, ALL), w - 69, 33, 16, '#2b3c63');
    // 얼마나 왔는지
    g.fillStyle = 'rgba(43,60,99,0.25)';
    g.fillRect(16, h - 14, w - 32, 5);
    g.fillStyle = '#d8483c';
    g.fillRect(16, h - 14, (w - 32) * Math.min(1, sled.y / LONG), 5);
    if (panel) return;
    drawQuit(g, frostText.quit);
    if (sled.y < 700) say(g, w, touch ? t.how : t.howKey);
  }
}
const edge = (y: number): number => Math.sin(y / 150) * 14 + Math.sin(y / 67) * 6;

function flake(g: Ctx, x: number, y: number, r: number, turn: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.strokeStyle = '#3f8fd0';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    g.moveTo(0, 0);
    g.lineTo(c * r, s * r);
    for (const e of [-0.5, 0.5]) {
      g.moveTo(c * r * 0.6, s * r * 0.6);
      g.lineTo(c * r * 0.6 + Math.cos(a + e) * r * 0.38, s * r * 0.6 + Math.sin(a + e) * r * 0.38);
    }
  }
  g.stroke();
  g.restore();
  sparkle(g, x, y, r * 0.42);
}

function pine(g: Ctx, x: number, y: number, k: number): void {
  disc(g, x + 5, y + 5, 25 * k, 8 * k, 'rgba(80,115,170,0.3)');
  g.fillStyle = '#6b4a32';
  g.fillRect(x - 4 * k, y - 8 * k, 8 * k, 14 * k);
  for (let i = 0; i < 3; i++) {
    const b = y - (6 + i * 18) * k;
    const s = (27 - i * 6) * k;
    g.fillStyle = '#3f7a6c';
    g.beginPath();
    g.moveTo(x - s, b);
    g.lineTo(x, b - 30 * k);
    g.lineTo(x + s, b);
    g.fill();
    g.fillStyle = '#f4faff';
    g.beginPath();
    g.moveTo(x - s * 0.55, b - 13 * k);
    g.lineTo(x, b - 30 * k);
    g.lineTo(x + s * 0.55, b - 13 * k);
    g.quadraticCurveTo(x + s * 0.2, b - 9 * k, x, b - 13 * k);
    g.quadraticCurveTo(x - s * 0.25, b - 9 * k, x - s * 0.55, b - 13 * k);
    g.fill();
  }
}
