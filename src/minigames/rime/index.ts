/**
 * 서리 마을과 첫날 밤(M9-64c)의 맛보기: 강아지를 따라 들어가 밥을 얻어먹고, 나뭇가지를 주워 못가에서 불을 피운다.
 * 질 일도 시간 제한도 없다. 저장도 보상도 없다. 지시서는 docs/design/jobs/rime.md
 */
import { cue, type Cue } from '../../audio/cue';
import type { Ctx } from '../../gfx/figure';
import { drawBubble, drawGuide } from '../../world/art';
import { buildWalkMap, findPath, slide, type Point } from '../../world/walk';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import type { Walk } from '../first/chase';
import { createKit } from '../first/kit';
import { box } from '../together/leakArt';
import { H, HEARTH, HOME, LAND, LINES, PEOPLE, ROADS, START, W, type Person } from './plan';
import { drawTable, SIPS } from './table';
import { createRimeTown, drawTwig, type Folk } from './town';

export interface RimePlan {
  walk: Walk;
}
export interface RimeResult {
  ms: number;
  talked: number;
  twigs: number;
}

const FADE_MS = 450;
/** 마을에서 한눈에 보이는 가장 넓은 폭. 못과 집 몇 채만 담아 사람이 크게 보인다 */
const WIDE = 680;
const NEAR = 54;
const AWAY = 96;
const PUP_SPEED = 215;
/** 말이 넘어가기까지 적어도 이만큼은 보인다 */
const HOLD_MS = 320;
const STRIKES = 3;
/** 불이 붙은 뒤 차례로 일어나는 때 */
const NIGHT = { under: 3000, crack: 4300, run: 5500, stamp: 6400, out: 7900, say: 8700 } as const;
const UNDER_MS = 2700;
/** 불을 밟으러 달려와 서는 자리 */
const RING: Record<Person['id'], Point> = {
  gramps: { x: HEARTH.x - 24, y: HEARTH.y - 20 },
  aunt: { x: HEARTH.x + 20, y: HEARTH.y - 22 },
  jar: { x: HEARTH.x + 14, y: HEARTH.y + 4 },
  kid: { x: HEARTH.x - 14, y: HEARTH.y + 6 },
};
/** 밟고 나서 물러선다 */
const BACK: Record<Person['id'], Point> = {
  gramps: { x: HEARTH.x - 34, y: HEARTH.y - 30 },
  aunt: { x: HEARTH.x + 40, y: HEARTH.y - 34 },
  jar: { x: HEARTH.x + 42, y: HEARTH.y + 24 },
  kid: { x: HEARTH.x - 20, y: HEARTH.y + 34 },
};
/** 서리댁만 밟지 않고 떨어져서 본다 */
const APART: Point = { x: HEARTH.x - 118, y: HEARTH.y - 6 };

type Mode = 'town' | 'meet' | 'table' | 'fire';
type Phase = 'arrive' | 'gather' | 'hearth';
const MEET = ['rime.1', 'ask.1', 'rime.2'] as const;
const TABLE = ['rime.3', 'eat', 'ask.2', 'rime.4', 'rime.5'] as const;
const LAST = ['end.1', 'end.2', 'end.3'] as const;

const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a: Point, b: Point, k: number): Point => ({
  x: a.x + (b.x - a.x) * k,
  y: a.y + (b.y - a.y) * k,
});

export function createRimeScene(plan: RimePlan, ctx: SceneContext<RimeResult>): Scene<RimeResult> {
  const kit = createKit(ctx.labels);
  const { label: L, calm, controls, shake } = kit;
  const map = buildWalkMap(LAND, plan.walk.radius);
  const town = createRimeTown();
  const roads = Object.fromEntries(ROADS.map((r) => [r.id, L(`road.${r.id}`)]));
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let mode: Mode = 'town';
  let phase: Phase = 'arrive';
  let modeAt = 0;
  let dim: { at: number; then(): void } | null = null;
  let done = false;
  const me = { ...START, face: 1, moving: false, back: true };
  const pup = { x: START.x + 26, y: START.y - 4, face: -1, moving: false, sit: false };
  const rime = { ...HOME, face: 1, moving: false };
  const folk: Folk[] = PEOPLE.map((p) => ({ id: p.id, x: p.x, y: p.y, face: 1, step: 0, hop: 0 }));
  const cam = { x: 0, y: 0, set: false };
  let trail: Point[] = findPath(map, pup, { x: HOME.x + 24, y: HOME.y + 4 }) ?? [];
  let talk: { who: Person; at: number } | null = null;
  let bark: { text: string; until: number } | null = null;
  let barked = 0;
  const met = new Set<string>();
  let twigs = ROADS.map((r) => r.twig);
  let dusk = 0;
  /** 이야기의 몇째 마디인가, 언제 넘어왔나 */
  let beat = 0;
  let beatAt = 0;
  let pick = 0;
  let answer = 0;
  let sips = 0;
  let sipAt = -1e9;
  let strikes = 0;
  let litAt = -1;
  const rung = new Set<string>();

  const go = (next: Mode) => {
    mode = next;
    modeAt = beatAt = now;
    beat = 0;
    pick = 0;
    me.moving = false;
  };
  const fade = (then: () => void) => (dim ??= { at: now, then });
  const woof = (key: string, ms = 900) => {
    bark = { text: L(key), until: now + ms };
    if (key === 'bark') cue('woof');
  };
  const result = (): RimeResult => ({
    ms: Math.round(now),
    talked: met.size,
    twigs: ROADS.length - twigs.length,
  });
  /** 가로 폰과 PC에서는 글을 키운다 */
  const big = () => (view.height < 500 ? 1.3 : 1);
  const zoom = () => Math.max(1, view.width / WIDE);
  const pane = (): StageView => ({ width: view.width / zoom(), height: view.height / zoom() });
  const nearPerson = (): (typeof PEOPLE)[number] | null => {
    let best: Person | null = null;
    for (const p of PEOPLE)
      if (far(p, me) < NEAR && (!best || far(p, me) < far(best, me))) best = p;
    return best;
  };
  const canLight = () => phase === 'hearth' && far(me, HEARTH) < 56;
  const goal = (): Point => {
    if (phase === 'arrive') return HOME;
    if (phase === 'hearth') return HEARTH;
    return twigs.reduce((a, b) => (far(b, me) < far(a, me) ? b : a));
  };

  // ── 마디 넘기기 ─────────────────────────────────────

  const script = (): readonly string[] =>
    mode === 'meet' ? MEET : mode === 'table' ? TABLE : mode === 'fire' ? LAST : [];
  const part = (): string => script()[beat] ?? '';
  const sayKey = (): string => (part() === 'rime.4' ? `rime.4${answer ? 'b' : 'a'}` : part());
  function next() {
    beat += 1;
    beatAt = now;
    pick = 0;
    if (beat < script().length) return;
    if (mode === 'meet')
      fade(() => {
        go('table');
        cue('knock');
      });
    else if (mode === 'table') fade(toGather);
    else
      fade(() => {
        done = true;
        ctx.finish(result());
      });
  }
  /** 두 대답의 자리 */
  const askBoxes = () => {
    const w = Math.min(320, view.width - 24);
    const x = (view.width - w) / 2;
    return [0, 1].map((i) => ({ x, y: view.height - 124 + i * 58, w, h: 50 }));
  };
  function stepAsk(input: InputFrame) {
    const { pad } = input;
    if (!pad || now - beatAt < HOLD_MS) return;
    const hit = (p: { x: number; y: number }) =>
      askBoxes().findIndex((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (pad.cursor && hit(pad.cursor) >= 0) pick = hit(pad.cursor);
    let take = -1;
    for (const p of pad.pressed) take = Math.max(take, hit(p));
    for (const k of pad.keyPressed) {
      if (k === 'm1' || k === 'm2') take = k === 'm1' ? 0 : 1;
      else if (k === 'up' || k === 'down') pick = k === 'up' ? 0 : 1;
      else if (k === 'attack' || k === 'item') take = pick;
    }
    if (take < 0) return;
    answer = take;
    cue('pick', take);
    next();
  }
  function stepBeat(input: InputFrame) {
    const key = part();
    if (key.startsWith('ask')) return stepAsk(input);
    if (!kit.pressed(input) || now - beatAt < HOLD_MS) return;
    if (key !== 'eat') {
      cue('tap', -3);
      next();
      return;
    }
    if (sips >= SIPS || now - sipAt < 260) return;
    sips += 1;
    sipAt = now;
    cue(sips === 1 ? 'block' : 'ice1', sips === 1 ? 6 : sips * 2);
    if (sips === 1) shake(5);
  }
  function hush(input: InputFrame) {
    controls.read(input, { bomb: false, pet: false }, now);
    controls.take();
  }

  // ── 강아지 ──────────────────────────────────────────

  function trot(to: Point, dtMs: number, speed: number): boolean {
    const d = far(to, pup);
    const step = (speed * dtMs) / 1000;
    if (Math.abs(to.x - pup.x) > 3) pup.face = Math.sign(to.x - pup.x);
    pup.moving = true;
    if (d <= step) {
      pup.x = to.x;
      pup.y = to.y;
      return true;
    }
    pup.x += ((to.x - pup.x) / d) * step;
    pup.y += ((to.y - pup.y) / d) * step;
    return false;
  }
  function stepPup(dtMs: number) {
    pup.moving = pup.sit = false;
    if (phase === 'gather') {
      const d = far(me, pup);
      if (d > 34) trot(me, dtMs, Math.min(Math.max(plan.walk.speed, (d - 34) * 5), d * 20));
      if (now - barked > 5200) {
        barked = now;
        woof('cold', 1300);
      }
      return;
    }
    // 처음에는 잠깐 냄새를 맡다가 튀어 나간다
    if (phase === 'arrive' && now < 900) return;
    if (trail.length > 0) {
      if (trot(trail[0]!, dtMs, PUP_SPEED)) trail.shift();
      return;
    }
    if (phase === 'arrive') {
      pup.face = -1;
      if (now - barked > 1700) {
        barked = now;
        woof('bark');
      }
      return;
    }
    pup.sit = true;
    pup.face = -1;
    if (now - barked > 2600) {
      barked = now;
      woof('cold', 1300);
    }
  }

  // ── 마을 ────────────────────────────────────────────

  function toGather() {
    go('town');
    phase = 'gather';
    Object.assign(me, { x: HOME.x + 34, y: HOME.y + 14, face: 1, back: false });
    Object.assign(pup, { x: HOME.x + 64, y: HOME.y + 18, face: -1 });
    barked = now - 4300;
    cam.set = false;
  }
  function walk(dtMs: number, mx: number, my: number, run: boolean) {
    const len = Math.hypot(mx, my);
    me.moving = len > 0.1;
    if (!me.moving) return;
    const by = (plan.walk.speed * (run ? plan.walk.runMul : 1) * dtMs) / 1000 / Math.max(1, len);
    const to = slide(map, me, mx * by, my * by);
    me.x = to.x;
    me.y = to.y;
    if (Math.abs(mx) > 0.2) me.face = Math.sign(mx);
    me.back = my < -0.4 && Math.abs(mx) < Math.abs(my);
  }
  function act() {
    if (talk) {
      talk.at += 1;
      if (talk.at >= LINES[talk.who.id]) talk = null;
      else cue('tap', -4);
      return;
    }
    if (canLight()) {
      go('fire');
      bark = null;
      cue('grab');
      return;
    }
    const who = nearPerson();
    if (!who) return;
    talk = { who, at: 0 };
    met.add(who.id);
    me.face = Math.sign(who.x - me.x) || me.face;
    cue('tap', -6);
  }
  function touches(tap: Point): boolean {
    const at = { x: tap.x / zoom() + cam.x, y: tap.y / zoom() + cam.y };
    const who = nearPerson();
    return (canLight() && far(at, HEARTH) < 44) || (who !== null && far(at, who) < 44);
  }
  function stepTown(dtMs: number, input: InputFrame) {
    controls.mates = [];
    controls.roaming = true;
    controls.strides = true;
    controls.strip = false;
    controls.only = ['run', 'eat'];
    controls.read(input, { bomb: false, pet: false }, now);
    const k = controls.take();
    walk(dtMs, k.moveX, k.moveY, controls.running);
    if (talk && far(talk.who, me) > AWAY) talk = null;
    const { tap } = controls;
    if (k.eat || k.attackPressed || (tap && (talk || touches(tap)))) act();
    if (mode !== 'town') return;
    for (const f of folk) f.face = far(f, me) < 120 ? Math.sign(me.x - f.x) || 1 : f.face;
    rime.face = Math.sign(me.x - rime.x) || 1;
    if (phase === 'gather') {
      const got = twigs.find((t) => far(t, { x: me.x, y: me.y + 10 }) < 30);
      if (got) {
        twigs = twigs.filter((t) => t !== got);
        cue('item', ROADS.length - twigs.length);
        if (twigs.length === 0) {
          phase = 'hearth';
          trail = findPath(map, pup, { x: HEARTH.x + 34, y: HEARTH.y }) ?? [HEARTH];
          woof('bark');
          barked = now;
        }
      }
    }
    stepPup(dtMs);
    if (phase === 'arrive' && trail.length === 0 && far(me, rime) < 78) {
      go('meet');
      bark = null;
      me.back = false;
      me.face = Math.sign(rime.x - me.x) || -1;
      pup.sit = false;
      cue('tap', -6);
    }
  }

  // ── 못가의 밤 ───────────────────────────────────────

  function ring(key: string, at: number, t: number, name: Cue, up = 0, jolt = 0) {
    if (t < at || rung.has(key)) return;
    rung.add(key);
    cue(name, up);
    if (jolt) shake(jolt);
  }
  function stepFire(dtMs: number, input: InputFrame) {
    hush(input);
    const near = 1 - Math.exp(-dtMs / 130);
    Object.assign(me, mix(me, { x: HEARTH.x - 58, y: HEARTH.y }, near), { face: 1, back: false });
    Object.assign(pup, mix(pup, { x: HEARTH.x + 62, y: HEARTH.y }, near), {
      face: -1,
      moving: false,
      sit: true,
    });
    if (litAt < 0) {
      if (!kit.pressed(input) || now - beatAt < 200) return;
      strikes += 1;
      beatAt = now;
      cue(strikes < STRIKES ? 'snap' : 'sizzle', strikes);
      if (strikes >= STRIKES) litAt = now;
      return;
    }
    const t = now - litAt;
    ring('deep', NIGHT.under, t, 'roar', -12, 3);
    ring('deep2', NIGHT.under + 900, t, 'thud', -12, 5);
    ring('crack', NIGHT.crack, t, 'crack', -2, 9);
    ring('crack2', NIGHT.crack + 420, t, 'ice0', -4, 5);
    ring('run', NIGHT.run, t, 'knock', 4);
    for (let i = 0; i < 7; i++)
      ring(`stamp${i}`, NIGHT.stamp + i * 210, t, 'thud', -4 + (i % 3) * 2, 3);
    ring('out', NIGHT.out, t, 'sizzle', -4);
    const come = ease((t - NIGHT.run) / (NIGHT.stamp - NIGHT.run));
    const back = ease((t - NIGHT.out) / 600);
    const hops = t > NIGHT.stamp && t < NIGHT.out && !calm;
    for (const [i, f] of folk.entries()) {
      const from = PEOPLE[i]!;
      Object.assign(f, mix(mix(from, RING[f.id], come), BACK[f.id], back));
      const runs = come > 0 && come < 1;
      f.step = runs ? Math.sin(now / 50 + i) : 0;
      f.hop = hops ? Math.abs(Math.sin(now / 105 + i * 0.8)) * 12 : 0;
      f.face = Math.sign((come < 1 ? RING[f.id].x : HEARTH.x) - f.x) || 1;
    }
    Object.assign(rime, mix(HOME, APART, come), { face: 1, moving: come > 0 && come < 1 });
    if (t >= NIGHT.say) {
      if (!rung.has('say')) {
        rung.add('say');
        beatAt = now;
      }
      stepBeat(input);
    }
  }

  const spot = (p: Point): Point => {
    const eye = pane();
    const fit = (at: number, size: number, all: number) =>
      all <= size ? (all - size) / 2 : Math.max(0, Math.min(all - size, at));
    return {
      x: fit(p.x - eye.width / 2, eye.width, W),
      y: fit(p.y - eye.height * 0.48, eye.height, H),
    };
  };
  function look(dtMs: number) {
    const at = spot(
      mode === 'fire'
        ? { x: HEARTH.x, y: HEARTH.y - 44 }
        : mode === 'meet'
          ? mix(me, rime, 0.5)
          : me,
    );
    const k = cam.set ? 1 - Math.exp(-dtMs / (mode === 'town' ? 160 : 320)) : 1;
    cam.x += (at.x - cam.x) * k;
    cam.y += (at.y - cam.y) * k;
    cam.set = true;
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    kit.tick(at);
    controls.place(view.width, view.height);
    if (dim) {
      hush(input);
      me.moving = false;
      if (now - dim.at < FADE_MS) return;
      const { then } = dim;
      dim = null;
      then();
      return;
    }
    const dark = phase === 'arrive' ? 0 : mode === 'fire' ? 1 : 0.22 + (3 - twigs.length) * 0.22;
    dusk += (dark - dusk) * (1 - Math.exp(-dtMs / 1400));
    if (mode === 'town') stepTown(dtMs, input);
    else if (mode === 'fire') stepFire(dtMs, input);
    else {
      hush(input);
      // 마지막 한 숟가락을 마저 보고 넘어간다
      if (part() === 'eat' && sips >= SIPS && now - sipAt > 700) next();
      else stepBeat(input);
    }
    if (mode !== 'table') look(dtMs);
  }

  // ── 그리기 ──────────────────────────────────────────

  function drawAsk(g: Ctx) {
    const key = part();
    textAt(g, L('pick'), view.width / 2, view.height - 142, 14 * big(), '#3b2a1e');
    for (const [i, b] of askBoxes().entries()) {
      box(g, '#3b2a1e', b.x - 2, b.y - 2, b.w + 4, b.h + 4, 13);
      box(g, i === pick ? '#ffe9a8' : '#fff6e0', b.x, b.y, b.w, b.h, 11);
      textAt(
        g,
        `${i + 1}. ${L(`${key}${i ? 'b' : 'a'}`)}`,
        view.width / 2,
        b.y + b.h / 2,
        17 * big(),
        '#3b2a1e',
        false,
      );
    }
  }
  const foot = (g: Ctx, key: string) =>
    textAt(g, L(key), view.width / 2, view.height - 28, 15 * big(), '#3b2a1e');

  function drawWorld(g: Ctx) {
    const at = { x: Math.round(cam.x), y: Math.round(cam.y) };
    const near = mode === 'town' && !talk && !canLight() ? nearPerson() : null;
    const t = litAt < 0 ? -1 : now - litAt;
    const asks = mode === 'meet' && part().startsWith('ask');
    const says = mode === 'meet' ? beat < MEET.length : t >= NIGHT.say && beat < LAST.length;
    const z = zoom();
    const gramps = folk[0]!;
    g.save();
    g.scale(z, z);
    town.draw(g, pane(), at, {
      now,
      calm,
      me,
      pup: {
        ...pup,
        cold: phase !== 'arrive' && (litAt < 0 || t > NIGHT.out),
        joy: phase === 'arrive' && trail.length === 0,
      },
      rime,
      folk,
      twigs: phase === 'gather' ? twigs : [],
      dusk,
      pile: mode === 'fire',
      fire: t < 0 ? 0 : ease(t / 500) * (1 - ease((t - NIGHT.stamp) / (NIGHT.out - NIGHT.stamp))),
      smoke: ease((t - NIGHT.out + 300) / 500),
      under: t < NIGHT.under ? -1 : (t - NIGHT.under) / UNDER_MS,
      crack: ease((t - NIGHT.crack) / 900),
      tag: near && { ...near, name: L(`who.${near.id}`) },
      talk: talk
        ? { who: talk.who, text: L(`say.${talk.who.id}.${talk.at + 1}`) }
        : says && !dim
          ? { who: mode === 'meet' ? rime : gramps, text: L(asks ? MEET[beat - 1]! : sayKey()) }
          : null,
      bark: bark && now < bark.until ? bark.text : null,
      roads,
    });
    if (mode === 'town' && !talk && !dim && far(goal(), me) > 110)
      drawGuide(
        g,
        me.x - at.x,
        me.y - at.y,
        Math.atan2(goal().y - me.y, goal().x - me.x),
        calm ? 0 : now,
      );
    g.restore();
    if (dim) return;
    if (mode === 'fire') {
      if (litAt < 0) foot(g, 'tap');
      else if (says) foot(g, 'next');
      return;
    }
    if (mode === 'meet') {
      if (asks) drawAsk(g);
      else foot(g, 'next');
      return;
    }
    if (phase === 'gather') {
      const mid = view.width / 2;
      box(g, 'rgba(255,246,224,0.94)', mid - 78, 10, 156, 34, 12);
      drawTwig(g, mid - 54, 28, 0.9);
      textAt(
        g,
        `${L('twigs')} ${ROADS.length - twigs.length}/${ROADS.length}`,
        mid + 14,
        28,
        15,
        '#3b2a1e',
        false,
      );
    } else if (phase === 'hearth' && !canLight()) {
      box(g, 'rgba(255,246,224,0.94)', view.width / 2 - 130, 10, 260, 34, 12);
      textAt(g, L('gather'), view.width / 2, 28, 15, '#3b2a1e', false);
    }
    const use = talk ? 'more' : canLight() ? 'light' : near ? 'talk' : null;
    controls.draw(g, {
      run: { on: true, title: L('run'), ...(controls.running && { color: '#e8590c' }) },
      ...(use && { eat: { on: true, title: L(use), beat: kit.beat(use) } }),
    });
  }
  function drawMeal(g: Ctx) {
    drawTable(g, view, { now, calm, sips, since: now - sipAt, clang: L('clang'), bite: L('bite') });
    const key = part();
    if (dim || !key) return;
    if (key.startsWith('ask')) return drawAsk(g);
    if (key === 'eat') {
      if (sips < SIPS) foot(g, 'spoon');
      return;
    }
    const z = Math.min(view.width / 350, view.height / 430, 1.7);
    const q = big();
    g.save();
    g.scale(q, q);
    drawBubble(g, L(sayKey()), view.width / 2 / q, (view.height * 0.4 - 106 * z) / q, {
      x: 0,
      y: 0,
      w: view.width / q,
      h: view.height / q,
    });
    g.restore();
    foot(g, 'next');
  }

  function render(g: Ctx, v: StageView) {
    view = v;
    g.save();
    kit.quake(g);
    if (mode === 'table') drawMeal(g);
    else drawWorld(g);
    g.restore();
    const dark = dim ? (now - dim.at) / FADE_MS : 1 - (now - modeAt) / 500;
    // 만남과 불 피우기는 끊기지 않고 이어진다
    if (dark <= 0 || (!dim && (mode === 'meet' || mode === 'fire'))) return;
    g.fillStyle = `rgba(13,18,34,${Math.min(1, dark).toFixed(3)})`;
    g.fillRect(0, 0, v.width, v.height);
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      mode,
      phase,
      part: part(),
      me: { x: me.x, y: me.y },
      goal: goal(),
      met: [...met],
      talking: talk?.who.id ?? null,
      twigs: twigs.length,
      sips,
      lit: litAt < 0 ? -1 : now - litAt,
      canLight: canLight(),
      dim: dim !== null,
    }),
  };
}

export const rimeMinigame = defineMinigame<RimePlan, RimeResult>('rime', createRimeScene, {
  pad: true,
});
