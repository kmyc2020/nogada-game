/** 낙타 타고 모래 언덕 달리기(M9-60c): 누르면 힘껏 달리고 떼면 숨을 고른다. 언덕마루에서 빠르면 붕 떠서 물병을 문다 */
import { cue } from '../../audio/cue';
import { createRng } from '../../core/rng';
import { SAND } from '../../data/sand';
import { drawFigure, HERO } from '../../gfx/figure';
import { sandText } from '../../ui/sandText';
import type { StageView } from '../engine/types';
import { box, write, type Ctx } from '../fair/frame';
import { drawCactus, drawCamel, drawSky, longShadow, ridge, speck } from './art';
import { banner, Panel, type Board } from './panel';

const t = sandText.run;
const GAP = 600;
const SLOW = 0.09;
const EASY = 0.15;
const PUSH = 0.0005;
const DRAG = 0.0013;
const HILL = 0.0003;
const FALL = 0.0011;
/** 언덕마루를 넘는 순간 달리던 빠르기만큼 뜬다 */
const LEAP = 1.15;
/** 숨: 1.3초쯤 달리면 바닥난다. 아꼈다가 언덕 앞에서 쓴다 */
const PUFF = 0.075;
const REST = 0.03;
const REACH = 38;

interface Dune {
  x: number;
  wide: number;
  tall: number;
  /** 마루에서 물병까지의 높이 */
  up: number;
}
export function makeDunes(seed: string): Dune[] {
  const rng = createRng(seed, 'sand.run');
  return Array.from({ length: SAND.bottles }, (_, i) => ({
    x: 720 + i * GAP + rng.int(-50, 50),
    wide: rng.int(360, 460),
    tall: 62 + rng.int(0, 40) + i * 2,
    up: 112 + (i % 3) * 9,
  }));
}
export function heightAt(dunes: readonly Dune[], x: number): number {
  let y = Math.sin(x / 90) * 3;
  for (const d of dunes) {
    const u = Math.abs(x - d.x) / (d.wide / 2);
    if (u < 1) y += (d.tall / 2) * (1 + Math.cos(u * Math.PI));
  }
  return y;
}

export interface Ride {
  x: number;
  y: number;
  v: number;
  vy: number;
  air: boolean;
  breath: number;
  /** 숨이 바닥나면 반쯤 찰 때까지 못 달린다 */
  spent: boolean;
}
export const startRide = (): Ride => ({
  x: 200,
  y: 3,
  v: EASY,
  vy: 0,
  air: false,
  breath: 100,
  spent: false,
});
/** 한 걸음. 시험의 봇도 이것을 쓴다 */
export function stepRide(r: Ride, dunes: readonly Dune[], hold: boolean, dt: number): void {
  const go = hold && !r.spent && !r.air;
  r.breath = Math.max(0, Math.min(100, r.breath + (go ? -PUFF : REST) * dt));
  if (r.breath === 0) r.spent = true;
  else if (r.breath > 40) r.spent = false;
  if (!r.air) {
    const slope = (heightAt(dunes, r.x + 2) - heightAt(dunes, r.x - 2)) / 4;
    r.v += (-slope * HILL + (go ? PUSH : 0) - (r.v - EASY) * DRAG) * dt;
    r.v = Math.max(SLOW, Math.min(0.62, r.v));
  }
  const from = r.x;
  r.x += r.v * dt;
  const top = !r.air && dunes.some((d) => from < d.x && r.x >= d.x);
  r.vy = top ? r.v * LEAP : r.vy - FALL * dt;
  r.y += r.vy * dt;
  const ground = heightAt(dunes, r.x);
  if (!top && r.y <= ground) {
    r.y = ground;
    // 내리막에서는 땅을 따라간다
    r.vy = Math.min(0, ((heightAt(dunes, r.x + 2) - heightAt(dunes, r.x - 2)) / 4) * r.v);
    r.air = false;
  } else r.air = top || r.y > ground + 3;
}
export const bottleOf = (dunes: readonly Dune[], i: number) => {
  const d = dunes[i]!;
  return { x: d.x + 90, y: heightAt(dunes, d.x) + d.up };
};
export const catches = (r: Ride, b: { x: number; y: number }): boolean =>
  Math.hypot(r.x - b.x, r.y + 40 - b.y) < REACH;

export function createRun(
  seed: string,
  touch: boolean,
  won: (score: number) => void,
  done: () => void,
): Board {
  const dunes = makeDunes(seed);
  const end = dunes.at(-1)!.x + 480;
  const ride = startRide();
  const got = new Map<number, number>();
  let gait = 0;
  let panel: Panel | null = null;
  let landed = 0;
  let wasAir = false;
  let holding = false;

  return {
    update(dt, pad, now) {
      if (panel) return panel.update(pad, now);
      holding =
        pad.pointers.length > 0 ||
        pad.keys.has('attack') ||
        pad.keys.has('right') ||
        pad.keys.has('up');
      stepRide(ride, dunes, holding, dt);
      gait += ride.air ? 0 : ride.v * dt * 0.052;
      if (wasAir && !ride.air) {
        landed = now;
        cue('thud');
      }
      wasAir = ride.air;
      dunes.forEach((_, i) => {
        if (got.has(i) || !catches(ride, bottleOf(dunes, i))) return;
        got.set(i, now);
        cue('bubble');
      });
      if (ride.x < end) return;
      cue(got.size >= 8 ? 'great' : 'good');
      won(got.size);
      panel = new Panel(
        {
          who: t.title,
          say: t.end(got.size),
          choices: [{ label: sandText.ok, do: done }],
        },
        done,
        now,
      );
    },
    render(g, view, now) {
      draw(g, view, now);
    },
    inspect: () => ({
      board: 'run',
      x: ride.x,
      end,
      got: got.size,
      breath: ride.breath,
      air: ride.air,
      next: (dunes.find((d) => d.x > ride.x)?.x ?? 1e9) - ride.x,
      choices: panel?.inspect() ?? null,
    }),
  };

  function draw(g: Ctx, view: StageView, now: number): void {
    const { width: w, height: h } = view;
    const base = h * 0.72;
    const cam = ride.x - w * 0.3;
    // 높이 뜨면 화면도 조금 따라 올라간다
    const lift = Math.max(0, ride.y - h * 0.32);
    drawSky(g, w, h, false, now);
    ridge(g, w, base - 70, 44, cam * 0.12, '#eec58a', h);
    ridge(g, w, base - 34, 38, cam * 0.3 + 200, '#e4b06f', h);
    g.save();
    g.translate(0, lift);
    const sand = g.createLinearGradient(0, base - 120, 0, h);
    sand.addColorStop(0, '#f1c57c');
    sand.addColorStop(1, '#cf8f4b');
    g.fillStyle = sand;
    g.beginPath();
    g.moveTo(-10, h + 200);
    for (let x = -10; x <= w + 10; x += 6) g.lineTo(x, base - heightAt(dunes, x + cam));
    g.lineTo(w + 10, h + 200);
    g.fill();
    // 언덕의 그늘진 쪽
    g.fillStyle = 'rgba(140,72,40,0.2)';
    for (const d of dunes) {
      const x = d.x - cam;
      if (x < -300 || x > w + 300) continue;
      g.beginPath();
      g.moveTo(x, base - heightAt(dunes, d.x));
      for (let k = 0; k <= d.wide / 2; k += 8) g.lineTo(x + k, base - heightAt(dunes, d.x + k));
      g.quadraticCurveTo(x + d.wide * 0.22, base + 26, x - 26, base + 34);
      g.quadraticCurveTo(x + 24, base - d.tall * 0.5, x, base - heightAt(dunes, d.x));
      g.fill();
    }
    g.strokeStyle = 'rgba(150,85,45,0.2)';
    g.lineWidth = 2;
    const first = Math.floor(cam / 70);
    for (let i = first; i < first + w / 70 + 2; i++) {
      const x = i * 70 + speck(i) * 40 - cam;
      const y = base - heightAt(dunes, x + cam) + 22 + speck(i, 2) * 60;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 17, y - 5, x + 34, y);
      g.stroke();
    }
    dunes.forEach((d, i) => {
      const x = d.x + GAP / 2 - cam;
      if (x > -40 && x < w + 40 && i % 2) {
        g.save();
        g.translate(x, base - heightAt(dunes, d.x + GAP / 2) + 4);
        longShadow(g, 0, 0, 14, 46);
        drawCactus(g, 34 + speck(i, 5) * 20);
        g.restore();
      }
      const b = bottleOf(dunes, i);
      const at = got.get(i);
      const k = at === undefined ? 0 : (now - at) / 500;
      if (k >= 1) return;
      const by = base - b.y + Math.sin(now / 400 + i) * 3 - k * 34;
      g.globalAlpha = 1 - k;
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath();
      g.arc(b.x - cam, by, 21, 0, Math.PI * 2);
      g.fill();
      bottle(g, b.x - cam, by);
      if (at !== undefined) write(g, '+1', b.x - cam, by - 30, 18, '#1f7fa5');
      g.globalAlpha = 1;
    });
    // 끝에 선 천막 깃발
    const fx = end - cam;
    g.strokeStyle = '#5b3a22';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(fx, base);
    g.lineTo(fx, base - 130);
    g.stroke();
    g.fillStyle = '#d8483c';
    g.beginPath();
    g.moveTo(fx, base - 130);
    g.lineTo(fx - 54, base - 112 + Math.sin(now / 250) * 5);
    g.lineTo(fx, base - 94);
    g.fill();

    const x = ride.x - cam;
    const y = base - ride.y;
    const slope = (heightAt(dunes, ride.x + 12) - heightAt(dunes, ride.x - 12)) / 24;
    longShadow(g, x, base - heightAt(dunes, ride.x), 34, 40);
    if (!ride.air && ride.v > 0.27)
      for (let i = 0; i < 5; i++) {
        const k = (now / 420 + i / 5) % 1;
        g.fillStyle = `rgba(240,205,140,${0.7 * (1 - k)})`;
        g.beginPath();
        g.arc(x - 20 - k * 46, y - 4 - k * 14 * speck(i), 4 + k * 8, 0, Math.PI * 2);
        g.fill();
      }
    const squash = Math.max(0, 1 - (now - landed) / 180) * (landed > 0 ? 1 : 0);
    const tilt = ride.air ? Math.max(-0.3, Math.min(0.3, -ride.vy * 0.8)) : -Math.atan(slope) * 0.8;
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.scale(1 + squash * 0.06, 1 - squash * 0.1);
    drawCamel(g, 0, 0, 1.15, { face: 1, gait: ride.air ? 0.9 : gait, moving: true });
    g.save();
    g.translate(-3, -62 - (ride.air ? 5 : 0));
    drawFigure(g, HERO, { look: 0.8 });
    g.restore();
    g.restore();
    if (ride.spent) write(g, t.puff, x + 52, y - 74, 15, '#8a4a2a');
    g.restore();

    write(g, t.bottles(got.size, dunes.length), 14, 24, 17, '#5b3a22', 'left');
    box(g, w - 134, 12, 120, 22, 'rgba(255,249,234,0.9)', '#a86b3c', 11);
    g.fillStyle = ride.spent ? '#c9603a' : '#4fa36a';
    g.beginPath();
    g.roundRect(w - 130, 16, Math.max(8, 112 * (ride.breath / 100)), 14, 7);
    g.fill();
    write(g, t.breath, w - 74, 23.5, 12, '#33261a');
    // 얼마나 왔는지
    g.fillStyle = 'rgba(91,58,34,0.25)';
    g.fillRect(14, h - 14, w - 28, 5);
    g.fillStyle = '#c9603a';
    g.fillRect(14, h - 14, (w - 28) * Math.min(1, ride.x / end), 5);
    if (ride.x < 620) banner(g, w, touch ? t.how : t.howKey, 44);
    panel?.render(g, view);
  }
}

export function bottle(g: Ctx, x: number, y: number, k = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = '#8a5a34';
  g.fillRect(-3.5, -15, 7, 6);
  g.fillStyle = '#3f9fc8';
  g.beginPath();
  g.moveTo(-3, -9);
  g.quadraticCurveTo(-12, -2, -9, 9);
  g.quadraticCurveTo(0, 15, 9, 9);
  g.quadraticCurveTo(12, -2, 3, -9);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.beginPath();
  g.ellipse(-4, 2, 2, 5, 0.3, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
