/**
 * 펫 내보내기(M9-70): 펫마다 단추 하나. 뛰쳐나가 재주를 터뜨리고, 적은 방금 나온 놈을 보고, 나는 등 뒤에서 때린다.
 * `duel.ts`에서는 타입만 가져온다(서로 물리지 않게). 적을 넘어뜨리거나 다치게 하는 일은 `PackHands`로 빌려 쓴다.
 * 여기서 '틈'(`opening`)은 적이 무너진 때다. `foe.phase === 'gap'`은 적이 숨을 고르는 때로 다른 것이다.
 * 숫자는 손으로 정한 시작값이다(docs/design/jobs/pack.md §2).
 */
import type { DuelEvent, DuelState, Spot } from './duel';
import { startBreath, stepBreath, type BreathPower, type BreathState } from './breath';
import { HOLD, startHold, type HoldPower } from './hold';
import type { PetRibbon } from './pets';

/** 강아지가 자란 모습(M9-71). 그림을 고르는 이름이다 */
export type Pup = 'pup' | 'friend' | 'guard' | 'sled';
export type OpenKind = 'turn' | 'slip' | 'fall' | 'bind';

export interface MateDef {
  id: string;
  name: string;
  emoji: string;
  sound: string;
  maxHp: number;
  bite: number;
  biteMs: number;
  /** 맞을 때 곱한다 */
  tough: number;
  /** 준비가 이보다 긴 공격은 스치기만 한다(ms) */
  keen: number;
  /** 적의 눈을 끄는 힘 */
  pull: number;
  pace: number;
  open: OpenKind;
  openMs: number;
  trickMs: number;
  trickHit: number;
  /** 뺀 뒤 다시 나가기까지 */
  backMs: number;
  size: number;
  glow: string | null;
  /** 숨은 빛깔과, 키운 방향의 목도리(그림) */
  coat?: string | null;
  ribbon?: PetRibbon | null;
  rank: number;
  pup?: Pup;
  /** 스칠 때마다 되문다: 한 입의 몇 배(M9-71) */
  snap?: number;
  /** 내가 노려지면 와서 대신 맞는다 */
  guard?: { ms: number; every: number };
  /** 스치고 지나가며 민다 */
  dash?: { push: number; every: number };
  /** 다 자란 전설(M9-70b): 저희끼리 합을 내고 잇는다. 기운이 차면 큰 재주를 쓴다 */
  grown?: boolean;
  /** 큰 재주의 피해와 그림 */
  burst?: { hit: number; look: 'quake' | 'cocoon' | 'flood' | 'claws' };
  /** 큰 재주가 시간을 멈춘다(M9-80b): 멈추는 시간, 기운이 다시 차는 시간. 기운은 때려서가 아니라 저절로 찬다 */
  hold?: HoldPower;
  /** 재주가 틈이 아니라 숨결이다(M9-80b): 차면 스스로 때를 골라 쏜다. `trickMs`가 다시 차는 시간 */
  breath?: BreathPower;
  /** 자란 횟수(그림). 4는 최종진화 */
  form?: number;
  /** 재주를 부릴 때 나에게 주는 것(M9-04의 새 힘과 재주·보석) */
  gifts?: MateGifts;
}
export interface MateGifts {
  /** 이어 때리기: 내 모아치기의 몇 배 */
  strike?: number;
  /** 신이 나서 내 공격이 이만큼 세진다 */
  fury?: number;
  /** 막아 주는 횟수 */
  shield?: number;
  /** 최대 체력의 몇 할을 채운다 */
  heal?: number;
}

export const PACK_MATES = {
  'pet.puppy': {
    id: 'pet.puppy',
    name: '강아지',
    emoji: '🐶',
    sound: '멍멍!',
    maxHp: 46,
    bite: 1,
    biteMs: 1600,
    tough: 1,
    keen: 620,
    pull: 1.3,
    pace: 1.15,
    open: 'turn',
    openMs: 2500,
    trickMs: 9000,
    trickHit: 4,
    backMs: 2500,
    size: 24,
    glow: null,
    rank: 0,
  },
  'pet.goat': {
    id: 'pet.goat',
    name: '염소',
    emoji: '🐐',
    sound: '매애!',
    maxHp: 46,
    bite: 4,
    biteMs: 2000,
    tough: 0.85,
    keen: 700,
    pull: 0.7,
    pace: 1,
    open: 'slip',
    openMs: 2000,
    trickMs: 6000,
    trickHit: 16,
    backMs: 2500,
    size: 28,
    glow: null,
    rank: 0,
  },
  'pet.charcoal_pig': {
    id: 'pet.charcoal_pig',
    name: '숯돼지',
    emoji: '🐖',
    sound: '꾸르릉!',
    maxHp: 184,
    bite: 12,
    biteMs: 1500,
    tough: 0.6,
    keen: Infinity,
    pull: 1.5,
    pace: 0.95,
    open: 'fall',
    openMs: 1800,
    trickMs: 8000,
    trickHit: 48,
    backMs: 2000,
    size: 34,
    glow: '#ff6b1a',
    rank: 3,
  },
} satisfies Record<string, MateDef>;

/** 다 자란 전설 넷(docs/design/jobs/max.md §2.1) */
export const MAX_MATES = [
  {
    id: 'pet.charcoal_pig',
    name: '가마돼지',
    emoji: '🐖',
    sound: '꾸르릉!',
    maxHp: 408,
    bite: 30,
    biteMs: 1500,
    tough: 0.6,
    keen: Infinity,
    pull: 1.5,
    pace: 0.95,
    open: 'fall',
    openMs: 1800,
    trickMs: 8000,
    trickHit: 119,
    backMs: 2000,
    size: 44,
    glow: '#ff6b1a',
    rank: 3,
    form: 2,
    grown: true,
    burst: { hit: 360, look: 'quake' },
  },
  {
    id: 'pet.tiny_spider',
    name: '베틀거미',
    emoji: '🕷️',
    sound: '사사삭!',
    maxHp: 289,
    bite: 19,
    biteMs: 1300,
    tough: 0.9,
    keen: 520,
    pull: 1,
    pace: 1.1,
    open: 'bind',
    openMs: 3000,
    trickMs: 9000,
    trickHit: 75,
    backMs: 2000,
    size: 40,
    glow: '#c9d6ff',
    rank: 3,
    form: 2,
    grown: true,
    burst: { hit: 225, look: 'cocoon' },
  },
  {
    id: 'pet.little_imugi',
    name: '구름 이무기',
    emoji: '🐍',
    sound: '쏴아!',
    maxHp: 340,
    bite: 26,
    biteMs: 1600,
    tough: 0.85,
    keen: 600,
    pull: 1.2,
    pace: 1.05,
    open: 'slip',
    openMs: 2000,
    trickMs: 9000,
    trickHit: 104,
    backMs: 2000,
    size: 44,
    glow: '#22b8cf',
    rank: 3,
    form: 2,
    grown: true,
    burst: { hit: 310, look: 'flood' },
  },
  {
    id: 'pet.white_cub',
    name: '산군',
    emoji: '🐯',
    sound: '어흥!',
    maxHp: 323,
    bite: 40,
    biteMs: 1700,
    tough: 0.9,
    keen: 500,
    pull: 0.8,
    pace: 1.25,
    open: 'turn',
    openMs: 2500,
    trickMs: 8000,
    trickHit: 159,
    backMs: 2000,
    size: 44,
    glow: '#ffe066',
    rank: 3,
    form: 2,
    grown: true,
    burst: { hit: 480, look: 'claws' },
  },
] as const satisfies readonly MateDef[];

/** 궁극진화한 달 토끼(docs/design/jobs/max.md §3.1) */
export const MOON_MATE: MateDef = {
  id: 'pet.moon_rabbit',
  name: '달을 찧는 토끼',
  emoji: '🐇',
  sound: '쿵더쿵!',
  maxHp: 3400,
  bite: 330,
  biteMs: 1100,
  tough: 0.9,
  keen: 460,
  pull: 1,
  pace: 1.2,
  open: 'bind',
  openMs: 3000,
  trickMs: 8000,
  trickHit: 1300,
  backMs: 2000,
  size: 48,
  glow: '#8ea2ff',
  rank: 4,
  form: 4,
  grown: true,
  hold: { ms: 8000, fillMs: 22000 },
};

/** 숨결 첫 판의 둘(docs/design/jobs/max.md §4.1): 두 번 자란 달 토끼와 세 번 자란 용 */
export const BREATH_MATES = [
  {
    id: 'pet.moon_rabbit',
    name: '달 토끼',
    emoji: '🐇',
    sound: '콩!',
    maxHp: 490,
    bite: 100,
    biteMs: 1100,
    tough: 0.9,
    keen: 460,
    pull: 1,
    pace: 1.2,
    open: 'bind',
    openMs: 3000,
    trickMs: 8000,
    trickHit: 300,
    backMs: 2000,
    size: 34,
    glow: '#8ea2ff',
    rank: 4,
    form: 2,
    grown: true,
  },
  {
    id: 'pet.baby_dragon',
    name: '새끼 용',
    emoji: '🐲',
    sound: '크르릉!',
    maxHp: 1850,
    bite: 250,
    biteMs: 1600,
    tough: 0.75,
    keen: 560,
    pull: 1.3,
    pace: 1,
    open: 'slip',
    openMs: 0,
    trickMs: 24000,
    trickHit: 0,
    backMs: 2000,
    size: 48,
    glow: '#20c997',
    rank: 4,
    form: 3,
    grown: true,
    breath: { hit: 2200, together: 2.5 },
  },
] as const satisfies readonly MateDef[];

/**
 * 1,000레벨의 둘: 최종진화한 토끼와 용. 토끼는 여기서 시간을 멈추지 않는다(숨결만 보려고).
 * 용의 숨결은 만렙을 상대로 짠 보스(`breathPlan.ts`)의 체력을 혼자 쏴도 3할 넘게 날린다(사용자, 2026-12-26).
 */
const { hold: _hold, ...MOON } = MOON_MATE;
export const TOP_MATES: readonly MateDef[] = [
  MOON,
  {
    ...BREATH_MATES[1],
    name: '하늘을 두른 용',
    maxHp: 3570,
    bite: 650,
    trickMs: 20000,
    form: 4,
    breath: { hit: 31000, together: 1.5, wide: true },
  },
];

/** 전설이 나가는 순간 약한 적이 얼어붙는 시간 */
export const AWE_MS = 800;
const CROUCH_MS = 60;
const RUN = 420;
/** 누르고 이 안에 닿는다(웅크림을 뺀 달리기, ms) */
const REACH_MS = 340;
/** 적의 반지름에 더해 서는 거리와, 그보다 이만큼 더 멀어도 문다 */
const STAND = 22;
const BITE_SLACK = 30;
const MOVE_AGAIN = 90;
/** 적에서 본 자리(도). 내가 있는 쪽이 0. 비어 있는 가장 작은 번호부터 */
const SLOTS = [180, 110, 250, 60, 300] as const;
const BACK_ARC = (100 * Math.PI) / 180;
const TURN_MS = 180;
const NOTICE = { light: 0.12, heavy: 0.3, stone: 0.05 } as const;
const NOTICE_REST = 400;
const NOTICE_FADE = 0.45;
export const NOTICE_WARN = 0.7;
const NOTICE_NEW = 0.5;
const ON_ME_MIN = 550;
const GRAZE = 0.35;
const OTHER_BITE = 1.5;
const HOME_FAST = 1.5;
const CALL_MS = 250;
export const WHIFF_MS = 900;
const LOST_MS = 800;
const SWEEP_EVERY = 4;
const SWEEP_HIT = 40;
const SWEEP_REACH = 64;
const TOPPLE_MS = 2000;
const TEAM: Record<OpenKind, number> = { turn: 2, fall: 2.2, slip: 2, bind: 2 };
const TEAM_WALL = 2.6;
const TEAM_LINK = 0.5;
const MAX_LINKS = 4;
const TEAM_BITE = 3;
const LIGHTS = 3;
const SLIDE = { trick: 110, team: 160, speed: 420, wallMs: 1000, hit: 10 } as const;
/** 스스로 재주를 쓰기 앞서 빛나는 시간과, 앞 틈 뒤에 적이 끝내야 하는 동작 */
export const GLOW_MS = 500;
const SELF_AFTER = 2;
/** 저희끼리(M9-70b): 틈이 열리고 합까지, 이어 쓰기까지, 스스로 잇는 겹 */
const AMONG = { teamMs: 300, linkMs: 550, layers: 4 } as const;
/** 큰 적은 틈이 짧고 밀리지 않는다 */
const BOSS_OPEN = 0.6;
/** 기운이 차는 만큼. 곁에 있으면 절반 */
const ZEAL = { bite: 0.015, team: 0.08, home: 0.5 } as const;
/** 한꺼번에!: 어두워진 뒤 하나씩 가로지르고, 이만큼 안에 다음 것을 누르면 이어진다 */
export const ALL = { darkMs: 200, everyMs: 350, crossMs: 200, tailMs: 450, linkMs: 1500 } as const;
export const ALL_MUL = [1, 1.25, 1.6, 2] as const;
const APART = 26;
const EDGE = 12;
/** 막아설 때 나에게서 적 쪽으로, 그리고 달려오는 시간 */
const GUARD = { off: 24, runMs: 200 } as const;
/** 스치고 지나가는 빠르기와, 들이댄 뒤 첫 번째까지 */
const DASH = { speed: 900, firstMs: 700, wallMs: 900 } as const;
/** 곁에 있을 때의 자리(나에게서) */
const HOME = [
  { x: -26, y: 14 },
  { x: 26, y: 14 },
  { x: 0, y: 30 },
  { x: -46, y: 26 },
  { x: 46, y: 26 },
] as const;
/** 다 자란 펫은 커서 나를 가리지 않게 조금 떨어져 둘러선다 */
const WIDE = 1.5;
const HOME_SPEED = 170;
/** 스스로 물러난 펫이 곁에서 숨을 고르는 시간과, 그동안 되찾는 체력 */
export const REST = { ms: 8000, to: 0.5 } as const;

export const sweepMove = (r: number) =>
  ({
    id: 'move.pack_sweep',
    kind: 'swipe',
    name: '휩쓸기',
    windup: 1000,
    recover: 700,
    radius: r + SWEEP_REACH,
    damage: 14,
  }) as const;
export const SWEEP_ID = 'move.pack_sweep';

export interface PackKit {
  mates: readonly {
    def: MateDef;
    hp: number;
    down: boolean;
    /** 처음의 기운 */
    zeal?: number;
    /** 재주가 처음 찰 때까지(ms) */
    wait?: number;
  }[];
  /** 용이 인정한 동료(M9-80b) */
  nod?: readonly number[];
  /** 적이 둘레를 휩쓰는가 */
  sweep: boolean;
  /** 조련 고렙의 재주: 쓰러질 한 대를 맞으면 체력 1로 살아서 물러난다 */
  retreat?: boolean;
  /** 큰 적: 틈이 0.6배이고 밀리지 않는다 */
  boss?: boolean;
  /** 약한 적: 전설이 나가면 잠깐 얼어붙는다(PET §3) */
  meek?: boolean;
  /** 이 펫이 나를 태우고 있다(M9-05 ③). 내리면 여느 펫과 같다 */
  riding?: number | null;
  /** 초전설이 함께 있으면 늘 켜진 힘 */
  boon?: { kind: 'revive' | 'regen' | 'wash'; value: number } | null;
}
export interface MateOrder {
  i: number;
  out: boolean;
  /** 내보내기가 아니라 큰 재주 */
  big?: true;
}

export interface Mate {
  def: MateDef;
  /** 곁 / 웅크림·달려감 / 자리를 지킴 / 돌아옴 / 쓰러짐 */
  mode: 'home' | 'rush' | 'stand' | 'back' | 'down';
  /** 나온 차례(클수록 나중). 곁에 있으면 0 */
  order: number;
  x: number;
  y: number;
  hp: number;
  /** 이 모습이 된 때 */
  from: number;
  /** 다시 나갈 수 있는 때 */
  readyAt: number;
  /** 재주가 찰 때까지 남은 ms. 0이면 찼다 */
  trickLeft: number;
  /** 스스로 쓰기 앞서 빛나는 끝. 아니면 null */
  glowUntil: number | null;
  /** 들이댔는데 적이 움직이는 중이라 재주를 미뤘다 */
  owed: boolean;
  biteAt: number;
  /** 자리를 잡은 때의 적의 자리와, SLOTS의 몇째 자리인가 */
  anchor: Spot;
  slot: number;
  /** 적이 멀어져 자리를 다시 찾아가는 중 */
  going: boolean;
  /** 스스로 물러나 숨을 고르는 중 */
  resting: boolean;
  /** 다시 막아설 수 있는 때와, 지금 막아서는 끝 */
  guardAt: number;
  guardUntil: number;
  /** 다시 스쳐 지나갈 수 있는 때와, 지금 달리는 길(hit: 적을 이미 지났다) */
  dashAt: number;
  dashing: { dx: number; dy: number; left: number; hit: boolean } | null;
  /** 큰 재주를 쓸 기운 0~1 */
  zeal: number;
  /** 이 싸움에 한 번이라도 나갔다 */
  went: boolean;
}

/** 한꺼번에!가 도는 중 */
export interface AllGo {
  /** 누른 차례와 지금까지 꽂은 수 */
  list: number[];
  hits: number;
  /** 다음 것이 출발할 때, 출발해서 꽂힐 때 */
  goAt: number;
  hitAt: number | null;
  /** 마지막으로 누른 때 */
  pressAt: number;
  sum: number;
}

export interface Opening {
  kind: OpenKind;
  from: number;
  until: number;
  /** 앞의 틈에서 몇 번 이었나 */
  links: number;
  /** 합을 이미 썼다 */
  used: boolean;
  lights: number;
  /** 벽에 박혔다 */
  wall: boolean;
  /** 연 펫(-1이면 제풀에) */
  by: number;
}

export interface Pack {
  mates: Mate[];
  /** 나를 태운 펫. 구르거나 그 펫을 내보내면 내린다. 없으면 -1 */
  riding: number;
  retreat: boolean;
  boss: boolean;
  all: AllGo | null;
  /** 숨결을 가진 펫이 있으면(M9-80b) */
  breath: BreathState | null;
  count: number;
  /** 전설 앞에서 얼어붙을 적인가. 한 번 얼면 꺼진다 */
  meek: boolean;
  /** 눈치 0~1, 마지막으로 때린 때, 지금 나를 노리는가 */
  notice: number;
  hitAt: number;
  onMe: boolean;
  /** 이번 동작이 노리는 것(-1 = 나) */
  target: number;
  /** 노리던 펫이 빠졌다: 그 빈자리 */
  whiff: Spot | null;
  /** 천천히 도는 적의 얼굴 쪽 */
  face: number;
  opening: Opening | null;
  /** 앞 틈이 끝난 뒤 적이 끝낸 동작 수 / 마지막 휩쓸기 뒤의 동작 수(끊긴 것도) */
  sinceOpen: number;
  sinceSweep: number;
  /** 이번 동작이 준비를 마치고 실제로 나갔는가 */
  acted: boolean;
  /** by: 민 펫 */
  slide: { dx: number; dy: number; left: number; by: number } | null;
  /** 던진 것은 조금 뒤에 닿는다 */
  due: { at: number; damage: number; windup: number } | null;
  /** 이번 돌진에서 이미 받았다 */
  rammed: boolean;
  lostUntil: number;
  tally: {
    team: number;
    links: number;
    clean: number;
    down: number;
    fled: number;
    /** 되물기·막기·밀기를 쓴 횟수(M9-71) */
    own: number;
    /** 한꺼번에!의 횟수와 한 번에 준 가장 큰 피해(M9-70b) */
    all: number;
    most: number;
    /** 돌려세운 불덩이(M9-80b) */
    turned: number;
    /** 숨결의 횟수와, 그 가운데 함께 쏜 것 */
    breaths: number;
    joint: number;
  };
}

/** duel.ts가 빌려주는 손 */
export interface PackHands {
  /** 적의 반지름 */
  r: number;
  arena: { left: number; right: number; top: number; bottom: number };
  /** 하던 것을 멈추고 주저앉힌다 */
  floor(ms: number): void;
  /** 노리는 것 쪽으로 다시 겨눈다 */
  reaim(): void;
  /** 체력만 깎고, 0이면 이긴다 */
  hurtFoe(amount: number): void;
  /** 적의 피해 배율 */
  mul: number;
  /** 지금 동작이 때리는 것인가 */
  attack: boolean;
  /** 펫이 재주를 부렸다. 나에게 주는 것이 있으면 준다 */
  give(gifts: MateGifts): void;
}

export type MateEvent =
  | { type: 'mateOut'; i: number }
  | { type: 'awe' }
  | { type: 'mateIn'; i: number; x: number; y: number }
  | { type: 'mateBack'; i: number; clean: boolean }
  | { type: 'mateBite'; i: number; x: number; y: number; amount: number }
  | { type: 'mateTrick'; i: number; x: number; y: number; amount: number }
  | { type: 'mateHurt'; i: number; x: number; y: number; amount: number; full: boolean }
  | { type: 'mateDown'; i: number }
  | { type: 'mateFlee'; i: number }
  | { type: 'opening'; kind: OpenKind; links: number; i: number }
  | { type: 'team'; links: number; x: number; y: number; amount: number; by?: number }
  | { type: 'zealFull'; i: number }
  | { type: 'allGo'; i: number }
  | { type: 'allHit'; i: number; n: number; x: number; y: number }
  | { type: 'allEnd'; n: number; amount: number; x: number; y: number }
  | { type: 'whiff'; x: number; y: number }
  | { type: 'topple' }
  | { type: 'sweep'; x: number; y: number; r: number }
  | { type: 'bump'; x: number; y: number }
  | { type: 'mateSnap'; i: number; x: number; y: number; amount: number }
  | { type: 'guardUp'; i: number }
  | { type: 'guarded'; i: number; x: number; y: number }
  | { type: 'dashed'; i: number; x: number; y: number }
  | { type: 'notice'; level: 'warn' | 'turn' };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const tell = (s: DuelState, e: DuelEvent) => s.events.push(e);

export function startPack(kit: PackKit, me: Spot): Pack {
  const dragon = kit.mates.findIndex((m) => m.def.breath);
  return {
    mates: kit.mates.map(({ def, hp, down, zeal, wait }, i) => {
      const at = HOME[i]!;
      const fell = down || hp <= 0;
      const wide = def.grown ? WIDE : 1;
      return {
        def,
        mode: fell ? 'down' : 'home',
        order: 0,
        x: me.x + (fell ? 0 : at.x * wide),
        y: me.y + (fell ? 0 : at.y * wide),
        hp: fell ? 0 : hp,
        from: 0,
        readyAt: 0,
        trickLeft: wait ?? 0,
        glowUntil: null,
        owed: false,
        biteAt: 0,
        anchor: { x: 0, y: 0 },
        slot: -1,
        going: false,
        resting: false,
        guardAt: 0,
        guardUntil: 0,
        dashAt: 0,
        dashing: null,
        zeal: zeal ?? 0,
        went: false,
      };
    }),
    riding: kit.riding ?? -1,
    retreat: kit.retreat ?? false,
    boss: kit.boss ?? false,
    meek: kit.meek ?? false,
    all: null,
    breath: dragon < 0 ? null : startBreath(dragon, kit.nod ?? []),
    count: 0,
    notice: 0,
    hitAt: -1e9,
    onMe: false,
    target: -1,
    whiff: null,
    face: Math.PI / 2,
    opening: null,
    sinceOpen: 0,
    sinceSweep: 0,
    acted: false,
    slide: null,
    due: null,
    rammed: false,
    lostUntil: -1e9,
    tally: {
      team: 0,
      links: 0,
      clean: 0,
      down: 0,
      fled: 0,
      own: 0,
      all: 0,
      most: 0,
      turned: 0,
      breaths: 0,
      joint: 0,
    },
  };
}

/** 적이 보는 펫: 가장 나중에 들이댄 것. 나를 보면 -1 */
export function lookedAt(pack: Pack): number {
  if (pack.onMe) return -1;
  let best = -1;
  for (const [i, m] of pack.mates.entries())
    if (m.mode === 'stand' && (best < 0 || m.order > pack.mates[best]!.order)) best = i;
  return best;
}

/** 적이 지금 노리는 자리 */
export function preySpot(s: DuelState): Spot {
  const pack = s.pack!;
  const moving = s.foe.phase === 'windup' || s.foe.phase === 'act';
  if (moving && pack.whiff) return pack.whiff;
  return pack.mates[moving ? pack.target : lookedAt(pack)] ?? s.me;
}

/** 적의 등 뒤인가 */
export function isBehind(s: DuelState, from: Spot = s.me): boolean {
  const a = Math.atan2(from.y - s.foe.y, from.x - s.foe.x);
  return Math.abs(turn(a - s.pack!.face)) > BACK_ARC;
}

/** 빈틈 배수(open)에 등을 얹는다. 둘을 곱하지는 않는다 */
export const backMul = (s: DuelState, open: number): number =>
  !isBehind(s) ? open : open > 1 ? Math.max(2, open) : 1.5;

/** 준비를 시작할 때 노릴 것을 정한다 */
export function pickTarget(s: DuelState, attack: boolean): void {
  const pack = s.pack!;
  pack.whiff = null;
  pack.rammed = false;
  pack.target = lookedAt(pack);
  if (pack.target >= 0 || !attack || s.foe.queue[0] === SWEEP_ID) return;
  const i = pack.mates.findIndex(
    (m) => m.def.guard && (m.mode === 'home' || m.mode === 'stand') && s.t >= m.guardAt,
  );
  const m = pack.mates[i];
  if (!m || m.resting) return;
  m.guardUntil = s.t + m.def.guard!.ms;
  m.guardAt = s.t + m.def.guard!.every;
  m.dashing = null;
  tell(s, { type: 'guardUp', i });
}

/** 막아선 펫이 내 앞에서 대신 맞는다. 막았으면 true */
export function guardTakes(s: DuelState, hands: PackHands, amount: number): boolean {
  const i = s.pack!.mates.findIndex((m) => m.guardUntil > s.t);
  const m = s.pack!.mates[i];
  if (!m) return false;
  s.pack!.tally.own += 1;
  tell(s, { type: 'guarded', i, x: m.x, y: m.y });
  hurtMate(s, i, amount * hands.mul * m.def.tough, true);
  return true;
}

/** 눈치채고 나를 칠 때는 준비가 너무 짧지 않게 */
export const windupOf = (s: DuelState, ms: number, attack: boolean): number =>
  s.pack!.target < 0 && s.pack!.onMe && attack ? Math.max(ms, ON_ME_MIN) : ms;

/** 준비가 끝나 동작이 나간다. 나를 한 번 쳤으면 다시 펫을 본다 */
export function onAct(s: DuelState, attack: boolean): void {
  const pack = s.pack!;
  pack.acted = true;
  if (!attack || !pack.onMe || pack.target >= 0) return;
  pack.notice = 0;
  pack.onMe = false;
}

const standing = (pack: Pack) => pack.mates.filter((m) => m.mode === 'stand');

/** 동작 하나가 끝났다. 이제 휩쓸 차례면 true */
export function countMove(s: DuelState, kit: PackKit): boolean {
  const pack = s.pack!;
  if (pack.acted) pack.sinceOpen += 1;
  pack.acted = false;
  pack.sinceSweep += 1;
  if (!kit.sweep || pack.sinceSweep < SWEEP_EVERY || standing(pack).length < 2) return false;
  pack.sinceSweep = 0;
  return true;
}

/** 펫을 보는 적을 때리면 눈치가 오른다 */
export function noticeHit(s: DuelState, how: keyof typeof NOTICE): void {
  const pack = s.pack!;
  pack.hitAt = s.t;
  const mate = pack.mates[lookedAt(pack)];
  if (!mate) return;
  const was = pack.notice;
  pack.notice = Math.min(1, was + (NOTICE[how] / mate.def.pull) * (pack.opening ? 0.5 : 1));
  if (pack.notice >= 1) {
    pack.onMe = true;
    tell(s, { type: 'notice', level: 'turn' });
  } else if (was < NOTICE_WARN && pack.notice >= NOTICE_WARN)
    tell(s, { type: 'notice', level: 'warn' });
}

/** 틈에 넣는 합의 배수. 세게는 바로, 가볍게는 셋째에. 틈 하나에 한 번 */
export function teamMul(s: DuelState, heavy: boolean): number {
  const { opening } = s.pack!;
  if (!opening || s.t >= opening.until || opening.used) return 1;
  if (!heavy && ++opening.lights < LIGHTS) return 1;
  opening.used = true;
  return mulOf(opening);
}
const mulOf = (o: Opening) => (o.wall ? TEAM_WALL : TEAM[o.kind]) + TEAM_LINK * o.links;

/** 합이 났다: 나가 있는 펫이 모두 한 번 더 문다 */
export function teamUp(
  s: DuelState,
  hands: PackHands,
  dir: number,
  amount: number,
  by?: number,
): void {
  const pack = s.pack!;
  const { opening, tally } = pack;
  tally.team += 1;
  const { x, y } = s.foe;
  const links = opening?.links ?? 0;
  tell(s, { type: 'team', links, x, y, amount, ...(by !== undefined && { by }) });
  for (const [i, m] of pack.mates.entries()) {
    if (m.mode === 'stand') hands.hurtFoe(Math.max(1, Math.round(m.def.bite * TEAM_BITE)));
    fill(s, i, ZEAL.team * (m.mode === 'stand' ? 1 : ZEAL.home));
  }
  if (opening?.kind === 'slip' && !pack.boss)
    pack.slide = { dx: Math.cos(dir), dy: Math.sin(dir), left: SLIDE.team, by: -1 };
}

/** 기운이 찬다. 다 자란 펫만 */
function fill(s: DuelState, i: number, amount: number): void {
  const m = s.pack!.mates[i]!;
  if (!m.def.burst || m.mode === 'down' || m.zeal >= 1) return;
  gain(s, i, amount);
}
function gain(s: DuelState, i: number, amount: number): void {
  const m = s.pack!.mates[i]!;
  m.zeal = Math.min(1, m.zeal + amount);
  if (m.zeal >= 1) tell(s, { type: 'zealFull', i });
}

/** 다 자란 펫은 내가 손을 놓고 있어도 저희끼리 합을 내고 재주를 잇는다(M9-70b) */
function among(s: DuelState, hands: PackHands): void {
  const pack = s.pack!;
  const { opening, mates } = pack;
  if (!opening || s.foe.phase === 'act') return;
  const age = s.t - opening.from;
  const ready = [...mates.keys()].filter((i) => {
    const m = mates[i]!;
    return m.def.grown && !m.def.breath && m.mode === 'stand' && !m.dashing && i !== opening.by;
  });
  if (!opening.used && age >= AMONG.teamMs && ready.length > 0) {
    const i = ready.reduce((a, b) => (mates[b]!.def.bite > mates[a]!.def.bite ? b : a));
    const m = mates[i]!;
    const amount = Math.round(m.def.bite * mulOf(opening));
    opening.used = true;
    hands.hurtFoe(amount);
    teamUp(s, hands, Math.atan2(s.foe.y - m.y, s.foe.x - m.x), amount, i);
    if (s.outcome !== 'playing') return;
  }
  if (age < AMONG.linkMs || opening.links + 1 >= AMONG.layers) return;
  const next = ready.find((i) => mates[i]!.trickLeft === 0 && mates[i]!.def.open !== opening.kind);
  if (next !== undefined) trick(s, hands, next);
}

/** 적을 무너뜨린다. 다른 종류로 이으면 겹이 는다 */
export function openUp(s: DuelState, hands: PackHands, kind: OpenKind, ms: number, i: number) {
  const pack = s.pack!;
  const old = pack.opening && s.t < pack.opening.until ? pack.opening : null;
  const links = !old ? 0 : old.kind === kind ? old.links : Math.min(MAX_LINKS, old.links + 1);
  // 이어서 짧아지는 일은 없다
  const until = Math.max(s.t + ms * (pack.boss ? BOSS_OPEN : 1), old?.until ?? 0);
  pack.opening = { kind, from: s.t, until, links, used: false, lights: 0, wall: false, by: i };
  hands.floor(until - s.t);
  pack.tally.links = Math.max(pack.tally.links, links + 1);
  pack.acted = false;
  tell(s, { type: 'opening', kind, links, i });
}

function trick(s: DuelState, hands: PackHands, i: number): void {
  const pack = s.pack!;
  const m = pack.mates[i]!;
  const { foe } = s;
  m.trickLeft = m.def.trickMs;
  m.glowUntil = null;
  m.owed = false;
  const amount = Math.max(1, Math.round(m.def.trickHit));
  tell(s, { type: 'mateTrick', i, x: m.x, y: m.y, amount });
  hands.hurtFoe(amount);
  if (s.outcome === 'playing') hands.give(m.def.gifts ?? {});
  if (s.outcome !== 'playing') return;
  openUp(s, hands, m.def.open, m.def.openMs, i);
  const a = Math.atan2(foe.y - m.y, foe.x - m.x);
  if (m.def.open === 'turn') foe.dir = a + Math.PI;
  if (m.def.open === 'slip' && !pack.boss)
    pack.slide = { dx: Math.cos(a), dy: Math.sin(a), left: SLIDE.trick, by: i };
}

function mode(s: DuelState, m: Mate, next: Mate['mode']): void {
  m.mode = next;
  m.from = s.t;
}

/** 탄 펫이 제 할 일을 하러 가면 나는 내린다 */
export function getOff(s: DuelState, i: number): void {
  if (s.pack!.riding !== i) return;
  s.pack!.riding = -1;
  tell(s, { type: 'dismount' });
}

export function send(s: DuelState, i: number): void {
  const pack = s.pack!;
  const m = pack.mates[i];
  if (!m || m.mode !== 'home' || s.t < m.readyAt) return;
  const taken = new Set(pack.mates.filter((x) => x.slot >= 0).map((x) => x.slot));
  getOff(s, i);
  m.went = true;
  m.guardUntil = 0;
  m.slot = SLOTS.findIndex((_, k) => !taken.has(k));
  mode(s, m, 'rush');
  tell(s, { type: 'mateOut', i });
}

/** 숨결을 쏘는 중에는 불러들이지도 다치지도 않는다 */
const blowing = (pack: Pack, i: number) => pack.breath?.i === i && pack.breath.fire !== null;

export function call(s: DuelState, hands: PackHands, i: number): void {
  const pack = s.pack!;
  const m = pack.mates[i];
  if (!m || (m.mode !== 'rush' && m.mode !== 'stand') || blowing(pack, i)) return;
  const { foe } = s;
  const clean =
    foe.phase === 'windup' &&
    m.mode === 'stand' &&
    pack.target === i &&
    hands.attack &&
    foe.queue[0] !== SWEEP_ID;
  if (clean) {
    pack.whiff = { x: m.x, y: m.y };
    pack.tally.clean += 1;
  }
  retire(s, m, 'back');
  m.readyAt = s.t + m.def.backMs;
  tell(s, { type: 'mateBack', i, clean });
  if (!clean && !pack.mates.some((x) => x.mode === 'stand' || x.mode === 'rush'))
    pack.lostUntil = s.t + LOST_MS;
}

/** 싸움에서 빠진다(돌아오거나 쓰러지거나) */
function retire(s: DuelState, m: Mate, next: 'back' | 'down'): void {
  mode(s, m, next);
  m.order = 0;
  m.slot = -1;
  m.glowUntil = null;
  m.owed = m.going = false;
  m.guardUntil = 0;
  m.dashing = null;
}

function hurtMate(s: DuelState, i: number, raw: number, full: boolean): void {
  // 멈춘 동안에는 토끼도 안 다친다
  if (s.hold || blowing(s.pack!, i)) return;
  const pack = s.pack!;
  const m = pack.mates[i]!;
  const amount = Math.max(1, Math.round(raw));
  m.hp = Math.max(0, m.hp - amount);
  tell(s, { type: 'mateHurt', i, x: m.x, y: m.y, amount, full });
  if (m.hp > 0) return;
  if (pack.retreat) {
    m.hp = 1;
    retire(s, m, 'back');
    m.resting = true;
    m.readyAt = s.t + REST.ms;
    pack.tally.fled += 1;
    tell(s, { type: 'mateFlee', i });
    if (!pack.mates.some((x) => x.mode === 'stand' || x.mode === 'rush'))
      pack.lostUntil = s.t + LOST_MS;
  } else {
    retire(s, m, 'down');
    pack.tally.down += 1;
    tell(s, { type: 'mateDown', i });
  }
  if (pack.target === i) pack.target = lookedAt(pack);
}

/** 노려진 펫이 맞는다. 빈자리를 쳤으면 true(적이 비틀거린다) */
export function strike(s: DuelState, hands: PackHands, damage: number, windup: number): boolean {
  const pack = s.pack!;
  if (pack.whiff) {
    tell(s, { type: 'whiff', ...pack.whiff });
    return true;
  }
  const m = pack.mates[pack.target];
  if (m?.mode !== 'stand') return false;
  const graze = windup > m.def.keen;
  hurtMate(s, pack.target, damage * hands.mul * m.def.tough * (graze ? GRAZE : 1), !graze);
  if (graze && m.def.snap && m.mode === 'stand') {
    const bite = Math.max(1, Math.round(m.def.bite * m.def.snap));
    pack.tally.own += 1;
    tell(s, { type: 'mateSnap', i: pack.mates.indexOf(m), x: m.x, y: m.y, amount: bite });
    hands.hurtFoe(bite);
  }
  return false;
}

/** 휩쓸기가 끝나는 순간: 남아 있는 펫이 모두 맞는다. 아무도 없으면 제풀에 넘어진다 */
export function sweepAll(s: DuelState, hands: PackHands): void {
  const pack = s.pack!;
  tell(s, { type: 'sweep', x: s.foe.x, y: s.foe.y, r: hands.r + SWEEP_REACH });
  const left = [...pack.mates.entries()].filter(([, m]) => m.mode === 'stand');
  if (left.length === 0) {
    tell(s, { type: 'topple' });
    openUp(s, hands, 'fall', TOPPLE_MS, -1);
    return;
  }
  for (const [i, m] of left) hurtMate(s, i, SWEEP_HIT * m.def.tough, true);
}

/** 펫을 보고 있으면 거의 서 있다. 그래야 등 뒤로 돌아갈 수 있다. null이면 평소대로 */
export function gapWalk(
  s: DuelState,
  r: number,
  d: number,
): { ahead: number; side: number } | null {
  if (lookedAt(s.pack!) < 0) return null;
  return { ahead: d > r + 34 ? 1 : 0, side: 0.15 };
}

const walk = (m: Mate, to: Spot, step: number): boolean => {
  const d = Math.hypot(to.x - m.x, to.y - m.y);
  if (d <= step) {
    m.x = to.x;
    m.y = to.y;
    return true;
  }
  m.x += ((to.x - m.x) / d) * step;
  m.y += ((to.y - m.y) / d) * step;
  return false;
};

function seat(s: DuelState, { r, arena }: PackHands, m: Mate): Spot {
  const { foe, me } = s;
  const a = Math.atan2(me.y - foe.y, me.x - foe.x) + (SLOTS[m.slot]! * Math.PI) / 180;
  return {
    x: clamp(foe.x + Math.cos(a) * (r + STAND), arena.left + EDGE, arena.right - EDGE),
    y: clamp(foe.y + Math.sin(a) * (r + STAND), arena.top + EDGE, arena.bottom - EDGE),
  };
}

/** 자리에 닿았다: 적이 돌아보고, 재주가 찼으면 바로 터진다 */
function barge(s: DuelState, hands: PackHands, i: number): void {
  const pack = s.pack!;
  const { foe } = s;
  const m = pack.mates[i]!;
  mode(s, m, 'stand');
  m.order = ++pack.count;
  m.anchor = { x: foe.x, y: foe.y };
  m.biteAt = s.t + m.def.biteMs;
  m.dashAt = Math.max(m.dashAt, s.t + DASH.firstMs);
  pack.notice = Math.max(0, pack.notice - NOTICE_NEW);
  pack.onMe = false;
  tell(s, { type: 'mateIn', i, x: m.x, y: m.y });
  if (foe.phase === 'windup' && foe.queue[0] !== SWEEP_ID) {
    pack.target = i;
    pack.whiff = null;
    hands.reaim();
  }
  if (m.trickLeft > 0 || m.def.breath) return;
  if (foe.phase === 'act') m.owed = true;
  else trick(s, hands, i);
}

/** 제 자리에서 적을 지나 반대쪽 자리까지. 한가운데를 지날 때 물고 민다 */
function startDash(s: DuelState, { r, arena }: PackHands, m: Mate): void {
  const { foe } = s;
  const a = Math.atan2(foe.y - m.y, foe.x - m.x);
  const x = clamp(foe.x + Math.cos(a) * (r + STAND), arena.left + EDGE, arena.right - EDGE);
  const y = clamp(foe.y + Math.sin(a) * (r + STAND), arena.top + EDGE, arena.bottom - EDGE);
  const left = Math.hypot(x - m.x, y - m.y);
  if (left < 1) return;
  m.dashing = { dx: (x - m.x) / left, dy: (y - m.y) / left, left, hit: false };
  m.dashAt = s.t + m.def.dash!.every;
}

function stepDash(s: DuelState, hands: PackHands, i: number, dtMs: number): void {
  const pack = s.pack!;
  const { foe } = s;
  const m = pack.mates[i]!;
  const run = m.dashing!;
  const go = Math.min(run.left, (DASH.speed * dtMs) / 1000);
  m.x += run.dx * go;
  m.y += run.dy * go;
  run.left -= go;
  if (!run.hit && ((foe.x - m.x) * run.dx + (foe.y - m.y) * run.dy <= 0 || run.left <= 0)) {
    run.hit = true;
    pack.slide = { dx: run.dx, dy: run.dy, left: m.def.dash!.push, by: i };
    pack.tally.own += 1;
    tell(s, { type: 'dashed', i, x: foe.x, y: foe.y });
    hands.hurtFoe(Math.max(1, Math.round(m.def.bite)));
  }
  if (run.left > 0) return;
  m.dashing = null;
  m.going = false;
  m.anchor = { x: foe.x, y: foe.y };
}

function stepStand(s: DuelState, hands: PackHands, i: number, dtMs: number): void {
  const pack = s.pack!;
  const { foe } = s;
  const m = pack.mates[i]!;
  if (blowing(pack, i)) return;
  if (m.dashing) return stepDash(s, hands, i, dtMs);
  if (m.owed && foe.phase !== 'act') return trick(s, hands, i);
  if (Math.hypot(foe.x - m.anchor.x, foe.y - m.anchor.y) > MOVE_AGAIN) m.going = true;
  if (m.going && walk(m, seat(s, hands, m), (RUN * m.def.pace * dtMs) / 1000)) {
    m.going = false;
    m.anchor = { x: foe.x, y: foe.y };
  }
  for (const [j, x] of pack.mates.entries()) {
    if (j <= i || x.mode !== 'stand') continue;
    const d = Math.hypot(x.x - m.x, x.y - m.y);
    if (d >= APART) continue;
    const [ux, uy] = d > 0.01 ? [(x.x - m.x) / d, (x.y - m.y) / d] : [1, 0];
    const push = (APART - d) / 2;
    m.x -= ux * push;
    m.y -= uy * push;
    x.x += ux * push;
    x.y += uy * push;
  }
  // 큰 적이 벽에 붙으면 다 자란 펫의 자리가 싸움터 밖이 된다
  if (m.def.grown) {
    const { left, right, top, bottom } = hands.arena;
    m.x = Math.max(left + 22, Math.min(right - 22, m.x));
    m.y = Math.max(top + 22, Math.min(bottom - 22, m.y));
  }
  const near = Math.hypot(foe.x - m.x, foe.y - m.y) <= hands.r + STAND + BITE_SLACK;
  if (s.t >= m.biteAt && near && foe.phase !== 'act') {
    const amount = Math.max(1, Math.round(m.def.bite * (lookedAt(pack) === i ? 1 : OTHER_BITE)));
    m.biteAt = s.t + m.def.biteMs;
    tell(s, { type: 'mateBite', i, x: m.x, y: m.y, amount });
    hands.hurtFoe(amount);
    fill(s, i, ZEAL.bite);
    if (s.outcome !== 'playing') return;
  }
  if (
    m.def.dash &&
    near &&
    s.t >= m.dashAt &&
    (foe.phase === 'gap' || foe.phase === 'recover' || pack.opening)
  )
    startDash(s, hands, m);
  // 스스로 쓰는 재주는 싸움이 사라지지 않게 드물다. 겹을 잇는 것은 늘 내가 누른 것뿐이다
  if (m.def.breath) return;
  if (pack.opening) m.glowUntil = null;
  else if (m.glowUntil !== null) {
    if (s.t >= m.glowUntil && foe.phase !== 'act') trick(s, hands, i);
  } else if (
    m.trickLeft === 0 &&
    // 용이 돌아보고 기다리면 서두른다
    (pack.sinceOpen >= SELF_AFTER || pack.breath?.look === i) &&
    (foe.phase === 'gap' || foe.phase === 'recover') &&
    !pack.mates.some((x) => x.glowUntil !== null)
  )
    m.glowUntil = s.t + GLOW_MS;
}

function stepSlide(s: DuelState, hands: PackHands, dtMs: number): void {
  const pack = s.pack!;
  const { slide } = pack;
  if (!slide) return;
  const { foe } = s;
  const { r, arena } = hands;
  const step = Math.min(slide.left, (SLIDE.speed * dtMs) / 1000);
  const x = foe.x + slide.dx * step;
  const y = foe.y + slide.dy * step;
  foe.x = clamp(x, arena.left + r, arena.right - r);
  foe.y = clamp(y, arena.top + r, arena.bottom - r);
  slide.left -= step;
  const hit = Math.hypot(foe.x - x, foe.y - y) > 0.5;
  if (slide.left <= 0 || hit) pack.slide = null;
  if (!hit) return;
  tell(s, { type: 'bump', x: foe.x, y: foe.y });
  const { opening } = pack;
  if (!opening) {
    // 틈이 없을 때 벽에 박히면 잠깐 무너진다. 줄곧 이어지지는 않는다
    if (pack.sinceOpen >= 1) openUp(s, hands, 'slip', DASH.wallMs, slide.by);
    return;
  }
  opening.until += SLIDE.wallMs;
  opening.wall = true;
  hands.floor(opening.until - s.t);
  if (opening.used) hands.hurtFoe(SLIDE.hit);
}

/** 큰 재주를 누른다. 도는 중이면 뒤에 이어진다 */
function goBig(s: DuelState, i: number): void {
  const pack = s.pack!;
  const m = pack.mates[i];
  if (m?.def.hold && m.zeal >= 1 && m.mode !== 'down' && !s.hold && !pack.all) {
    getOff(s, i);
    m.went = true;
    m.zeal = 0;
    startHold(s, i, m.def.hold, m);
    // 뛰어오른 채로 나와 있는 것이 된다
    if (m.slot < 0) m.slot = 0;
    m.resting = m.going = m.owed = false;
    m.hp = Math.max(m.hp, m.def.maxHp * REST.to);
    m.glowUntil = null;
    mode(s, m, 'stand');
    m.order = ++pack.count;
    return;
  }
  if (!m?.def.burst || m.zeal < 1 || m.mode === 'down') return;
  getOff(s, i);
  m.went = true;
  m.zeal = 0;
  const { all } = pack;
  if (all) {
    all.list.push(i);
    all.pressAt = s.t;
    return;
  }
  const goAt = s.t + ALL.darkMs;
  pack.all = { list: [i], hits: 0, goAt, hitAt: null, pressAt: s.t, sum: 0 };
}

/** 하나씩 가로질러 꽂고, 다 꽂으면 합한 피해를 한 번에 준다. 그동안 적은 굳고 나는 안 맞는다 */
function stepAll(s: DuelState, hands: PackHands, dtMs: number): void {
  const pack = s.pack!;
  const all = pack.all!;
  s.me.safeUntil = Math.max(s.me.safeUntil, s.t + 400);
  // 멈춘 동안 적의 틈과 펫의 물기도 그대로 서 있다
  if (pack.opening) {
    pack.opening.from += dtMs;
    pack.opening.until += dtMs;
  }
  if (pack.due) pack.due.at += dtMs;
  for (const m of pack.mates) {
    m.biteAt += dtMs;
    if (m.glowUntil !== null) m.glowUntil += dtMs;
  }
  const { x, y } = s.foe;
  const waiting = all.list.length > all.hits;
  if (waiting && all.hitAt === null && s.t >= all.goAt) {
    all.hitAt = s.t + ALL.crossMs;
    all.goAt = s.t + ALL.everyMs;
    tell(s, { type: 'allGo', i: all.list[all.hits]! });
  }
  if (all.hitAt !== null && s.t >= all.hitAt) {
    const i = all.list[all.hits]!;
    all.hits += 1;
    all.hitAt = null;
    all.sum += pack.mates[i]!.def.burst!.hit;
    tell(s, { type: 'allHit', i, n: all.hits, x, y });
  }
  if (all.list.length > all.hits || s.t < all.goAt - ALL.everyMs + ALL.crossMs + ALL.tailMs) return;
  const more = pack.mates.some((m) => m.zeal >= 1 && m.mode !== 'down');
  if (more && s.t < all.pressAt + ALL.linkMs) return;
  const n = all.hits;
  const amount = Math.round(all.sum * ALL_MUL[Math.min(n, ALL_MUL.length) - 1]!);
  pack.all = null;
  pack.tally.all += 1;
  pack.tally.most = Math.max(pack.tally.most, amount);
  tell(s, { type: 'allEnd', n, amount, x, y });
  hands.hurtFoe(amount);
}

/** 시간이 멈춘 동안: 한가운데로 뛰어올라 찧고, 적의 앞에서 문다. 문 것도 자국이 된다. 등은 나에게 비워 둔다 */
function stepMoon(s: DuelState, hands: PackHands, dtMs: number): void {
  const pack = s.pack!;
  const h = s.hold!;
  const m = pack.mates[h.i]!;
  const { foe } = s;
  const { left, right, top, bottom } = hands.arena;
  const age = s.t - h.at;
  if (h.phase === 'leap') {
    const k = Math.min(1, age / (HOLD.leapMs * 0.75));
    m.x = h.from.x + ((left + right) / 2 - h.from.x) * k;
    m.y = h.from.y + ((top + bottom) / 2 - h.from.y) * k;
    m.biteAt = s.t + 500;
    return;
  }
  m.anchor = { x: foe.x, y: foe.y };
  const off = hands.r + STAND;
  const to = {
    x: clamp(foe.x + Math.cos(pack.face) * off, left + 22, right - 22),
    y: clamp(foe.y + Math.sin(pack.face) * off, top + 22, bottom - 22),
  };
  m.going = !walk(m, to, (RUN * m.def.pace * dtMs) / 1000);
  if (h.phase !== 'on' || m.going || s.t < m.biteAt) return;
  m.biteAt = s.t + m.def.biteMs;
  hands.hurtFoe(Math.max(1, Math.round(m.def.bite)));
}

/** 한 간격. 차례를 바꾸지 않는다 */
export function stepPack(
  s: DuelState,
  hands: PackHands,
  dtMs: number,
  orders: readonly MateOrder[],
): void {
  const pack = s.pack!;
  const { foe, me } = s;
  for (const { i, out, big } of orders) {
    if (big) goBig(s, i);
    else if (pack.all || s.hold) continue;
    else if (out) {
      send(s, i);
      const m = pack.mates[i];
      if (!pack.meek || m?.mode !== 'rush' || m.def.rank < 3) continue;
      pack.meek = false;
      hands.floor(AWE_MS);
      tell(s, { type: 'awe' });
    } else call(s, hands, i);
  }
  if (pack.all) return stepAll(s, hands, dtMs);
  if (s.hold) return stepMoon(s, hands, dtMs);
  const off = turn(foe.dir - pack.face);
  const most = (Math.PI / TURN_MS) * dtMs;
  pack.face = turn(pack.face + clamp(off, -most, most));
  if (s.t - pack.hitAt > NOTICE_REST)
    pack.notice = Math.max(0, pack.notice - (NOTICE_FADE * dtMs) / 1000);
  stepSlide(s, hands, dtMs);
  if (s.outcome !== 'playing') return;
  if (pack.due && s.t >= pack.due.at) {
    const { damage, windup } = pack.due;
    pack.due = null;
    strike(s, hands, damage, windup);
  }
  if (pack.opening && s.t >= pack.opening.until) {
    pack.opening = null;
    pack.sinceOpen = 0;
  }
  among(s, hands);
  if (pack.breath && s.outcome === 'playing') stepBreath(s, hands, dtMs, HOME_FAST);
  for (const [i, m] of pack.mates.entries()) {
    if (s.outcome !== 'playing') return;
    const home = m.mode === 'home' || m.mode === 'back';
    m.trickLeft = Math.max(0, m.trickLeft - dtMs * (home ? HOME_FAST : 1));
    if (home) fill(s, i, (ZEAL.bite * ZEAL.home * dtMs) / m.def.biteMs);
    if (m.def.hold && m.zeal < 1) gain(s, i, dtMs / m.def.hold.fillMs);
    if (m.resting) {
      const goal = m.def.maxHp * REST.to;
      m.hp = Math.min(goal, m.hp + (goal * dtMs) / REST.ms);
      if (s.t >= m.readyAt) {
        m.hp = Math.ceil(goal);
        m.resting = false;
      }
    }
    if (s.t < m.guardUntil) {
      const a = Math.atan2(foe.y - me.y, foe.x - me.x);
      const to = { x: me.x + Math.cos(a) * GUARD.off, y: me.y + Math.sin(a) * GUARD.off };
      const left = Math.max(dtMs, m.guardUntil - m.def.guard!.ms + GUARD.runMs - s.t);
      walk(m, to, (Math.hypot(to.x - m.x, to.y - m.y) / left) * dtMs);
      if (m.mode === 'stand') m.going = true;
      continue;
    }
    if (pack.riding === i) {
      m.x = me.x;
      m.y = me.y;
    } else if (home) {
      const wide = m.def.grown ? WIDE : 1;
      const to = { x: me.x + HOME[i]!.x * wide, y: me.y + HOME[i]!.y * wide };
      const d = Math.hypot(to.x - m.x, to.y - m.y);
      const left = Math.max(dtMs, CALL_MS - (s.t - m.from));
      const v = m.mode === 'back' ? (d / left) * 1000 : Math.max(HOME_SPEED, d * 4);
      walk(m, to, (v * dtMs) / 1000);
      if (m.mode === 'back' && s.t - m.from >= CALL_MS) mode(s, m, 'home');
    } else if (m.mode === 'rush') {
      const age = s.t - m.from;
      if (age <= CROUCH_MS) continue;
      const to = seat(s, hands, m);
      const left = Math.max(dtMs, CROUCH_MS + REACH_MS - age);
      const v = Math.max(RUN * m.def.pace, (Math.hypot(to.x - m.x, to.y - m.y) / left) * 1000);
      if (walk(m, to, (v * dtMs) / 1000)) barge(s, hands, i);
    } else if (m.mode === 'down') {
      m.x = me.x;
      m.y = me.y;
    } else stepStand(s, hands, i, dtMs);
  }
}
