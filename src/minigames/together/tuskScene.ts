/**
 * 엄니 거는 날 ①(M9-76e): 허풍을 칠수록 달래가 그대로 들이받는다.
 * 규칙은 tusk.ts, 그림은 tuskArt.ts. 지시서는 docs/design/jobs/tusk.md
 */
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawBubble } from '../../world/art';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { drawDallae, drawRoom, ladle } from './art';
import { nextAct, rushLong, startTusk, stepTusk, TUSK, type Pt, type TuskEvent } from './tusk';
import { drawBoar, drawLand, drawSeatGuest, drawTusk, drawWay } from './tuskArt';

export interface TuskPlan {
  /** 몇째 대목부터(0~2) */
  from?: number;
}
export interface TuskResult {
  ms: number;
  act: number;
  guests: number;
  hurts: number;
  nears: number;
  bangs: number;
  won: boolean;
}
type Talker = 'her' | 'guest' | 'me';
type Line = readonly [Talker, string];
const OPEN: readonly Line[] = [
  ['her', 'open.1'],
  ['guest', 'open.2'],
  ['guest', 'open.3'],
  ['her', 'open.4'],
  ['her', 'open.5'],
];
const TELL: readonly (readonly Line[])[] = [
  [
    ['guest', 'tell.1.1'],
    ['me', 'tell.1.2'],
    ['her', 'tell.1.3'],
  ],
  [
    ['guest', 'tell.2.1'],
    ['me', 'tell.2.2'],
    ['her', 'tell.2.3'],
    ['her', 'tell.2.4'],
  ],
];
const WON: readonly Line[] = [
  ['her', 'won.1'],
  ['guest', 'won.2'],
  ['her', 'won.3'],
];
const LOST: readonly Line[] = [
  ['her', 'lost.1'],
  ['her', 'lost.2'],
];
const TALL = { w: 340, h: 400 } as const;
const WIDE = { w: 560, h: 300 } as const;
/** 이 줄부터 솥뚜껑을 쓴다 */
const LID = 4;
const LEAVE = 2200;

export function createTuskScene(plan: TuskPlan, ctx: SceneContext<TuskResult>): Scene<TuskResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const controls = new Controls();
  controls.strip = false;
  controls.only = ['attack', 'dash'];
  controls.touch = matchMedia('(pointer: coarse)').matches;
  let view: StageView = { width: 360, height: 640 };
  const s = startTusk(TALL.w, TALL.h, plan.from ?? 0);
  let now = 0;
  let lines: readonly Line[] | null = plan.from ? null : OPEN;
  let line = 0;
  let lineAt = -1;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let joyAt = -1e9;
  let ringAt = -1e9;
  let say: { who: Talker; text: string; from: number; until: number } | null = null;
  let seat = 1;
  /** 손님마다 일어선 때. 0이면 앉아 있다 */
  const left = Array.from({ length: TUSK.guests }, () => 0);
  let cries = 0;
  let done = false;

  const result = (): TuskResult => ({
    ms: Math.round(s.t),
    act: s.act,
    guests: s.guests,
    hurts: s.hurts,
    nears: s.nears,
    bangs: s.bangs,
    won: s.won,
  });
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  const speak = (who: Talker, key: string, ms = 1400, wait = 0) =>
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
    for (const p of [s.me, s.boar, s.boar.from, s.boar.to]) {
      p.x *= kx;
      p.y *= ky;
    }
    [s.w, s.h] = [w, h];
  }
  const frame = () => {
    const top = tall() ? 104 : 58;
    const z = tall()
      ? Math.min(view.width / 356, 1.25)
      : Math.min((view.height - top - 46) / s.h, (view.width - 20) / s.w);
    return { z, x: (view.width - s.w * z) / 2, y: top + 46 * z };
  };
  const seen = (p: Pt): Pt => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };
  const inRoom = (p: Pt): Pt => {
    const f = frame();
    return { x: (p.x - f.x) / f.z, y: (p.y - f.y) / f.z };
  };
  const above = (p: Pt, up: number) => seen({ x: p.x, y: p.y - up });
  /** 문을 가운데 두고 셋씩 */
  const chair = (i: number): Pt => {
    const gap = tall() ? 42 : 66;
    const k = i < 3 ? -1 : 1;
    return { x: s.w / 2 + k * (66 + (i < 3 ? 2 - i : i - 3) * gap), y: 2 };
  };
  const sitting = () => left.flatMap((at, i) => (at ? [] : [i]));

  function hear(e: TuskEvent) {
    switch (e.type) {
      case 'wind':
        fx.ring('roar', 5);
        break;
      case 'turn':
        fx.ring('roar', 9);
        fx.word(above(e.at, 74), L('again'), 26, '#ffd43b', 0);
        break;
      case 'rush':
        fx.ring('dash', -5);
        fx.cloud(seen(e.at), 22);
        break;
      case 'crouch':
        fx.ring('roar', 2);
        speak('her', 'fly', 900);
        break;
      case 'leap':
        fx.ring('throw', 4);
        fx.cloud(seen(e.at), 26);
        break;
      case 'near':
        fx.ring('magic', 4);
        fx.word(above(e.at, 58), L('near'), 30, '#8ce99a', 0);
        joyAt = now;
        break;
      case 'bonk':
        jolt(90, 15);
        fx.ring('thud', -3);
        fx.ring('bell', -6);
        ringAt = now;
        fx.burst(above(e.at, 30), '#ffd43b', 14, 260, 7, true);
        fx.word(above(e.at, 66), L('bonk'), 36, '#ffffff', 0);
        if (s.boar.mode === 'dizzy' && s.bangs < 6) {
          seat = sitting()[0] ?? 1;
          speak('guest', 'now', 1500);
        }
        break;
      case 'slam':
        jolt(110, 20);
        fx.ring('blast', -4);
        fx.wave(seen(e.at), 90, '#fff3bf', 9);
        fx.cloud(seen(e.at), 46);
        fx.word(above(e.at, 70), L('slam'), 38, '#ffffff', 0);
        break;
      case 'tap': {
        const at = above(e.at, 50);
        jolt(50 + e.n * 25, 7 + e.n * 4);
        ringAt = now;
        fx.ring('block', e.n * 4 - 2);
        fx.ring('bell', e.n * 4);
        fx.burst(at, '#ffd43b', 12 + e.n * 5, 300, 7, true);
        fx.wave(at, 50 + e.n * 18, '#ffd43b', 8);
        fx.word(at, L('bang'), 32 + e.n * 8, '#ffd43b', 46);
        joyAt = now;
        if (e.last) speak('her', `deaf${(cries++ % 3) + 1}`, 1300, 300);
        break;
      }
      case 'clank':
        fx.ring('block', -8);
        fx.word(above(e.at, 62), L('clank'), 20, '#ced4da', 0);
        break;
      case 'swing':
        fx.ring('swing', 1);
        break;
      case 'roll':
        fx.ring('dash', 3);
        break;
      case 'hurt': {
        jolt(80, 15);
        fx.ring('hurt');
        fx.burst(above(e.at, 20), '#ff8787', 12, 240, 6);
        fx.word(above(e.at, 56), L('hurt'), 30, '#ff8787', 0);
        // 가장 바깥 손님부터 하품하며 일어선다
        const seats = sitting();
        const who = seats[e.left % 2 ? 0 : seats.length - 1];
        if (who === undefined) break;
        left[who] = now;
        seat = who;
        speak('guest', `yawn${(s.hurts % 3) + 1}`, 1700, 450);
        break;
      }
      case 'act': {
        fx.ring('won', e.n * 2);
        joyAt = now + 400;
        begin(TELL[e.n - 1]!, 1000);
        seat = sitting()[0] ?? 1;
        break;
      }
      case 'over':
        begin(s.won ? WON : LOST, 1100);
        if (!s.won) break;
        joyAt = now + 1200;
        seat = sitting()[0] ?? 1;
        jolt(200, 24);
        fx.ring('won', 5);
        fx.ring('blast', -5);
        fx.burst(above(s.boar, 30), '#ffd43b', 34, 420, 9, true);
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
    for (const e of stepTusk(
      s,
      {
        move: controls.move,
        cursor: controls.touch || !controls.cursor ? null : inRoom(controls.cursor),
        hit: c.attackPressed,
        roll: c.dash,
      },
      dt,
    ))
      hear(e);
  }
  function talkOn(skip: boolean) {
    if (lineAt < 0) lineAt = now + 500;
    if (now < lineAt) return;
    const age = now - lineAt;
    if (age <= 2600 && !(skip && age > 300)) return;
    line++;
    lineAt = now;
    if (line < lines!.length) {
      const [who] = lines![line]!;
      if (who === 'guest') seat = sitting().find((i) => i > seat) ?? sitting()[0] ?? 1;
      if (lines === OPEN && line === LID) {
        fx.ring('bell', -4);
        ringAt = now;
      } else fx.ring('tap');
      return;
    }
    if (s.phase === 'end') {
      done = true;
      ctx.finish(result());
      return;
    }
    if (s.phase === 'tell') {
      nextAct(s);
      // 하나가 돌아와 앉는다
      const back = left.findIndex((v) => v > 0);
      if (back >= 0) left[back] = 0;
    }
    lines = null;
    fx.ring('bell');
  }

  // ── 그리기 ──────────────────────────────────────
  function render(g: Ctx, v: StageView) {
    view = v;
    fit();
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 320);
    g.fillStyle = '#2b1d14';
    g.fillRect(0, 0, v.width, v.height);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    g.save();
    const f = frame();
    g.translate(f.x, f.y);
    g.scale(f.z, f.z);
    inside(g);
    g.restore();
    fx.over(g);
    g.restore();
    talk(g);
    if (!lines) hud(g);
  }
  function inside(g: Ctx) {
    drawRoom(g, s, now, true, true);
    const { boar: b, me } = s;
    const joy = calm ? 0 : Math.max(0, Math.min(1, 1 - (now - joyAt) / 1000));
    for (let i = 0; i < TUSK.guests; i++)
      drawSeatGuest(g, i, chair(i), now, {
        joy: now < joyAt ? 0 : joy,
        bored: left[i] ? Math.min(1, (now - left[i]!) / LEAVE) : 0,
        door: { x: s.w / 2, y: -6 },
        look: Math.max(-1, Math.min(1, (b.x - chair(i).x) / 90)),
      });
    const age = s.t - b.at;
    if (!lines && b.mode === 'wind') {
      const turning = b.close === -1;
      const span = turning ? TUSK.turn : TUSK.wind;
      const sure = turning || age >= TUSK.wind * TUSK.lock;
      drawWay(g, b, b.dir, rushLong(s), TUSK.boar, Math.min(1, age / span), sure);
    }
    if (!lines && b.mode === 'rush') drawWay(g, b, b.dir, rushLong(s), TUSK.boar, 0, true);
    if (!lines && b.mode === 'air')
      drawLand(g, b.to, TUSK.slam, age / TUSK.air, age >= TUSK.air * TUSK.airLock);
    const acts = [
      { y: me.y, draw: () => hero(g) },
      { y: b.mode === 'air' ? 1e4 : b.y, draw: () => boar(g, age) },
    ].sort((p, r) => p.y - r.y);
    for (const a of acts) a.draw();
  }
  function boar(g: Ctx, age: number) {
    const { boar: b } = s;
    g.save();
    g.translate(b.x, b.y);
    if (lines === OPEN && line < LID) {
      drawDallae(g, now, { face: b.x < s.me.x ? 1 : -1, moving: false, ready: false, hit: 1 });
      for (const k of [-1, 1]) drawTusk(g, 25 + k * 6, -34, k, 0.8);
    } else {
      const air = b.mode === 'air' ? Math.min(1, age / TUSK.air) : 0;
      drawBoar(g, {
        mode: lines && b.mode !== 'flat' ? 'stroll' : b.mode,
        face: b.face,
        age,
        now,
        lift: air ? Math.sin(air * Math.PI) * 120 + 2 : 0,
        ring: Math.max(0, 1 - (now - ringAt) / 420),
        taps: b.taps,
        of: TUSK.taps,
        left: Math.max(0, 1 - age / TUSK.dizzy),
        calm,
      });
    }
    g.restore();
  }
  function hero(g: Ctx) {
    const { me } = s;
    const down = s.t - me.downAt < TUSK.fall;
    const roll = Math.min(1, (s.t - me.rollAt) / TUSK.roll);
    const swat = Math.min(1, (s.t - me.swingAt) / 200);
    // 막 일어나 안 받히는 동안은 깜박인다
    if (!down && s.t - me.downAt < TUSK.safe && Math.sin(now / 45) < -0.3) return;
    g.save();
    g.translate(me.x, me.y);
    shadow(g, 0, 0, 13);
    g.save();
    g.translate(0, -18);
    g.scale(1.25, 1.25);
    if (down) g.rotate(-me.face * 1.4);
    else if (roll < 1) g.rotate(me.rollDir.x < 0 ? -roll * 6.28 : roll * 6.28);
    drawFigure(g, HERO, {
      look: me.face * 0.9,
      step: me.moving ? Math.sin(now / 70) : 0,
      blink: down || now % 3100 < 120,
    });
    g.translate(me.face * 10, 2);
    g.scale(0.85, 0.85);
    ladle(g, me.face * (swat < 1 ? -1.4 + swat * 3.4 : 0.4));
    g.restore();
    if (swat < 1) {
      g.strokeStyle = `rgba(255,255,255,${((1 - swat) * 0.95).toFixed(3)})`;
      g.lineWidth = 11 * (1 - swat) + 2;
      g.lineCap = 'round';
      const a = -Math.PI * 0.9 + swat * 2.4;
      g.beginPath();
      g.arc(0, -18, 48, me.face > 0 ? a : Math.PI - a - 1.5, me.face > 0 ? a + 1.5 : Math.PI - a);
      g.stroke();
    }
    g.restore();
  }
  const mouth = (who: Talker): Pt =>
    who === 'her'
      ? above(s.boar, lines === OPEN && line < LID ? 62 : s.boar.mode === 'flat' ? 66 : 84)
      : who === 'me'
        ? above(s.me, 58)
        : above(chair(seat), 30);
  function talk(g: Ctx) {
    const room = { x: 0, y: lines ? 8 : 48, w: view.width, h: view.height - 60 };
    if (lines) {
      const on = lines[line];
      if (!on || lineAt < 0 || now < lineAt) return;
      const at = mouth(on[0]);
      drawBubble(g, L(on[1]), at.x, at.y, room);
      return;
    }
    if (!say || now < say.from || now > say.until) return;
    const at = mouth(say.who);
    drawBubble(g, say.text, at.x, at.y, room);
  }
  function hud(g: Ctx) {
    const mid = view.width / 2;
    g.fillStyle = 'rgba(43,29,20,0.88)';
    g.beginPath();
    g.roundRect(mid - 170, 7, 340, 38, 15);
    g.fill();
    textAt(
      g,
      L('guests', { n: s.guests }),
      mid - 126,
      26,
      15,
      s.guests < 3 ? '#ff8787' : '#ffffff',
      false,
    );
    textAt(g, L('cheer'), mid - 62, 26, 15, '#ffe066', false);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath();
    g.roundRect(mid - 40, 18, 140, 16, 8);
    g.fill();
    const k = s.cheer / 100;
    if (k > 0.03) {
      g.fillStyle = k > 0.75 ? '#ffd43b' : '#f08c1a';
      g.beginPath();
      g.roundRect(mid - 40, 18, 140 * k, 16, 8);
      g.fill();
    }
    textAt(g, L('act', { n: s.act + 1, of: TUSK.acts }), mid + 134, 26, 15, '#ffffff', false);
    controls.draw(g, {
      attack: {
        on: s.t - s.me.downAt > TUSK.fall,
        title: L(s.boar.mode === 'dizzy' ? 'hit.now' : 'hit'),
        ...(s.boar.mode === 'dizzy' && !calm && { beat: 1 + Math.sin(now / 90) * 0.05 }),
      },
      dash: { on: s.t - s.me.rollAt > TUSK.rollRest, title: L('roll') },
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
      cheer: s.cheer,
      t: s.t,
      me: seen(s.me),
      boar: {
        ...seen(s.boar),
        mode: s.boar.mode,
        dir: s.boar.dir,
        age: s.t - s.boar.at,
        to: seen(s.boar.to),
      },
      mid: seen({ x: s.w / 2, y: s.h / 2 }),
    }),
  };
}
export const tuskMinigame = defineMinigame<TuskPlan, TuskResult>('tusk', createTuskScene, {
  pad: true,
});
