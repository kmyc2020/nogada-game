/**
 * 짧은 일의 놀이판(M9-30g) 가운데 놓고 찾고 맞추는 다섯: 메우기·소리 찾기·줄타기·짝·물길.
 * 규칙은 core/chorePlay. 여기서는 그리고 고르게만 한다. 지는 일은 없고, 풀면 끝난다.
 */
import { cue } from '../../audio/cue';
import {
  fitAt,
  hear,
  LEAN_MAX,
  turn,
  wetTiles,
  type Cell,
  type FitSetup,
  type HookSetup,
  type PairSetup,
  type PipeSetup,
  type RopeSetup,
} from '../../core/chorePlay';
import type { Look } from '../../data/schema';
import { HERO } from '../../gfx/figure';
import { isCalm } from '../../gfx/comfort';
import {
  box,
  ease,
  person,
  ribbon,
  write,
  type Board,
  type Btn,
  type Ctx,
  type Say,
} from '../fair/frame';
import type { Skin } from './skins';

export type MakeBoard<S> = (setup: S, skin: Skin, say: Say) => Board;
const IDLE = () => false;

export const fitBoard: MakeBoard<FitSetup> = (s, skin, say) => {
  const size = Math.min(52, Math.floor(312 / s.w));
  const x0 = 180 - (s.w * size) / 2;
  const y0 = 92;
  const at: (Cell | null)[] = s.pieces.map(() => null);
  let held: number | null = 0;
  const owner = (x: number, y: number, but = -1) =>
    s.pieces.findIndex(
      (p, i) =>
        i !== but && at[i] && p.some(([a, b]) => at[i]![0] + a === x && at[i]![1] + b === y),
    );
  const small = 13;
  const cols = 4;
  const slot = (i: number) => ({ x: 8 + (i % cols) * 87, y: 372 + Math.floor(i / cols) * 88 });
  const piece = (g: Ctx, i: number, x: number, y: number, c: number) => {
    for (const [a, b] of s.pieces[i]!)
      box(g, x + a * c + 1, y + b * c + 1, c - 2, c - 2, skin.tones[i % 8]!, 'rgba(0,0,0,0.35)', 4);
  };
  return {
    won: () => (at.every(Boolean) ? true : null),
    busy: IDLE,
    inspect: () => ({ held, at, pieces: s.pieces }),
    buttons() {
      const list: Btn[] = [];
      for (let y = 0; y < s.h; y++)
        for (let x = 0; x < s.w; x++)
          list.push({
            id: `cell-${x}-${y}`,
            x: x0 + x * size,
            y: y0 + y * size,
            w: size,
            h: size,
            label: '',
            bare: true,
            press() {
              const there = owner(x, y);
              if (there >= 0) {
                // 놓은 조각을 누르면 다시 든다
                at[there] = null;
                held = there;
                return;
              }
              if (held === null) return;
              const to = fitAt(s, s.pieces[held]!, [x, y], (a, b) => owner(a, b, held!) >= 0);
              if (!to) return cue('hurt');
              at[held] = to;
              cue('good');
              const next = at.findIndex((p) => !p);
              held = next < 0 ? null : next;
            },
          });
      s.pieces.forEach((_, i) => {
        if (at[i]) return;
        list.push({
          id: `piece-${i}`,
          ...slot(i),
          w: 83,
          h: 82,
          label: '',
          bare: true,
          press: () => (held = i),
        });
      });
      return list;
    },
    draw(g) {
      box(g, x0 - 10, y0 - 10, s.w * size + 20, s.h * size + 20, skin.edge, undefined, 12);
      for (let y = 0; y < s.h; y++)
        for (let x = 0; x < s.w; x++)
          box(
            g,
            x0 + x * size + 1,
            y0 + y * size + 1,
            size - 2,
            size - 2,
            skin.board,
            undefined,
            5,
          );
      s.pieces.forEach((_, i) => {
        const p = at[i];
        if (p) piece(g, i, x0 + p[0] * size, y0 + p[1] * size, size);
        else {
          const { x, y } = slot(i);
          const wide = Math.max(...s.pieces[i]!.map((c) => c[0])) + 1;
          const tall = Math.max(...s.pieces[i]!.map((c) => c[1])) + 1;
          const c = Math.min(small + 5, Math.floor(72 / Math.max(wide, tall)));
          box(
            g,
            x,
            y,
            83,
            82,
            held === i ? '#ffe08a' : 'rgba(255,248,232,0.9)',
            held === i ? '#b9791b' : '#b59a72',
          );
          piece(g, i, x + 41.5 - (wide * c) / 2, y + 41 - (tall * c) / 2, c);
        }
      });
      ribbon(g, say(held === null ? 'help.done' : 'help.fit'), 44);
    },
  };
};

const CLOWN: Look = { shirt: '#d9483b', hat: 'scarf' };
const RINGS = ['#ffe08a', '#e8604c', '#e8a94c', '#6f8fa8'];
export const hookBoard: MakeBoard<HookSetup> = (s, skin, say) => {
  const size = Math.floor(324 / s.size);
  const x0 = 180 - (s.size * size) / 2;
  const y0 = 100;
  const heard = new Map<string, 0 | 1 | 2 | 3>();
  let last: { x: number; y: number; n: 0 | 1 | 2 | 3 } | null = null;
  let since = -1e9;
  let clock = 0;
  return {
    won: () => (last?.n === 0 && clock > since + 700 ? true : null),
    busy: (now) => now < since + 260 || last?.n === 0,
    inspect: () => ({ at: s.at, heard: heard.size, last }),
    buttons() {
      const list: Btn[] = [];
      for (let y = 0; y < s.size; y++)
        for (let x = 0; x < s.size; x++)
          list.push({
            id: `cell-${x}-${y}`,
            x: x0 + x * size,
            y: y0 + y * size,
            w: size,
            h: size,
            label: '',
            bare: true,
            off: heard.has(`${x},${y}`),
            press() {
              const n = hear(s, x, y);
              heard.set(`${x},${y}`, n);
              last = { x, y, n };
              since = clock;
              cue(n === 0 ? 'good' : n === 1 ? 'grab' : 'tap');
            },
          });
      return list;
    },
    draw(g, _v, now) {
      clock = now;
      box(g, x0 - 10, y0 - 10, s.size * size + 20, s.size * size + 20, skin.edge, undefined, 16);
      for (let y = 0; y < s.size; y++)
        for (let x = 0; x < s.size; x++) {
          const [cx, cy] = [x0 + x * size, y0 + y * size];
          box(g, cx + 1.5, cy + 1.5, size - 3, size - 3, skin.board, undefined, 8);
          g.fillStyle = skin.tones[0]!;
          g.fillRect(cx + 9, cy + size * (0.3 + ((x * 7 + y * 3) % 4) * 0.12), size - 18, 2);
          const n = heard.get(`${x},${y}`);
          if (n === undefined) continue;
          const fresh = last?.x === x && last.y === y;
          const k = fresh && !isCalm() ? ease((now - since) / 260) : 1;
          g.fillStyle = RINGS[n]!;
          g.beginPath();
          g.arc(cx + size / 2, cy + size / 2, size * 0.36 * k, 0, 7);
          g.fill();
          if (n === 0) write(g, skin.art[0]!, cx + size / 2, cy + size / 2, size * 0.6);
          else
            write(
              g,
              '●'.repeat(4 - n),
              cx + size / 2,
              cy + size / 2 + 1,
              10,
              '#fff',
              'center',
              true,
              size - 6,
            );
        }
      ribbon(
        g,
        last ? say(`hear.${last.n}`) : say('help.hook'),
        44,
        last?.n === 1 ? 'good' : 'plain',
      );
      // 소리의 뜻풀이
      [1, 2, 3].forEach((n, i) => {
        const y = 474 + i * 42;
        g.fillStyle = RINGS[n]!;
        g.beginPath();
        g.arc(46, y, 15, 0, 7);
        g.fill();
        write(g, '●'.repeat(4 - n), 46, y + 1, 9, '#fff', 'center', true, 28);
        box(g, 72, y - 16, 270, 32, 'rgba(255,250,238,0.92)', undefined, 8);
        write(g, say(`sound.${n}`), 84, y, 15, '#33261a', 'left', true, 250);
      });
    },
  };
};

export const ropeBoard: MakeBoard<RopeSetup> = (s, skin, say) => {
  let step = 0;
  let lean = 0;
  let used: number[] = [];
  let falls = 0;
  let since = -1e9;
  let from = { step: 0, lean: 0 };
  let fell = false;
  let clock = 0;
  const steps = s.gusts.length;
  const again = () => {
    step = 0;
    lean = 0;
    used = [];
    from = { step: 0, lean: 0 };
  };
  const arrow = (n: number) =>
    n === 0 ? '·' : (n < 0 ? '◀' : '▶').repeat(Math.min(3, Math.abs(n)));
  return {
    won: () => (step === steps && !fell && clock > since + 700 ? true : null),
    busy: (now) => now < since + (fell ? 900 : 420),
    inspect: () => ({ step, lean, used, falls, gusts: s.gusts, cards: s.cards }),
    buttons() {
      if (clock > since + 900 && fell) {
        fell = false;
        again();
      }
      const list: Btn[] = s.cards.map((c, i) => ({
        id: `card-${i}`,
        x: 8 + (i % 4) * 87,
        y: 470 + Math.floor(i / 4) * 66,
        w: 83,
        h: 60,
        label: arrow(c),
        sub: c === 0 ? '0' : `${c < 0 ? '←' : '→'} ${Math.abs(c)}`,
        off: used.includes(i) || step >= steps,
        press() {
          from = { step, lean };
          lean += s.gusts[step]! + c;
          since = clock;
          if (Math.abs(lean) > LEAN_MAX) {
            fell = true;
            falls++;
            cue('hurt');
            return;
          }
          used = [...used, i];
          step++;
          cue('good');
        },
      }));
      list.push({
        id: 'again',
        x: 269,
        y: 536,
        w: 83,
        h: 60,
        label: say('b.again'),
        off: step === 0,
        press: again,
      });
      return list;
    },
    draw(g, _v, now) {
      clock = now;
      const k = isCalm() ? 1 : ease((now - since) / 400);
      const y = 300;
      const xOf = (n: number) => 34 + (n / steps) * 292;
      // 줄이나 다리, 그 아래
      g.fillStyle = skin.tones[0]!;
      g.globalAlpha = 0.35;
      g.fillRect(0, y + 60, 360, 90);
      g.globalAlpha = 1;
      g.strokeStyle = skin.edge;
      g.lineWidth = skin.art[0] === '🤹' ? 4 : 12;
      g.beginPath();
      g.moveTo(0, y + 26);
      g.quadraticCurveTo(180, y + 38, 360, y + 26);
      g.stroke();
      for (let i = 0; i <= steps; i++) {
        g.fillStyle = i <= step ? '#ffe08a' : 'rgba(255,255,255,0.7)';
        g.beginPath();
        g.arc(xOf(i), y + 48, 5, 0, 7);
        g.fill();
      }
      const to = fell ? { step: from.step, lean } : { step, lean };
      const x = xOf(from.step + (to.step - from.step) * k);
      const tilt = from.lean + (to.lean - from.lean) * k;
      const drop = fell ? k * 90 : 0;
      const pose = { turn: tilt * 0.2 + (fell ? k * 1.4 * Math.sign(lean) : 0) };
      // 광대는 부채를 들고, 뗏목은 발밑에 뜨고, 물동이는 머리에 인다
      const [mark] = skin.art;
      if (mark === '🛶') write(g, mark, x, y + 24 + tilt * 2, 58);
      person(g, mark === '🤹' ? CLOWN : HERO, x, y - 4 + drop, 1.7, pose);
      if (mark === '🤹') write(g, '🪭', x - Math.sign(tilt || 1) * 30, y - 14 + drop, 26);
      if (mark === '🏺') write(g, mark, x + tilt * 13, y - 62 + (fell ? k * 110 : 0), 30);
      // 기울기 눈금
      box(g, 60, 92, 240, 46, 'rgba(255,250,238,0.94)', '#b59a72');
      for (let i = -3; i <= 3; i++) {
        g.fillStyle = Math.abs(i) > LEAN_MAX ? '#e8604c' : '#cfe3c4';
        g.fillRect(180 + i * 30 - 13, 108, 26, 14);
      }
      write(g, '▼', 180 + Math.max(-3.4, Math.min(3.4, tilt)) * 30, 102, 18, '#33261a');
      // 다가올 바람
      write(g, say('rope.wind'), 20, 166, 14, '#fff', 'left');
      s.gusts.forEach((n, i) => {
        const seen = i <= step + 1 || falls > 0;
        const bx = 14 + i * (332 / steps);
        const w = 332 / steps - 5;
        box(
          g,
          bx,
          180,
          w,
          42,
          i === step ? '#ffe08a' : i < step ? 'rgba(255,255,255,0.35)' : '#fffaf0',
          i === step ? '#b9791b' : '#b59a72',
          8,
        );
        write(g, seen ? arrow(n) : '?', bx + w / 2, 194, 13, '#2f5f8a', 'center', true, w - 4);
        if (seen) write(g, String(Math.abs(n)), bx + w / 2, 211, 12, '#33261a');
      });
      ribbon(g, say(fell ? 'rope.fell' : 'help.rope'), 44, fell ? 'bad' : 'plain');
      write(g, say('rope.cards'), 20, 456, 14, '#fff', 'left');
    },
  };
};

export const pairBoard: MakeBoard<PairSetup> = (s, skin, say) => {
  const cols = 4;
  const rows = s.cards.length / cols;
  const h = Math.min(116, 440 / rows);
  const found = new Set<number>();
  let open: number[] = [];
  let since = -1e9;
  let flips = 0;
  let clock = 0;
  const miss = () => open.length === 2 && s.cards[open[0]!] !== s.cards[open[1]!];
  return {
    won: () => (found.size === s.cards.length && clock > since + 500 ? true : null),
    busy: (now) => miss() && now < since + 850,
    inspect: () => ({ cards: s.cards, open, found: [...found], flips }),
    buttons: () =>
      s.cards.map((c, i) => ({
        id: `card-${i}`,
        x: 10 + (i % cols) * 86,
        y: 100 + Math.floor(i / cols) * (h + 8),
        w: 80,
        h,
        label: '',
        bare: true,
        off: found.has(i),
        press() {
          if (open.length === 2) open = [];
          if (open.includes(i)) return;
          open = [...open, i];
          since = clock;
          if (open.length < 2) return cue('tap');
          flips++;
          if (miss()) return cue('hurt');
          cue('good');
          s.cards.forEach((x, j) => x === c && found.add(j));
          open = [];
        },
      })),
    draw(g, _v, now) {
      clock = now;
      if (miss() && now > since + 850) open = [];
      this.buttons().forEach((b, i) => {
        const up = found.has(i) || open.includes(i);
        g.globalAlpha = found.has(i) ? 0.55 : 1;
        box(g, b.x, b.y, b.w, b.h, up ? '#fffaf0' : skin.board, up ? '#b9791b' : skin.edge, 12);
        if (up) write(g, skin.art[s.cards[i]!]!, b.x + b.w / 2, b.y + b.h / 2, 38);
        else {
          g.fillStyle = skin.tones[0]!;
          g.beginPath();
          g.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w * 0.3, b.h * 0.26, 0, 0, 7);
          g.fill();
        }
        g.globalAlpha = 1;
      });
      ribbon(g, say('help.pair', { n: found.size / 2, all: s.cards.length / 2 }), 44);
    },
  };
};

export const pipeBoard: MakeBoard<PipeSetup> = (s, skin, say) => {
  const size = Math.floor(300 / s.size);
  const x0 = 180 - (s.size * size) / 2;
  const y0 = 130;
  const tiles = [...s.tiles];
  let since = -1e9;
  let clock = 0;
  let done = false;
  const flow = () => wetTiles({ size: s.size, tiles });
  return {
    won: () => (done && clock > since + 900 ? true : null),
    busy: () => done,
    inspect: () => ({ tiles, size: s.size, wet: flow().wet.size }),
    buttons: () =>
      tiles.map((_, i) => ({
        id: `tile-${i}`,
        x: x0 + (i % s.size) * size,
        y: y0 + Math.floor(i / s.size) * size,
        w: size,
        h: size,
        label: '',
        bare: true,
        press() {
          const before = flow().wet.size;
          tiles[i] = turn(tiles[i]!);
          since = clock;
          const now = flow();
          done = now.done;
          cue(done || now.wet.size > before ? 'good' : 'tap');
        },
      })),
    draw(g, _v, now) {
      clock = now;
      const { wet } = flow();
      const n = s.size;
      box(g, x0 - 8, y0 - 8, n * size + 16, n * size + 16, skin.edge, undefined, 12);
      tiles.forEach((mask, i) => {
        const [x, y] = [x0 + (i % n) * size, y0 + Math.floor(i / n) * size];
        box(g, x + 1, y + 1, size - 2, size - 2, skin.board, undefined, 6);
        const c = size / 2;
        g.lineCap = 'round';
        for (const [w, color] of [
          [size * 0.42, 'rgba(50,32,14,0.55)'],
          [size * 0.3, wet.has(i) ? skin.tones[1]! : skin.tones[0]!],
        ] as const) {
          g.strokeStyle = color;
          g.lineWidth = w;
          g.beginPath();
          for (const [bit, dx, dy] of [
            [1, 0, -1],
            [2, 1, 0],
            [4, 0, 1],
            [8, -1, 0],
          ] as const) {
            if (!(mask & bit)) continue;
            g.moveTo(x + c, y + c);
            g.lineTo(x + c + dx * (c - w / 2), y + c + dy * (c - w / 2));
          }
          g.stroke();
        }
        if (wet.has(i) && !isCalm()) {
          g.fillStyle = 'rgba(255,255,255,0.6)';
          g.beginPath();
          g.arc(
            x + c + Math.sin(now / 300 + i) * 5,
            y + c + Math.cos(now / 340 + i) * 4,
            2.2,
            0,
            7,
          );
          g.fill();
        }
      });
      write(g, skin.art[0]!, x0 - 14, y0 + size / 2 - 30, 26);
      write(g, '▶', x0 - 14, y0 + size / 2, 18, '#fff');
      write(g, skin.art[1]!, x0 + n * size + 12, y0 + (n - 0.5) * size + 32, 26);
      write(g, '▶', x0 + n * size + 14, y0 + (n - 0.5) * size, 18, '#fff');
      ribbon(g, say(done ? 'help.done' : 'help.pipe'), 44, done ? 'good' : 'plain');
    },
  };
};
