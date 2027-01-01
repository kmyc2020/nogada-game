/**
 * 빨래 줄다리기(M9-76f): 염소가 빨랫줄을 물고 달아난다. 우물거릴 때 당겨 한 장씩 걷는다.
 * 규칙은 laundry.ts, 그림은 laundryArt.ts. 지시서는 docs/design/jobs/laundry.md
 */
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { drawDallae } from './art';
import {
  CLOTHES,
  LAUNDRY,
  startLaundry,
  stepLaundry,
  THINGS,
  type LaundryEvent,
  type Pt,
} from './laundry';
import {
  drawCloth,
  drawGoat,
  drawLanding,
  drawMood,
  drawRope,
  drawSail,
  drawThing,
  drawWorn,
  drawYard,
  mouthOf,
  SPARES,
  TONE,
} from './laundryArt';

export interface LaundryPlan {
  seed: string;
  /** 몇째 빨래부터(0~4) */
  from?: number;
}
export interface LaundryResult {
  ms: number;
  saved: number;
  spare: number;
  tears: number;
  rides: number;
  blocks: number;
  won: boolean;
}
type Talker = 'her' | 'goat' | 'me';
type Line = readonly [Talker, string];
const OPEN: readonly Line[] = [
  ['her', 'open.1'],
  ['her', 'open.2'],
  ['goat', 'open.3'],
  ['her', 'open.4'],
  ['me', 'open.5'],
];
const WON: readonly Line[] = [
  ['goat', 'won.1'],
  ['her', 'won.2'],
  ['her', 'won.3'],
  ['goat', 'won.4'],
];
const LOST: readonly Line[] = [
  ['goat', 'lost.1'],
  ['her', 'lost.2'],
];
const TALL = { w: 340, h: 400 } as const;
const WIDE = { w: 560, h: 300 } as const;
/** 이불을 안고 떠 있는 높이 */
const LIFT = 74;

export function createLaundryScene(
  plan: LaundryPlan,
  ctx: SceneContext<LaundryResult>,
): Scene<LaundryResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const rng = createRng(plan.seed, 'laundry');
  const controls = new Controls();
  controls.strip = false;
  controls.only = ['attack', 'dash'];
  controls.touch = matchMedia('(pointer: coarse)').matches;
  let view: StageView = { width: 360, height: 640 };
  const s = startLaundry(TALL.w, TALL.h, plan.from ?? 0);
  let now = 0;
  let lines: readonly Line[] | null = plan.from ? null : OPEN;
  let line = 0;
  let lineAt = -1;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let say: { who: Talker; text: string; from: number; until: number } | null = null;
  let hit = { i: -1, at: -1e9 };
  let liftAt = -1e9;
  /** 염소 등에 올라탄 때 */
  let rideAt = -1e9;
  let tears = 0;
  let done = false;

  const result = (): LaundryResult => ({
    ms: Math.round(s.t),
    saved: s.saved,
    spare: s.spare,
    tears: s.tears,
    rides: s.rides,
    blocks: s.blocks,
    won: s.won,
  });
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  const speak = (who: Talker, key: string, ms = 1600, wait = 0) =>
    (say = { who, text: L(`say.${key}`), from: now + wait, until: now + wait + ms });
  const begin = (next: readonly Line[], wait = 700) => {
    lines = next;
    line = 0;
    lineAt = now + wait;
    say = null;
  };

  // ── 자리 ──────────────────────────────────────
  const tall = () => view.height > view.width;
  function fit() {
    const { w, h } = tall() ? TALL : WIDE;
    if (s.w === w) return;
    const [kx, ky] = [w / s.w, h / s.h];
    for (const p of [s.me, s.goat, s.pup, ...s.goat.path]) {
      p.x *= kx;
      p.y *= ky;
    }
    [s.w, s.h] = [w, h];
  }
  const frame = () => {
    const top = tall() ? 84 : 46;
    const z = tall()
      ? Math.min(view.width / 352, 1.25)
      : Math.min((view.height - top - 8) / (s.h + 56), (view.width - 20) / s.w);
    return { z, x: (view.width - s.w * z) / 2, y: top + 56 * z };
  };
  const seen = (p: Pt): Pt => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };
  const inYard = (p: Pt): Pt => {
    const f = frame();
    return { x: (p.x - f.x) / f.z, y: (p.y - f.y) / f.z };
  };
  const above = (p: Pt, up: number) => {
    const at = seen({ x: p.x, y: p.y - up });
    return { x: Math.min(view.width - 72, Math.max(72, at.x)), y: at.y };
  };
  const dallae = (): Pt => ({ x: s.w * 0.5 + 62, y: 6 });
  /** 지금 떠 있는 높이 */
  function lift(): number {
    if (!s.me.air) return 0;
    const up = Math.min(1, (now - liftAt) / 500);
    const down = s.goat.mode === 'drift' ? (s.t - s.goat.at) / LAUNDRY.drift : 0;
    return LIFT * up * (1 - down ** 2) + (calm ? 0 : Math.sin(now / 240) * 4 * (1 - down));
  }
  const hands = (): Pt => {
    const { me } = s;
    const lean = now - rideAt < LAUNDRY.stun ? 0 : Math.max(0, 1 - (s.t - me.pullAt) / 200);
    return { x: me.x + me.face * (11 - lean * 12), y: me.y - 19 - lift() };
  };

  function hear(e: LaundryEvent) {
    switch (e.type) {
      case 'stomp':
        fx.ring('thud', -6);
        break;
      case 'run':
        fx.ring('roar', 12);
        fx.cloud(seen(e.at), 24);
        break;
      case 'tell':
        fx.ring('no', 4);
        break;
      case 'brace':
        fx.ring('block', -6);
        fx.word(above(e.at, 60), L('brace'), 26, '#ff8787', 0);
        break;
      case 'calm':
        fx.ring('bell', 2);
        break;
      case 'lift':
        liftAt = now;
        fx.ring('magic', 5);
        fx.word(above(e.at, 90), L('lift'), 30, '#ffffff', 0);
        speak('me', 'quilt', 1700, 250);
        break;
      case 'drift':
        fx.ring('bow', -4);
        fx.word(above(e.at, 76), L('land'), 26, '#8ce99a', 0);
        break;
      case 'bump': {
        const thing = THINGS[e.thing]!.id;
        hit = { i: e.thing, at: now };
        jolt(70, 14);
        fx.ring(
          thing === 'jar' ? 'crack' : thing === 'tub' ? 'splash' : 'thud',
          thing === 'hen' ? 9 : 0,
        );
        fx.ring('hurt');
        fx.burst(above(e.at, 20), thing === 'tub' ? '#a5d8ff' : '#ffd8a8', 14, 260, 6);
        if (thing === 'tub') fx.splash(seen(e.at), 0.8);
        const key = `bump.${thing}`;
        fx.word(above(e.at, 52), L(ctx.labels[key] ? key : 'bump'), 30, '#ffffff', 0);
        break;
      }
      case 'heave':
        fx.ring('reel', Math.round((e.n / e.of) * 12));
        fx.ring('grab', e.n);
        if (e.n % 3 === 1) fx.word(above(e.at, 52), L('heave'), 18 + e.n, '#ffffff', 0);
        fx.cloud(seen(e.at), 9);
        shake = { at: now, k: 2.5 };
        break;
      case 'rip':
        jolt(60, 9);
        fx.ring('snap', 6);
        fx.word(above(e.at, 52), L('rip'), 34, '#ffa94d', 0);
        speak('her', `tear${(tears++ % 2) + 1}`, 1700, 200);
        break;
      case 'tear':
        jolt(110, 18);
        fx.ring('snap', -4);
        fx.ring('hurt');
        fx.burst(above(e.at, 24), '#ffc9c9', 18, 300, 7);
        fx.word(above(e.at, 60), L('tear'), 42, '#ff6b6b', 0);
        break;
      case 'gulp':
        fx.ring('eat', -5);
        jolt(50, 8);
        fx.word(above(e.at, 62), L('gulp'), 34, '#ffd43b', 0);
        if (e.left >= 0) speak('her', `gulp${LAUNDRY.spare - e.left}`, 1900, 350);
        break;
      case 'got': {
        const last = e.cloth === 'apron';
        jolt(last ? 170 : 70, last ? 22 : 10);
        fx.ring('great', s.saved * 2 - 2);
        fx.ring('snap', 9);
        const at = above(e.at, 30);
        fx.burst(at, '#ffffff', last ? 30 : 14, last ? 420 : 280, 7, true);
        fx.wave(at, last ? 130 : 62, '#ffffff', 8);
        fx.word(at, L(`got.${e.cloth}`), last ? 46 : 32, '#8ce99a', 42);
        const next = CLOTHES[s.saved]?.id;
        if (next && next !== 'quilt') speak(next === 'pants' ? 'me' : 'her', next, 1900, 500);
        break;
      }
      case 'pup':
        fx.ring('roar', 17);
        break;
      case 'block':
        jolt(60, 8);
        fx.ring('bell', 9);
        fx.word(above(e.at, 66), L('block'), 36, '#ffd43b', 0);
        fx.wave(seen(e.at), 60, '#ffd43b', 7);
        break;
      case 'ride':
        rideAt = now;
        jolt(110, 18);
        fx.ring('blast', -2);
        fx.cloud(seen(e.at), 40);
        fx.burst(above(e.at, 30), '#ffd43b', 20, 320, 8, true);
        fx.word(above(e.at, 74), L('ride'), 44, '#ffffff', 0);
        speak('me', 'ride', 1500, 400);
        break;
      case 'flop':
        jolt(60, 10);
        fx.ring('thud');
        fx.cloud(seen(e.at), 26);
        fx.word(above(e.at, 46), L('flop'), 28, '#ced4da', 0);
        break;
      case 'over':
        begin(s.won ? WON : LOST, s.won ? 1700 : 1400);
        if (s.won) fx.ring('won', 4);
        else fx.ring('lost');
        break;
      default:
    }
  }
  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    fit();
    controls.place(view.width, view.height);
    controls.stickless = !!lines;
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    if (now < frozen) return;
    const c = controls.take();
    if (lines) return talkOn(c.attackPressed || c.dash || controls.started);
    for (const e of stepLaundry(
      s,
      {
        move: controls.move,
        cursor: controls.touch || !controls.cursor ? null : inYard(controls.cursor),
        pull: c.attackPressed,
        pup: c.dash,
      },
      dt,
      rng,
    ))
      hear(e);
  }
  function talkOn(skip: boolean) {
    if (lineAt < 0) lineAt = now + 500;
    if (now < lineAt) return;
    const age = now - lineAt;
    if (age <= 2700 && !(skip && age > 300)) return;
    line++;
    lineAt = now;
    if (line < lines!.length) {
      fx.ring(lines![line]![0] === 'goat' ? 'roar' : 'tap', lines![line]![0] === 'goat' ? 12 : 0);
      return;
    }
    if (s.phase === 'end') {
      done = true;
      ctx.finish(result());
      return;
    }
    lines = null;
    fx.ring('bell');
  }

  // ── 그리기 ──────────────────────────────────────
  function render(g: Ctx, v: StageView) {
    view = v;
    fit();
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 300);
    g.fillStyle = '#8fbf6a';
    g.fillRect(0, 0, v.width, v.height);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    g.save();
    const f = frame();
    g.translate(f.x, f.y);
    g.scale(f.z, f.z);
    yard(g);
    g.restore();
    fx.over(g);
    g.restore();
    talk(g);
    if (!lines) hud(g);
  }
  function yard(g: Ctx) {
    const { me, goat: q, pup } = s;
    drawYard(g, s, now);
    const her = dallae();
    const drift = q.mode === 'drift';
    if (drift) drawLanding(g, q, now, Math.hypot(me.x - q.x, me.y - q.y) < LAUNDRY.land);
    const riding = now - rideAt < 900;
    const acts = [
      ...THINGS.map((_, i) => ({
        y: THINGS[i]!.y * s.h,
        draw: () => drawThing(g, s, i, now, hit.i === i ? Math.min(1, (now - hit.at) / 500) : 1),
      })),
      {
        y: her.y,
        draw: () => {
          g.save();
          g.translate(her.x, her.y);
          const mad = !!say && say.who === 'her' && now > say.from && now < say.until;
          drawDallae(g, now, {
            face: q.x < her.x ? -1 : 1,
            moving: mad && !calm,
            ready: false,
            hit: 1,
          });
          g.restore();
        },
      },
      { y: q.y, draw: () => goat(g) },
      {
        y: pup.y,
        draw: () =>
          drawPup(g, 'friend', pup.x, pup.y, now, {
            face: pup.face,
            moving: pup.mode === 'dash' || q.mode === 'run',
            k: BUILD.friend.k * 1.25,
          }),
      },
      { y: riding ? q.y + 1 : me.air ? 1e4 : me.y, draw: () => hero(g, riding) },
    ].sort((a, b) => a.y - b.y);
    // 줄은 몸보다 뒤, 살림보다 앞
    const low = Math.min(me.y, q.y);
    let roped = false;
    for (const a of acts) {
      if (!roped && a.y >= low) {
        rope(g);
        roped = true;
      }
      a.draw();
    }
    if (!lines) meters(g);
  }
  /** 줄의 색이 곧 신호다: 초록은 당기기, 노랑은 곧 버팀, 빨강은 놔두기 */
  function tone(): string {
    const { mode } = s.goat;
    if (lines) return TONE.tow;
    if (mode === 'chew' || mode === 'stun') return TONE.go;
    return mode === 'tell' ? TONE.warn : mode === 'brace' ? TONE.stop : TONE.tow;
  }
  function rope(g: Ctx) {
    const { goat: q } = s;
    if (s.phase === 'end') return;
    const mouth = mouthOf(q.face, q.mode);
    const towed = q.mode === 'run' || q.mode === 'drift';
    const tug = Math.max(0, 1 - (s.t - s.me.pullAt) / 200);
    const hung = [...CLOTHES.slice(s.saved).map((c) => c.id), ...SPARES.slice(-s.spare || 9)];
    // 머리에 쓴 앞치마와 낙하산이 된 이불은 줄에서 뺀다
    drawRope(
      g,
      hands(),
      { x: q.x + mouth.x, y: q.y + mouth.y },
      {
        hung: hung.filter((c) => !(c === 'quilt' && s.me.air)),
        pull: s.me.air ? 0 : s.pull / CLOTHES[s.saved]!.heave,
        eat: s.eat,
        tone: tone(),
        sag: towed ? 2 : q.mode === 'brace' ? -2 : 14 * (1 - tug),
        now,
        wind: q.mode === 'run' && !calm ? -q.face : 0,
      },
    );
  }
  function goat(g: Ctx) {
    const { goat: q } = s;
    g.save();
    g.translate(q.x, q.y);
    if (!lines && tone() !== TONE.tow) drawMood(g, tone(), now);
    drawGoat(g, {
      mode: lines === OPEN ? 'chew' : q.mode,
      face: q.face,
      age: s.t - q.at,
      now,
      blind: s.saved === CLOTHES.length - 1 && q.mode === 'run',
      won: s.won,
      calm,
    });
    g.restore();
  }
  function hero(g: Ctx, riding: boolean) {
    const { me, goat: q } = s;
    const down = s.t - me.downAt < LAUNDRY.fall && s.phase === 'play';
    const up = lift();
    const tug = Math.max(0, 1 - (s.t - me.pullAt) / 220);
    const towed = q.mode === 'run' && !me.air;
    const at = riding ? { x: q.x - q.face * 4, y: q.y - 34 } : me;
    g.save();
    g.translate(at.x, at.y);
    if (!riding) shadow(g, 0, 0, 13 - up * 0.05);
    g.translate(0, -18 - up);
    if (me.air) {
      g.save();
      g.translate(0, -8);
      g.rotate(calm ? 0 : Math.sin(now / 260) * 0.12);
      drawSail(g, now);
      g.restore();
    }
    g.scale(1.25, 1.25);
    if (down) {
      // 배를 깔고 끌려간다
      g.translate(0, 9);
      g.rotate(me.face * 1.45);
    } else if (towed) g.rotate(-me.face * 0.42);
    else if (me.air) g.rotate(calm ? 0 : Math.sin(now / 170) * 0.25);
    else if (!riding) g.rotate(-me.face * (0.16 + tug * 0.4));
    drawFigure(g, HERO, {
      look: me.face * 0.9,
      step: me.air ? Math.sin(now / 80) : towed ? 0.35 : tug > 0 ? me.face * tug : 0,
      blink: down || tug > 0.3 || now % 3100 < 120,
    });
    // 두 팔을 줄 쪽으로
    g.strokeStyle = '#f7d9b9';
    g.lineWidth = 4.5;
    g.lineCap = 'round';
    for (const k of [-2, 3]) {
      g.beginPath();
      g.moveTo(me.face * 4, k - 3);
      if (me.air) g.lineTo(k > 0 ? 7 : -7, -18);
      else g.lineTo(me.face * (13 - tug * 8), k * 0.4 - 1);
      g.stroke();
    }
    g.translate(0, -22);
    drawWorn(g, s.won ? 4 : s.saved, now);
    if (s.won) {
      g.translate(0, 20);
      drawCloth(g, 'apron', 0.7);
    }
    g.restore();
    if (towed && !calm && now % 90 < 17) fx.cloud(seen({ x: me.x, y: me.y }), 8);
  }
  /** 내 위에는 당긴 만큼, 염소 위에는 먹은 만큼 */
  function meters(g: Ctx) {
    if (s.phase === 'end') return;
    const { me, goat: q } = s;
    const bar = (x: number, y: number, k: number, color: string) => {
      g.fillStyle = 'rgba(43,29,20,0.85)';
      g.beginPath();
      g.roundRect(x - 27, y - 6, 54, 12, 6);
      g.fill();
      if (k < 0.04) return;
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(x - 24.5, y - 3.5, 49 * Math.min(1, k), 7, 3.5);
      g.fill();
    };
    if (!me.air) bar(me.x, me.y + 15, s.pull / CLOTHES[s.saved]!.heave, '#69db7c');
    bar(q.x, q.y - 70, s.eat, s.eat > 0.7 ? '#ff6b6b' : '#ffa94d');
  }
  const mouthAt = (who: Talker): Pt =>
    who === 'her'
      ? above(dallae(), 48)
      : who === 'goat'
        ? above(s.goat, 66)
        : above(s.me, 58 + lift());
  function talk(g: Ctx) {
    const room = { x: 0, y: lines ? 8 : 52, w: view.width, h: view.height - 60 };
    if (lines) {
      const on = lines[line];
      if (!on || lineAt < 0 || now < lineAt) return;
      const at = mouthAt(on[0]);
      drawBubble(g, L(on[1]), at.x, at.y, room);
      return;
    }
    if (!say || now < say.from || now > say.until) return;
    const at = mouthAt(say.who);
    drawBubble(g, say.text, at.x, at.y, room);
  }
  function hud(g: Ctx) {
    // 가로 화면에서는 왼쪽으로 비켜 달래의 말풍선 자리를 낸다
    const mid = tall() ? view.width / 2 : 180;
    g.fillStyle = 'rgba(43,29,20,0.88)';
    g.beginPath();
    g.roundRect(mid - 172, 6, 344, 44, 16);
    g.fill();
    textAt(g, L('me'), mid - 152, 28, 15, '#8ce99a', false);
    textAt(g, L('goat'), mid + 144, 28, 15, '#ffa94d', false);
    // 줄 하나: 왼쪽은 내가 걷은 것, 오른쪽은 염소가 먹은 것
    const all = [...CLOTHES.map((c) => c.id), ...[...SPARES].reverse()];
    const step = 31;
    const x0 = mid - 118;
    g.strokeStyle = '#efe7d4';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x0 - 14, 15);
    g.lineTo(x0 + step * (all.length - 1) + 14, 15);
    g.stroke();
    all.forEach((kind, i) => {
      const mine = i < s.saved;
      const gone = i >= CLOTHES.length + s.spare;
      const x = x0 + i * step;
      if (i === CLOTHES.length - 1 && !mine) {
        g.fillStyle = `rgba(255,212,59,${(calm ? 0.3 : 0.24 + Math.sin(now / 260) * 0.12).toFixed(2)})`;
        g.beginPath();
        g.roundRect(x - 15, 9, 30, 38, 8);
        g.fill();
      }
      g.save();
      g.translate(x, 16);
      g.globalAlpha = gone ? 0.18 : mine ? 0.45 : 1;
      drawCloth(g, kind, 0.74);
      g.restore();
      if (mine) textAt(g, '✓', x, 30, 20, '#69db7c', true);
      if (gone) textAt(g, '✕', x, 30, 18, '#ff8787', true);
    });
    const { mode } = s.goat;
    const go = mode === 'chew' || mode === 'stun';
    const ready = s.t >= s.pup.readyAt;
    controls.draw(g, {
      attack: {
        on: s.t - s.me.downAt > LAUNDRY.fall && mode !== 'brace' && mode !== 'run',
        title: L(go ? 'pull.now' : mode === 'brace' ? 'pull.no' : 'pull'),
        color: go ? '#2b8a3e' : mode === 'brace' ? '#c92a2a' : '#c0582b',
        ...(go && !calm && { beat: 1 + Math.sin(now / 80) * 0.06 }),
      },
      dash: {
        on: ready && mode === 'run' && !s.me.air,
        title: L('pup'),
        left: ready ? 0 : (s.pup.readyAt - s.t) / LAUNDRY.pupRest,
      },
    });
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase: lines ? 'talk' : s.phase,
      line,
      pull: s.pull,
      eat: s.eat,
      bumps: s.bumps,
      ready: s.t >= s.pup.readyAt,
      air: s.me.air,
      me: seen(s.me),
      goat: { ...seen(s.goat), mode: s.goat.mode, age: s.t - s.goat.at },
    }),
  };
}
export const laundryMinigame = defineMinigame<LaundryPlan, LaundryResult>(
  'laundry',
  createLaundryScene,
  { pad: true },
);
