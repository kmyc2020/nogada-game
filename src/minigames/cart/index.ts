/**
 * 수레 길(M9-84). 첫 판은 같은 대숲을 강아지 → 자란 강아지 → 숯돼지와 흰 범으로 세 번 지나고,
 * 게임에서는 내 물건을 싣고 숲 하나나 셋을 한 번에 지난다(trip.ts).
 * 규칙은 world.ts. 여기서는 길을 잇고, 그림·소리·멈칫·안내를 맡는다. 돈은 코어가 센다.
 */
import { cue } from '../../audio/cue';
import type { DuelPlan } from '../../core/duel';
import { PACK_MATES, type MateDef } from '../../core/duelMate';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPet, isGrand, type PetPose } from '../../gfx/pet';
import { drawBubble, drawGround, drawProp } from '../../world/art';
import type { Point } from '../../world/walk';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls, type ButtonId, type ButtonLook } from '../duel/controls';
import { disc, foeAt, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { drawBamboo, paintAir } from '../field/draw';
import { fieldWalk } from '../field/map';
import { createArrival, type Arrival } from './arrive';
import { drawBundle, drawCart, drawClaw, drawRough, drawThief, topOf } from './art';
import { createLoading, type Loading } from './load';
import {
  awake,
  CLUB,
  CREAK_AT,
  goodsOf,
  gripOf,
  hauler,
  inMud,
  SACK,
  startRoad,
  step,
  unhooked,
  useOf,
  type CartEvent,
  type CartInput,
  type Thief,
  type World,
} from './world';
import { tasteTrips, type CartPlan, type Trip } from './trip';

export type { CartPlan, RealCart, Trip, TripPet, TripRoad } from './trip';
export interface CartResult {
  ms: number;
  /** 길마다 번 돈. 안 간 길은 null */
  earned: (number | null)[];
  spilled: number;
  regained: number;
  lost: number;
  /** 마지막 나들이: 끝까지 갔는가, 실었던 수, 남은 보따리의 번호, 주운 돈주머니 */
  done: boolean;
  loaded: number;
  kept: number[];
  sacks: number;
}

/** 나를 화면의 여기쯤 둔다. 가는 쪽이 더 많이 보이게 길을 따라 옮긴다 */
const EYE = { x: 180, y: 315, ahead: 55 } as const;
/** 길 끝이 지도 아래쪽이면 단추에 덮이지 않게 이만큼 더 내려다본다 */
const UNDER = 150;
const GROUND_PAD = 160;
const TIP_MS = 2500;
const SAY_MS = 2200;
const FADE_MS = 300;
const BANNER_MS = 2400;
const BOSS = { drum: 300, leap: 1000, land: 1350, fight: 2300 } as const;
const BOSS_SPOT = { x: 638, y: 335 } as const;
const HP = 100;
const RICE = { emoji: '🍙', heal: 30 };
const WHITE_CUB: MateDef = {
  id: 'pet.white_cub',
  name: '흰 범 새끼',
  emoji: '🐯',
  sound: '크앙!',
  maxHp: 150,
  bite: 12,
  biteMs: 1700,
  tough: 0.9,
  keen: 500,
  pull: 0.8,
  pace: 1.3,
  open: 'turn',
  openMs: 3000,
  trickMs: 8000,
  trickHit: 40,
  backMs: 1800,
  size: 30,
  glow: '#8fd3ff',
  rank: 3,
};
interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
  color: string;
  r: number;
}
interface Word {
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  at: number;
}
type Mode = 'load' | 'road' | 'boss' | 'arrive';

/** 끝까지 자란 용과 토끼는 제 몸으로 걷는다. 이미 커서 길과 나를 가리지 않게 따로 줄인다 */
const walking = ({ emoji, form }: PetPose & { emoji: string }): PetPose =>
  isGrand(emoji, form) ? { whole: true, size: 22 } : {};

export function createCartScene(plan: CartPlan, ctx: SceneContext<CartResult>): Scene<CartResult> {
  const calm = isCalm();
  const taste = 'from' in plan ? plan : null;
  const trips: readonly Trip[] =
    'from' in plan ? tasteTrips(plan.field, (key) => ctx.labels[key] ?? key) : [plan.trip];
  let nth = taste ? taste.from - 1 : 0;
  let trip = trips[nth]!;
  /** 몇째 숲 */
  let leg = 0;
  let map = trip.roads[0]!.field;
  let walk = fieldWalk(map, 7);
  const label = (key: string) => trip.words?.[key] ?? ctx.labels[key] ?? key;
  const mark = (id: number) => trip.goods[id]?.mark;
  /** 이 나들이에서 앞 숲까지 센 것 */
  let past = { spilled: 0, regained: 0, lost: 0, bonus: 0, ms: 0 };
  let loaded = 0;
  let done = false;
  const sum: CartResult = {
    ms: 0,
    earned: [null, null, null],
    spilled: 0,
    regained: 0,
    lost: 0,
    done: false,
    loaded: 0,
    kept: [],
    sacks: 0,
  };
  let now = 0;
  let mode: Mode = 'load';
  let modeAt = 0;
  let controls = new Controls();
  let w: World = lay([]);
  let loading: Loading | null = null;
  let arrival: Arrival | null = null;
  let duel: DuelScene | null = null;

  // 그림에만 쓰는 것
  let stopUntil = 0;
  let shake = { at: -1e9, k: 0 };
  let nudge = { at: -1e9, dir: 0 };
  let specks: Speck[] = [];
  let words: Word[] = [];
  let claws: { x: number; y: number; at: number }[] = [];
  let tracks: { x: number; y: number; dir: number; at: number }[] = [];
  /** 덮칠 때마다 앞에 나서는 펫이 바뀐다. 나머지는 곁을 따른다 */
  let front = 0;
  let pals: { x: number; y: number; face: number; moving: boolean }[] = [];
  let eye: Point | null = null;
  let hopAt = -1e9;
  let noAt = -1e9;
  let gripAt = -1e9;
  /** 땅에 놓이기까지 튀는 보따리 */
  const falls = new Map<number, { x: number; y: number; at: number }>();
  let said: { who: number; at: Point | null; text: string; until: number } | null = null;
  const told = new Set<string>();
  let tip: { text: string; until: number } | null = null;
  /** 두목: 북소리부터 잰 때, 달아나는 자리 */
  let chief: { at: number; mode: 'in' | 'out'; x: number; y: number; drums: number } | null = null;

  /** 이번 숲에 들어선다. ids = 수레에 실린 것(아래에서 위로) */
  function lay(ids: readonly number[]): World {
    const { course, raid } = trip.roads[leg]!;
    return startRoad({
      course,
      ids,
      worth: ids.map((id) => trip.goods[id]!.worth),
      power: trip.guards.length > 0 ? trip.power : 'none',
      wagon: trip.wagon !== null,
      lone: trip.lone === true,
      grabMs: raid ? trip.grabMs : null,
      sacks: trip.sacks,
      bell: trip.bell,
    });
  }

  function enter(next: Mode) {
    mode = next;
    modeAt = now;
    duel = null;
    loading = null;
    arrival = null;
    controls = new Controls();
  }

  function open(at: number) {
    nth = at;
    trip = trips[at]!;
    leg = 0;
    past = { spilled: 0, regained: 0, lost: 0, bonus: 0, ms: 0 };
    loaded = 0;
    done = false;
    if (trip.packed) return ride(trip.goods.length);
    enter('load');
    loading = createLoading(trip, label, ride);
  }

  function ride(layers: number) {
    loaded = layers;
    setOut(Array.from({ length: layers }, (_, i) => i));
  }

  function setOut(ids: readonly number[]) {
    map = trip.roads[leg]!.field;
    walk = fieldWalk(map, 7);
    ground = null;
    w = lay(ids);
    enter('road');
    Object.assign(controls, { roaming: true, strides: true, strip: false });
    specks = [];
    words = [];
    claws = [];
    tracks = [];
    falls.clear();
    said = null;
    tip = null;
    chief = null;
    front = 0;
    eye = null;
    pals = trip.guards.slice(1).map(() => ({ ...w.axle, face: 1, moving: false }));
    cue('good');
  }

  /** 이 숲에서 잃은 것. 땅에 두고 가거나 도둑이 들고 있는 것도 잃는다 */
  const lostHere = () =>
    w.tally.lost + w.bundles.filter((b) => b.at === 'ground' || b.at === 'thief').length;

  function passed() {
    const { spilled, regained, bonus } = w.tally;
    past = {
      spilled: past.spilled + spilled,
      regained: past.regained + regained,
      lost: past.lost + lostHere(),
      bonus: past.bonus + bonus,
      ms: past.ms + Math.round(w.t),
    };
    if (leg < trip.roads.length - 1) {
      leg += 1;
      return setOut(w.stack);
    }
    market();
  }

  function market() {
    const goods = goodsOf(w).map((o) => ({ ...o, mark: mark(o.id) }));
    done = true;
    const bags = trip.sack
      ? (past.bonus / SACK) *
        trip.sack(trip.goods.slice(0, loaded).reduce((s, o) => s + o.worth, 0))
      : past.bonus;
    sum.ms += past.ms;
    sum.earned[nth] = goods.reduce((s, o) => s + o.worth, 0) + bags;
    sum.spilled += past.spilled;
    sum.regained += past.regained;
    sum.lost += past.lost;
    enter('arrive');
    arrival = createArrival(goods, past.lost, bags, trip.bell, trip.money, label, () => {
      if (nth === trips.length - 1) ctx.finish(result());
      else open(nth + 1);
    });
  }

  /** 도중에 그만두면 도둑이 가져간 것만 잃는다 */
  const result = (): CartResult => {
    const gone = (at: string) => at === 'gone' || at === 'thief';
    const here = w.bundles.filter((b) => !b.big);
    const kept = done ? w.stack : here.filter((b) => !gone(b.at)).map((b) => b.id);
    const bonus = done ? past.bonus : past.bonus + w.tally.bonus;
    return {
      ...sum,
      earned: [...sum.earned],
      done,
      loaded,
      kept: loaded > 0 ? [...kept] : [],
      sacks: bonus / SACK,
      ...(!done && loaded > 0 && { lost: sum.lost + loaded - kept.length }),
    };
  };

  function fight() {
    enter('boss');
    const duelPlan: DuelPlan = {
      config: taste!.config,
      seed: `${plan.seed}:${Math.round(now)}`,
      enemyId: 'foe.bandit_chief',
      weaponId: 'style.sword',
      gearId: '',
      foe: { hp: 0.9, damage: 1 },
      kit: {
        hp: HP,
        maxHp: HP,
        attackMul: 1,
        bombs: 0,
        foods: [RICE, RICE],
        pack: {
          mates: [PACK_MATES['pet.charcoal_pig'], WHITE_CUB].map((def) => ({
            def,
            hp: def.maxHp,
            down: false,
          })),
          sweep: true,
          retreat: false,
        },
      },
    };
    const scene: DuelScene = createDuelScene(
      duelPlan,
      {
        labels: ctx.labels,
        finish: () => {
          if (scene.state.outcome !== 'won') return fight();
          enter('road');
          Object.assign(controls, { roaming: true, strides: true, strip: false });
          w.halt = false;
          chief = { at: now, mode: 'out', ...BOSS_SPOT, drums: 3 };
          say(-1, 'boss.out');
        },
      },
      { autoStart: true, controls, overMs: 1100, vary: 1, grand: true, mates: { fresh: null } },
    );
    duel = scene;
    duel.idle(now);
  }

  // ── 말과 안내 ───────────────────────────────────────

  function show(key: string) {
    if (told.has(key)) return;
    told.add(key);
    tip = { text: label(`tip.${key}`), until: now + TIP_MS };
  }
  /** who: 0~2는 삼 형제, -1은 두목. force면 하던 말을 끊는다 */
  function say(who: number, key: string, force = true) {
    if (!force && said && now < said.until - 700) return;
    said = { who, at: null, text: label(key), until: now + SAY_MS };
  }
  const once = (key: string) => !told.has(key) && !!told.add(key);
  const jolt = (k: number, stop = 0) => {
    if (!calm && k > 0) shake = { at: now, k };
    stopUntil = Math.max(stopUntil, now + stop);
  };
  function burst(x: number, y: number, color: string, count: number, speed: number, r = 3) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (specks.length % 7);
      const v = speed * (0.6 + ((i * 7) % 5) / 10);
      specks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, at: now, color, r });
    }
  }
  const word = (x: number, y: number, key: string, size: number, color: string) =>
    words.push({ x, y, text: label(key), size, color, at: now });

  function see(e: CartEvent) {
    const at = (i: number) => w.thieves[i]!;
    switch (e.type) {
      case 'stone':
        cue('knock');
        jolt(4, 30);
        hopAt = now;
        burst(w.axle.x, w.axle.y + 8, '#b5a27c', 5, 90);
        break;
      case 'plank':
        cue('knock', -3);
        hopAt = now - 60;
        break;
      case 'creak':
        cue('knock', -6);
        show('creak');
        break;
      case 'spill':
        cue('thud');
        jolt(6, 60);
        falls.set(e.id, {
          ...topOf({ ...w, wagon: trip.wagon !== null }, w.stack.length),
          at: now,
        });
        break;
      case 'dropped':
        falls.set(e.id, { x: e.x, y: e.y - 34, at: now });
        break;
      case 'lift':
        cue('grab');
        break;
      case 'pick':
        cue('pick', 2);
        burst(w.axle.x, w.axle.y - 30, '#ffe066', 5, 80);
        break;
      case 'grip':
        if (e.on) cue('grab', 3);
        else {
          cue('block', -5);
          jolt(2);
          gripAt = now;
        }
        break;
      case 'swing':
        cue('swing', e.heavy ? -4 : 0);
        break;
      case 'roll':
        cue('dash');
        break;
      case 'rustle':
        cue('dig');
        for (const th of w.thieves) burst(th.x, th.y - 10, '#6fa04a', 8, 90, 4);
        break;
      case 'out':
        cue(trip.voice === 3 ? 'knock' : 'roar', 4);
        say(0, `deop.out.${trip.voice}`);
        if (trip.wagon && (trip.lone || trip.power !== 'sweep')) show('clear');
        for (const th of w.thieves) burst(th.x, th.y, '#8fbf5f', 8, 130, 4);
        break;
      case 'bark':
        cue('bite', trip.voice === 1 ? 7 : 2);
        break;
      case 'yelp':
        cue('hurt', 5);
        jolt(3, 40);
        word(w.guard.x, w.guard.y - 24, 'yelp', 16, '#d43d3d');
        burst(w.guard.x, w.guard.y, '#d9a066', 6, 110);
        if (once('said.pet')) say(1, 'sal.pet.1');
        break;
      case 'no':
        cue('no');
        noAt = now;
        break;
      case 'post':
        cue('tap');
        break;
      case 'haul':
        show('chase');
        if (trip.voice === 1 || once('said.haul')) say(e.i, `${at(e.i).who}.haul`, false);
        break;
      case 'grab':
        cue('grab');
        break;
      case 'hang':
        cue('bite');
        jolt(3, 40);
        say(e.i, 'pet.2');
        break;
      case 'nip':
        cue('bite', 3);
        jolt(3, 30);
        break;
      case 'hit':
        cue('hit');
        jolt(3, 30);
        burst(e.x, e.y - 8, '#ffffff', 4, 150);
        if (at(e.i).who === 'deop' && once(`said.hit.${trip.voice}`))
          say(0, `deop.hit.${trip.voice}`);
        break;
      case 'fly':
        cue('heavy', (e.n - 1) * 2);
        jolt(8, 70);
        burst(e.x, e.y, '#ffffff', 9, 200);
        if (e.n > 1)
          word(e.x, e.y - 34, e.n === 2 ? 'two' : 'three', e.n === 2 ? 26 : 32, '#e59a00');
        break;
      case 'whack':
        cue('thud', -2);
        burst(at(0).x, at(0).y + 12, '#c9b38c', 8, 140);
        break;
      case 'bonk':
        cue('hurt');
        jolt(6, 50);
        break;
      case 'lost':
        cue('lost');
        burst(Math.min(map.width - 10, Math.max(10, e.x)), e.y, '#c94f4f', 6, 60);
        break;
      case 'vanish':
        cue('magic');
        burst(w.guard.x, w.guard.y, '#8fd3ff', 12, 160);
        break;
      case 'pounce':
        if (e.n === 1) cue('roar');
        cue('blast', (e.n - 1) * 2);
        jolt(10, 80);
        nudge = { at: now, dir: e.dir };
        claws.push({ x: e.x, y: e.y, at: now });
        burst(e.x, e.y, '#e7f5ff', 14, 260, 4);
        if (e.n > 1) word(e.x, e.y - 34, e.n === 2 ? 'two' : 'three', 32, '#1c7ed6');
        else word(e.x, e.y - 40, 'roar', 30, '#1c7ed6');
        if (e.n === 2) say(-2, 'fly.3');
        if (e.n > 1) front = (front + 1) % trip.guards.length;
        break;
      case 'sack':
        cue('coin', 3);
        burst(w.axle.x, w.axle.y - 40, '#ffd43b', 6, 110);
        break;
      case 'after': {
        if (trip.voice === 3) break;
        const who = trip.voice === 1 ? 2 : 0;
        // 날아가 버려 안 보이면 내 머리 위 말고 가까운 놈이 말한다
        say(who, e.late ? 'late' : `after.${trip.voice}`);
        break;
      }
      case 'shove':
        cue('bite', -2);
        break;
      case 'bow':
        cue('roar', -4);
        say(0, 'deop.bow');
        for (const th of w.thieves) burst(th.x, th.y, '#8fbf5f', 8, 130, 4);
        break;
      case 'push':
        cue('great');
        say(1, 'sal.push');
        break;
      case 'boss':
        chief = { at: now, mode: 'in', ...BOSS_SPOT, drums: 0 };
        break;
    }
  }

  // ── 갱신 ────────────────────────────────────────────

  function buttons(): Partial<Record<ButtonId, ButtonLook>> {
    const { holding } = w.me;
    const what = useOf(w);
    return {
      attack: { on: true, title: label(holding ? 'hitDrop' : 'hit') },
      eat: {
        on: what !== null,
        title: label(
          what === 'grip' || (what === null && !holding && !trip.wagon) ? 'grip' : 'pick',
        ),
      },
      ...(!holding && { dash: { on: now >= w.me.rollUntil, title: label('roll') } }),
      run: {
        on: controls.running,
        title: label('run'),
        ...(controls.running && { color: '#e8590c' }),
      },
    };
  }

  function road(dt: number, input: InputFrame) {
    controls.only = Object.keys(buttons()) as ButtonId[];
    controls.mates =
      w.guard.mode === 'none' || (trip.lone && !unhooked(w))
        ? []
        : [{ out: w.guard.post === 'me', can: true }];
    controls.read(input, { bomb: false, pet: false }, now);
    if (now < stopUntil) return;
    const talk = chief?.mode === 'in';
    const k = controls.take();
    const act: CartInput = {
      mx: talk ? 0 : k.moveX,
      my: talk ? 0 : k.moveY,
      run: controls.running,
      attack: k.attackPressed,
      held: k.attackHeld,
      use: k.eat === true,
      roll: k.dash,
      pet: (k.mates?.length ?? 0) > 0,
    };
    step(w, walk, act, dt);
    for (const e of w.events) see(e);
    if (trip.wagon && w.speed === 0 && !w.halt && w.raid !== 'on' && w.t > 1000)
      tip = { text: label('tip.wait'), until: now + 300 };
    if (
      trip.voice === 3 &&
      w.raid === 'on' &&
      w.guard.mode === 'vanish' &&
      w.guard.until - w.t < 280
    )
      if (once('said.white')) say(2, 'kku.pet.3');
    const wet = inMud(w) && w.speed > 10;
    const last = tracks.at(-1);
    if (wet && (!last || Math.hypot(last.x - w.axle.x, last.y - w.axle.y) > 5))
      tracks.push({ ...w.axle, dir: w.dir, at: now });
    if (w.speed > 130 && Math.floor(now / 70) !== Math.floor((now - dt) / 70))
      burst(w.axle.x, w.axle.y + 12, 'rgba(214,190,140,0.8)', 2, 30, 4);
    if (chief?.mode === 'in') {
      const t = now - chief.at;
      if (chief.drums < 3 && t >= chief.drums * BOSS.drum) {
        cue('knock', -8);
        jolt(3);
        chief.drums += 1;
      }
      if (t >= BOSS.land && chief.drums === 3) {
        chief.drums = 4;
        cue('thud');
        jolt(9);
        burst(chief.x, chief.y + 14, '#c9b38c', 14, 190, 4);
        say(-1, 'boss.in');
      }
      if (t >= BOSS.fight) return fight();
    } else if (chief) {
      chief.x += (130 * dt) / 1000;
      chief.y -= (60 * dt) / 1000;
      if (now - chief.at > 3000) chief = null;
    }
    // 숲 이름이 사라진 뒤에
    if (trip.hint && leg === 0 && (!trip.roads[0]!.title || now - modeAt > BANNER_MS)) show('turn');
    followPals(dt);
    if (w.done) passed();
  }

  /** 나머지 펫은 수레 양옆 뒤를 따른다 */
  function followPals(dt: number) {
    const [c, s] = [Math.cos(w.dir), Math.sin(w.dir)];
    for (const [i, p] of pals.entries()) {
      const side = (i % 2 ? 1 : -1) * 30;
      const back = 44 + Math.floor(i / 2) * 26;
      const to = { x: w.axle.x - c * back + s * side, y: w.axle.y - s * back - c * side };
      const d = Math.hypot(to.x - p.x, to.y - p.y);
      p.moving = d > 3;
      if (!p.moving) continue;
      const k = Math.min(1, ((60 + d * 4) * dt) / 1000 / d);
      if (Math.abs(to.x - p.x) > 2) p.face = to.x - p.x;
      p.x += (to.x - p.x) * k;
      p.y += (to.y - p.y) * k;
    }
  }

  function update(dt: number, input: InputFrame, at: number) {
    now = at;
    if (mode === 'load') loading!.update(input, now);
    else if (mode === 'arrive') arrival!.update(input, now);
    else if (mode === 'boss') duel!.update(dt, input, at);
    else road(dt, input);
  }

  // ── 그리기 ──────────────────────────────────────────

  let ground: {
    canvas: HTMLCanvasElement;
    x: number;
    y: number;
    w: number;
    h: number;
    k: number;
  } | null = null;
  /** 땅은 무거워서 넓게 한 번 그려 두고 옮겨 붙인다 */
  function paintGround(g: Ctx, view: { x: number; y: number; w: number; h: number }) {
    const { a: k } = g.getTransform();
    const fits =
      ground &&
      ground.k === k &&
      view.x >= ground.x &&
      view.y >= ground.y &&
      view.x + view.w <= ground.x + ground.w &&
      view.y + view.h <= ground.y + ground.h;
    if (!fits) {
      const canvas = ground?.canvas ?? document.createElement('canvas');
      const area = {
        x: Math.floor(view.x - GROUND_PAD),
        y: Math.floor(view.y - GROUND_PAD),
        w: Math.ceil(view.w + GROUND_PAD * 2),
        h: Math.ceil(view.h + GROUND_PAD * 2),
      };
      canvas.width = Math.ceil(area.w * k);
      canvas.height = Math.ceil(area.h * k);
      const c = canvas.getContext('2d')!;
      c.setTransform(k, 0, 0, k, -area.x * k, -area.y * k);
      drawGround(c, map, trip.season, area);
      drawRough(c, trip.roads[leg]!.course);
      ground = { canvas, ...area, k };
    }
    const { canvas, x, y, w: gw, h: gh } = ground!;
    g.drawImage(canvas, x - view.x, y - view.y, gw, gh);
  }

  function drawMe(g: Ctx) {
    const { me } = w;
    const rolling = w.t < me.rollUntil;
    const stepping = me.moving && !rolling ? Math.sin(now / (controls.running ? 55 : 75)) : 0;
    shadow(g, me.x, me.y + 14, 11);
    g.save();
    g.translate(me.x, me.y);
    if (rolling) g.rotate(((me.rollUntil - w.t) / 280) * Math.PI * 2);
    // 끄느라 앞으로 숙인다
    else if (me.holding && me.moving) g.rotate(Math.cos(me.go) * 0.14);
    drawFigure(g, HERO, {
      step: stepping,
      look: Math.cos(me.dir),
      back: me.holding && Math.sin(me.dir) < -0.7,
    });
    g.restore();
    if (w.t < me.dizzyUntil)
      for (let i = 0; i < 3; i++) {
        const a = now / 160 + (i * Math.PI * 2) / 3;
        textAt(g, '★', me.x + Math.cos(a) * 15, me.y - 30 + Math.sin(a) * 5, 13, '#f5b301');
      }
    const { swing } = me;
    const age = swing ? (w.t - swing.at) / 200 : 1;
    if (swing && age < 1) {
      const r = swing.heavy ? 60 : 44;
      const half = swing.heavy ? Math.PI : (55 * Math.PI) / 180;
      g.globalAlpha = 1 - age;
      g.strokeStyle = '#ffffff';
      g.lineWidth = swing.heavy ? 12 : 9;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(
        me.x,
        me.y,
        r - 6,
        swing.dir - half,
        swing.dir - half + half * 2 * Math.min(1, age * 2.4),
      );
      g.stroke();
      g.globalAlpha = 1;
    }
    const charge = me.charge === null ? 0 : Math.min(1, (w.t - me.charge) / 550);
    if (charge > 0.3) {
      g.strokeStyle = charge >= 1 ? '#f59f00' : 'rgba(255,255,255,0.9)';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(me.x, me.y - 3, 23, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
      g.stroke();
    }
  }

  function drawGuard(g: Ctx) {
    const { guard } = w;
    const pet = trip.guards[front];
    if (!pet || guard.mode === 'none' || guard.mode === 'vanish') return;
    // 멍에를 메고 있는 동안에는 끄는 모습 하나만
    if (trip.lone && !unhooked(w)) return;
    const scared = guard.mode === 'cower';
    const x = guard.x + (scared || guard.mode === 'hang' ? Math.sin(now / 25) * 1.8 : 0);
    g.save();
    g.translate(x, guard.y);
    // 겁먹으면 납작 엎드린다
    if (scared) g.scale(1.08, 0.78);
    drawPet(g, pet.emoji, 0, scared ? 4 : 0, now, {
      ...pet,
      ...walking(pet),
      face: guard.face,
      moving: guard.moving && !scared,
    });
    g.restore();
    if (scared) textAt(g, '💧', x + 13, guard.y - 14, 13, '#4dabf7', false);
    if (guard.hp < 1) {
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(60,45,30,0.25)';
      g.beginPath();
      g.arc(x, guard.y, 19, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = guard.hp < 0.3 ? '#e5533d' : '#4fae5a';
      g.beginPath();
      g.arc(x, guard.y, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * guard.hp);
      g.stroke();
    }
    if (guard.mode === 'hang' && now % 1000 < 700)
      textAt(g, label('growl'), x, guard.y + 26, 13, '#2f6f3f');
  }

  function carried(g: Ctx, th: Thief) {
    const sway = Math.sin(now / 90) * 2.5;
    for (const [n, id] of th.carry.entries()) {
      g.save();
      g.translate(th.x + sway, th.y - 34 - n * 15);
      g.rotate(sway / 16);
      drawBundle(g, id, 1, mark(id));
      g.restore();
    }
  }

  function drawLying(g: Ctx) {
    for (const b of w.bundles) {
      if (b.at !== 'ground') continue;
      let [x, y] = [b.x, b.y];
      if (w.lift?.id === b.id) {
        // 던져 올린다
        const k = 1 - Math.max(0, w.lift.until - w.t) / 400;
        const to = topOf({ ...w, wagon: trip.wagon !== null }, w.stack.length);
        x = b.x + (to.x - b.x) * k;
        y = b.y + (to.y - b.y) * k - Math.sin(k * Math.PI) * 60;
      } else {
        const f = falls.get(b.id);
        const t = f ? (now - f.at) / 520 : 1;
        if (f && t < 1) {
          const k = Math.min(1, t * 1.25);
          x = f.x + (b.x - f.x) * k;
          y = f.y + (b.y - f.y) * k - Math.abs(Math.sin(k * Math.PI * 2)) * 16 * (1 - k * 0.6);
        }
        shadow(g, b.x, b.y + 9, 14);
        if (t >= 1) {
          g.strokeStyle = `rgba(255,224,102,${0.55 + Math.sin(now / 180) * 0.35})`;
          g.lineWidth = 3;
          g.beginPath();
          g.ellipse(b.x, b.y + 4, 21, 14, 0, 0, Math.PI * 2);
          g.stroke();
        }
      }
      g.save();
      g.translate(x, y);
      drawBundle(g, b.id, 1, mark(b.id));
      g.restore();
    }
    for (const l of w.loot) {
      const k = Math.max(0, (w.t - l.at - 450) / 450);
      const [x, y] = [
        l.x + (w.axle.x - l.x) * k,
        l.y + (w.axle.y - 40 - l.y) * k - Math.sin(k * Math.PI) * 50,
      ];
      textAt(g, '💰', x, y, 24, '#000', false);
    }
  }

  function drawWind(g: Ctx) {
    const th = w.thieves[0]!;
    if (th.mode !== 'windup') return;
    const k = Math.max(0, 1 - Math.max(0, th.until - w.t) / 700);
    g.fillStyle = 'rgba(212,61,61,0.16)';
    g.beginPath();
    g.arc(th.x, th.y, CLUB, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(212,61,61,0.3)';
    g.beginPath();
    g.arc(th.x, th.y, CLUB * k, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#d43d3d';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(th.x, th.y, CLUB, 0, Math.PI * 2);
    g.stroke();
  }

  /** 화면 밖의 도둑과 수레를 가장자리에서 가리킨다 */
  function drawEdges(g: Ctx, view: Point) {
    const point = (p: Point, paint: () => void, color: string) => {
      const [x, y] = [p.x - view.x, p.y - view.y];
      if (x > 8 && x < 352 && y > 20 && y < 560) return;
      const [bx, by] = [Math.min(332, Math.max(28, x)), Math.min(400, Math.max(60, y))];
      disc(g, bx, by, 19, '#fff6e0');
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(bx, by, 19, 0, Math.PI * 2);
      g.stroke();
      const a = Math.atan2(y - by, x - bx);
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(bx + Math.cos(a) * 29, by + Math.sin(a) * 29);
      g.lineTo(bx + Math.cos(a + 0.42) * 20, by + Math.sin(a + 0.42) * 20);
      g.lineTo(bx + Math.cos(a - 0.42) * 20, by + Math.sin(a - 0.42) * 20);
      g.fill();
      g.save();
      g.translate(bx, by);
      paint();
      g.restore();
    };
    for (const th of w.thieves)
      if (th.carry.length > 0 && th.mode !== 'gone')
        point(th, () => drawBundle(g, th.carry[0]!, 0.8, mark(th.carry[0]!)), '#d43d3d');
    if (!w.me.holding)
      point(w.axle, () => textAt(g, label('cart'), 0, 0, 13, '#3b2a1e', false), '#2f6f8f');
  }

  function drawPetButton(g: Ctx) {
    const pet = trip.guards[0];
    if (!pet || w.guard.mode === 'none' || (trip.lone && !unhooked(w))) return;
    const b = controls.mateSpot(0);
    const { guard } = w;
    const x = b.x + (now - noAt < 400 ? Math.sin((now - noAt) / 28) * 5 : 0);
    const low = guard.hp < 0.3;
    disc(g, x, b.y, b.r, low ? '#ffd9d2' : guard.post === 'me' ? '#fff3bf' : '#fff6e0');
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(60,45,30,0.25)';
    g.beginPath();
    g.arc(x, b.y, b.r - 2, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = low ? '#e5533d' : '#4fae5a';
    g.beginPath();
    g.arc(x, b.y, b.r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * guard.hp);
    g.stroke();
    if ((pet.rank ?? 0) >= 3) drawPet(g, pet.emoji, x, b.y + 1, now, { ...pet, size: 24 });
    else textAt(g, pet.emoji, x, b.y + 1, 25, '#000', false);
    textAt(
      g,
      label(guard.post === 'cart' ? 'atCart' : 'atMe'),
      x,
      b.y + b.r + 9,
      12,
      '#fff',
      false,
    );
    if (!controls.touch) {
      disc(g, x - b.r * 0.8, b.y - b.r * 0.6, 8, '#3b2a1e');
      textAt(g, '1', x - b.r * 0.8, b.y - b.r * 0.6, 12, '#fff', false);
    }
  }

  function drawChief(g: Ctx) {
    if (!chief) return;
    const t = now - chief.at;
    let lift = 0;
    if (chief.mode === 'in') {
      if (t < BOSS.leap) return;
      lift = 260 * (1 - Math.min(1, (t - BOSS.leap) / (BOSS.land - BOSS.leap))) ** 2;
    }
    shadow(g, chief.x, chief.y + 20, 20);
    const card = taste!.config.enemies.find((e) => e.id === 'foe.bandit_chief')!;
    const go = chief.mode === 'out';
    foeAt(g, card, chief.x, chief.y - lift, 56, { step: go ? Math.sin(now / 60) : 0 });
  }

  function drawRoad(g: Ctx, view: StageView) {
    const age = now - shake.at;
    const q = shake.k * Math.max(0, 1 - age / 260);
    const lean = calm ? 0 : 6 * Math.max(0, 1 - (now - nudge.at) / 300);
    // 가는 쪽이 더 보이게. 굽이에서는 천천히 옮긴다
    const look = {
      x: EYE.x - Math.cos(w.dir) * EYE.ahead,
      y: EYE.y - Math.sin(w.dir) * EYE.ahead,
    };
    eye ??= look;
    eye.x += (look.x - eye.x) * 0.04;
    eye.y += (look.y - eye.y) * 0.04;
    const cam = {
      x: Math.max(0, Math.min(map.width - view.width, w.me.x - eye.x)),
      y: Math.max(0, Math.min(map.height + UNDER - view.height, w.me.y - eye.y)),
    };
    // 두목이 뛰어내리는 자리를 본다
    if (chief?.mode === 'in') cam.y -= 40 * Math.min(1, (now - chief.at) / 500);
    cam.x += Math.sin(now * 0.9) * q + Math.cos(nudge.dir) * lean;
    cam.y += Math.cos(now * 1.1) * q + Math.sin(nudge.dir) * lean;
    const box = { x: cam.x, y: cam.y, w: view.width, h: view.height };
    paintGround(g, { ...box, y: Math.max(-20, box.y) });
    g.save();
    g.translate(-cam.x, -cam.y);
    tracks = tracks.filter((t) => now - t.at < 6000);
    for (const t of tracks) {
      g.globalAlpha = 0.55 * (1 - (now - t.at) / 6000);
      for (const s of [-1, 1])
        disc(g, t.x + Math.sin(t.dir) * 15 * s, t.y - Math.cos(t.dir) * 15 * s, 3, '#5e4327');
    }
    g.globalAlpha = 1;
    drawWind(g);
    const hop = Math.max(0, Math.sin(Math.min(1, (now - hopAt) / 200) * Math.PI)) * 6;
    const cart = () =>
      drawCart(g, {
        axle: w.axle,
        dir: w.dir,
        tilt: w.tilt,
        rolled: w.rolled,
        stack: w.stack,
        hop,
        tugged: w.thieves.some((th) => th.mode === 'grab' && th.clings),
        wagon: trip.wagon !== null,
        bell: trip.bell,
        now,
        mark,
      });
    // 뒤(위)에 있는 것부터
    const list: { y: number; paint: () => void }[] = [
      { y: w.axle.y, paint: cart },
      { y: w.guard.y, paint: () => drawGuard(g) },
    ];
    for (const [i, p] of pals.entries()) {
      const pet = trip.guards[(front + 1 + i) % trip.guards.length]!;
      list.push({
        y: p.y,
        paint: () =>
          drawPet(g, pet.emoji, p.x, p.y, now, {
            ...pet,
            ...walking(pet),
            face: p.face,
            moving: p.moving,
          }),
      });
    }
    const { wagon } = trip;
    if (wagon && !unhooked(w)) {
      const pig = hauler(w);
      list.push({
        y: Math.max(pig.y, w.axle.y + 1),
        paint: () =>
          drawPet(g, wagon.emoji, pig.x, pig.y, now, {
            ...wagon,
            ...walking(wagon),
            face: Math.cos(w.dir) || 1,
            moving: w.speed > 5,
          }),
      });
    }
    for (const p of map.props) {
      if (p.x < cam.x - 60 || p.x > cam.x + 420 || p.y < cam.y - 20 || p.y > cam.y + 760) continue;
      if (p.kind !== 'bamboo') {
        list.push({ y: p.y, paint: () => drawProp(g, p, trip.season, now, 1.4) });
        continue;
      }
      list.push({
        y: p.y,
        paint: () => {
          const hides = [w.me, w.axle].some(
            (o) => Math.abs(p.x - o.x) < 26 && p.y > o.y - 6 && p.y < o.y + 72,
          );
          if (hides) g.globalAlpha = 0.45;
          const near = p.x - w.me.x;
          const d = Math.hypot(near, (p.y - w.me.y - 13) * 1.5);
          drawBamboo(g, p.x, p.y, now, d < 34 ? (Math.sign(near) || 1) * (34 - d) * 0.5 : 0);
          g.globalAlpha = 1;
        },
      });
    }
    // 나는 짐에도 도적에도 가리지 않는다. 싸우는 동안에는 맨 나중에 그린다
    const brawl = w.thieves.some(awake);
    if (!brawl) {
      const behind = Math.abs(w.me.x - w.axle.x) < 40 && Math.abs(w.me.y - w.axle.y) < 90;
      list.push({ y: behind ? Math.max(w.me.y, w.axle.y + 1) : w.me.y, paint: () => drawMe(g) });
    }
    list.sort((a, b) => a.y - b.y);
    for (const o of list) o.paint();
    // 도적과 보따리는 대나무에 가리지 않는다
    drawLying(g);
    for (const th of w.thieves) {
      if (th.mode === 'hide' || th.mode === 'gone') continue;
      if (th.mode === 'rustle') {
        textAt(g, '🌿', th.x + Math.sin(now / 30) * 5, th.y - 8, 34, '#000', false);
        textAt(g, '❗', th.x, th.y - 40, 22, '#c92a2a');
        continue;
      }
      drawThief(g, th, now);
      carried(g, th);
      if (th.mode === 'grab') textAt(g, '💢', th.x + 14, th.y - 30, 15, '#c92a2a', false);
      if (th.mode === 'look') textAt(g, '❓', th.x, th.y - 36, 18, '#1c7ed6', false);
    }
    if (brawl) drawMe(g);
    drawChief(g);
    claws = claws.filter((c) => now - c.at < 420);
    for (const c of claws) drawClaw(g, c.x, c.y, (now - c.at) / 420);
    specks = specks.filter((s) => now - s.at < 480);
    for (const s of specks) {
      const t = (now - s.at) / 1000;
      g.globalAlpha = 1 - t / 0.48;
      disc(g, s.x + s.vx * t, s.y + s.vy * t + 160 * t * t, s.r, s.color);
    }
    g.globalAlpha = 1;
    words = words.filter((o) => now - o.at < 800);
    for (const o of words) {
      const t = (now - o.at) / 800;
      const pop = t < 0.2 ? t * 6 : 1.2 - Math.min(0.2, (t - 0.2) * 0.8);
      textAt(g, o.text, o.x, o.y - t * 26, o.size * pop, o.color);
    }
    drawSaid(g, { ...box, y: box.y + 44 });
    const alone = !w.me.holding && !trip.wagon && now - gripAt > 1500;
    if (
      alone &&
      !w.thieves.some((th) => awake(th) && Math.hypot(th.x - w.me.x, th.y - w.me.y) < 160)
    ) {
      const p = gripOf(w);
      const bob = calm ? 0 : Math.abs(Math.sin(now / 220)) * 8;
      g.save();
      g.translate(p.x, p.y - 20 - bob);
      g.rotate(Math.PI);
      textAt(g, '👆', 0, 0, 26, '#000', false);
      g.restore();
    }
    g.restore();
    paintAir(g, view, map, { cam, now, me: w.me, fire: null, ring: brawl ? 1 : 0 });
    drawEdges(g, cam);
    controls.draw(g, buttons());
    drawPetButton(g);
    if (tip && now < tip.until) pill(g, tip.text, 96);
    const since = now - modeAt;
    const { title, sub } = trip.roads[leg]!;
    if (w.t < BANNER_MS && since < BANNER_MS && title) {
      g.globalAlpha = Math.min(1, (BANNER_MS - since) / 300);
      textAt(g, title, 180, 128, 30, '#3b2a1e');
      textAt(g, sub ?? '', 180, 158, 16, '#6b4520');
      g.globalAlpha = 1;
    }
  }

  function drawSaid(g: Ctx, box: { x: number; y: number; w: number; h: number }) {
    if (!said || now >= said.until) return;
    let at: Point | null = null;
    if (said.who >= 0) {
      const th = w.thieves[said.who]!;
      if (th.mode !== 'hide') at = { x: th.x, y: th.y - (th.carry.length > 0 ? 48 : 34) };
    } else if (said.who === -1 && chief) at = { x: chief.x, y: chief.y - 40 };
    else if (said.who === -2) at = { x: w.thieves[1]!.x, y: w.thieves[1]!.y - 30 };
    // 화면 밖으로 나가도 마지막 말은 가장자리에서 들린다
    // 뒤엉켜 있으면 그 위로 올려서 싸움을 덮지 않는다
    if (at && said.who >= 0) {
      const crowd = [
        w.me,
        ...w.thieves.filter(awake),
        topOf({ ...w, wagon: trip.wagon !== null }, w.stack.length),
      ];
      for (const o of crowd)
        if (Math.abs(o.x - at.x) < 90 && Math.abs(o.y - at.y) < 100)
          at.y = Math.min(at.y, o.y - 34);
    }
    const p = at ?? said.at ?? w.me;
    said.at = p;
    drawBubble(
      g,
      said.text,
      Math.min(box.x + box.w - 24, Math.max(box.x + 24, p.x)),
      Math.min(box.y + 330, Math.max(box.y + 40, p.y)),
      box,
    );
  }

  function pill(g: Ctx, text: string, y: number) {
    g.font = '800 15px system-ui, sans-serif';
    const wide = g.measureText(text).width + 32;
    g.fillStyle = 'rgba(30,24,16,0.78)';
    g.beginPath();
    g.roundRect(180 - wide / 2, y - 15, wide, 30, 15);
    g.fill();
    textAt(g, text, 180, y, 15, '#fff', false);
  }

  function render(g: Ctx, view: StageView) {
    if (mode === 'load') loading!.render(g, view, now);
    else if (mode === 'arrive') arrival!.render(g, view, now);
    else if (mode === 'boss') duel!.render(g, view);
    else drawRoad(g, view);
    const age = (now - modeAt) / FADE_MS;
    if (age < 1) {
      g.fillStyle = `rgba(36,26,16,${1 - age})`;
      g.fillRect(0, 0, view.width, view.height);
    }
  }

  open(nth);

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      pass: nth + 1,
      leg,
      field: map.id,
      mode,
      layers: mode === 'load' ? loading!.layers : w.stack.length,
      t: w.t,
      me: { ...w.me },
      axle: { ...w.axle },
      tilt: w.tilt,
      creaks: Math.abs(w.tilt) > CREAK_AT,
      raid: w.raid,
      rail: w.rail,
      use: useOf(w),
      guard: { ...w.guard },
      thieves: w.thieves.map((th) => ({
        who: th.who,
        mode: th.mode,
        x: th.x,
        y: th.y,
        carry: th.carry.length,
      })),
      ground: w.bundles.filter((b) => b.at === 'ground').map((b) => ({ x: b.x, y: b.y })),
      grip: gripOf(w),
      tally: { ...w.tally },
      earned: [...sum.earned],
      duel: duel && {
        outcome: duel.state.outcome,
        t: duel.state.t,
        me: { ...duel.state.me },
        foe: { ...duel.state.foe, face: duel.state.pack!.face },
        mates: duel.state.pack!.mates.map((m) => ({ mode: m.mode, hp: m.hp })),
      },
    }),
  };
}

export const cartMinigame = defineMinigame<CartPlan, CartResult>('cart', createCartScene, {
  pad: true,
});
