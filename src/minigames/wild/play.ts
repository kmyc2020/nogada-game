/**
 * 숲의 주인(M9-96)의 판: 나·강아지·산삼·작은 짐승이 멧돼지와 한 숲에서 움직인다.
 * 화면도 소리도 모른다. 일어난 일(events)만 남긴다. 시간은 초, 자리는 발밑이다.
 */
import { canStand, slide, type Point } from '../../world/walk';
import { fieldWalk, type FieldMap, type FieldWalk } from '../field/map';
import { launch, roll, type Bowl } from '../horde/bowl';
import { ENTER, makePoles, MOUTH_Y, PASS, ROOT_SPOTS, START, STOPS, type Pole } from './forest';
import {
  airOf,
  highOf,
  landing,
  LEAP,
  pullOf,
  reachOf,
  standNear,
  whipHits,
  type Landing,
} from './leap';
import {
  flip,
  hurt,
  isHunting,
  LORD,
  LOUD,
  makeLord,
  setMode,
  stepLord,
  turnTo,
  type Lord,
  type LordEvent,
  type Noise,
} from './lord';

export interface PlayInput {
  mx: number;
  my: number;
  /** 글쇠로 민다: 여덟 쪽뿐이라 대나무 쪽으로 더 넓게 끌어 준다 */
  keys: boolean;
  run: boolean;
  /** 들어가기 단추: 누르고 있나, 이번에 눌렀나 */
  use: boolean;
  tapUse: boolean;
  roll: boolean;
  attack: boolean;
  held: boolean;
  stone: boolean;
  /** 마우스가 가리키는 쪽. 글쇠나 손가락이면 null */
  aim: number | null;
}
export const IDLE: PlayInput = {
  mx: 0,
  my: 0,
  keys: false,
  run: false,
  use: false,
  tapUse: false,
  roll: false,
  attack: false,
  held: false,
  stone: false,
  aim: null,
};

const SPEED = { walk: 161, run: 240, ride: 230, roll: 430 } as const;
const RAD = Math.PI / 180;
/** 겨눈 쪽에서 이만큼 안의 대나무로 끌어 준다 */
const PULL_IN = { stick: 16 * RAD, keys: 23 * RAD };
export const PICK = { reach: 34, sec: 1.6, again: 0.4, scream: 0.9 } as const;
export const RUB_SEC = 1.2;
const RUB_REACH = 62;
export const SWORD = {
  light: 18,
  heavy: 50,
  reach: 74,
  wide: 86,
  /** 앞의 이만큼(도)을 벤다 */
  arc: 150,
  charge: 0.55,
  gap: 0.3,
} as const;
/** 던진 자리로 온 멧돼지가 대나무 채찍(150px) 안에 서는 거리 */
const STONE = { far: 100, sec: 0.6 } as const;
const KNOCK = { far: 120, sec: 0.42, dizzy: 1 } as const;
/** 셋째 장면에서 멧돼지가 알아채는 선 */
const NOTICE_Y = 990;
const SHY = 340;
/** 게임 안에서 대나무 한 방: 뒤집힌 채라 두 배로 들어가 체력의 다섯에 하나 */
const SMACK = 52;

export type Move =
  | { mode: 'walk' }
  | {
      mode: 'hug';
      pole: number;
      t: number;
      held: number;
      aim: number;
      chain: number;
      from: Point;
      /** 저절로 붙잡고 아직 안 눌렀다 */
      wait: boolean;
    }
  | {
      mode: 'air';
      pole: number;
      from: Point;
      to: Point;
      off: Point;
      t: number;
      sec: number;
      high: number;
      aim: number;
      chain: number;
    }
  | { mode: 'hop' | 'roll' | 'knock'; dir: number; t: number }
  | { mode: 'dizzy'; t: number }
  | { mode: 'pick'; root: number; t: number }
  | { mode: 'rub'; t: number }
  | { mode: 'ride' };

export interface Root extends Point {
  id: number;
  at: 'in' | 'ground' | 'back' | 'gone';
}
export interface Mob extends Point {
  id: number;
  kind: '🦝' | '🐓';
  home: Point;
  mode: 'idle' | 'run' | 'bowl' | 'flat' | 'pin' | 'gone';
  t: number;
  face: number;
  moving: boolean;
  bowl: Bowl | null;
  r: number;
}
export interface Pal extends Point {
  kind: 'pup' | 'friend' | 'tiger' | 'pig';
  face: number;
  moving: boolean;
  /** 멧돼지 쪽을 보고 섰다 */
  scared: boolean;
}
export type PlayEvent =
  | LordEvent
  | { type: 'hug' | 'bend' | 'pluck' | 'scream' | 'bird' | 'cross' | 'drop' | 'mount' | 'swing' }
  | { type: 'leap'; chain: number; at: Point }
  | { type: 'land'; at: Point; caught: boolean }
  | { type: 'whip'; at: Point; aim: number; hit: boolean }
  | { type: 'flip' | 'stomp' | 'stone' | 'hat' | 'root'; at: Point }
  | { type: 'hit'; at: Point; by: number }
  | { type: 'bowl'; at: Point; n: number }
  | { type: 'notice' | 'nohome' | 'saved' | 'gate' };

/** 진짜 대숲 안(M9-98). 걷기·칼·돌·구르기와 다른 적은 필드가 맡고, 여기서는 대나무와 산삼과 멧돼지만 돈다 */
export interface Host {
  /** 한 번에 지는 산삼 수 */
  hold: number;
  /** 산삼이 울어도 오지 않는다(이겨서 없거나 나를 무서워한다) */
  away: boolean;
  /** 필드에서 난 소리. 다음 걸음에 귀로 들어간다 */
  said: Noise[];
}

export interface World {
  host: Host | null;
  act: 1 | 2 | 3;
  t: number;
  map: FieldMap;
  walk: FieldWalk;
  big: FieldWalk;
  solid: FieldWalk;
  poles: Pole[];
  /** 놓은 대나무가 떠는 중 */
  sway: { pole: number; aim: number; at: number; k: number }[];
  me: Point & { dir: number; moving: boolean; running: boolean };
  move: Move;
  /** 마지막으로 휜 소리를 낸 정도 */
  creak: number;
  lord: Lord | null;
  roots: Root[];
  mobs: Mob[];
  pals: Pal[];
  stones: number;
  stone: { from: Point; to: Point; t: number } | null;
  swing: { at: number; dir: number; heavy: boolean } | null;
  /** 마우스로 겨누는 쪽 */
  aim: number | null;
  charge: number | null;
  safe: number;
  scream: number;
  hat: number | null;
  rubbed: boolean;
  bowled: number;
  best: number;
  leaps: number;
  /** 이 장면이 끝나 가는 시간 */
  end: number | null;
  noises: Noise[];
  events: PlayEvent[];
}
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const FOLK: readonly (readonly ['🦝' | '🐓', number, number])[] = [
  ['🐓', 520, 880],
  ['🐓', 610, 860],
  ['🐓', 440, 760],
  ['🦝', 780, 860],
  ['🦝', 250, 830],
  ['🦝', 560, 440],
  ['🦝', 380, 250],
];
/** 볼링핀 열둘: 다리를 건너면 보인다 */
const PINS: readonly (readonly [number, number])[] = [
  [480, 1180],
  [464, 1206],
  [496, 1206],
  [448, 1232],
  [480, 1232],
  [512, 1232],
  [432, 1258],
  [464, 1258],
  [496, 1258],
  [528, 1258],
  [440, 1330],
  [520, 1330],
];

/** 내가 걷는 땅, 멧돼지가 걷는 땅, 멧돼지가 들이받는 것 */
export const wildWalks = (map: FieldMap) => ({
  walk: fieldWalk(map, 7),
  big: fieldWalk(map, 20, true),
  solid: fieldWalk(map, 14),
});

export function startWild(map: FieldMap, act: 1 | 2 | 3): World {
  const at = act === 3 ? { x: 480, y: 1130 } : START;
  const mob = (kind: Mob['kind'], x: number, y: number, id: number, pin = false): Mob => ({
    id,
    kind,
    x,
    y,
    home: { x, y },
    mode: pin ? 'pin' : 'idle',
    t: id * 0.7,
    face: 1,
    moving: false,
    bowl: null,
    r: 11,
  });
  const pal = (kind: Pal['kind'], side: number): Pal => ({
    kind,
    x: at.x + side,
    y: at.y + 14,
    face: 1,
    moving: false,
    scared: false,
  });
  return {
    host: null,
    act,
    t: 0,
    map,
    ...wildWalks(map),
    poles: makePoles(),
    sway: [],
    me: { ...at, dir: -Math.PI / 2, moving: false, running: false },
    move: { mode: 'walk' },
    creak: 0,
    lord: act === 1 ? null : makeLord(act === 2 ? STOPS[1] : STOPS[2], act === 2 ? 1 : 2),
    roots: act === 2 ? [] : ROOT_SPOTS.map((p, id) => ({ id, x: p.x, y: p.y, at: 'in' })),
    mobs: [
      ...FOLK.map(([kind, x, y], id) => mob(kind, x, y, id)),
      ...(act === 3 ? PINS.map(([x, y], i) => mob('🦝', x, y, FOLK.length + i, true)) : []),
    ],
    pals:
      act === 3 ? [pal('tiger', 52), pal('pig', -52)] : [pal(act === 1 ? 'pup' : 'friend', -30)],
    stones: act === 2 ? 8 : 0,
    stone: null,
    swing: null,
    aim: null,
    charge: null,
    safe: 0,
    scream: 0,
    hat: null,
    rubbed: false,
    bowled: 0,
    best: 0,
    leaps: 0,
    end: null,
    noises: [],
    events: [],
  };
}

/** 진짜 대숲에 맞춘 판. 멧돼지와 산삼을 어디에 둘지는 부르는 쪽이 정한다 */
export function hostWild(
  map: FieldMap,
  act: 2 | 3,
  host: Host,
  lord: Lord | null,
  roots: readonly Omit<Root, 'id'>[],
): World {
  return {
    ...startWild(map, act),
    host,
    lord,
    roots: roots.map((r, id) => ({ ...r, id })),
    mobs: [],
    pals: [],
    stones: 0,
  };
}
export const load = (w: World): number => w.roots.filter((r) => r.at === 'back').length;
export const carrying = (w: World): Root | null => w.roots.find((r) => r.at === 'back') ?? null;
const canPick = (w: World) =>
  (w.host ? load(w) < w.host.hold : w.act === 1 && !carrying(w))
    ? (w.roots.find((r) => r.at !== 'gone' && gap(r, w.me) < PICK.reach) ?? null)
    : null;
export const nearPole = (w: World): Pole | null => {
  let best: Pole | null = null;
  for (const p of w.poles)
    if (!p.broken && gap(p, w.me) < LEAP.grab && (!best || gap(p, w.me) < gap(best, w.me)))
      best = p;
  return best;
};
/** 들어가기 단추가 지금 하는 일 */
export function useOf(w: World): 'pick' | 'pull' | 'rub' | 'mount' | null {
  if (w.move.mode === 'hug') return 'pull';
  if (w.move.mode === 'pick') return 'pick';
  if (w.move.mode === 'rub') return 'rub';
  if (w.move.mode !== 'walk') return null;
  const friend = w.lord?.mode === 'belly' && gap(w.lord, w.me) < RUB_REACH;
  if (friend && !w.rubbed) return 'rub';
  if (canPick(w)) return 'pick';
  if (friend) return 'mount';
  return nearPole(w) ? 'pull' : null;
}
/** 지금 놓으면 떨어질 자리. 아직 못 날면 가장 가까운 거리로 */
export function aimed(w: World): (Landing & { ready: boolean; pull: number }) | null {
  const m = w.move;
  if (m.mode !== 'hug' || m.wait) return null;
  const pull = pullOf(m.held, m.chain);
  const at = landing(w.poles[m.pole]!, m.aim, Math.max(0, pull), w.walk, w.poles);
  return { ...at, ready: pull >= 0, pull };
}
/** 지금 튕기면 멧돼지가 맞는가 */
export function inWhip(w: World): boolean {
  const m = w.move;
  const l = w.lord;
  if (w.act !== 2 || m.mode !== 'hug' || m.wait || !l) return false;
  return pullOf(m.held, m.chain) >= 0 && whipHits(w.poles[m.pole]!, m.aim, l);
}
export function dropping(w: World): Landing | null {
  const m = w.move;
  if (m.mode !== 'air') return null;
  const pole = w.poles[m.pole]!;
  const raw = { x: m.to.x + m.off.x, y: m.to.y + m.off.y };
  const far = gap(raw, pole);
  const pull = (far - LEAP.near) / (LEAP.far - LEAP.near);
  return landing(pole, Math.atan2(raw.y - pole.y, raw.x - pole.x), pull, w.walk, w.poles, true);
}
const isUp = (m: Move) => !['walk', 'pick', 'rub'].includes(m.mode);

/** 미는 쪽의 반대. 닿을 만한 대나무가 가까운 쪽에 있으면 그리로 붙는다 */
function aimAt(w: World, from: Pole, want: number, cone: number): number {
  let best = want;
  let least = cone;
  const l = w.lord;
  if (w.act === 2 && l && gap(l, from) < LEAP.whip.far + 30) {
    // 후려칠 거리에 있으면 대나무보다 멧돼지에게 먼저 붙는다
    const a = Math.atan2(l.y - from.y, l.x - from.x);
    if (Math.abs(turnTo(0, a - want, Math.PI)) < 0.5) return a;
  }
  for (const p of w.poles) {
    const d = gap(p, from);
    if (p.broken || p.id === from.id || d < LEAP.near - LEAP.catch || d > LEAP.far + LEAP.catch)
      continue;
    const a = Math.atan2(p.y - from.y, p.x - from.x);
    const off = Math.abs(turnTo(0, a - want, Math.PI));
    if (off < least) [best, least] = [a, off];
  }
  return best;
}
const free = (w: World, p: Point) => canStand(w.walk.def, p.x, p.y, w.walk.radius);
/** 가려는 만큼 가되 막히면 미끄러진다 */
function go(w: World, p: Point, dir: number, by: number): boolean {
  const next = slide(w.walk, p, Math.cos(dir) * by, Math.sin(dir) * by);
  const moved = Math.hypot(next.x - p.x, next.y - p.y) > by * 0.2;
  p.x = next.x;
  p.y = next.y;
  return moved;
}
function settle(w: World) {
  w.move = { mode: 'walk' };
  if (free(w, w.me)) return;
  Object.assign(w.me, standNear(w.walk, w.me));
}

export function step(w: World, input: PlayInput, dt: number): void {
  w.events = [];
  w.noises = w.host?.said.splice(0) ?? [];
  w.t += dt;
  w.scream = Math.max(0, w.scream - dt);
  w.sway = w.sway.filter((s) => w.t - s.at < 1.3);
  if (w.end !== null) w.end += dt;
  const act = w.end === null ? input : IDLE;
  w.aim = act.aim;
  // 눈이 마주친 동안에는 멧돼지 말고 모두 느리다
  const slow = w.lord?.mode === 'freeze' ? 0.32 : 1;
  stepMe(w, act, dt * slow);
  stepStone(w, dt * slow);
  stepMobs(w, dt * slow);
  // 진짜 대숲에서는 펫도 필드가 걸린다. 멧돼지를 몰 때만 여기서 앞을 막아 준다
  if (!w.host || (w.lord && FLEES.includes(w.lord.mode))) stepPals(w, dt * slow);
  if (w.move.mode !== 'ride') stepBoar(w, dt);
  if (!w.host) chapter(w);
}

const FLEES: readonly string[] = ['meet', 'freeze', 'bolt', 'skid', 'yield', 'belly'];

const loud = (w: World, reach: number, at: Point = w.me) => {
  if (at.y > MOUTH_Y) return;
  w.noises.push({ x: at.x, y: at.y, reach: reach + load(w) * 40 });
};

function stepMe(w: World, input: PlayInput, dt: number) {
  const { me } = w;
  const push = Math.min(1, Math.hypot(input.mx, input.my));
  const want = push > 0.25 ? Math.atan2(input.my, input.mx) : null;
  me.moving = false;
  me.running = false;
  w.safe = Math.max(0, w.safe - dt);
  const m = w.move;
  switch (m.mode) {
    case 'walk': {
      if (!w.host) sword(w, input);
      const use = useOf(w);
      if (input.tapUse && use === 'pull') {
        const pole = nearPole(w)!;
        w.move = {
          mode: 'hug',
          pole: pole.id,
          t: 0,
          held: 0,
          aim: aimAt(w, pole, me.dir, input.keys ? PULL_IN.keys : PULL_IN.stick),
          chain: 0,
          from: { x: me.x, y: me.y },
          wait: false,
        };
        w.creak = 0;
        w.events.push({ type: 'hug' });
        return;
      }
      if (input.tapUse && use === 'mount') {
        w.move = { mode: 'ride' };
        const l = w.lord!;
        Object.assign(me, { x: l.x, y: l.y, dir: Math.PI / 2 });
        w.events.push({ type: 'mount' });
        return;
      }
      if (input.use && use === 'pick') {
        w.move = { mode: 'pick', root: canPick(w)!.id, t: 0 };
        return;
      }
      if (input.use && use === 'rub') {
        w.move = { mode: 'rub', t: 0 };
        return;
      }
      if (w.host) return;
      if (input.stone && w.stones > 0 && !w.stone) {
        w.stones -= 1;
        const to = { x: me.x, y: me.y };
        for (let far = STONE.far; far > 40; far -= 20) {
          to.x = me.x + Math.cos(input.aim ?? me.dir) * far;
          to.y = me.y + Math.sin(input.aim ?? me.dir) * far;
          if (free(w, to)) break;
        }
        w.stone = { from: { x: me.x, y: me.y }, to, t: 0 };
      }
      if (input.roll) {
        w.move = { mode: 'roll', dir: want ?? me.dir, t: 0 };
        return;
      }
      if (want === null) return;
      me.dir = want;
      const speed = (input.run ? SPEED.run : SPEED.walk) * (carrying(w) ? 0.94 : 1) * push;
      me.moving = go(w, me, want, speed * dt);
      me.running = input.run;
      if (me.moving) loud(w, input.run ? LOUD.run : LOUD.walk);
      return;
    }
    case 'hug':
      return hug(w, m, input, want, dt);
    case 'air':
      return air(w, m, input, dt);
    case 'hop':
    case 'roll': {
      m.t += dt;
      const sec = m.mode === 'hop' ? 0.2 : 0.19;
      go(w, me, m.dir, (m.mode === 'hop' ? LEAP.hop / sec : SPEED.roll) * dt);
      if (m.mode === 'roll') loud(w, LOUD.run);
      if (m.t >= sec) settle(w);
      return;
    }
    case 'knock':
      m.t += dt;
      go(w, me, m.dir, (KNOCK.far / KNOCK.sec) * dt);
      if (m.t >= KNOCK.sec) {
        settle(w);
        w.move = { mode: 'dizzy', t: 0 };
      }
      return;
    case 'dizzy':
      m.t += dt;
      if (m.t >= KNOCK.dizzy) {
        w.move = { mode: 'walk' };
        w.safe = 1.2;
      }
      return;
    case 'pick': {
      const root = w.roots[m.root]!;
      if (!input.use) {
        w.move = { mode: 'walk' };
        return;
      }
      const was = m.t;
      m.t += dt;
      if (root.at === 'in' && Math.floor(m.t / 0.3) !== Math.floor(was / 0.3))
        w.events.push({ type: 'pluck' });
      if (m.t < (root.at === 'in' ? PICK.sec : PICK.again)) return;
      if (root.at === 'in') scream(w, root);
      root.at = 'back';
      w.move = { mode: 'walk' };
      return;
    }
    case 'rub':
      if (!input.use) {
        w.move = { mode: 'walk' };
        return;
      }
      m.t += dt;
      if (m.t < RUB_SEC) return;
      w.rubbed = true;
      w.move = { mode: 'walk' };
      w.events.push({ type: 'pluck' });
      return;
    case 'ride':
      return ride(w, want, push, dt);
  }
}

function hug(
  w: World,
  m: Extract<Move, { mode: 'hug' }>,
  input: PlayInput,
  want: number | null,
  dt: number,
) {
  const { me } = w;
  const pole = w.poles[m.pole]!;
  if (pole.broken) return settle(w);
  m.t += dt;
  if (m.wait) {
    // 매달려 기다린다. 다시 누르면 휘고, 스틱을 밀면 내려온다
    if (input.use) m.wait = false;
    else if (want !== null && m.t > 0.25) return settle(w);
    Object.assign(me, { x: pole.x, y: pole.y });
    return;
  }
  if (m.t < LEAP.hug) {
    const k = m.t / LEAP.hug;
    me.x = m.from.x + (pole.x - m.from.x) * k;
    me.y = m.from.y + (pole.y - m.from.y) * k;
  }
  if (want !== null)
    m.aim = aimAt(w, pole, want + Math.PI, input.keys ? PULL_IN.keys : PULL_IN.stick);
  // 마우스는 날아갈 쪽을 바로 가리킨다. 글쇠를 밀면 글쇠가 먼저다
  else if (input.aim !== null) m.aim = aimAt(w, pole, input.aim, PULL_IN.stick);
  me.dir = m.aim;
  const pull = pullOf(m.held, m.chain);
  if ((input.roll || (input.attack && !carrying(w))) && pull >= 0) return whip(w, m, pole);
  if (!input.use) {
    if (pull < 0) return settle(w);
    const chain = m.chain + 1;
    const far = reachOf(pull);
    w.sway.push({ pole: pole.id, aim: m.aim, at: w.t, k: 0.4 + pull * 0.6 });
    w.move = {
      mode: 'air',
      pole: pole.id,
      from: { x: me.x, y: me.y },
      to: { x: pole.x + Math.cos(m.aim) * far, y: pole.y + Math.sin(m.aim) * far },
      off: { x: 0, y: 0 },
      t: 0,
      sec: airOf(pull),
      high: highOf(pull),
      aim: m.aim,
      chain,
    };
    w.leaps += 1;
    w.best = Math.max(w.best, chain);
    w.events.push({ type: 'leap', chain, at: { x: me.x, y: me.y } });
    return;
  }
  m.held += dt;
  if (m.t >= LEAP.hug) {
    // 휜 끝에 매달려 뒤로 물러난다
    const back = 12 + 74 * Math.max(0, Math.min(1, (pull + 0.64) / 1.64));
    me.x = pole.x - Math.cos(m.aim) * back;
    me.y = pole.y - Math.sin(m.aim) * back * 0.8;
  }
  const mark = pull >= 1 ? 3 : pull >= 0.45 ? 2 : pull >= 0 ? 1 : 0;
  if (mark > w.creak) w.events.push({ type: 'bend' });
  w.creak = mark;
}

/** 휜 대나무를 놓아 버린다: 나는 옆으로 뛰고 대나무가 되튄다 */
function whip(w: World, m: Extract<Move, { mode: 'hug' }>, pole: Pole) {
  const { me } = w;
  const side = [1, -1].map((s) => m.aim + (Math.PI / 2) * s);
  const dir =
    side.find((a) =>
      free(w, { x: me.x + Math.cos(a) * LEAP.hop, y: me.y + Math.sin(a) * LEAP.hop }),
    ) ?? side[0]!;
  w.move = { mode: 'hop', dir, t: 0 };
  w.sway.push({ pole: pole.id, aim: m.aim, at: w.t, k: 1.3 });
  let hit = false;
  const l = w.lord;
  if (l && w.act === 2) {
    // 몸집이 있으니 몸의 가운데만이 아니라 어깨에 스쳐도 맞는다
    const over = [-18, 0, 18].some((s) =>
      whipHits(pole, m.aim, { x: l.x - Math.sin(m.aim) * s, y: l.y + Math.cos(m.aim) * s }),
    );
    if (over && flip(l)) {
      hit = true;
      w.events.push({ type: 'flip', at: { x: l.x, y: l.y } });
      if (w.host) strike(w, l, SMACK);
    }
  }
  for (const b of w.mobs)
    if (b.mode !== 'gone' && b.mode !== 'bowl' && whipHits(pole, m.aim, b)) {
      bowl(w, b, launch(m.aim, 520));
      hit = true;
    }
  w.events.push({ type: 'whip', at: { x: pole.x, y: pole.y }, aim: m.aim, hit });
}

function air(w: World, m: Extract<Move, { mode: 'air' }>, input: PlayInput, dt: number) {
  const { me } = w;
  m.t += dt;
  m.off.x += input.mx * 90 * dt;
  m.off.y += input.my * 90 * dt;
  const far = Math.hypot(m.off.x, m.off.y);
  if (far > LEAP.steer) {
    m.off.x *= LEAP.steer / far;
    m.off.y *= LEAP.steer / far;
  }
  const down = dropping(w)!;
  const k = Math.min(1, m.t / m.sec);
  // 끝으로 갈수록 떨어질 자리로 모인다
  const raw = { x: m.to.x + m.off.x, y: m.to.y + m.off.y };
  const to = {
    x: raw.x + (down.to.x - raw.x) * k,
    y: raw.y + (down.to.y - raw.y) * k,
  };
  me.x = m.from.x + (to.x - m.from.x) * k;
  me.y = m.from.y + (to.y - m.from.y) * k;
  me.dir = m.aim;
  if (k < 1) return;
  Object.assign(me, down.to);
  loud(w, LOUD.land);
  if (down.catch !== null) {
    w.move = {
      mode: 'hug',
      pole: down.catch,
      t: LEAP.hug,
      held: 0,
      aim: m.aim,
      chain: m.chain,
      from: down.to,
      wait: !input.use,
    };
    w.creak = 0;
  } else {
    w.move = { mode: 'walk' };
    stomp(w);
  }
  w.events.push({ type: 'land', at: { x: me.x, y: me.y }, caught: down.catch !== null });
}

function stomp(w: World) {
  const { me, lord: l } = w;
  for (const b of w.mobs)
    if (b.mode !== 'gone' && b.mode !== 'bowl' && gap(b, me) < LEAP.stomp + 6) {
      b.mode = 'flat';
      b.t = 0;
      w.events.push({ type: 'stomp', at: { x: b.x, y: b.y } });
    }
  if (!l || w.act === 3 || gap(l, me) > LEAP.stomp + 14) return;
  w.events.push({ type: 'stomp', at: { x: l.x, y: l.y } });
  if (w.act === 2) strike(w, l, SWORD.heavy * 2);
  if (!['flip', 'limp', 'home'].includes(l.mode)) {
    setMode(l, 'dazed');
    l.t = 1.2;
  }
}
function strike(w: World, l: Lord, by: number) {
  const got = hurt(l, by);
  if (got > 0) w.events.push({ type: 'hit', at: { x: l.x, y: l.y }, by: Math.round(got) });
  if (l.mode === 'limp' && l.t === 0) w.events.push({ type: 'nohome' });
}

function sword(w: World, input: PlayInput) {
  const { me } = w;
  if (w.act === 3) return;
  const root = carrying(w);
  if (root) {
    if (!input.attack) return;
    drop(w, root);
    return;
  }
  const swing = (heavy: boolean) => {
    if (w.swing && w.t - w.swing.at < SWORD.gap) return;
    const dir = input.aim ?? me.dir;
    w.swing = { at: w.t, dir, heavy };
    w.events.push({ type: 'swing' });
    loud(w, LOUD.walk);
    const l = w.lord;
    const reach = heavy ? SWORD.wide : SWORD.reach;
    if (l && l.mode !== 'home' && gap(l, me) < reach) {
      const off = Math.abs(turnTo(0, Math.atan2(l.y - me.y, l.x - me.x) - dir, Math.PI));
      if (heavy || off < (SWORD.arc / 2) * RAD || gap(l, me) < 34) {
        loud(w, LOUD.hit);
        if (w.act === 2) strike(w, l, heavy ? SWORD.heavy : SWORD.light);
        else w.events.push({ type: 'hit', at: { x: l.x, y: l.y }, by: 1 });
      }
    }
    for (const b of w.mobs)
      if (['idle', 'run'].includes(b.mode) && gap(b, me) < reach - 22)
        bowl(w, b, launch(Math.atan2(b.y - me.y, b.x - me.x), heavy ? 420 : 300));
  };
  if (input.attack) {
    swing(false);
    w.charge = w.t;
  } else if (!input.held && w.charge !== null) {
    if (w.t - w.charge >= SWORD.charge) swing(true);
    w.charge = null;
  }
}
/** 필드의 칼이 멧돼지에게 닿았다. by는 멧돼지 체력을 520으로 본 값 */
export function slash(w: World, by: number): void {
  if (w.lord && w.act === 2) strike(w, w.lord, by);
}
export function dropOne(w: World): void {
  const root = carrying(w);
  if (root) drop(w, root);
}
export function dismount(w: World): void {
  if (w.move.mode !== 'ride') return;
  settle(w);
  if (w.lord) setMode(w.lord, 'belly');
}
function drop(w: World, root: Root) {
  root.at = 'ground';
  root.x = w.me.x;
  root.y = w.me.y;
  w.events.push({ type: 'drop' });
}
function scream(w: World, root: Root) {
  w.scream = PICK.scream;
  w.events.push({ type: 'scream' });
  loud(w, LOUD.all);
  if (w.host?.away) return;
  const l = (w.lord ??= makeLord(ENTER, 1));
  if (['limp', 'home'].includes(l.mode)) return;
  l.ear = { x: root.x, y: root.y };
  l.quiet = 0;
  setMode(l, 'rush');
  l.goal = { x: PASS.x, y: PASS.y };
}
function bowl(w: World, b: Mob, by: Bowl) {
  b.mode = 'bowl';
  b.bowl = by;
  b.t = 0;
  w.bowled += 1;
  w.events.push({ type: 'bowl', at: { x: b.x, y: b.y }, n: w.bowled });
}

/** 다리나 바위 모서리에 걸리면 조금 옆의 트인 쪽으로 비켜 간다 */
function around(w: World, me: World['me'], by: number): Point | null {
  const [cx, cy] = [Math.cos(me.dir), Math.sin(me.dir)];
  const free = (x: number, y: number) => canStand(w.big.def, x, y, w.big.radius);
  for (let off = 4; off <= 32; off += 4)
    for (const side of [off, -off]) {
      const x = me.x - cy * side;
      const y = me.y + cx * side;
      if (!free(x, y) || !free(x + cx * 10, y + cy * 10)) continue;
      const step = Math.min(by, off) * Math.sign(side);
      const to = { x: me.x - cy * step, y: me.y + cx * step };
      if (free(to.x, to.y)) return to;
    }
  return null;
}
function ride(w: World, want: number | null, push: number, dt: number) {
  const { me } = w;
  const l = w.lord!;
  if (want !== null) {
    me.dir = turnTo(me.dir, want, dt * 7);
    const by = SPEED.ride * push * dt;
    let next = slide(w.big, me, Math.cos(me.dir) * by, Math.sin(me.dir) * by);
    if (Math.hypot(next.x - me.x, next.y - me.y) < by * 0.3) next = around(w, me, by) ?? next;
    me.moving = Math.hypot(next.x - me.x, next.y - me.y) > by * 0.2;
    me.x = next.x;
    me.y = next.y;
  }
  l.t += dt;
  l.moving = me.moving;
  Object.assign(l, { x: me.x, y: me.y, dir: me.dir });
  if (me.moving && Math.floor(w.t / 0.26) !== Math.floor((w.t - dt) / 0.26))
    w.events.push({ type: 'step' });
  for (const r of w.roots)
    if (r.at === 'in' && gap(r, me) < 36 && (!w.host || load(w) < w.host.hold)) {
      r.at = 'back';
      w.events.push({ type: 'root', at: { x: r.x, y: r.y } });
    }
  for (const p of w.poles)
    if (!p.broken && gap(p, me) < 30) {
      p.broken = true;
      w.events.push({ type: 'crash', pole: p.id });
    }
  for (const b of w.mobs)
    if (b.mode !== 'gone' && b.mode !== 'bowl' && gap(b, me) < 34)
      bowl(w, b, launch(turnTo(me.dir, Math.atan2(b.y - me.y, b.x - me.x), 0.8), 560));
}

function stepStone(w: World, dt: number) {
  const s = w.stone;
  if (!s) return;
  s.t += dt / STONE.sec;
  if (s.t < 1) return;
  w.stone = null;
  loud(w, LOUD.stone, s.to);
  w.events.push({ type: 'stone', at: s.to });
}

function stepMobs(w: World, dt: number) {
  const { lord: l } = w;
  for (const b of w.mobs) {
    b.t += dt;
    b.moving = false;
    if (b.mode === 'gone') continue;
    if (b.mode === 'bowl') {
      const others = w.mobs.filter((o) => o !== b && !['bowl', 'gone'].includes(o.mode));
      const on = roll(b.bowl!, b, others, dt * 1000, (id, next) => bowl(w, w.mobs[id]!, next));
      if (!on) {
        b.mode = 'flat';
        b.t = 0;
        b.bowl = null;
      }
      continue;
    }
    if (b.mode === 'flat') {
      if (b.t > 3) b.mode = 'idle';
      continue;
    }
    // 멧돼지가 다가오면 반대쪽으로 뛴다
    if (l && gap(b, l) < SHY && b.mode !== 'pin' && w.move.mode !== 'ride') {
      if (b.mode === 'idle') {
        b.mode = 'run';
        b.t = 0;
      }
    } else if (b.mode === 'run' && b.t > 1.2) {
      b.mode = 'idle';
      b.home = { x: b.x, y: b.y };
    }
    if (b.mode === 'run' && l) {
      const dir = Math.atan2(b.y - l.y, b.x - l.x) + Math.sin(b.id * 2.1) * 0.5;
      b.moving = free(w, b) ? go(w, b, dir, 185 * dt) : false;
      b.face = Math.cos(dir) || 1;
    } else if (b.mode === 'idle' && b.t % 4 < 1.1) {
      const a = Math.floor(b.t / 4) * 2.3 + b.id;
      const back = gap(b, b.home) > 40 ? Math.atan2(b.home.y - b.y, b.home.x - b.x) : a;
      b.moving = go(w, b, back, 34 * dt);
      b.face = Math.cos(back) || 1;
    }
    // 돌진에 받히면 날아간다
    if (l?.mode === 'charge' && gap(b, l) < 34)
      bowl(w, b, launch(turnTo(l.dir, Math.atan2(b.y - l.y, b.x - l.x), 0.9), 420));
  }
}

function stepPals(w: World, dt: number) {
  const { me, lord: l } = w;
  const up = w.move.mode === 'air' || w.move.mode === 'hug';
  // 흰 범은 크다: 나를 가리지 않게 옆으로 벌린다
  const wide = w.act === 3 ? 50 : 24;
  for (const [i, p] of w.pals.entries()) {
    p.scared = false;
    const side = i === 0 ? 1 : -1;
    let to: Point = {
      x: me.x - Math.cos(me.dir) * 26 + Math.sin(me.dir) * wide * side,
      y: me.y - Math.sin(me.dir) * 26 - Math.cos(me.dir) * wide * side,
    };
    if (w.act === 1 && up) {
      // 등에 매달린다
      Object.assign(p, { x: me.x, y: me.y, moving: false, face: Math.cos(me.dir) || 1 });
      continue;
    }
    if (w.act !== 3 && l && gap(l, p) < 420 && !['flip', 'home'].includes(l.mode)) {
      // 그쪽을 보며 내 다리 뒤로 온다
      p.scared = true;
      const a = Math.atan2(me.y - l.y, me.x - l.x);
      to = { x: me.x + Math.cos(a) * 20, y: me.y + Math.sin(a) * 14 };
    }
    if (p.kind === 'tiger' && l) {
      const face = l.mode === 'meet' || l.mode === 'freeze';
      if (face) to = { x: me.x + Math.cos(l.dir + Math.PI) * 52 + 14, y: me.y - 30 };
      else if (['bolt', 'skid'].includes(l.mode) && w.move.mode !== 'ride') {
        // 늘 나의 맞은편으로 돌아간다
        const a = Math.atan2(l.y - me.y, l.x - me.x);
        to = { x: l.x + Math.cos(a) * 150, y: l.y + Math.sin(a) * 150 };
      }
    }
    if (w.move.mode === 'ride') {
      // 탄 나를 가리지 않게 멀찍이 뒤에서
      const back = 84 + i * 26;
      to = {
        x: me.x - Math.cos(me.dir) * back + Math.sin(me.dir) * 46 * side,
        y: me.y - Math.sin(me.dir) * back - Math.cos(me.dir) * 46 * side,
      };
    } else if (l?.mode === 'belly') {
      // 긁는 동안에는 나의 맞은편에 앉아 구경한다
      const far = me.x < l.x ? 1 : -1;
      to = { x: l.x + far * (66 + i * 34), y: l.y - 34 - i * 14 };
      if (to.x < 40 || to.x > 920) to = { x: l.x - far * (30 + i * 60), y: l.y - 78 };
    }
    if (w.act === 3) to = { x: Math.min(930, Math.max(30, to.x)), y: Math.max(110, to.y) };
    const d = gap(p, to);
    p.moving = d > 6;
    if (l && p.scared) p.face = l.x - p.x;
    if (!p.moving) {
      if (l && w.act === 3 && w.move.mode !== 'ride') p.face = l.x - p.x;
      continue;
    }
    const by = Math.min(d, Math.min(p.kind === 'tiger' ? 400 : 330, 90 + d * 3.4) * dt);
    if (!p.scared && Math.abs(to.x - p.x) > 2) p.face = to.x - p.x;
    p.x += ((to.x - p.x) / d) * by;
    p.y += ((to.y - p.y) / d) * by;
  }
}

function stepBoar(w: World, dt: number) {
  const l = w.lord;
  if (!l) return;
  const { me, move } = w;
  const tiger = w.pals.find((p) => p.kind === 'tiger') ?? null;
  const events = stepLord(
    l,
    {
      walk: w.big,
      solid: w.solid,
      poles: w.poles,
      noises: w.host && w.act === 3 ? [] : w.noises,
      me: {
        x: me.x,
        y: me.y,
        up: isUp(move) || w.safe > 0,
        mouth: me.y > MOUTH_Y && !w.scream,
      },
      act: w.act,
      tiger,
    },
    dt,
  );
  w.events.push(...events);
  for (const e of events) {
    const hugged = move.mode === 'hug' && e.type === 'crash' && e.pole === move.pole;
    if (e.type !== 'gore' && !hugged) continue;
    // 게임 안에서는 체력이 깎이니 숨 돌릴 틈을 더 준다
    if (w.host) l.calm = LORD.calm;
    const root = carrying(w);
    if (root) drop(w, root);
    w.move = { mode: 'knock', dir: l.dir, t: 0 };
    w.charge = null;
    if (hugged) w.events.push({ type: 'gore', dir: l.dir });
  }
  // 코앞을 지나가는 콧김에 모자가 날아간다
  if (
    w.act === 1 &&
    w.hat === null &&
    !me.moving &&
    move.mode === 'walk' &&
    !isHunting(l) &&
    gap(l, me) < 74
  ) {
    w.hat = w.t;
    w.events.push({ type: 'hat', at: { x: me.x, y: me.y } });
  }
}

/** 장면의 마디 */
function chapter(w: World) {
  const { me } = w;
  if (w.act === 1) {
    if (!w.lord && me.y < 1000 && w.move.mode !== 'air') {
      w.lord = makeLord(ENTER, 1);
      w.events.push({ type: 'cross' });
      for (const b of w.mobs)
        if (b.kind === '🐓') {
          // 숲 안쪽에서 나를 지나쳐 뛰어나온다
          Object.assign(b, { mode: 'run', t: -1.5, x: 470 + b.id * 26, y: 800 - b.id * 22 });
        }
    }
    if (w.end === null && carrying(w) && me.y > MOUTH_Y + 12 && w.move.mode !== 'air') {
      w.end = 0;
      if (w.move.mode !== 'walk') settle(w);
      const l = w.lord!;
      setMode(l, 'rush');
      l.goal = { x: 480, y: 990 };
      w.events.push({ type: 'saved' });
    }
    return;
  }
  if (w.act === 2) return;
  const l = w.lord!;
  if (l.mode === 'busy' && me.y < NOTICE_Y && w.move.mode !== 'air') {
    setMode(l, 'meet');
    w.events.push({ type: 'notice' });
  }
  if (w.end === null && w.move.mode === 'ride' && me.y > 1420) {
    w.end = 0;
    w.events.push({ type: 'gate' });
  }
}
/** 둥지에 웅크린 멧돼지에게 다가섰다 */
export const atNest = (w: World): boolean =>
  w.act === 2 && w.lord?.mode === 'home' && w.move.mode === 'walk' && gap(w.lord, w.me) < 80;
