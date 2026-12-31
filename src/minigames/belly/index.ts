/**
 * 큰 빙어의 뱃속(M9-62d): 벽을 세게 쳐서 간지럽히면 방이 통째로 돌고, 안의 것이 와르르 쏟아져 불씨를 살린다.
 * 규칙은 belly.ts, 그림은 art.ts. 지시서는 docs/design/jobs/belly.md
 */
import type { Pup } from '../../core/duelMate';
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { drawKit } from '../../gfx/kitArt';
import { drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { Controls } from '../duel/controls';
import { disc, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createStamps } from '../horde/art';
import { createFx, shout } from '../horde/fx';
import {
  drawAbove,
  drawBody,
  drawHero,
  drawIce,
  drawLake,
  drawPeek,
  drawRoom,
  drawSpinArrow,
} from './art';
import {
  BELLY,
  floorOf,
  gillDoes,
  onWall,
  R,
  ROOMS,
  startBelly,
  stepBelly,
  type BellyEvent,
  type BellyRoom,
  type Way,
} from './belly';

export interface BellyPlan {
  from: BellyRoom;
  seed: string;
  pup?: Pup;
}
export interface BellyResult {
  ms: number;
  /** 방을 돌린 수 */
  turns: number;
  /** 뒷문으로 빠진 수 */
  falls: number;
  won: boolean;
  /** 이번에 살린 불씨 */
  passed: number;
}
type Phase = 'play' | 'through' | 'sneeze' | 'fly' | 'snow';
const MS = { through: 1500, sneeze: 2600, fly: 3400, snow: 5200 } as const;

export function createBellyScene(
  plan: BellyPlan,
  ctx: SceneContext<BellyResult>,
): Scene<BellyResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const st = createStamps(2);
  const rng = createRng(plan.seed, 'belly');
  const controls = new Controls();
  controls.strip = false;
  controls.only = ['attack', 'dash'];
  let s = startBelly(plan.from, rng);
  let now = 0;
  let phase: Phase = 'play';
  let since = 0;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let dent = { at: 0, since: -1e9 };
  let laughAt = -1e9;
  let light = plan.from / 3;
  let done = false;
  let total = 0;
  let turns = 0;
  let won = false;
  let view: StageView = { width: 360, height: 640 };
  let say: { text: string; until: number; who: 'me' | 'kit' | 'fish' } | null = null;
  let tip: { text: string; until: number } | null = null;
  let laugh = 0;
  let joined = plan.from > 0;
  let walking = false;
  const told = new Set<string>();

  const enter = (next: Phase) => {
    phase = next;
    since = now;
  };
  const speak = (key: string, ms = 1700, who: 'me' | 'kit' | 'fish' = 'me') =>
    (say = { text: L(`say.${key}`), until: now + ms, who });
  const hint = (key: string, ms = 3400) => (tip = { text: L(`tip.${key}`), until: now + ms });
  const once = (key: string, run: () => void) => {
    if (told.has(key)) return;
    told.add(key);
    run();
  };
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  const result = (): BellyResult => ({
    ms: Math.round(total + s.t),
    turns: turns + s.turns,
    falls: s.falls,
    won,
    passed: s.room - plan.from + (s.over ? 1 : 0),
  });
  const finish = () => {
    if (done) return;
    done = true;
    ctx.finish(result());
  };

  // ── 자리 ──────────────────────────────────────

  const tall = () => view.height > view.width;
  const frame = () => {
    const z = tall()
      ? Math.min(view.width / 356, 1.25)
      : Math.min(1.3, (view.height - 78) / ((R + 26) * 2));
    return { z, x: view.width / 2, y: (tall() ? 108 : 68) + (R + 26) * z };
  };
  const turned = () => Math.PI / 2 - s.down;
  /** 방 안의 자리 → 화면 */
  const seen = (p: Point): Point => {
    const f = frame();
    const [c, k] = [Math.cos(turned()), Math.sin(turned())];
    return { x: f.x + (p.x * c - p.y * k) * f.z, y: f.y + (p.x * k + p.y * c) * f.z };
  };
  const top = (): Point => ({ x: frame().x, y: frame().y - 74 * frame().z });

  /** 단추보다 스틱을 먼저 놓아도 겨눈 쪽을 잠깐 기억한다 */
  let side: { way: Way; at: number } | null = null;
  function aimed(): Way {
    const { x } = controls.move;
    if (Math.abs(x) > 0.3) side = { way: x > 0 ? 'right' : 'left', at: now };
    if (side && now - side.at < 260) return side.way;
    if (controls.touch || !controls.cursor) return 'flip';
    const dx = controls.cursor.x - seen(s.me).x;
    return Math.abs(dx) < 46 ? 'flip' : dx > 0 ? 'right' : 'left';
  }

  function hear(e: BellyEvent) {
    switch (e.type) {
      case 'swat': {
        fx.ring('swing', 2);
        const at = seen(e.at);
        if (e.n) {
          frozen = Math.max(frozen, now + 40);
          shake = { at: now, k: 4 };
          for (let i = 0; i < Math.min(6, e.n); i++) fx.note(3 + i * 2);
          fx.burst(at, '#fff3bf', 8, 190, 5, true);
        }
        break;
      }
      case 'ready':
        fx.ring('great', 3);
        break;
      case 'slam': {
        jolt(110, 17);
        fx.ring('heavy', -5);
        fx.ring('bubble', -3);
        dent = { at: Math.atan2(e.at.y, e.at.x), since: now };
        laughAt = now;
        const at = seen(e.at);
        fx.wave(at, 90, '#ffe066', 10);
        fx.burst(at, '#ffc9d6', 18, 300, 7);
        fx.word(top(), L(`laugh${(laugh++ % 5) + 1}`), 27, '#ffc9d6', 0);
        tip = null;
        break;
      }
      case 'pour':
        for (let i = 0; i < Math.min(12, e.n); i++) fx.note(14 - i);
        break;
      case 'caught':
        fx.ring('no');
        hint('caught');
        break;
      case 'short':
        fx.ring('no', -3);
        fx.word(seen(e.at), L('short'), 25, '#ff8787', 62);
        once('short', () => hint('short'));
        break;
      case 'puff': {
        const at = seen(e.at);
        jolt(120, 16);
        fx.ring('zap', -6);
        fx.ring('blast', 2);
        fx.burst(at, '#ffc04d', 26, 340, 8);
        fx.word(at, L('puff'), 42, '#ffd43b', 74);
        hint('again');
        break;
      }
      case 'lit': {
        const at = seen(e.at);
        jolt(220, 20);
        fx.ring('blast', -3);
        fx.ring('won', s.room * 2);
        fx.burst(at, '#ffc04d', 34, 420, 10);
        fx.burst(at, '#fff3bf', 14, 300, 9, true);
        fx.word(at, L('lit'), 46, '#ffd43b', 92);
        tip = null;
        break;
      }
      case 'grab':
        fx.ring('grab', 6);
        break;
      case 'shiver':
        fx.ring('bubble', 5);
        once('shiver', () => hint('shiver'));
        break;
      case 'leak':
        fx.ring('splash', 4);
        fx.splash(seen(e.at), 0.7);
        once('leak', () => hint('leak'));
        break;
      case 'lost':
        fx.ring('splash', -5);
        fx.ring('bubble', -7);
        fx.splash(seen(e.at), 1.4);
        fx.word(seen(e.at), L('toot'), 40, '#ffffff', 80);
        break;
      case 'back':
        fx.ring('good', -4);
        fx.word(top(), L('gulp'), 30, '#ffe3e3', 0);
        if (s.falls <= 3) speak(`fall${s.falls}`, 1700);
        break;
      case 'gulp':
        fx.ring('bubble', 1);
        break;
      case 'hop':
        fx.ring('dash', 4);
        break;
      case 'dig':
        fx.ring('dig', 5);
        break;
      case 'pop': {
        const at = seen(e.at);
        fx.ring('dig', 9);
        fx.burst(at, '#ffffff', 10, 200, 5);
        fx.word(at, L(e.n ? 'popHit' : 'pop'), 22, '#ffffff', 44);
        if (e.n) for (let i = 0; i < e.n; i++) fx.note(9 + i * 2);
        break;
      }
      case 'over':
        if (s.room === 2) {
          won = true;
          say = tip = null;
          enter('sneeze');
        } else enter('through');
    }
  }

  function lessons() {
    if (s.t < 500) return;
    ctx.teach?.('slam');
    if (s.puffs === 1 && s.t - s.puffAt > 900) ctx.teach?.('again');
    if (s.room > 0) {
      ctx.teach?.('bone');
      if (s.room === 1 && s.kit && s.turns && !s.turn && !s.kit.under) ctx.teach?.('kit');
      const [g] = ROOMS[s.room].gills;
      if (g && !s.turn && Math.cos(s.down - g.at) > 0.99) ctx.teach?.('gill');
    }
    // 매달린 놈이 많고 쏟을 것이 모자랄 때
    const loose = s.all.reduce((n, o) => n + (o.grip ? 0 : o.w), 0);
    if (loose < ROOMS[s.room].need && !s.turn && s.t > 2500) ctx.teach?.('swat');
  }

  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    controls.place(view.width, view.height);
    controls.stickless = phase !== 'play';
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    if (now < frozen) return;
    const c = controls.take();
    const skip = c.dash || c.attackPressed;
    if (phase === 'through') {
      if (now - since > MS.through) next();
      return;
    }
    if (phase !== 'play') return ending(skip);
    lessons();
    walking = Math.abs(controls.move.x) > 0.15;
    const want = Math.abs(controls.move.x) > 0.15 ? controls.move.x : 0;
    for (const e of stepBelly(
      s,
      {
        x: want,
        aim: aimed(),
        pressed: c.attackPressed,
        held: c.attackHeld,
        hop: c.dash,
      },
      dt,
      rng,
    ))
      hear(e);
    const bright = (s.room + (s.litAt !== null ? 1 : s.puffs / ROOMS[s.room].puffs / 2)) / 3;
    light += (bright - light) * 0.05;
    if (s.room === 0 && s.litAt !== null && s.t - s.litAt > 500 && !joined) {
      // 밝아지니 구석에서 떨고 있었다
      joined = true;
      speak('kit', 1500, 'kit');
      fx.ring('good', 9);
    }
    if (s.t > 600 && s.room === plan.from && !tip) once('start', () => hint('start', 5000));
  }

  function next() {
    total += s.t;
    turns += s.turns;
    s = startBelly((s.room + 1) as BellyRoom, rng, s.falls);
    fx.clear();
    say = null;
    fx.ring('good');
    enter('play');
    hint(`room${s.room}`, 4200);
  }
  function ending(skip: boolean) {
    const age = now - since;
    if (phase === 'sneeze') {
      if (age > 100) once('s1', () => (fx.ring('bubble', 2), speak('ah1', 800, 'fish')));
      if (age > 1100) once('s2', () => (fx.ring('bubble', 6), speak('ah2', 900, 'fish')));
      if (age > 2150)
        once('s3', () => {
          say = null;
          shake = { at: now, k: 24 };
          fx.ring('blast', -6);
          fx.ring('roar', 6);
        });
      if (age > MS.sneeze) {
        fx.clear();
        enter('fly');
      }
    } else if (phase === 'fly') {
      if (age > 300) once('f1', () => (fx.ring('dash', -3), speak('fly', 1500, 'me')));
      if (age > MS.fly) enter('snow');
    } else {
      for (const [i, when] of [60, 260, 430, 620, 800].entries())
        if (age > when)
          once(`p${i}`, () => {
            fx.ring('thud', -2 + i * 2);
            shake = { at: now, k: i ? 5 : 12 };
            fx.burst(
              { x: view.width * 0.3 + i * 18, y: view.height * 0.66 + 40 },
              '#ffffff',
              12,
              220,
              8,
            );
          });
      if (age > 1300) once('n1', () => speak('out', 1500, 'me'));
      if (age > 2700) once('n2', () => (fx.ring('no', -4), speak('sulk', 1500, 'fish')));
      if (age > 4000) once('n3', () => (fx.ring('great', 6), speak('stay', 1300, 'kit')));
      if (age > MS.snow || (age > 1500 && skip)) finish();
    }
  }

  // ── 그리기 ──────────────────────────────────────

  function render(g: Ctx, v: StageView) {
    view = v;
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 340);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    if (phase === 'fly' || phase === 'snow') outside(g);
    else {
      drawLake(g, v.width, v.height, now, light);
      inside(g);
    }
    fx.over(g);
    g.restore();
    talk(g);
    if (phase === 'play') hud(g);
    veil(g);
  }
  function inside(g: Ctx) {
    const f = frame();
    const age = now - since;
    const held = s.since !== null ? Math.min(1, (s.t - s.since) / BELLY.charge) : 0;
    const ah = phase === 'sneeze' ? Math.max(0, Math.sin((age / 1050) * Math.PI)) * 0.1 : 0;
    const spot = (p: Point, draw: () => void, turnBy = 0) => {
      const a = seen(p);
      g.save();
      g.translate(a.x, a.y);
      g.scale(f.z, f.z);
      if (turnBy) g.rotate(turnBy);
      draw();
      g.restore();
    };
    /** 벽을 딛은 것은 벽에 맞춰 기운다 */
    const lean = (p: Point, r: number, k = 0.75) =>
      Math.hypot(p.x, p.y) > R - r - 8
        ? Math.atan2(
            Math.sin(Math.atan2(p.y, p.x) - s.down),
            Math.cos(Math.atan2(p.y, p.x) - s.down),
          ) * k
        : 0;
    g.save();
    g.translate(f.x, f.y);
    g.scale(f.z * (1 + ah), f.z * (1 + ah));
    g.rotate(turned());
    drawRoom(g, s, {
      now,
      light,
      dent,
      giggle: calm ? 0 : Math.max(0, 1 - (now - laughAt) / 1100) + (ah ? 0.4 : 0),
      aim: held > 0.15 ? { at: floorOf(s, s.aim), k: held, ready: held >= 1 } : null,
    });
    g.restore();
    if (held > 0.15) spot({ x: 0, y: 0 }, () => drawSpinArrow(g, s.aim, held, now));
    const { me, kit } = s;
    if (kit && !kit.under) {
      const up = Math.max(0, Math.sin(Math.min(1, (s.t - kit.outAt) / 360) * Math.PI)) * 34;
      const at = onWall(kit.at, up);
      spot(
        at,
        () => drawKit(g, now, { moving: kit.moving, face: kit.face }),
        lean(onWall(kit.at), 0, 1),
      );
    } else if (s.room === 0 && joined) {
      spot(
        onWall(s.down - 0.62),
        () => {
          g.translate(Math.sin(now / 22) * 0.9, 0);
          drawKit(g, now, { moving: false, face: -1 });
        },
        lean(onWall(s.down - 0.62), 0, 1),
      );
    }
    for (const o of s.all) {
      if (o === me || o.kind === 'pup') continue;
      const born = Math.min(1, (s.t - o.born) / 160);
      spot(
        o,
        () => {
          g.scale(0.4 + born * 0.6, 0.4 + born * 0.6);
          drawBody(g, st, o, now, s.t < o.dizzy);
        },
        o.grip ? lean(o, o.r + 9, 1) : 0,
      );
    }
    const pup = s.all.find((o) => o.kind === 'pup')!;
    const foot = (o: Point, r: number, d = Math.hypot(o.x, o.y)) =>
      d > R - r - 8 ? { x: (o.x / d) * R, y: (o.y / d) * R } : null;
    const low = (o: Point, r: number) =>
      foot(o, r) ?? { x: o.x + Math.cos(s.down) * r, y: o.y + Math.sin(s.down) * r };
    spot(
      low(pup, pup.r),
      () =>
        drawPup(g, plan.pup ?? 'pup', 0, 0, now, {
          k: 0.27,
          face: pup.face,
          moving: Math.hypot(pup.vx, pup.vy) > 30 && pup.stood,
          bare: true,
        }),
      lean(pup, pup.r) + (s.turn ? pup.spin * 0.4 : 0),
    );
    if (s.lostAt === null)
      spot(
        low(me, me.r),
        () => {
          if (held > 0.15) disc(g, 0, -18, 22 + held * 12, `rgba(255,224,102,${held * 0.35})`);
          g.scale(1.15, 1.15);
          drawHero(g, now, {
            face: me.face,
            moving: walking && me.stood && !s.turn,
            swat: Math.min(1, (s.t - s.swatAt) / 210),
            squat: s.slam ? 0 : held,
          });
        },
        lean(me, me.r) + (s.turn && !me.stood ? me.spin * 0.25 : 0),
      );
    labels(g);
  }
  /** 불씨 옆의 셈과 떨리는 뒷문의 느낌표. 방이 돌아도 바로 선다 */
  function labels(g: Ctx) {
    if (phase !== 'play') return;
    const { ember, need, gills } = ROOMS[s.room];
    const f = frame();
    const at = seen(onWall(ember, 38));
    if (s.litAt === null && !s.turn) {
      const here = Math.cos(s.down - ember) > 0.99;
      const text = s.flat ? L('flat') : here ? `${s.weight} / ${need}` : `${need}`;
      if (here) {
        g.fillStyle = 'rgba(18,28,52,0.85)';
        g.beginPath();
        g.roundRect(f.x - 36, f.y + (R + 5) * f.z - 14, 72, 28, 13);
        g.fill();
      }
      const y = here ? frame().y + (R + 5) * f.z : at.y;
      const ink = s.weight >= need ? '#ffd43b' : '#ffffff';
      if (here) textAt(g, text, f.x, y, 20, ink, false);
      else shout(g, text, at.x, y, 26, ink);
    }
    gills.forEach((q, i) => {
      if (gillDoes(s, i) !== 'shiver' || s.turn) return;
      const p = seen(onWall(q.at, 36));
      shout(g, '!', p.x, p.y + Math.sin(now / 40) * 3, 40, '#ffd43b');
    });
  }
  function outside(g: Ctx) {
    const v = view;
    const age = now - since;
    const q = phase === 'fly' ? age / MS.fly : 1;
    const up = phase === 'fly' ? Math.sin(Math.min(1, q) * Math.PI) : 0;
    const ground = drawAbove(g, v.width, v.height, up, now);
    const mid = v.width / 2;
    const hole = { x: mid + Math.min(90, v.width * 0.24), y: ground + 30 };
    const peek = phase === 'fly' ? (q < 0.25 ? 1 : 0) : ease((age - 1700) / 400);
    g.save();
    g.translate(hole.x, hole.y);
    drawPeek(g, now, peek, { sneeze: phase === 'fly', sulk: phase === 'snow' });
    g.restore();
    const crew = [
      { x: -64, r: 0, who: 'me' },
      { x: -104, r: 1, who: 'pup' },
      { x: -30, r: 2, who: 'kit' },
      ...[0, 1, 2, 3, 4, 5].map((i) => ({
        x: -148 + i * 27,
        r: 3 + i,
        who: i === 4 ? 'ice' : 'bug',
      })),
    ];
    for (const [i, o] of crew.entries()) {
      const flying = phase === 'fly' || age < 60 + i * 90;
      const wave = Math.sin(now / 420 + o.r * 1.7);
      const spread = Math.min(1, q * 2.2);
      const air: Point = {
        x: mid + ((i % 3) - 1) * 92 * spread + wave * 15,
        y: v.height * (0.72 - spread * 0.28) + (Math.floor(i / 3) - 0.6) * 74 * spread + wave * 13,
      };
      const land: Point = { x: mid + o.x, y: ground + 62 + (i % 3) * 13 + (i > 2 ? 34 : 0) };
      const drop = phase === 'snow' ? ease(age / (60 + i * 90)) : 0;
      const at = flying
        ? { x: air.x + (land.x - air.x) * drop, y: air.y + (land.y - air.y) * drop }
        : land;
      g.save();
      g.translate(at.x, at.y);
      const big = 1.15 + 0.55 * up;
      g.scale(big, big);
      if (flying) g.rotate((calm ? 0.3 : now / (260 + i * 40)) * (i % 2 ? 1 : -1));
      if (o.who === 'me') {
        drawHero(g, now, { face: 1, moving: flying, swat: 1, squat: 0 });
        // 담비는 내 머리 위가 마음에 들었다
        if (!flying && age > 3700) {
          g.translate(0, -37);
          drawKit(g, now, { moving: false, face: 1, k: 0.85 });
        }
      } else if (o.who === 'pup')
        drawPup(g, plan.pup ?? 'pup', 0, 0, now, { k: 0.27, face: 1, moving: flying, bare: true });
      else if (o.who === 'kit') {
        if (flying || age < 3700) drawKit(g, now, { moving: flying, face: -1 });
      } else if (o.who === 'ice') drawIce(g, 17);
      else {
        g.scale(0.86, 0.86);
        // 머리부터 눈에 박혔다
        if (!flying) g.rotate(Math.PI);
        st.draw(g, 'wrig', 0, (Math.floor(now / 90 + i) % 2) as 0 | 1, false);
      }
      g.restore();
    }
  }
  function talk(g: Ctx) {
    if (!say || now > say.until) return;
    const v = view;
    const out = phase === 'fly' || phase === 'snow';
    const mid = v.width / 2;
    let at: Point;
    if (out) {
      const ground = v.height * 0.66;
      at =
        phase === 'fly'
          ? { x: mid, y: v.height * 0.26 }
          : say.who === 'fish'
            ? { x: mid + Math.min(90, v.width * 0.24), y: ground - 62 }
            : { x: mid - 64, y: ground - (say.who === 'kit' ? 34 : 6) };
    } else if (say.who === 'fish') return shoutOut(g, say.text);
    else if (say.who === 'kit') at = seen(onWall(s.kit?.at ?? s.down - 0.62, 46));
    else at = seen({ x: s.me.x * 0.72, y: s.me.y * 0.72 });
    drawBubble(g, say.text, at.x, at.y, { x: 0, y: 100, w: v.width, h: v.height - 100 });
  }
  const shoutOut = (g: Ctx, text: string) =>
    shout(g, text, frame().x, frame().y - 40, 40, '#ffe3e3');

  function hud(g: Ctx) {
    const v = view;
    const { puffs } = ROOMS[s.room];
    // 가로 화면에서는 방을 안 가리게 왼쪽 위로
    const mid = tall() ? v.width / 2 : 158;
    g.fillStyle = 'rgba(18,28,52,0.72)';
    g.beginPath();
    g.roundRect(mid - 142, 8, 284, 34, 15);
    g.fill();
    const y = 25;
    textAt(g, L('fires'), mid - 106, y, 16, '#ffffff', false);
    for (let i = 0; i < 3; i++) {
      const on = i < s.room || (i === s.room && s.litAt !== null);
      disc(g, mid - 66 + i * 21, y, 8.5, on ? '#fff3bf' : '#5b6480');
      disc(g, mid - 66 + i * 21, y, 6, on ? '#ff922b' : '#2b3350');
    }
    textAt(g, `${L('winds')} ${s.puffs} / ${puffs}`, mid + 74, y, 16, '#ffe066', false);
    if (tip && now < tip.until) {
      const low = 66;
      g.font = '700 16px sans-serif';
      const wide = Math.min(v.width - 12, g.measureText(tip.text).width + 34);
      g.fillStyle = 'rgba(255,243,191,0.96)';
      g.beginPath();
      g.roundRect(Math.max(6, mid - wide / 2), low - 15, wide, 31, 14);
      g.fill();
      textAt(g, tip.text, Math.max(6 + wide / 2, mid), low + 1, 16, '#3b2a1e', false);
    }
    const free = s.lostAt === null && !s.turn && s.litAt === null;
    controls.draw(g, {
      attack: { on: free, title: L(s.since !== null ? 'let' : 'hit') },
      dash: { on: free && s.me.stood, title: L('hop') },
    });
  }
  /** 다음 방으로 꿀렁 넘어갈 때와 재채기의 흰 빛 */
  function veil(g: Ctx) {
    const v = view;
    const age = now - since;
    let k = 0;
    if (phase === 'through') k = ease((age - 500) / 700);
    else if (phase === 'play' && s.room !== plan.from) k = 1 - ease(age / 600);
    if (k > 0) {
      const r = Math.max(0, 1 - k) * Math.hypot(v.width, v.height) * 0.6;
      g.fillStyle = '#5b2338';
      g.beginPath();
      g.rect(0, 0, v.width, v.height);
      g.arc(frame().x, frame().y, r, 0, Math.PI * 2, true);
      g.fill('evenodd');
      if (k > 0.8) textAt(g, L('squeeze'), v.width / 2, v.height * 0.42, 30, '#ffe3e3', false);
    }
    const white =
      phase === 'sneeze' ? ease((age - 2150) / 300) : phase === 'fly' ? 1 - ease(age / 500) : 0;
    if (white > 0) {
      g.fillStyle = `rgba(255,255,255,${white.toFixed(3)})`;
      g.fillRect(0, 0, v.width, v.height);
      if (phase === 'sneeze' && age > 2200)
        textAt(g, L('achoo'), v.width / 2, v.height * 0.42, 62, '#e8590c');
    }
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase,
      room: s.room,
      t: s.t,
      down: s.down,
      ember: ROOMS[s.room].ember,
      need: ROOMS[s.room].need,
      weight: s.weight,
      puffs: s.puffs,
      flat: s.flat,
      busy: !!s.turn || !!s.slam || s.lostAt !== null || s.litAt !== null,
      me: { ...seen(s.me) },
      gripped: s.all.filter((o) => o.grip).map((o) => seen(o)),
      loose: s.all.reduce((n, o) => n + (o.grip ? 0 : o.w), 0),
      kit: s.kit && { under: s.kit.under },
    }),
  };
}
export const bellyMinigame = defineMinigame<BellyPlan, BellyResult>('belly', createBellyScene, {
  pad: true,
});
