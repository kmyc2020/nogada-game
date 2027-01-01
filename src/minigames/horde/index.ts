/**
 * 무리 싸움(M9-97 첫 판, M9-101 굴). `plan.deep`이 없으면 저장도 보상도 없는 방 셋과 자라 어른이고, 있으면 끝없는 굴의 한 층이다.
 * 규칙은 play.ts(한 걸음)·horde.ts(한 대)·me.ts·mob.ts·boss.ts·pets.ts. 여기서는 방을 잇고 그림·소리·멈칫을 맡는다.
 */
import { drawKit, drawMound } from '../../gfx/kitArt';
import { createRng } from '../../core/rng';
import { wayOf, type HandId, type SoulEvent, type SoulId } from '../../core/souls';
import { isCalm } from '../../gfx/comfort';
import type { DenId } from '../../core/abyssDens';
import type { Ctx } from '../../gfx/figure';
import { createSteps, drawTails } from '../../gfx/silver';
import { drawPet } from '../../gfx/pet';
import { drawPup } from '../../gfx/pupArt';
import { drawHole } from '../field/draw';
import type { Point } from '../../world/walk';
import { drawAim } from '../duel/aim';
import { Controls, type ButtonId, type ButtonLook } from '../duel/controls';
import { disc, emojiAt, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import {
  bakeRoom,
  createStamps,
  drawBoss,
  drawGranny,
  drawLane,
  drawMe,
  drawMob,
  drawShroom,
  drawStone,
  drawWarn,
  type Shroom,
  type Stamps,
} from './art';
import { BOSS_ACTS, BUTT, FAN, LEAP, SLAM_R, SWEEP } from './boss';
import { TURTLE } from './chiefs';
import { startDeep, type DeepPlan } from './deep';
import {
  DROP_LOOK,
  drawArrow,
  drawBreath,
  drawChief,
  drawDrop,
  drawLoot,
  drawThrust,
  drawZone,
  LOOT,
} from './deepArt';
import { denGoal, drawDark, drawDenFloor, drawDrums, drawFlame, drawRock } from './denArt';
import { drawBodied, drawFumes, drawTrails, showBody } from '../eat/bodyShow';
import { createFx, shout } from './fx';
import {
  BOSS,
  CHEERS,
  EXIT,
  gap,
  KINDS,
  POP,
  ROOM,
  scatter,
  TAU,
  toward,
  type Body,
  type Horde,
  type HordeEvent,
  type HordePet,
  type Kind,
  type Mob,
  type PetId,
  type Power,
} from './horde';
import { chargeOf, IDLE, reachOf, roundOf, twinAt, type HordeInput } from './me';
import { isAiming, AIM, warmSpot } from './ice';
import {
  drawBear,
  drawFloe,
  drawIceMe,
  drawIceWarn,
  drawRays,
  drawSinks,
  drawWarmStone,
  isUnder,
} from './iceArt';
import { startIce, type IceRoom } from './iceRooms';
import { equip } from './river';
import { startSmelt } from './smelt';
import { startCave, MID, type CaveRoom } from './cave';
import { drawBat, drawGloom, drawIceReady, drawIcicles } from './caveArt';
import { drawFlying, drawHalo } from '../self/art';
import { drawFill, drawSmelt, drawSwallow } from './smeltArt';
import type { RiverKit } from '../../core/riverKit';
import { drawHaze, drawIce, drawRides, drawRiding } from './landArt';
import { BITE, biteOf, LANE } from './mob';
import { FLOOD, isReady, SPIDER } from './pets';
import { bakeYard, drawArmful, drawBale, drawBlock, drawRack } from '../soul/art';
import {
  BLUE,
  drawArm,
  drawCharge,
  drawDeedOver,
  drawDeedUnder,
  drawStream,
} from '../soul/deedArt';
import { farMul, worldOf } from '../soul/wield';
import { LEA, startYard, type YardRoom } from '../soul/yard';
import { isClear, leftOf, startRoom, stepHorde, type Room } from './play';

export { drawCounter } from './art';
export type { DeepPlan } from './deep';

export interface HordePlan {
  seed: string;
  from: Room;
  /** 그 방 하나만 */
  only: boolean;
  /** 끝없는 굴의 한 층 */
  deep?: DeepPlan;
  /** 얼음 위의 싸움(M9-61). `from`은 0~2의 방 */
  ice?: true | RiverKit;
  /** 큰 빙어(M9-62). `ice`와 함께 켠다. `from` 0은 발밑의 빛, 1은 벌린 입 */
  smelt?: boolean;
  /** 얼음 동굴(M9-62b): ice와 함께 켠다 */
  cave?: boolean;
  /** 넋 무기(M9-104)의 뒷마당(0)과 빈터(1). `from`이 그 방이고 하나만 한다 */
  soul?: { pick: SoulId; hand?: HandId };
}
export interface HordeResult {
  ms: number;
  /** 날린 수와 한 번에 가장 많이 */
  flown: number;
  best: number;
  from: Room;
  /** 끝까지 이기고 나왔다. 그만두었으면 거짓 */
  won?: boolean;
  /** 넋 무기: 저마다 들고 있던 시간과 마지막에 든 것 */
  soul?: { held: Record<SoulId, number>; last: SoulId };
}

const TITLE_MS = 1700;
const FADE_MS = 380;
const TIP_MS = 4200;
const CLEAR = { slow: 600, all: 1700 } as const;
/** 벽에 튕길 때마다 한 음씩 오르는 얼음 소리 */
const ICY = ['ice0', 'ice1', 'ice2', 'ice3', 'ice4'] as const;
const PICK_AT = { pick: 210, soup: 300 } as const;
const POWERS: Record<0 | 1, readonly { id: Power; icon: string; glow: string }[]> = {
  0: [
    { id: 'bolt', icon: '⚡', glow: '#4dabf7' },
    { id: 'shoulder', icon: '🌬️', glow: '#96f2d7' },
    { id: 'ember', icon: '🔥', glow: '#ff922b' },
  ],
  1: [
    { id: 'echo', icon: '📣', glow: '#b197fc' },
    { id: 'fist', icon: '✊', glow: '#ffa94d' },
    { id: 'sling', icon: '🪃', glow: '#8ce99a' },
  ],
};
const SOUP: Record<string, Body> = { 'blue+red': 'big', 'blue+spot': 'twin', 'red+red': 'fire' };
const POT = { x: 262, y: 130 } as const;
/** 첫 판의 일곱. 굴에서는 내 펫의 모습(`mateDef`)이 온다 */
const PET: Partial<Record<PetId, { emoji: string; size: number }>> = {
  pup: { emoji: '🐶', size: 30 },
  goat: { emoji: '🐐', size: 34 },
  hog: { emoji: '🐖', size: 40 },
  spider: { emoji: '🕷️', size: 36 },
  imugi: { emoji: '🐍', size: 38 },
  tiger: { emoji: '🐯', size: 40 },
  badger: { emoji: '🦡', size: 30 },
  pony: { emoji: '🐴', size: 40 },
};
/** 그 방부터 바로 열면 앞에서 골랐을 만한 것을 들고 시작한다 */
const KIT: Record<Room, { powers: Power[]; body: Body | null }> = {
  0: { powers: [], body: null },
  1: { powers: ['bolt'], body: null },
  2: { powers: ['bolt', 'echo'], body: 'big' },
  3: { powers: ['bolt', 'echo'], body: 'big' },
};

type Stage = 'fight' | 'clear' | 'pick' | 'soup' | 'end' | 'hole';
/** 굴: 아래로 가는 구멍과, 비운 뒤 전리품이 솟을 때까지 */
const HOLE = EXIT;
/** 무너지는 방에서 아래로 떨어지는 동안 */
const DROP_MS = 750;
/** 방마다 남은 할 일의 그림 */
const DEN_PIC: Record<DenId, string> = {
  shrooms: '🍄',
  tops: '🦀',
  pour: '🕳️',
  gold: '🪙',
  bridge: '🌉',
  drums: '🥁',
  crumble: '👊',
  dark: '🔥',
};
const SPILL_MS = 900;
const EAT_MS = 900;

export function createHordeScene(
  plan: HordePlan,
  ctx: SceneContext<HordeResult>,
): Scene<HordeResult> {
  const calm = isCalm();
  const rng = createRng(plan.seed, 1);
  const label = (key: string) => ctx.labels[key] ?? key;
  const controls = new Controls();
  controls.roaming = false;
  controls.strides = true;
  controls.strip = false;
  controls.only = plan.soul ? ['attack', 'dash', 'run'] : ['attack', 'dash', 'throw', 'run'];
  const deep = plan.deep ?? null;
  const fx = createFx();
  /** 찰떡 공이 마지막으로 튕긴 때 */
  let bounce = { at: -1e9, dir: 0 };
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let room = plan.from;
  const kit = { powers: [...KIT[room].powers], body: KIT[room].body };
  const ice = !!plan.ice;
  /** 언 강에 들고 온 진짜 무기와 펫 */
  const mine = plan.ice && plan.ice !== true ? plan.ice : null;
  const freeze = (): Horde => {
    const cold = plan.smelt
      ? startSmelt(room === 0 ? 1 : 2, rng, 36, falls)
      : plan.cave
        ? startCave(room as CaveRoom, rng, 36, falls)
        : startIce(room as IceRoom, rng, 36, falls);
    return mine ? equip(cold, mine) : cold;
  };
  /** 같은 얼음 방에서 이어 쓰러진 수, 비운 뒤의 김 나는 돌 */
  let falls = 0;
  let warm: Point | null = null;
  const begin = () => (ice ? freeze() : startRoom(room, rng, h.cap, kit));
  let h: Horde = plan.soul
    ? startYard(room as YardRoom, 36, plan.soul.pick, plan.soul.hand)
    : deep
      ? startDeep(deep, rng, 36)
      : ice
        ? freeze()
        : startRoom(room, rng, 36, kit);
  let stage: Stage = deep?.cleared ? 'hole' : 'fight';
  let stageAt = 0;
  let openedAt = 0;
  let closing: { at: number; run: () => void } | null = null;
  let done = false;
  const sum = { flown: 0, best: 0 };

  // 손맛
  let stopUntil = 0;
  let stops: number[] = [];
  let slow = { until: 0, k: 1 };
  let shake = { at: -1e9, k: 0 };
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();
  let cheer: { n: number; at: number } | null = null;
  let twinSwing: { at: number; dir: number; n: number; reach: number } | null = null;
  let blame: { from: Point; at: number } | null = null;
  /** 방의 마지막 하나가 화면에 부딪힌다 */
  let last: { kind: Exclude<Kind, 'boss'>; x: number; y: number } = {
    kind: 'wrig',
    x: 280,
    y: 260,
  };
  let splat: { at: number; x: number; y: number; kind: Exclude<Kind, 'boss'> } | null = null;
  let stepAt = 0;
  let drumAt = 0;
  // 버섯국
  let pot: Shroom[] = [];
  /** 할멈이 도로 뱉은 수 */
  let spat = 0;
  let tossed: { id: Shroom; at: number; from: Point; back: boolean }[] = [];
  let stirAt: number | null = null;
  let granny: { text: string; until: number } | null = null;
  let grewAt = -1e9;
  // 굴
  let foods = deep?.foods.map((f, i) => ({ heal: f.heal, pic: deep.foodPics[i]! })) ?? [];
  let ate = 0;
  let eatAt = -1e9;
  /** 전리품이 솟은 때와 이미 나에게 닿은 수 */
  let lootPics = deep?.lootPics ?? [];
  let spill: { at: number; got: number } | null = null;
  let holeAt = stage === 'hole' ? 0 : 1e9;
  /** 구멍에서 한 번 물러났다: 다시 들어가면 창이 뜬다 */
  let armed = true;
  let toldLoss = false;
  const used = new Set<PetId>();
  let dropAt: number | null = null;
  let toldGone = false;
  // 익숙한 사람에게 층마다 같은 말을 되풀이하지 않는다
  const fresh = !deep || deep.floor <= 2;

  const cam = { x: ROOM.w / 2, y: ROOM.h / 2, z: 1 };
  let ground: { canvas: HTMLCanvasElement; k: number; room: Room } | null = null;
  let stamps: Stamps | null = null;
  let huge: Stamps | null = null;
  const frames: number[] = [];

  // ── 방을 잇기 ───────────────────────────────────────

  function open(next: Room, again = false) {
    falls = again ? falls + 1 : 0;
    warm = null;
    room = next;
    h = begin();
    controls.take();
    fx.clear();
    stage = 'fight';
    stageAt = openedAt = now;
    slow = { until: 0, k: 1 };
    twinSwing = null;
    splat = null;
    blame = null;
    pot = [];
    tossed = [];
    stirAt = null;
    tip = again ? { text: label('tip.again'), until: now + 2200 } : null;
    const grim = room === 3 || h.floe?.bear || h.floe?.smelt || h.floe?.cave?.bat;
    fx.ring(grim ? 'roar' : 'good', grim ? -6 : 0);
  }
  const fadeTo = (run: () => void) => (closing ??= { at: now, run });
  const keep = () => {
    sum.flown += h.flown;
    sum.best = Math.max(sum.best, h.chain.best);
    h.flown = 0;
  };
  function finish() {
    if (done) return;
    done = true;
    ctx.finish(result());
  }
  const result = (): HordeResult => ({
    ms: Math.round(now),
    flown: sum.flown + h.flown,
    best: Math.max(sum.best, h.chain.best),
    from: plan.from,
    won: stage === 'clear' || stage === 'end',
    ...(h.yard && { soul: { held: { ...h.yard.held }, last: h.soul!.id } }),
  });
  const turn = (next: Stage) => {
    stage = next;
    stageAt = now;
  };

  function flow() {
    if (closing) return;
    const since = now - stageAt;
    if (deep) return delve(deep);
    if (h.over === 'lost' && stage === 'fight') {
      if (now - lostAt > 1100)
        fadeTo(() => {
          keep();
          open(room, true);
        });
      return;
    }
    if (stage === 'fight' && isClear(h)) {
      // 빈터는 단추를 눌러 떠난다: 쓰러뜨린 것이 아니다
      if (h.yard && (room === 1 || h.flown === 0)) return void fadeTo(leave);
      turn('clear');
      slow = { until: now + CLEAR.slow, k: 0.4 };
      splat = { at: now, ...last };
      fx.ring('bell');
      return;
    }
    // 고비가 넘어가면 져도 거기서부터다
    if (h.floe?.smelt) room = h.room as Room;
    if (stage === 'fight' && h.over === 'won') {
      turn('end');
      if (h.floe?.smelt) return;
      slow = { until: now + 1000, k: 0.3 };
      return;
    }
    if (stage === 'end' && since > 2900) return void fadeTo(leave);
    if (stage === 'clear' && since > CLEAR.all) {
      if (plan.only) return void fadeTo(leave);
      if (ice) return thaw();
      if (room === 2) return void fadeTo(() => (keep(), open(3)));
      turn('pick');
      h.props = POWERS[room as 0 | 1].map((p, i) => ({
        id: p.id,
        x: 145 + i * 135,
        y: PICK_AT.pick,
        r: 24,
      }));
      fx.ring('dig');
      hint('pick', 9000);
    }
    if (warm && gap(warm, h.me) < 34) {
      fx.ring('good', 3);
      fx.cloud(warm, 40);
      warm = null;
      fadeTo(() => (keep(), open((room + 1) as Room)));
    }
    if (stage === 'soup' && stirAt !== null && now - stirAt > 1300) served();
  }
  /** 김 나는 돌이 솟는다 */
  function thaw() {
    turn('hole');
    warm = warmSpot(h);
    fx.ring('dig');
    hint('warm', 9000);
  }
  function leave() {
    keep();
    finish();
  }

  // ── 굴의 한 층 ──────────────────────────────────────

  /** 싸움 → 전리품 → 구멍 */
  function delve(d: DeepPlan) {
    const since = now - stageAt;
    if (h.over === 'lost' && stage === 'fight') {
      if (toldLoss || now - lostAt <= 1100) return;
      toldLoss = true;
      tellFight(d, 'lost');
    } else if (stage === 'fight' && h.den?.fell) {
      // 그대로 다음 층이다: 규칙이 층을 바꾸면 장면이 새로 열린다
      turn('clear');
      h.done = true;
      dropAt = now;
      fx.ring('dash', -8);
    } else if (dropAt !== null) {
      if (toldGone || since < DROP_MS) return;
      toldGone = true;
      tellFight(d, 'won');
      dropAt = null;
      // 저녁이라 더 못 내려가면 이 층의 구멍 앞에 남는다
      Object.assign(h, { mobs: [], queue: [], waves: [] });
      turn('hole');
      holeAt = now;
    } else if (stage === 'fight' && (h.over === 'won' || isClear(h))) {
      const big = h.over === 'won';
      turn('clear');
      h.done = true;
      slow = { until: now + (big ? 1000 : CLEAR.slow), k: big ? 0.3 : 0.4 };
      // 할 일이 다른 방은 남은 것이 놀라 흩어지며 끝난다
      if (h.den?.got.size) {
        // 금딱지를 잡은 만큼 더 쏟아진다
        const all = lootPics;
        const n = Math.round(all.length * (1 + h.den.got.size / 4));
        lootPics = Array.from({ length: n }, (_, i) => all[i % all.length]!);
      }
      if (h.den) scatter(h, h.me, 520, 9);
      else if (!big) splat = { at: now, ...last };
      fx.ring('bell');
      tellFight(d, 'won');
    } else if (stage === 'clear' && !spill && since > SPILL_MS + (h.chief ? 900 : 0)) {
      // 싸움이 끝난 방: 쓰러진 큰 놈도 졸개도 치운다
      for (const m of h.mobs) if (m.mode !== 'flat') fx.cloud(m, m.kind === 'boss' ? 60 : 16);
      Object.assign(h, { over: null, chief: null, mobs: [], queue: [], waves: [], drops: [] });
      h.shots = [];
      h.zones = [];
      spill = { at: now, got: 0 };
      if (lootPics.length > 0) fx.ring('item');
    } else if (stage === 'clear' && spill) {
      const due = Math.floor((now - spill.at - LOOT.rise - LOOT.fly) / LOOT.step) + 1;
      while (spill.got < Math.min(due, lootPics.length)) {
        fx.ring('tap', spill.got++);
        fx.burst(h.me, '#ffe066', 3, 110, 4, true);
      }
      if (spill.got < lootPics.length) return;
      turn('hole');
      holeAt = now;
      spill = null;
      fx.ring('bell');
      fx.wave(HOLE, 90, '#b197fc', 12);
      if (fresh) hint('hole', 5000);
    } else if (stage === 'hole') {
      const off = Math.hypot(h.me.x - HOLE.x, h.me.y - HOLE.y);
      if (off > HOLE.away) armed = true;
      if (off > HOLE.r || !armed) return;
      armed = false;
      d.onHole();
    }
  }
  const lifeOf = (d: DeepPlan) =>
    Math.max(1, Math.min(d.maxHp, Math.ceil((h.me.hp / 100) * d.maxHp)));
  function tellFight(d: DeepPlan, outcome: 'won' | 'lost') {
    const reply = ctx.report?.({
      type: 'field/fight',
      foe: 0,
      result: {
        outcome,
        hp: outcome === 'won' ? lifeOf(d) : 0,
        ate,
        bombs: 0,
        chain: h.chain.best,
        ...(h.den?.id === 'gold' && { gold: h.den.got.size }),
        ...(h.den?.fell && { fell: true }),
        mates: d.mates.map((m, i) => ({ no: m.no, hp: m.hp, out: used.has(h.pets[i]!.id) })),
      },
    });
    ate = 0;
    // 큰 놈을 이기면 규칙이 기운을 차리게 한다
    if (reply?.hp !== undefined) h.me.hp = Math.min(100, (reply.hp / d.maxHp) * 100);
  }
  function eat() {
    const [food] = foods;
    if (!food || h.over || now < eatAt + EAT_MS) return;
    if (h.me.hp >= 99.5) return void fx.word(h.me, label('full'), 17, '#dee2e6', 30);
    if (stage === 'fight') ate++;
    else if (ctx.report && !ctx.report({ type: 'field/eat' }).ok) return;
    eatAt = now;
    foods = foods.slice(1);
    h.me.hp = Math.min(100, h.me.hp + food.heal);
    fx.ring('eat');
    fx.burst(h.me, '#8ce99a', 7, 130, 5);
    fx.word(h.me, food.pic, 26, '#ffffff', 44);
  }

  /** 돌이나 버섯을 때렸다 */
  function strike(id: string) {
    const at = h.props.find((p) => p.id === id);
    if (!at || closing) return;
    if (stage === 'pick') {
      const power = id as Power;
      kit.powers.push(power);
      h.powers.add(power);
      h.props = [];
      stop(80);
      jolt(8);
      fx.ring('great');
      fx.burst(at, '#c0b8d8', 12, 230, 5);
      fx.wave(at, 90, '#fff3bf', 10);
      fx.word(at, label(`power.${id}`), 25, '#ffe066', 40);
      if (room === 0) return void setTimeoutIn(1300, () => fadeTo(() => (keep(), open(1))));
      return void setTimeoutIn(1100, () => {
        turn('soup');
        h.props = (['red', 'blue', 'spot'] as const).map((s, i) => ({
          id: s,
          x: 145 + i * 135,
          y: PICK_AT.soup,
          r: 22,
        }));
        granny = { text: label('soup.hi'), until: now + 5000 };
        fx.ring('bubble');
        hint('soup', 9000);
      });
    }
    if (stage !== 'soup' || stirAt !== null || pot.length + tossed.length >= 2) return;
    tossed.push({ id: id as Shroom, at: now, from: { x: at.x, y: at.y }, back: false });
    fx.ring('hit', 3);
    fx.burst(at, '#ffffff', 5, 140, 4);
  }
  function served() {
    const key = [...pot].sort().join('+');
    const body = SOUP[key];
    stirAt = null;
    if (!body) {
      // 두 번 틀리면 되는 짝을 알려 준다
      granny = { text: label(++spat < 2 ? 'soup.no' : 'soup.tell'), until: now + 4500 };
      tossed = pot.map((id, i) => ({
        id,
        at: now + i * 120,
        from: h.props.find((p) => p.id === id)!,
        back: true,
      }));
      pot = [];
      fx.ring('no');
      return;
    }
    pot = [];
    kit.body = body;
    h.me.body = body;
    grewAt = now;
    h.props = [];
    stop(120);
    jolt(12);
    fx.ring('great');
    fx.wave(h.me, 110, '#ffd43b', 12);
    fx.burst(h.me, '#ffe066', 14, 240, 6, true);
    fx.word(h.me, label(`soup.${body}`), 30, '#ffe066', 60);
    setTimeoutIn(1900, () => fadeTo(() => (keep(), open(2))));
  }
  /** 판의 시각으로 잰 뒤에 할 일 */
  let laters: { at: number; run: () => void }[] = [];
  const setTimeoutIn = (ms: number, run: () => void) => laters.push({ at: now + ms, run });

  // ── 손맛 ───────────────────────────────────────────

  const jolt = (k: number) => {
    if (now - shake.at > 160 || k >= shake.k) shake = { at: now, k };
  };
  /** 멈칫은 1초에 셋까지 */
  const stop = (ms: number) => {
    stops = stops.filter((t) => now - t < 1000);
    if (stops.length >= 3 && ms < 90) return;
    stops.push(now);
    stopUntil = Math.max(stopUntil, now + ms);
  };
  const hint = (key: string, ms = TIP_MS) => {
    if (told.has(key)) return;
    told.add(key);
    tip = { text: label(`tip.${key}`), until: now + ms };
    ctx.teach?.(key);
  };
  let lostAt = 0;

  function see(e: HordeEvent) {
    const { me } = h;
    switch (e.type) {
      case 'swing':
        if (e.twin) twinSwing = { at: h.t, dir: e.dir, n: e.n, reach: e.reach };
        else fx.ring('swing', e.n === 0 ? -5 : e.n === 3 ? 3 : 0);
        if (e.n === 0 && !e.twin) fx.wave(e, e.reach + 6, '#ffffff', 9);
        break;
      case 'cut':
        if (e.launched) {
          stop(e.heavy || e.n > 5 ? 60 : 45);
          jolt(4 + Math.min(4, e.n * 0.5));
          fx.ring('heavy');
        } else fx.ring('hit');
        break;
      case 'hit':
        fx.burst(e, '#ffffff', 2, 130, 3);
        break;
      case 'fly': {
        fx.note(e.n - 1);
        fx.burst(e, '#ffe066', 1, 120, 7, true);
        const m = h.mobs.find((o) => o.mode === 'fly' && o.x === e.x && o.y === e.y);
        if (m && m.kind !== 'boss') last = { kind: m.kind, x: m.x, y: m.y };
        if (room === 0 && fresh) hint('bowl');
        break;
      }
      case 'cheer':
        cheer = { n: e.n, at: now };
        if (e.n >= 20) {
          stop(90);
          jolt(12);
          fx.ring('great', e.n >= 30 ? 4 : 0);
          slow = { until: now + 390, k: 0.45 };
        } else {
          jolt(6);
          fx.ring('good', e.n >= 10 ? 4 : 0);
        }
        break;
      case 'wall':
        jolt(3);
        fx.ring('thud');
        fx.crack(e, e.dir);
        fx.burst(e, '#ffd43b', 3, 120, 6, true);
        break;
      case 'pop':
        stop(60);
        jolt(9);
        fx.ring('blast', (e.nth - 1) * 2);
        fx.cloud(e, POP.r);
        break;
      case 'hurt': {
        stop(60);
        jolt(6);
        fx.ring('hurt');
        const by = h.mobs.find((m) => m.id === e.by);
        blame = { from: by ? { x: by.x, y: by.y } : { x: e.x, y: e.y }, at: now };
        fx.burst(me, '#ff8787', 7, 170, 4);
        break;
      }
      case 'tink':
        fx.ring('block');
        fx.word(e, label('tink'), 19, '#dee2e6', 26);
        if (h.floe) hint(h.floe.cave ? 'shell' : 'thud', 6000);
        if (h.chief?.hard && h.mobs.some((m) => m.kind === 'boss' && gap(m, e) < 90))
          hint(deep ? 'side' : 'back');
        break;
      case 'dash':
        fx.ring('dash');
        fx.burst(me, '#9a91ad', 5, 90, 4);
        break;
      case 'stone':
        fx.ring('throw');
        break;
      case 'dead':
        fx.ring('lost');
        lostAt = now;
        jolt(12);
        break;
      case 'echo':
        fx.ring('bell', -5);
        fx.wave(me, 170, '#b197fc', 14);
        break;
      case 'spit':
        if (!h.land.has('blank')) fx.ring('bubble', 3);
        break;
      case 'bolt':
        fx.ring('zap');
        fx.zap(e.from, e.to);
        break;
      case 'raise':
        fx.wave(e, 26, '#ffa8a8', 6);
        fx.ring('knock', 5);
        break;
      case 'prop':
        strike(e.id);
        break;
      case 'warn':
        // 이름 없는 굴의 졸개는 소리가 없다
        if (e.kind !== 'boss' && h.land.has('blank')) break;
        fx.ring(e.kind === 'boss' ? 'roar' : 'tap', e.kind === 'boss' ? -8 : -5);
        break;
      case 'flame':
        fx.flame(e, e.dir);
        fx.ring('sizzle');
        fx.ring('roar', 3);
        break;
      case 'trick':
        trick(e);
        break;
      case 'den':
        den(e);
        break;
      case 'boss':
        boss(e);
        break;
      case 'plop':
        fx.splash(e);
        fx.ring('splash', Math.min(14, e.n - 1));
        jolt(2);
        break;
      case 'tilt':
      case 'clash':
      case 'crackle':
      case 'swell':
      case 'sunk':
      case 'saved':
      case 'rise':
      case 'stomp':
      case 'bear':
      case 'smelt':
      case 'cave':
        cold(e);
        break;
      case 'soul':
        soul(e.e);
        break;
      case 'silver':
        if (e.what === 'halo') fx.ring('magic', 4);
        else if (e.what !== 'back') fx.ring('swing', 5);
        if (e.what === 'leak') fx.ring('snap', 5);
        break;
      case 'body': {
        if (e.e.type === 'bounce') bounce = { at: h.t, dir: e.e.dir };
        const feel = showBody(fx, e.e, h.ate!.id);
        if (feel.stop > 0) stop(feel.stop);
        if (feel.shake > 0) jolt(feel.shake);
        break;
      }
      case 'straw':
        fx.burst(e, '#f0c95a', 9, 150, 4);
        fx.ring('snap', -2);
        break;
      case 'stolen':
        fx.word(e, label('stolen'), 17, '#ffe8a3', -14);
        fx.ring('no');
        break;
      case 'swap':
        fx.ring('grab', 3);
        fx.wave(e, 40, '#ffffff', 6);
        ctx.teach?.(`swap.${h.soul!.id}`);
        break;
      case 'break':
        stop(60);
        jolt(9);
        fx.ring('crack', -4);
        fx.burst(e, '#8b8994', 14, 230, 8);
        break;
      case 'gift':
        gift(e);
        break;
      case 'haze':
        fx.ring('dash', 6);
        fx.burst(e.from, '#dee7ec', 6, 90, 8);
        fx.burst(e.to, '#dee7ec', 4, 60, 7);
        break;
      case 'split':
        fx.ring('snap', 4);
        fx.wave(e, 30, '#fff3bf', 6);
        fx.word(e, label('split'), 17, '#fff3bf', 24);
        break;
      case 'spill':
        stop(110);
        jolt(11);
        fx.ring('thud', -4);
        fx.ring('good', 2);
        fx.cloud(e, 46);
        fx.word(e, label('spill'), 26, '#ffe066', 46);
        hint('ride', 6000);
        break;
      case 'ride':
        stop(60);
        fx.ring('roar', 7);
        fx.wave(e, 70, '#ffd43b', 10);
        fx.word(e, label('ride'), 28, '#ffd43b', 52);
        break;
      case 'bump':
        jolt(6);
        fx.ring('thud', 3);
        fx.burst(e, '#ffd43b', 5, 160, 5, true);
        break;
      case 'drop':
        jolt(4);
        fx.ring('thud', 2);
        fx.cloud(e, e.r * 0.8);
        break;
      default:
    }
  }
  /** 넋의 짓이 내는 소리와 흔들림(jobs/soul.md §7) */
  function soul(e: SoulEvent) {
    const { me } = h;
    switch (e.type) {
      case 'go':
        if (h.soul!.id === 'tusk') {
          jolt(5);
          fx.ring('roar', 8);
          fx.cloud({ x: me.x, y: me.y + 8 }, 24);
        } else if (h.soul!.id === 'tongue') fx.ring('throw', 5);
        break;
      case 'stick':
        stop(15);
        jolt(1);
        fx.ring('hit', e.n);
        fx.burst(e.at, '#ffffff', 3, 150, 4);
        break;
      case 'slam': {
        if (e.n === 0) break;
        stop(Math.min(150, 60 + e.n * 15));
        jolt(Math.min(20, 6 + e.n * 2));
        fx.ring('thud', -3);
        fx.ring('crack', -2);
        for (let i = 0; i < Math.min(3, e.n); i++) {
          const off = (i - (Math.min(3, e.n) - 1) / 2) * 22;
          fx.crack(
            { x: e.at.x - Math.sin(e.dir) * off, y: e.at.y + Math.cos(e.dir) * off },
            e.dir + Math.PI,
          );
        }
        fx.wave(e.at, 40 + e.n * 9, '#ffffff', 10);
        fx.burst(e.at, '#ffd43b', 5 + e.n * 2, 260, 7, true);
        break;
      }
      case 'flop':
        jolt(7);
        stop(50);
        fx.ring('thud', 2);
        fx.word(me, label('dizzy'), 17, '#ffe8a3', 44);
        break;
      case 'slash':
        fx.ring('swing', 4);
        fx.wave(e.at, 48, BLUE, 8);
        break;
      case 'lick':
        stop(30);
        jolt(2);
        fx.ring('snap', e.n);
        fx.burst(e.at, '#ff8fa0', 5, 150, 4);
        if (fresh) hint('soul.spit', 5000);
        break;
      case 'zip':
        fx.ring('snap', -3);
        fx.ring('dash', 5);
        break;
      case 'spit':
        jolt(5);
        fx.ring('throw', -2);
        fx.burst(
          { x: e.at.x + Math.cos(e.dir) * 26, y: e.at.y + Math.sin(e.dir) * 26 },
          '#ffc4cd',
          6,
          200,
          4,
        );
        break;
      case 'big':
        stop(90);
        jolt(12);
        fx.ring('thud', -4);
        fx.ring('blast', -6);
        fx.wave(e.at, 70, '#ffffff', 12);
        fx.burst(e.at, '#ffd43b', 9, 260, 7, true);
        break;
      case 'whiff':
        fx.ring('no', -3);
        break;
      case 'pour':
        fx.ring('splash');
        for (const i of [0.25, 0.6, 1]) {
          const p = e.path[Math.floor((e.path.length - 1) * i)];
          if (p) fx.burst(p, '#d8f1ff', 5, 150, 4);
        }
        if (fresh) hint('soul.ride', 6000);
        break;
      case 'ride':
        fx.ring('splash', 5);
        fx.ring('dash', 3);
        break;
      default:
    }
  }
  /** 얼음에서만 나는 일(jobs/ice.md §7) */
  function cold(e: Extract<HordeEvent, { x: number }>) {
    switch (e.type) {
      case 'tilt':
        stop(90);
        jolt(14);
        fx.ring('thud', -6);
        fx.wave(e, 150, '#ffffff', 14);
        break;
      case 'clash': {
        stop(80);
        jolt(14);
        fx.ring('blast', -8);
        const side = e.dir + Math.PI / 2;
        for (const d of [-46, -16, 16, 46])
          fx.splash({ x: e.x + Math.cos(side) * d, y: e.y + Math.sin(side) * d }, 1.2);
        break;
      }
      case 'crackle':
        stop(60);
        jolt(8);
        fx.ring('snap', 5);
        fx.burst(e, '#dff3ff', 8, 170, 7, true);
        fx.splash(e, 1.3);
        break;
      case 'swell':
        fx.ring('bubble', -6);
        hint('swell', 5000);
        break;
      case 'rise':
        fx.splash(e, 0.55);
        break;
      case 'stomp':
        jolt(5);
        fx.ring('thud', -2);
        fx.wave(e, 54, '#dff3ff', 8);
        hint('thin', 6000);
        break;
      case 'sunk':
        jolt(6);
        fx.ring('splash', -4);
        fx.splash(e, 1.4);
        fx.word(e, label('sunk'), 26, '#bfe6fb', 40);
        break;
      case 'saved':
        fx.ring('grab');
        fx.splash(e, 0.8);
        hint('saved', 3600);
        break;
      case 'bear':
        bearDid(e);
        break;
      case 'smelt':
        smeltDid(e);
        break;
      case 'cave':
        caveDid(e);
        break;
      default:
    }
  }
  function caveDid(e: Extract<HordeEvent, { type: 'cave' }>) {
    const bat = h.mobs.find((m) => m.kind === 'boss');
    switch (e.what) {
      case 'ping':
        jolt(2);
        fx.ring(ICY[Math.min(4, e.n)]!, Math.max(0, e.n - 4) * 2);
        fx.burst(e, '#dff6ff', 4, 130, 6, true);
        break;
      case 'kick':
        if (e.n === 0) {
          fx.ring('knock', 6);
          break;
        }
        stop(90);
        jolt(10);
        fx.ring('heavy', -3);
        fx.burst(e, '#e3f6ff', 9, 220, 5);
        fx.wave(e, 60, '#ffffff', 9);
        hint('block', 4500);
        break;
      case 'bonk':
        jolt(5);
        fx.ring('thud', 3);
        fx.ring('snap', 6);
        fx.burst(e, '#bfe8f8', 7, 180, 5);
        break;
      case 'ring':
        stop(60);
        jolt(8);
        fx.ring('bell', -5);
        break;
      case 'icicle':
        stop(30);
        jolt(7);
        fx.ring('crack', 4);
        fx.burst(e, '#dff6ff', 10, 230, 6);
        fx.wave(e, 46, '#ffffff', 7);
        break;
      case 'hang':
        fx.ring('dash', -7);
        break;
      case 'plunge':
        stop(60);
        jolt(10);
        fx.ring('thud', -3);
        fx.burst(e, '#dff6ff', 8, 190, 5);
        fx.word(e, label('stuck'), 26, '#ffe066', 74);
        hint('stuck', 5000);
        break;
      case 'launch':
        stop(e.n ? 110 : 160);
        jolt(16);
        fx.ring('great', e.n * 2);
        fx.ring('bow', -6);
        fx.wave(e, 90, '#ffe066', 12);
        break;
      case 'bounce':
        stop(40);
        jolt(10);
        fx.ring('heavy', e.n * 2);
        fx.burst(e, '#ffe066', 9, 240, 7, true);
        fx.word(e, label('boing'), 24, '#ffffff', 20);
        break;
      case 'smash':
        stop(120);
        jolt(18);
        fx.ring('blast', -4);
        fx.ring('crack');
        fx.cloud(e, 60);
        fx.burst(e, '#bfe8f8', 18, 330, 8);
        fx.word(e, label('smash'), 36, '#bfe6fb', 60);
        break;
      case 'regrow':
        fx.ring('ice3', 2);
        fx.wave(e, 40, '#dff6ff', 5);
        break;
      case 'dizzy':
        fx.ring('reel', 4);
        break;
      case 'swell':
        fx.ring('bubble', -8);
        hint('cry', 5000);
        break;
      case 'cry':
        jolt(6);
        fx.ring('roar', 7);
        break;
      case 'again':
        fx.ring('roar', 14);
        break;
      case 'who': {
        // 벽 너머의 메아리는 멀고 작게
        const far = e.n % 2 === 1;
        const at = far || !bat ? { x: h.me.x, y: Math.max(MID.y - 210, h.me.y - 190) } : bat;
        fx.word(at, label(e.n < 2 ? 'who' : 'me'), far ? 19 : 27, far ? '#d9b8ff' : '#ffffff', 60);
        break;
      }
      default:
    }
  }
  function smeltDid(e: Extract<HordeEvent, { type: 'smelt' }>) {
    const over = h.floe!.smelt!.belly;
    switch (e.what) {
      case 'glow':
        fx.ring('bubble', -7);
        break;
      case 'burst':
        stop(120);
        jolt(20);
        fx.ring('blast', -6);
        fx.ring('splash', -7);
        fx.splash(e, 3.4);
        fx.wave(e, 110, '#dff3ff', 14);
        fx.burst(e, '#dff3ff', 12, 260, 8, true);
        break;
      case 'land':
        stop(60);
        jolt(12);
        fx.ring('thud', -7);
        fx.wave(e, 90, '#ffffff', 12);
        fx.word(e, label(over ? 'over' : 'flop'), 28, '#ffe066', 84);
        if (over) hint('over', 3000);
        else hint('flop', 3000);
        break;
      case 'bonk':
        stop(140);
        jolt(16);
        fx.ring('thud', -4);
        fx.ring('good', 2);
        fx.burst(e, '#ffffff', 14, 240, 9, true);
        fx.cloud(e, 50);
        fx.word(e, label('bonk'), 40, '#ffe066', e.y < 170 ? -60 : 60);
        break;
      case 'slip':
        fx.ring('splash', -3);
        fx.splash(e, 1.6);
        break;
      case 'part':
        jolt(18);
        fx.ring('roar', -9);
        hint('smelt.1', 6500);
        break;
      case 'rise':
        fx.ring('splash', -5);
        fx.splash(e, 2.2);
        hint('smelt.1', 6500);
        break;
      case 'suck':
        fx.ring('roar', -5);
        break;
      case 'gulp':
        jolt(3);
        fx.ring('eat', Math.min(12, e.n));
        fx.word(e, `${Math.min(5, e.n)}`, 24, '#ffd8a8', e.y < 170 ? -50 : 60);
        break;
      case 'spit':
        jolt(8);
        fx.ring('bubble', 4);
        fx.word(e, label('spit'), 30, '#bfe6fb', e.y < 170 ? -56 : 60);
        hint('spit', 4000);
        break;
      case 'full':
        stop(180);
        jolt(14);
        fx.ring('great', -3);
        break;
      case 'last':
        jolt(18);
        fx.ring('roar', -11);
        break;
      case 'end':
        fx.ring('eat', -9);
        break;
      default:
    }
  }
  function bearDid(e: Extract<HordeEvent, { type: 'bear' }>) {
    switch (e.what) {
      case 'throw':
        fx.ring('throw', -5);
        break;
      case 'snag':
        jolt(6);
        fx.ring('grab', -3);
        fx.word(e, label('snag'), 22, '#ffc9c9', 40);
        break;
      case 'miss':
        fx.ring('reel', -3);
        break;
      case 'sweep':
        jolt(8);
        fx.ring('swing', -9);
        break;
      case 'shake':
        jolt(10);
        fx.ring('thud', -7);
        break;
      case 'teeter':
        fx.ring('knock', 4);
        fx.word(e, label('teeter'), 24, '#ffe066', 74);
        hint('teeter', 3000);
        break;
      case 'flail':
        fx.ring('thud', -3);
        fx.word(e, label('flail'), 24, '#ffd43b', 74);
        break;
      case 'dunk':
        stop(180);
        jolt(18);
        fx.ring('splash', -8);
        fx.ring('great', 2);
        fx.splash(e, 3);
        fx.word(e, label('dunk'), 44, '#bfe6fb', e.y < 190 ? -56 : 80);
        break;
      case 'climb':
        fx.ring('splash', -4);
        fx.splash(e, 1.8);
        break;
      default:
    }
  }

  /** 할 일이 다른 방에서만 나는 일 */
  function den(e: Extract<HordeEvent, { type: 'den' }>) {
    switch (e.what) {
      case 'kick':
        stop(60);
        jolt(7);
        fx.ring('heavy', -4);
        fx.burst(e, '#d0c8dd', 7, 190, 5);
        break;
      case 'plug':
        stop(120);
        jolt(14);
        fx.ring('thud', -6);
        fx.ring('good');
        fx.cloud(e, 54);
        fx.wave(e, 80, '#fff3bf', 10);
        break;
      case 'fall':
        fx.ring('dash', 7);
        break;
      case 'crack':
        jolt(4);
        fx.ring('snap', -4);
        break;
      case 'shake':
        jolt(7);
        fx.ring('roar', -9);
        break;
      case 'gone':
        stop(70);
        jolt(14);
        fx.ring('blast', -7);
        fx.cloud(e, 60);
        break;
      case 'light':
        stop(60);
        fx.ring('sizzle');
        fx.ring('good', 3);
        fx.wave(e, 130, '#ffd43b', 14);
        break;
      case 'gold':
        stop(70);
        fx.ring('great', 2);
        fx.burst(e, '#ffd43b', 16, 260, 7, true);
        fx.word(e, label('den.gold.got'), 22, '#ffd43b', 40);
        break;
      case 'beat':
        jolt(5);
        fx.ring('knock', -5);
        fx.burst(e, '#ff8787', 5, 170, 5);
        break;
      case 'free':
        stop(150);
        jolt(18);
        fx.ring('blast', -5);
        fx.wave(e, 300, '#ffd43b', 18);
        break;
      default:
    }
  }
  /** 고른 힘이 터졌다 */
  function gift(e: Extract<HordeEvent, { type: 'gift' }>) {
    const { me } = h;
    if (e.what === 'ward' || e.what === 'mist') {
      fx.ring('block', 5);
      fx.wave(me, e.what === 'mist' ? 130 : 40, '#c5f6fa', e.what === 'mist' ? 14 : 8);
      fx.word(me, label('gift.ward'), 20, '#c5f6fa', 34);
    } else if (e.what === 'rise') {
      stop(160);
      jolt(14);
      fx.ring('great');
      fx.wave(me, 130, '#ffd43b', 16);
      fx.word(me, label('gift.rise'), 30, '#ffd43b', 54);
    } else {
      fx.ring('good', 5);
      fx.wave(me, 34, '#ffe066', 6);
      fx.word(me, label('gift.ripe'), 19, '#ffe066', 32);
    }
  }
  let popAt = -1e9;
  /** 굴에서만 나오는 펫 열의 소리와 튀는 것 */
  function wild(e: Extract<HordeEvent, { type: 'trick' }>) {
    if (e.id === 'badger') {
      jolt(6);
      fx.ring('dig', -3);
      fx.cloud(e, 50);
    } else if (e.id === 'bee') fx.ring('tap', 9);
    else if (e.id === 'fox') {
      fx.ring('sizzle');
      jolt(4);
    } else if (e.id === 'weasel') {
      popAt = h.t;
      stop(40);
      jolt(8);
      fx.ring('dig', 2);
      fx.ring('knock', 4);
      fx.cloud(e, 58);
      fx.wave(e, 90, '#d9b38c', 12);
    } else if (e.id === 'crow') {
      fx.ring('roar', 6);
      fx.wave(e, 150, '#7048e8', 12);
    } else if (e.id === 'phoenix') {
      fx.ring('sizzle', 3);
      fx.burst(e, '#ff922b', 3, 150, 6);
    } else if (e.id === 'rabbit') {
      stop(90);
      fx.ring('bell', 7);
      fx.wave({ x: ROOM.w / 2, y: ROOM.h / 2 }, 260, '#fff3bf', 10);
    } else if (e.id === 'whale') {
      if (e.what === 'hit') return fx.ring('splash', -5);
      stop(110);
      jolt(18);
      fx.ring('blast', -6);
      fx.wave(e, 240, '#a5d8ff', 18);
    } else if (e.id === 'dragon') {
      jolt(10);
      fx.ring('blast', -2);
    }
  }
  function trick(e: Extract<HordeEvent, { type: 'trick' }>) {
    if (e.what === 'go') {
      told.add('used');
      used.add(e.id);
      const [name, up] = (
        {
          pup: ['roar', 9],
          goat: ['knock', -3],
          hog: ['dash', -5],
          spider: ['snap', 3],
          imugi: ['splash', 0],
          tiger: ['dash', 8],
          pony: ['tap', -3],
          badger: ['dig', 0],
          bee: ['tap', 7],
          fox: ['dash', 3],
          crow: ['roar', 9],
          weasel: ['dig', 5],
          phoenix: ['roar', 5],
          rabbit: ['magic', 5],
          whale: ['roar', -7],
          steed: ['zap', 0],
          dragon: ['roar', -5],
        } as const
      )[e.id];
      fx.ring(name, up);
      fx.wave(e, 34, '#ffd43b', 6);
      if (e.id === 'imugi') jolt(5);
      return;
    }
    if (!(e.id in PET)) return wild(e);
    if (e.what === 'end') {
      if (e.id !== 'pup') return;
      const bunch = h.mobs.filter((m) => m.mode === 'stun').length;
      if (bunch < 3) return;
      fx.ring('good');
      const { me } = h;
      fx.word(
        { x: me.x + Math.cos(me.dir) * 60, y: me.y + Math.sin(me.dir) * 60 },
        label('gather'),
        24,
        '#ffe066',
        30,
      );
      return;
    }
    if (e.id === 'pup') {
      fx.ring('roar', 10);
      fx.wave(e, 44, '#fff3bf', 4);
    } else if (e.id === 'tiger') {
      fx.ring('swing', 6);
      fx.claw(e, e.dir);
    } else if (e.id === 'pony') {
      stop(55);
      jolt(9);
      fx.ring('heavy', -3);
      fx.wave({ x: e.x + Math.cos(e.dir) * 40, y: e.y + Math.sin(e.dir) * 40 }, 60, '#ffffff', 10);
    } else if (e.id === 'hog') {
      jolt(7);
      fx.ring('roar', -2);
    }
  }
  function boss(e: Extract<HordeEvent, { type: 'boss' }>) {
    switch (e.what) {
      case 'hit':
        fx.burst(e, '#fff3bf', 4, 190, 5);
        fx.ring('hit', -4);
        break;
      case 'flip':
        stop(180);
        jolt(16);
        fx.ring('blast', -4);
        fx.word(e, label('flip'), 34, '#ffd43b', 60);
        fx.burst(e, '#ffe066', 14, 260, 8, true);
        hint('flip', 2800);
        break;
      case 'slam':
        jolt(14);
        fx.ring('thud', -5);
        fx.wave(e, SLAM_R, '#ffc9c9', 14);
        fx.cloud(e, 60);
        break;
      case 'spin':
        fx.ring('dash', -6);
        break;
      case 'bounce':
        jolt(8);
        fx.ring('thud');
        break;
      case 'butt':
        jolt(4);
        fx.ring('heavy', -5);
        break;
      case 'sweep':
        jolt(8);
        fx.ring('swing', -9);
        break;
      case 'leap':
        fx.ring('dash', -3);
        break;
      case 'land':
        jolt(14);
        fx.ring('thud', -5);
        fx.wave(e, LEAP.r, '#ffc9c9', 14);
        fx.cloud(e, 50);
        break;
      case 'fan':
        fx.ring('throw', -4);
        break;
      case 'rain':
        fx.ring('roar', -3);
        break;
      case 'call':
        fx.ring('roar', 2);
        fx.word(e, label('call'), 22, '#ffc9c9', 60);
        break;
      case 'dead':
        stop(260);
        jolt(18);
        fx.ring('won');
        fx.word(e, label('won'), 42, '#ffd43b', 70);
        fx.burst(e, '#ffe066', 22, 320, 9, true);
        break;
      default:
    }
  }

  // ── 한 걸음 ─────────────────────────────────────────

  const toRoom = (p: Point): Point => ({
    x: cam.x + (p.x - view.width / 2) / cam.z,
    y: cam.y + (p.y - view.height / 2) / cam.z,
  });

  function read(input: InputFrame): HordeInput | null {
    controls.mates =
      stage === 'fight' ? h.pets.map((p) => ({ out: false, can: isReady(h, p) })) : [];
    if (deep)
      controls.only = [
        'attack',
        'dash',
        'throw',
        'run',
        ...(foods.length > 0 ? ['eat' as const] : []),
      ];
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    if (now < stopUntil) return null;
    const k = controls.take();
    if (closing || stage === 'end') return IDLE;
    if (k.eat) eat();
    const at = controls.cursor;
    return {
      x: k.moveX,
      y: k.moveY,
      run: controls.running,
      aim: at ? toward(h.me, toRoom(at)) : null,
      attack: k.attackPressed,
      held: k.attackHeld,
      dash: k.dash,
      stone: k.throw && !h.yard,
      tricks: (k.mates ?? []).filter((m) => m.out).map((m) => m.i),
    };
  }
  /** 빈터에서 멧돼지를 부르는 단추 */
  const callAt = () => ({
    x: view.width / 2,
    y: view.width > view.height ? 32 : 34,
    w: 176,
    h: 46,
  });
  function calls(input: InputFrame) {
    if (room !== 1 || h.yard!.over || h.t < 1500 || closing) return;
    const b = callAt();
    const on = input.pad?.pressed.some(
      (p) => Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.y - b.y) < b.h / 2,
    );
    if (!on && !input.pad?.keyPressed.includes('item')) return;
    h.yard!.over = true;
    fx.ring('roar', -4);
  }

  function update(dt: number, input: InputFrame, at: number) {
    now = at;
    fx.tick(now);
    controls.place(view.width, view.height);
    h.cap = view.width < 520 ? 36 : 48;
    if (h.yard) calls(input);
    const run = read(input);
    if (closing && now - closing.at > FADE_MS) {
      const { run: next } = closing;
      closing = null;
      next();
      return;
    }
    if (!run) return;
    stepHorde(h, run, rng, dt * (now < slow.until ? slow.k : 1));
    const seen = h.events;
    h.events = [];
    for (const e of seen) see(e);
    const due = laters.filter((l) => now >= l.at);
    if (due.length > 0) {
      laters = laters.filter((l) => now < l.at);
      for (const l of due) l.run();
    }
    for (const t of tossed) if (!t.back && now - t.at > 520) land(t.id);
    tossed = tossed.filter((t) => now - t.at <= 520);
    flow();
    steps();
    talk();
  }
  function land(id: Shroom) {
    pot.push(id);
    fx.ring('splash', pot.length * 2);
    fx.burst({ x: POT.x, y: POT.y - 14 }, '#d8f5a2', 7, 130, 5);
    if (pot.length < 2) return;
    stirAt = now;
    fx.ring('bubble', -4);
  }
  /** 커진 발소리와 북소리 */
  function steps() {
    if (h.me.body === 'big' && h.me.moving && !h.over && now > stepAt) {
      stepAt = now + (h.me.running ? 210 : 320);
      jolt(2);
      fx.ring('thud', -9);
      fx.burst({ x: h.me.x, y: h.me.y + 16 }, '#8f86a3', 4, 80, 4);
    }
    if (now > drumAt && h.mobs.some((m) => m.kind === 'drum' && m.mode !== 'flat')) {
      drumAt = now + 640;
      fx.ring('knock', -9);
    }
  }
  function talk() {
    if (stage !== 'fight') return;
    const since = now - openedAt;
    if (since > 300) {
      if (h.yard) ctx.teach?.(room === 0 ? `soul.0.${h.soul!.id}` : 'soul.1');
      else if (ice) ctx.teach?.(plan.smelt ? 'smelt.0' : `${plan.cave ? 'cave' : 'ice'}.${room}`);
    }
    if (h.yard) {
      const { tusk, tongue, scale } = h.yard.uses;
      if (since > 1500 && tusk + tongue + scale === 0)
        hint(room === 0 ? `soul.0.${h.soul!.id}` : 'soul.1', 6000);
      return;
    }
    if (ice) {
      if (plan.smelt) {
        if (since > 1500) hint('smelt.0', 6000);
        return;
      }
      if (since > 1500) hint(`${plan.cave ? 'cave' : 'ice'}.${room}`, 7000);
      return;
    }
    if (deep) {
      // 처음 보는 방이니 층마다 한 번씩은 말해 준다
      if (h.den?.id === 'gold' && h.den.left === 0) hint('hole', 5000);
      if (deep.den) return void (since > 1500 && hint(`den.${deep.den}`, 6500));
      // 땅이 바뀌고 처음 두 번만
      const [trait] = deep.traits;
      if (trait && !deep.boss && deep.traits.length < 2 && [0, 5].includes((deep.floor - 1) % 20))
        return void (since > 1200 && hint(`land.${trait}`, 7000));
      if (deep.boss) return void (since > 1700 && deep.floor <= 15 && hint('chief', 6000));
      if (!fresh) return;
      if (since > 1500) hint('three', 6000);
      if (since > 9000 && h.pets.length > 0) hint('mates', 6000);
      else if (since > 9000 && h.flown > 0) hint('hold', 6000);
    } else if (room === 0) {
      if (since > 1500) hint('three', 6000);
      if (since > 9000 && h.flown > 0) hint('hold', 6000);
    } else if (room === 1) {
      if (since > 1700) hint('pup', 6000);
    } else if (room === 2) {
      if (since > 1600) hint('all', 6000);
    } else if (since > 1700) hint('boss', 6000);
  }

  // ── 그리기 ──────────────────────────────────────────

  function frame() {
    const wide = view.width > view.height;
    const z = wide ? Math.min(1.25, view.height / (ROOM.h + 14)) : view.width / 392;
    cam.z = z;
    const [hw, hh] = [view.width / 2 / z, view.height / 2 / z];
    // 폰에서는 위에 글, 아래에 단추가 있어 그만큼 더 밀 수 있다
    const [top, low] = wide ? [6, 6] : [(h.floe?.cave ? 150 : 84) / z, 176 / z];
    const hold = (v: number, half: number, long: number, a: number, b: number) =>
      long + a + b <= half * 2
        ? long / 2 + (b - a) / 2
        : Math.min(long + b - half, Math.max(half - a, v));
    // 얼음에서는 내가 선 판이 다 보이게: 물가가 안 보이면 어디로 빠뜨릴지 모른다
    const on = h.floe?.plates.reduce((a, b) => (gap(a, h.me) - a.r < gap(b, h.me) - b.r ? a : b));
    const eye = on
      ? { x: on.x + (h.me.x - on.x) * 0.22, y: on.y + (h.me.y - on.y) * 0.35 }
      : { x: h.me.x, y: h.me.y };
    // 큰 빙어가 못가로 입을 내밀면 그쪽을 비춘다. 나는 늘 화면 안에
    const maw = h.floe?.smelt;
    if (on && maw && ['rise', 'suck', 'shut', 'full', 'last'].includes(maw.does)) {
      const near = (v: number, me: number, half: number) =>
        Math.min(me + half, Math.max(me - half, v));
      eye.x = near(on.x + (maw.spot.x - on.x) * 0.36, h.me.x, Math.max(0, hw - 40));
      eye.y = near(on.y + (maw.spot.y - on.y) * 0.3, h.me.y, Math.max(0, hh - 90));
    }
    // 박쥐가 위로 뜨면 체력 줄 뒤에 숨지 않게 그쪽으로 조금 따라간다
    const bat = h.floe?.cave?.bat && h.mobs.find((m) => m.kind === 'boss');
    if (bat && !wide) {
      const up = Math.max(0, h.me.y - (bat.y - 70));
      eye.y = Math.max(h.me.y - Math.max(0, hh - 100), eye.y - up * 0.42);
      eye.x += (bat.x - eye.x) * 0.3;
    }
    // 고르는 동안은 셋이 다 보이게 방 가운데를 잡고 나에게는 조금만 끌린다
    const picks = !wide && h.props.length > 0;
    const x = hold(picks ? 280 + (h.me.x - 280) * 0.34 : eye.x, hw, ROOM.w, 6, 6);
    const y = hold(
      picks ? Math.min(286, 250 + (h.me.y - 250) * 0.3) : eye.y + (wide ? 0 : 60 / z),
      hh,
      ROOM.h,
      top,
      low,
    );
    const jump = Math.hypot(x - cam.x, y - cam.y) > 260;
    cam.x += (x - cam.x) * (jump ? 1 : 0.12);
    cam.y += (y - cam.y) * (jump ? 1 : 0.12);
  }

  function warnings(g: Ctx) {
    g.save();
    if (h.floe?.cave) {
      g.beginPath();
      g.arc(MID.x, MID.y, h.floe.plates[0]!.r, 0, Math.PI * 2);
      g.clip();
    } else if (!h.floe) {
      g.beginPath();
      g.rect(ROOM.wall, ROOM.wall, ROOM.w - ROOM.wall * 2, ROOM.h - ROOM.wall * 2);
      g.clip();
    }
    for (const m of h.mobs) {
      if (h.floe && drawIceWarn(g, h, m)) continue;
      if (m.fuse > h.t && m.mode !== 'flat')
        drawWarn(g, m, 0, POP.r, Math.PI, Math.max(0, 1 - (m.fuse - h.t) / POP.fuse));
      if (m.kind === 'boss') bossWarning(g, m);
      else if (m.mode === 'wind') {
        const q = Math.min(1, Math.max(0, 1 - (m.until - h.t) / KINDS[m.kind].wind));
        if (m.kind === 'dart') drawLane(g, m.aim, m.aim.dir, 0, LANE.long, LANE.wide, q);
        else if (m.kind === 'spit') drawLane(g, m.aim, m.aim.dir, 12, 250, 6, q);
        else drawWarn(g, m.aim, m.aim.dir, biteOf(m.kind), BITE.half, q);
      }
    }
    g.restore();
  }
  function bossWarning(g: Ctx, m: Mob) {
    if (!m.act || h.over) return;
    const leaping = m.act === 'leap';
    if (leaping && m.mode === 'act') drawWarn(g, m.aim, 0, LEAP.r, Math.PI, 1);
    if (m.mode !== 'wind') return;
    const again = leaping && m.bounces < h.chief!.leaps;
    const wind = again ? LEAP.again : BOSS_ACTS[m.act].wind;
    const q = Math.min(1, Math.max(0, 1 - (m.until - h.t) / wind));
    if (m.act === 'slam') drawWarn(g, m, 0, SLAM_R, Math.PI, q);
    else if (m.act === 'butt') drawLane(g, m, m.dir, KINDS.boss.r - 6, BUTT.long + 6, BUTT.wide, q);
    else if (m.act === 'sweep') drawWarn(g, m, m.dir, SWEEP.r, SWEEP.half, q);
    else if (leaping) drawWarn(g, m.aim, 0, LEAP.r, Math.PI, q);
    else if (m.act === 'fan')
      for (let i = 0; i < FAN.n; i++)
        drawLane(g, m, m.dir + (i / (FAN.n - 1) - 0.5) * 2 * FAN.half, 30, 250, 9, q);
    else if (m.act === 'spin') drawLane(g, m, m.dir, 0, 320, KINDS.boss.r, q);
  }

  function drawHordePet(g: Ctx, p: HordePet) {
    if (p.id === 'weasel' && p.run && p.run.dir < 2)
      return drawMound(g, p.x, p.y + 8, now, 18 + p.form * 2);
    const def = (deep ?? mine)?.mates[h.pets.indexOf(p)]?.def;
    if (def) {
      // 평소에는 작게: 나와 졸개를 가리지 않는다. 용은 숨결을 뿜을 때 더 크다
      const k = p.run ? 1.15 : def.size >= 30 ? 0.62 : 0.85;
      const leap = p.id === 'weasel' && p.run ? Math.max(0, 1 - (h.t - popAt) / 230) * 34 : 0;
      const lift = p.id === 'phoenix' || p.id === 'crow' || p.id === 'whale' ? 8 : leap;
      return drawPet(g, def.emoji, p.x, p.y, now, {
        face: p.face,
        moving: p.moving,
        size: def.size * k,
        lift,
        ribbon: def.ribbon ?? null,
        glow: def.glow,
        form: def.form ?? 0,
        rank: def.rank,
        coat: def.coat ?? null,
        ...(def.pup && { pup: def.pup }),
      });
    }
    const { emoji, size } = PET[p.id]!;
    const was = g.globalAlpha;
    if (p.id === 'tiger' && p.run) g.globalAlpha = 0.85;
    if (p.id === 'pup')
      drawPup(g, 'pup', p.x, p.y + 12, now, { face: p.face, moving: p.moving, k: 0.36 });
    else
      drawPet(g, emoji, p.x, p.y, now, {
        face: p.face,
        moving: p.moving,
        // 따라다닐 때는 작게: 나와 졸개를 가리지 않는다. 재주를 부릴 때만 제 크기
        size: p.run ? size * 1.15 : size >= 36 ? size * 0.62 : size,
        ...(size >= 36 && { rank: 3, form: p.run ? 3 : 1 }),
      });
    g.globalAlpha = was;
  }

  function flood(g: Ctx) {
    const w = h.wave;
    if (!w) return;
    const [a, b] = [w.x - FLOOD.wide / 2, w.x + FLOOD.wide / 2];
    g.save();
    g.beginPath();
    g.rect(ROOM.wall, ROOM.wall, ROOM.w - ROOM.wall * 2, ROOM.h - ROOM.wall * 2);
    g.clip();
    const edge = (x: number, y: number, k: number) => x + Math.sin(y / 26 + now / 90) * k;
    g.fillStyle = 'rgba(51,154,240,0.55)';
    g.beginPath();
    for (let y = 0; y <= ROOM.h; y += 20) g.lineTo(edge(a, y, 9), y);
    for (let y = ROOM.h; y >= 0; y -= 20) g.lineTo(edge(b, y, 12), y);
    g.fill();
    for (const [x, k, wide, color] of [
      [w.dir > 0 ? b : a, 12, 11, '#ffffff'],
      [w.dir > 0 ? b - 26 : a + 26, 10, 5, 'rgba(208,235,255,0.8)'],
      [w.x, 9, 4, 'rgba(208,235,255,0.5)'],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      for (let y = 0; y <= ROOM.h; y += 20) g.lineTo(edge(x, y, k), y);
      g.stroke();
    }
    g.restore();
  }
  function web(g: Ctx) {
    const c = h.clump;
    if (!c) return;
    const spin = c.rolling > h.t ? h.t / 60 : Math.sin(now / 200) * 0.08;
    disc(g, c.x, c.y, SPIDER.r, 'rgba(241,243,249,0.42)');
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = spin + (i / 6) * Math.PI;
      g.moveTo(c.x + Math.cos(a) * SPIDER.r, c.y + Math.sin(a) * SPIDER.r);
      g.lineTo(c.x - Math.cos(a) * SPIDER.r, c.y - Math.sin(a) * SPIDER.r);
    }
    for (const r of [SPIDER.r * 0.5, SPIDER.r]) {
      g.moveTo(c.x + r, c.y);
      g.arc(c.x, c.y, r, 0, TAU);
    }
    g.stroke();
    if (c.rolling === 0) emojiAt(g, '👇', c.x, c.y - 48 + Math.sin(now / 130) * 5, 24);
  }

  const prints = createSteps();
  /** 진화한 모습(M9-89) */
  const silverLook = () => !!h.silver?.kit.level && !h.silver.kit.plain && !h.ate;
  function hero(g: Ctx) {
    const { me } = h;
    const k = h.me.body === 'big' ? 1 + Math.min(1, (now - grewAt) / 350) * 0.95 : 1;
    const s = me.swing;
    const thrust = h.arm.id === 'spear' || h.arm.id === 'bow' ? h.arm.id : null;
    const deed = h.soul?.deed ?? null;
    const busy = deed !== null || !!h.soul?.ride;
    if (h.soul && me.charge !== null && controls.attackHeld && h.t - me.charge > 140) {
      const at = controls.cursor;
      const dir = wayOf(worldOf(h), controls.move, at ? toward(me, toRoom(at)) : null, me.dir);
      g.save();
      g.beginPath();
      g.rect(0, 0, ROOM.w, ROOM.h);
      g.clip();
      drawCharge(g, { ...h.soul, far: farMul(h) }, me, dir, (h.t - me.charge) / chargeOf(h));
      g.restore();
    } else if (me.charge !== null && !me.dash && controls.attackHeld && h.t - me.charge > 140) {
      const q = Math.min(1, (h.t - me.charge) / chargeOf(h));
      const { heavy } = h.arm;
      const at = controls.cursor;
      if ('line' in heavy) {
        const dir = at ? toward(me, toRoom(at)) : me.dir;
        g.save();
        g.translate(me.x, me.y);
        g.rotate(dir);
        g.fillStyle = q >= 1 ? 'rgba(255,224,102,0.38)' : 'rgba(255,255,255,0.2)';
        g.fillRect(14, -heavy.wide * q, roundOf(h) * q, heavy.wide * 2 * q);
        g.restore();
      }
      g.strokeStyle = q >= 1 ? '#ffe066' : 'rgba(255,255,255,0.6)';
      g.lineWidth = q >= 1 ? 5 + Math.sin(now / 50) * 1.5 : 3;
      g.beginPath();
      g.arc(me.x, me.y, 'line' in heavy ? 26 : roundOf(h), -Math.PI / 2, -Math.PI / 2 + TAU * q);
      g.stroke();
      if (q >= 1 && 'round' in heavy) disc(g, me.x, me.y, roundOf(h), 'rgba(255,224,102,0.14)');
    }
    if (me.body === 'twin') {
      const t = twinAt(h);
      const cheers = stage !== 'fight' && stage !== 'soup';
      drawMe(
        g,
        {
          ...t,
          dead: h.over === 'lost',
          odd: true,
          cheer: cheers,
          grown: me.grown,
          swing: twinSwing && { ...twinSwing, age: h.t - twinSwing.at },
        },
        now,
      );
    }
    drawRiding(g, h);
    if (deed) drawDeedUnder(g, deed, me, now);
    if (silverLook() && !me.dash && h.over !== 'lost') drawTails(g, me.x, me.y, me.dir, now);
    drawMe(
      g,
      {
        x: me.x,
        y: me.y - (me.ride ? 5 : 0),
        dir: me.dir,
        moving: me.moving || (busy && !me.moving && deed?.stage === 'go'),
        running: me.running || busy,
        scale: dropAt === null ? k : k * Math.max(0.05, 1 - (now - dropAt) / DROP_MS),
        grown: me.grown,
        roll: me.dash ? Math.min(1, (h.t - me.dash.at) / (240 * me.dash.far)) : null,
        swing: thrust ? null : s && { age: h.t - s.at, dir: s.dir, n: s.n, reach: s.reach },
        dead: h.over === 'lost',
        blink: h.t < me.safe && !busy && !me.dash && !me.ride && Math.floor(now / 70) % 2 === 0,
        cheer: h.over === 'won',
        hot: me.body === 'fire' || me.blazing > h.t,
        ...(h.ate && {
          wear: (figure: () => void, lift: number) =>
            drawBodied(
              g,
              {
                x: me.x,
                y: me.y - (me.ride ? 5 : 0),
                dir: me.dir,
                moving: me.moving,
                body: h.ate!.id,
                move: h.ate!.move,
                t: h.t,
                now,
                lift,
                bounce,
              },
              figure,
            ),
        }),
      },
      now,
    );
    if (thrust && s && !h.over)
      drawThrust(g, me, { age: h.t - s.at, dir: s.dir, n: s.n, reach: s.reach }, thrust, me.grown);
    if (h.soul && !h.ate?.move && !(s && h.t - s.at < 200)) {
      // 손에 든 것이 늘 보인다
      g.save();
      const left = Math.cos(me.dir) < 0 ? -1 : 1;
      g.translate(me.x + 11 * left, me.y + 1);
      g.rotate(deed?.stage === 'go' ? deed.dir : left > 0 ? -0.9 : Math.PI + 0.9);
      drawArm(g, h.soul.hand, h.soul.id, 0.72);
      g.restore();
    }
    if (deed) drawDeedOver(g, deed, me, now);
    if (me.ward > 0 && stage === 'fight') {
      // 남은 안개만큼 고리
      g.strokeStyle = `rgba(197,246,250,${(0.5 + Math.sin(now / 300) * 0.15).toFixed(2)})`;
      g.lineWidth = 2.5;
      for (let i = 0; i < me.ward; i++) {
        g.beginPath();
        g.arc(me.x, me.y - 2, 22 + i * 5, 0, TAU);
        g.stroke();
      }
    }
  }

  /** 돌 셋과 솥 */
  function choices(g: Ctx) {
    if (stage === 'pick') {
      const q = Math.min(1, (now - stageAt) / 450);
      for (const p of h.props) {
        const look = POWERS[room as 0 | 1].find((o) => o.id === p.id)!;
        drawStone(g, p.x, p.y, look.icon, look.glow, q, now);
        if (q < 1) continue;
        shout(g, label(`power.${p.id}`), p.x, p.y - 64, 16, '#ffe066');
        caption(g, label(`power.${p.id}.sub`), p.x, p.y + 46);
      }
      return;
    }
    if (stage !== 'soup') return;
    drawGranny(g, POT.x, POT.y, now, stirAt === null ? 0 : 1);
    if (granny && now < granny.until) {
      g.font = '800 15px system-ui, sans-serif';
      const wide = g.measureText(granny.text).width + 24;
      const [x, y] = [POT.x + 30, POT.y - 66];
      g.fillStyle = '#fffaf0';
      g.beginPath();
      g.roundRect(x - wide / 2, y - 16, wide, 32, 12);
      g.moveTo(x + 14, y + 15);
      g.lineTo(x + 26, y + 26);
      g.lineTo(x + 30, y + 15);
      g.fill();
      textAt(g, granny.text, x, y, 15, '#3b2a1e', false);
    }
    for (const p of h.props) {
      const out = tossed.some((t) => t.id === p.id);
      drawShroom(g, p.x, p.y + Math.sin(now / 300 + p.x) * 2, p.id as Shroom, out ? 0.7 : 1.05);
    }
    for (const t of tossed) {
      const q = Math.max(0, Math.min(1, (now - t.at) / 520));
      const k = t.back ? 1 - q : q;
      const x = t.from.x + (POT.x - t.from.x) * k;
      const y = t.from.y + (POT.y - 14 - t.from.y) * k - Math.sin(k * Math.PI) * 90;
      drawShroom(g, x, y, t.id, 0.95);
    }
    for (const [i, id] of pot.entries())
      drawShroom(g, POT.x - 14 + i * 28, POT.y - 14 + Math.sin(now / 200 + i) * 3, id, 0.6);
  }
  function caption(g: Ctx, text: string, x: number, y: number) {
    g.font = '700 12px system-ui, sans-serif';
    const wide = g.measureText(text).width + 14;
    g.fillStyle = 'rgba(20,16,26,0.75)';
    g.beginPath();
    g.roundRect(x - wide / 2, y - 11, wide, 22, 9);
    g.fill();
    textAt(g, text, x, y, 12, '#ffffff', false);
  }

  function drawRoom(g: Ctx) {
    frame();
    const base = g.getTransform().a;
    const k = Math.min(2, base * cam.z);
    if (!ice && (ground?.k !== k || ground.room !== room))
      ground = {
        canvas: h.yard ? bakeYard(k, room as YardRoom) : bakeRoom(k, room, h.land),
        k,
        room,
      };
    if (stamps?.k !== k) stamps = createStamps(k, h.land.has('blank'));
    const st = stamps!;
    const q = calm ? 0 : shake.k * Math.max(0, 1 - (now - shake.at) / 240);
    g.save();
    g.translate(view.width / 2, view.height / 2);
    g.scale(cam.z, cam.z);
    g.translate(-cam.x + Math.sin(now * 0.9) * q, -cam.y + Math.cos(now * 1.1) * q);
    if (h.floe) {
      drawFloe(g, h, now);
      drawSinks(g, h, st);
      if (warm) drawWarmStone(g, warm, now, h.me);
    } else g.drawImage(ground!.canvas, 0, 0, ROOM.w, ROOM.h);
    if (h.land.has('mist')) drawHaze(g, now, calm);
    drawIce(g, h);
    if (h.den) drawDenFloor(g, h, now, calm);
    drawRides(g, h, now);
    for (const s of h.soul?.streams ?? []) drawStream(g, s, h.t, now);
    for (const r of h.yard?.racks ?? [])
      drawRack(g, r, r.soul === h.soul!.id, label(`arm.${r.soul}`), now);
    if (h.ate) drawTrails(g, h.ate.trails, h.t, now);
    for (const o of h.silver?.halos ?? []) drawHalo(g, o, true);
    if (silverLook()) {
      prints.walk(h.me.x, h.me.y, now);
      prints.draw(g, now);
    }
    fx.under(g);
    for (const p of h.pools) {
      g.globalAlpha = Math.min(1, (p.until - h.t) / 400) * 0.8;
      disc(g, p.x, p.y, p.r * 0.8, 'rgba(255,120,30,0.35)');
      emojiAt(g, '🔥', p.x + Math.sin(now / 90 + p.x) * 2, p.y - 4, p.r * 0.95);
    }
    g.globalAlpha = 1;
    choices(g);
    if (deep) {
      if (stage === 'hole') {
        g.save();
        const q = Math.min(1, (now - holeAt) / 350);
        g.translate(HOLE.x, HOLE.y);
        g.scale(q * 0.85, q * 0.85);
        drawHole(g, 0, 0, now, true);
        g.restore();
      }
      for (const z of h.zones) if (z.kind !== 'breath') drawZone(g, z, h.t, now);
    }

    // 졸개: 누운 것 → 서 있는 것 → 예고 → 펫과 나 → 날아가는 것
    const low = h.mobs.filter((m) => m.mode === 'down' || m.mode === 'flat');
    const up = h.mobs.filter((m) => m.mode !== 'fly' && !low.includes(m));
    for (const m of low) if (m.kind !== 'boss') drawMob(g, st, m, h.t, now);
    for (const id of h.turns) {
      const m = h.mobs.find((o) => o.id === id);
      if (m) disc(g, m.x, m.y + 10, KINDS[m.kind].r + 6, 'rgba(255,60,50,0.55)');
    }
    up.sort((a, b) => a.y - b.y);
    for (const b of h.yard?.blocks ?? []) drawBlock(g, b);
    for (const m of up) if (m.kind !== 'boss') drawMob(g, st, m, h.t, now);
    for (const m of up) if (h.yard?.loaded.has(m.id)) drawArmful(g, m);
    for (const b of h.yard?.bales ?? []) drawBale(g, b);
    const chief = h.mobs.find((m) => m.kind === 'boss');
    if (h.floe?.cave) {
      if (chief) drawBat(g, h, chief, now);
    } else if (chief && h.floe?.smelt) drawSmelt(g, h, chief, now, st);
    else if (chief && h.floe) drawBear(g, h, chief, now, h.over === 'won');
    else if (chief && deep && h.chief?.id !== TURTLE)
      drawChief(g, h.chief!, chief, h.t, now, {
        dead: h.over === 'won',
        up: chief.aloft > h.t ? Math.sin(((chief.aloft - h.t) / LEAP.fly) * Math.PI) * 90 : 0,
      });
    else if (chief) drawBoss(g, chief, h.t, now, h.over === 'won');
    for (const r of h.den?.rocks ?? []) if (r.plug === null) drawRock(g, r);
    if (h.den?.id === 'drums') drawDrums(g, h);
    web(g);
    if (h.den?.id === 'dark' && stage === 'fight') drawDark(g, h, now);
    if (h.floe?.cave && stage === 'fight') drawGloom(g, h, now);
    warnings(g);
    if (h.floe?.cave) drawIcicles(g, h, now);
    for (const d of h.drops) drawDrop(g, d, h.t, DROP_LOOK[h.chief?.id ?? ''] ?? '🪨');
    flood(g);
    for (const z of h.zones) if (z.kind === 'breath') drawBreath(g, z, h.t, now);
    if (blame && now - blame.at < 380) {
      const t = 1 - (now - blame.at) / 380;
      g.strokeStyle = `rgba(255,70,60,${(0.85 * t).toFixed(2)})`;
      g.lineWidth = 9 * t;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(blame.from.x, blame.from.y);
      g.lineTo(h.me.x, h.me.y);
      g.stroke();
    }
    for (const p of [...h.pets].sort((a, b) => a.y - b.y)) drawHordePet(g, p);
    if (controls.cursor && !h.over && !closing) {
      const at = toRoom(controls.cursor);
      drawAim(g, h.me, toward(h.me, at), reachOf(h), h.arm.arc);
    }
    if (h.floe) drawRays(g, h, now);
    if (!isUnder(h)) hero(g);
    if (h.floe) drawIceMe(g, h);
    if (h.den?.id === 'dark' && stage === 'fight') drawFlame(g, h, now);
    if (h.den && stage === 'fight') pointer(g);
    for (const m of h.mobs) if (m.mode === 'fly') drawMob(g, st, m, h.t, now);
    for (const m of h.silver?.moons ?? []) drawFlying(g, m, true, now, isCalm());
    for (const s of h.shots) {
      if (s.kind === 'stone') emojiAt(g, '🪨', s.x, s.y - 6, 17);
      else if (s.kind === 'arrow') drawArrow(g, s.x, s.y, Math.atan2(s.vy, s.vx), s.n === 0);
      else if (s.look) {
        disc(g, s.x, s.y, 13, 'rgba(255,60,50,0.45)');
        emojiAt(g, s.look, s.x, s.y, 22);
      } else {
        disc(g, s.x, s.y, 10, 'rgba(20,60,20,0.8)');
        disc(g, s.x, s.y, 8, '#a9e34b');
        disc(g, s.x - 2, s.y - 3, 2.6, '#f4fce3');
      }
    }
    if (h.ate) drawFumes(g, h.ate.trails, h.t, now);
    fx.over(g);
    if (deep && spill) drawLoot(g, lootPics, now - spill.at, h.me);
    g.restore();
  }

  /** 할 일이 멀리 있으면 내 둘레의 화살표가 가리킨다 */
  function pointer(g: Ctx) {
    const goal = denGoal(h);
    if (!goal || (h.den!.id !== 'bridge' && gap(goal, h.me) < 130)) return;
    g.save();
    g.translate(h.me.x, h.me.y);
    g.rotate(toward(h.me, goal));
    g.translate(40 + Math.sin(now / 150) * 3, 0);
    g.fillStyle = 'rgba(20,16,26,0.8)';
    g.beginPath();
    g.moveTo(17, 0);
    g.lineTo(-7, -12);
    g.lineTo(-7, 12);
    g.fill();
    g.fillStyle = '#ffd43b';
    g.beginPath();
    g.moveTo(12, 0);
    g.lineTo(-4, -8);
    g.lineTo(-4, 8);
    g.fill();
    g.restore();
  }

  /** 마지막 하나가 화면 앞으로 날아와 부딪히고 미끄러진다 */
  function drawSplat(g: Ctx) {
    if (!splat) return;
    const t = now - splat.at;
    if (t > 1500) return;
    huge ??= createStamps(6, h.land.has('blank'));
    const from = {
      x: (splat.x - cam.x) * cam.z + view.width / 2,
      y: (splat.y - cam.y) * cam.z + view.height / 2,
    };
    const q = Math.min(1, t / 480);
    const e = q * q;
    const slide = Math.max(0, t - 640);
    const x = from.x + (view.width / 2 - from.x) * e;
    const y = from.y + (view.height * 0.4 - from.y) * e + (slide * slide) / 1700;
    if (q >= 1 && !told.has(`splat${room}`)) {
      told.add(`splat${room}`);
      fx.ring('thud', 4);
      jolt(12);
    }
    g.save();
    g.translate(x, y);
    const k = 1 + e * 5;
    if (q >= 1) g.scale(k * 1.12, k * 0.92);
    else {
      g.scale(k, k);
      g.rotate(q * 9);
    }
    g.globalAlpha = t > 1250 ? (1500 - t) / 250 : 1;
    huge.draw(g, splat.kind, Math.PI / 2, 0, false);
    g.restore();
  }

  /** 뒷마당은 남은 너구리만, 빈터는 멧돼지를 부르는 단추만 */
  function yardHud(g: Ctx) {
    if (stage !== 'fight') return;
    if (room === 0) {
      const left = h.queue.length + h.mobs.filter((m) => m.mode !== 'flat').length;
      g.fillStyle = 'rgba(20,16,26,0.75)';
      g.beginPath();
      g.roundRect(8, 8, 76, 26, 13);
      g.fill();
      return textAt(g, `🦝 ${left}`, 46, 21, 15, '#fff', false);
    }
    if (h.t < 1500) return;
    const b = callAt();
    const hot = h.t > LEA.ms;
    const k = hot && !calm ? 1 + Math.sin(now / 160) * 0.04 : 1;
    g.save();
    g.translate(b.x, b.y);
    g.scale(k, k);
    if (hot) disc(g, 0, 0, b.w * 0.55, 'rgba(255,212,59,0.35)');
    g.fillStyle = hot ? '#e59a00' : 'rgba(20,16,26,0.72)';
    g.strokeStyle = hot ? '#fff3bf' : 'rgba(255,255,255,0.5)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 16);
    g.fill();
    g.stroke();
    textAt(g, `🐗 ${label('call')}${controls.touch ? '' : ' (E)'}`, 0, 0, 16, '#fff', false);
    g.restore();
  }
  function hud(g: Ctx) {
    if (h.yard) return yardHud(g);
    const { me } = h;
    // 체력
    g.fillStyle = 'rgba(20,16,26,0.75)';
    g.beginPath();
    g.roundRect(8, 8, 128, 26, 13);
    g.fill();
    emojiAt(g, '❤️', 22, 21, 15);
    g.fillStyle = '#4a4356';
    g.fillRect(36, 15, 90, 12);
    g.fillStyle = me.hp > 30 ? '#51cf66' : '#ff6b6b';
    g.fillRect(36, 15, (90 * me.hp) / 100, 12);
    if (stage === 'fight' && !h.chief && deep?.den !== 'bridge') {
      const pic = deep?.den ? DEN_PIC[deep.den] : label('left');
      const text = `${pic} ${leftOf(h)}`;
      g.fillStyle = 'rgba(20,16,26,0.75)';
      g.beginPath();
      g.roundRect(8, 39, 76, 24, 12);
      g.fill();
      textAt(g, text, 46, 51, 14, '#fff', false);
      if (h.floe?.cave) drawIceReady(g, h, 90, 40);
    }
    const chief = h.mobs.find((m) => m.kind === 'boss');
    if (chief && !h.over) {
      const wide = Math.min(260, view.width - 170);
      const x = view.width - wide - 10;
      g.fillStyle = 'rgba(20,16,26,0.75)';
      g.beginPath();
      g.roundRect(x - 6, 8, wide + 12, 42, 12);
      g.fill();
      textAt(g, h.chief?.name || label('room.3'), x + 44, 19, 13, '#ffe066', false);
      g.fillStyle = '#4a4356';
      g.fillRect(x, 30, wide, 12);
      g.fillStyle = chief.flipped > h.t ? '#ffd43b' : '#ff6b6b';
      g.fillRect(x, 30, (wide * Math.max(0, chief.hp)) / (h.chief?.hp ?? KINDS.boss.hp), 12);
      if (h.floe?.smelt) return drawFill(g, h, x + wide - 9, 19);
      // 졸개 셋을 이어 맞히면 뒤집힌다
      const lit = h.t - chief.ballAt < 3000 ? chief.balls : 0;
      for (let i = 0; i < BOSS.flips; i++)
        disc(g, x + wide - 10 - i * 16, 19, 5.5, i < lit ? '#ffd43b' : '#5b5268');
    }
  }
  function chain(g: Ctx) {
    const { n, until } = h.chain;
    const x = view.width / 2;
    const y = view.width > view.height ? 96 : 148;
    if (cheer && now - cheer.at < 900) {
      const t = (now - cheer.at) / 900;
      const size = 40 + CHEERS.indexOf(cheer.n as 5) * 7;
      const pop = t < 0.15 ? 0.6 + t * 5 : 1.35 - Math.min(0.35, (t - 0.15) * 2.2);
      g.globalAlpha = t > 0.8 ? (1 - t) / 0.2 : 1;
      shout(g, label(`cheer.${cheer.n}`), x, y, size * pop, cheer.n >= 20 ? '#ffd43b' : '#ffe8a3');
      g.globalAlpha = 1;
      if (cheer.n >= n) return;
    }
    if (n < 2 || h.t > until + 250) return;
    g.globalAlpha = Math.min(1, (until + 250 - h.t) / 250);
    const under = cheer && now - cheer.at < 900 ? 46 : 0;
    shout(g, `${n}`, x, y + under, 24 + Math.min(28, n * 1.2), '#ffffff');
    g.globalAlpha = 1;
  }

  function buttons(): Partial<Record<ButtonId, ButtonLook>> {
    const { me } = h;
    const q = me.charge === null || !controls.attackHeld ? 0 : (h.t - me.charge) / chargeOf(h);
    return {
      attack: { on: true, title: label('hit'), ...(q > 0.2 && { energy: Math.min(1, q) }) },
      dash: { on: h.t >= me.dashReady || me.spare > 0, title: label('roll') },
      ...(!h.yard && { throw: { on: me.stones > 0, title: `🪨${me.stones}` } }),
      run: {
        on: controls.running,
        title: label('run'),
        ...(controls.running && { color: '#2f8f5b' }),
      },
      ...(foods[0] && { eat: { on: h.me.hp < 99.5, title: `${foods[0].pic}${foods.length}` } }),
    };
  }
  function petButtons(g: Ctx) {
    if (controls.mates.length === 0) return;
    for (const [i, p] of h.pets.entries()) {
      const b = controls.mateSpot(i);
      const can = isReady(h, p);
      const beat = can && !calm ? 1.06 + 0.07 * Math.sin(now / 130 + i) : 1;
      g.globalAlpha = can || p.run ? 1 : 0.62;
      if (can) disc(g, b.x, b.y, (b.r + 5) * beat, 'rgba(255,212,59,0.55)');
      disc(g, b.x, b.y, b.r * beat, p.run ? '#ffffff' : can ? '#ffe066' : '#6d6579');
      if (p.id === 'pup') drawPup(g, 'pup', b.x, b.y + 13, 0, { face: 1, bare: true, k: 0.38 });
      else if (p.id === 'weasel') {
        g.save();
        g.translate(b.x + 1, b.y + 10);
        drawKit(g, 0, { moving: false, face: 1, k: 0.7 });
        g.restore();
      } else emojiAt(g, (deep?.mates[i]?.def ?? PET[p.id]!).emoji, b.x, b.y, 25);
      if (!can && !p.run) {
        const k = 1 - Math.max(0, Math.min(1, (p.ready - h.t) / (p.cool * h.gifts.cooldown)));
        g.globalAlpha = 1;
        g.strokeStyle = '#ffe066';
        g.lineWidth = 4;
        g.lineCap = 'butt';
        g.beginPath();
        g.arc(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + TAU * k);
        g.stroke();
      }
      g.globalAlpha = 1;
      if (!controls.touch) {
        disc(g, b.x + 17, b.y - 17, 9, '#2a2632');
        textAt(g, `${i + 1}`, b.x + 17, b.y - 17, 12, '#fff', false);
      }
      // 아직 한 번도 안 불렀으면 손가락이 가리킨다
      if (can && i === 0 && fresh && !told.has('used'))
        emojiAt(g, '👇', b.x, b.y - 40 + Math.sin(now / 130) * 6, 26);
    }
  }
  function pill(g: Ctx, text: string, y: number) {
    let size = 15;
    g.font = `800 ${size}px system-ui, sans-serif`;
    const fit = (view.width - 48) / g.measureText(text).width;
    if (fit < 1) size = Math.max(11, size * fit);
    g.font = `800 ${size}px system-ui, sans-serif`;
    const wide = g.measureText(text).width + 30;
    g.fillStyle = 'rgba(20,16,26,0.86)';
    g.beginPath();
    g.roundRect(view.width / 2 - wide / 2, y - 16, wide, 32, 16);
    g.fill();
    textAt(g, text, view.width / 2, y, size, '#fff', false);
  }

  function render(g: Ctx, stageView: StageView) {
    view = stageView;
    const t = performance.now();
    frames.push(t);
    while (frames.length > 1 && t - frames[0]! > 1000) frames.shift();
    g.fillStyle = '#1b1822';
    g.fillRect(0, 0, view.width, view.height);
    drawRoom(g);
    // 많이 이으면 둘레가 어두워지며 느려진다
    const easy = h.floe && isAiming(h) && h.floe.slow > 0 && h.floe.slow < AIM.most;
    if ((now < slow.until || easy) && !calm) {
      const [w, hh] = [view.width, view.height];
      const v = g.createRadialGradient(w / 2, hh / 2, hh * 0.3, w / 2, hh / 2, hh * 0.75);
      v.addColorStop(0, 'rgba(10,6,20,0)');
      v.addColorStop(1, 'rgba(10,6,20,0.55)');
      g.fillStyle = v;
      g.fillRect(0, 0, w, hh);
    }
    const hurt = blame ? 1 - (now - blame.at) / 260 : 0;
    if (hurt > 0) {
      g.strokeStyle = `rgba(230,50,50,${(0.6 * hurt).toFixed(2)})`;
      g.lineWidth = 18;
      g.strokeRect(0, 0, view.width, view.height);
    }
    drawSplat(g);
    hud(g);
    chain(g);
    if (!h.over) {
      controls.draw(g, buttons());
      petButtons(g);
    }
    if (tip && now < tip.until)
      pill(
        g,
        tip.text,
        view.width <= view.height
          ? stage === 'fight'
            ? 82
            : 54
          : (h.chief && view.width < 1100) || h.yard?.room === 1
            ? 68
            : 24,
      );
    if (stage === 'end' && h.floe?.smelt)
      drawSwallow(g, view.width, view.height, now - stageAt, label('gulp'));
    const since = now - openedAt;
    if (since < TITLE_MS && stage === 'fight') {
      g.globalAlpha = Math.max(0, Math.min(1, since / 200, (TITLE_MS - since) / 350));
      const y = view.height * 0.3;
      const [head, sub] = deep
        ? [
            `${deep.floor}${label('floor')}`,
            deep.den
              ? `${DEN_PIC[deep.den]} ${label(`den.${deep.den}`)}`
              : deep.boss
                ? `${deep.boss.emoji} ${deep.boss.name}`
                : deep.big
                  ? label('big')
                  : deep.name,
          ]
        : [label(`room.${room}`), label(`room.${room}.sub`)];
      shout(g, head, view.width / 2, y, 38, '#fff6df');
      shout(g, sub, view.width / 2, y + 38, deep?.boss || deep?.den ? 22 : 16, '#ffe8b0');
      g.globalAlpha = 1;
    }
    const dark =
      dropAt !== null
        ? Math.min(1, (now - dropAt) / DROP_MS)
        : closing
          ? Math.min(1, (now - closing.at) / FADE_MS)
          : since < FADE_MS
            ? 1 - since / FADE_MS
            : 0;
    if (dark > 0) {
      g.fillStyle = `rgba(18,14,24,${dark.toFixed(3)})`;
      g.fillRect(0, 0, view.width, view.height);
    }
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      room,
      stage,
      // 가방이 싸우는 동안 '올라가기'를 막는다
      phase: stage === 'fight' || stage === 'clear' ? 'fight' : 'walk',
      foods: foods.length,
      hole: stage === 'hole' ? { x: HOLE.x, y: HOLE.y } : null,
      arm: h.arm.id,
      zones: h.zones.map((z) => z.kind),
      act: h.mobs.find((m) => m.kind === 'boss')?.act ?? null,
      t: h.t,
      me: {
        x: h.me.x,
        y: h.me.y,
        dir: h.me.dir,
        hp: h.me.hp,
        body: h.me.body,
        combo: h.me.combo,
        swing: h.me.swing,
      },
      mobs: h.mobs.map((m) => ({ id: m.id, kind: m.kind, x: m.x, y: m.y, mode: m.mode, hp: m.hp })),
      left: leftOf(h),
      soul: h.soul && {
        id: h.soul.id,
        stage: h.soul.deed?.stage ?? null,
        stuck: h.soul.deed?.stuck.length ?? 0,
        streams: h.soul.streams.length,
        riding: h.soul.ride !== null,
        stolen: h.yard?.stolen ?? 0,
        bales: (h.yard?.bales ?? []).map((b) => ({ ...b })),
        racks: (h.yard?.racks ?? []).map((r) => ({ ...r })),
        call: h.yard && room === 1 ? callAt() : null,
      },
      ice: h.floe && {
        plates: h.floe.plates.map((p) => ({ x: p.x, y: p.y, r: p.r, tilt: p.tilt !== null })),
        sunk: h.floe.sunk !== null,
        aim: h.floe.aim?.n ?? null,
        warm: warm && { ...warm },
        smelt: h.floe.smelt && {
          does: h.floe.smelt.does,
          part: h.floe.smelt.part,
          spot: { ...h.floe.smelt.spot },
          light: { ...h.floe.smelt.light },
          eaten: h.floe.smelt.eaten.length,
        },
        bat: h.floe.cave?.bat && {
          does: h.floe.cave.bat.does,
          spot: { ...h.floe.cave.bat.spot },
          base: h.floe.cave.bat.cries[0]?.base ?? h.floe.cave.bat.base,
          cries: h.floe.cave.bat.cries.length,
          since: h.t - h.floe.cave.bat.at,
        },
        blocks: h.floe.cave?.blocks.map((b) => ({ x: b.x, y: b.y })) ?? [],
        bear: h.floe.bear && { does: h.floe.bear.does, dir: h.floe.bear.dir },
      },
      falls,
      riding: h.me.ride !== null,
      rides: h.rides.map((r) => ({ x: r.x, y: r.y })),
      den: h.den && {
        id: h.den.id,
        done: h.den.done,
        fell: h.den.fell,
        goal: denGoal(h),
        rocks: h.den.rocks.map((r) => ({ ...r })),
        mouths: h.den.mouths.map((m) => ({ ...m })),
        torches: h.den.torches.map((t) => ({ ...t })),
        flame: h.den.flame,
        tiles: h.den.tiles.map((t) => ({ ...t })),
      },
      chain: { ...h.chain },
      flown: sum.flown + h.flown,
      best: Math.max(sum.best, h.chain.best),
      pets: h.pets.map((p) => ({ id: p.id, ready: isReady(h, p), run: !!p.run })),
      props: h.props.map((p) => ({ ...p })),
      powers: [...h.powers],
      pot: [...pot],
      over: h.over,
      cam: { ...cam },
      view: { ...view },
      fps: frames.length,
    }),
  };
}
export const hordeMinigame = defineMinigame<HordePlan, HordeResult>('horde', createHordeScene, {
  pad: true,
});
