/** 짧은 일의 놀이판(M9-30g) 가운데 외우고 재고 가르는 다섯: 장단·저울·나누기·엉킨 줄·됫박 */
import { cue } from '../../audio/cue';
import {
  crossings,
  cutFair,
  CUT_STEP,
  CUT_TURN,
  JUG_MOVES,
  jugStep,
  shareOf,
  sideOf,
  suspects,
  type BeatSetup,
  type CutSetup,
  type JugMove,
  type JugSetup,
  type KnotSetup,
  type WeighSetup,
} from '../../core/chorePlay';
import { isCalm } from '../../gfx/comfort';
import { box, ease, ribbon, write, type Btn, type Ctx } from '../fair/frame';
import type { MakeBoard } from './boards';

const BEAT_MS = 620;
export const beatBoard: MakeBoard<BeatSetup> = (s, skin, say) => {
  let round = 0;
  let at = 0;
  /** 들려주기 시작한 때. null이면 아직 */
  let playFrom: number | null = null;
  let hit = { pad: -1, t: -1e9, bad: false };
  let clock = 0;
  const many = () => s.rounds[round] ?? 0;
  const playing = (now: number) => playFrom === null || now < playFrom + many() * BEAT_MS;
  const lit = () => {
    if (playFrom === null) return -1;
    const k = (clock - playFrom) / BEAT_MS;
    return k >= 0 && k < many() && k % 1 < 0.7 ? s.beats[Math.floor(k)]! : -1;
  };
  let told = -1;
  return {
    won: () => (round >= s.rounds.length && clock > hit.t + 600 ? true : null),
    busy: (now) => round >= s.rounds.length || playing(now),
    inspect: () => ({ round, at, beats: s.beats, many: many(), playing: playing(clock) }),
    buttons: () => [
      ...[0, 1, 2, 3].map((i): Btn => ({
        id: `pad-${i}`,
        x: 20 + (i % 2) * 164,
        y: 150 + Math.floor(i / 2) * 164,
        w: 156,
        h: 156,
        label: '',
        bare: true,
        press() {
          const ok = s.beats[at] === i;
          hit = { pad: i, t: clock, bad: !ok };
          cue(ok ? 'grab' : 'hurt');
          if (!ok) {
            // 틀리면 같은 장단을 다시 들려준다
            at = 0;
            playFrom = clock + 900;
            told = -1;
            return;
          }
          at++;
          if (at < many()) return;
          at = 0;
          round++;
          told = -1;
          if (round < s.rounds.length) playFrom = clock + 900;
          cue('good');
        },
      })),
      {
        id: 'replay',
        x: 90,
        y: 500,
        w: 180,
        h: 52,
        label: say('b.replay'),
        press() {
          at = 0;
          told = -1;
          playFrom = clock + 300;
        },
      },
    ],
    draw(g, _v, now) {
      clock = now;
      playFrom ??= now + 700;
      const step = Math.floor((now - playFrom) / BEAT_MS);
      if (step > told && step >= 0 && step < many()) {
        told = step;
        cue('tap');
      }
      const on = lit();
      this.buttons()
        .slice(0, 4)
        .forEach((b, i) => {
          const mine = hit.pad === i && now < hit.t + 220;
          const up = on === i || mine;
          const grow = up && !isCalm() ? 5 : 0;
          g.globalAlpha = up ? 1 : 0.62;
          box(
            g,
            b.x - grow,
            b.y - grow,
            b.w + grow * 2,
            b.h + grow * 2,
            skin.tones[i]!,
            up ? '#fff' : skin.edge,
            78,
          );
          g.globalAlpha = 1;
          write(
            g,
            skin.art[i]!,
            b.x + b.w / 2,
            b.y + b.h / 2,
            34,
            mine && hit.bad ? '#33261a' : '#ffffff',
          );
        });
      const n = many();
      for (let i = 0; i < n; i++) {
        g.fillStyle = i < at || (playing(now) && i <= step) ? '#ffe08a' : 'rgba(255,255,255,0.45)';
        g.beginPath();
        g.arc(180 + (i - (n - 1) / 2) * 24, 112, 8, 0, 7);
        g.fill();
      }
      const bad = hit.bad && now < hit.t + 900;
      ribbon(
        g,
        say(bad ? 'beat.miss' : playing(now) ? 'beat.listen' : 'beat.go', {
          n: round + 1,
          all: s.rounds.length,
        }),
        44,
        bad ? 'bad' : playing(now) ? 'plain' : 'good',
      );
    },
  };
};

export const weighBoard: MakeBoard<WeighSetup> = (s, skin, say) => {
  let light = s.light;
  let left = s.tries;
  let side: ('left' | 'right' | null)[] = Array.from({ length: s.n }, () => null);
  let maybe = [...Array(s.n).keys()];
  let tilt = 0;
  let from = 0;
  let since = -1e9;
  let picked: number | null = null;
  let wrong = false;
  let won = false;
  let clock = 0;
  const pan = (which: 'left' | 'right') => side.flatMap((x, i) => (x === which ? [i] : []));
  const fresh = () => {
    // 다른 것이 가벼운 새 판으로. 앞에서 본 것은 쓸 수 없다
    light = (light * 5 + 4) % s.n;
    left = s.tries;
    side = side.map(() => null);
    maybe = [...Array(s.n).keys()];
    from = tilt;
    tilt = 0;
    since = clock;
    picked = null;
    wrong = false;
  };
  const home = (i: number) => ({ x: 34 + (i % 9) * 36.5, y: 392 });
  const spot = (i: number, sway: number) => {
    const list = side[i] ? pan(side[i]!) : [];
    if (!side[i]) return home(i);
    const k = list.indexOf(i);
    const dir = side[i] === 'left' ? -1 : 1;
    return {
      x: 180 + dir * 98 + ((k % 3) - 1) * 32,
      y: 268 + dir * sway * 26 - Math.floor(k / 3) * 32,
    };
  };
  return {
    won: () => (won && clock > since + 700 ? true : null),
    busy: (now) => won || now < since + 500,
    inspect: () => ({ light, left, maybe, side, picked }),
    buttons() {
      if (wrong)
        return [
          {
            id: 'fresh',
            x: 60,
            y: 520,
            w: 240,
            h: 56,
            label: say('b.again'),
            tone: 'main' as const,
            press: fresh,
          },
        ];
      const even = pan('left').length === pan('right').length && pan('left').length > 0;
      return [
        ...side.map((_, i): Btn => ({
          id: `item-${i}`,
          x: 12 + (i % 5) * 68,
          y: 420 + Math.floor(i / 5) * 56,
          w: 64,
          h: 50,
          label: `${i + 1}`,
          sub:
            side[i] === 'left'
              ? say('weigh.left')
              : side[i] === 'right'
                ? say('weigh.right')
                : say('weigh.off'),
          on: picked === i,
          press() {
            picked = i;
            side[i] = side[i] === null ? 'left' : side[i] === 'left' ? 'right' : null;
            from = tilt;
            tilt = 0;
          },
        })),
        {
          id: 'weigh',
          x: 8,
          y: 536,
          w: 200,
          h: 52,
          label: say('b.weigh', { n: left }),
          tone: 'main',
          off: left <= 0 || !even,
          press() {
            const up = pan('left').includes(light)
              ? 'left'
              : pan('right').includes(light)
                ? 'right'
                : null;
            maybe = suspects(maybe, pan('left'), pan('right'), up);
            left--;
            from = 0;
            tilt = up === 'left' ? 1 : up === 'right' ? -1 : 0;
            since = clock;
            cue('grab');
          },
        },
        {
          id: 'pick',
          x: 214,
          y: 536,
          w: 138,
          h: 52,
          label: say('b.pick', { n: picked === null ? '?' : picked + 1 }),
          off: picked === null,
          press() {
            since = clock;
            if (picked === light) {
              won = true;
              cue('good');
            } else {
              wrong = true;
              cue('hurt');
            }
          },
        },
      ];
    },
    draw(g, _v, now) {
      clock = now;
      const sway = from + (tilt - from) * (isCalm() ? 1 : ease((now - since) / 450));
      g.strokeStyle = skin.edge;
      g.lineCap = 'round';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(180, 150);
      g.lineTo(180, 350);
      g.moveTo(130, 352);
      g.lineTo(230, 352);
      g.stroke();
      const end = (dir: number) => ({ x: 180 + dir * 98, y: 158 + dir * sway * 26 });
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(end(-1).x, end(-1).y);
      g.lineTo(end(1).x, end(1).y);
      g.stroke();
      for (const dir of [-1, 1]) {
        const e = end(dir);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(e.x - 48, e.y + 130);
        g.lineTo(e.x, e.y);
        g.lineTo(e.x + 48, e.y + 130);
        g.stroke();
        box(g, e.x - 56, e.y + 126, 112, 12, skin.board, skin.edge, 6);
      }
      side.forEach((_, i) => {
        const p = spot(i, sway);
        const out = !maybe.includes(i);
        const r = side[i] ? 15 : 14;
        g.globalAlpha = out ? 0.5 : 1;
        g.fillStyle = skin.tones[0]!;
        g.strokeStyle = picked === i ? '#e8604c' : skin.tones[1]!;
        g.lineWidth = picked === i ? 3.5 : 2;
        g.beginPath();
        g.ellipse(p.x, p.y, r, r * 1.08, 0, 0, 7);
        g.fill();
        g.stroke();
        write(g, out ? '✔' : `${i + 1}`, p.x, p.y + 1, 14, '#4a3b2a');
        g.globalAlpha = 1;
      });
      ribbon(
        g,
        say(wrong ? 'weigh.wrong' : left > 0 ? 'help.weigh' : 'weigh.last'),
        44,
        wrong ? 'bad' : 'plain',
      );
    },
  };
};

export const cutBoard: MakeBoard<CutSetup> = (s, skin, say) => {
  const [cx, cy] = [180, 262];
  const line = { turn: 0, off: 0 };
  let tries = 0;
  let last: { share: number; nuts: number } | null = null;
  let since = -1e9;
  let won = false;
  let clock = 0;
  const move = (turnBy: number, offBy: number) => () => {
    line.turn = (line.turn + turnBy + 24) % 24;
    line.off = Math.max(-26, Math.min(26, line.off + offBy));
    last = null;
  };
  const trace = (g: Ctx, dx = 0, dy = 0) => {
    g.beginPath();
    s.shape.forEach(([x, y], i) =>
      i ? g.lineTo(cx + x + dx, cy + y + dy) : g.moveTo(cx + x + dx, cy + y + dy),
    );
    g.closePath();
  };
  return {
    won: () => (won && clock > since + 1100 ? true : null),
    busy: () => won,
    inspect: () => ({ ...line, shape: s.shape, nuts: s.nuts, tries, last }),
    buttons: () => [
      {
        id: 'turn-l',
        x: 8,
        y: 456,
        w: 83,
        h: 56,
        label: '↺',
        sub: say('cut.turn'),
        press: move(-1, 0),
      },
      {
        id: 'turn-r',
        x: 95,
        y: 456,
        w: 83,
        h: 56,
        label: '↻',
        sub: say('cut.turn'),
        press: move(1, 0),
      },
      {
        id: 'push-l',
        x: 182,
        y: 456,
        w: 83,
        h: 56,
        label: '－',
        sub: say('cut.push'),
        press: move(0, -1),
      },
      {
        id: 'push-r',
        x: 269,
        y: 456,
        w: 83,
        h: 56,
        label: '＋',
        sub: say('cut.push'),
        press: move(0, 1),
      },
      {
        id: 'cut',
        x: 8,
        y: 522,
        w: 344,
        h: 56,
        label: say('b.cut'),
        tone: 'main',
        press() {
          tries++;
          since = clock;
          last = {
            share: shareOf(s.shape, line),
            nuts: s.nuts.filter((n) => sideOf(line, n) > 0).length,
          };
          won = cutFair(s, line);
          cue(won ? 'good' : 'hurt');
        },
      },
    ],
    draw(g, _v, now) {
      clock = now;
      const a = line.turn * CUT_TURN;
      const [nx, ny] = [Math.cos(a), Math.sin(a)];
      const gap = won ? 14 * (isCalm() ? 1 : ease((now - since) / 500)) : 0;
      for (const dir of [1, -1]) {
        g.save();
        // 선의 한쪽만 그린다
        g.beginPath();
        const [px, py] = [cx + nx * line.off * CUT_STEP, cy + ny * line.off * CUT_STEP];
        const [ox, oy] = [nx * gap * dir, ny * gap * dir];
        g.moveTo(px - ny * 400 + ox, py + nx * 400 + oy);
        g.lineTo(px + ny * 400 + ox, py - nx * 400 + oy);
        g.lineTo(px + ny * 400 + ox + nx * 500 * dir, py - nx * 400 + oy + ny * 500 * dir);
        g.lineTo(px - ny * 400 + ox + nx * 500 * dir, py + nx * 400 + oy + ny * 500 * dir);
        g.clip();
        trace(g, ox, oy + 8);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fill();
        trace(g, ox, oy);
        g.fillStyle = skin.tones[0]!;
        g.fill();
        g.strokeStyle = skin.tones[1]!;
        g.lineWidth = 6;
        g.stroke();
        for (const n of s.nuts) write(g, skin.art[0]!, cx + n[0] + ox, cy + n[1] + oy, 24);
        g.restore();
      }
      if (!won) {
        g.strokeStyle = '#d13f2f';
        g.lineWidth = 3;
        g.setLineDash([9, 6]);
        g.beginPath();
        const [px, py] = [cx + nx * line.off * CUT_STEP, cy + ny * line.off * CUT_STEP];
        g.moveTo(px - ny * 160, py + nx * 160);
        g.lineTo(px + ny * 160, py - nx * 160);
        g.stroke();
        g.setLineDash([]);
      }
      if (last) {
        const pct = Math.round(last.share * 100);
        write(
          g,
          say('cut.result', { a: 100 - pct, b: pct, n: s.nuts.length - last.nuts, m: last.nuts }),
          180,
          428,
          17,
          '#fff',
          'center',
          true,
          340,
        );
      }
      ribbon(
        g,
        say(won ? 'cut.fair' : last ? 'cut.unfair' : 'help.cut'),
        44,
        won ? 'good' : last ? 'bad' : 'plain',
      );
    },
  };
};

export const knotBoard: MakeBoard<KnotSetup> = (s, skin, say) => {
  const spots = [...s.spots];
  let held: number | null = null;
  let swapped: { a: number; b: number; t: number } | null = null;
  let clock = 0;
  let doneAt = Infinity;
  const at = (i: number) => {
    const a = (i / s.n) * Math.PI * 2 - Math.PI / 2;
    return { x: 180 + Math.cos(a) * 132, y: 296 + Math.sin(a) * 148 };
  };
  /** 지금 매듭이 있는 곳. 막 바꾼 둘은 미끄러져 간다 */
  const where = (spot: number) => {
    const p = at(spot);
    if (!swapped || (spot !== swapped.a && spot !== swapped.b) || isCalm()) return p;
    const q = at(spot === swapped.a ? swapped.b : swapped.a);
    const k = ease((clock - swapped.t) / 260);
    return { x: q.x + (p.x - q.x) * k, y: q.y + (p.y - q.y) * k };
  };
  return {
    won: () => (clock > doneAt + 700 ? true : null),
    busy: (now) => doneAt < Infinity || (!!swapped && now < swapped.t + 200),
    inspect: () => ({ spots, lines: s.lines, held, cross: crossings(s, spots) }),
    buttons: () =>
      spots.map((_, i) => ({
        id: `knob-${i}`,
        x: at(i).x - 29,
        y: at(i).y - 29,
        w: 58,
        h: 58,
        label: '',
        bare: true,
        press() {
          if (held === null || held === i) {
            held = held === i ? null : i;
            return cue('tap');
          }
          const before = crossings(s, spots);
          [spots[held], spots[i]] = [spots[i]!, spots[held]!];
          swapped = { a: held, b: i, t: clock };
          held = null;
          const now = crossings(s, spots);
          if (now === 0) doneAt = clock;
          cue(now < before ? 'good' : 'grab');
        },
      })),
    draw(g, _v, now) {
      clock = now;
      const cross = crossings(s, spots);
      box(g, 10, 88, 340, 416, skin.board, skin.edge, 18);
      s.lines.forEach(([a, b], i) => {
        const p = where(spots.indexOf(a));
        const q = where(spots.indexOf(b));
        const others = s.lines.filter((_, j) => j !== i);
        const tangled = crossings({ lines: s.lines }, spots) > crossings({ lines: others }, spots);
        g.strokeStyle = tangled ? '#d13f2f' : '#3f8a55';
        g.globalAlpha = 0.9;
        g.lineWidth = tangled ? 4 : 5;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(q.x, q.y);
        g.stroke();
        g.globalAlpha = 1;
      });
      spots.forEach((id, i) => {
        const p = where(i);
        g.fillStyle = held === i ? '#ffe08a' : skin.tones[id % skin.tones.length]!;
        g.strokeStyle = held === i ? '#b9791b' : '#fff';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(p.x, p.y, held === i ? 27 : 23, 0, 7);
        g.fill();
        g.stroke();
        write(g, skin.art[0]!, p.x, p.y, 24);
      });
      ribbon(
        g,
        cross === 0 ? say('help.done') : say('help.knot'),
        44,
        cross === 0 ? 'good' : 'plain',
      );
      box(g, 90, 516, 180, 44, 'rgba(255,250,238,0.94)', '#b59a72');
      write(g, say('knot.left', { n: cross }), 180, 538, 17, cross ? '#b3402f' : '#2f7d4a');
    },
  };
};

export const jugBoard: MakeBoard<JugSetup> = (s, skin, say) => {
  let now2: [number, number] = [0, 0];
  let from: [number, number] = [0, 0];
  let moves = 0;
  let since = -1e9;
  let clock = 0;
  const done = () => now2.includes(s.goal);
  const label: Record<JugMove, string> = {
    fill0: say('jug.fill'),
    fill1: say('jug.fill'),
    pour0: say('jug.pour'),
    pour1: say('jug.pour'),
    move0: say('jug.to.right'),
    move1: say('jug.to.left'),
  };
  return {
    won: () => (done() && clock > since + 900 ? true : null),
    busy: (now) => done() || now < since + 240,
    inspect: () => ({ now: now2, sizes: s.sizes, goal: s.goal, moves }),
    buttons: () =>
      JUG_MOVES.map((m, k) => {
        const next = jugStep(s.sizes, now2, m);
        return {
          id: m,
          x: k % 2 === 0 ? 8 : 182,
          y: 408 + Math.floor(k / 2) * 60,
          w: 170,
          h: 54,
          label: label[m],
          off: next.join() === now2.join(),
          press() {
            from = now2;
            now2 = next;
            moves++;
            since = clock;
            cue(done() ? 'good' : 'grab');
          },
        };
      }),
    draw(g, _v, now) {
      clock = now;
      const k = isCalm() ? 1 : ease((now - since) / 320);
      const unit = 21;
      s.sizes.forEach((max, i) => {
        const w = 104;
        const x = i === 0 ? 93 - w / 2 : 267 - w / 2;
        const top = 386 - max * unit;
        const amount = from[i]! + (now2[i]! - from[i]!) * k;
        box(g, x, top, w, max * unit, 'rgba(255,255,255,0.28)', undefined, 8);
        g.fillStyle = skin.tones[0]!;
        g.fillRect(x + 4, 384 - amount * unit, w - 8, amount * unit);
        g.fillStyle = skin.tones[1]!;
        if (amount > 0) g.fillRect(x + 4, 384 - amount * unit, w - 8, 4);
        for (let n = 1; n < max; n++) {
          g.fillStyle = 'rgba(40,24,10,0.5)';
          g.fillRect(x + w - 20, 384 - n * unit, 16, 1.5);
        }
        g.strokeStyle = '#fff8e8';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(x, top - 6);
        g.lineTo(x, 386);
        g.lineTo(x + w, 386);
        g.lineTo(x + w, top - 6);
        g.stroke();
        write(g, `${now2[i]} / ${max}`, x + w / 2, top - 20, 17, '#fff');
      });
      box(g, 80, 88, 200, 40, 'rgba(255,250,238,0.95)', '#b9791b');
      write(g, say('jug.goal', { n: s.goal }), 180, 108, 18, '#a0482a');
      ribbon(g, say(done() ? 'help.done' : 'help.jug'), 44, done() ? 'good' : 'plain');
      write(g, say('jug.moves', { n: moves, best: s.best }), 180, 600, 14, '#fff');
    },
  };
};
