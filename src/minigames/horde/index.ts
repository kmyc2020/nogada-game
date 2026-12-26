/**
 * 무리 싸움 첫 판(M9-97): 방 셋과 자라 어른. 혼자 → 약한 펫 둘 → 전설 다섯. 저장도 보상도 없다.
 * 규칙은 play.ts(한 걸음)·horde.ts(한 대)·me.ts·mob.ts·boss.ts·pets.ts. 여기서는 방을 잇고 그림·소리·멈칫을 맡는다.
 */
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { drawPup } from '../../gfx/pupArt';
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
import { BOSS_ACTS, BUTT, SLAM_R } from './boss';
import { createFx, shout } from './fx';
import {
  BOSS,
  CHEERS,
  KINDS,
  POP,
  ROOM,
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
import { IDLE, reachOf, roundOf, SWORD, twinAt, type HordeInput } from './me';
import { BITE, LANE } from './mob';
import { COOL, FLOOD, isReady, SPIDER } from './pets';
import { isClear, leftOf, startRoom, stepHorde, type Room } from './play';

export { drawCounter } from './art';

export interface HordePlan {
  seed: string;
  from: Room;
  /** 그 방 하나만 */
  only: boolean;
}
export interface HordeResult {
  ms: number;
  /** 날린 수와 한 번에 가장 많이 */
  flown: number;
  best: number;
  from: Room;
}

const TITLE_MS = 1700;
const FADE_MS = 380;
const TIP_MS = 4200;
const CLEAR = { slow: 600, all: 1700 } as const;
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
const PET: Record<PetId, { emoji: string; size: number }> = {
  pup: { emoji: '🐶', size: 30 },
  goat: { emoji: '🐐', size: 34 },
  hog: { emoji: '🐖', size: 40 },
  spider: { emoji: '🕷️', size: 36 },
  imugi: { emoji: '🐍', size: 38 },
  tiger: { emoji: '🐯', size: 40 },
  pony: { emoji: '🐴', size: 40 },
};
/** 그 방부터 바로 열면 앞에서 골랐을 만한 것을 들고 시작한다 */
const KIT: Record<Room, { powers: Power[]; body: Body | null }> = {
  0: { powers: [], body: null },
  1: { powers: ['bolt'], body: null },
  2: { powers: ['bolt', 'echo'], body: 'big' },
  3: { powers: ['bolt', 'echo'], body: 'big' },
};

type Stage = 'fight' | 'clear' | 'pick' | 'soup' | 'end';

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
  controls.only = ['attack', 'dash', 'throw', 'run'];
  const fx = createFx();
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let room = plan.from;
  const kit = { powers: [...KIT[room].powers], body: KIT[room].body };
  let h: Horde = startRoom(room, rng, 36, kit);
  let stage: Stage = 'fight';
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

  const cam = { x: ROOM.w / 2, y: ROOM.h / 2, z: 1 };
  let ground: { canvas: HTMLCanvasElement; k: number; room: Room } | null = null;
  let stamps: Stamps | null = null;
  let huge: Stamps | null = null;
  const frames: number[] = [];

  // ── 방을 잇기 ───────────────────────────────────────

  function open(next: Room, again = false) {
    room = next;
    h = startRoom(room, rng, h.cap, kit);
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
    fx.ring(room === 3 ? 'roar' : 'good', room === 3 ? -6 : 0);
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
  });
  const turn = (next: Stage) => {
    stage = next;
    stageAt = now;
  };

  function flow() {
    if (closing) return;
    const since = now - stageAt;
    if (h.over === 'lost' && stage === 'fight') {
      if (now - lostAt > 1100)
        fadeTo(() => {
          keep();
          open(room, true);
        });
      return;
    }
    if (stage === 'fight' && isClear(h)) {
      turn('clear');
      slow = { until: now + CLEAR.slow, k: 0.4 };
      splat = { at: now, ...last };
      fx.ring('bell');
      return;
    }
    if (stage === 'fight' && h.over === 'won') {
      turn('end');
      slow = { until: now + 1000, k: 0.3 };
      return;
    }
    if (stage === 'end' && since > 2900) return void fadeTo(leave);
    if (stage === 'clear' && since > CLEAR.all) {
      if (plan.only) return void fadeTo(leave);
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
    if (stage === 'soup' && stirAt !== null && now - stirAt > 1300) served();
  }
  function leave() {
    keep();
    finish();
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
        if (room === 0) hint('bowl');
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
        if (room === 3) hint('back');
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
        fx.ring('bubble', 3);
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
      case 'boss':
        boss(e);
        break;
      default:
    }
  }
  function trick(e: Extract<HordeEvent, { type: 'trick' }>) {
    if (e.what === 'go') {
      told.add('used');
      const [name, up] = (
        {
          pup: ['roar', 9],
          goat: ['knock', -3],
          hog: ['dash', -5],
          spider: ['snap', 3],
          imugi: ['splash', 0],
          tiger: ['dash', 8],
          pony: ['tap', -3],
        } as const
      )[e.id];
      fx.ring(name, up);
      fx.wave(e, 34, '#ffd43b', 6);
      if (e.id === 'imugi') jolt(5);
      return;
    }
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
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    if (now < stopUntil) return null;
    const k = controls.take();
    if (closing || stage === 'end') return IDLE;
    const at = controls.cursor;
    return {
      x: k.moveX,
      y: k.moveY,
      run: controls.running,
      aim: at ? toward(h.me, toRoom(at)) : null,
      attack: k.attackPressed,
      held: k.attackHeld,
      dash: k.dash,
      stone: k.throw,
      tricks: (k.mates ?? []).filter((m) => m.out).map((m) => m.i),
    };
  }

  function update(dt: number, input: InputFrame, at: number) {
    now = at;
    fx.tick(now);
    controls.place(view.width, view.height);
    h.cap = view.width < 520 ? 36 : 48;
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
    if (room === 0) {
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
    const [top, low] = wide ? [6, 6] : [84 / z, 176 / z];
    const hold = (v: number, half: number, long: number, a: number, b: number) =>
      long + a + b <= half * 2
        ? long / 2 + (b - a) / 2
        : Math.min(long + b - half, Math.max(half - a, v));
    // 고르는 동안은 셋이 다 보이게 방 가운데를 잡고 나에게는 조금만 끌린다
    const picks = !wide && h.props.length > 0;
    const x = hold(picks ? 280 + (h.me.x - 280) * 0.34 : h.me.x, hw, ROOM.w, 6, 6);
    const y = hold(
      picks ? Math.min(286, 250 + (h.me.y - 250) * 0.3) : h.me.y + (wide ? 0 : 60 / z),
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
    g.beginPath();
    g.rect(ROOM.wall, ROOM.wall, ROOM.w - ROOM.wall * 2, ROOM.h - ROOM.wall * 2);
    g.clip();
    for (const m of h.mobs) {
      if (m.fuse > h.t && m.mode !== 'flat')
        drawWarn(g, m, 0, POP.r, Math.PI, Math.max(0, 1 - (m.fuse - h.t) / POP.fuse));
      if (m.kind === 'boss') bossWarning(g, m);
      else if (m.mode === 'wind') {
        const q = Math.min(1, Math.max(0, 1 - (m.until - h.t) / KINDS[m.kind].wind));
        if (m.kind === 'dart') drawLane(g, m.aim, m.aim.dir, 0, LANE.long, LANE.wide, q);
        else if (m.kind === 'spit') drawLane(g, m.aim, m.aim.dir, 12, 250, 6, q);
        else
          drawWarn(g, m.aim, m.aim.dir, m.kind === 'shell' ? BITE.shell : BITE.wrig, BITE.half, q);
      }
    }
    g.restore();
  }
  function bossWarning(g: Ctx, m: Mob) {
    if (m.mode !== 'wind' || !m.act || h.over) return;
    const q = Math.min(1, Math.max(0, 1 - (m.until - h.t) / BOSS_ACTS[m.act].wind));
    if (m.act === 'slam') drawWarn(g, m, 0, SLAM_R, Math.PI, q);
    else if (m.act === 'butt') drawLane(g, m, m.dir, KINDS.boss.r - 6, BUTT.long + 6, BUTT.wide, q);
    else drawLane(g, m, m.dir, 0, 320, KINDS.boss.r, q);
  }

  function drawHordePet(g: Ctx, p: HordePet) {
    const { emoji, size } = PET[p.id];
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

  function hero(g: Ctx) {
    const { me } = h;
    const k = h.me.body === 'big' ? 1 + Math.min(1, (now - grewAt) / 350) * 0.95 : 1;
    const s = me.swing;
    if (me.charge !== null && !me.dash && controls.attackHeld && h.t - me.charge > 140) {
      const q = Math.min(1, (h.t - me.charge) / SWORD.charge);
      g.strokeStyle = q >= 1 ? '#ffe066' : 'rgba(255,255,255,0.6)';
      g.lineWidth = q >= 1 ? 5 + Math.sin(now / 50) * 1.5 : 3;
      g.beginPath();
      g.arc(me.x, me.y, roundOf(h), -Math.PI / 2, -Math.PI / 2 + TAU * q);
      g.stroke();
      if (q >= 1) disc(g, me.x, me.y, roundOf(h), 'rgba(255,224,102,0.14)');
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
    drawMe(
      g,
      {
        x: me.x,
        y: me.y,
        dir: me.dir,
        moving: me.moving,
        running: me.running,
        scale: k,
        grown: me.grown,
        roll: me.dash ? Math.min(1, (h.t - me.dash.at) / 240) : null,
        swing: s && { age: h.t - s.at, dir: s.dir, n: s.n, reach: s.reach },
        dead: h.over === 'lost',
        blink: h.t < me.safe && !me.dash && Math.floor(now / 70) % 2 === 0,
        cheer: h.over === 'won',
        hot: me.body === 'fire',
      },
      now,
    );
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
    if (ground?.k !== k || ground.room !== room) ground = { canvas: bakeRoom(k, room), k, room };
    if (stamps?.k !== k) stamps = createStamps(k);
    const st = stamps!;
    const q = calm ? 0 : shake.k * Math.max(0, 1 - (now - shake.at) / 240);
    g.save();
    g.translate(view.width / 2, view.height / 2);
    g.scale(cam.z, cam.z);
    g.translate(-cam.x + Math.sin(now * 0.9) * q, -cam.y + Math.cos(now * 1.1) * q);
    g.drawImage(ground.canvas, 0, 0, ROOM.w, ROOM.h);
    fx.under(g);
    for (const p of h.pools) {
      g.globalAlpha = Math.min(1, (p.until - h.t) / 400) * 0.8;
      disc(g, p.x, p.y, p.r * 0.8, 'rgba(255,120,30,0.35)');
      emojiAt(g, '🔥', p.x + Math.sin(now / 90 + p.x) * 2, p.y - 4, p.r * 0.95);
    }
    g.globalAlpha = 1;
    choices(g);

    // 졸개: 누운 것 → 서 있는 것 → 예고 → 펫과 나 → 날아가는 것
    const low = h.mobs.filter((m) => m.mode === 'down' || m.mode === 'flat');
    const up = h.mobs.filter((m) => m.mode !== 'fly' && !low.includes(m));
    for (const m of low) if (m.kind !== 'boss') drawMob(g, st, m, h.t, now);
    for (const id of h.turns) {
      const m = h.mobs.find((o) => o.id === id);
      if (m) disc(g, m.x, m.y + 10, KINDS[m.kind].r + 6, 'rgba(255,60,50,0.55)');
    }
    up.sort((a, b) => a.y - b.y);
    for (const m of up) if (m.kind !== 'boss') drawMob(g, st, m, h.t, now);
    const chief = h.mobs.find((m) => m.kind === 'boss');
    if (chief) drawBoss(g, chief, h.t, now, h.over === 'won');
    web(g);
    warnings(g);
    flood(g);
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
      drawAim(g, h.me, toward(h.me, at), reachOf(h), SWORD.arc);
    }
    hero(g);
    for (const m of h.mobs) if (m.mode === 'fly') drawMob(g, st, m, h.t, now);
    for (const s of h.shots) {
      if (s.kind === 'stone') emojiAt(g, '🪨', s.x, s.y - 6, 17);
      else {
        disc(g, s.x, s.y, 10, 'rgba(20,60,20,0.8)');
        disc(g, s.x, s.y, 8, '#a9e34b');
        disc(g, s.x - 2, s.y - 3, 2.6, '#f4fce3');
      }
    }
    fx.over(g);
    g.restore();
  }

  /** 마지막 하나가 화면 앞으로 날아와 부딪히고 미끄러진다 */
  function drawSplat(g: Ctx) {
    if (!splat) return;
    const t = now - splat.at;
    if (t > 1500) return;
    huge ??= createStamps(6);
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

  function hud(g: Ctx) {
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
    if (stage === 'fight' && room !== 3) {
      const text = `${label('left')} ${leftOf(h)}`;
      g.fillStyle = 'rgba(20,16,26,0.75)';
      g.beginPath();
      g.roundRect(8, 39, 76, 24, 12);
      g.fill();
      textAt(g, text, 46, 51, 14, '#fff', false);
    }
    const chief = h.mobs.find((m) => m.kind === 'boss');
    if (chief && !h.over) {
      const wide = Math.min(260, view.width - 170);
      const x = view.width - wide - 10;
      g.fillStyle = 'rgba(20,16,26,0.75)';
      g.beginPath();
      g.roundRect(x - 6, 8, wide + 12, 42, 12);
      g.fill();
      textAt(g, label('room.3'), x + 34, 19, 13, '#ffe066', false);
      g.fillStyle = '#4a4356';
      g.fillRect(x, 30, wide, 12);
      g.fillStyle = chief.flipped > h.t ? '#ffd43b' : '#ff6b6b';
      g.fillRect(x, 30, (wide * Math.max(0, chief.hp)) / KINDS.boss.hp, 12);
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
    const q = me.charge === null || !controls.attackHeld ? 0 : (h.t - me.charge) / SWORD.charge;
    return {
      attack: { on: true, title: label('hit'), ...(q > 0.2 && { energy: Math.min(1, q) }) },
      dash: { on: h.t >= me.dashReady, title: label('roll') },
      throw: { on: me.stones > 0, title: `🪨${me.stones}` },
      run: {
        on: controls.running,
        title: label('run'),
        ...(controls.running && { color: '#2f8f5b' }),
      },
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
      else emojiAt(g, PET[p.id].emoji, b.x, b.y, 25);
      if (!can && !p.run) {
        const k = 1 - Math.max(0, Math.min(1, (p.ready - h.t) / COOL[p.id]));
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
      if (can && i === 0 && !told.has('used'))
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
    if (now < slow.until && !calm) {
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
      pill(g, tip.text, view.width > view.height ? 24 : stage === 'fight' ? 82 : 54);
    const since = now - openedAt;
    if (since < TITLE_MS && stage === 'fight') {
      g.globalAlpha = Math.max(0, Math.min(1, since / 200, (TITLE_MS - since) / 350));
      const y = view.height * 0.3;
      shout(g, label(`room.${room}`), view.width / 2, y, 38, '#fff6df');
      shout(g, label(`room.${room}.sub`), view.width / 2, y + 36, 16, '#ffe8b0');
      g.globalAlpha = 1;
    }
    const dark = closing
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
