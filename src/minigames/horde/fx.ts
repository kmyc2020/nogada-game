/** 무리 싸움의 튀는 것들(M9-97 §7): 조각·고리·구름·번개·금·글자와 이어 울리는 소리. 규칙은 모른다 */
import { cue, type Cue } from '../../audio/cue';
import type { Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc } from '../duel/draw';
import { drawCrack } from './art';
import { TAU } from './horde';

interface Speck extends Point {
  vx: number;
  vy: number;
  at: number;
  color: string;
  r: number;
  star: boolean;
}
interface Word extends Point {
  text: string;
  size: number;
  color: string;
  at: number;
}
interface Ring extends Point {
  at: number;
  r: number;
  color: string;
  wide: number;
}

/** 어두운 바닥 위의 밝은 글 */
export function shout(g: Ctx, str: string, x: number, y: number, size: number, color: string) {
  g.font = `900 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(4, size / 5);
  g.strokeStyle = 'rgba(20,14,26,0.9)';
  g.strokeText(str, x, y);
  g.fillStyle = color;
  g.fillText(str, x, y);
}

function star(g: Ctx, x: number, y: number, r: number, turn: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn + (i / 10) * TAU;
    const far = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }
  g.fill();
}

export function createFx() {
  let now = 0;
  let specks: Speck[] = [];
  let words: Word[] = [];
  let rings: Ring[] = [];
  let clouds: (Point & { at: number; r: number })[] = [];
  let zaps: { from: Point; to: Point; at: number }[] = [];
  let flames: (Point & { at: number; dir: number })[] = [];
  let claws: (Point & { at: number; dir: number })[] = [];
  let splashes: (Point & { at: number; k: number })[] = [];
  const cracks: (Point & { dir: number })[] = [];
  /** 하나 이어질 때마다 반음씩 오르는 소리. 한꺼번에 나면 줄을 세워 또르르 울린다 */
  let notes: number[] = [];
  let noteAt = 0;
  const heard = new Map<Cue, number>();

  return {
    tick(at: number) {
      now = at;
      if (notes.length === 0 || now < noteAt) return;
      cue('hit', notes.shift()!);
      noteAt = now + (notes.length > 6 ? 30 : 45);
    },
    /** 같은 소리가 40ms 안에 겹치면 하나만 */
    ring(name: Cue, up = 0) {
      if (now - (heard.get(name) ?? -1e9) < 40) return;
      heard.set(name, now);
      cue(name, up);
    },
    note(n: number) {
      if (notes.length < 14) notes.push(Math.min(19, n));
    },
    burst(p: Point, color: string, n: number, speed: number, r: number, stars = false) {
      if (specks.length > 160) return;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + i + p.x;
        const v = speed * (0.6 + ((i * 37) % 10) / 16);
        specks.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v * 0.8 - 40,
          at: now,
          color,
          r,
          star: stars,
        });
      }
    },
    word(p: Point, text: string, size: number, color: string, up = 34) {
      words.push({ x: p.x, y: p.y - up, text, size, color, at: now });
    },
    wave(p: Point, r: number, color = '#fff3bf', wide = 7) {
      rings.push({ x: p.x, y: p.y, at: now, r, color, wide });
    },
    cloud(p: Point, r: number) {
      clouds.push({ x: p.x, y: p.y, at: now, r });
    },
    /** 물기둥. k: 크기 */
    splash(p: Point, k = 1) {
      splashes.push({ x: p.x, y: p.y, at: now, k });
      if (splashes.length > 30) splashes.shift();
    },
    zap(from: Point, to: Point) {
      zaps.push({ from, to, at: now });
    },
    flame(p: Point, dir: number) {
      flames.push({ x: p.x, y: p.y, at: now, dir });
    },
    claw(p: Point, dir: number) {
      claws.push({ x: p.x, y: p.y, at: now, dir });
    },
    crack(p: Point, dir: number) {
      cracks.push({ x: p.x, y: p.y, dir });
      if (cracks.length > 40) cracks.shift();
    },
    clear() {
      specks = [];
      words = [];
      rings = [];
      clouds = [];
      zaps = [];
      flames = [];
      splashes = [];
      claws = [];
      notes = [];
      cracks.length = 0;
    },

    /** 바닥에 붙는 것 */
    under(g: Ctx) {
      for (const [i, c] of cracks.entries()) drawCrack(g, c.x, c.y, c.dir, i);
    },
    over(g: Ctx) {
      flames = flames.filter((f) => now - f.at < 420);
      for (const f of flames) {
        const q = (now - f.at) / 420;
        for (let i = 0; i < 16; i++) {
          const a = f.dir + (((i * 7) % 16) / 15 - 0.5) * 1.05;
          const far = (30 + ((i * 53) % 120)) * Math.min(1, q * 2.4);
          g.globalAlpha = 1 - q;
          disc(
            g,
            f.x + Math.cos(a) * far,
            f.y - 8 + Math.sin(a) * far,
            (7 + (far / 150) * 13) * (1 - q * 0.5),
            ['#ffd43b', '#ff922b', '#f03e3e'][i % 3]!,
          );
        }
      }
      splashes = splashes.filter((s) => now - s.at < 560);
      for (const s of splashes) {
        const q = (now - s.at) / 560;
        for (const late of [0, 0.22]) {
          const w = q - late;
          if (w < 0) continue;
          g.globalAlpha = Math.max(0, 1 - w * 1.2);
          g.strokeStyle = '#e3f6ff';
          g.lineWidth = 4 * (1 - w) * s.k;
          g.beginPath();
          g.ellipse(s.x, s.y + 6, (9 + w * 36) * s.k, (5 + w * 19) * s.k, 0, 0, TAU);
          g.stroke();
        }
        g.globalAlpha = Math.max(0, 1 - q * q);
        const tall = Math.sin(Math.min(1, q * 1.15) * Math.PI) * 46 * s.k;
        g.fillStyle = '#bfe6fb';
        g.beginPath();
        g.moveTo(s.x - 11 * s.k, s.y + 7);
        g.quadraticCurveTo(s.x - 3 * s.k, s.y - tall * 0.4, s.x, s.y - tall);
        g.quadraticCurveTo(s.x + 3 * s.k, s.y - tall * 0.4, s.x + 11 * s.k, s.y + 7);
        g.fill();
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + (i - 2.5) * 0.42;
          const far = 62 * q * s.k;
          disc(
            g,
            s.x + Math.cos(a) * far,
            s.y + Math.sin(a) * far * 1.1 + 78 * q * q * s.k,
            (i % 2 ? 3 : 4.4) * s.k * (1 - q * 0.6),
            i % 2 ? '#ffffff' : '#bfe6fb',
          );
        }
      }
      g.globalAlpha = 1;
      clouds = clouds.filter((c) => now - c.at < 620);
      for (const c of clouds) {
        const q = (now - c.at) / 620;
        const far = c.r * (1 - (1 - q) ** 3);
        g.globalAlpha = (1 - q) * 0.85;
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * TAU + c.x;
          const at = far * (0.55 + ((i * 29) % 10) / 22);
          disc(
            g,
            c.x + Math.cos(a) * at,
            c.y + Math.sin(a) * at,
            c.r * 0.3 * (1 - q * 0.4),
            i % 2 ? '#fcc2d7' : '#fff0f6',
          );
        }
        // 가운데도 채운다: 고리만 남으면 구름으로 안 보인다
        g.globalAlpha = (1 - q) * 0.5;
        disc(g, c.x, c.y, far * 0.66, '#fff0f6');
        g.globalAlpha = (1 - q) * 0.85;
        if (q < 0.25) disc(g, c.x, c.y, c.r * (0.4 + q * 2), 'rgba(255,255,255,0.8)');
      }
      rings = rings.filter((r) => now - r.at < 360);
      for (const r of rings) {
        const q = (now - r.at) / 360;
        g.globalAlpha = 1 - q;
        g.strokeStyle = r.color;
        g.lineWidth = r.wide * (1 - q) + 1;
        g.beginPath();
        g.arc(r.x, r.y, r.r * (0.35 + 0.65 * (1 - (1 - q) ** 2)), 0, TAU);
        g.stroke();
      }
      zaps = zaps.filter((z) => now - z.at < 190);
      for (const z of zaps) {
        g.globalAlpha = 1 - (now - z.at) / 190;
        for (const [color, wide] of [
          ['#4dabf7', 7],
          ['#ffffff', 2.6],
        ] as const) {
          g.strokeStyle = color;
          g.lineWidth = wide;
          g.lineJoin = 'round';
          g.beginPath();
          g.moveTo(z.from.x, z.from.y - 6);
          for (let i = 1; i < 5; i++) {
            const k = i / 5;
            const off = (((i * 7 + Math.floor(now / 40) * 5) % 9) - 4) * 3;
            g.lineTo(
              z.from.x + (z.to.x - z.from.x) * k + off,
              z.from.y + (z.to.y - z.from.y) * k - 6 - off,
            );
          }
          g.lineTo(z.to.x, z.to.y - 6);
          g.stroke();
        }
      }
      claws = claws.filter((c) => now - c.at < 240);
      for (const c of claws) {
        const q = (now - c.at) / 240;
        g.globalAlpha = 1 - q;
        g.strokeStyle = '#e7f5ff';
        g.lineWidth = 4 * (1 - q) + 1;
        g.lineCap = 'round';
        for (const s of [-9, 0, 9]) {
          g.beginPath();
          g.moveTo(c.x + s - 14, c.y - 20 - s * 0.3);
          g.lineTo(
            c.x + s - 14 + 28 * Math.min(1, q * 3),
            c.y - 20 - s * 0.3 + 34 * Math.min(1, q * 3),
          );
          g.stroke();
        }
      }
      specks = specks.filter((s) => now - s.at < 460);
      for (const s of specks) {
        const t = (now - s.at) / 1000;
        g.globalAlpha = 1 - t / 0.46;
        const [x, y] = [s.x + s.vx * t, s.y + s.vy * t + 160 * t * t];
        if (s.star) star(g, x, y, s.r, t * 9 + s.vx, s.color);
        else disc(g, x, y, s.r, s.color);
      }
      words = words.filter((o) => now - o.at < 800);
      for (const o of words) {
        const t = (now - o.at) / 800;
        const pop = t < 0.18 ? t * 7 : 1.26 - Math.min(0.26, (t - 0.18) * 1.4);
        g.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
        shout(g, o.text, o.x, o.y - t * 24, o.size * pop, o.color);
      }
      g.globalAlpha = 1;
    },
  };
}
