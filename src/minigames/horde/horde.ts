/**
 * 무리 싸움(M9-97)의 상태와 한 대: 나·펫·날아간 졸개·터짐이 모두 `smite` 하나로 때린다.
 * 그래야 이어진 수와 멈칫과 소리가 한 군데서 셈해진다. 시각은 ms, 길이는 px. 숫자는 손으로 정한 목표(jobs/horde.md §2)
 */
import type { DenId } from '../../core/abyssDens';
import type { Rng } from '../../core/rng';
import type { SoulEvent } from '../../core/souls';
import type { LandTrait } from '../../data/schema';
import type { Point } from '../../world/walk';
import type { DuelBodyEvent } from '../../core/duelBody';
import type { Ate } from '../eat/ate';
import type { SoulArm } from '../soul/wield';
import type { SoulYard } from '../soul/yard';
import type { Silver, SilverEvent } from './silver';
import { ARMS, type Arm } from './arms';
import type { BearDo } from './bear';
import type { CaveTell } from './cave';
import type { SmeltTell } from './smelt';
import { launch as ballOf, type Bowl } from './bowl';
import { mulOf, PLAIN, type Gifts } from './gifts';
import type { Floe } from './ice';
import { isMisty, onFell, vanish } from './lands';

export type Kind =
  | 'wrig'
  | 'dart'
  | 'shell'
  | 'spit'
  | 'drum'
  | 'pop'
  | 'gold'
  | 'tote'
  /** 얼음에서만: 배밀이와 쿵이 */
  | 'belly'
  | 'thud'
  /** 뒷마당에서만: 짚을 훔치는 너구리 */
  | 'coon'
  | 'boss';
export type Mode =
  | 'come'
  | 'ring'
  /** 차례를 받아 다가가는 중 */
  | 'go'
  | 'wind'
  | 'act'
  | 'fly'
  | 'spin'
  | 'stun'
  /** 가볍게 맞아 벌렁 누웠다. 곧 납작해지지만 그 전에는 날릴 수 있다 */
  | 'down'
  | 'fuse'
  | 'flat'
  | 'tied'
  /** 강아지에게 몰리는 중 */
  | 'herd'
  /** 구덩이·달 자국·떠오름: 꼼짝 못 하지만 때릴 수 있다 */
  | 'held'
  /** 벌에 쏘여 뛰어다닌다 */
  | 'amok'
  /** 어둠 속에서 저희끼리 때린다 */
  | 'dark'
  /** 얼음판으로 튀어 오르거나 건너뛰는 중 */
  | 'hop';

export const KINDS: Record<
  Kind,
  { hp: number; speed: number; wind: number; r: number; ring: readonly [number, number] }
> = {
  wrig: { hp: 1, speed: 80, wind: 500, r: 12, ring: [56, 112] },
  dart: { hp: 1, speed: 170, wind: 600, r: 11, ring: [120, 170] },
  shell: { hp: 3, speed: 60, wind: 650, r: 14, ring: [62, 112] },
  spit: { hp: 2, speed: 40, wind: 800, r: 12, ring: [130, 180] },
  drum: { hp: 3, speed: 70, wind: 0, r: 13, ring: [170, 230] },
  pop: { hp: 1, speed: 50, wind: 0, r: 12, ring: [62, 112] },
  gold: { hp: 2, speed: 190, wind: 0, r: 13, ring: [180, 240] },
  tote: { hp: 8, speed: 45, wind: 700, r: 20, ring: [70, 118] },
  belly: { hp: 2, speed: 70, wind: 900, r: 14, ring: [80, 130] },
  thud: { hp: 5, speed: 45, wind: 1000, r: 19, ring: [70, 118] },
  coon: { hp: 2, speed: 90, wind: 500, r: 13, ring: [60, 110] },
  boss: { hp: 60, speed: 45, wind: 900, r: 46, ring: [0, 0] },
};
/** 방의 크기와 둘레 벽, 졸개가 나오는 구멍 넷 */
export const ROOM = { w: 560, h: 520, wall: 20 } as const;
export const HOLES: readonly Point[] = [
  { x: 280, y: 26 },
  { x: 534, y: 260 },
  { x: 280, y: 494 },
  { x: 26, y: 260 },
];
/** 아래로 가는 구멍 */
export const EXIT = { x: 280, y: 110, r: 34, away: 62 } as const;
export const CHAIN_MS = 900;
/** 이만큼 이으면 글자가 뜬다 */
export const CHEERS = [5, 10, 20, 30] as const;
export const POP = { fuse: 900, again: 450, r: 80, hurt: 12, boss: 8 } as const;
const DOWN_MS = 1300;
export const FLAT_MS = 350;
const SAFE_MS = 600;
export const BOSS = { ball: 4, flips: 3, flipMs: 3000, grace: 2500 } as const;

export type Power = 'bolt' | 'shoulder' | 'ember' | 'echo' | 'fist' | 'sling';
export type Body = 'big' | 'twin' | 'fire';
export type BossAct = 'slam' | 'spin' | 'butt' | 'sweep' | 'leap' | 'fan' | 'rain' | 'call';

export interface Mob {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  dir: number;
  hp: number;
  mode: Mode;
  /** 지금 하는 짓이 끝나는 때 */
  until: number;
  /** 둘러선 자리: 나에게서의 각과 거리, 자리를 옮길 때 */
  slot: number;
  far: number;
  shift: number;
  ball: Bowl | null;
  /** 타는 동안(끝나는 때)과 다음에 델 때 */
  fire: number;
  fireTick: number;
  /** 뻥버섯이 터질 때. 0이면 아직 */
  fuse: number;
  /** 다음에 덤빌 수 있는 때 */
  rest: number;
  /** 덤빌 자리와 쪽. 예고를 시작할 때 굳는다 */
  aim: { x: number; y: number; dir: number };
  moving: boolean;
  /** 맞아서 밀리는 빠르기 */
  kx: number;
  ky: number;
  hitAt: number;
  /** 나를 때려서 붉게 빛나는 동안 */
  glow: number;
  /** 어느 이어짐에서 이미 셌나 */
  counted: number;
  trod: number;
  /** 쓰러진 채 한 번 돌았다: 다음에는 눕는다 */
  spun: boolean;
  /** 튀어 오른 때(발 구르기) */
  hopAt: number;
  /** 보스가 하는 짓과 잇달아 졸개에 맞은 수 */
  act: BossAct | null;
  last: BossAct | null;
  balls: number;
  ballAt: number;
  flipped: number;
  bounces: number;
  /** 내가 터뜨리는 것(터지는 불꽃): 나는 안 다친다 */
  mine: boolean;
  /** 이때까지 공중에 떠 있다(하늘 고래) */
  aloft: number;
  /** 안 밀리고 안 날아간다: 귀퉁이의 북, 버섯밭의 뻥버섯 */
  rooted: boolean;
  /** 북 치는 방에서 다시 일어선 수 */
  ups: number;
  /** 땅의 짓(lands.ts): 한 번 흐려질 수 있다, 흐려진 때, 갈라져 나온 반쪽 */
  misty: boolean;
  hazeAt: number;
  half: boolean;
}

export interface Me {
  x: number;
  y: number;
  dir: number;
  hp: number;
  moving: boolean;
  running: boolean;
  /** 마지막으로 휘두른 것. n: 몇째 가볍게(세게는 0) */
  swing: { at: number; dir: number; n: number; reach: number } | null;
  combo: number;
  comboUntil: number;
  ready: number;
  /** 눌러 둔 공격(멈칫·쉼 동안에도 잃지 않게) */
  wants: number;
  charge: number | null;
  /** far: 얼음 위에서 구르면 더 멀리 */
  dash: { at: number; dir: number; hit: Set<number>; far: number } | null;
  dashReady: number;
  dashWants: number;
  safe: number;
  stones: number;
  stonesAt: number;
  body: Body | null;
  /** 진화한 몸: 닿기 64, 셋째 700 */
  grown: boolean;
  /** 굴에서 고른 힘이 쓰는 것(M9-101): 남은 안개, 한 번이라도 다쳤나, 일어섰나, 불타는 동안 */
  ward: number;
  hurtYet: boolean;
  risen: boolean;
  blazing: number;
  /** 구른 뒤 첫 한 대와, 아슬하게 피한 다음 한 대가 세지는 동안 */
  fresh: number;
  ripe: number;
  /** 더 품은 구르기와 다시 차는 때 */
  spare: number;
  spareAt: number;
  wellAt: number;
  /** 업둥이의 등딱지를 탔다. hit: 또 부딪힐 수 있는 때 */
  ride: { until: number; dir: number; hit: Map<number, number> } | null;
}
export interface Shot {
  kind: 'stone' | 'spit' | 'arrow';
  x: number;
  y: number;
  vx: number;
  vy: number;
  until: number;
  /** 튕길 수 있는 횟수와 이미 맞힌 것 */
  skips: number;
  hit: Set<number>;
  by: number;
  /** 화살: 몇째 치기인가(꾹은 0)와 반 폭, 되돌아온 것인가 */
  n?: number;
  wide?: number;
  back?: boolean;
  /** 보스가 쏜 것의 피해와 그림 */
  hurt?: number;
  look?: string;
}
export interface Fire {
  x: number;
  y: number;
  r: number;
  until: number;
  tick: number;
}
/** 실로 묶인 공(꼬마 거미) */
export interface Clump {
  x: number;
  y: number;
  ids: number[];
  vx: number;
  vy: number;
  rolling: number;
  until: number;
  hit: Set<number>;
}
/** 때려서 고르는 것: 힘의 돌, 버섯 */
export interface Prop {
  id: string;
  x: number;
  y: number;
  r: number;
}
export type PetId =
  | 'pup'
  | 'goat'
  | 'hog'
  | 'spider'
  | 'imugi'
  | 'tiger'
  | 'pony'
  | 'badger'
  | 'bee'
  | 'fox'
  | 'crow'
  | 'weasel'
  | 'phoenix'
  | 'rabbit'
  | 'whale'
  | 'steed'
  | 'dragon';
export interface HordePet {
  id: PetId;
  x: number;
  y: number;
  face: number;
  moving: boolean;
  ready: number;
  /** 재주의 세기, 다시 차는 시간(ms), 몇 번 자랐나 */
  k: number;
  cool: number;
  form: number;
  /** 부리는 중인 재주: 시작한 때, 그 재주가 쓰는 값들 */
  run: { at: number; dir: number; x: number; y: number; n: number; ids: Set<number> } | null;
}
/** 바닥에 남는 큰 재주의 자리: 구덩이·불 고리·어둠·달 자국·숨결 */
export interface Zone {
  kind: 'pit' | 'cage' | 'dark' | 'moon' | 'sky' | 'breath';
  x: number;
  y: number;
  r: number;
  dir: number;
  from: number;
  until: number;
  /** 여기 걸린 것과 부른 펫의 세기 */
  ids: Set<number>;
  k: number;
}
/** 보스가 쏟아 내는 것: 원이 다 차면 떨어진다 */
export interface Drop {
  x: number;
  y: number;
  r: number;
  from: number;
  at: number;
  hurt: number;
}
/** 다섯 층의 보스 */
export interface Chief {
  id: string;
  name: string;
  emoji: string;
  acts: readonly BossAct[];
  /** 앞이 단단하다: 가벼운 치기가 앞에서 튕긴다 */
  hard: boolean;
  /** 체력(가볍게 한 대가 1) */
  hp: number;
  /** 덮치기를 몇 번 잇달아 하나 */
  leaps: number;
  /** 부채로 쏘는 것의 그림 */
  shot: string;
}
/** 굴려서 구멍을 막는 바위. plug: 막은 구멍 */
export interface Rock extends Point {
  vx: number;
  vy: number;
  turned: number;
  plug: number | null;
}
/** 무너지는 방의 바닥 한 판 */
export interface Tile {
  x: number;
  y: number;
  cracks: number;
  /** 흔들리다 꺼질 때. 0이면 아직 */
  fallAt: number;
  gone: boolean;
}
/** 할 일이 다른 방(M9-101 나). 규칙은 dens.ts */
export interface Den {
  id: DenId;
  /** 남은 할 일의 수와 다 했는지 */
  left: number;
  done: boolean;
  /** 졸개가 나오는 자리와 사이(ms), 늘 채워 두는 수(0이면 정해진 만큼만) */
  gates: readonly Point[];
  every: number;
  most: number;
  mouths: (Point & { open: boolean })[];
  rocks: Rock[];
  tiles: Tile[];
  /** 첫째는 처음부터 켜진 화톳불 */
  torches: (Point & { lit: boolean; warm: number })[];
  /** 내 손의 불이 꺼지는 때 */
  flame: number;
  homes: Map<number, Point>;
  /** 잡은 금딱지 */
  got: Set<number>;
  /** 가장자리로 밀거나 구멍 위에 선 시간 */
  lean: number;
  fell: boolean;
  falls: (Point & { at: number; kind: Kind })[];
}
export type HordeEvent =
  | {
      type: 'den';
      what:
        'kick' | 'plug' | 'fall' | 'crack' | 'shake' | 'gone' | 'light' | 'gold' | 'beat' | 'free';
      x: number;
      y: number;
    }
  | { type: 'swing'; n: number; x: number; y: number; dir: number; reach: number; twin: boolean }
  /** 휘두른 것에 맞은 수. launched면 날렸다 */
  | { type: 'cut'; n: number; x: number; y: number; launched: boolean; heavy: boolean }
  | { type: 'hit'; x: number; y: number; dir: number }
  | { type: 'fly'; x: number; y: number; n: number; link: boolean }
  | { type: 'cheer'; n: number }
  | { type: 'wall'; x: number; y: number; dir: number }
  | { type: 'pop'; x: number; y: number; nth: number }
  | { type: 'hurt'; x: number; y: number; by: number }
  | { type: 'tink'; x: number; y: number }
  | { type: 'dash' | 'stone' | 'dead' | 'clear' | 'echo' | 'step' | 'spit' }
  | { type: 'bolt'; from: Point; to: Point }
  | { type: 'raise'; x: number; y: number }
  | { type: 'prop'; id: string }
  | { type: 'trick'; id: PetId; what: 'go' | 'hit' | 'end'; x: number; y: number; dir: number }
  | { type: 'warn'; kind: Kind; x: number; y: number }
  | { type: 'flame'; x: number; y: number; dir: number }
  /** 고른 힘이 터졌다 */
  | { type: 'gift'; what: 'ward' | 'mist' | 'rise' | 'ripe'; x: number; y: number }
  | { type: 'drop'; x: number; y: number; r: number }
  /** 땅의 짓과 업둥이 */
  | { type: 'haze'; from: Point; to: Point }
  | { type: 'split' | 'spill' | 'ride' | 'bump'; x: number; y: number }
  /** 얼음 위의 싸움(ice.ts): 풍덩(이어진 수), 판이 기움, 판끼리 부딪힘 */
  | { type: 'plop'; x: number; y: number; n: number }
  | { type: 'tilt' | 'clash'; x: number; y: number; dir: number }
  | { type: 'crackle' | 'swell' | 'sunk' | 'saved' | 'rise' | 'stomp'; x: number; y: number }
  | { type: 'soul'; e: SoulEvent }
  | SilverEvent
  | { type: 'body'; e: DuelBodyEvent }
  | { type: 'straw' | 'swap' | 'stolen' | 'break'; x: number; y: number }
  | { type: 'smelt'; what: SmeltTell; x: number; y: number; n: number }
  | { type: 'cave'; what: CaveTell; x: number; y: number; n: number }
  | { type: 'bear'; what: BearDo | 'snag' | 'miss'; x: number; y: number }
  | {
      type: 'boss';
      what: 'flip' | BossAct | 'land' | 'bounce' | 'dead' | 'hit';
      x: number;
      y: number;
    };

export interface Horde {
  mobs: Mob[];
  queue: Kind[];
  /** 방에 셋 밑으로 남아 겁먹었다 */
  cowed: boolean;
  /** 방을 비웠다. 날아오던 것에 뒤늦게 맞지 않는다 */
  done: boolean;
  /** 이만큼 아래로 줄면 다음 것이 들어온다 */
  waves: { when: number; kinds: Kind[] }[];
  /** 지금 덤비는 번호. 넷까지 */
  turns: Set<number>;
  turnAt: number;
  shots: Shot[];
  pools: Fire[];
  clump: Clump | null;
  /** 이무기의 물길 */
  wave: { x: number; dir: number } | null;
  me: Me;
  pets: HordePet[];
  props: Prop[];
  powers: Set<Power>;
  chain: { n: number; until: number; best: number; id: number };
  /** 뒤따르는 일: 메아리, 어깨에 스친 줄, 엉성한 나의 칼 */
  later: { at: number; run: () => void }[];
  trail: { t: number; x: number; y: number; dir: number; moving: boolean }[];
  /** 북재비가 일으킬 꼬물이가 쓰러진 자리 */
  fallen: Point[];
  room: 0 | 1 | 2 | 3;
  /** 보스가 있는 방 */
  chief: Chief | null;
  den: Den | null;
  /** 얼음 위의 싸움(M9-61). 없으면 보통 방 */
  floe: Floe | null;
  /** 손에 든 넋 무기(M9-104·105). 없으면 보통 무기 */
  soul: SoulArm | null;
  /** 진화한 칼의 초승달(M9-89) */
  silver: Silver | null;
  /** 먹고 바뀐 몸(M9-107). 없으면 여느 몸 */
  ate: Ate | null;
  /** 넋 무기의 뒷마당과 빈터(M9-104) */
  yard: SoulYard | null;
  /** 내가 보스를 쳤을 때 더 할 일. 곰만 쓴다(여기서 bear.ts를 부르면 불러오는 차례가 꼬인다) */
  nudge: ((m: Mob, dir: number | null, heavy: boolean) => void) | null;
  /** 굴(M9-101)에서 온 것: 무기, 고른 힘, 내 한 대의 크기, 맞을 때의 배율, 한꺼번에 덤비는 수 */
  arm: Arm;
  gifts: Gifts;
  might: number;
  hurt: number;
  seats: { near: number; far: number };
  /** 펫이 스스로도 재주를 쓴다 */
  auto: boolean;
  autoAt: number;
  zones: Zone[];
  /** 땅의 짓, 바닥의 얼음, 탈 수 있는 등딱지 */
  land: ReadonlySet<LandTrait>;
  ice: (Point & { r: number; from: number; until: number })[];
  rides: (Point & { until: number })[];
  drops: Drop[];
  cap: number;
  t: number;
  nextId: number;
  spawnAt: number;
  raiseAt: number;
  downed: number;
  flown: number;
  pops: { n: number; at: number };
  over: 'won' | 'lost' | null;
  /** 덤비지 않고 둘러서기만(시험·맛보기) */
  tame: boolean;
  events: HordeEvent[];
  grid: Map<number, Mob[]>;
}

export const TAU = Math.PI * 2;
/** 두 각의 차이(0~π) */
export function apart(a: number, b: number): number {
  const d = Math.abs(a - b) % TAU;
  return d > Math.PI ? TAU - d : d;
}
export const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const toward = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
export const clampX = (x: number, r: number) =>
  Math.min(ROOM.w - ROOM.wall - r, Math.max(ROOM.wall + r, x));
export const clampY = (y: number, r: number) =>
  Math.min(ROOM.h - ROOM.wall - r, Math.max(ROOM.wall + r, y));

export const startMe = (): Me => ({
  x: 280,
  y: 290,
  dir: -Math.PI / 2,
  hp: 100,
  moving: false,
  running: false,
  swing: null,
  combo: 0,
  comboUntil: 0,
  ready: 0,
  wants: -1e9,
  charge: null,
  dash: null,
  dashReady: 0,
  dashWants: -1e9,
  safe: 0,
  stones: 3,
  stonesAt: 0,
  body: null,
  grown: false,
  ward: 0,
  hurtYet: false,
  risen: false,
  blazing: 0,
  fresh: 0,
  ripe: 0,
  spare: 0,
  spareAt: 0,
  wellAt: 3000,
  ride: null,
});

export function emptyHorde(): Horde {
  return {
    mobs: [],
    queue: [],
    cowed: false,
    done: false,
    waves: [],
    turns: new Set(),
    turnAt: 1400,
    shots: [],
    pools: [],
    clump: null,
    wave: null,
    me: startMe(),
    pets: [],
    props: [],
    powers: new Set(),
    chain: { n: 0, until: 0, best: 0, id: 1 },
    later: [],
    trail: [],
    fallen: [],
    room: 0,
    chief: null,
    den: null,
    floe: null,
    soul: null,
    silver: null,
    ate: null,
    yard: null,
    nudge: null,
    arm: ARMS.sword,
    gifts: PLAIN,
    might: 1,
    hurt: 1,
    seats: { near: 3, far: 1 },
    auto: false,
    autoAt: 0,
    zones: [],
    land: new Set(),
    ice: [],
    rides: [],
    drops: [],
    cap: 36,
    t: 0,
    nextId: 1,
    spawnAt: 0,
    raiseAt: 0,
    downed: 0,
    flown: 0,
    pops: { n: 0, at: -1e9 },
    over: null,
    tame: false,
    events: [],
    grid: new Map(),
  };
}

export function addMob(h: Horde, kind: Kind, at: Point, rng: Pick<Rng, 'next'>): Mob {
  const [near, wide] = KINDS[kind].ring;
  const m: Mob = {
    id: h.nextId++,
    kind,
    x: at.x,
    y: at.y,
    dir: toward(at, h.me),
    hp: KINDS[kind].hp,
    mode: 'come',
    until: 0,
    slot: toward(h.me, at),
    far: near + rng.next() * (wide - near),
    shift: h.t + 800 * rng.next(),
    ball: null,
    fire: 0,
    fireTick: 0,
    fuse: 0,
    rest: h.t + rng.next() * 900,
    aim: { x: 0, y: 0, dir: 0 },
    moving: false,
    kx: 0,
    ky: 0,
    hitAt: -1e9,
    glow: 0,
    counted: 0,
    trod: 0,
    spun: false,
    hopAt: -1e9,
    act: null,
    last: null,
    balls: 0,
    ballAt: -1e9,
    flipped: 0,
    bounces: 0,
    mine: false,
    aloft: 0,
    rooted: false,
    ups: 0,
    misty: isMisty(h, kind),
    hazeAt: -1e9,
    half: false,
  };
  h.mobs.push(m);
  return m;
}

// ── 가까운 것 찾기: 80px 칸 ────────────────────────────

const CELL = 80;
const keyOf = (cx: number, cy: number) => cy * 64 + cx;
export function fillGrid(h: Horde): void {
  h.grid.clear();
  for (const m of h.mobs) {
    const key = keyOf(Math.floor(m.x / CELL) + 1, Math.floor(m.y / CELL) + 1);
    const cell = h.grid.get(key);
    if (cell) cell.push(m);
    else h.grid.set(key, [m]);
  }
}
/** 그 점에서 r 안에 몸이 닿는 것. 한 걸음 동안 움직인 만큼은 덤으로 본다 */
export function near(h: Horde, p: Point, r: number): Mob[] {
  const out: Mob[] = [];
  const wide = r + KINDS.boss.r + 14;
  const [x0, x1] = [Math.floor((p.x - wide) / CELL) + 1, Math.floor((p.x + wide) / CELL) + 1];
  const [y0, y1] = [Math.floor((p.y - wide) / CELL) + 1, Math.floor((p.y + wide) / CELL) + 1];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      for (const m of h.grid.get(keyOf(x, y)) ?? [])
        if (gap(m, p) <= r + KINDS[m.kind].r * (m.kind === 'boss' ? 1 : 0.5)) out.push(m);
  return out;
}

/** 땅에 서서 맞을 수 있는가 */
export const standing = (m: Mob) => m.mode !== 'flat' && m.mode !== 'down' && m.mode !== 'fly';

// ── 한 대 ────────────────────────────────────────────

export interface Launch {
  dir: (m: Mob) => number;
  speed: number;
}
export interface Blow {
  by: 'me' | 'ball' | 'pop' | 'pet' | 'fire';
  /** 앞을 막는 것(등딱지·보스)이 어디서 온 것인지 본다 */
  from?: Point;
  /** 가볍게: 앞에서는 막힌다 */
  light?: boolean;
  /** 날아온 몸이 넘겨준 것 */
  ball?: Bowl;
  /** 이 한 대의 배율. 펫이면 그 펫의 세기 */
  k?: number;
}

const FRONT = Math.PI / 3;
/** 막을 정신이 없다 */
const DAZED: ReadonlySet<Mode> = new Set(['spin', 'stun', 'herd', 'held', 'amok', 'dark']);
/** 이미 붙들렸거나 날아가는 것은 흐려져 빠져나가지 못한다 */
const CAUGHT: ReadonlySet<Mode> = new Set(['fly', 'tied', 'held', 'amok', 'dark', 'herd']);
/** 앞에서 온 가벼운 것을 막나 */
function guards(h: Horde, m: Mob, o: Blow): boolean {
  if (!o.light || !o.from || DAZED.has(m.mode)) return false;
  if (m.kind === 'boss') {
    if (h.chief?.hard === false || m.flipped > h.t || (m.act === 'butt' && m.mode === 'act'))
      return false;
  } else if (m.kind !== 'shell') return false;
  // 셋 밑으로 남으면 겁먹어 못 막는다: 끝에 등딱지만 쫓아다니며 '팅'거리지 않게
  else if (h.cowed) return false;
  return apart(toward(m, o.from), m.dir) <= FRONT;
}

/** 그 한 대의 크기. 펫은 제 세기로, 나머지는 내 힘으로 친다 */
export function weigh(h: Horde, m: Mob, blows: number, o: Blow): number {
  const k = o.k ?? 1;
  if (o.by === 'pet') return blows * k;
  return blows * k * h.might * (o.by === 'me' ? mulOf(h, m, KINDS[m.kind].hp) : 1);
}

/** 때린다. 맞은 수를 돌려준다. launch가 있으면 날린다 */
export function smite(
  h: Horde,
  ids: readonly number[],
  blows: number,
  launch: Launch | null,
  o: Blow = { by: 'me' },
): number {
  let n = 0;
  for (const id of ids) {
    const m = h.mobs.find((q) => q.id === id);
    if (!m || m.mode === 'flat' || (m.mode === 'down' && !launch)) continue;
    if (guards(h, m, o)) {
      h.events.push({ type: 'tink', x: m.x, y: m.y });
      continue;
    }
    n++;
    if (m.kind === 'boss') {
      m.hitAt = h.t;
      hitBoss(h, m, blows, o);
      if (o.by === 'me') h.nudge?.(m, launch?.dir(m) ?? null, blows > 1);
      continue;
    }
    // 귀퉁이의 북은 누가 치든 네 대다
    if (m.rooted && m.kind === 'drum') {
      if (h.t - m.hitAt < 140 && h.t > m.hitAt) continue;
      m.hitAt = h.t;
      h.events.push({ type: 'den', what: 'beat', x: m.x, y: m.y });
      if (--m.hp <= 0) fell(h, m, 'flat', FLAT_MS);
      continue;
    }
    m.hitAt = h.t;
    // 흐릿한 것은 가볍게는 못 맞힌다
    if (m.misty && !launch && o.by === 'me' && !CAUGHT.has(m.mode)) {
      vanish(h, m);
      continue;
    }
    if (m.mode !== 'down') m.hp -= weigh(h, m, blows, o);
    h.turns.delete(m.id);
    if (o.by !== 'ball' || !launch)
      h.events.push({ type: 'hit', x: m.x, y: m.y, dir: o.from ? toward(o.from, m) : m.dir });
    if (m.kind === 'pop' && m.fuse === 0) {
      m.fuse = h.t + (o.by === 'pop' ? POP.again : POP.fuse);
      if (m.rooted) link(h, m, o.by === 'pop');
    }
    if (m.rooted) continue;
    // 업둥이는 무거워 밀리기만 하다가 넘어진다
    if (m.kind === 'tote' && m.mode !== 'tied') {
      if (m.hp <= 0) fell(h, m, 'flat', 0);
      else if (launch) {
        const dir = launch.dir(m);
        [m.kx, m.ky] = [Math.cos(dir) * 210, Math.sin(dir) * 210];
        m.mode = 'stun';
        m.until = h.t + 420;
      }
      continue;
    }
    // 쿵이는 때려서는 꿈쩍도 안 한다: 판을 엎거나 남을 날려 맞힌다
    if (m.kind === 'thud' && launch && o.by === 'me' && blows <= 1 && m.hp > 0) {
      h.events.push({ type: 'tink', x: m.x, y: m.y });
      m.mode = 'stun';
      m.until = h.t + 260;
    } else if (launch) fling(h, m, launch.dir(m), launch.speed, o.ball);
    else if (m.mode === 'fly' || m.mode === 'tied') continue;
    else if (m.hp > 0 && (m.mode === 'held' || m.mode === 'amok' || m.mode === 'dark')) continue;
    else if (m.kind === 'pop') m.mode = 'fuse';
    else if (m.hp <= 0) fell(h, m, 'down', DOWN_MS);
    else {
      m.mode = 'stun';
      m.until = h.t + 260;
    }
  }
  return n;
}

/** 날린다 */
export function fling(h: Horde, m: Mob, dir: number, speed: number, passed?: Bowl): void {
  const linked = passed !== undefined;
  m.ball = passed ?? ballOf(dir, speed * (h.powers.has('fist') ? h.gifts.far : 1));
  m.ball.hit.add(m.id);
  m.mode = 'fly';
  m.kx = m.ky = m.aloft = 0;
  link(h, m, linked);
}
/** 이어진 수에 하나 더 */
export function link(h: Horde, m: Mob, linked: boolean): void {
  const c = h.chain;
  if (h.t > c.until) Object.assign(c, { n: 0, id: c.id + 1 });
  c.until = h.t + CHAIN_MS;
  if (m.counted === c.id) return;
  m.counted = c.id;
  c.n++;
  h.flown++;
  c.best = Math.max(c.best, c.n);
  h.events.push({ type: 'fly', x: m.x, y: m.y, n: c.n, link: linked });
  if ((CHEERS as readonly number[]).includes(c.n)) h.events.push({ type: 'cheer', n: c.n });
}

/** 북 치는 방: 남은 북이 많을수록 쓰러진 것이 다시 일어선다 */
function drummedUp(h: Horde, m: Mob): boolean {
  if (h.den?.id !== 'drums' || h.den.done || m.rooted) return false;
  if ((m.id * 7 + m.ups * 3) % 4 >= h.den.left) return false;
  m.ups++;
  m.hp = KINDS[m.kind].hp;
  m.mode = 'stun';
  m.until = h.t + 450;
  m.ball = null;
  h.turns.delete(m.id);
  h.events.push({ type: 'raise', x: m.x, y: m.y });
  return true;
}
/** 벌렁 눕거나 납작해진다 */
export function fell(h: Horde, m: Mob, mode: 'down' | 'flat', ms: number): void {
  if (mode === 'flat' && drummedUp(h, m)) return;
  if (mode === 'flat' && m.mode !== 'flat') {
    h.downed++;
    if (m.kind === 'wrig' && !m.half) h.fallen.push({ x: m.x, y: m.y });
    if (h.fallen.length > 8) h.fallen.shift();
    onFell(h, m);
  }
  h.turns.delete(m.id);
  m.mode = mode;
  m.until = h.t + ms;
  m.ball = null;
}

function hitBoss(h: Horde, m: Mob, blows: number, o: Blow): void {
  const flipped = m.flipped > h.t;
  const raw = o.by === 'ball' ? BOSS.ball : o.by === 'pop' ? POP.boss : blows;
  m.hp -= weigh(h, m, raw, o) * (flipped ? 2 : 1);
  h.events.push({ type: 'boss', what: 'hit', x: m.x, y: m.y });
  if (m.hp <= 0) {
    if (h.over) return;
    h.over = 'won';
    m.mode = 'down';
    m.until = h.t + 1e9;
    h.turns.clear();
    h.events.push({ type: 'boss', what: 'dead', x: m.x, y: m.y });
    return;
  }
  if (o.by !== 'ball' || flipped || h.t < m.flipped + BOSS.grace) return;
  m.balls = h.t - m.ballAt < 3000 ? m.balls + 1 : 1;
  m.ballAt = h.t;
  if (m.balls < BOSS.flips) return;
  m.balls = 0;
  m.flipped = h.t + BOSS.flipMs;
  m.mode = 'ring';
  m.act = null;
  m.until = m.flipped + 400;
  h.events.push({ type: 'boss', what: 'flip', x: m.x, y: m.y });
}

/** 내가 맞는다. 때린 놈은 0.5초 붉게 빛난다 */
export function hurtMe(h: Horde, amount: number, by: Mob | null, at: Point): void {
  const { me, gifts } = h;
  if (h.over || h.done || me.ride) return;
  if (me.dash) {
    // 아슬하게 굴러 넘었다: 다음 한 대가 세진다
    if (gifts.counter > 0 && me.ripe < h.t) {
      h.events.push({ type: 'gift', what: 'ripe', x: me.x, y: me.y });
      me.ripe = h.t + 2500;
    }
    return;
  }
  if (h.t < me.safe) return;
  me.safe = h.t + SAFE_MS;
  if (by) by.glow = h.t + 500;
  if (me.ward > 0) {
    me.ward--;
    h.events.push({ type: 'gift', what: gifts.mist ? 'mist' : 'ward', x: me.x, y: me.y });
    if (!gifts.mist) return;
    me.dashReady = 0;
    return scatter(h, me, 130, 2);
  }
  const braced = gifts.steady && me.charge !== null ? 0.5 : 1;
  me.hp = Math.max(0, me.hp - Math.min(gifts.cap, amount * h.hurt * gifts.soft * braced));
  me.hurtYet = true;
  h.events.push({ type: 'hurt', x: at.x, y: at.y, by: by?.id ?? -1 });
  if (me.hp > 0) return;
  if (gifts.endure > 0 && !me.risen) {
    me.risen = true;
    me.hp = gifts.endure * 100;
    me.safe = h.t + (gifts.blaze ? 3000 : 1200);
    me.blazing = gifts.blaze ? h.t + 8000 : 0;
    h.events.push({ type: 'gift', what: 'rise', x: me.x, y: me.y });
    return scatter(h, me, 150, 2);
  }
  h.over = 'lost';
  h.events.push({ type: 'dead' });
}
/** 그 점의 둘레를 모두 바깥으로 날린다 */
export function scatter(h: Horde, from: Point, r: number, blows: number): void {
  const at = { x: from.x, y: from.y };
  const ids = near(h, at, r).map((m) => m.id);
  smite(h, ids, blows, { dir: (m) => toward(at, m), speed: 560 }, { by: 'me', from: at });
}
/** 내 몸의 반지름: 커지면 맞는 데도 커진다 */
export const myR = (h: Horde) => 13 * (h.me.body === 'big' ? 1.6 : 1);

export function addFire(h: Horde, p: Point, r: number, ms: number): void {
  if (h.pools.length > 60) h.pools.shift();
  h.pools.push({ x: p.x, y: p.y, r, until: h.t + ms, tick: h.t + 80 });
}
