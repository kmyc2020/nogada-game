/** 별 잇기(M9-60c): 작은 그림과 같은 별자리가 비스듬히 누워 있다. 두 별을 차례로 눌러 줄을 잇는다. 틀려도 잃는 것이 없다 */
import { cue } from '../../audio/cue';
import { createRng } from '../../core/rng';
import { SAND } from '../../data/sand';
import { sandText } from '../../ui/sandText';
import type { StageView } from '../engine/types';
import { box, write, type Ctx } from '../fair/frame';
import { drawMoon, drawSky } from './art';
import { banner, Panel, type Board } from './panel';

const t = sandText.star;
const HIT = 34;
const FAKES = 9;
/** 별끼리 떨어진 거리(별자리 그림의 자로) */
export const APART = 36;

interface Star {
  x: number;
  y: number;
}

/** 기울인 별자리의 별과 그 사이에 섞인 딴 별. 앞의 것이 진짜다 */
export function makeSky(index: number, seed: string): Star[] {
  const rng = createRng(seed, 'sand.star');
  const turn = (0.45 + rng.next() * 0.6) * (rng.next() < 0.5 ? -1 : 1);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const stars = SAND.stars[index]!.at.map(([x, y]) => ({ x: x * c - y * s, y: x * s + y * c }));
  for (let i = 0; i < 400 && stars.length < SAND.stars[index]!.at.length + FAKES; i++) {
    const p = { x: (rng.next() - 0.5) * 250, y: (rng.next() - 0.5) * 250 };
    if (stars.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > APART)) stars.push(p);
  }
  return stars;
}

export function createStars(
  index: number,
  fresh: boolean,
  seed: string,
  won: () => void,
  done: () => void,
): Board {
  const shape = SAND.stars[index]!;
  const stars = makeSky(index, seed);
  const joined = new Set<number>();
  let first: number | null = null;
  let cursor = 0;
  let keys = false;
  let wrongAt = -9999;
  let allAt: number | null = null;
  let panel: Panel | null = null;
  let mid = { x: 180, y: 380, k: 1.2 };

  const at = (s: Star) => ({ x: mid.x + s.x * mid.k, y: mid.y + s.y * mid.k });
  const lineOf = (a: number, b: number) =>
    shape.lines.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a));

  function pick(i: number, now: number): void {
    if (first === null || first === i) {
      first = first === i ? null : i;
      cue('tap');
      return;
    }
    const line = lineOf(first, i);
    if (line < 0) {
      wrongAt = now;
      first = i;
      cue('no');
      return;
    }
    joined.add(line);
    first = i;
    cue('bell');
    if (joined.size < shape.lines.length) return;
    allAt = now;
    won();
    first = null;
    cue('great');
  }
  /** 그쪽에 있는 가장 가까운 별로 */
  function move(dx: number, dy: number): void {
    keys = true;
    const from = stars[cursor]!;
    let best = Infinity;
    let to = cursor;
    stars.forEach((s, i) => {
      const along = (s.x - from.x) * dx + (s.y - from.y) * dy;
      const side = Math.abs((s.x - from.x) * dy) + Math.abs((s.y - from.y) * dx);
      if (i === cursor || along < 4 || along + side * 2 >= best) return;
      best = along + side * 2;
      to = i;
    });
    cursor = to;
  }

  return {
    update(_dt, pad, now) {
      if (panel) return panel.update(pad, now);
      if (allAt !== null) {
        if (now - allAt < 2200) return;
        const last = index === SAND.stars.length - 1;
        const say = last ? t.last : fresh ? t.flag : t.after;
        panel = new Panel(
          { who: shape.name, say, choices: [{ label: sandText.ok, do: done }] },
          done,
          now,
        );
        return;
      }
      for (const p of pad.pressed) {
        const near = stars
          .map((s, i) => ({ i, d: Math.hypot(at(s).x - p.x, at(s).y - p.y) }))
          .sort((a, b) => a.d - b.d)[0]!;
        keys = false;
        if (near.d < HIT) pick((cursor = near.i), now);
      }
      for (const k of pad.keyPressed) {
        if (k === 'left' || k === 'right') move(k === 'left' ? -1 : 1, 0);
        else if (k === 'up' || k === 'down') move(0, k === 'up' ? -1 : 1);
        else if (k === 'attack') {
          keys = true;
          pick(cursor, now);
        }
      }
    },
    render(g, view, now) {
      draw(g, view, now);
      panel?.render(g, view);
    },
    inspect: () => ({
      board: 'star',
      stars: stars.map(at),
      lines: shape.lines.filter((_, i) => !joined.has(i)),
      choices: panel?.inspect() ?? null,
    }),
  };

  function draw(g: Ctx, { width: w, height: h }: StageView, now: number): void {
    const wide = w > h;
    const r = Math.min(w / 2 - 14, (h - (wide ? 90 : 190)) / 2);
    mid = { x: wide ? w * 0.56 : w / 2, y: wide ? h / 2 + 34 : h - r - 24, k: r / 138 };
    drawSky(g, w, h, true, now);
    drawMoon(g, w - 40, wide ? 90 : 120, 20);
    const glow = allAt === null ? 0 : Math.min(1, (now - allAt) / 700);
    g.lineCap = 'round';
    shape.lines.forEach(([a, b], i) => {
      if (!joined.has(i)) return;
      const [p, q] = [at(stars[a]!), at(stars[b]!)];
      for (const [width, color] of [
        [10 + glow * 8, `rgba(255,225,140,${0.2 + glow * 0.2})`],
        [3.5, '#ffe9a8'],
      ] as const) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(q.x, q.y);
        g.stroke();
      }
    });
    stars.forEach((s, i) => {
      const p = at(s);
      const real = i < shape.at.length;
      g.globalAlpha = real ? 1 : 1 - glow * 0.75;
      twinkle(g, p.x, p.y, 8 + Math.sin(now / 420 + i * 2) * 1.2 + (real ? glow * 4 : 0));
      g.globalAlpha = 1;
      if (first !== i && !(keys && cursor === i)) return;
      g.strokeStyle = first === i ? '#ffd45a' : 'rgba(255,255,255,0.8)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(p.x, p.y, 18 + Math.sin(now / 200) * 1.5, 0, Math.PI * 2);
      g.stroke();
    });
    // 본보기. 넓으면 왼쪽, 좁으면 위
    const [px, py, ps] = wide ? [20, h / 2 - 60, 150] : [12, 74, 104];
    box(g, px, py, ps, ps, 'rgba(255,249,234,0.95)', '#a86b3c', 12);
    const k = ps / 240;
    const own = ([x, y]: readonly [number, number]) => ({
      x: px + ps / 2 + x * k,
      y: py + ps / 2 + y * k,
    });
    shape.lines.forEach(([a, b], i) => {
      const [p, q] = [own(shape.at[a]!), own(shape.at[b]!)];
      g.strokeStyle = joined.has(i) ? '#e0a020' : '#8a7aa8';
      g.lineWidth = joined.has(i) ? 4 : 2.5;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(q.x, q.y);
      g.stroke();
    });
    for (const s of shape.at) {
      g.fillStyle = '#38406f';
      g.beginPath();
      g.arc(own(s).x, own(s).y, 4, 0, Math.PI * 2);
      g.fill();
    }
    if (allAt !== null) banner(g, w, t.found(shape.name), 12);
    else banner(g, w, now - wrongAt < 1500 ? t.wrong : t.how, 8);
    write(
      g,
      `${joined.size}/${shape.lines.length}`,
      wide ? px + ps / 2 : px + ps + 16,
      wide ? py + ps + 22 : py + ps / 2,
      20,
      '#ffe9a8',
      wide ? 'center' : 'left',
    );
  }
}

function twinkle(g: Ctx, x: number, y: number, r: number): void {
  const halo = g.createRadialGradient(x, y, 1, x, y, r * 2.2);
  halo.addColorStop(0, 'rgba(255,245,200,0.7)');
  halo.addColorStop(1, 'rgba(255,245,200,0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(x, y, r * 2.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fffbe6';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? r * 0.36 : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.fill();
}
