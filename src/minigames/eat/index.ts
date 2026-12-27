/**
 * 먹으면 바뀌는 몸 첫 판(M9-107, docs/design/jobs/eat.md): 솥에 셋을 던져 먹고, 바뀐 몸으로 마을과 숲을 논다.
 * 저장도 보상도 없다. 규칙은 core/body.ts와 play.ts·town.ts, 여기서는 잇고 소리·멈칫을 맡는다.
 */
import type { Cue } from '../../audio/cue';
import { BODY_IDS, BOOM, PUFF, type BodyEvent, type BodyId } from '../../core/body';
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { drawAim, toField, type Sight } from '../duel/aim';
import { Controls } from '../duel/controls';
import { disc, emojiAt, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, PadFrame, Scene, SceneContext, StageView } from '../engine/types';
import { createStamps, drawMob, drawWarn, type Stamps } from '../horde/art';
import { createFx } from '../horde/fx';
import { gap, KINDS, toward, type HordeEvent } from '../horde/horde';
import { SWORD } from '../horde/me';
import { BITE, biteOf } from '../horde/mob';
import {
  bakeLand,
  drawBell,
  drawBowl,
  drawBrew,
  drawFumes,
  drawHearth,
  drawHero,
  drawInn,
  drawPile,
  drawPotStand,
  drawPuppy,
  drawStoneAt,
  drawStrings,
  drawSwing,
  drawTrails,
  drawWell,
  YARD,
} from './art';
import { H, HEARTH, JAR, PILE, POT, ROCK_R, ROCKS, W, WELL } from './land';
import {
  AT,
  become,
  IDLE,
  PARTY,
  partyHop,
  placeOf,
  startEat,
  stepEat,
  type EatEvent,
  type EatInput,
} from './play';
import { foodSpot, FOODS, openPot, POT_MS, stepPot, throwIn, type Pot } from './pot';
import { FOLK, openTown, stepTown, type Town, type TownEvent, type Who } from './town';
import { drawFolk, drawThings } from './townArt';

export interface EatPlan {
  seed: string;
  /** 이 몸으로 숲에서 시작한다. 없으면 솥 앞 */
  body: BodyId | null;
}
export interface EatResult {
  ms: number;
  bodies: BodyId[];
  pots: number;
  bells: number;
}
const TIP_MS = 2500;
const SAY_MS = 2000;
const NOTES = ['#e59a00', '#4fae5a'] as const;
const INK = '#3b2a1e';
/** 위 오른쪽의 단추: 솥에서는 나가기, 밖에서는 끝내기 */
const CORNER = { w: 92, h: 44, x: 54, y: 30 } as const;

export function createEatScene(plan: EatPlan, ctx: SceneContext<EatResult>): Scene<EatResult> {
  const calm = isCalm();
  const rng = createRng(plan.seed, 1);
  const label = (key: string) => ctx.labels[key] ?? key;
  const controls = new Controls();
  Object.assign(controls, {
    roaming: true,
    strides: true,
    strip: false,
    only: ['attack', 'dash', 'eat', 'run'],
  });
  const fx = createFx();
  const s = startEat(rng, plan.body);
  const w: Town = openTown();
  let pot: Pot | null = plan.body ? null : openPot(0);
  let pots = 0;
  let drinkAt: number | null = null;
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let done = false;

  let stopUntil = 0;
  let shake = { at: -1e9, k: 0 };
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();
  let says: { who: Who; text: string; until: number }[] = [];
  let notes = 0;
  let beatAt = 0;
  const cam = { x: s.me.x, y: s.me.y, z: pot ? 1.9 : 1, at: 0.5 };
  let ground: { canvas: HTMLCanvasElement; k: number } | null = null;
  let stamps: Stamps | null = null;
  let sight: { screen: Sight; field: Sight } | null = null;

  const stop = (ms: number) => (stopUntil = Math.max(stopUntil, now + ms));
  const jolt = (k: number) => (shake = { at: now, k });
  const hint = (key: string) => {
    if (told.has(key)) return;
    told.add(key);
    tip = { text: label(`tip.${key}`), until: now + TIP_MS };
    ctx.teach?.(key, key === 'roll' ? controls.spot('dash') : undefined);
  };
  const result = (): EatResult => ({
    ms: Math.round(now),
    bodies: BODY_IDS.filter((id) => s.tried.has(id)),
    pots,
    bells: s.bells.filter((b) => b.rung).length,
  });
  if (pot) hint('pot');

  // ── 단추 ───────────────────────────────────────────

  /** 솥과 물동이가 붙어 있어 가까운 쪽이 잡힌다 */
  const atPot = () =>
    gap(s.me, POT) < 62 && s.t >= s.me.heldUntil && !s.me.move && !(atJar() && byJar());
  const byJar = () => gap(s.me, JAR) < gap(s.me, POT);
  const atJar = () =>
    s.me.body !== null && gap(s.me, JAR) < 46 && s.t >= s.me.heldUntil && !s.me.move;
  const inCorner = (p: Point) =>
    Math.abs(p.x - (view.width - CORNER.x)) < CORNER.w / 2 + 4 &&
    Math.abs(p.y - CORNER.y) < CORNER.h / 2 + 4;

  /** 솥을 들여다보는 동안: 재료를 누르거나 1~6, 바깥이나 E로 나간다 */
  function cook(p: Pot, pad: PadFrame | undefined) {
    const toss = (i: number) => {
      if (throwIn(p, i, s.t)) fx.ring('throw', 5);
    };
    for (const at of pad?.pressed ?? []) {
      const i = FOODS.findIndex((_, j) => {
        const b = foodSpot(j, view);
        return Math.max(Math.abs(at.x - b.x), Math.abs(at.y - b.y)) <= b.half + 5;
      });
      if (i >= 0) toss(i);
      else if (p.stage === 'pick' && (inCorner(at) || at.y < view.height - 175)) shut();
    }
    for (const k of pad?.keyPressed ?? []) {
      const i = ['m1', 'm2', 'm3', 'm4', 'm5', 'six'].indexOf(k);
      if (i >= 0) toss(i);
      else if (k === 'item' && p.stage === 'pick') shut();
    }
  }
  function shut() {
    pot = null;
    controls.take();
    fx.ring('tap');
  }
  function brew(p: Pot) {
    for (const e of stepPot(p, s.t)) {
      if (e.type === 'plop') {
        fx.ring('bubble', e.n * 2);
        fx.splash({ x: POT.x, y: POT.y - 12 }, 0.5);
        if (!calm) jolt(1);
      } else if (e.type === 'boil') fx.ring('sizzle');
      else if (e.type === 'gulp') fx.ring('eat');
      else if (e.type === 'done') {
        pot = null;
        pots++;
        controls.take();
        become(s, e.body);
      }
    }
  }

  // ── 한 걸음 ──────────────────────────────────────────

  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    const { pad } = input;
    if (!pot && pad?.pressed.some(inCorner)) {
      done = true;
      ctx.finish(result());
      return;
    }
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    if (pot) cook(pot, pad);
    if (now < stopUntil) return;
    let press: EatInput = IDLE;
    let used = false;
    if (!pot) {
      const c = controls.take();
      const eat = c.eat && drinkAt === null;
      press = {
        x: c.moveX,
        y: c.moveY,
        run: controls.running,
        aim: aimed(),
        attack: c.attackPressed || (c.attackHeld && s.h.t >= s.h.me.ready),
        dash: c.dash,
      };
      if (eat && atPot()) {
        pot = openPot(s.t);
        fx.ring('tap', 4);
        press = IDLE;
      } else if (eat && atJar()) {
        drinkAt = s.t;
        s.me.heldUntil = s.t + POT_MS.water;
        fx.ring('eat', 5);
      }
      used = c.eat;
    }
    stepEat(s, press, rng, dt);
    if (pot) brew(pot);
    if (drinkAt !== null && s.t - drinkAt >= POT_MS.water) {
      drinkAt = null;
      become(s, null);
    }
    for (const e of s.events) {
      if (
        e.type === 'body' &&
        (e.e.type === 'roll' || e.e.type === 'breath' || e.e.type === 'slam')
      )
        used = true;
      react(e);
    }
    s.events = [];
    if (!pot) stepTown(s, w, used, dt);
    for (const e of w.events) folk(e);
    w.events = [];
    party();
    says = says.filter((o) => now < o.until);
  }
  const aimed = (): number | null => {
    if (!controls.cursor || !sight) return null;
    return toward(s.me, toField(controls.cursor, sight.screen, sight.field));
  };

  function party() {
    if (s.party < 0) return;
    const on = s.t - s.party;
    if (on >= 0 && notes < 6 && on >= notes * PARTY.note) {
      const b = s.bells[notes++]!;
      fx.ring('bell', b.up);
      b.at = s.t;
      fx.wave(b, 46, '#ffd43b');
      if (notes === 6) fx.word(s.me, label('all'), 34, '#ffd43b', 60);
    }
    if (partyHop(s) > 0 && s.t >= beatAt) {
      beatAt = s.t + PARTY.beat;
      fx.ring('good', Math.floor(((s.t - s.party) / PARTY.beat) % 4) * 2);
    }
  }

  // ── 일어난 일 ─────────────────────────────────────────

  function react(e: EatEvent) {
    switch (e.type) {
      case 'body':
        return body(e.e);
      case 'horde':
        return crew(e.e);
      case 'turn': {
        const mine = e.who === 'me';
        fx.cloud(e, mine ? 54 : 28);
        if (!mine) return fx.ring('bubble', 9);
        stop(140);
        jolt(8);
        fx.ring('blast', 4);
        fx.burst(e, '#ffffff', 12, 210, 6, true);
        fx.word(e, label(e.body ? `body.${e.body}` : 'plain'), 34, '#ffd43b', 54);
        if (e.body) hint('roll');
        return;
      }
      case 'bell':
        fx.ring('bell', s.bells[e.i]!.up);
        fx.wave(s.bells[e.i]!, 42, '#ffd43b');
        fx.burst(s.bells[e.i]!, '#ffe066', 8, 150, 6, true);
        if (e.first) hint('bell');
        return;
      case 'dull':
        fx.ring('knock');
        return;
      case 'hurt':
        fx.ring(e.how === 'push' ? 'hurt' : e.how === 'stick' ? 'grab' : 'bubble', 2);
        if (e.how === 'none') return;
        stop(e.how === 'push' ? 45 : 15);
        jolt(e.how === 'push' ? 5 : 1);
        return;
      case 'splash':
        fx.ring('splash');
        fx.splash(e);
        return;
      case 'fallen':
        fx.ring('dash', -7);
        fx.cloud(e, 16);
        return;
      case 'snort':
        for (const k of [-1, 1]) fx.burst({ x: e.x + k * 9, y: e.y - 10 }, '#ffb27a', 3, 60, 3);
        return;
      case 'pile':
        jolt(6);
        fx.ring('sizzle', -3);
        fx.wave(e, 40, '#ff922b');
    }
  }
  function body(e: BodyEvent) {
    const { at } = e;
    switch (e.type) {
      case 'roll': {
        const id = s.me.body;
        const [name, up]: [Cue, number] =
          id === 'puff'
            ? ['swing', -5]
            : id === 'toot'
              ? ['bubble', -9]
              : id === 'ice'
                ? ['ice1', 0]
                : id === 'fire'
                  ? ['sizzle', 3]
                  : ['dash', id === 'dough' ? 4 : 0];
        fx.ring(name, up);
        if (id === 'toot') {
          jolt(2);
          fx.word(at, label('toot'), 24, '#e6d94f', 24);
        }
        if (id === 'fire') fx.flame({ x: at.x, y: at.y + 4 }, e.dir + Math.PI);
        if (id === 'puff') fx.cloud(at, 20);
        return;
      }
      case 'bounce':
        stop(20);
        jolt(4);
        fx.ring('thud', Math.min(9, (e.n - 1) * 3));
        fx.wave(at, 24, '#ffffff', 5);
        fx.burst(at, '#fffaf0', 6, 150, 5);
        return;
      case 'slam':
        stop(60);
        jolt(9);
        fx.ring('heavy');
        fx.wave(at, PUFF.slam + 12, '#fff3bf', 11);
        fx.word(at, label('sit'), 26, '#ffd43b');
        return;
      case 'land':
        fx.ring('thud', 6);
        return;
      case 'back':
        fx.ring('bubble', 6);
        fx.burst(at, '#ffffff', 5, 90, 4);
        return;
      case 'shed':
        stop(30);
        jolt(5);
        fx.ring('throw');
        fx.word(at, label('peel'), 26, '#ffd43b');
        fx.burst(at, '#f5a614', 10, 190, 5);
        return;
      case 'breath':
        fx.flame({ x: at.x, y: at.y }, e.dir);
        fx.ring('blast', 5);
        jolt(3);
        return;
      case 'boom':
        stop(90);
        jolt(12);
        fx.ring('blast');
        fx.wave(at, BOOM.r, '#ff922b', 14);
        fx.wave(at, BOOM.r * 0.6, '#ffe066', 9);
        fx.burst(at, '#ff922b', 16, 260, 7, true);
        fx.word(at, label('boom'), 34, '#ff922b', 20);
    }
  }
  /** 졸개 판의 좌표는 숲만큼 밀려 있다 */
  function crew(e: HordeEvent) {
    const p = 'x' in e ? placeOf(e) : { x: 0, y: 0 };
    switch (e.type) {
      case 'cut':
        if (e.n > 0) {
          if (e.launched) stop(45);
          fx.ring('hit');
        } else fx.ring('swing');
        return;
      case 'hit':
        fx.burst(p, '#ffffff', 2, 130, 3);
        return;
      case 'fly':
        fx.note(e.n - 1);
        fx.burst(p, '#ffe066', 1, 120, 7, true);
        return;
      case 'wall':
        jolt(3);
        fx.ring('thud');
        fx.burst(p, '#ffd43b', 3, 120, 6, true);
        return;
      case 'tink':
        fx.ring('block');
        fx.word(p, label('tink'), 17, '#dee2e6', 26);
        return;
      default:
    }
  }
  function folk(e: TownEvent) {
    switch (e.type) {
      case 'say':
        says = says.filter((o) => o.who !== e.who);
        says.push({ who: e.who, text: label(e.key), until: now + SAY_MS });
        return;
      case 'cue':
        fx.ring(e.name, e.up);
        return;
      case 'word':
        fx.word(e, label(e.key), e.size, '#ffd43b', 26);
        return;
      case 'puff':
        fx.cloud(e, 17);
        return;
      case 'splash':
        fx.splash(e, 1.1);
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  function frame() {
    const near = pot !== null;
    const z = near ? 1.9 : Math.max(1, view.width / W, view.height / H);
    const k = calm ? 1 : 0.14;
    cam.z += (z - cam.z) * k;
    cam.at += ((near ? 0.46 : 0.5) - cam.at) * k;
    const half = view.width / 2 / cam.z;
    const [up, down] = [(view.height * cam.at) / cam.z, (view.height * (1 - cam.at)) / cam.z];
    const clamp = (v: number, a: number, b: number) =>
      a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v));
    const x = clamp(near ? POT.x : s.me.x, near ? -1e3 : half, near ? 1e3 : W - half);
    const y = clamp(near ? POT.y - 14 : s.me.y, near ? -1e3 : up, near ? 1e3 : H - down);
    cam.x += (x - cam.x) * k;
    cam.y += (y - cam.y) * k;
  }

  function render(g: Ctx, next: StageView) {
    view = next;
    controls.place(view.width, view.height);
    const screen = g.getTransform();
    frame();
    const k = Math.min(3, screen.a * Math.max(1, cam.z > 1.3 ? 1.9 : 1));
    if (!ground || (ground.k !== k && Math.abs(cam.z - 1) < 0.02))
      ground = { canvas: bakeLand(k), k };
    stamps ??= createStamps(Math.min(3, screen.a * 1.2));
    g.fillStyle = '#7fb05c';
    g.fillRect(0, 0, view.width, view.height);
    const q = calm ? 0 : shake.k * Math.max(0, 1 - (now - shake.at) / 240);
    g.save();
    g.translate(view.width / 2, view.height * cam.at);
    g.scale(cam.z, cam.z);
    g.translate(-cam.x + Math.sin(now * 0.9) * q, -cam.y + Math.cos(now * 1.1) * q);
    sight = { screen, field: g.getTransform() };
    // 땅 밖: 왼쪽은 마당, 오른쪽은 숲이 이어진다
    g.fillStyle = YARD;
    g.fillRect(-1200, -1200, 1200 + 450, 1200 * 2 + H);
    g.drawImage(ground.canvas, 0, 0, W, H);
    drawTrails(g, s, now);
    warn(g);
    things(g, stamps);
    drawFumes(g, s, now);
    drawSwing(g, s);
    if (controls.cursor && !pot && s.t >= s.me.heldUntil && !s.me.move)
      drawAim(g, s.me, aimed() ?? s.me.dir, SWORD.reach, 110);
    if (pot) {
      drawBrew(g, pot, now, s.t, (i) => {
        const b = foodSpot(i, view);
        return {
          x: (b.x - view.width / 2) / cam.z + cam.x,
          y: (b.y - view.height * cam.at) / cam.z + cam.y,
        };
      });
      drawBowl(g, s, pot, now);
      if (pot.stage === 'stare') stare(g, s.t - pot.at);
    }
    fx.over(g);
    const box = {
      x: cam.x - view.width / 2 / cam.z,
      y: cam.y - (view.height * cam.at) / cam.z,
      w: view.width / cam.z,
      h: view.height / cam.z,
    };
    for (const o of says) {
      const f = w.folk[o.who];
      drawBubble(g, o.text, f.x, Math.max(box.y + 62, f.y - 26 - f.lift), box);
    }
    g.restore();
    overlay(g);
  }
  /** 눈이 동그래진다 */
  function stare(g: Ctx, age: number) {
    const { me } = s;
    const x = me.x + (age > 550 && !calm ? Math.sin(age / 14) * 1.6 : 0);
    for (const k of [-5, 5]) {
      disc(g, x + k, me.y - 11, 4.6, '#ffffff');
      disc(g, x + k, me.y - 11, 1.9, INK);
    }
    textAt(g, '!', x + 17, me.y - 27, 20, '#d43d3d');
  }
  function warn(g: Ctx) {
    g.save();
    g.translate(AT.x, AT.y);
    for (const m of s.h.mobs)
      if (m.mode === 'wind')
        drawWarn(
          g,
          m.aim,
          m.aim.dir,
          biteOf(m.kind),
          BITE.half,
          Math.min(1, Math.max(0, 1 - (m.until - s.h.t) / KINDS[m.kind].wind)),
        );
    g.restore();
  }
  function things(g: Ctx, st: Stamps) {
    const { me, h } = s;
    const list: { y: number; draw: () => void }[] = [
      { y: 172, draw: () => drawInn(g, now) },
      { y: POT.y + 8, draw: () => drawPotStand(g, now, pot?.stage === 'boil' ? 1 : 0) },
      { y: WELL.y + 4, draw: () => drawWell(g) },
      { y: WELL.y + 5, draw: () => drawThings(g, s, w, now) },
      { y: HEARTH.y + 4, draw: () => drawHearth(g, now) },
      { y: PILE.y + 4, draw: () => drawPile(g, s, now) },
      ...ROCKS.map((r) => ({ y: r.y + 6, draw: () => drawStoneAt(g, r.x, r.y, ROCK_R) })),
      ...s.bells.map((b, i) => ({
        y: i === 5 ? 173 : i === 2 ? PILE.y + 5 : b.y + 6,
        draw: () => drawBell(g, b, now, s.t),
      })),
      ...FOLK.map((who) => ({
        y: w.folk[who].y,
        draw: () => drawFolk(g, w.folk[who], s, now),
      })),
    ];
    const hop = partyHop(s, 3);
    for (const m of h.mobs) {
      const stuck = s.world.stuck.includes(m.id);
      const slip = m.mode === 'held' && !stuck;
      list.push({
        y: m.y + AT.y + (stuck ? 14 : 0) + (m.mode === 'fly' ? 400 : 0),
        draw: () => {
          if (stuck) drawStrings(g, me, placeOf(m));
          g.save();
          g.translate(AT.x, AT.y - (m.mode === 'flat' ? 0 : hop));
          drawMob(g, st, slip ? { ...m, mode: 'down' } : m, h.t, now);
          g.restore();
        },
      });
    }
    const high = (me.move?.lift ?? 0) + w.pose.lift > 2;
    const onRoof = me.y > 100 && me.y < 175 && me.x > 50 && me.x < 190;
    list.push({
      // 졸개 속에 섞여도 내가 보인다
      y: high ? 900 : onRoof ? 174 : me.y + 18,
      draw: () => drawHero(g, s, w, now),
    });
    list.push({
      y: s.pup.body === 'puff' ? 901 : s.pup.body === 'honey' ? me.y + (high ? 900 : 1) : s.pup.y,
      draw: () => drawPuppy(g, s, now),
    });
    list.sort((a, b) => a.y - b.y);
    for (const o of list) o.draw();
  }

  function corner(g: Ctx, text: string) {
    const [x, y] = [view.width - CORNER.x, CORNER.y];
    g.fillStyle = 'rgba(255,246,224,0.94)';
    g.strokeStyle = '#8d6b45';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(x - CORNER.w / 2, y - CORNER.h / 2, CORNER.w, CORNER.h, 12);
    g.fill();
    g.stroke();
    textAt(g, text, x, y, 15, INK, false);
  }
  function overlay(g: Ctx) {
    if (pot) {
      if (pot.stage === 'pick') {
        const full = pot.put.length + pot.flying.length >= 3;
        g.fillStyle = 'rgba(59,42,30,0.42)';
        g.beginPath();
        g.roundRect(view.width / 2 - 126, view.height - 166, 252, 162, 20);
        g.fill();
        for (const [i, f] of FOODS.entries()) {
          const b = foodSpot(i, view);
          const n = pot.put.filter((o) => o === f.body).length;
          g.globalAlpha = full ? 0.5 : 1;
          g.fillStyle = '#fff6e0';
          g.strokeStyle = n > 0 ? NOTES[0] : '#8d6b45';
          g.lineWidth = n > 0 ? 4 : 2;
          g.beginPath();
          g.roundRect(b.x - b.half, b.y - b.half, b.half * 2, b.half * 2, 14);
          g.fill();
          g.stroke();
          emojiAt(g, f.icon, b.x, b.y - 8, 30);
          textAt(g, label(`food.${f.body}`), b.x, b.y + 20, 13, INK, false);
          if (!controls.touch) textAt(g, String(i + 1), b.x - 23, b.y - 22, 12, '#8d6b45', false);
          g.globalAlpha = 1;
        }
        // 셋 가운데 몇을 넣었나
        for (let i = 0; i < 3; i++)
          disc(
            g,
            view.width / 2 + (i - 1) * 22,
            108,
            7,
            i < pot.put.length ? NOTES[0] : 'rgba(255,255,255,0.7)',
          );
        corner(g, label(controls.touch ? 'leave' : 'leaveKey'));
      }
    } else {
      const use = drinkAt !== null ? null : atPot() ? 'brew' : atJar() ? 'water' : null;
      const wait = Math.max(0, Math.min(1, (s.me.ready - s.t) / 700));
      controls.draw(g, {
        attack: { on: true, title: label('attack') },
        dash: { on: wait === 0, title: label('dash'), left: wait },
        ...(use && { eat: { on: true, title: label(use), color: '#e59a00' } }),
        run: { on: controls.running, title: '🏃' },
      });
      corner(g, label('end'));
    }
    if (tip && now < tip.until) textAt(g, tip.text, view.width / 2, 78, 20, INK);
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      body: s.me.body,
      pup: s.pup.body,
      me: { x: s.me.x, y: s.me.y },
      move: s.me.move && { bounces: s.me.move.bounces, lift: s.me.move.lift },
      pot: pot && { put: pot.put, stage: pot.stage },
      rung: s.bells.map((b) => b.rung),
      seen: [...w.seen],
      stuck: s.world.stuck.length,
      downed: s.h.downed,
      view,
    }),
  };
}
export const eatMinigame = defineMinigame<EatPlan, EatResult>('eat', createEatScene, { pad: true });
