/**
 * 달래와 씨름꾼 쫓아내기(M9-76a): 날리면 달래가 국자로 깡! 받아친다.
 * 규칙은 brawl.ts, 그림은 art.ts. 지시서는 docs/design/jobs/brawl.md
 */
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { drawDallae, drawFoe, drawGuests, drawHearts, drawLine, drawRoom, drawRush } from './art';
import { BRAWL, doorOf, startBrawl, stepBrawl, WAVES, type Brawl, type BrawlEvent } from './brawl';

export interface BrawlPlan {
  seed: string;
  /** 몇째 차례부터(0~2) */
  from: number;
}
export interface BrawlResult {
  ms: number;
  /** 한 번에 가장 많이 주고받은 수 */
  best: number;
  falls: number;
  soups: number;
  won: boolean;
}
type Talker = 'foe' | 'dallae' | 'me';
const OPEN: readonly (readonly [Talker, string])[] = [
  ['foe', 'open.1'],
  ['dallae', 'open.2'],
  ['dallae', 'open.3'],
];
const CLOSE: readonly (readonly [Talker, string])[] = [
  ['dallae', 'close.1'],
  ['dallae', 'close.2'],
  ['dallae', 'close.3'],
  ['me', 'close.4'],
];
const TALL = { w: 340, h: 400 } as const;
const WIDE = { w: 560, h: 300 } as const;

export function createBrawlScene(
  plan: BrawlPlan,
  ctx: SceneContext<BrawlResult>,
): Scene<BrawlResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const rng = createRng(plan.seed, 'brawl');
  const controls = new Controls();
  controls.strip = false;
  controls.only = ['attack', 'dash'];
  let view: StageView = { width: 360, height: 640 };
  let s: Brawl = startBrawl(TALL.w, TALL.h, plan.from);
  let now = 0;
  let phase: 'open' | 'play' | 'close' = plan.from ? 'play' : 'open';
  let line = 0;
  let lineAt = -1;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let joyAt = -1e9;
  let hole = false;
  let say: { who: Talker; text: string; from: number; until: number } | null = null;
  let soupAt = -1e9;
  let calls = 0;
  let done = false;
  let won = false;

  const result = (): BrawlResult => ({
    ms: Math.round(s.t),
    best: s.best,
    falls: s.falls,
    soups: s.soups,
    won,
  });
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  /** wait: 큰 글자를 가리지 않게 조금 뒤에 말한다 */
  const speak = (who: Talker, key: string, ms = 1300, wait = 0) =>
    (say = { who, text: L(`say.${key}`), from: now + wait, until: now + wait + ms });

  // ── 자리 ──────────────────────────────────────
  const tall = () => view.height > view.width;
  /** 화면을 돌리면 방의 모양도 바뀐다. 있던 자리는 비율대로 */
  function fit() {
    const { w, h } = tall() ? TALL : WIDE;
    if (s.w === w) return;
    const [kx, ky] = [w / s.w, h / s.h];
    for (const p of [s.me, s.dallae, ...s.foes]) {
      p.x *= kx;
      if (p.y > 0) p.y *= ky;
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
  const seen = (p: Point): Point => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };
  const inRoom = (p: Point): Point => {
    const f = frame();
    return { x: (p.x - f.x) / f.z, y: (p.y - f.y) / f.z };
  };
  const above = (p: Point, up: number) => seen({ x: p.x, y: p.y - up });

  function hear(e: BrawlEvent) {
    switch (e.type) {
      case 'swing':
        fx.ring('swing', 1);
        break;
      case 'tap': {
        const at = above(e.at, 26);
        fx.ring('hit', e.n * 2);
        frozen = Math.max(frozen, now + 35);
        fx.burst(at, '#fff3bf', 7, 170, 5, true);
        break;
      }
      case 'dizzy':
        fx.ring('great', e.by === 'wall' ? 0 : 4);
        fx.word(above(e.at, 70), L('dizzy'), 26, '#ffd43b', 20);
        speak('dallae', `call${(calls++ % 4) + 1}`, 2200);
        break;
      case 'send': {
        const at = above(e.at, 26);
        jolt(70 + e.n * 12, 9 + e.n * 2);
        fx.ring('heavy', e.n * 2);
        fx.burst(at, '#ffffff', 12, 260, 7, true);
        fx.wave(at, 60, '#ffffff', 8);
        if (e.n > 1) fx.word(at, `${e.n}!`, 34 + e.n * 4, '#ffffff', 50);
        break;
      }
      case 'clang': {
        const at = above(e.at, 26);
        jolt(110 + e.n * 15, 14 + e.n * 3);
        fx.ring('block', e.n * 3);
        fx.ring('bell', e.n * 3);
        fx.burst(at, '#ffd43b', 18 + e.n * 4, 320, 8, true);
        fx.wave(at, 80 + e.n * 14, '#ffd43b', 10);
        fx.word(at, L('clang'), 40 + e.n * 6, '#ffd43b', 56);
        if (!e.last) speak('dallae', e.n === 1 ? 'heavy' : `rally${Math.min(3, e.n)}`, 1100, 450);
        joyAt = now;
        break;
      }
      case 'near':
        fx.ring('magic', 5);
        break;
      case 'bonk':
        jolt(60, 11);
        fx.ring('thud', -2);
        fx.cloud(seen(e.at), 26);
        fx.word(above(e.at, 40), L('bonk'), 28, '#ffffff', 10);
        break;
      case 'miss':
        jolt(60, 10);
        fx.ring('thud', -5);
        fx.word(above(e.at, 40), L('miss'), 28, '#ffffff', 16);
        speak('dallae', 'miss', 1600);
        break;
      case 'out': {
        const at = seen(e.at);
        joyAt = now + 500;
        fx.ring('won', s.wave * 2);
        fx.burst(at, '#fff3bf', 20, 300, 8);
        fx.word(at, L('out'), 36, '#ffffff', -46);
        if (e.who === 'big') {
          hole = true;
          jolt(240, 26);
          fx.ring('blast', -4);
          fx.burst(at, '#b98a57', 34, 420, 10);
        } else speak('dallae', s.wave ? 'again' : 'first', 1700);
        break;
      }
      case 'stuck':
        jolt(150, 18);
        fx.ring('thud', -7);
        fx.word(seen({ x: e.at.x, y: 60 }), L('stuck'), 40, '#ffd43b', 0);
        speak('dallae', 'stuck', 2000, 700);
        break;
      case 'flee':
        fx.ring('hurt', 5);
        fx.word(above(e.at, 74), L('bro'), 26, '#ffffff', 0);
        break;
      case 'push': {
        const at = seen({ x: e.at.x + (e.by === 'me' ? 52 : -52), y: e.at.y });
        shake = { at: now, k: 6 + e.n * 0.7 };
        fx.ring(e.by === 'me' ? 'heavy' : 'block', e.n);
        fx.burst(at, e.by === 'me' ? '#ffffff' : '#ffd43b', 10, 220, 6, true);
        fx.word(
          at,
          L(e.by === 'me' ? 'one' : 'two'),
          26 + e.n,
          e.by === 'me' ? '#fff' : '#ffd43b',
          -44,
        );
        joyAt = now;
        break;
      }
      case 'wind':
        fx.ring('roar', 4);
        break;
      case 'charge':
        fx.ring('dash', -5);
        break;
      case 'hurt':
        shake = { at: now, k: 12 };
        fx.ring('hurt');
        break;
      case 'soup':
        soupAt = now;
        fx.ring('eat', 2);
        speak('dallae', 'soup', 1900);
        break;
      case 'roll':
        fx.ring('dash', 3);
        break;
      case 'enter':
        fx.ring('knock', e.who === 'big' ? -8 : -2);
        break;
      case 'over':
        won = true;
        phase = 'close';
        line = 0;
        lineAt = now + 1500;
        say = null;
    }
  }
  function lessons() {
    const at = (mode: string) => s.foes.find((f) => f.mode === mode);
    const walk = at('walk');
    if (walk && s.t > 900) ctx.teach?.('tap');
    const dizzy = at('dizzy');
    if (dizzy && s.t - dizzy.at > 380) ctx.teach?.('send');
    if (at('wind')) ctx.teach?.('belly');
    const back = at('back');
    if (back && s.slow) ctx.teach?.('rally');
    if (at('stuck')) ctx.teach?.('stuck');
  }

  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    fit();
    controls.place(view.width, view.height);
    controls.stickless = phase !== 'play';
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    if (now < frozen) return;
    const c = controls.take();
    if (phase !== 'play') return talkOn(c.attackPressed || c.dash || controls.started);
    lessons();
    const evs = stepBrawl(
      s,
      {
        move: controls.move,
        cursor: controls.touch || !controls.cursor ? null : inRoom(controls.cursor),
        hit: c.attackPressed,
        roll: c.dash,
      },
      dt,
      rng,
    );
    for (const e of evs) hear(e);
  }
  function talkOn(skip: boolean) {
    const lines = phase === 'open' ? OPEN : CLOSE;
    if (lineAt < 0) lineAt = now + 500;
    if (now < lineAt) return;
    const age = now - lineAt;
    if (age > 2600 || (skip && age > 300)) {
      line++;
      lineAt = now;
      if (line >= lines.length) {
        if (phase === 'close') {
          done = true;
          ctx.finish(result());
          return;
        }
        phase = 'play';
        fx.ring('bell');
        return;
      }
      if (phase === 'open' && line === 1) {
        // 온 주막이 조용해진다
        lineAt = now + 900;
        fx.ring('snap', -6);
      } else fx.ring('tap');
    }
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
    if (s.slow) {
      g.fillStyle = 'rgba(30,20,60,0.2)';
      g.fillRect(0, 0, v.width, v.height);
    }
    talk(g);
    if (phase === 'play') hud(g);
  }
  function put(g: Ctx, p: Point, draw: () => void) {
    g.save();
    g.translate(p.x, p.y);
    draw();
    g.restore();
  }
  function inside(g: Ctx) {
    drawRoom(g, s, now, hole);
    const wind = s.foes.find((f) => f.mode === 'wind');
    if (wind) drawRush(g, wind, Math.min(1, (s.t - wind.at) / BRAWL.wind));
    if (s.line) {
      const foe = s.foes.find((f) => f.id === s.line!.id);
      const { to, dir } = s.line;
      if (foe) {
        const end =
          to === 'dallae'
            ? { x: s.dallae.x, y: s.dallae.y - 18 }
            : to === 'door'
              ? doorOf(s)
              : { x: foe.x + Math.cos(dir) * 110, y: foe.y + Math.sin(dir) * 110 };
        drawLine(g, { x: foe.x, y: foe.y - foe.r }, end, to !== 'wall', now);
      }
    }
    const acts: { y: number; draw: () => void }[] = [
      { y: s.me.y, draw: () => hero(g) },
      {
        y: s.dallae.y,
        draw: () =>
          put(g, s.dallae, () =>
            drawDallae(g, now, {
              face: s.dallae.face,
              moving: s.dallae.moving && phase === 'play',
              ready: s.dallae.ready && phase === 'play',
              hit: Math.min(1, (s.t - s.dallae.hitAt) / 260),
            }),
          ),
      },
      ...s.foes
        .filter((f) => f.mode !== 'out')
        .map((f) => ({
          y: f.mode === 'stuck' ? -100 : f.y,
          draw: () => put(g, f, () => drawFoe(g, f, s, now, calm)),
        })),
    ];
    if (phase === 'open') {
      // 문 앞에 버티고 선 셋
      const crew = [
        { who: 'middle', r: 24, x: -52, y: 92 },
        { who: 'small', r: 20, x: 50, y: 88 },
        { who: 'big', r: 31, x: 0, y: 112 },
      ] as const;
      for (const [i, c] of crew.entries())
        acts.push({
          y: c.y,
          draw: () =>
            put(g, { x: s.w / 2 + c.x, y: c.y }, () =>
              drawFoe(
                g,
                {
                  ...c,
                  id: i,
                  mode: 'walk',
                  at: s.t,
                  taps: 0,
                  hurtAt: -1e9,
                  left: 0,
                  passes: 0,
                  vx: 0,
                  vy: 0,
                  to: 'wall',
                  dir: 0,
                  coolUntil: 0,
                  spin: 0,
                  face: -1,
                },
                s,
                now,
                calm,
              ),
            ),
        });
    }
    acts.sort((a, b) => a.y - b.y);
    for (const a of acts) a.draw();
    drawGuests(g, s, now, calm ? 0 : Math.max(0, Math.min(1, 1 - (now - joyAt) / 900)));
  }
  function hero(g: Ctx) {
    const { me } = s;
    const down = s.t - me.downAt < BRAWL.fall;
    const roll = Math.min(1, (s.t - me.rollAt) / BRAWL.roll);
    const swat = Math.min(1, (s.t - me.swingAt) / 200);
    put(g, me, () => {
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
      g.restore();
      if (swat < 1) {
        g.strokeStyle = `rgba(255,255,255,${((1 - swat) * 0.95).toFixed(3)})`;
        g.lineWidth = 11 * (1 - swat) + 2;
        g.lineCap = 'round';
        const a = -Math.PI * 0.9 + swat * 2.4;
        g.beginPath();
        g.arc(0, -18, 46, me.face > 0 ? a : Math.PI - a - 1.5, me.face > 0 ? a + 1.5 : Math.PI - a);
        g.stroke();
      }
      if (now - soupAt < 1200) {
        g.font = '26px system-ui, sans-serif';
        g.textAlign = 'center';
        g.fillText('🍲', 0, -58);
      }
    });
    // 되돌아오는 놈을 칠 때
    if (s.slow) {
      const k = 0.5 + Math.sin(now / 60) * 0.5;
      g.strokeStyle = `rgba(255,212,59,${(0.6 + k * 0.4).toFixed(3)})`;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(me.x, me.y - 16, 40 + k * 8, 0, Math.PI * 2);
      g.stroke();
    }
  }
  const mouth = (who: Talker): Point =>
    who === 'dallae'
      ? above(s.dallae, 62)
      : who === 'me'
        ? above(s.me, 58)
        : seen({ x: s.w / 2, y: 34 });
  function talk(g: Ctx) {
    const room = { x: 0, y: phase === 'play' ? 46 : 8, w: view.width, h: view.height - 60 };
    if (phase !== 'play') {
      const now_ = (phase === 'open' ? OPEN : CLOSE)[line];
      if (!now_ || lineAt < 0 || now < lineAt) {
        if (phase === 'open' && line === 1 && now >= 0)
          textAt(g, L('hush'), view.width / 2, view.height * 0.5, 34, '#ffffff', true);
        return;
      }
      const at = mouth(now_[0]);
      drawBubble(g, L(now_[1]), at.x, at.y, room);
      return;
    }
    if (!say || now < say.from || now > say.until) return;
    const at = mouth(say.who);
    drawBubble(g, say.text, at.x, at.y, room);
  }
  function hud(g: Ctx) {
    const mid = view.width / 2;
    g.fillStyle = 'rgba(43,29,20,0.85)';
    g.beginPath();
    g.roundRect(mid - 168, 7, 336, 36, 15);
    g.fill();
    drawHearts(g, mid - 148, 26, s.me.hearts);
    const left = s.foes.filter((f) => f.mode !== 'out').length;
    textAt(g, L('left', { n: left }), mid - 32, 26, 15, '#ffffff', false);
    const plug = s.foes.find((f) => f.mode === 'stuck');
    const big = s.foes.find((f) => f.mode !== 'out' && f.passes + f.left > 0 && f.who !== 'small');
    const text = plug
      ? L('push', { n: s.pushes, of: BRAWL.stuck * 2 })
      : big
        ? big.left
          ? L('rally', { n: big.left })
          : L('last')
        : L('turn', { n: s.wave + 1, of: WAVES.length });
    textAt(g, text, mid + 92, 26, 15, '#ffe066', false);
    const ball = s.foes.some((f) => f.mode === 'back');
    const hit = ball ? L('bat') : s.line ? L('send') : L('hit');
    controls.draw(g, {
      attack: { on: s.t - s.me.downAt > BRAWL.fall, title: hit },
      dash: { on: s.t - s.me.rollAt > BRAWL.rollRest, title: L('roll') },
    });
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase,
      t: s.t,
      wave: s.wave,
      slow: s.slow,
      line: s.line,
      hearts: s.me.hearts,
      me: { ...seen(s.me) },
      dallae: { ...seen(s.dallae) },
      door: seen(doorOf(s)),
      foes: s.foes.map((f) => ({ ...seen(f), who: f.who, mode: f.mode, left: f.left })),
      pushes: s.pushes,
    }),
  };
}
export const brawlMinigame = defineMinigame<BrawlPlan, BrawlResult>('brawl', createBrawlScene, {
  pad: true,
});
