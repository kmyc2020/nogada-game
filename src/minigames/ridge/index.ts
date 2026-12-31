/**
 * 눈보라 능선(M9-64 가 첫 판): 눈덩이에 올라타 굴리며 붙이고 키우고, 울타리를 뚫고, 꼭대기의 눈거인을 빼앗아 붙인다.
 * 규칙은 ball.ts·giant.ts, 그림은 art.ts. 지시서는 docs/design/jobs/ridge.md
 */
import { setOverPlace } from '../../audio/cue';
import type { Pup } from '../../core/duelMate';
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createStamps } from '../horde/art';
import { createFx } from '../horde/fx';
import { edgeOf } from '../wild/frame';
import {
  drawBall,
  drawFlakes,
  drawFoe,
  drawFoeWarn,
  drawGate,
  drawGiant,
  drawGiantWarn,
  drawGround,
  drawLoose,
  drawMixed,
  drawSize,
  drawSky,
  drawWindSign,
  stackOf,
} from './art';
import {
  blowing,
  edgeAt,
  FALL_MS,
  KICK,
  KINDS,
  ROOMS,
  startRidge,
  stepRidge,
  warning,
  type RidgeEvent,
  type RidgeRoom,
} from './ball';
import { needOf, PIECES, type PieceId } from './giant';

export interface RidgePlan {
  /** 몇째 방부터 */
  from: RidgeRoom;
  seed: string;
  /** 곁에서 뛰는 강아지의 모습 */
  pup?: Pup;
}
export interface RidgeResult {
  ms: number;
  falls: number;
  /** 붙인 것 */
  eaten: number;
  /** 가장 컸을 때의 반지름 */
  best: number;
  won: boolean;
  /** 이번에 넘은 방의 수 */
  passed: number;
}
type Phase = 'roll' | 'through' | 'end';
const THROUGH_MS = 1300;
const END = { burst: 700, stack: 1000, stacked: 3000, done: 8200 } as const;

export function createRidgeScene(
  plan: RidgePlan,
  ctx: SceneContext<RidgeResult>,
): Scene<RidgeResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const st = createStamps(2);
  const rng = createRng(plan.seed, 'ridge');
  const controls = new Controls();
  controls.strip = false;
  controls.only = ['dash'];
  let s = startRidge(plan.from, rng);
  let now = 0;
  let phase: Phase = 'roll';
  let since = 0;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let done = false;
  let total = 0;
  let eaten = 0;
  let best = 0;
  let won = false;
  let view: StageView = { width: 360, height: 640 };
  let trail: (Point & { r: number })[] = [];
  let cam = { x: s.x, y: s.y, z: 0.98 };
  let pup = { x: s.x + 40, y: s.y + 20, face: 1, moving: false };
  let look = 0;
  let steering = false;
  let wasReady = false;
  let say: { text: string; until: number; who: 'me' | 'head' | 'giant' } | null = null;
  let tip: { text: string; until: number } | null = null;
  let chatAt = 0;
  let chat = 0;
  let burst = false;
  const told = new Set<string>();

  const enter = (next: Phase) => {
    phase = next;
    since = now;
  };
  const speak = (key: string, ms = 1800, who: 'me' | 'head' | 'giant' = 'me') =>
    (say = { text: L(`say.${key}`), until: now + ms, who });
  const once = (key: string, run: () => void) => {
    if (told.has(key)) return;
    told.add(key);
    run();
  };
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  const hold = (piece: PieceId) => s.stuck.some((k) => k.what === piece);
  const result = (): RidgeResult => ({
    ms: Math.round(total + s.t),
    falls: s.falls,
    eaten: eaten + s.eaten,
    best: Math.round(Math.max(best, s.best)),
    won,
    passed: s.room - plan.from + (s.over ? 1 : 0),
  });
  const finish = () => {
    if (done) return;
    done = true;
    setOverPlace(null);
    ctx.finish(result());
  };
  /** 화면의 자리 */
  const seen = (p: Point) => ({
    x: view.width / 2 + (p.x - cam.x) * cam.z,
    y: view.height * MID + (p.y - cam.y) * cam.z,
  });
  /** 나는 화면의 이만큼 아래에 */
  const MID = 0.5;

  let parked: Point | null = null;
  function steer(input: InputFrame): Point {
    const keys = input.pad?.keys;
    const key = {
      x: (keys?.has('right') ? 1 : 0) - (keys?.has('left') ? 1 : 0),
      y: (keys?.has('down') ? 1 : 0) - (keys?.has('up') ? 1 : 0),
    };
    const at = input.pad?.cursor ?? null;
    if (key.x || key.y) {
      parked = at ? { ...at } : { x: -999, y: 0 };
      return key;
    }
    if (controls.touch) return { ...controls.move };
    if (!at || (parked && Math.hypot(at.x - parked.x, at.y - parked.y) < 24)) return { x: 0, y: 0 };
    parked = null;
    const me = seen({ x: s.x, y: s.y - s.r * 0.45 });
    const [dx, dy] = [at.x - me.x, at.y - me.y];
    const d = Math.hypot(dx, dy);
    // 덩이 위에 마우스를 두면 선다
    const k = Math.min(1, Math.max(0, (d - 14) / 60)) / Math.max(1, d);
    return { x: dx * k, y: dy * k };
  }

  function hear(e: RidgeEvent) {
    const me = { x: s.x, y: s.y - s.r };
    switch (e.type) {
      case 'stick': {
        const piece = e.what in PIECES;
        if (piece) {
          jolt(110, 13);
          fx.ring('great', { head: 0, chest: 3, legs: 6 }[e.what as PieceId]);
          fx.ring('thud', -4);
          fx.burst(e.at, '#ffffff', 22, 260, 8);
          fx.word(me, L(`got.${e.what}`), 38, '#ffd43b', 60);
          say = tip = null;
          chatAt = now + 900;
        } else {
          const { size } = KINDS[e.what as keyof typeof KINDS];
          fx.note(Math.min(19, Math.round((s.r - 24) / 5)));
          fx.burst(e.at, '#ffffff', size > 20 ? 12 : 5, size > 20 ? 200 : 120, size > 20 ? 7 : 4);
          if (size > 20) {
            jolt(60, 8);
            fx.ring('thud', 2);
            fx.word(me, L(`got.${e.what}`), 30, '#ffffff', 40);
          }
        }
        break;
      }
      case 'small':
        jolt(50, 9);
        fx.ring('thud', 5);
        fx.word({ x: s.x, y: s.y - s.r }, L('small'), 27, '#ff8787', 44);
        once('small', () => (tip = { text: L('tip.small'), until: now + 3200 }));
        break;
      case 'chip':
        jolt(70, 13);
        fx.ring('hurt');
        fx.ring('crack', -2);
        fx.burst({ x: s.x, y: s.y - s.r * 0.4 }, '#ffffff', 16, 240, 7);
        fx.word(me, L('chip'), 28, '#ff8787', 40);
        break;
      case 'land':
        shake = { at: now, k: 6 };
        fx.ring('heavy', -2);
        fx.wave(e.at, 58, '#ffffff');
        break;
      case 'kick':
        fx.ring('dash', 3);
        fx.burst({ x: s.x, y: s.y + s.r * 0.4 }, '#ffffff', 10, 190, 6);
        break;
      case 'fall':
        fx.ring('dash', -8);
        speak(`fall${Math.min(3, s.falls)}`, 1100);
        once('fall', () => (tip = { text: L('tip.fall'), until: now + 3600 }));
        trail = [];
        break;
      case 'back':
        fx.ring('good', 2);
        fx.burst({ x: s.x, y: s.y }, '#ffffff', 14, 190, 7);
        say = null;
        break;
      case 'warn':
        fx.ring('swing', -9);
        ctx.teach?.('wind');
        break;
      case 'gust':
        fx.ring('roar', -4);
        fx.ring('swing', -5);
        break;
      case 'smash':
        jolt(130, 18);
        fx.ring('blast', -2);
        fx.ring('crack');
        fx.burst({ x: ROOMS[s.room].w / 2, y: -20 }, '#8a5a34', 26, 360, 10);
        fx.word(me, L('smash'), 44, '#ffd43b', 50);
        say = tip = null;
        enter('through');
        break;
      case 'pop': {
        jolt(120, 17);
        fx.ring('blast', -4);
        fx.burst(e.at, '#ffffff', 26, 330, 10);
        fx.word({ x: e.at.x, y: e.at.y - 90 }, L(`pop.${e.piece}`), 40, '#ffffff', 20);
        tip = { text: L('tip.pop'), until: now + 3000 };
        break;
      }
      case 'regain':
        fx.ring('no');
        fx.ring('thud', -5);
        fx.word({ x: e.at.x, y: e.at.y - 100 }, L('regain'), 30, '#ff8787', 20);
        break;
      case 'pelt':
        fx.ring('thud', 3);
        fx.burst(e.at, '#ffffff', 10, 170, 6);
        fx.word(me, L('pelt'), 22, '#e7f5ff', 34);
        break;
      case 'throw':
        fx.ring('throw', -4);
        break;
      case 'won':
        jolt(260, 20);
        fx.ring('won');
        say = tip = null;
        won = true;
        enter('end');
    }
  }

  function chatter() {
    if (now < chatAt || (say && now < say.until)) return;
    const b = s.giant;
    if (!b) return;
    if (hold('head')) {
      const lines = b.on.length === 1 ? 'near' : 'stuck';
      speak(`${lines}${(chat++ % (lines === 'near' ? 3 : 6)) + 1}`, 2000, 'head');
      chatAt = now + 4600;
    } else if (b.on[0] === 'head' && s.t > 1200) {
      once('hello', () => speak('hello', 2400, 'giant'));
      chatAt = now + 9000;
    }
  }

  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    controls.place(view.width, view.height);
    controls.stickless = phase !== 'roll';
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    const c = controls.take();
    const kick = c.dash || (c.attackPressed && !controls.touch);
    if (now < frozen) return;
    if (phase === 'end') return ending(kick);
    if (phase === 'through') {
      s.y -= dt * 0.26;
      if (now - since > THROUGH_MS) next();
      return;
    }
    ctx.teach?.('roll');
    if (s.room < 2 && s.r > 42) ctx.teach?.('gate');
    if (s.room === 2) ctx.teach?.('giant');
    const way = steer(input);
    steering = Math.hypot(way.x, way.y) > 0.15;
    look += (Math.max(-1, Math.min(1, s.vx / 150)) - look) * 0.12;
    for (const e of stepRidge(s, { ...way, kick }, dt, rng)) hear(e);
    if (s.fallUntil === 0 && Math.hypot(s.vx, s.vy) > 30) {
      const last = trail.at(-1);
      if (!last || Math.hypot(last.x - s.x, last.y - s.y) > 9)
        trail.push({ x: s.x, y: s.y + s.r * 0.3, r: s.r });
      if (trail.length > 150) trail.shift();
    }
    const need = target();
    const ready = need > 0 && s.r >= need;
    if (ready && !wasReady) {
      fx.ring('great', 4);
      tip = { text: L(s.giant ? 'tip.ram' : 'tip.gate'), until: now + 3000 };
    }
    wasReady = ready;
    chatter();
    heel(dt);
    follow(dt);
  }
  const target = () => (s.giant ? needOf(s.giant) : ROOMS[s.room].gate);

  function next() {
    total += s.t;
    eaten += s.eaten;
    best = Math.max(best, s.best);
    s = startRidge((s.room + 1) as RidgeRoom, rng, s.falls);
    trail = [];
    fx.clear();
    wasReady = false;
    pup = { x: s.x + 40, y: s.y + 20, face: 1, moving: false };
    cam = { x: s.x, y: s.y, z: 0.98 };
    fx.ring('good');
    enter('roll');
  }
  /** 강아지는 옆에서 따라 뛴다. 덩이에 안 깔리게 */
  function heel(dt: number) {
    const v = Math.hypot(s.vx, s.vy);
    const back = v > 20 ? { x: -s.vx / v, y: -s.vy / v } : { x: 0.8, y: 0.6 };
    const { out } = edgeAt(s.room, s);
    const goal = {
      x: s.x + back.x * (s.r + 34) - out.x * 16,
      y: s.y + back.y * (s.r + 34) - out.y * 16,
    };
    const [dx, dy] = [goal.x - pup.x, goal.y - pup.y];
    const d = Math.hypot(dx, dy);
    pup.moving = d > 10;
    if (!pup.moving) return;
    const k = Math.min(1, (dt / 1000) * 5);
    pup.x += dx * k;
    pup.y += dy * k;
    if (Math.abs(dx) > 4) pup.face = Math.sign(dx);
  }
  function follow(dt: number) {
    const wide = view.width > 520;
    // 커질수록 세상이 멀어진다
    const z = (0.98 - Math.min(1, Math.max(0, (s.r - 26) / 80)) * 0.34) * (wide ? 0.84 : 1);
    const k = Math.min(1, dt / 260);
    const mine = s.fallUntil > 0 ? s.fellAt : s;
    // 거인과 맞설 때는 둘의 사이를 본다
    const b = s.giant?.on.length ? s.giant : null;
    const lean = b ? 0.34 : 0;
    const goal = {
      x: mine.x + (b ? (b.x - mine.x) * lean : s.vx * 0.22),
      y: mine.y - s.r * 0.4 + (b ? (b.y - 40 - mine.y) * lean - 70 : s.vy * 0.22),
    };
    cam.x += (goal.x - cam.x) * k;
    cam.y += (goal.y - cam.y) * k;
    cam.z += ((s.giant ? Math.min(z, 0.74 * (wide ? 0.9 : 1)) : z) - cam.z) * k * 0.6;
  }
  function ending(skip: boolean) {
    const age = now - since;
    // 가까이 들여다본다
    cam.x += (s.x - cam.x) * 0.05;
    cam.y += (s.y - 80 - cam.y) * 0.05;
    cam.z += ((view.width > 520 ? 1.15 : 1.3) - cam.z) * 0.03;
    if (age > END.burst && !burst) {
      burst = true;
      s.stuck = [];
      shake = { at: now, k: 18 };
      fx.ring('blast', -5);
      fx.burst({ x: s.x, y: s.y - 40 }, '#ffffff', 40, 420, 12);
    }
    for (const [i, when] of [1500, 2150, 2800].entries())
      if (age > when) once(`stack${i}`, () => fx.ring('thud', -4 + i * 3));
    if (age > END.stacked + 300) once('mix1', () => speak('mix1', 1500, 'giant'));
    if (age > END.stacked + 2000) once('mix2', () => speak('mix2', 1500, 'me'));
    if (age > END.stacked + 3700) once('mix3', () => speak('mix3', 1500, 'giant'));
    if (age > END.done || (age > END.stacked + 400 && skip)) finish();
  }

  // ── 그리기 ──────────────────────────────────────

  function render(g: Ctx, v: StageView) {
    view = v;
    const gusty = blowing(s) && !calm ? 2 : 0;
    const q = calm ? 0 : gusty + shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 320);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    drawSky(g, v.width, v.height, now, cam);
    g.save();
    g.translate(v.width / 2, v.height * MID);
    g.scale(cam.z, cam.z);
    g.translate(-cam.x, -cam.y);
    ground(g);
    fx.over(g);
    g.restore();
    drawFlakes(g, s, v.width, v.height, now, calm);
    g.restore();
    talk(g);
    hud(g);
    const q2 = phase === 'through' ? ease((now - since - THROUGH_MS + 450) / 450) : 0;
    const fresh = phase === 'roll' && s.room !== plan.from ? 1 - ease((now - since) / 450) : 0;
    const white = Math.max(q2, fresh);
    if (white > 0) {
      g.fillStyle = `rgba(255,255,255,${white})`;
      g.fillRect(0, 0, v.width, v.height);
    }
  }
  function ball(g: Ctx) {
    const falling = s.fallUntil > 0;
    drawBall(g, st, s, {
      now,
      look,
      running: phase !== 'end' && (steering || Math.hypot(s.vx, s.vy) > 40),
      scare: edgeAt(s.room, s).left < 26 || falling,
      ...(falling && { drop: 1 - (s.fallUntil - s.t) / FALL_MS }),
    });
  }
  function ground(g: Ctx) {
    // 위쪽 벼랑으로 떨어지면 땅 뒤로 사라진다
    const behind = s.fallUntil > 0 && edgeAt(s.room, s.fellAt).out.y < -0.3;
    if (behind) ball(g);
    drawGround(g, s, trail);
    drawGate(g, s, now);
    const b = s.giant;
    for (const f of s.foes) drawFoeWarn(g, s, f);
    if (b && phase === 'roll') drawGiantWarn(g, s, b);
    const things: { y: number; draw: () => void }[] = s.foes.map((f) => ({
      y: f.y,
      draw: () => drawFoe(g, st, s, f, now),
    }));
    if (phase !== 'end' || !burst) {
      if (!behind)
        things.push({
          y: s.y + s.r * 0.4,
          draw: () => ball(g),
        });
    } else {
      const k = (now - since - END.stack) / (END.stacked - END.stack);
      things.push({ y: s.y, draw: () => drawMixed(g, s, k * 1.34, now) });
    }
    things.push({
      y: pup.y,
      draw: () =>
        drawPup(g, plan.pup ?? 'pup', pup.x, pup.y, now, {
          k: 0.3,
          face: pup.face,
          moving: pup.moving,
        }),
    });
    if (b) {
      if (b.on.length) things.push({ y: b.y + 30, draw: () => drawGiant(g, s, b, now) });
      things.push({ y: b.loose[0]?.y ?? 0, draw: () => drawLoose(g, s, b, now) });
    }
    for (const t of things.sort((a, c) => a.y - c.y)) t.draw();
  }
  function talk(g: Ctx) {
    if (!say || now > say.until) return;
    const b = s.giant;
    const head = s.stuck.find((k) => k.what === 'head');
    let at: Point = { x: s.x, y: s.y - s.r * 1.3 - 50 };
    if (phase === 'end')
      at = { x: s.x + (say.who === 'me' ? 40 : -84), y: s.y - (say.who === 'me' ? 205 : -8) };
    else if (say.who === 'giant' && b)
      at = { x: b.x, y: b.y - (stackOf(b.on).at(-1)?.high ?? 0) - 14 };
    else if (say.who === 'head' && head)
      at = { x: s.x + head.n[0] * s.r, y: s.y - s.r * 0.45 + head.n[1] * s.r * 0.6 - 48 };
    const p = seen(at);
    drawBubble(g, say.text, p.x, p.y, { x: 0, y: 112, w: view.width, h: view.height - 112 });
  }
  function hud(g: Ctx) {
    if (phase !== 'roll') return;
    const v = view;
    const need = target();
    const b = s.giant;
    const hot = need > 0 && s.r >= need;
    const what = b ? `size.${b.on[0] ?? 'none'}` : 'size.gate';
    const label = need
      ? `${L(what)}  ${Math.floor(s.r)} / ${need}${hot ? `  ${L('size.go')}` : ''}`
      : L('size.none');
    drawSize(g, v.width, s.r, need || s.r, label, hot);
    if (warning(s)) drawWindSign(g, s, v.width, 142, L('wind'), now);
    if (b && s.fallUntil === 0) {
      const mark = b.loose[0] ?? (b.on.length ? b : null);
      const e = mark && edgeOf(seen({ x: mark.x, y: mark.y - 20 }), v);
      if (e) {
        g.save();
        g.translate(e.x, Math.max(110, e.y));
        g.rotate(e.dir);
        g.fillStyle = '#e8590c';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(-10, -15);
        g.lineTo(18, 0);
        g.lineTo(-10, 15);
        g.closePath();
        g.stroke();
        g.fill();
        g.restore();
      }
    }
    if (tip && now < tip.until && !warning(s)) {
      g.font = '700 17px sans-serif';
      const wide = Math.min(v.width - 16, g.measureText(tip.text).width + 40);
      g.fillStyle = 'rgba(255,243,191,0.95)';
      g.beginPath();
      g.roundRect((v.width - wide) / 2, 92, wide, 32, 14);
      g.fill();
      textAt(g, tip.text, v.width / 2, 108, 17, '#3b2a1e');
    }
    const rest = Math.max(0, 1 - (s.t - s.kickAt) / KICK.rest);
    controls.draw(g, {
      dash: {
        on: rest === 0 && s.fallUntil === 0,
        title: L('kick'),
        ...(rest > 0 && { left: rest }),
      },
    });
  }

  setOverPlace({ ground: 'snow', sea: 0 });
  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase,
      room: s.room,
      t: s.t,
      x: s.x,
      y: s.y,
      r: s.r,
      need: target(),
      edge: edgeAt(s.room, s),
      falling: s.fallUntil > 0,
      wind: warning(s) ? 'warn' : blowing(s) ? 'blow' : null,
      foes: s.foes.map((f) => ({ x: f.x, y: f.y, kind: f.kind, ok: s.r >= KINDS[f.kind].need })),
      giant: s.giant && { x: s.giant.x, y: s.giant.y, on: s.giant.on, loose: s.giant.loose },
    }),
  };
}
export const ridgeMinigame = defineMinigame<RidgePlan, RidgeResult>('ridge', createRidgeScene, {
  pad: true,
});
