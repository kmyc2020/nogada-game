/**
 * 대숲의 주인, 멧돼지의 머리(M9-96). 눈이 아니라 귀로 안다: 소리가 없으면 코앞에 서 있어도 모른다.
 * 순수 규칙이다. 그림도 소리도 모르고, 일어난 일만 돌려준다.
 */
import { canStand, findPath, type Point } from '../../world/walk';
import type { FieldWalk } from '../field/map';
import { DEEP_Y, NEST, STOPS, type Pole } from './forest';

export interface Noise extends Point {
  reach: number;
}
/** 내가 한 일이 들리는 거리 */
export const LOUD = { walk: 110, run: 300, land: 240, stone: 320, hit: 360, all: 1e9 } as const;

/**
 * busy 볼일 / huh 갸웃 / sniff 소리 난 데로 / root 거기서 킁킁 / scrape 발 긁기 / charge 돌진 / pant 헐떡 /
 * stalk 걸어서 쫓기 / lost 놓침 / dazed 박고 멎음 / flip 뒤집힘 / limp 둥지로 / home 둥지 /
 * rush 산삼의 울음에 길목으로 / guard 길목에서 두리번 / meet 셋째 장면의 첫 돌진 / freeze 멈칫 /
 * bolt 튐 / skid 막혀 미끄러짐 / yield 뒷걸음 / belly 벌러덩
 */
export type LordMode =
  | 'busy'
  | 'huh'
  | 'sniff'
  | 'root'
  | 'scrape'
  | 'charge'
  | 'pant'
  | 'stalk'
  | 'lost'
  | 'dazed'
  | 'flip'
  | 'limp'
  | 'home'
  | 'rush'
  | 'guard'
  | 'meet'
  | 'freeze'
  | 'bolt'
  | 'skid'
  | 'yield'
  | 'belly';
export type LordEvent =
  | { type: 'step' | 'huh' | 'scrape' | 'lost' | 'freeze' | 'bolt' | 'blocked' | 'belly' | 'home' }
  | { type: 'crash'; pole: number | null }
  | { type: 'gore'; dir: number };

export const LORD = {
  max: 520,
  limpAt: 0.3,
  floor: 0.25,
  /** 귀에 들고도 바로 알아채지는 않는 동안(초). 그사이에 멈춰 서면 된다 */
  doubt: 0.6,
  huh: 1,
  close: 120,
  touch: 24,
  stay: 15,
  scrape: 0.8,
  charge: { speed: 330, far: 520, turn: 40 },
  pant: 1.4,
  stalk: 2,
  root: 3,
  /** 소리 난 자리의 이만큼 앞에서 멈춰 킁킁댄다: 가만히 선 사람을 밟지 않는다 */
  short: 46,
  lose: { far: 380, ms: 4, still: 6 },
  dazed: 2.2,
  flip: 3,
  gore: 30,
  calm: 5.5,
  freeze: 1.2,
  /** 흰 범의 이만큼 앞에서 선다 */
  dare: 150,
  bolt: { speed: 260, block: 110, half: 70, skid: 0.6, times: 3, sec: 45 },
} as const;
const SPEED = { busy: 70, sniff: 110, stalk: 150, limp: 90, rush: 330, yield: 120 } as const;
const STEP = 0.55;

export interface Lord extends Point {
  dir: number;
  mode: LordMode;
  /** 지금 짓을 한 지(초) */
  t: number;
  hp: number;
  /** 볼일의 차례와 머문 시간 */
  stop: number;
  stay: number;
  /** 마지막으로 들은 자리와 그 뒤로 지난 시간 */
  ear: Point | null;
  quiet: number;
  path: Point[] | null;
  /** 돌진한 거리 */
  ran: number;
  walked: number;
  moving: boolean;
  /** 셋째 장면: 막힌 수, 튄 시간, 가는 곳 */
  blocked: number;
  boltFor: number;
  goal: Point | null;
  /** 한 번 받고 나면 이만큼은 귀를 닫고 돌아선다(초). 쓰러진 사람을 잇달아 받지 않는다 */
  calm: number;
}
export interface LordWorld {
  /** 몸 반지름 20, 나무 없는 땅 / 나무와 바위가 있는 땅 */
  walk: FieldWalk;
  solid: FieldWalk;
  poles: Pole[];
  noises: readonly Noise[];
  me: Point & {
    /** 떠 있거나 껴안고 있으면 닿지 않는다 */
    up: boolean;
    mouth: boolean;
    /** 방금 뛰어내린 자리다 */
    landed?: boolean;
  };
  act: 1 | 2 | 3;
  tiger?: Point | null;
}
export const makeLord = (at: Point, stop = 0): Lord => ({
  x: at.x,
  y: at.y,
  dir: Math.PI / 2,
  mode: 'busy',
  t: 0,
  hp: LORD.max,
  stop,
  stay: 0,
  ear: null,
  quiet: 99,
  path: null,
  ran: 0,
  walked: 0,
  moving: false,
  blocked: 0,
  boltFor: 0,
  goal: null,
  calm: 0,
});

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const turnTo = (from: number, to: number, most: number): number => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, d));
};
export function setMode(l: Lord, mode: LordMode): void {
  l.mode = mode;
  l.t = 0;
  l.path = null;
}
export const isHunting = (l: Lord): boolean =>
  ['scrape', 'charge', 'pant', 'stalk', 'rush', 'guard'].includes(l.mode);

/** 길을 따라 걷는다. 닿으면 참 */
function follow(l: Lord, w: LordWorld, to: Point, speed: number, dt: number, events: LordEvent[]) {
  l.path ??= findPath(w.walk, l, to) ?? [];
  let left = speed * dt;
  while (left > 0 && l.path.length > 0) {
    const next = l.path[0]!;
    const d = gap(l, next);
    if (d <= left) {
      l.x = next.x;
      l.y = next.y;
      l.path.shift();
      left -= d;
      continue;
    }
    l.dir = Math.atan2(next.y - l.y, next.x - l.x);
    l.x += Math.cos(l.dir) * left;
    l.y += Math.sin(l.dir) * left;
    left = 0;
  }
  l.moving = l.path.length > 0;
  tread(l, dt * (speed > 200 ? 2.2 : 1), events);
  return l.path.length === 0;
}
function tread(l: Lord, by: number, events: LordEvent[]) {
  l.walked += by;
  if (l.walked < STEP) return;
  l.walked -= STEP;
  events.push({ type: 'step' });
}

/** 튕긴 대나무에 턱을 맞았다 */
export function flip(l: Lord): boolean {
  if (['flip', 'limp', 'home', 'belly'].includes(l.mode)) return false;
  setMode(l, 'flip');
  return true;
}
/** 때린다. 뒤집혀 있으면 두 배. 돌려주는 것은 들어간 만큼 */
export function hurt(l: Lord, by: number): number {
  if (l.mode === 'limp' || l.mode === 'home') return 0;
  const was = l.hp;
  l.hp = Math.max(LORD.max * LORD.floor, l.hp - by * (l.mode === 'flip' ? 2 : 1));
  if (l.hp <= LORD.max * LORD.limpAt) setMode(l, 'limp');
  return was - l.hp;
}

const hear = (l: Lord, w: LordWorld): Noise | null => {
  let best: Noise | null = null;
  for (const n of w.noises)
    if (gap(l, n) <= n.reach && (!best || gap(l, n) < gap(l, best))) best = n;
  return best;
};
const seek = (l: Lord, w: LordWorld, dt: number, speed: number, events: LordEvent[]) => {
  const at = l.ear!;
  if (gap(l, at) <= LORD.short) {
    l.dir = Math.atan2(at.y - l.y, at.x - l.x);
    return true;
  }
  return follow(l, w, at, speed, dt, events);
};

/** 튈 곳: 자리 넷과 대나무 자리 가운데 나와 흰 범에게서 가장 먼 데. 막힌 쪽으로는 안 간다 */
export function boltGoal(l: Lord, w: LordWorld): Point {
  const away = [w.me, w.tiger].filter((p): p is Point => !!p);
  let best: Point = STOPS[0];
  let most = -Infinity;
  for (const p of [...STOPS, ...w.poles]) {
    if (gap(l, p) < 170 || !canStand(w.walk.def, p.x, p.y, w.walk.radius)) continue;
    const a = Math.atan2(p.y - l.y, p.x - l.x);
    // 물 건너 어귀로는 안 간다(다리 하나뿐이라 막다른 길이다)
    if (p.y > 1014) continue;
    const toward = away.filter((q) => {
      const off = Math.abs(turnTo(0, Math.atan2(q.y - l.y, q.x - l.x) - a, Math.PI));
      return off < 0.9 && gap(l, q) < 260;
    }).length;
    const score = Math.min(...away.map((q) => gap(p, q))) - toward * 600;
    if (score > most) [best, most] = [p, score];
  }
  return { x: best.x, y: best.y };
}

export function stepLord(l: Lord, w: LordWorld, dt: number): LordEvent[] {
  const events: LordEvent[] = [];
  l.t += dt;
  l.quiet += dt;
  l.moving = false;
  l.calm = Math.max(0, l.calm - dt);
  const heard = l.calm > 0 ? null : hear(l, w);
  const near = l.calm <= 0 && w.act !== 3 && !w.me.up && !w.me.mouth && gap(l, w.me) < LORD.touch;
  const listens = w.act !== 3;
  if (heard && listens) {
    l.quiet = 0;
    l.ear = { x: heard.x, y: heard.y };
  }
  if (near) {
    // 몸이 닿으면 소리가 없어도 안다
    l.quiet = 0;
    l.ear = { x: w.me.x, y: w.me.y };
  }
  const chase = () => {
    l.ear ??= { x: w.me.x, y: w.me.y };
    setMode(l, 'scrape');
    events.push({ type: 'scrape' });
  };
  switch (l.mode) {
    case 'busy': {
      if (heard || near) {
        if (near) return (chase(), events);
        setMode(l, 'huh');
        events.push({ type: 'huh' });
        break;
      }
      const at = STOPS[l.stop]!;
      if (gap(l, at) > 4) follow(l, w, at, SPEED.busy, dt, events);
      else if ((l.stay += dt) > LORD.stay) {
        l.stay = 0;
        l.path = null;
        l.stop = (l.stop + 1) % STOPS.length;
      }
      break;
    }
    case 'huh':
      l.dir = turnTo(l.dir, Math.atan2(l.ear!.y - l.y, l.ear!.x - l.x), dt * 6);
      if (near || (l.t > LORD.doubt && heard && gap(l, heard) < LORD.close)) chase();
      else if (l.t > LORD.huh) setMode(l, 'sniff');
      break;
    case 'sniff':
    case 'root':
      if (near || (heard && (l.mode === 'root' || l.t > LORD.doubt))) {
        chase();
        break;
      }
      if (l.mode === 'root') {
        if (l.t > LORD.root) setMode(l, 'busy');
      } else if (seek(l, w, dt, SPEED.sniff, events)) setMode(l, 'root');
      break;
    case 'scrape':
      l.dir = turnTo(l.dir, Math.atan2(l.ear!.y - l.y, l.ear!.x - l.x), dt * 7);
      if (l.t > LORD.scrape) {
        setMode(l, 'charge');
        l.ran = 0;
      }
      break;
    case 'charge':
      charge(l, w, dt, events);
      break;
    case 'pant':
      if (l.t > LORD.pant) setMode(l, 'stalk');
      break;
    case 'stalk':
      if (heard) l.path = null;
      if (seek(l, w, dt, SPEED.stalk, events) || l.t > LORD.stalk) {
        if (l.quiet < 1 || l.t > LORD.stalk) chase();
      }
      break;
    case 'dazed':
      if (l.t > LORD.dazed) chase();
      break;
    case 'flip':
      if (l.t > LORD.flip) chase();
      break;
    case 'lost':
      if (heard && l.t > LORD.doubt) chase();
      else if (l.t > (l.calm > 0 ? 0.9 : 3)) setMode(l, 'busy');
      break;
    case 'limp':
      if (follow(l, w, NEST, SPEED.limp, dt, events)) {
        setMode(l, 'home');
        events.push({ type: 'home' });
      }
      break;
    case 'rush':
      if (follow(l, w, l.goal!, SPEED.rush, dt, events)) setMode(l, 'guard');
      break;
    case 'guard':
      l.dir = -Math.PI / 2 + Math.sin(l.t * 4) * 0.9;
      if (l.t > 2) setMode(l, 'sniff');
      break;
    default:
      flee(l, w, dt, events);
  }
  // 멀어진 채 조용하거나, 오래 숨죽이고 있으면 놓친다
  if (['scrape', 'pant', 'stalk'].includes(l.mode)) {
    const far = gap(l, w.me) > LORD.lose.far && l.quiet > LORD.lose.ms;
    if (w.me.mouth || far || l.quiet > LORD.lose.still) {
      setMode(l, 'lost');
      events.push({ type: 'lost' });
    }
  }
  return events;
}

/** 받고 나면 흥, 하고 돌아선다 */
export function settle(l: Lord, act: 1 | 2 | 3): void {
  l.calm = act === 1 ? LORD.calm : LORD.calm / 2;
  l.ear = null;
  l.quiet = 99;
  setMode(l, 'lost');
}

function charge(l: Lord, w: LordWorld, dt: number, events: LordEvent[]) {
  const { speed, far, turn } = LORD.charge;
  if (l.ear)
    l.dir = turnTo(
      l.dir,
      Math.atan2(l.ear.y - l.y, l.ear.x - l.x),
      gap(l, l.ear) > 60 ? (turn * dt * Math.PI) / 180 : 0,
    );
  const by = speed * dt;
  const next = { x: l.x + Math.cos(l.dir) * by, y: l.y + Math.sin(l.dir) * by };
  const pole = w.poles.find((p) => !p.broken && gap(p, next) < 28);
  if (pole || !canStand(w.solid.def, next.x, next.y, w.solid.radius)) {
    if (pole) pole.broken = true;
    setMode(l, 'dazed');
    events.push({ type: 'crash', pole: pole?.id ?? null });
    return;
  }
  l.x = next.x;
  l.y = next.y;
  l.ran += by;
  l.moving = true;
  tread(l, dt * 2.6, events);
  if (!w.me.up && gap(l, w.me) < LORD.gore) {
    events.push({ type: 'gore', dir: l.dir });
    settle(l, w.act);
  } else if (l.ran > far) setMode(l, 'pant');
}

/** 셋째 장면: 덤비다 멈칫, 그리고 달아난다 */
function flee(l: Lord, w: LordWorld, dt: number, events: LordEvent[]) {
  const { bolt } = LORD;
  if (l.mode === 'meet') {
    const at = w.tiger ?? w.me;
    l.dir = Math.atan2(at.y - l.y, at.x - l.x);
    if (gap(l, at) <= LORD.dare) {
      setMode(l, 'freeze');
      events.push({ type: 'freeze' });
      return;
    }
    follow(l, w, at, SPEED.rush, dt, events);
    // 흰 범이 움직이므로 길을 자주 다시 잡는다
    if (l.t > 0.25) {
      l.t = 0;
      l.path = null;
    }
    return;
  }
  if (l.mode === 'freeze') {
    if (l.t < LORD.freeze) return;
    l.goal = boltGoal(l, w);
    setMode(l, 'bolt');
    events.push({ type: 'bolt' });
    return;
  }
  l.boltFor += dt;
  if (l.mode === 'bolt') {
    if (l.boltFor > bolt.sec) return lieDown(l, events);
    const to = Math.atan2(w.me.y - l.y, w.me.x - l.x);
    const off = Math.abs(turnTo(0, to - l.dir, Math.PI));
    if (l.t > 0.3 && !w.me.up && gap(l, w.me) < bolt.block && off < (bolt.half * Math.PI) / 180) {
      l.blocked += 1;
      setMode(l, l.blocked >= bolt.times ? 'yield' : 'skid');
      events.push({ type: 'blocked' });
      return;
    }
    if (follow(l, w, l.goal!, bolt.speed, dt, events)) {
      l.goal = boltGoal(l, w);
      l.path = null;
    }
    return;
  }
  if (l.mode === 'skid') {
    // 가던 쪽으로 미끄러진다
    const by = 150 * Math.max(0, 1 - l.t / bolt.skid) * dt;
    const next = { x: l.x + Math.cos(l.dir) * by, y: l.y + Math.sin(l.dir) * by };
    if (canStand(w.walk.def, next.x, next.y, w.walk.radius)) Object.assign(l, next);
    if (l.t < bolt.skid) return;
    l.goal = boltGoal(l, w);
    setMode(l, 'bolt');
    return;
  }
  if (l.mode === 'belly') {
    // 지도 끝에 누우면 화면이 잘린다. 버둥거리며 안쪽으로 조금 굴러온다
    l.x += (Math.min(870, Math.max(90, l.x)) - l.x) * Math.min(1, dt * 4);
    return;
  }
  if (l.mode === 'yield') {
    // 나를 보며 뒷걸음친다
    const a = Math.atan2(w.me.y - l.y, w.me.x - l.x);
    l.dir = a;
    const by = SPEED.yield * dt;
    const next = { x: l.x - Math.cos(a) * by, y: l.y - Math.sin(a) * by };
    l.moving = canStand(w.walk.def, next.x, next.y, w.walk.radius);
    if (l.moving) Object.assign(l, next);
    if (!l.moving || l.t > 1.1) lieDown(l, events);
  }
}
function lieDown(l: Lord, events: LordEvent[]) {
  setMode(l, 'belly');
  events.push({ type: 'belly' });
}
export const isDeep = (p: Point): boolean => p.y < DEEP_Y;
