/**
 * 우기는 잔치 첫 판(M9-110, docs/design/jobs/brag.md): 그날을 겪고, 남이 우기는 대로 바뀌는 그날을 다시 겪고, 끝에는 내가 부풀린다.
 * 저장도 보상도 없다. 규칙은 stall·say·bend·downhill·boast, 여기서는 잇고 소리·멈칫·카메라를 맡는다.
 */
import { createRng } from '../../core/rng';
import type { Look } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { Controls } from '../duel/controls';
import { disc, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { createFx, shout } from '../horde/fx';
import {
  DALLE,
  drawBody,
  drawCrowd,
  drawInk,
  drawNightFeast,
  drawSaying,
  drawTeller,
  NEOKSAL,
  SOLGIT,
} from './art';
import type { Bend, BendOn } from './bend';
import {
  COUNTS,
  HERO as FIGHTER,
  openBoast,
  stepBoast,
  TOOLS,
  YARD,
  type Boast,
  type Tool,
} from './boast';
import {
  applyRun,
  openChase,
  openClimb,
  rollHay,
  RUN,
  stepChase,
  stepClimb,
  type Chase,
  type Climb,
} from './downhill';
import {
  bakeLand,
  onRoad,
  paintClimb,
  paintMarket,
  paintRoad,
  paintYard,
  type Land,
  type RoadView,
} from './paint';
import {
  pickFive,
  SHOE_SAYS,
  STALL_SAYS,
  startTalk,
  stepTalk,
  type Day,
  type Outcome,
  type Say,
  type Talk,
} from './say';
import {
  apply,
  befriend,
  bringHim,
  DOORS,
  MARKET,
  ME,
  openStall,
  stepStall,
  type Stall,
} from './stall';

export interface BragPlan {
  seed: string;
  /** 어디부터: 그날, 넉살이 우긴다, 솔깃, 내 허풍 */
  from: 1 | 2 | 3 | 4;
  /** 앞 판에서 들은 말 */
  seen: readonly string[];
  /** 이 대목만 하고 끝낸다(게임에 넣은 판) */
  only?: boolean;
  /** 그날의 진짜 승패(M9-111). 참말은 이것으로 가린다 */
  won?: boolean;
}
export interface BragResult {
  ms: number;
  /** 그날에 이겼나 */
  day: boolean | null;
  market: boolean | null;
  road: boolean | null;
  boast: { count: number; tool: Tool } | null;
  denied: number;
  caught: number;
  seen: string[];
}
type Stage = 'day' | 'card' | 'again' | 'climb' | 'run' | 'pick' | 'boar';

const INK = '#3b2a1e';
const TIP_MS = 2500;
const INK_MS = 520;
const GOOD = '#4fae5a';
const RED = '#d43d3d';

export function createBragScene(plan: BragPlan, ctx: SceneContext<BragResult>): Scene<BragResult> {
  const calm = isCalm();
  const rng = createRng(plan.seed, 1);
  const label = (key: string) => ctx.labels[key] ?? key;
  const controls = new Controls();
  Object.assign(controls, { roaming: true, strides: true, strip: false });
  const fx = createFx();
  /** 화면에 붙는 것(글자 조각과 웃음) */
  const top = createFx();
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let done = false;
  let stage: Stage = 'day';
  let since = 0;
  let stopUntil = 0;
  let deafUntil = 0;
  let shake = { at: -1e9, k: 0 };
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();
  let line: { who: 'him' | 'her' | 'me'; text: string; until: number } | null = null;
  /** 이 대목이 끝나고 다음으로 넘어가는 때 */
  let coda: { at: number; go: () => void } | null = null;
  let card: { look: Look; key: string; more?: string; go: () => void } | null = null;

  let stall: Stall = openStall(2, true);
  let climb: Climb = openClimb();
  let chase: Chase = openChase();
  let boast: Boast | null = null;
  const day: Day = { won: plan.won ?? true };
  let talk: Talk<Day | null> | null = null;
  let teller: { look: Look; fan: boolean } = { look: NEOKSAL, fan: true };
  /** 말 하나의 결과를 보여 주는 1초 */
  let drama: { text: string; how: Outcome; at: number; to: BendOn[] } | null = null;
  let upAt = 0;
  let caughtAll = 0;
  let deniedAll = 0;
  let first: boolean | null = null;
  let market: boolean | null = null;
  let road: boolean | null = null;
  let wrote: { count: number; tool: Tool } | null = null;
  const pick = { row: 0, count: 1, tool: 0, at: -1e9, taps: [] as Tap[] };
  let rain: { at: number } | null = null;
  let cheer = 0;
  const seen = new Set(plan.seen);
  const cam = { x: 310, y: 260, z: 0.82 };
  let land: ReturnType<typeof bakeLand> | null = null;

  interface Tap {
    x: number;
    y: number;
    w: number;
    h: number;
    go: () => void;
  }

  const stop = (ms: number) => (stopUntil = Math.max(stopUntil, now + ms));
  const jolt = (k: number) => (shake = { at: now, k });
  const hint = (key: string) => {
    if (told.has(key)) return;
    told.add(key);
    tip = { text: label(`tip.${key}`), until: now + TIP_MS };
  };
  const speak = (who: 'him' | 'her' | 'me', key: string, ms = 2300) =>
    (line = { who, text: label(key), until: now + ms });
  const result = (): BragResult => ({
    ms: Math.round(now),
    day: first,
    market,
    road,
    boast: wrote,
    denied: deniedAll,
    caught: caughtAll,
    seen: [...seen],
  });

  function end() {
    done = true;
    ctx.finish(result());
  }

  // ── 대목 잇기 ─────────────────────────────────────────

  function enter(next: Stage) {
    stage = next;
    since = now;
    coda = null;
    line = null;
    drama = null;
    tip = null;
    fx.clear();
    deafUntil = now + 300;
  }
  function show(look: Look, key: string, go: () => void, more?: string) {
    enter('card');
    card = { look, key, go, ...(more && { more }) };
    top.ring('magic', -6);
  }
  function startAgain() {
    enter('again');
    stall = openStall(6, false);
    teller = { look: NEOKSAL, fan: true };
    const list = pickFive(STALL_SAYS, day, seen, rng) as Say<Day | null>[];
    talk = startTalk<Day | null>(list, day, 8000, 2500);
    hint('six');
    ctx.teach?.('claim');
  }
  function startClimb() {
    enter('climb');
    climb = openClimb();
    talk = null;
    hint('pull');
  }
  function startRun() {
    enter('run');
    chase = openChase();
    teller = { look: SOLGIT, fan: false };
    const list = pickFive(SHOE_SAYS, null, seen, rng) as Say<Day | null>[];
    talk = startTalk<Day | null>(list, null, 5500, 3000);
    hint('run');
    ctx.teach?.('chase');
  }
  const startPick = () => {
    enter('pick');
    talk = null;
    pick.row = 0;
  };
  const toShoe = () => show(SOLGIT, 'shoe.open', startClimb);
  const toBoast = () => show(DALLE, 'boast.open', startPick, 'boast.egg');
  if (plan.from === 1) {
    hint('lift');
    ctx.teach?.('day');
  }
  if (plan.from === 2) show(NEOKSAL, 'day2.open', startAgain);
  if (plan.from === 3) toShoe();
  if (plan.from === 4) toBoast();

  // ── 한 걸음 ──────────────────────────────────────────

  const talking = () => talk?.phase === 'up' && (stage === 'again' || stage === 'run');
  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    top.tick(now);
    const boar = stage === 'boar';
    controls.only = talking()
      ? ['eat', 'attack']
      : boar
        ? ['attack', 'dash', 'run']
        : stage === 'day' || stage === 'again'
          ? ['eat', 'run']
          : ['eat'];
    controls.strides = boar || stage === 'day' || stage === 'again';
    controls.stickless = stage === 'pick' || stage === 'card';
    controls.read(input, { bomb: false, pet: false, aim: boar }, now);
    const c = controls.take();
    const len = Math.hypot(c.moveX, c.moveY);
    const use = c.eat && now >= deafUntil;
    if (line && now >= line.until) line = null;
    if (coda && now >= coda.at) return coda.go();
    const s = dt;
    if (stage === 'card') {
      const pressed = controls.started && now - since > 700;
      if (now - since > (card!.more ? 4200 : 2500) || pressed) card!.go();
      return;
    }
    if (stage === 'pick') return choose(input);
    if (now < stopUntil) return;
    let k = 1;
    if (talk && (stage === 'again' || stage === 'run') && !coda) {
      const ready = now - upAt > 260 && talk.phase === 'up';
      const v = stepTalk(
        talk,
        { no: ready && c.eat, yes: ready && c.attackPressed, moving: len > 0.15 },
        s,
      );
      k = v.slow;
      if (v.up) rise(v.up);
      if (v.said) settle(v.said.say, v.said.how);
      if (v.said || v.up) return;
    }
    if (k === 0) return;
    if (stage === 'day' || stage === 'again') {
      const wasUp = talking();
      stepStall(
        stall,
        { x: c.moveX, y: c.moveY, run: controls.running, use: use && !wasUp },
        rng,
        s * k,
      );
      for (const e of stall.events) trade(e);
      stall.events = [];
      if (stage === 'day') lead();
    } else if (stage === 'climb') {
      stepClimb(climb, { go: len, use: use || c.attackPressed }, s);
      for (const e of climb.events) uphill(e);
      climb.events = [];
    } else if (stage === 'run') {
      stepChase(chase, { x: c.moveX, y: c.moveY, use: use && !talking() }, rng, s * k);
      for (const e of chase.events) downhill(e);
      chase.events = [];
    } else if (boast) {
      const { cursor } = controls;
      const me = toScreen(boast.me);
      stepBoast(
        boast,
        {
          x: c.moveX,
          y: c.moveY,
          run: controls.running,
          roll: c.dash,
          hit: c.attackPressed || c.attackHeld,
          aim: cursor ? Math.atan2(cursor.y - me.y + 12, cursor.x - me.x) : null,
        },
        rng,
        s,
      );
      for (const e of boast.events) fight(e);
      boast.events = [];
    }
  }

  /** 그날의 처음: 첫 손님이 가면 넉살이 좌판을 밀고 나온다 */
  function lead() {
    if (stall.me.hold) hint('drop');
    if (stall.himIn || stall.me.sold === 0 || coda) return;
    const g = stall.guests[0];
    if (g && Math.hypot(g.x - stall.me.stall.x, g.y - stall.me.stall.y) < 90) return;
    bringHim(stall);
    fx.cloud(stall.him, 34);
    fx.ring('thud');
    jolt(5);
    speak('him', 'day.hi', 3000);
    hint('first');
  }

  // ── 말 ──────────────────────────────────────────────

  function rise(say: Say<Day | null>) {
    upAt = now;
    seen.add(say.id);
    drama = null;
    line = null;
    tip = null;
    top.ring('tap');
    top.ring('swing', 4);
    jolt(2);
  }
  function settle(say: Say<Day | null>, how: Outcome) {
    const bends: readonly Bend[] =
      how === 'denied'
        ? say.back
        : how === 'landed'
          ? say.pass
          : how === 'caught'
            ? [{ kind: 'shy', on: 'me' }]
            : [];
    const to = [...new Set(bends.map((b) => b.on))];
    drama = { text: label(`say.${say.id}`), how, at: now, to };
    if (stage === 'again') apply(stall, bends);
    else applyRun(chase, bends);
    const friend = how === 'denied' || how === 'vanished';
    if (friend) {
      if (stage === 'again') befriend(stall);
      else rollHay(chase);
      top.word({ x: view.width * 0.72, y: band() + 84 }, label('friend'), 19, '#ff8fb0', 0);
    }
    deafUntil = now + (how === 'vanished' ? 750 : 1250);
    stop(how === 'vanished' ? 380 : 880);
    if (how === 'denied') {
      deniedAll++;
      jolt(7);
      top.ring('heavy');
      top.ring('snap');
      top.burst({ x: view.width * 0.55, y: 52 }, '#fff6e0', 16, 210, 5);
    } else if (how === 'landed') {
      jolt(7);
      top.ring('thud');
    } else if (how === 'caught') {
      caughtAll++;
      jolt(4);
      top.ring('no');
      for (let i = 0; i < 6; i++) top.note(i);
    } else top.ring('good', 2);
    const kind = bends[0]?.kind;
    if (kind === 'small' || kind === 'light' || kind === 'fly') fx.ring('magic', 7);
    else if (kind && kind !== 'shy') fx.ring('magic', -5);
  }

  // ── 일어난 일 ─────────────────────────────────────────

  function trade(e: Stall['events'][number]) {
    const { me } = stall;
    switch (e.type) {
      case 'coming':
        fx.ring('knock', -6);
        return;
      case 'enter':
        fx.ring('knock', -3);
        return;
      case 'lift':
        fx.ring('grab', e.side === 'me' ? 0 : -5);
        return;
      case 'drop':
        fx.ring('thud', e.side === 'me' ? 5 : 0);
        return;
      case 'far':
        fx.word(me, label('far'), 17, '#fff6e0', 40);
        return;
      case 'sold': {
        const mine = e.side === 'me';
        fx.ring('coin', mine ? e.n : -6);
        const goby = stage === 'day' && !stall.himIn;
        const word = goby ? 'goby' : 'sold';
        fx.word(e, label(word), goby ? 24 : 20, mine ? '#ffd43b' : '#e0a6d6', 34);
        fx.burst(e, '#ffd43b', mine ? 9 : 4, 130, 5, mine);
        if (mine) jolt(2);
        return;
      }
      case 'flat':
        fx.ring('hurt');
        fx.word(me, label('flat'), 20, '#fff6e0', 20);
        return;
      case 'fall':
        jolt(8);
        fx.ring('thud', -4);
        fx.cloud(e.side === 'me' ? me : stall.him, 30);
        return;
      case 'back':
        fx.ring('grab', 4);
        fx.ring('item');
        return;
      case 'end': {
        const won = e.side === 'me';
        fx.ring(won ? 'great' : 'lost');
        if (won) fx.burst(me, '#ffd43b', 16, 210, 7, true);
        const that = stage === 'day';
        speak('him', `${that ? 'day' : 'day2'}.${won ? 'won' : 'lost'}`, 2600);
        if (that) {
          day.won = first = won;
          if (won) {
            fx.word({ x: me.x, y: me.y - 26 }, label('coin'), 24, '#ffd43b', 34);
            fx.ring('coin', 7);
          }
          coda = {
            at: now + 2700,
            go: () => (plan.only ? end() : show(NEOKSAL, 'day2.open', startAgain)),
          };
        } else {
          market = won;
          coda = { at: now + 2700, go: () => (plan.only ? end() : toShoe()) };
        }
        return;
      }
    }
  }
  function uphill(e: Climb['events'][number]) {
    switch (e) {
      case 'come':
        top.ring('good', 4);
        return speak('her', 'shoe.push', 2600);
      case 'top':
        return speak('her', 'shoe.ask', 2600);
      case 'baby':
        top.ring('item');
        return hint('rock');
      case 'rock':
        top.ring('bell', climb.rocked * 2 - 4);
        top.word({ x: view.width * 0.52, y: view.height * 0.5 }, label('rock'), 20, '#fff6e0', 10);
        return;
      case 'creak':
        top.ring('sizzle');
        top.word({ x: view.width * 0.3, y: view.height * 0.5 }, label('creak'), 26, '#fff6e0', 20);
        return;
      case 'throw':
        top.ring('throw');
        jolt(5);
        return speak('her', 'shoe.bye', 2200);
      case 'done':
        return startRun();
    }
  }
  function downhill(e: Chase['events'][number]) {
    const at = (x: number, y: number) => onRoad(chase, roadView(), x, y);
    switch (e.type) {
      case 'arm':
        fx.ring('swing', -4);
        return;
      case 'throw':
        fx.ring('throw');
        return;
      case 'slip':
        jolt(5);
        fx.ring('dash', -5);
        fx.word(at(e.x, e.at), label('oops'), 22, '#fff6e0', 30);
        return;
      case 'grab':
        fx.ring('grab', 3);
        fx.burst(at(e.x, e.at), '#ffd43b', 7, 130, 5, true);
        return;
      case 'hay':
        fx.ring('thud', 3);
        fx.burst(at(chase.her.x, chase.her.at), '#e6c05a', 9, 150, 4);
        return;
      case 'bundle': {
        stop(60);
        jolt(6);
        fx.ring('grab');
        fx.ring('good', e.n * 2);
        const p = at(e.x, e.at);
        fx.word(p, `${label('bundle')} ${e.n}`, 26, '#ffd43b', 46);
        fx.burst(p, '#ffd43b', 12, 190, 6, true);
        return;
      }
      case 'end':
        road = e.won;
        fx.ring(e.won ? 'great' : 'lost');
        speak('her', e.won ? 'shoe.won' : 'shoe.lost', 3000);
        coda = { at: now + 3100, go: toBoast };
        return;
    }
  }
  function fight(e: Boast['events'][number]) {
    switch (e.type) {
      case 'enter':
        fx.ring('crack', -4);
        fx.burst(e, '#a87840', 9, 170, 5);
        jolt(4);
        return;
      case 'paw':
        fx.ring('dig', -3);
        return;
      case 'dash':
        fx.ring('roar', 3);
        return;
      case 'wall':
        fx.ring('thud');
        fx.cloud(e, 22);
        jolt(3);
        return;
      case 'swing':
        fx.ring('swing');
        return;
      case 'hit':
        stop(35);
        if (boast!.tool === 'ladle') {
          fx.ring('bell', 5);
          fx.word(e, label('rung'), 18, '#e9ecef', 34);
        } else fx.ring('hit');
        fx.burst(e, '#ffd43b', 5, 140, 5, true);
        return;
      case 'bump':
        stop(120);
        jolt(14);
        fx.ring('heavy');
        fx.ring('crack');
        fx.wave(e, 70, '#fff3bf', 9);
        fx.burst(e, '#ffd43b', 16, 240, 8, true);
        fx.word(e, label('bump'), 34, '#ffd43b', 40);
        return;
      case 'fall':
        stop(60);
        fx.ring('great', -4 + boast!.down);
        jolt(6);
        return;
      case 'hurt':
        stop(70);
        jolt(9);
        fx.ring('hurt');
        fx.burst(e, '#ffffff', 8, 170, 6);
        return;
      case 'bite':
        fx.ring('bite');
        return;
      case 'roll':
        fx.ring('dash');
        return;
      case 'end':
        if (e.won) {
          // 온 마을이 잠깐 아무 말도 못 한다
          coda = {
            at: now + 1300,
            go: () => {
              cheer = now;
              top.ring('tap', -5);
              coda = {
                at: now + 1100,
                go: () => {
                  top.ring('won');
                  top.ring('great');
                  coda = {
                    at: now + 2400,
                    go: end,
                  };
                },
              };
            },
          };
        } else {
          rain = { at: now };
          top.ring('lost');
          for (let i = 0; i < 12; i++) top.note(i);
          coda = {
            at: now + 3200,
            go: () => {
              rain = null;
              startPick();
            },
          };
        }
        return;
    }
  }

  // ── 붓 ──────────────────────────────────────────────

  function choose(input: InputFrame) {
    const { pad } = input;
    if (now - since < 300) return;
    const p = pad?.pressed[0];
    if (p)
      for (const o of pick.taps)
        if (Math.abs(p.x - o.x) <= o.w / 2 && Math.abs(p.y - o.y) <= o.h / 2) return o.go();
    for (const k of pad?.keyPressed ?? []) {
      if (k === 'up' || k === 'down')
        pick.row = Math.max(0, Math.min(1, pick.row + (k === 'up' ? -1 : 1)));
      const step = k === 'left' ? -1 : k === 'right' ? 1 : 0;
      if (step && pick.row === 0) setCount(pick.count + step);
      if (step && pick.row === 1) setTool(pick.tool + step);
      if (k === 'attack' || k === 'item') return write();
    }
  }
  const setCount = (i: number) => {
    pick.count = Math.max(0, Math.min(2, i));
    pick.row = 0;
    pick.at = now;
    top.ring('tap', pick.count * 5);
    if (pick.count === 2) top.ring('roar', 8);
  };
  const setTool = (i: number) => {
    pick.tool = Math.max(0, Math.min(2, i));
    pick.row = 1;
    top.ring('tap', 3 + pick.tool);
  };
  function write() {
    wrote = { count: COUNTS[pick.count]!, tool: TOOLS[pick.tool]! };
    top.ring('magic');
    boast = openBoast(wrote.count, wrote.tool);
    cheer = 0;
    enter('boar');
    if (wrote.count > 1) hint('boar');
    ctx.teach?.('boar');
  }

  // ── 그리기 ────────────────────────────────────────────

  /** 우기는 이가 앉은 위쪽 띠의 높이 */
  const band = () => (stage === 'again' || stage === 'run' ? 108 : 0);
  const roadView = (): RoadView => {
    const y = view.height < 520 ? view.height * 0.83 : view.height * 0.71;
    return { w: view.width, h: view.height, y, k: (y - band() - 74) / 300 };
  };
  const toScreen = (p: Point): Point => ({
    x: (p.x - cam.x) * cam.z + view.width / 2,
    y: (p.y - cam.y) * cam.z + band() + (view.height - band()) / 2,
  });
  function follow(kind: Land, p: Point) {
    const wide = view.height < 520;
    const h = view.height - band();
    const [w0, h0] = kind === 'market' ? [MARKET.w, MARKET.h] : [YARD, YARD];
    cam.z = kind === 'market' ? (wide ? 0.88 : 0.84) : wide ? 0.88 : 0.86;
    const half = { x: view.width / 2 / cam.z, y: h / 2 / cam.z };
    const fit = (v: number, a: number, b: number, half: number, lean: number) =>
      b - a < half * 2
        ? (a + b) / 2 + (half - (b - a) / 2) * lean
        : Math.max(a + half, Math.min(b - half, v));
    const roof = kind === 'market' ? (band() ? 22 : -18) : -30;
    cam.x = fit(p.x, -14, w0 + 14, half.x, 0);
    // 폰에서는 단추에 덜 가리게 위로 붙인다
    cam.y = fit(p.y, roof, h0 + 8, half.y, 1);
  }
  const glow = (on: BendOn) =>
    drama?.to.includes(on) ? Math.max(0, 1 - Math.abs(now - drama.at - 620) / 420) : 0;
  function targetAt(on: BendOn): Point {
    if (stage === 'run') {
      const o = on === 'me' ? chase.me : chase.her;
      const p = onRoad(chase, roadView(), o.x, o.at);
      return { x: p.x, y: p.y - 24 };
    }
    const o = on === 'me' || on === 'myStall' ? stall.me : stall.him;
    const at = on === 'me' || on === 'them' || o.hold ? o : o.stall;
    const p = toScreen(at);
    return { x: p.x, y: p.y - 18 };
  }

  function ground(g: Ctx, kind: Land) {
    const k = Math.min(2, g.getTransform().a * cam.z);
    if (land?.kind !== kind || land.k !== k) land = bakeLand(kind, k);
    return land;
  }
  function render(g: Ctx, next: StageView) {
    view = next;
    controls.place(view.width, view.height);
    const [w, h] = [view.width, view.height];
    const b = band();
    const q = calm ? 0 : shake.k * Math.max(0, 1 - (now - shake.at) / 240);
    const [sx, sy] = [Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q];
    if (stage === 'card') {
      drawCardStage(g);
      return;
    }
    if (stage === 'pick') return drawPick(g);
    if (b) drawNightFeast(g, w, b + 40, now);
    g.save();
    if (b) {
      g.beginPath();
      g.rect(0, b, w, h - b);
      g.clip();
    }
    if (stage === 'climb') {
      g.translate(sx, sy);
      paintClimb(g, climb, w, h, now, calm);
    } else if (stage === 'run') {
      g.translate(sx, sy);
      paintRoad(g, chase, roadView(), glow);
      fx.over(g);
    } else {
      const kind = stage === 'boar' ? 'yard' : 'market';
      follow(kind, stage === 'boar' ? boast!.me : stall.me);
      const base = ground(g, kind);
      g.translate(w / 2 + sx, b + (h - b) / 2 + sy);
      g.scale(cam.z, cam.z);
      g.translate(-cam.x, -cam.y);
      g.drawImage(base.canvas, base.x, base.y, base.w, base.h);
      if (stage === 'boar') paintYard(g, boast!, now, cheer);
      else paintMarket(g, stall, label, glow);
      fx.over(g);
    }
    g.restore();
    if (b) {
      drawInk(g, 0, b, w, h - b);
      drawCrowd(g, w - 96, b - 1, now, w > 500 ? 11 : 6);
      feast(g);
    }
    scores(g);
    if (stage === 'day' || stage === 'again') doors(g);
    speech(g);
    links(g);
    top.over(g);
    if (rain) letters(g);
    if (cheer) {
      const age = now - cheer;
      shout(g, label('real'), w / 2, h * 0.24, age > 1100 ? 38 : 22, '#fff6e0');
    }
    if (tip && now < tip.until && !talking())
      textAt(g, tip.text, w / 2, b + (stage === 'climb' ? 62 : h < 520 ? 62 : 84), 18, INK);
    buttons(g);
    ink(g);
  }

  /** 상 앞의 우기는 이와 그 말 */
  function feast(g: Ctx) {
    const y = band() - 26;
    const hurt = drama?.how === 'denied' && now - drama.at < 1000;
    drawTeller(g, teller.look, 46, y, now, {
      talk: talking() ?? false,
      hurt: hurt ?? false,
      fan: teller.fan,
    });
    const [x0, x1] = [92, view.width > 500 ? 430 : view.width - 8];
    if (talking()) {
      const age = now - upAt;
      const k = age < 130 ? (age / 130) * 1.2 : 1.2 - Math.min(0.2, (age - 130) / 600);
      drawSaying(g, label(`say.${talk!.list[talk!.i]!.id}`), x0, x1, y - 34, Math.min(1.06, k));
      if (talk!.i === 0 && stage === 'again') {
        textAt(g, label('tip.wait'), view.width / 2, band() + 30, 18, INK);
        textAt(g, label('tip.lie'), view.width / 2, band() + 54, 18, RED);
      }
      if (talk!.i > 0) {
        // 걸으면 줄어드는 시간
        g.fillStyle = 'rgba(255,246,224,0.35)';
        g.fillRect(x0 + 8, y - 7, 150, 5);
        g.fillStyle = '#ffd43b';
        g.fillRect(x0 + 8, y - 7, 150 * Math.max(0, talk!.left / 2400), 5);
      }
    }
    if (!drama || now - drama.at > 1000) return;
    const q = (now - drama.at) / 1000;
    if (drama.how === 'denied') {
      // 글자가 조각나 말한 이의 머리로 쏟아진다
      const chars = [...drama.text.replaceAll(' ', '')];
      for (const [i, ch] of chars.entries()) {
        const k = Math.min(1, Math.max(0, q * 1.9 - (i % 5) * 0.09));
        const x = x0 + 20 + i * 17 + (46 + ((i * 13) % 34) - 17 - x0 - 20 - i * 17) * k;
        const yy = y - 34 - Math.sin(k * Math.PI) * 26 + k * k * (24 - (i % 3) * 8);
        g.save();
        g.translate(x, yy);
        g.rotate(k * (i % 2 ? 2.4 : -1.9));
        textAt(g, ch, 0, 0, 19, RED);
        g.restore();
      }
      if (q < 0.7) shout(g, label('no'), view.width / 2, band() + 46, 34, '#ff6b5a');
    } else if (drama.how === 'vanished') {
      g.globalAlpha = Math.max(0, 1 - q * 1.6);
      for (let i = 0; i < 9; i++)
        disc(g, x0 + 20 + i * 24, y - 34 - q * 30 - (i % 3) * 6, 12 + q * 14, '#e8e0d0');
      g.globalAlpha = 1;
      textAt(g, label('recall'), x0 + 100, y - 30, 18, GOOD);
    } else if (drama.how === 'caught') {
      // 장부를 펼쳐 보인다
      const k = Math.min(1, q * 5);
      g.save();
      g.translate(view.width / 2 + 20, band() + 40);
      g.scale(k, 1);
      g.fillStyle = '#fff6e0';
      g.strokeStyle = '#8a5a2c';
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(-122, -30, 244, 66, 6);
      g.fill();
      g.stroke();
      textAt(g, label('written'), 0, -10, 20, RED, false);
      textAt(g, drama.text, 0, 16, 15, INK, false);
      g.restore();
    }
  }
  /** 떨어진 말에서 바뀐 것까지 이어지는 흰 줄 */
  function links(g: Ctx) {
    if (!drama || drama.to.length === 0 || drama.how === 'caught') return;
    const age = now - drama.at;
    if (age > 1000) return;
    const from = { x: drama.how === 'denied' ? 46 : view.width * 0.55, y: band() - 50 };
    for (const on of drama.to) {
      const to = targetAt(on);
      const k = Math.min(1, age / 300);
      if (drama.how === 'landed' && age < 700) {
        // 말이 그 자리로 쿵
        const at = {
          x: Math.max(110, Math.min(view.width - 110, from.x + (to.x - from.x) * k)),
          y: from.y + (to.y - from.y) * k * k,
        };
        const size = k < 1 ? 22 : 24 - Math.min(6, (age - 300) / 50);
        shout(g, drama.text, at.x, at.y, size, '#fff6e0');
      }
      const m = Math.max(0, Math.min(1, (age - 180) / 260));
      g.globalAlpha = age > 700 ? 1 - (age - 700) / 300 : 1;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(from.x, from.y);
      g.lineTo(from.x + (to.x - from.x) * m, from.y + (to.y - from.y) * m);
      if (m > 0) g.stroke();
      g.globalAlpha = 1;
    }
  }
  /** 점수·목숨 뒤의 종이 */
  function plate(g: Ctx, x: number, y: number, w: number, color: string) {
    g.fillStyle = 'rgba(255,246,224,0.92)';
    g.strokeStyle = color;
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x - w / 2, y - 17, w, 34, 12);
    g.fill();
    g.stroke();
  }
  function scores(g: Ctx) {
    // 말이 맞부딪치는 동안은 그것만 보이게
    if (talking() || (drama && drama.how !== 'vanished' && now - drama.at < 1000)) return;
    const y = band() + (band() ? 26 : 30);
    const w = view.width;
    if ((stage === 'day' || stage === 'again') && stall.himIn) {
      const tag = (x: number, key: string, n: number, color: string) => {
        plate(g, x, y, 104, color);
        textAt(g, `${label(key)} ${n}/${stall.goal}`, x, y + 1, 18, color, false);
      };
      tag(74, 'me', stall.me.sold, '#2f6f8f');
      tag(w - 74, 'him', stall.him.sold, '#8a3f7a');
    } else if (stage === 'run') {
      for (let i = 0; i < RUN.need; i++)
        disc(g, 24 + i * 22, y, 8, i < chase.back ? '#e59a00' : 'rgba(255,255,255,0.7)');
      const left = Math.max(0, 1 - chase.t / RUN.limit);
      textAt(g, label('limit'), w - 130, y, 14, INK);
      g.fillStyle = 'rgba(59,42,30,0.35)';
      g.fillRect(w - 94, y - 4, 80, 8);
      g.fillStyle = left < 0.25 ? RED : '#4b8fbf';
      g.fillRect(w - 94, y - 4, 80 * left, 8);
    } else if (stage === 'boar') {
      plate(g, 72, y, 128, '#b08a55');
      plate(g, w - 46, y, 72, '#b08a55');
      for (let i = 0; i < FIGHTER.lives; i++)
        textAt(g, '♥', 24 + i * 24, y + 1, 24, i < boast!.me.lives ? RED : '#b8ab98');
      textAt(g, `${boast!.down} / ${boast!.count}`, w - 46, y + 1, 20, INK, false);
    }
  }
  /** 화면 밖의 문으로 손님이 온다 */
  function doors(g: Ctx) {
    if (!stall.next.told || stall.end) return;
    const p = toScreen(DOORS[stall.next.door]!);
    const x = Math.max(44, Math.min(view.width - 44, p.x));
    const y = Math.max(band() + 60, Math.min(view.height - 40, p.y - 30));
    const k = calm ? 0 : Math.sin(now / 90) * 3;
    textAt(g, label('steps'), x, y + k, 15, '#a5611a');
  }
  function speech(g: Ctx) {
    if (!line || talking()) return;
    const box = { x: 0, y: band(), w: view.width, h: view.height - band() };
    let at: Point = { x: 60, y: 80 };
    if (stage === 'run') at = { x: view.width / 2, y: band() + 118 };
    else if (stage === 'climb') at = { x: view.width * 0.52, y: view.height * 0.42 };
    else {
      const o = toScreen(line.who === 'me' ? stall.me : stall.him);
      at = { x: o.x, y: o.y - 48 };
    }
    const x = Math.max(30, Math.min(view.width - 30, at.x));
    drawBubble(g, line.text, x, Math.max(band() + 96, at.y), box);
  }
  function buttons(g: Ctx) {
    if (rain || cheer || coda) return controls.draw(g, {});
    const beat = calm ? 1.12 : 1.13 + Math.max(0, Math.sin(now / 95)) * 0.07;
    if (talking()) {
      controls.draw(g, {
        eat: { on: true, title: label('no'), color: RED, beat },
        attack: { on: true, title: label('yes'), color: '#5b8f5f', beat: 0.84 },
      });
      return;
    }
    if (stage === 'boar') {
      const wait = Math.max(0, 1 - (boast!.t - boast!.me.rollAt) / FIGHTER.wait);
      controls.draw(g, {
        attack: { on: true, title: label('hit') },
        dash: { on: wait === 0, title: label('dash'), left: wait },
        run: { on: controls.running, title: '🏃' },
      });
      return;
    }
    if (stage === 'climb') {
      const on = climb.phase === 'rock';
      controls.draw(g, on ? { eat: { on, title: label('rock'), color: '#d9688a', beat } } : {});
      return;
    }
    if (stage === 'run') {
      const near = chase.items.some(
        (p) => chase.t >= p.lands && p.at - chase.me.at > -14 && p.at - chase.me.at < 90,
      );
      controls.draw(g, {
        eat: { on: near, title: label('grab'), color: '#e59a00', beat: near ? beat : 1 },
      });
      return;
    }
    const { me } = stall;
    const close = me.hold || Math.hypot(me.x - me.stall.x, me.y - me.stall.y) < ME.reach;
    controls.draw(g, {
      eat: {
        on: close && !me.act,
        title: label(me.hold ? 'drop' : 'lift'),
        color: '#e59a00',
      },
      run: { on: controls.running, title: '🏃' },
    });
  }
  /** 진 허풍: 온 마을의 '아니거든!'이 나를 묻는다 */
  function letters(g: Ctx) {
    const age = now - rain!.at;
    const at = toScreen(boast!.me);
    for (let i = 0; i < 30; i++) {
      const k = Math.min(1, Math.max(0, (age - i * 55) / 420));
      if (k <= 0) continue;
      const x = at.x + (((i * 47) % 150) - 75) * (1 - i / 60);
      const y = -30 + (at.y + 12 - (i / 30) * 86 + 30) * k * k;
      g.save();
      g.translate(Math.max(66, Math.min(view.width - 66, x)), y);
      g.rotate((((i * 29) % 11) - 5) * 0.09);
      textAt(g, label('no'), 0, 0, 20 + (i % 3) * 4, i % 2 ? RED : INK);
      g.restore();
    }
  }
  /** 먹물이 번졌다 걷힌다 */
  function ink(g: Ctx) {
    const age = now - since;
    if (age < INK_MS) blot(g, 1 - age / INK_MS);
  }
  function blot(g: Ctx, k: number) {
    const [w, h] = [view.width, view.height];
    const r = Math.hypot(w, h) * 0.62 * k;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      disc(g, w / 2 + Math.cos(a) * r * 0.42, h / 2 + Math.sin(a) * r * 0.42, r * 0.7, '#2b2118');
    }
  }
  function drawCardStage(g: Ctx) {
    const [w, h] = [view.width, view.height];
    const c = card!;
    drawNightFeast(g, w, h, now);
    const age = now - since;
    const y = h * 0.62;
    drawCrowd(g, w, y - 46, now, w > 500 ? 13 : 8, 0.12);
    drawBody(g, c.look, w / 2, y, now, { size: 3, face: Math.sin(now / 900) * 0.4 });
    g.fillStyle = '#8a5a2c';
    g.fillRect(0, y - 12, w, h);
    g.fillStyle = '#6b4520';
    g.fillRect(0, y - 12, w, 6);
    // 상 위의 잔치 장부와 붓
    g.save();
    g.translate(w / 2, y + 62);
    g.fillStyle = '#fff6e0';
    g.strokeStyle = '#5b3a1c';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(-86, -36, 172, 78, 5);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(0, -36);
    g.lineTo(0, 42);
    g.stroke();
    g.strokeStyle = 'rgba(59,42,30,0.45)';
    g.lineWidth = 2.5;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      g.moveTo(-74, -20 + i * 15);
      g.lineTo(-14 - ((i * 17) % 20), -20 + i * 15);
    }
    g.stroke();
    g.restore();
    const second = c.more && age > 2300;
    const box = { x: 0, y: 0, w, h };
    drawBubble(g, label(second ? c.more! : c.key), w / 2, y - 138, box);
    if (second) drawBody(g, NEOKSAL, w * 0.17, y - 10, now, { size: 1.6, face: 1 });
    ink(g);
    const left = (c.more ? 4200 : 2500) - age;
    if (left < INK_MS) blot(g, 1 - Math.max(0, left) / INK_MS);
  }
  function drawPick(g: Ctx) {
    const [w, h] = [view.width, view.height];
    drawNightFeast(g, w, h, now);
    pick.taps = [];
    const wide = h < 520;
    const y0 = wide ? 74 : 150;
    const x = w / 2;
    // 온 마을의 소리
    const age = now - pick.at;
    const crowdY = h - (wide ? 24 : 44);
    drawCrowd(g, w, crowdY, now, w > 500 ? 14 : 8, age < 900 ? 0.3 + pick.count * 0.35 : 0);
    if (age < 1100)
      shout(
        g,
        label(`crowd.${COUNTS[pick.count]!}`),
        x,
        crowdY - 58,
        18 + pick.count * 8,
        '#fff6e0',
      );
    g.fillStyle = '#fff6e0';
    g.strokeStyle = '#8a5a2c';
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(x - 166, y0 - 46, 332, 308, 10);
    g.fill();
    g.stroke();
    textAt(g, label('boast.a'), x, y0 - 12, 26, INK, false);
    const row = (y: number, keys: string[], at: number, on: boolean, go: (i: number) => void) => {
      for (const [i, key] of keys.entries()) {
        const bx = x + (i - 1) * 106;
        const sel = i === at;
        g.fillStyle = sel ? '#e59a00' : '#f1e3c4';
        g.strokeStyle = sel && on && !controls.touch ? RED : '#b08a55';
        g.lineWidth = sel ? 4 : 2;
        g.beginPath();
        g.roundRect(bx - 49, y - 25, 98, 50, 12);
        g.fill();
        g.stroke();
        textAt(g, label(key), bx, y + 1, 21, sel ? '#fff' : INK, false);
        pick.taps.push({ x: bx, y, w: 104, h: 56, go: () => go(i) });
      }
    };
    row(
      y0 + 42,
      COUNTS.map((n) => `count.${n}`),
      pick.count,
      pick.row === 0,
      setCount,
    );
    row(
      y0 + 106,
      TOOLS.map((n) => `tool.${n}`),
      pick.tool,
      pick.row === 1,
      setTool,
    );
    textAt(g, label('boast.z'), x, y0 + 158, 26, INK, false);
    g.fillStyle = '#c0582b';
    g.beginPath();
    g.roundRect(x - 92, y0 + 186, 184, 54, 15);
    g.fill();
    textAt(g, label('write'), x, y0 + 214, 21, '#fff', false);
    pick.taps.push({ x, y: y0 + 213, w: 190, h: 60, go: write });
    ink(g);
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      stage,
      up: talking() ? { id: talk!.list[talk!.i]!.id, i: talk!.i, left: talk!.left } : null,
      day: { ...day },
      stall: {
        t: stall.t,
        me: { x: stall.me.x, y: stall.me.y, hold: stall.me.hold, sold: stall.me.sold },
        him: { x: stall.him.x, y: stall.him.y, sold: stall.him.sold },
        guests: stall.guests.map((p) => ({ x: p.x, y: p.y, mode: p.mode })),
      },
      raw: { stall, chase, boast },
      climb: climb.phase,
      run: { t: chase.t, back: chase.back, gap: chase.her.at - chase.me.at },
      boar: boast && { down: boast.down, lives: boast.me.lives, end: boast.end },
      taps: pick.taps.map((o) => ({ x: o.x, y: o.y })),
      view,
    }),
  };
}
export const bragMinigame = defineMinigame<BragPlan, BragResult>('brag', createBragScene, {
  pad: true,
});
