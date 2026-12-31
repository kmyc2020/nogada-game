/**
 * 실시간 2D 전투 규칙 (PLAN §4.9, M5-01). 그리기와 입력 장치는 모르고, 고정 간격마다 한 걸음씩 나아간다.
 * 화면(minigames/duel)과 봇(sim/duelBot)이 같은 함수를 쓴다. GameState는 건드리지 않는다.
 *
 * 읽고 움직이는 싸움: 적의 공격은 준비 시간 동안 맞을 자리가 먼저 보이고(`threats`), 끝나면 빈틈이 생긴다.
 * 무작위는 적이 고르는 행동 묶음뿐이고 시드로 정해진다.
 */
import type {
  CombatConfig,
  CombatEnemy,
  CombatMove,
  CombatStrike,
  CombatWeapon,
  PathKind,
  TraitDef,
} from '../data/schema';
import type { DenStat } from './denStats';
import type { DuelPet, PetGifts } from './pets';
import type { BodyId } from './body';
import {
  hitBody,
  lightOf,
  paceIn,
  rollBody,
  startBody,
  stepGround,
  stepRoll,
  type BodyHands,
  type DuelBody,
  type DuelBodyEvent,
} from './duelBody';
import {
  backMul,
  countMove,
  gapWalk,
  guardTakes,
  isBehind,
  noticeHit,
  onAct,
  pickTarget,
  preySpot,
  startPack,
  stepPack,
  strike,
  SWEEP_ID,
  sweepAll,
  sweepMove,
  teamMul,
  teamUp,
  WHIFF_MS,
  windupOf,
  type MateEvent,
  type MateOrder,
  type Pack,
  type PackHands,
  type MateGifts,
  type PackKit,
} from './duelMate';
import {
  CLASH,
  letGo,
  soulChargeMs,
  soulPace,
  startSoul,
  stepSoul,
  sweepOf,
  type DuelSoul,
  type DuelSoulEvent,
  type SoulHands,
  type SoulKit,
} from './duelSoul';
import { lifeOf, type BreathEvent } from './breath';
import {
  EVO,
  evoPower,
  evoSwing,
  isWaking,
  readMul,
  riseBehind,
  startEvo,
  startHalo,
  startVolley,
  stepEvo,
  stepWake,
  strikeBehind,
  type DuelEvo,
  type EvoEvent,
  type EvoHands,
  type EvoKit,
} from './duelEvo';
import {
  crewAim,
  crewThreats,
  holdCrew,
  knockCrew,
  sweepCrew,
  startCrew,
  stepCrew,
  type Crew,
  type CrewEvent,
  type CrewHands,
} from './duelCrew';
import {
  catching,
  HOLD,
  holdFoe,
  release,
  stamp,
  stepHold,
  turnBack,
  type Hold,
  type HoldEvent,
} from './hold';
import { MOON } from './moon';
import { createRng } from './rng';

/** 싸움터(논리 px). 아래쪽은 조작 단추 자리 */
export const ARENA = { left: 14, right: 346, top: 78, bottom: 474 } as const;

export interface DuelSetup {
  seed: string;
  enemyId: string;
  weaponId: string;
  /** 입힌 쇠의 빛깔 */
  blade?: string | null;
  /** 무기에 도는 보석 빛 */
  glow?: string | null;
  /** 든 방패의 도구 ID(그림에 쓴다) */
  shield?: string | null;
  gearId: string;
}

export interface DuelPlan extends DuelSetup {
  config: CombatConfig;
  /** 탐험(M5-04)에서 이어 온 내 상태. 있으면 gearId 대신 쓴다 */
  kit?: DuelKit;
  /** 적의 체력·피해 배율(탐험지·깊이) */
  foe?: { hp: number; damage: number };
  /** 두목이 부를 수 있는 부하(M9-20c): 오늘 쓰러뜨리지 않고 지나친 적들의 ID */
  band?: readonly string[];
  /** 체력이 절반 남으면 졸개를 부른다(M9-101 라) */
  crew?: boolean;
}

export interface DuelKit {
  hp: number;
  maxHp: number;
  attackMul: number;
  /** 가방에 남은 먹을 것(앞에서부터 먹는다) */
  foods: { emoji: string; heal: number }[];
  bombs: number;
  /** 함께 온 동료(M5-05)와 앞 싸움에서 모아 둔 기운 */
  pet?: DuelPet | null;
  energy?: number;
  /** 첫째 펫을 탄 채로 싸운다(M9-05 ③): 걸음의 배수와 더하는 피해. 구르기를 누르면 뛰어내린다 */
  ride?: { speed: number; power: number } | null;
  talents?: DuelTalents;
  /** 사냥꾼 비법(M8-08d): 시작한 자리의 덫, 고비마다 보이는 급소 */
  trap?: boolean;
  vital?: boolean;
  /** 내보내고 불러들이는 펫들(M9-70). 없으면 싸움은 예전 그대로다 */
  pack?: PackKit;
  /** 싸움을 시작하는 자리 */
  x?: number;
  y?: number;
  /** 체력이 이 아래로는 안 내려간다: 지는 일이 없는 싸움(M9-72) */
  floor?: number;
  /** 무기에 든 넋(M9-104). 있으면 모아치기 대신 넋의 짓이 나간다 */
  soul?: SoulKit;
  /** 먹고 바뀐 몸(M9-107) */
  body?: BodyId;
  /** 진화한 나(M9-87) */
  evo?: EvoKit;
}

/** 내 스탯에서 나온 싸움 재주 (M8-07b). 뜻은 stats.json combat.* */
export interface DuelTalents {
  /** 구르기·돌·동료 재주가 돌아오는 시간에 곱한다 */
  cooldown: number;
  stoneDelay: number;
  heavyStop: number;
  heavyEcho: number;
  /** 모아치기가 땅에 남기는 불길: 한 번 탈 때마다 들어가는 모아치기 피해의 비율(숯불 방망이) */
  flame: number;
  /** 한 싸움에 맞아도 다치지 않는 횟수(안개 옷) */
  ward: number;
  /** 창끝에서 옆으로 번지는 번개: 치는 피해에 더하는 비율. 둘레의 부서지는 것도 함께 친다(번개 창) */
  arc: number;
  /** 구르기를 마친 뒤 첫 한 대에 더하는 배율(달 이빨 칼) */
  fang: number;
  /** 끝까지 당긴 화살이 되돌아와 한 번 더 맞히는 피해의 비율(물빛 용 활) */
  back: number;
  steady: boolean;
  endure: number;
  dashes: number;
  counter: number;
  dashCut: number;
  /** 빈틈을 때릴 때 더 곱한다 */
  open: number;
  /** 든 방패(M9-20b). 있으면 돌 던지기 단추가 막기가 된다 */
  shield: ShieldTalent | null;
  /** 끝없는 굴에서 고른 힘(denStats.ts) */
  den?: Record<DenStat, number>;
}

/** 방패의 힘. 뜻은 stats.json combat.guard·parry·mirror·thorn·mend·gong */
export interface ShieldTalent {
  cut: number;
  parry: number;
  mirror: number;
  thorn: number;
  mend: number;
  /** 밀리초 */
  gong: number;
}

export const NO_TALENTS: DuelTalents = {
  cooldown: 1,
  stoneDelay: 0,
  heavyStop: 0,
  heavyEcho: 0,
  flame: 0,
  ward: 0,
  arc: 0,
  fang: 0,
  back: 0,
  steady: false,
  endure: 0,
  dashes: 0,
  counter: 0,
  dashCut: 0,
  open: 1,
  shield: null,
};

/** 한 간격의 조작. 방향은 길이 1 이하 */
export interface DuelInput {
  moveX: number;
  moveY: number;
  /** 공격을 누르고 있다 / 이번 간격에 눌렀다 */
  attackHeld: boolean;
  attackPressed: boolean;
  dash: boolean;
  throw: boolean;
  eat: boolean;
  /** 화약 던지기 */
  bomb: boolean;
  /** 동료 재주 */
  pet: boolean;
  /** 내보내거나 불러들일 펫들(M9-70) */
  mates?: readonly MateOrder[];
  /** 마우스로 겨누는 쪽(라디안). 없으면 알아서 적을 겨눈다 */
  aim?: number;
}

export const IDLE_INPUT: DuelInput = {
  moveX: 0,
  moveY: 0,
  attackHeld: false,
  attackPressed: false,
  dash: false,
  throw: false,
  eat: false,
  bomb: false,
  pet: false,
};

export type DuelEvent =
  | {
      type: 'hit';
      x: number;
      y: number;
      amount: number;
      heavy: boolean;
      open: boolean;
      burn?: true;
      spark?: true;
      /** 초승달이나 둥근 달이 벴다(M9-89) */
      silver?: true;
      /** 등을 맞혔다(M9-70) */
      back?: true;
    }
  | MateEvent
  | HoldEvent
  | BreathEvent
  | EvoEvent
  | { type: 'blocked'; x: number; y: number }
  | { type: 'hurt'; x: number; y: number; amount: number }
  | { type: 'swing'; heavy: boolean }
  | { type: 'soul'; e: DuelSoulEvent }
  | { type: 'body'; e: DuelBodyEvent }
  /** 무기의 갈래(M9-20b): 한 번 더 베기, 창끝, 쳐 내기, 땅울림 */
  | { type: 'flurry'; x: number; y: number; dir: number }
  | { type: 'tip'; x: number; y: number }
  | { type: 'swat'; x: number; y: number }
  | { type: 'quake'; x: number; y: number }
  | { type: 'wall'; x: number; y: number }
  | { type: 'land'; x: number; y: number }
  | { type: 'interrupt'; x: number; y: number }
  | { type: 'eat'; amount: number }
  | { type: 'foeHeal'; amount: number }
  | { type: 'dash' }
  | { type: 'dismount' }
  /** 스탯 재주(M8-07b): 다시 일어남 / 공격을 흘림(다음 한 대가 셈) / 돌에 머뭇거림 */
  | { type: 'rise' }
  | { type: 'flow'; x: number; y: number }
  | { type: 'falter'; x: number; y: number }
  | { type: 'throw' }
  | { type: 'blast'; x: number; y: number; r: number }
  /** 고비에 들어섰다. last면 마지막 고비 */
  | { type: 'rage'; last: boolean }
  /** 온통 덮쳤다 / 둔갑: 가짜를 쳤다, 진짜를 찾았다 (M8-06a) */
  | { type: 'flood' }
  /** 숨결이 한 곳에서 터져 나왔다. spots = 막아 준 기둥 */
  | { type: 'breath'; from: Spot; spots: Spot[]; r: number }
  /** 두목이 부하를 불렀다. 0이면 아무도 오지 않았다(M9-20c) */
  | { type: 'whistle'; mates: number }
  /** 바닥의 칸들이 터졌다(M9-20c) */
  | { type: 'crumble'; tiles: Tile[] }
  /** 하늘 꺼뜨리기: 등불이 켜졌다 / 어둠이 덮쳤다 / 다 켜서 걷혔다 (M8-11a) */
  | { type: 'lit'; x: number; y: number; left: number }
  | { type: 'dusk'; spots: Spot[]; r: number }
  | { type: 'dawn' }
  /** 삼켜졌다 / 못 나와 뱉어졌다 */
  | { type: 'swallow' }
  | { type: 'spit'; x: number; y: number }
  | { type: 'fake'; x: number; y: number }
  /** 돌진하던 적이 제가 심은 번개 구슬에 부딪혔다 / 그물에 번개가 흘렀다 */
  | { type: 'shock'; x: number; y: number }
  | { type: 'zap'; spots: Spot[] }
  /** 껍질에 금이 갔다 / 깨졌다. 불씨를 껐다 */
  | { type: 'chip'; x: number; y: number }
  | { type: 'crack'; x: number; y: number }
  | { type: 'snuff'; x: number; y: number }
  /** 거미줄을 걷었다 / 줄이 튕겼다 / 실에 걸렸다 / 실을 끊었다 / 안개 옷이 대신 맞았다 */
  | { type: 'cut'; x: number; y: number }
  | { type: 'snap'; a: Spot; b: Spot }
  | { type: 'hook' }
  | { type: 'free' }
  | { type: 'ward'; x: number; y: number }
  /** 방패(M9-20b): 들었다 / 그냥 막았다 / 딱 맞춰 막았다(gong = 온 싸움터가 울림) */
  | { type: 'guard' }
  | { type: 'fend'; x: number; y: number }
  | { type: 'parry'; x: number; y: number; gong: boolean }
  /** 불새가 되살렸다 */
  | { type: 'revive' }
  /** 여의주를 쳤다(left = 남은 단단함) / 깼다. 창끝의 번개가 번졌다 */
  | { type: 'orbHit'; x: number; y: number; left: number }
  | { type: 'orbBreak'; x: number; y: number }
  | { type: 'arc'; from: Spot; to: Spot[] }
  /** 구르기 뒤의 첫 한 대가 들어갔다 */
  | { type: 'fang'; x: number; y: number }
  | { type: 'unmask'; x: number; y: number; dive: boolean }
  /** 떨어뜨린 것이 터졌다 */
  | { type: 'drop'; x: number; y: number }
  | CrewEvent
  /** 사냥꾼 비법(M8-08d): 덫에 걸림 / 급소가 보임 / 급소를 맞힘 */
  | { type: 'trapped'; x: number; y: number }
  | { type: 'spot' }
  | { type: 'vital'; x: number; y: number }
  | { type: 'trick' }
  /** 자란 펫이 재주에 이어 때린다(M9-04) */
  | { type: 'after'; x: number; y: number }
  /** 기운이 가득 찼다 / 몇째 큰 재주를 터뜨리기 시작했다 / 그 큰 재주가 한 번 때렸다(M9-05) */
  | { type: 'brim' }
  | { type: 'burst'; index: number }
  | { type: 'crash'; x: number; y: number }
  /** 동료가 파 준 구멍으로 피했다 */
  | { type: 'dodge'; x: number; y: number };

/** 휘두르기 하나. pull은 활을 당긴 만큼(0~1) */
export interface Swing {
  heavy: boolean;
  at: number;
  dir: number;
  done: boolean;
  pull?: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  emoji: string;
  /** 화약: 터지는 시각과 둘레 */
  blast?: { at: number; r: number };
  /** 묵직한 칼이 날린 칼바람(M9-20b) */
  wave?: true;
  /** 활에서 나간 화살. echo는 메아리나 되돌아온 것 */
  arrow?: { strike: CombatStrike; heavy: boolean; echo?: true };
}

/** 적의 손을 떠나 저 혼자 도는 위험(M8-10d). 적이 다음 행동을 하는 동안에도 이어진다. 시각은 판 시간(ms) */
export type Hazard = { id: number; born: number; damage: number; emoji: string } & (
  | {
      kind: 'mark';
      /** 떨어지는 시각. follow면 born에 내가 선 자리로 정해진다 */
      at: number;
      follow: boolean;
      x: number;
      y: number;
      r: number;
      stay: number;
    }
  | { kind: 'pool'; until: number; x: number; y: number; r: number }
  | {
      kind: 'ring';
      x: number;
      y: number;
      speed: number;
      /** 틈의 가운데 방향들과 틈 너비의 절반(rad) */
      gaps: number[];
      half: number;
      hit: boolean;
    }
  | { kind: 'flood'; at: number; spots: Spot[]; r: number }
  /** 숨결: at에 (x, y)에서 터진다. spots = 뒤에 숨을 기둥 */
  | { kind: 'breath'; at: number; x: number; y: number; spots: Spot[]; r: number }
  /** 번개 그물: 구슬들과, 다음에 번개가 흐르는 시각과 남은 번 */
  | {
      kind: 'web';
      at: number;
      spots: Spot[];
      r: number;
      half: number;
      every: number;
      left: number;
      stun: number;
    }
  /** 장막: (nx, ny) 쪽으로 밀려간다. gap은 가로 방향으로 틈의 한가운데 */
  | { kind: 'wall'; nx: number; ny: number; speed: number; gap: number; half: number; hit: boolean }
  /** 뒤늦게 따라오는 내 그림자. path는 아직 안 걸은 길 */
  | {
      kind: 'shade';
      until: number;
      lag: number;
      r: number;
      path: { t: number; x: number; y: number }[];
    }
  /** 흩어진 불씨. until까지는 튀어나가고, 그 뒤로 적에게 기어 돌아간다 */
  | {
      kind: 'coal';
      x: number;
      y: number;
      vx: number;
      vy: number;
      until: number;
      r: number;
      speed: number;
      heal: number;
    }
  /** 가장자리를 잠근 불길. from에서 margin까지 번진다 */
  | { kind: 'edge'; until: number; from: number; margin: number }
  /** 끈끈한 거미줄. 다치지는 않고 걸음이 느려진다 */
  | { kind: 'silk'; until: number; x: number; y: number; r: number }
  /** 곧 튕길 줄들. aim이면 born에 내가 선 자리를 지나도록 정해진다 */
  | { kind: 'strand'; at: number; aim: boolean; lines: [Spot, Spot][]; half: number }
  /** 싸움터를 가로지른 이무기의 몸통. born부터 grow 동안 a에서 b로 뻗는다 */
  | { kind: 'body'; until: number; grow: number; a: Spot; b: Spot; half: number }
  /** 떠 있는 여의주. at에 벼락을 부르고 left번 부르면 돌아간다 */
  | {
      kind: 'orb';
      x: number;
      y: number;
      r: number;
      hp: number;
      shell: number;
      at: number;
      every: number;
      left: number;
      delay: number;
      blast: number;
      stun: number;
      heal: number;
    }
  /** 뒤따르는 그림자: at부터 until까지 a에서 b로 달린다 */
  | {
      kind: 'ghost';
      at: number;
      until: number;
      a: Spot;
      b: Spot;
      r: number;
      hit: boolean;
      /** 달려오는 부하면 그 적의 ID(M9-20c) */
      mate?: string;
    }
  /** 떠도는 달빛. at부터 until까지 이 밖은 어둠이다. (tx, ty) 쪽으로 흘러간다 */
  | {
      kind: 'moon';
      at: number;
      until: number;
      x: number;
      y: number;
      tx: number;
      ty: number;
      r: number;
      speed: number;
    }
  /** 한가운데의 소용돌이. at부터 until까지 끌어당긴다 */
  | { kind: 'whirl'; at: number; until: number; x: number; y: number; r: number; pull: number }
  /** 차례로 터지는 바닥(M9-20c). 칸마다 at에 터진다 */
  | { kind: 'tiles'; tiles: Tile[] }
  /** 조여 오는 올가미(M9-20c). born에 내가 선 자리를 두르고 at부터 from에서 안으로 조인다 */
  | {
      kind: 'noose';
      at: number;
      follow: boolean;
      x: number;
      y: number;
      from: number;
      speed: number;
      gap: number;
      half: number;
      hit: boolean;
    }
  /** 꺼졌거나 켜진 등불들. at에 어둠이 덮친다 */
  | { kind: 'lamps'; at: number; lamps: (Spot & { lit: boolean })[]; r: number; stun: number }
);

export interface Spot {
  x: number;
  y: number;
}

/** 바닥 한 칸과, 몇 번째로 언제 터지는지 */
export interface Tile extends Spot {
  w: number;
  h: number;
  turn: number;
  at: number;
}

export interface DuelState {
  /** 판이 흐른 시간(ms) */
  t: number;
  outcome: 'playing' | 'won' | 'lost';
  me: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    /** 바라보는 방향(rad) */
    dir: number;
    moving: boolean;
    /** 이 시각까지 맞지 않는다 */
    safeUntil: number;
    /** 휘두르는 중: 시작 시각, 맞는 판정을 했는지 */
    swing: Swing | null;
    /** 힘을 모으기 시작한 시각(공격을 누르고 있는 동안) */
    chargeAt: number | null;
    dash: { until: number; dx: number; dy: number; cut?: boolean } | null;
    /** 다음에 구를 수 있는 시각 */
    dashReadyAt: number;
    /** 구르기 하나하나가 돌아오는 시각(보통 하나, '두 번 구르기'면 둘) */
    dashSlots: number[];
    /** 구르기를 누른 때. 조금 일찍 눌러도 되는 순간에 구른다 */
    dashBufferedAt: number;
    /** 마우스로 겨누는 쪽. 없으면 적을 알아서 겨눈다 */
    aim: number | null;
    /** 구르는 덕에 안 맞는 시각까지 */
    rollSafeUntil: number;
    /** 이 시각까지 다음 한 대가 세다(틈새 치기) */
    counterUntil: number;
    /** 이 시각까지 다음 한 대가 세다(달 이빨) */
    fangUntil: number;
    /** 모아치기의 메아리가 들어갈 때와 방향 */
    echo: { at: number; dir: number } | null;
    /** 빠른 칼이 한 번 더 벨 때(M9-20b) */
    again: { at: number; dir: number; power: number } | null;
    /** 모아치기가 남긴 불길. next = 다음에 태울 때 */
    flames: { x: number; y: number; until: number; next: number }[];
    /** 지금까지 맞힌 치기의 수(번개 촉) */
    hits: number;
    /** 안개 옷이 대신 맞은 횟수 */
    warded: number;
    /** 이 싸움에서 다시 일어난 적이 있다 */
    risen: boolean;
    /** 조금 일찍 누른 공격을 기억하는 시각 */
    bufferedAt: number;
    throwReadyAt: number;
    /** 방패를 든 때와 내리는 때 */
    guard: { at: number; until: number } | null;
    /** 이번 간격에 딱 맞춰 막아 상대를 흔들 시간(ms). 하던 동작을 다 셈한 뒤에 듣는다 */
    stagger: number;
    throwBufferedAt: number;
    /** 남은 먹을 것·화약 수 */
    food: number;
    bombs: number;
    /** 밀려나는 빠르기(px/초) */
    kx: number;
    ky: number;
  };
  foe: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    dir: number;
    phase: 'gap' | 'windup' | 'act' | 'recover' | 'stunned';
    /** 지금 단계가 시작한 시각과 끝나는 시각 */
    from: number;
    until: number;
    queue: string[];
    /** 겨냥한 곳(덮치기)과 뛰기 시작한 곳 */
    tx: number;
    ty: number;
    sx: number;
    sy: number;
    /** 돌진 방향과 남은 튕김 */
    vx: number;
    vy: number;
    bounces: number;
    /** 둔갑한 가짜들이 선 자리 */
    twins: Spot[];
    /** 안개에 숨어 덮치는 중: 남은 번, 날아들기 시작하는 시각과 다 지나가는 시각 */
    dive: { left: number; at: number; until: number } | null;
    /** 지난번에 불길을 남긴 자리 */
    trail: Spot;
    /** 이번 돌진에서 이미 맞혔다 */
    struck: boolean;
    /** 쉬다가 돌에 맞았다(이번에는 회복하지 못한다) */
    spoiled: boolean;
    /** 걸어 다닐 때 도는 쪽 */
    side: 1 | -1;
    /** 붙은 불(불씨 날): 남은 번, 다음에 타는 시각, 한 번의 피해 */
    burn: { left: number; at: number; damage: number } | null;
    enraged: boolean;
    /** 몇째 고비인가: 0 처음, 1 화남, 2 마지막 */
    stage: number;
    /** 껍질에 남은 단단함(굳은 동안만) */
    shell: number;
    /** 제 그림자가 따로 움직이는 동안 */
    echo: { until: number; lag: number; mul: number } | null;
    phraseCount: number;
    lastPhrase: number;
  };
  /** 함께 온 동료. 맞지 않는다 */
  pet: {
    x: number;
    y: number;
    readyAt: number;
    /** 재주를 시작한 시각과 효과가 끝나는 시각 */
    from: number;
    until: number;
    /** 들이받으러 달려가는 중(닿으면 끝) */
    rushing: boolean;
    /** 불새가 이미 되살렸다 */
    revived: boolean;
    /** 자라며 얻은 힘(M9-04): 뒤이어 때릴 시각, 내 피해가 커진 끝, 막아 줄 횟수 */
    afterAt: number | null;
    furyUntil: number;
    /** 이때까지 준비하는 첫 공격을 멈춘다 */
    stopUntil: number;
    /** 그때 넘어뜨리는 시간 */
    stopMs: number;
    shield: number;
    /** 모은 기운(0~1)과, 이미 흘린 것으로 친 구르기(M9-05) */
    energy: number;
    rolled: number;
    /** 신난 동안 더해지는 내 피해 */
    fury: number;
    /** 터뜨리는 중인 큰 재주: 몇째, 시작한 때, 때린 횟수 */
    burst: { index: number; from: number; done: number } | null;
    /** 나를 태우고 있다. 재주를 부리러 간 동안은 내려서 있다가 돌아오면 다시 탄다 */
    riding: boolean;
  } | null;
  /** 내보내고 불러들이는 펫들(M9-70) */
  pack: Pack | null;
  /** 내보낸 펫이 나에게 준 것(M9-73) */
  grace: { shield: number; fury: number; furyUntil: number; revived: boolean };
  /** 달 토끼가 시간을 멈춘 동안(M9-80b) */
  hold: Hold | null;
  /** 아직 밟지 않은 덫 */
  trap: { x: number; y: number } | null;
  /** 보스 곁의 졸개(M9-101 라) */
  crew: Crew | null;
  /** 지금 보이는 급소: 적에게서 본 방향과 사라지는 시각 */
  vital: { dir: number; until: number } | null;
  /** 지금까지 보인 급소의 수 */
  vitals: number;
  shots: Projectile[];
  hazards: Hazard[];
  hazardCount: number;
  /** 내가 던진 돌 */
  rocks: Projectile[];
  hitsTaken: number;
  /** 화면 효과용. 매 간격 비운다 */
  events: DuelEvent[];
  /** 무기에 든 넋(M9-104). 없으면 아무것도 바뀌지 않는다 */
  soul?: DuelSoul;
  body?: DuelBody;
  /** 진화한 나(M9-87) */
  evo?: DuelEvo;
}

/** 무기에 새긴 버릇을 얹은 싸움 규칙(M8-01). 버릇이 없으면 그대로 */
export function withTrait(config: CombatConfig, trait: TraitDef | null): CombatConfig {
  if (!trait) return config;
  const {
    charge = 1,
    heavy = 1,
    throw: stone = 1,
    throwCooldown = 1,
    safe = 1,
    open = 1,
    burn,
    spark,
  } = trait.mods;
  const { player } = config;
  return {
    ...config,
    player: {
      ...player,
      chargeMs: Math.round(player.chargeMs * charge),
      openMul: player.openMul * open,
      dash: { ...player.dash, safeMs: Math.round(player.dash.safeMs * safe) },
      throw: {
        ...player.throw,
        damage: Math.round(player.throw.damage * stone),
        cooldownMs: Math.round(player.throw.cooldownMs * throwCooldown),
      },
    },
    weapons: config.weapons.map((w) => ({
      ...w,
      heavy: { ...w.heavy, damage: Math.round(w.heavy.damage * heavy) },
    })),
    ...(burn && { burn }),
    ...(spark && { spark }),
  };
}

/** 곧 맞을 자리. 화면은 바닥에 칠하고 봇은 피한다 */
export type Threat =
  | {
      kind: 'circle';
      x: number;
      y: number;
      r: number;
      progress: number;
      /** 이쪽 앞만 때린다(rad, M9-70) */
      front?: number;
      /** 이 안쪽은 안전하다(M9-87) */
      hole?: number;
      /** 떨어지는 것이나 고인 것이면 그 그림과 차례 */
      emoji?: string;
      hazard?: number;
      pool?: boolean;
      /** 따라오는 그림자 */
      shade?: boolean;
      /** 기어 다니는 불씨 */
      coal?: boolean;
      /** 끌어당기는 소용돌이의 한가운데 */
      whirl?: boolean;
    }
  | {
      kind: 'ring';
      x: number;
      y: number;
      r: number;
      gaps: number[];
      half: number;
      speed: number;
      progress: number;
      emoji: string;
      /** 아직 퍼지지 않았다. 틈이 열릴 쪽만 먼저 보인다 */
      soon: boolean;
      /** 밖에서 안으로 조여 온다 */
      inward?: true;
      hazard?: number;
    }
  /** 차례로 터질 칸 가운데 아직 안 터진 것. next면 바로 다음 차례다 */
  | { kind: 'tile'; tile: Tile; next: boolean; progress: number; emoji: string; hazard: number }
  /** 동그라미 밖이 모두 위험하다 */
  | {
      kind: 'flood';
      spots: Spot[];
      r: number;
      progress: number;
      emoji: string;
      hazard: number;
      /** 붉은 빛 대신 어둠으로 그린다 */
      moon?: true;
      /** 등불이 지키는 자리. 아직 하나도 안 켰으면 spots가 비어 있다 */
      lamps?: true;
    }
  /** 기둥 뒤를 뺀 모두가 위험하다. (x, y)는 숨결이 나오는 곳 */
  | {
      kind: 'breath';
      x: number;
      y: number;
      spots: Spot[];
      r: number;
      progress: number;
      hazard: number;
    }
  /** 밀려오는 장막. at은 (nx, ny) 쪽으로 잰 자리, soon이면 아직 오지 않고 틈만 보인다 */
  | {
      kind: 'wall';
      nx: number;
      ny: number;
      at: number;
      gap: number;
      half: number;
      speed: number;
      progress: number;
      emoji: string;
      soon: boolean;
      hazard: number;
    }
  /** 가장자리의 불길: 지금 잠긴 너비 inset과 앞으로 잠길 너비 to */
  | { kind: 'edge'; inset: number; to: number; progress: number; emoji: string; hazard: number }
  | {
      kind: 'lane';
      hazard?: number;
      x: number;
      y: number;
      dx: number;
      dy: number;
      half: number;
      /** 보여 줄 길이(돌진은 벽까지) */
      length: number;
      progress: number;
      /** 도는 줄기에 늘어놓을 그림 */
      emoji?: string;
      /** 길을 막고 누운 몸통. 따로 그린다 */
      body?: true;
    };

function find<T extends { id: string }>(list: readonly T[], id: string): T {
  const found = list.find((v) => v.id === id);
  if (!found) throw new Error(`없는 전투 데이터입니다: ${id}`);
  return found;
}

export const duelEnemy = (p: DuelPlan): CombatEnemy => find(p.config.enemies, p.enemyId);
export const duelWeapon = (p: DuelPlan): CombatWeapon => find(p.config.weapons, p.weaponId);
export const duelGear = (p: DuelPlan): { hp: number; attackMul: number } =>
  p.kit ? { hp: p.kit.maxHp, attackMul: p.kit.attackMul } : find(p.config.gears, p.gearId);

/** 동료의 재주가 지금 듣고 있는가 */
export const trickOn = (p: DuelPlan, s: DuelState, kind: DuelPet['kind']) =>
  s.pet !== null && p.kit?.pet?.kind === kind && s.t < s.pet.until;

/** 적이 노리는 것: 짖는 동료가 있으면 그쪽 */
const prey = (p: DuelPlan, s: DuelState): { x: number; y: number } =>
  s.pack ? preySpot(s) : s.pet && trickOn(p, s, 'bark') ? s.pet : s.me;

/** 펫 팀에게 빌려주는 손(M9-70) */
const handsOf = (p: DuelPlan, s: DuelState): PackHands => ({
  r: duelEnemy(p).radius,
  arena: ARENA,
  floor: (ms) => floor(p, s, ms),
  reaim: () => aimAt(p, s),
  hurtFoe: (amount) => {
    if (s.hold) {
      const m = s.pack!.mates[s.hold.i]!;
      const a = Math.atan2(m.y - s.foe.y, m.x - s.foe.x);
      const off = duelEnemy(p).radius * 0.7;
      return stamp(s, amount, 'mate', s.foe.x + Math.cos(a) * off, s.foe.y + Math.sin(a) * off);
    }
    s.foe.hp = Math.max(lifeOf(s), s.foe.hp - amount);
    if (s.foe.hp <= 0) s.outcome = 'won';
  },
  mul: p.foe?.damage ?? 1,
  attack: foeMove(p, s).kind !== 'rest',
  give: (gifts) => grace(p, s, gifts),
});

/** 온 바닥을 덮어 피할 데가 얼마 없는 것 */
const WIDE: ReadonlySet<Hazard['kind']> = new Set([
  'flood',
  'breath',
  'lamps',
  'tiles',
  'noose',
  'body',
]);
/** 졸개가 보스와 나를 건드리는 손 */
function crewHands(p: DuelPlan, s: DuelState): CrewHands {
  const { foe } = s;
  const enemy = duelEnemy(p);
  const { kind } = foeMove(p, s);
  const acts = foe.phase === 'act';
  const stings = enemy.moves.flatMap((m) => ('damage' in m ? [m.damage] : []));
  return {
    r: enemy.radius,
    meR: p.config.player.radius,
    arena: ARENA,
    sting: stings.reduce((a, b) => a + b, 0) / Math.max(1, stings.length),
    away: foeIsAway(s) || foe.twins.length > 0 || (acts && kind === 'leap'),
    charging: acts && kind === 'charge',
    busy: s.hazards.some((h) => WIDE.has(h.kind)),
    firm: foe.twins.length > 0 || foe.dive !== null || (acts && kind === 'veil'),
    sweeping: !!(s.pet?.burst || s.pack?.all),
    hurtMe: (amount, x, y) => hurtMe(p, s, amount, x, y),
    hitFoe: (mul) => {
      const hard = foeIsCurled(p, s) || foeIsCrusted(p, s);
      const amount = dealt(p, s, duelWeapon(p).light.damage * mul, hard);
      foe.hp = Math.max(lifeOf(s), foe.hp - amount);
      const open = foeIsOpen(p, s);
      s.events.push({ type: 'hit', x: foe.x, y: foe.y, amount, heavy: mul > 2, open });
      if (foe.hp <= 0) s.outcome = 'won';
    },
    floor: (ms) => floor(p, s, ms),
  };
}

/** 내보낸 펫이 재주를 부리며 나에게 주는 것. 쌓이지는 않는다 */
function grace(p: DuelPlan, s: DuelState, { strike, fury, shield, heal }: MateGifts): void {
  const { me, foe, grace: g } = s;
  if (denOf(p, 'buddy') > 0) {
    refreshDash(s);
    me.throwReadyAt = 0;
  }
  if (fury) {
    g.fury = fury;
    g.furyUntil = s.t + FURY_MS;
  }
  if (shield) g.shield = Math.max(g.shield, shield);
  if (heal && me.hp < me.maxHp) mend(s, me.maxHp * heal);
  if (!strike) return;
  s.events.push({ type: 'after', x: foe.x, y: foe.y });
  handsOf(p, s).hurtFoe(
    Math.max(1, Math.round(duelWeapon(p).heavy.damage * duelGear(p).attackMul * strike)),
  );
}
function mend(s: DuelState, heal: number): void {
  const amount = Math.min(s.me.maxHp - s.me.hp, Math.max(1, Math.ceil(heal)));
  s.me.hp += amount;
  s.events.push({ type: 'eat', amount });
}

/** 손이 닿을 만큼 가까운 여의주 */
const orbsBy = (s: DuelState): Spot[] =>
  s.hazards.filter(
    (h) => h.kind === 'orb' && Math.hypot(h.x - s.me.x, h.y - s.me.y) < 90,
  ) as Spot[];

/** 손이 닿을 만큼 가까운, 아직 꺼진 등불 */
const lampsBy = (s: DuelState): Spot[] =>
  s.hazards.flatMap((h) =>
    h.kind === 'lamps'
      ? h.lamps.filter((v) => !v.lit && Math.hypot(v.x - s.me.x, v.y - s.me.y) < 90)
      : [],
  );

/** 시간이 멈춘 동안 손이 닿을 만큼 가까운 불덩이(M9-80b) */
const firesBy = (s: DuelState): Spot[] =>
  !s.hold || !catching(s.hold)
    ? []
    : (s.hazards.filter(
        (h) => h.kind === 'mark' && s.t >= h.born && Math.hypot(h.x - s.me.x, h.y - s.me.y) < 80,
      ) as Spot[]);

/** 내가 겨누는 것: 둔갑했으면 가장 가까운 것(진짜인지 모른다) */
export const markOf = (s: DuelState): Spot =>
  [...s.foe.twins, ...orbsBy(s), ...lampsBy(s), ...firesBy(s)].reduce<Spot>(
    (near, x) =>
      Math.hypot(x.x - s.me.x, x.y - s.me.y) < Math.hypot(near.x - s.me.x, near.y - s.me.y)
        ? x
        : near,
    s.foe,
  );

const talentsOf = (p: DuelPlan): DuelTalents => p.kit?.talents ?? NO_TALENTS;
const denOf = (p: DuelPlan, stat: DenStat): number => talentsOf(p).den?.[stat] ?? 0;

/** 다음에 먹을 것(없으면 null) */
export function nextFood(p: DuelPlan, s: DuelState): { emoji: string; heal: number } | null {
  if (s.me.food <= 0) return null;
  if (!p.kit) return p.config.food;
  return p.kit.foods[p.kit.foods.length - s.me.food] ?? null;
}

export const foeMove = (p: DuelPlan, s: DuelState): CombatMove =>
  s.foe.queue[0] === SWEEP_ID
    ? sweepMove(duelEnemy(p).radius)
    : find(duelEnemy(p).moves, s.foe.queue[0]!);

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** 지금 때리면 피해가 큰가 */
export function foeIsOpen(p: DuelPlan, s: DuelState): boolean {
  if (s.foe.phase === 'stunned') return true;
  if (s.foe.phase !== 'recover') return false;
  const move = foeMove(p, s);
  // 휘파람을 불어도 올 부하가 없으면 두리번거린다
  return move.kind === 'band' ? !p.band?.length : move.open === true;
}

/** 안개에 숨어 아직 덮쳐 오지 않았다. 싸움터 밖이라 맞지 않는다 */
export const foeIsAway = (s: DuelState) =>
  s.evo?.under === true || (s.foe.dive !== null && s.t < s.foe.dive.at);

/** 배 속에 갇혔는가(M8-11a) */
export const isSwallowed = (p: DuelPlan, s: DuelState) =>
  foeIsAway(s) && foeMove(p, s).kind === 'leap';

/** 껍질을 두르고 달아오르는 중인가 */
export const foeIsCrusted = (p: DuelPlan, s: DuelState) =>
  s.foe.phase === 'act' && foeMove(p, s).kind === 'crust';

/** 지금 때리면 되레 아픈가(몸을 말았다) */
export const foeIsCurled = (p: DuelPlan, s: DuelState) =>
  s.foe.phase === 'act' && foeMove(p, s).kind === 'curl';

export const chargeRatio = (p: DuelPlan, s: DuelState) =>
  s.me.chargeAt === null
    ? 0
    : clamp(
        (s.t - s.me.chargeAt) /
          ((s.soul ? soulChargeMs(s.soul) : p.config.player.chargeMs) * (1 - denOf(p, 'charge'))),
        0,
        1,
      );

/** 바뀐 몸에 빌려주는 것 */
const bodyHands = (p: DuelPlan, s: DuelState): BodyHands => {
  const { foe } = s;
  const { light } = duelWeapon(p);
  const dirTo = () => Math.atan2(foe.y - s.me.y, foe.x - s.me.x);
  return {
    t: s.t,
    me: s.me,
    myR: p.config.player.radius,
    foe,
    foeR: duelEnemy(p).radius,
    away:
      foeIsAway(s) ||
      (foe.phase === 'act' && foeMove(p, s).kind === 'leap' && !s.hold) ||
      s.outcome !== 'playing',
    room: ARENA,
    flames: [
      ...s.me.flames.map((f) => ({ x: f.x, y: f.y, r: FLAME_RADIUS })),
      ...(foe.burn ? [{ x: foe.x, y: foe.y, r: duelEnemy(p).radius }] : []),
    ],
    wound: (mul) => landOn(p, s, { ...light, damage: light.damage * mul, push: 0 }, false, dirTo()),
    stun: (ms) => {
      if (s.outcome !== 'playing' || foe.phase === 'stunned') return;
      foe.queue = foe.queue.slice(0, 1);
      setPhase(s, 'stunned', ms);
    },
    burn: (ms) => {
      const left = Math.round(ms / BURN_MS);
      const damage = Math.max(1, Math.round(light.damage * duelGear(p).attackMul * BODY_BURN));
      // 이미 더 뜨겁게 타고 있으면 그대로
      if (foe.burn && foe.burn.left * foe.burn.damage >= left * damage) return;
      foe.burn = { left, at: foe.burn?.at ?? s.t + BURN_MS, damage };
    },
    tell: (e) => s.events.push({ type: 'body', e }),
  };
};
/** 입에서 나온 불이 한 번 태울 때마다 가볍게의 이만큼 */
const BODY_BURN = 0.2;

/** 넋의 짓에 빌려주는 것 */
const soulHands = (p: DuelPlan, s: DuelState): SoulHands => {
  const { foe } = s;
  const act = foe.phase === 'act' ? foeMove(p, s).kind : null;
  return {
    t: s.t,
    me: s.me,
    myR: p.config.player.radius,
    foe,
    foeR: duelEnemy(p).radius,
    mark: markOf(s),
    away: foeIsAway(s) || (act === 'leap' && !s.hold) || s.outcome !== 'playing',
    // 방향이 굳은 뒤로는 이미 달리는 것으로 친다: 조금 일찍 떼도 맞받아진다
    charging:
      act === 'charge' ||
      (foe.phase === 'windup' &&
        foeMove(p, s).kind === 'charge' &&
        s.t > foe.from + (foe.until - foe.from) * 0.6),
    open: (x, y, r) =>
      x >= ARENA.left + r && x <= ARENA.right - r && y >= ARENA.top + r && y <= ARENA.bottom - r,
    // 지금 모아치기에 걸린 것이 그대로 듣는다. 밀치지만 않는다
    wound: (mul) => {
      const { heavy } = duelWeapon(p);
      // 창끝 갈래: 닿는 거리의 끝에서 맞혔으면
      const d = s.soul?.deed;
      const gone = d?.line ? Math.hypot(foe.x - d.line.from.x, foe.y - d.line.from.y) : d?.gone;
      const tip = d && gone! >= d.far * TIP_FROM ? pathOf(p, 'tip') : 0;
      if (tip > 0) s.events.push({ type: 'tip', x: foe.x, y: foe.y });
      const strike = { ...heavy, damage: heavy.damage * mul * (1 + tip), push: 0 };
      landOn(p, s, strike, true, Math.atan2(foe.y - s.me.y, foe.x - s.me.x));
    },
    ring: () => {
      if (s.outcome !== 'playing') return;
      const { heavy } = duelWeapon(p);
      const { heavyEcho, flame } = talentsOf(p);
      const dir = Math.atan2(foe.y - s.me.y, foe.x - s.me.x);
      if (heavyEcho > 0) s.me.echo = { at: s.t + ECHO_MS, dir };
      if (flame > 0) leaveFlame(s, foe.x, foe.y);
      afterSwing(p, s, heavy, true, dir);
    },
    stun: (ms) => {
      if (s.outcome !== 'playing') return;
      foe.queue = foe.queue.slice(0, 1);
      setPhase(s, 'stunned', ms);
    },
    tell: (e) => s.events.push({ type: 'soul', e }),
  };
};

/** 던지는 방향들 */
function throwAngles(move: { count: number; spread: number }, dir: number): number[] {
  const spread = (move.spread * Math.PI) / 180;
  return Array.from({ length: move.count }, (_, i) => {
    if (move.count === 1) return dir;
    return dir + spread * (move.spread >= 360 ? i / move.count : i / (move.count - 1) - 0.5);
  });
}

/** 고리의 두께와 처음 크기 */
export const RING_WIDTH = 16;
/** 다음 겹의 틈을 미리 보여 주는 시간 */
const RING_TELL = 600;
const ringRadius = (p: DuelPlan, ageMs: number, speed: number) =>
  duelEnemy(p).radius + (speed * Math.max(0, ageMs)) / 1000;

/** 번개가 흐르기 앞서 줄이 달아오르는 시간, 장막이 오기 앞서 틈을 보여 주는 시간 */
const WEB_TELL = 850;
const WALL_TELL = 800;

/** 가장자리가 잠기기 앞서 보여 주는 시간과 다 번지는 시간 */
const EDGE_TELL = 1_100;
const EDGE_GROW = 1_400;
const edgeInset = (
  s: DuelState,
  h: { born: number; until: number; from: number; margin: number },
) => h.from + (h.margin - h.from) * clamp((s.t - h.born) / EDGE_GROW, 0, 1);

/** 불씨의 크기와 튀어나가는 시간 */
const COAL_RADIUS = 11;
const COAL_FLY_MS = 650;

/** 그물의 줄: 이웃한 구슬끼리 */
export const webLinks = (spots: readonly Spot[]): [Spot, Spot][] =>
  spots.map((a, i) => [a, spots[(i + 1) % spots.length]!]);

/** (nx, ny) 쪽으로 잰 싸움터의 두 끝 */
const span = (nx: number, ny: number): [number, number] =>
  nx > 0
    ? [ARENA.left, ARENA.right]
    : nx < 0
      ? [-ARENA.right, -ARENA.left]
      : ny > 0
        ? [ARENA.top, ARENA.bottom]
        : [-ARENA.bottom, -ARENA.top];

/** 올가미가 지금 얼마나 조여 왔는지 */
const nooseRadius = (s: DuelState, h: { at: number; from: number; speed: number }) =>
  h.from - (h.speed * Math.max(0, s.t - h.at)) / 1000;
/** 이만큼 조이면 풀린다 */
const NOOSE_END = 8;

const wallAt = (s: DuelState, w: { nx: number; ny: number; speed: number; born: number }) =>
  span(w.nx, w.ny)[0] + (w.speed * Math.max(0, s.t - w.born)) / 1000;

/** 겹마다 틈이 어느 쪽인가. 내가 선 쪽에서 turn만큼 비켜난 곳부터 돌아간다 */
const ringGaps = (move: Extract<CombatMove, { kind: 'ring' }>, s: DuelState, i: number) =>
  Array.from(
    { length: move.gaps },
    (_, k) =>
      s.foe.dir + ((s.foe.side * move.turn * (i + 1) + (360 / move.gaps) * k) * Math.PI) / 180,
  );

const inGap = (a: number, gaps: readonly number[], half: number) =>
  gaps.some((g) => angleDiff(a, g) <= half);

/** 도는 줄기들의 방향 */
const armAngles = (arms: number, dir: number) =>
  Array.from({ length: arms }, (_, i) => dir + (i / arms) * Math.PI * 2);

/** 곧 다칠 자리: 적이 하려는 것과, 이미 손을 떠난 것 */
export const threats = (p: DuelPlan, s: DuelState): Threat[] => [
  ...hazardThreats(p, s),
  ...foeThreats(p, s),
  ...crewThreats(s),
];

/** 지나가는 몸통의 앞 끝 */
export function bodyTip(s: DuelState, h: { born: number; grow: number; a: Spot; b: Spot }): Spot {
  const k = clamp((s.t - h.born) / Math.max(1, h.grow), 0, 1);
  return { x: h.a.x + (h.b.x - h.a.x) * k, y: h.a.y + (h.b.y - h.a.y) * k };
}

/** 숨결이 닿지 않는지: from에서 볼 때 기둥 뒤에 있다. 기둥 옆에 바짝 붙어도 봐준다 */
export const isCovered = (at: Spot, from: Spot, spots: readonly Spot[], r: number): boolean =>
  spots.some((v) => {
    const far = Math.max(1, Math.hypot(v.x - from.x, v.y - from.y));
    const [dx, dy] = [(v.x - from.x) / far, (v.y - from.y) / far];
    const [rx, ry] = [at.x - from.x, at.y - from.y];
    return rx * dx + ry * dy > far - r * 0.3 && Math.abs(ry * dx - rx * dy) <= r;
  });

/** 뒤따르는 그림자가 지금 있는 곳 */
export function ghostAt(s: DuelState, h: { at: number; until: number; a: Spot; b: Spot }): Spot {
  const k = clamp((s.t - h.at) / Math.max(1, h.until - h.at), 0, 1);
  return { x: h.a.x + (h.b.x - h.a.x) * k, y: h.a.y + (h.b.y - h.a.y) * k };
}

function hazardThreats(p: DuelPlan, s: DuelState): Threat[] {
  const list: Threat[] = [];
  for (const h of s.hazards) {
    const { emoji } = h;
    if (h.kind === 'web') {
      // 번개가 흐르기 조금 앞서 줄이 달아오른다
      const progress = 1 - (h.at - s.t) / WEB_TELL;
      if (progress < 0) continue;
      for (const [a, b] of webLinks(h.spots)) {
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const [dx, dy] = [(b.x - a.x) / length, (b.y - a.y) / length];
        list.push({ kind: 'lane', ...a, dx, dy, half: h.half, length, progress, hazard: h.id });
      }
      continue;
    }
    if (h.kind === 'wall') {
      const wait = h.born - s.t;
      if (wait > WALL_TELL) continue;
      const { nx, ny, gap, half, speed, id } = h;
      const progress = clamp(1 - wait / WALL_TELL, 0, 1);
      const at = wallAt(s, h);
      list.push({
        kind: 'wall',
        nx,
        ny,
        at,
        gap,
        half,
        speed,
        progress,
        emoji,
        soon: wait > 0,
        hazard: id,
      });
      continue;
    }
    if (h.kind === 'coal') {
      const { x, y, r } = h;
      list.push({ kind: 'circle', x, y, r, progress: 1, emoji, hazard: h.id, coal: true });
      continue;
    }
    if (h.kind === 'silk' || h.kind === 'orb') continue;
    if (h.kind === 'body') {
      const { a, half } = h;
      const tip = bodyTip(s, h);
      const length = Math.hypot(tip.x - a.x, tip.y - a.y);
      if (length < 1) continue;
      const [dx, dy] = [(tip.x - a.x) / length, (tip.y - a.y) / length];
      list.push({
        kind: 'lane',
        ...a,
        dx,
        dy,
        half,
        length,
        progress: 1,
        hazard: h.id,
        body: true,
      });
      continue;
    }
    if (h.kind === 'ghost') {
      const { x, y } = ghostAt(s, h);
      const length = Math.hypot(h.b.x - x, h.b.y - y);
      if (length < 1) continue;
      const [dx, dy] = [(h.b.x - x) / length, (h.b.y - y) / length];
      const progress = clamp((s.t - h.born) / Math.max(1, h.at - h.born), 0, 1);
      list.push({ kind: 'lane', x, y, dx, dy, half: h.r, length, progress, hazard: h.id });
      continue;
    }
    if (h.kind === 'moon') {
      const progress = clamp((s.t - h.born) / Math.max(1, h.at - h.born), 0, 1);
      const spots = [{ x: h.x, y: h.y }];
      list.push({ kind: 'flood', spots, r: h.r, progress, emoji, hazard: h.id, moon: true });
      continue;
    }
    if (h.kind === 'lamps') {
      const progress = clamp((s.t - h.born) / Math.max(1, h.at - h.born), 0, 1);
      const spots = h.lamps.filter((v) => v.lit).map(({ x, y }) => ({ x, y }));
      list.push({ kind: 'flood', spots, r: h.r, progress, emoji, hazard: h.id, lamps: true });
      continue;
    }
    if (h.kind === 'whirl') {
      const progress = clamp((s.t - h.born) / Math.max(1, h.at - h.born), 0, 1);
      const { x, y, r } = h;
      list.push({ kind: 'circle', x, y, r, progress, emoji, hazard: h.id, whirl: true });
      continue;
    }
    if (h.kind === 'tiles') {
      const first = Math.min(...h.tiles.map((v) => v.at));
      for (const tile of h.tiles) {
        const progress = clamp((s.t - h.born) / Math.max(1, tile.at - h.born), 0, 1);
        list.push({
          kind: 'tile',
          tile,
          next: tile.at === first,
          progress,
          emoji,
          hazard: h.id,
        });
      }
      continue;
    }
    if (h.kind === 'noose') {
      if (h.follow) continue;
      const { x, y, gap, half, speed } = h;
      const soon = s.t < h.at;
      const progress = clamp((s.t - h.born) / Math.max(1, h.at - h.born), 0, 1);
      list.push({
        kind: 'ring',
        x,
        y,
        r: nooseRadius(s, h),
        gaps: [gap],
        half,
        speed,
        progress,
        emoji,
        soon,
        inward: true,
        hazard: h.id,
      });
      continue;
    }
    if (h.kind === 'breath') {
      const progress = clamp((s.t - h.born) / Math.max(1, h.at - h.born), 0, 1);
      const { x, y, spots, r } = h;
      list.push({ kind: 'breath', x, y, spots, r, progress, hazard: h.id });
      continue;
    }
    if (h.kind === 'strand') {
      if (s.t < h.born) continue;
      const progress = clamp((s.t - h.born) / Math.max(1, h.at - h.born), 0, 1);
      for (const [a, b] of h.lines) {
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const [dx, dy] = [(b.x - a.x) / length, (b.y - a.y) / length];
        list.push({ kind: 'lane', ...a, dx, dy, half: h.half, length, progress, hazard: h.id });
      }
      continue;
    }
    if (h.kind === 'edge') {
      const inset = edgeInset(s, h);
      const progress = clamp(1 - (h.born - s.t) / EDGE_TELL, 0, 1);
      list.push({ kind: 'edge', inset, to: h.margin, progress, emoji, hazard: h.id });
      continue;
    }
    if (h.kind === 'shade') {
      const progress = clamp((s.t - h.born) / h.lag, 0, 1);
      const { x, y } = h.path[0] ?? s.me;
      if (s.t >= h.born)
        list.push({ kind: 'circle', x, y, r: h.r, progress, hazard: h.id, shade: true });
      continue;
    }
    const { x, y } = h.kind === 'flood' ? h.spots[0]! : h;
    if (s.t < h.born) {
      // 붙어 있어도 다음 겹의 틈을 찾아갈 수 있게 미리 보여 준다
      if (h.kind !== 'ring' || h.born - s.t > RING_TELL) continue;
      const { gaps, half, speed, id } = h;
      const progress = 1 - (h.born - s.t) / RING_TELL;
      const r = duelEnemy(p).radius;
      list.push({
        kind: 'ring',
        x,
        y,
        r,
        gaps,
        half,
        speed,
        progress,
        emoji,
        soon: true,
        hazard: id,
      });
      continue;
    }
    if (h.kind === 'mark') {
      const progress = clamp((s.t - h.born) / Math.max(1, h.at - h.born), 0, 1);
      list.push({ kind: 'circle', x, y, r: h.r, progress, emoji, hazard: h.id });
    } else if (h.kind === 'pool')
      list.push({ kind: 'circle', x, y, r: h.r, progress: 1, emoji, hazard: h.id, pool: true });
    else if (h.kind === 'flood') {
      const progress = clamp((s.t - h.born) / Math.max(1, h.at - h.born), 0, 1);
      list.push({ kind: 'flood', spots: h.spots, r: h.r, progress, emoji, hazard: h.id });
    } else {
      const { gaps, half, speed } = h;
      const r = ringRadius(p, s.t - h.born, speed);
      list.push({
        kind: 'ring',
        x,
        y,
        r,
        gaps,
        half,
        speed,
        progress: 1,
        emoji,
        soon: false,
        hazard: h.id,
      });
    }
  }
  return list;
}

function foeThreats(p: DuelPlan, s: DuelState): Threat[] {
  const f = s.foe;
  if (f.phase !== 'windup' && f.phase !== 'act') return [];
  const move = foeMove(p, s);
  const progress =
    f.phase === 'act' ? 1 : clamp((s.t - f.from) / Math.max(1, f.until - f.from), 0, 1);
  if (move.kind === 'swipe') {
    const oneSided = s.pack && s.pack.target >= 0 && move.id !== SWEEP_ID;
    return [
      {
        kind: 'circle',
        x: f.x,
        y: f.y,
        r: move.radius,
        progress,
        ...(oneSided && { front: s.pack!.face }),
      },
    ];
  }
  if (move.kind === 'leap' && f.dive) return [];
  if (move.kind === 'leap') return [{ kind: 'circle', x: f.tx, y: f.ty, r: move.radius, progress }];
  if (move.kind === 'charge') {
    const half = duelEnemy(p).radius;
    return [{ kind: 'lane', x: f.x, y: f.y, dx: f.vx, dy: f.vy, half, length: 600, progress }];
  }
  if (move.kind === 'moons' || move.kind === 'halo' || move.kind === 'behind')
    return evoThreats(p, s, move, progress);
  if (move.kind === 'yank') {
    const { half, length } = move;
    return f.phase === 'act'
      ? []
      : [{ kind: 'lane', x: f.x, y: f.y, dx: f.vx, dy: f.vy, half, length, progress }];
  }
  // 둔갑하는 동안은 모두가 저마다 둘레를 노린다
  if (move.kind === 'split')
    return f.phase === 'windup'
      ? []
      : [f, ...f.twins].map(({ x, y }) => ({
          kind: 'circle',
          x,
          y,
          r: move.radius,
          progress: clamp((s.t - f.from) / Math.max(1, f.until - f.from), 0, 1),
        }));
  if (move.kind === 'crust')
    return f.phase === 'windup'
      ? []
      : [
          {
            kind: 'circle',
            x: f.x,
            y: f.y,
            r: move.radius,
            progress: clamp((s.t - f.from) / Math.max(1, f.until - f.from), 0, 1),
          },
        ];
  if (move.kind === 'veil')
    return f.dive === null
      ? []
      : [
          {
            kind: 'lane',
            x: f.x,
            y: f.y,
            dx: f.vx,
            dy: f.vy,
            half: duelEnemy(p).radius,
            length: ((f.dive.until - Math.max(s.t, f.dive.at)) / 1000) * move.speed,
            progress: clamp(1 - (f.dive.at - s.t) / Math.max(1, move.tell), 0, 1),
          },
        ];
  if (move.kind === 'throw')
    return throwAngles(move, f.dir).map((a) => ({
      kind: 'lane',
      x: f.x,
      y: f.y,
      dx: Math.cos(a),
      dy: Math.sin(a),
      half: 7,
      length: 120,
      progress,
    }));
  if (move.kind === 'spin') {
    const { half, length, emoji } = move;
    return armAngles(move.arms, f.dir).map((a) => ({
      kind: 'lane',
      x: f.x,
      y: f.y,
      dx: Math.cos(a),
      dy: Math.sin(a),
      half,
      length,
      progress,
      emoji,
    }));
  }
  if (move.kind === 'ring')
    return [
      {
        kind: 'ring',
        x: f.x,
        y: f.y,
        r: duelEnemy(p).radius,
        gaps: ringGaps(move, s, 0),
        half: (move.gap * Math.PI) / 360,
        speed: move.speed,
        progress,
        emoji: move.emoji,
        soon: true,
      },
    ];
  return [];
}

/** 그림자가 노리는 곳(M9-87) */
function evoThreats(p: DuelPlan, s: DuelState, move: CombatMove, progress: number): Threat[] {
  const { foe: f, me } = s;
  if (move.kind === 'moons') {
    const [dx, dy] = [Math.cos(f.dir), Math.sin(f.dir)];
    return [
      { kind: 'lane', x: f.x, y: f.y, dx, dy, half: MOON.r, length: EVO.foeOut + 20, progress },
    ];
  }
  if (move.kind === 'halo')
    return f.phase === 'act'
      ? []
      : [{ kind: 'circle', x: f.x, y: f.y, r: move.radius, hole: move.from, progress }];
  if (move.kind !== 'behind') return [];
  if (f.phase === 'windup')
    return [{ kind: 'circle', x: me.x, y: me.y, r: duelEnemy(p).radius + 8, progress }];
  const warn = clamp((s.t - f.from) / Math.max(1, f.until - f.from), 0, 1);
  return [{ kind: 'circle', x: f.x, y: f.y, r: move.radius, progress: warn, front: f.dir }];
}
const evoHands = (p: DuelPlan, s: DuelState): EvoHands => ({
  myR: p.config.player.radius,
  foeR: duelEnemy(p).radius,
  box: ARENA,
  light: duelWeapon(p).light.damage,
  // 뛰어올랐거나 둔갑한 동안에는 지나친다
  away:
    foeIsAway(s) ||
    s.foe.twins.length > 0 ||
    (!s.hold && s.foe.phase === 'act' && foeMove(p, s).kind === 'leap'),
  idle: s.foe.phase === 'gap',
  hurtMe: (damage, from) => hurtMe(p, s, damage, from.x, from.y),
  wound: (damage) =>
    s.hold
      ? stamp(s, dealt(p, s, damage, false), 'me', s.foe.x, s.foe.y)
      : wound(p, s, damage, false, true),
  sweep: (at, r) => {
    if (!s.hold) sweepCrew(s, at, r);
  },
});

function pickPhrase(p: DuelPlan, s: DuelState): void {
  const enemy = duelEnemy(p);
  const f = s.foe;
  const { phrases } = stagesOf(enemy)[f.stage - 1] ?? enemy;
  const rng = createRng(p.seed, 'duel', enemy.id, f.phraseCount);
  const index = rng.weightedIndex(
    phrases.map((ph, i) => (phrases.length > 1 && i === f.lastPhrase ? 0 : ph.weight)),
  );
  f.queue = [...phrases[index]!.moves];
  f.side = rng.chance(0.5) ? 1 : -1;
  f.lastPhrase = index;
  f.phraseCount += 1;
}

export function startDuel(p: DuelPlan): DuelState {
  const enemy = duelEnemy(p);
  const { hp } = duelGear(p);
  duelWeapon(p);
  const midX = (ARENA.left + ARENA.right) / 2;
  const foeHp = Math.max(1, Math.round(enemy.hp * (p.foe?.hp ?? 1)));
  const s: DuelState = {
    t: 0,
    outcome: 'playing',
    me: {
      x: p.kit?.x ?? midX,
      y: p.kit?.y ?? ARENA.bottom - 70,
      hp: p.kit?.hp ?? hp,
      maxHp: hp,
      dir: -Math.PI / 2,
      moving: false,
      safeUntil: 0,
      swing: null,
      chargeAt: null,
      dash: null,
      dashReadyAt: 0,
      dashSlots: Array.from({ length: 1 + talentsOf(p).dashes }, () => 0),
      dashBufferedAt: -1e9,
      aim: null,
      rollSafeUntil: 0,
      counterUntil: 0,
      fangUntil: 0,
      echo: null,
      again: null,
      flames: [],
      hits: 0,
      warded: 0,
      risen: false,
      bufferedAt: -1e9,
      throwReadyAt: 0,
      guard: null,
      stagger: 0,
      throwBufferedAt: -1e9,
      food: p.kit ? p.kit.foods.length : p.config.food.count,
      bombs: p.kit?.bombs ?? 0,
      kx: 0,
      ky: 0,
    },
    foe: {
      x: midX,
      y: ARENA.top + 90,
      hp: foeHp,
      maxHp: foeHp,
      dir: Math.PI / 2,
      phase: 'gap',
      from: 0,
      until: enemy.gapMs + 500,
      queue: [],
      tx: 0,
      ty: 0,
      sx: 0,
      sy: 0,
      vx: 0,
      vy: 1,
      bounces: 0,
      twins: [],
      dive: null,
      trail: { x: 0, y: 0 },
      struck: false,
      spoiled: false,
      side: 1,
      burn: null,
      enraged: false,
      stage: 0,
      shell: 0,
      echo: null,
      phraseCount: 0,
      lastPhrase: -1,
    },
    pet: p.kit?.pet
      ? {
          x: (p.kit.x ?? midX) - (p.kit.ride ? 0 : 26),
          y: (p.kit.y ?? ARENA.bottom - 70) + (p.kit.ride ? MOUNT_Y : 14),
          readyAt: 0,
          from: -1e9,
          until: -1e9,
          rushing: false,
          revived: false,
          afterAt: null,
          furyUntil: -1e9,
          stopUntil: -1e9,
          stopMs: 0,
          shield: 0,
          energy: p.kit.energy ?? 0,
          rolled: 0,
          fury: 0,
          burst: null,
          riding: !!p.kit.ride,
        }
      : null,
    pack: p.kit?.pack
      ? startPack(p.kit.pack, { x: p.kit.x ?? midX, y: p.kit.y ?? ARENA.bottom - 70 })
      : null,
    grace: { shield: 0, fury: 0, furyUntil: -1e9, revived: false },
    hold: null,
    ...(p.kit?.soul && { soul: startSoul(p.kit.soul) }),
    ...(p.kit?.evo && { evo: startEvo(p.kit.evo) }),
    ...(p.kit?.body && { body: startBody(p.kit.body, { x: 180, y: 0 }) }),
    trap: p.kit?.trap ? { x: p.kit.x ?? midX, y: p.kit.y ?? ARENA.bottom - 70 } : null,
    crew: p.crew ? startCrew() : null,
    vital: null,
    vitals: 0,
    shots: [],
    hazards: [],
    hazardCount: 0,
    rocks: [],
    hitsTaken: 0,
    events: [],
  };
  if (p.kit?.evo?.from) s.foe.hp = Math.round(foeHp * p.kit.evo.from);
  pickPhrase(p, s);
  return s;
}

/** 한 간격 나아간다(상태를 직접 바꾼다). 끝난 판은 그대로 둔다 */
export function stepDuel(p: DuelPlan, s: DuelState, dtMs: number, input: DuelInput): void {
  s.events = [];
  if (s.outcome !== 'playing') return;
  if (isWaking(s)) return stepWake(s, evoHands(p, s), input.attackPressed, dtMs);
  s.t += dtMs;
  const dt = dtMs / 1000;
  const burst = s.pet?.burst;
  // 태우고 나는 동안에는 펫에게 맡긴다
  stepMe(p, s, dt, burst && burstOf(p, burst.index)?.carry ? IDLE_INPUT : input);
  if (s.outcome !== 'playing') return;
  stepRocks(p, s, dt);
  if (s.outcome !== 'playing') return;
  stepPet(p, s, dt, input.pet);
  if (s.outcome !== 'playing') return;
  if (s.pack) {
    const boon = p.kit!.pack!.boon;
    // 1초마다 조금씩 찬다
    if (boon?.kind === 'regen' && Math.floor(s.t / 1000) > Math.floor((s.t - dtMs) / 1000))
      s.me.hp = Math.min(s.me.maxHp, s.me.hp + Math.max(1, Math.round(s.me.maxHp * boon.value)));
    stepPack(s, handsOf(p, s), dtMs, input.mates ?? []);
    if ((s.outcome as DuelState['outcome']) !== 'playing') return;
  }
  if (s.hold) {
    holdCrew(s, dtMs);
    if (s.evo) stepEvo(s, evoHands(p, s), dtMs);
    return passHold(p, s, dtMs);
  }
  const busy = stepCrew(s, dt, crewHands(p, s));
  if ((s.outcome as DuelState['outcome']) !== 'playing') return;
  if (s.pet?.burst || s.pack?.all || busy) {
    // 터뜨리는 동안 적은 하던 채로 굳는다
    s.foe.from += dtMs;
    s.foe.until += dtMs;
  } else stepFoe(p, s, dt);
  stepHazards(p, s, dt);
  springTrap(p, s);
  showVital(p, s);
  stepShots(p, s, dt);
  if (s.evo) stepEvo(s, evoHands(p, s), dtMs);
  if (s.me.stagger > 0) {
    // 숨었다 나왔다 하며 덮치던 것은 멈추지 않는다
    const hiding = s.foe.dive !== null || (s.foe.phase === 'act' && foeMove(p, s).kind === 'veil');
    if (s.outcome === 'playing' && !hiding) floor(p, s, s.me.stagger);
    s.me.stagger = 0;
  }
}

/** 시간이 멈춘 한 간격: 적과 떨어지는 것만 느리다. 다 되면 쌓인 것을 한 번에 준다 */
function passHold(p: DuelPlan, s: DuelState, dtMs: number): void {
  const h = s.hold!;
  const { foe, pack } = s;
  const { rate, ended } = stepHold(s, h, dtMs);
  holdFoe(s, dtMs, rate);
  if (rate > 0) {
    const dt = (dtMs / 1000) * rate;
    const { dir } = foe;
    stepFoe(p, s, dt);
    // 등 뒤로 돌아갈 수 있게 고개는 멈춰 있다
    foe.dir = dir;
    stepHazards(p, s, dt);
    stepShots(p, s, dt);
  }
  s.me.stagger = 0;
  if (!ended) return;
  const amount = release(h);
  s.hold = null;
  s.me.safeUntil = s.t + HOLD.safeMs;
  if (amount <= 0) return;
  if (pack) {
    pack.tally.all += 1;
    pack.tally.most = Math.max(pack.tally.most, amount);
    pack.tally.turned += h.turned.length;
  }
  s.events.push({ type: 'holdEnd', x: foe.x, y: foe.y, amount });
  foe.hp = Math.max(0, foe.hp - amount);
  if (foe.hp <= 0) s.outcome = 'won';
  else floor(p, s, HOLD.fallMs);
}

// ── 플레이어 ────────────────────────────────────────────────

/** 공격을 흘린 뒤 다음 한 대가 센 시간 */
const COUNTER_MS = 2500;

function hurtMe(p: DuelPlan, s: DuelState, amount: number, fromX: number, fromY: number): void {
  const me = s.me;
  const talents = talentsOf(p);
  if (s.t < me.safeUntil || s.outcome !== 'playing') {
    // 구르기로 공격을 흘리면 기운이 찬다. 한 번 구를 때 한 번
    if (s.pet && s.t < me.rollSafeUntil && s.pet.rolled !== me.rollSafeUntil) {
      s.pet.rolled = me.rollSafeUntil;
      charge(p, s, ENERGY.dodge);
    }
    if (talents.counter > 0 && s.t < me.rollSafeUntil && s.t > me.counterUntil) {
      me.counterUntil = s.t + COUNTER_MS;
      s.events.push({ type: 'flow', x: me.x, y: me.y });
    }
    return;
  }
  if (s.pack && guardTakes(s, handsOf(p, s), amount)) {
    // 닿아 있는 동안 줄곧 맞지 않게 나와 똑같이 쉰다
    me.safeUntil = s.t + p.config.player.safeMs;
    return;
  }
  const pet = p.kit?.pet;
  if (s.pet && pet && trickOn(p, s, 'dig')) {
    // 구멍으로 쏙 피한다. 한 번 쓰면 끝
    s.pet.until = s.t;
    me.safeUntil = s.t + p.config.player.safeMs;
    s.events.push({ type: 'dodge', x: me.x, y: me.y });
    return;
  }
  const cut = fend(p, s, fromX, fromY);
  if (cut === null || s.outcome !== 'playing') return;
  const boon = pet?.boon ?? p.kit?.pack?.boon;
  const guard = s.pet && s.pet.shield > 0 ? s.pet : s.grace;
  if (guard.shield > 0) {
    guard.shield -= 1;
    me.safeUntil = s.t + p.config.player.safeMs;
    s.events.push({ type: 'ward', x: me.x, y: me.y });
    return;
  }
  if (me.warded < talents.ward + (boon?.kind === 'wash' ? boon.value : 0)) {
    me.warded += 1;
    me.safeUntil = s.t + p.config.player.safeMs;
    s.events.push({ type: 'ward', x: me.x, y: me.y });
    if (denOf(p, 'mist') > 0) mistBack(p, s);
    return;
  }
  const weak = pet && trickOn(p, s, 'splash') ? 1 - pet.power : 1;
  const most = denOf(p, 'turtle') > 0 ? Math.ceil(me.maxHp * denOf(p, 'turtle')) : Infinity;
  const sore = weak * (1 - cut) * (p.foe?.damage ?? 1) * (duelWeapon(p).bow?.hurtMul ?? 1);
  const hurt = Math.min(most, Math.max(1, Math.round(amount * sore)));
  me.hp = Math.max(Math.min(me.hp, p.kit?.floor ?? 0), me.hp - hurt);
  s.hitsTaken += 1;
  me.safeUntil = s.t + p.config.player.safeMs;
  // 꿀은 무엇에 맞든 들러붙고, 찰떡은 늘어나기만 한다
  const pushed = !s.body || hitBody(s.body, bodyHands(p, s), { x: fromX, y: fromY });
  if (pushed && !talents.steady && cut === 0) {
    me.chargeAt = null;
    me.swing = null;
    const a = Math.atan2(me.y - fromY, me.x - fromX);
    me.kx = Math.cos(a) * 260;
    me.ky = Math.sin(a) * 260;
  }
  s.events.push({ type: 'hurt', x: me.x, y: me.y, amount: hurt });
  if (me.hp > 0) return;
  if (talents.endure > 0 && !me.risen) {
    me.risen = true;
    me.hp = Math.max(1, Math.round(me.maxHp * talents.endure));
    me.safeUntil = s.t + (denOf(p, 'blaze') > 0 ? BLAZE_MS : p.config.player.safeMs * 1.5);
    s.events.push({ type: 'rise' });
  } else if (boon?.kind === 'revive' && !(s.pet ?? s.grace).revived) {
    (s.pet ?? s.grace).revived = true;
    me.hp = Math.max(1, Math.round(me.maxHp * boon.value));
    me.safeUntil = s.t + p.config.player.safeMs * 2;
    s.events.push({ type: 'revive' });
  } else s.outcome = 'lost';
}

/** 방패가 닿는 상대까지의 거리. 이 안에서 막으면 상대가 흔들린다 */
const PARRY_REACH = 92;

/**
 * 방패로 막기(M9-20b). 줄어드는 피해의 비율을 돌려주고, 딱 맞춰 막아 다치지 않으면 null.
 * 딱 맞추면 가까운 상대는 하던 것을 멈추고 주저앉고, 막기가 바로 다시 찬다.
 */
function fend(p: DuelPlan, s: DuelState, fromX: number, fromY: number): number | null {
  const { me, foe } = s;
  const { shield } = talentsOf(p);
  if (!shield || !me.guard) return 0;
  const weapon = duelWeapon(p);
  const { parryMs, stunMs, safeMs } = p.config.player.guard;
  const near = Math.hypot(foe.x - me.x, foe.y - me.y) <= duelEnemy(p).radius + PARRY_REACH;
  if (s.t - me.guard.at > parryMs) {
    s.events.push({ type: 'fend', x: me.x, y: me.y });
    if (shield.thorn > 0 && near && !foeIsAway(s))
      wound(p, s, weapon.light.damage * shield.thorn, false);
    return shield.cut;
  }
  me.guard = null;
  me.throwReadyAt = s.t;
  me.safeUntil = s.t + safeMs;
  me.dir = Math.atan2(fromY - me.y, fromX - me.x);
  s.events.push({ type: 'parry', x: me.x, y: me.y, gong: shield.gong > 0 });
  charge(p, s, ENERGY.dodge);
  if (shield.mend > 0)
    me.hp = Math.min(me.maxHp, me.hp + Math.max(1, Math.round(me.maxHp * shield.mend)));
  if (foeIsAway(s) || !(near || shield.gong > 0)) return null;
  wound(p, s, weapon.heavy.damage * shield.parry, true);
  me.stagger = stunMs + shield.gong;
  return null;
}

/** 짝 힘 '다시 타는 숨': 다시 일어난 뒤 다치지 않는 시간 */
const BLAZE_MS = 3000;
/** 짝 힘 '안개 되받기'가 터지는 둘레와, '솟는 샘'이 차는 간격 */
const MIST_REACH = 90;
const WELL_MS = 3000;

const refreshDash = (s: DuelState): void => {
  s.me.dashSlots.fill(0);
  s.me.dashReadyAt = 0;
};

/** 안개가 대신 맞은 자리에서 터지고, 구르기가 바로 찬다 */
function mistBack(p: DuelPlan, s: DuelState): void {
  const { me, foe } = s;
  refreshDash(s);
  s.events.push({ type: 'blast', x: me.x, y: me.y, r: MIST_REACH });
  const near = Math.hypot(foe.x - me.x, foe.y - me.y) <= MIST_REACH + duelEnemy(p).radius;
  if (near && !foeIsAway(s)) wound(p, s, duelWeapon(p).heavy.damage, true);
}

/** 굴에서 고른 힘 가운데 때에 따라 더 세지는 것들을 곱한 값 */
function denPower(p: DuelPlan, s: DuelState): number {
  const { me, foe } = s;
  if (!talentsOf(p).den) return 1;
  const on = (yes: boolean, stat: DenStat) => (yes ? 1 + denOf(p, stat) : 1);
  return (
    on(foe.hp === foe.maxHp, 'opener') *
    on(foe.hp <= foe.maxHp * 0.3, 'finish') *
    on(me.hp <= me.maxHp * 0.4, 'fury') *
    on(s.hitsTaken === 0, 'calm') *
    on(me.risen, 'blaze')
  );
}

/** 구르기를 마친 뒤 첫 한 대가 센 시간 */
const FANG_MS = 1200;

/** 구르기를 이만큼 일찍 눌러도 잊지 않는다 */
const DASH_BUFFER_MS = 220;
/** 마우스가 적에게서 이만큼(라디안) 안이면 적을 바로 겨눈다 */
const AIM_HELP = 0.35;

/** 지금 칠 쪽: 마우스로 겨누면 그쪽, 아니면 적 쪽 */
function facing(s: DuelState): number {
  const { me } = s;
  const mark = markOf(s);
  const to = Math.atan2(mark.y - me.y, mark.x - me.x);
  return me.aim === null || angleDiff(me.aim, to) < AIM_HELP ? to : me.aim;
}

/** 모아치기 뒤 메아리가 들어가기까지 */
const ECHO_MS = 200;

function stepMe(p: DuelPlan, s: DuelState, dt: number, input: DuelInput): void {
  const { me, foe } = s;
  const mark = markOf(s);
  const cfg = p.config.player;
  const weapon = duelWeapon(p);
  const talents = talentsOf(p);
  const length = Math.hypot(input.moveX, input.moveY);
  const scale = length > 1 ? 1 / length : 1;
  const mx = input.moveX * scale;
  const my = input.moveY * scale;
  me.moving = length > 0.15;
  me.aim = input.aim ?? null;

  const food = nextFood(p, s);
  if (input.eat && food && me.hp < me.maxHp) {
    const amount = Math.min(food.heal, me.maxHp - me.hp);
    me.food -= 1;
    me.hp += amount;
    s.events.push({ type: 'eat', amount });
  }

  const well = denOf(p, 'well');
  if (well > 0 && Math.floor(s.t / WELL_MS) > Math.floor((s.t - dt * 1000) / WELL_MS))
    me.hp = Math.min(me.maxHp, me.hp + Math.max(1, Math.round(me.maxHp * well)));

  if (s.soul && (!me.dash || s.soul.deed)) {
    const how = stepSoul(
      s.soul,
      soulHands(p, s),
      { tap: input.attackPressed, dash: input.dash, mx, my, aim: me.aim },
      dt * 1000,
    );
    if (s.outcome !== 'playing') return;
    const sweep = sweepOf(s.soul, me, cfg.radius);
    if (sweep) sweepThings(p, s, sweep);
    if (how === 'busy') {
      me.moving = false;
      me.chargeAt = me.swing = null;
      me.bufferedAt = me.dashBufferedAt = -1e9;
      return;
    }
    // 뱉은 누름은 칼질로 넘기지 않는다
    if (how === 'tapped') input = { ...input, attackPressed: false };
  }

  // 구르기: 움직이는 쪽으로, 서 있으면 적 반대쪽으로. 휘두르는 중에도 끊고 구를 수 있다
  if (input.dash) me.dashBufferedAt = s.t;
  if (s.t - me.dashBufferedAt <= DASH_BUFFER_MS && s.t >= me.dashReadyAt && !me.dash) {
    me.dashBufferedAt = -1e9;
    if (isMounted(s)) {
      if (s.pet) s.pet.riding = false;
      if (s.pack) s.pack.riding = -1;
      s.events.push({ type: 'dismount' });
    }
    const a = me.moving ? Math.atan2(my, mx) : Math.atan2(me.y - mark.y, me.x - mark.x);
    me.dash = { until: s.t + cfg.dash.ms, dx: Math.cos(a), dy: Math.sin(a), cut: false };
    // 돌아온 것 하나를 쓰고, 다음 것이 언제 되는지 본다
    const slot = me.dashSlots.findIndex((at) => at <= s.t);
    me.dashSlots[Math.max(0, slot)] = s.t + cfg.dash.cooldownMs * talents.cooldown;
    me.dashReadyAt = Math.min(...me.dashSlots);
    me.rollSafeUntil = s.t + cfg.dash.safeMs;
    me.safeUntil = Math.max(me.safeUntil, me.rollSafeUntil);
    me.swing = null;
    me.chargeAt = null;
    s.events.push({ type: 'dash' });
    if (s.body) {
      // 바뀐 몸의 구르기는 저마다 다른 때에 멎는다(core/duelBody)
      me.dash.until = Infinity;
      rollBody(s.body, bodyHands(p, s), a);
    }
  } else if (s.body?.move && me.dash) {
    const tap = input.dash;
    if (tap) me.dashBufferedAt = -1e9;
    const over = stepRoll(s.body, bodyHands(p, s), { mx, my, tap }, dt * 1000);
    if (s.body.id === 'dough')
      brush(
        p,
        s,
        me.dir,
        (size) => (x, y) => Math.hypot(x - me.x, y - me.y) < cfg.radius + size + 4,
      );
    if (s.outcome !== 'playing') return;
    if (over) {
      me.dash.until = s.t;
      // 쉬는 것은 멎은 때부터 센다
      const slot = me.dashSlots.indexOf(Math.max(...me.dashSlots));
      me.dashSlots[slot] = s.t + cfg.dash.cooldownMs * talents.cooldown - cfg.dash.ms;
      me.dashReadyAt = Math.min(...me.dashSlots);
    }
  }
  if (s.body) stepGround(s.body, bodyHands(p, s));
  if (s.outcome !== 'playing') return;
  if (me.dash && s.t >= me.dash.until) {
    me.dash = null;
    if (talents.fang > 0) me.fangUntil = s.t + FANG_MS;
  }
  if (me.dash && !me.dash.cut && talents.dashCut > 0) {
    const d = Math.hypot(foe.x - me.x, foe.y - me.y);
    const flying = foe.phase === 'act' && foeMove(p, s).kind === 'leap';
    if (!flying && !foeIsAway(s) && d <= cfg.radius + duelEnemy(p).radius + 6) {
      me.dash.cut = true;
      wound(p, s, weapon.light.damage * talents.dashCut, false);
      if (s.outcome !== 'playing') return;
    }
  }
  burnFoe(s);
  if (s.outcome !== 'playing') return;
  stepFlames(p, s);
  if (s.outcome !== 'playing') return;
  if (me.echo && s.t >= me.echo.at) {
    const { dir } = me.echo;
    me.echo = null;
    const { damage, ...rest } = weapon.heavy;
    const echo = { ...rest, damage: damage * talents.heavyEcho, push: 0 };
    if (weapon.bow) loose(p, s, { strike: echo, heavy: true, echo: true });
    else landStrike(p, s, echo, true, dir);
    if (s.outcome !== 'playing') return;
  }

  if (me.again && s.t >= me.again.at) {
    const { dir, power } = me.again;
    me.again = null;
    landStrike(p, s, { ...weapon.light, damage: weapon.light.damage * power, push: 0 }, false, dir);
    if (s.outcome !== 'playing') return;
  }

  // 공격: 누르면 바로 한 번 치고, 계속 누르고 있으면 힘을 모은다. 다 모으고 떼면 모아치기
  if (input.attackPressed) me.bufferedAt = s.t;
  if (me.swing) {
    const strike = strikeOf(weapon, me.swing);
    if (!me.swing.done && s.t >= me.swing.at + strike.hitAt) {
      me.swing.done = true;
      if (me.swing.heavy && talents.heavyEcho > 0)
        me.echo = { at: s.t + ECHO_MS, dir: me.swing.dir };
      if (weapon.bow) loose(p, s, { strike, heavy: me.swing.heavy });
      else {
        const { dir, heavy } = me.swing;
        if (heavy && talents.flame > 0)
          leaveFlame(s, me.x + Math.cos(dir) * strike.reach, me.y + Math.sin(dir) * strike.reach);
        landStrike(p, s, strike, heavy, dir);
        if (s.outcome === 'playing') afterSwing(p, s, strike, heavy, dir);
      }
      if (s.body && s.outcome === 'playing' && me.swing && !me.swing.heavy)
        lightOf(s.body, bodyHands(p, s), me.swing.dir);
      if (s.outcome !== 'playing') return;
    }
    if (me.swing && s.t >= me.swing.at + strike.duration) me.swing = null;
  }
  if (!me.swing && !me.dash && !me.guard) {
    if (me.chargeAt !== null && !input.attackHeld) {
      const pull = chargeRatio(p, s);
      me.chargeAt = null;
      if (pull >= 1 && s.soul)
        letGo(s.soul, soulHands(p, s), { tap: false, dash: false, mx, my, aim: me.aim });
      else if (pull >= 1) swing(p, s, true);
      // 활은 덜 당겨도 당긴 만큼 나간다
      else if (weapon.bow && pull >= MIN_PULL) swing(p, s, false, pull);
    } else if (s.t - me.bufferedAt <= 220) {
      me.bufferedAt = -1e9;
      swing(p, s, false);
    } else if (input.attackHeld && me.chargeAt === null) {
      me.chargeAt = s.t;
    }
  }

  if (me.guard && (s.t >= me.guard.until || me.dash)) me.guard = null;
  // 돌 던지기: 적 쪽으로 알아서 겨눈다
  if (input.throw) me.throwBufferedAt = s.t;
  if (talents.shield) {
    // 방패가 있으면 막기. 휘두르던 것을 끊고 바로 든다
    if (s.t - me.throwBufferedAt <= 120 && s.t >= me.throwReadyAt && !me.dash) {
      const { guard } = cfg;
      me.throwBufferedAt = -1e9;
      me.throwReadyAt = s.t + guard.ms + guard.cooldownMs * talents.cooldown;
      me.guard = { at: s.t, until: s.t + guard.ms };
      me.swing = null;
      me.chargeAt = null;
      s.events.push({ type: 'guard' });
    }
  } else if (s.t - me.throwBufferedAt <= 220 && s.t >= me.throwReadyAt && !me.swing && !me.dash) {
    me.throwBufferedAt = -1e9;
    me.throwReadyAt = s.t + cfg.throw.cooldownMs * talents.cooldown;
    const to = Math.atan2(mark.y - me.y, mark.x - me.x);
    const more = denOf(p, 'volley');
    for (let i = 0; i <= more; i++) {
      const a = to + (i - more / 2) * 0.16;
      s.rocks.push({
        x: me.x,
        y: me.y,
        vx: Math.cos(a) * cfg.throw.speed,
        vy: Math.sin(a) * cfg.throw.speed,
        damage: cfg.throw.damage * (1 + denOf(p, 'stone')),
        emoji: cfg.throw.emoji,
      });
    }
    s.events.push({ type: 'throw' });
  }

  // 화약: 지금 적이 있는 곳에 떨어져 터진다
  if (input.bomb && me.bombs > 0 && !me.dash) {
    me.bombs -= 1;
    const { bomb } = cfg;
    const d = Math.hypot(mark.x - me.x, mark.y - me.y);
    const a = Math.atan2(mark.y - me.y, mark.x - me.x);
    s.rocks.push({
      x: me.x,
      y: me.y,
      vx: Math.cos(a) * bomb.speed,
      vy: Math.sin(a) * bomb.speed,
      damage: bomb.damage,
      emoji: bomb.emoji,
      blast: { at: s.t + (d / bomb.speed) * 1000, r: bomb.radius },
    });
    s.events.push({ type: 'throw' });
  }

  // 움직임
  const busy = me.swing !== null || me.chargeAt !== null || me.guard !== null;
  const pace =
    (busy ? cfg.slow : 1) *
    (onSilk(s) ? SILK_SLOW : 1) *
    (s.soul ? soulPace(s.soul) : 1) *
    (s.body ? paceIn(s.body, me) : 1);
  const speed = me.dash
    ? cfg.dash.speed
    : cfg.speed * pace * (1 + denOf(p, 'pace')) * (isMounted(s) ? p.kit!.ride!.speed : 1);
  // 바뀐 몸의 구르기는 제가 움직인다
  const vx = s.body?.move ? 0 : me.dash ? me.dash.dx : mx;
  const vy = s.body?.move ? 0 : me.dash ? me.dash.dy : my;
  me.x += (vx * speed + me.kx) * dt;
  me.y += (vy * speed + me.ky) * dt;
  const fade = Math.max(0, 1 - dt * 9);
  me.kx *= fade;
  me.ky *= fade;
  // 바라보는 쪽은 적(조준은 알아서). 마우스로 겨누면 그쪽
  if (!me.swing) me.dir = facing(s);

  // 적과 겹치지 않게 밀어낸다(구를 때와 적이 뛰거나 달릴 때는 지나갈 수 있다)
  const kind = foe.phase === 'act' ? foeMove(p, s).kind : null;
  if (!me.dash && kind !== 'leap' && kind !== 'charge' && kind !== 'veil') {
    const gap = cfg.radius + duelEnemy(p).radius;
    const d = Math.hypot(me.x - foe.x, me.y - foe.y);
    if (d < gap) {
      const a = d > 0.01 ? Math.atan2(me.y - foe.y, me.x - foe.x) : Math.PI / 2;
      me.x = foe.x + Math.cos(a) * gap;
      me.y = foe.y + Math.sin(a) * gap;
    }
  }
  me.x = clamp(me.x, ARENA.left + cfg.radius, ARENA.right - cfg.radius);
  me.y = clamp(me.y, ARENA.top + cfg.radius, ARENA.bottom - cfg.radius);
}

/** 이만큼은 당겨야 놓았을 때 나간다(짧게 누르면 이미 한 발 나갔다) */
const MIN_PULL = 0.35;

/** 이번에 치는 것. 활을 덜 당겼으면 그만큼만 세다 */
export function strikeOf(w: CombatWeapon, v: Pick<Swing, 'heavy' | 'pull'>): CombatStrike {
  if (v.heavy || !v.pull) return v.heavy ? w.heavy : w.light;
  const damage = w.light.damage + (w.heavy.damage - w.light.damage) * v.pull * 0.8;
  return { ...w.light, damage };
}

/** 화살을 놓는다. 겨누는 것은 놓는 순간에 정한다 */
function loose(p: DuelPlan, s: DuelState, arrow: NonNullable<Projectile['arrow']>): void {
  const { me } = s;
  const { speed } = duelWeapon(p).bow!;
  me.dir = facing(s);
  if (me.swing) me.swing.dir = me.dir;
  const [vx, vy] = [Math.cos(me.dir) * speed, Math.sin(me.dir) * speed];
  s.rocks.push({ x: me.x, y: me.y, vx, vy, damage: arrow.strike.damage, emoji: '', arrow });
  const volley = arrow.echo ? 0 : pathOf(p, 'volley');
  if (volley === 0) return;
  const strike = { ...arrow.strike, damage: arrow.strike.damage * volley, push: 0 };
  for (const off of [-VOLLEY_SPREAD, VOLLEY_SPREAD]) {
    const a = me.dir + off;
    s.rocks.push({
      x: me.x,
      y: me.y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      damage: strike.damage,
      emoji: '',
      arrow: { strike, heavy: false, echo: true },
    });
  }
}

/** 날아가던 화살이 닿은 것을 친다. 더 날아가면 true */
function stepArrow(p: DuelPlan, s: DuelState, rock: Projectile): boolean {
  const { me, foe } = s;
  const { heavy, strike, echo } = rock.arrow!;
  const { bow } = duelWeapon(p);
  const enemy = duelEnemy(p);
  const within = (r: number) => (x: number, y: number) => Math.hypot(x - rock.x, y - rock.y) <= r;
  const power = heavy ? CHIP.heavy : CHIP.light;
  shear(s, within(26));
  if (popTwins(p, s, within(enemy.radius + 5))) return false;
  if (snuff(s, within(COAL_RADIUS + 8)) || knockOrb(p, s, power, within(20))) return false;
  if (light(p, s, within(22))) return false;
  if (foeIsAway(s) || !within(enemy.radius + 5)(foe.x, foe.y)) return true;
  if (foe.phase === 'act') {
    const { kind } = foeMove(p, s);
    // 뛰어올라 있으면 밑으로 지나가고, 덮쳐 오는 것은 끝까지 당긴 화살만 떨어뜨린다
    if (kind === 'leap' || (kind === 'veil' && !heavy)) return true;
  }
  const { flame, back } = talentsOf(p);
  if (heavy && !echo && flame > 0) leaveFlame(s, foe.x, foe.y);
  const gap = Math.hypot(foe.x - me.x, foe.y - me.y) - enemy.radius - p.config.player.radius;
  const damage = rock.damage * (gap < bow!.near ? bow!.nearMul : 1);
  landOn(p, s, { ...strike, damage }, heavy, Math.atan2(rock.vy, rock.vx));
  if (heavy && !echo && back > 0) {
    // 지나쳐 갔다가 돌아선다
    const again = { ...strike, damage: rock.damage * back, push: 0 };
    const at = (v: number, d: number, lo: number, hi: number) => clamp(v + d * 0.2, lo, hi);
    s.rocks.push({
      ...rock,
      x: at(foe.x, rock.vx, ARENA.left + 1, ARENA.right - 1),
      y: at(foe.y, rock.vy, ARENA.top + 1, ARENA.bottom - 1),
      vx: -rock.vx,
      vy: -rock.vy,
      damage: again.damage,
      arrow: { strike: again, heavy: false, echo: true },
    });
  }
  return false;
}

function swing(p: DuelPlan, s: DuelState, heavy: boolean, pull?: number): void {
  const { me } = s;
  const strike = heavy ? duelWeapon(p).heavy : duelWeapon(p).light;
  me.dir = facing(s);
  if (me.aim === null && !duelWeapon(p).bow)
    me.dir = crewAim(s, strike.reach + p.config.player.radius, duelEnemy(p).radius) ?? me.dir;
  me.swing = { heavy, at: s.t, dir: me.dir, done: false, ...(pull && { pull }) };
  me.chargeAt = null;
  if (strike.lunge) {
    // 감쇠(초당 9)를 거쳐 모두 lunge만큼 나아가는 처음 빠르기
    me.kx += Math.cos(me.dir) * strike.lunge * 9;
    me.ky += Math.sin(me.dir) * strike.lunge * 9;
  }
  s.events.push({ type: 'swing', heavy });
}

/** 지금 이 피해가 실제로 얼마나 들어가는가(빈틈·몸 말기·장비) */
function dealt(p: DuelPlan, s: DuelState, damage: number, curled: boolean): number {
  const { openMul, guardMul } = p.config.player;
  const flipped = s.soul && s.t < s.soul.flipUntil;
  const open = foeIsOpen(p, s) ? (flipped ? CLASH.open : openMul) * talentsOf(p).open : 1;
  return Math.max(
    1,
    Math.round(
      damage *
        duelGear(p).attackMul *
        evoPower(s) *
        denPower(p, s) *
        (s.pet && s.t < s.pet.furyUntil ? 1 + s.pet.fury : 1) *
        (s.t < s.grace.furyUntil ? 1 + s.grace.fury : 1) *
        (isMounted(s) ? 1 + p.kit!.ride!.power : 1) *
        (s.pack ? backMul(s, open) : open) *
        (curled ? guardMul : 1),
    ),
  );
}

/** 땅에 남긴 불길(M8-06b): 크기, 타는 시간과 간격, 한꺼번에 남는 수 */
export const FLAME_RADIUS = 46;
const FLAME_LIFE = 3200;
const FLAME_MS = 400;
const FLAMES = 3;

/** 휘두른 앞쪽(활이면 맞은 곳) 땅에 불길을 남긴다. 헛쳐도 남는다 */
function leaveFlame(s: DuelState, x: number, y: number): void {
  const { me } = s;
  me.flames.push({
    x: clamp(x, ARENA.left, ARENA.right),
    y: clamp(y, ARENA.top, ARENA.bottom),
    until: s.t + FLAME_LIFE,
    next: s.t + FLAME_MS,
  });
  if (me.flames.length > FLAMES) me.flames.shift();
}

/** 불길에 선 적이 탄다. 숨었거나 뛰어올랐거나 둔갑한 동안에는 안 탄다. 겹친 불길은 하나만 센다 */
function stepFlames(p: DuelPlan, s: DuelState): void {
  const { me, foe } = s;
  me.flames = me.flames.filter((f) => s.t < f.until);
  const lit = me.flames.filter((f) => s.t >= f.next);
  if (lit.length === 0) return;
  for (const f of lit) f.next += FLAME_MS;
  const flying = foe.phase === 'act' && foeMove(p, s).kind === 'leap';
  if (flying || foe.twins.length > 0 || foeIsAway(s)) return;
  const reach = FLAME_RADIUS + duelEnemy(p).radius * 0.6;
  if (!lit.some((f) => Math.hypot(f.x - foe.x, f.y - foe.y) <= reach)) return;
  const hard = foeIsCurled(p, s) || foeIsCrusted(p, s);
  const amount = dealt(p, s, duelWeapon(p).heavy.damage * talentsOf(p).flame, hard);
  foe.hp = Math.max(0, foe.hp - amount);
  s.events.push({ type: 'hit', x: foe.x, y: foe.y, amount, heavy: false, open: false, burn: true });
  if (foe.hp <= 0) s.outcome = 'won';
}

/** 모아치기가 남긴 불이 타는 횟수와 간격 */
const BURN_TICKS = 3;
const BURN_MS = 450;

/** 붙은 불이 탄다. 둔갑하거나 숨은 동안에는 어디 있는지 드러나지 않게 멈춘다 */
function burnFoe(s: DuelState): void {
  const { foe } = s;
  if (!foe.burn) return;
  if (foe.twins.length > 0 || foeIsAway(s)) foe.burn.at = Math.max(foe.burn.at, s.t + BURN_MS);
  if (s.t < foe.burn.at) return;
  const { damage: amount } = foe.burn;
  foe.hp = Math.max(0, foe.hp - amount);
  s.events.push({ type: 'hit', x: foe.x, y: foe.y, amount, heavy: false, open: false, burn: true });
  foe.burn.left -= 1;
  foe.burn.at += BURN_MS;
  if (foe.burn.left <= 0) foe.burn = null;
  if (foe.hp <= 0) s.outcome = 'won';
}

/** 바로 들어가는 피해(구르며 베기). 웅크린 적에게는 덜 들어간다 */
function wound(p: DuelPlan, s: DuelState, damage: number, heavy: boolean, silver = false): void {
  const f = s.foe;
  unmask(p, s);
  chip(p, s, heavy ? CHIP.heavy : CHIP.light);
  const amount = dealt(p, s, damage, foeIsCurled(p, s) || foeIsCrusted(p, s));
  const open = foeIsOpen(p, s);
  f.hp = Math.max(lifeOf(s), f.hp - amount);
  s.events.push({ type: 'hit', x: f.x, y: f.y, amount, heavy, open, ...(silver && { silver }) });
  if (f.hp <= 0) s.outcome = 'won';
}

function stepRocks(p: DuelPlan, s: DuelState, dt: number): void {
  const f = s.foe;
  const flying = s.rocks;
  // 맞은 화살이 되돌아오면 여기에 새로 담긴다
  s.rocks = [];
  const left = flying.filter((rock) => {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    if (rock.blast) {
      if (s.t < rock.blast.at) return true;
      explode(p, s, rock.x, rock.y, rock.damage, rock.blast.r);
      return false;
    }
    if (rock.x < ARENA.left || rock.x > ARENA.right || rock.y < ARENA.top || rock.y > ARENA.bottom)
      return false;
    if (rock.arrow) return stepArrow(p, s, rock);
    const body = duelEnemy(p).radius + 5;
    if (popTwins(p, s, (x, y) => Math.hypot(x - rock.x, y - rock.y) <= body)) return false;
    const near = (x: number, y: number) => Math.hypot(x - rock.x, y - rock.y) <= COAL_RADIUS + 6;
    if (snuff(s, near) || knockOrb(p, s, CHIP.light, near) || light(p, s, near)) return false;
    if (foeIsAway(s) || Math.hypot(f.x - rock.x, f.y - rock.y) > body) return true;
    const move = foeMove(p, s);
    // 덮쳐 오는 것을 떨어뜨리려면 가까이서 쳐야 한다
    if (move.kind !== 'veil') unmask(p, s);
    // 뛰어올라 있으면 밑으로 지나간다
    if (f.phase === 'act' && move.kind === 'leap') return true;
    chip(p, s, CHIP.light);
    const curled = foeIsCurled(p, s) || foeIsCrusted(p, s);
    const amount = dealt(p, s, rock.damage, curled);
    if (s.hold) {
      stamp(s, amount, 'me', rock.x, rock.y);
      return false;
    }
    s.events.push({
      type: 'hit',
      x: rock.x,
      y: rock.y,
      amount,
      heavy: false,
      open: foeIsOpen(p, s),
    });
    f.hp = Math.max(lifeOf(s), f.hp - amount);
    if (s.pack) noticeHit(s, 'stone');
    const { stoneDelay } = talentsOf(p);
    if (f.hp <= 0) s.outcome = 'won';
    else if (curled) s.events.push({ type: 'blocked', x: rock.x, y: rock.y });
    else if (stoneDelay > 0 && f.phase === 'windup') {
      f.until += stoneDelay;
      s.events.push({ type: 'falter', x: f.x, y: f.y });
    } else if (f.phase === 'recover' && move.kind === 'rest' && move.heal && !f.spoiled) {
      f.spoiled = true;
      s.events.push({ type: 'interrupt', x: f.x, y: f.y });
    }
    return false;
  });
  s.rocks = [...left, ...s.rocks];
}

function explode(p: DuelPlan, s: DuelState, x: number, y: number, damage: number, r: number): void {
  const f = s.foe;
  s.events.push({ type: 'blast', x, y, r });
  popTwins(p, s, (tx, ty) => Math.hypot(tx - x, ty - y) <= r + duelEnemy(p).radius);
  snuff(s, (cx, cy) => Math.hypot(cx - x, cy - y) <= r + COAL_RADIUS);
  shear(s, (cx, cy) => Math.hypot(cx - x, cy - y) <= r + 20);
  knockOrb(p, s, CHIP.bomb, (cx, cy) => Math.hypot(cx - x, cy - y) <= r + 14);
  light(p, s, (cx, cy) => Math.hypot(cx - x, cy - y) <= r + 14);
  if (foeIsAway(s) || Math.hypot(f.x - x, f.y - y) > r + duelEnemy(p).radius) return;
  unmask(p, s);
  chip(p, s, CHIP.bomb);
  const open = foeIsOpen(p, s);
  const amount = dealt(p, s, damage, foeIsCrusted(p, s));
  f.hp = Math.max(0, f.hp - amount);
  s.events.push({ type: 'hit', x: f.x, y: f.y, amount, heavy: true, open });
  if (f.hp <= 0) {
    s.outcome = 'won';
    return;
  }
  if (f.phase === 'windup') {
    s.events.push({ type: 'interrupt', x: f.x, y: f.y });
    f.queue = [f.queue[0]!];
    setPhase(s, 'stunned', p.config.player.bomb.stunMs);
  }
}

const SPARK_EVERY = 4;

// ── 무기의 갈래(M9-20b) ─────────────────────────────────────

/** 빠른 칼: 몇 대째마다 한 번 더 베고, 그 사이의 시간 */
const FLURRY_EVERY = 4;
const FLURRY_MS = 110;
/** 몰아치는 방망이: 몇 대째에 휘청하는가 */
const DAZE_EVERY = 6;
/** 땅울림 방망이: 울림이 닿는 거리 */
export const QUAKE_RADIUS = 120;
/** 긴 창: 창끝은 닿는 거리의 이만큼부터 */
const TIP_FROM = 0.55;
/** 겹화살: 양옆으로 벌어지는 각도 */
const VOLLEY_SPREAD = 0.13;

/** 지금 갈래의 힘. 그 갈래가 아니면 0 */
const pathOf = (p: DuelPlan, kind: PathKind): number =>
  p.config.path?.kind === kind ? p.config.path.power : 0;

/** 휘두른 뒤에 갈래의 힘이 따라온다: 칼바람, 땅울림, 날아오는 것 쳐 내기 */
function afterSwing(p: DuelPlan, s: DuelState, strike: CombatStrike, heavy: boolean, dir: number) {
  const { me, foe } = s;
  evoSwing(s, heavy, dir, strike.damage);
  const wave = heavy ? pathOf(p, 'wave') : 0;
  if (wave > 0) {
    const [cx, cy] = [Math.cos(dir), Math.sin(dir)];
    s.rocks.push({
      x: me.x + cx * 20,
      y: me.y + cy * 20,
      vx: cx * 460,
      vy: cy * 460,
      damage: strike.damage * wave,
      emoji: '',
      wave: true,
    });
  }
  // 다른 전설에게서 받은 '되돌아오는' 힘은 한 번 더 베어 들어온다
  const { back } = talentsOf(p);
  if (heavy && back > 0 && !duelWeapon(p).bow)
    me.again = {
      at: s.t + FLURRY_MS * 2,
      dir,
      power: (back * strike.damage) / duelWeapon(p).light.damage,
    };
  const sweep = pathOf(p, 'sweep');
  if (sweep > 0)
    s.shots = s.shots.filter((shot) => {
      const far = Math.hypot(shot.x - me.x, shot.y - me.y) - p.config.player.radius;
      const off = angleDiff(Math.atan2(shot.y - me.y, shot.x - me.x), dir);
      if (far > strike.reach + 14 || off > (strike.arc * Math.PI) / 360) return true;
      sendBack(p, s, shot, sweep);
      s.events.push({ type: 'swat', x: shot.x, y: shot.y });
      return false;
    });
  const quake = heavy ? pathOf(p, 'quake') : 0;
  if (quake > 0) {
    s.events.push({ type: 'quake', x: me.x, y: me.y });
    const flying = foe.phase === 'act' && foeMove(p, s).kind === 'leap';
    const d = Math.hypot(foe.x - me.x, foe.y - me.y) - duelEnemy(p).radius;
    if (!flying && !foeIsAway(s) && foe.twins.length === 0 && d <= QUAKE_RADIUS)
      wound(p, s, strike.damage * quake, false);
  }
}

/** 적 말고 싸움터에 놓인 것들에 닿았다: 졸개·가짜·불씨·거미줄·등불·돌려세울 불덩이 */
function brush(p: DuelPlan, s: DuelState, dir: number, reached: SweepReach): void {
  const { me } = s;
  if (!s.hold) knockCrew(s, dir, reached);
  popTwins(p, s, reached(duelEnemy(p).radius));
  snuff(s, reached(COAL_RADIUS));
  // 밟고 선 것은 어디를 보고 치든 걷힌다
  shear(s, (x, y) => Math.hypot(x - me.x, y - me.y) < 40 || reached(20)(x, y));
  light(p, s, reached(16));
  // 발밑의 불덩이는 어디를 보고 치든 닿는다
  turnBack(s, (x, y) => Math.hypot(x - me.x, y - me.y) < 34 || reached(22)(x, y));
}
type SweepReach = (size: number) => (x: number, y: number) => boolean;
/** 넋의 짓이 지나간 자리(M9-105) */
function sweepThings(p: DuelPlan, s: DuelState, reached: SweepReach): void {
  brush(p, s, s.me.dir, reached);
  const { soul } = s;
  if (soul && !soul.knocked) soul.knocked = knockOrb(p, s, CHIP.heavy, reached(14));
}

function landStrike(
  p: DuelPlan,
  s: DuelState,
  strike: CombatStrike,
  heavy: boolean,
  dir: number,
): void {
  const { me, foe } = s;
  const enemy = duelEnemy(p);
  const reached = (size: number) => (x: number, y: number) => {
    const far = Math.hypot(x - me.x, y - me.y) - size - p.config.player.radius;
    const off = angleDiff(Math.atan2(y - me.y, x - me.x), dir);
    return far <= strike.reach && off <= (strike.arc * Math.PI) / 360;
  };
  brush(p, s, dir, reached);
  knockOrb(p, s, heavy ? CHIP.heavy : CHIP.light, reached(14));
  const d = Math.hypot(foe.x - me.x, foe.y - me.y);
  if (d - enemy.radius - p.config.player.radius > strike.reach) return;
  if (
    d > enemy.radius &&
    angleDiff(Math.atan2(foe.y - me.y, foe.x - me.x), dir) > (strike.arc * Math.PI) / 360
  )
    return;
  // 뛰어올라 있거나 숨어 있는 동안은 맞지 않는다
  if (foeIsAway(s)) return;
  if (!s.hold && foe.phase === 'act' && foeMove(p, s).kind === 'leap') return;
  const gap = d - enemy.radius - p.config.player.radius;
  const tip = gap >= strike.reach * TIP_FROM ? pathOf(p, 'tip') : 0;
  if (tip > 0) s.events.push({ type: 'tip', x: foe.x, y: foe.y });
  landOn(p, s, { ...strike, damage: strike.damage * (1 + tip) }, heavy, dir);
}

/** 한 대가 적에게 닿았다(휘두르기와 화살이 함께 쓴다) */
function landOn(p: DuelPlan, s: DuelState, strike: CombatStrike, heavy: boolean, dir: number) {
  const { me, foe } = s;
  const enemy = duelEnemy(p);
  if (s.hold) {
    const [x, y] = [foe.x - Math.cos(dir) * enemy.radius, foe.y - Math.sin(dir) * enemy.radius];
    return stamp(s, dealt(p, s, strike.damage, false), 'me', x, y, heavy);
  }
  unmask(p, s);
  chip(p, s, heavy ? CHIP.heavy : CHIP.light);
  strikeVital(p, s);
  const open = foeIsOpen(p, s);
  const crusted = foeIsCrusted(p, s);
  const curled = (foeIsCurled(p, s) && !strike.pierce) || crusted;
  // 공격을 흘린 뒤의 한 대(틈새 치기)
  const flow = s.t < me.counterUntil ? 1 + talentsOf(p).counter : 1;
  me.counterUntil = 0;
  const fang = s.t < me.fangUntil ? 1 + talentsOf(p).fang : 1;
  if (fang > 1) s.events.push({ type: 'fang', x: foe.x, y: foe.y });
  me.fangUntil = 0;
  // 네 번째 치기마다 번개가 따라 떨어진다(번개 촉)
  if (!heavy) me.hits += 1;
  const flurry = pathOf(p, 'flurry');
  if (flurry > 0 && !heavy && me.hits % FLURRY_EVERY === 0) {
    me.again = { at: s.t + FLURRY_MS, dir, power: flurry };
    s.events.push({ type: 'flurry', x: me.x, y: me.y, dir });
  }
  const spark = !heavy && me.hits % SPARK_EVERY === 0 ? (p.config.spark ?? 0) : 0;
  const { arc } = talentsOf(p);
  const kind = 1 + denOf(p, heavy ? 'heavy' : 'light');
  const team = (s.pack ? teamMul(s, heavy) : 1) * readMul(s, heavy);
  const amount = dealt(p, s, strike.damage * kind * flow * fang * (1 + spark + arc) * team, curled);
  if (arc > 0) arcOut(p, s);
  foe.hp = Math.max(lifeOf(s), foe.hp - amount);
  const hx = foe.x - Math.cos(dir) * enemy.radius * 0.5;
  const hy = foe.y - Math.sin(dir) * enemy.radius * 0.5;
  s.events.push({
    type: 'hit',
    x: hx,
    y: hy,
    amount,
    heavy,
    open,
    ...(spark > 0 && { spark: true }),
    ...(s.pack && isBehind(s) && { back: true }),
  });
  if (s.evo && s.evo.level > 0 && s.evo.moon)
    s.events.push({ type: 'moonHit', x: hx, y: hy, both: true });
  if (s.pack) {
    noticeHit(s, heavy ? 'heavy' : 'light');
    if (team > 1) teamUp(s, handsOf(p, s), dir, amount);
  }
  charge(p, s, heavy ? ENERGY.heavy : ENERGY.light);
  const leech = denOf(p, 'leech');
  if (leech > 0) me.hp = Math.min(me.maxHp, me.hp + Math.max(1, Math.round(me.maxHp * leech)));
  if (foe.hp <= 0) {
    s.outcome = 'won';
    return;
  }
  // 짝 힘: 달그림자 베기, 터지는 불꽃
  if (fang > 1 && denOf(p, 'twin') > 0) wound(p, s, strike.damage * kind * fang, heavy);
  if (heavy && denOf(p, 'burst') > 0 && s.outcome === 'playing') {
    s.events.push({ type: 'blast', x: foe.x, y: foe.y, r: 60 });
    wound(p, s, strike.damage * kind * denOf(p, 'burst'), true);
  }
  if (s.outcome !== 'playing') return;
  if (heavy && p.config.burn) {
    // 아직 안 탄 불은 새 불에 보탠다
    const { burn } = foe;
    const rest = burn ? burn.left * burn.damage : 0;
    foe.burn = {
      left: BURN_TICKS,
      at: burn?.at ?? s.t + BURN_MS,
      damage: Math.max(1, Math.round((amount * p.config.burn + rest) / BURN_TICKS)),
    };
  }
  if (curled) {
    s.events.push({ type: 'blocked', x: hx, y: hy });
    const move = foeMove(p, s);
    if (move.kind === 'curl' && !duelWeapon(p).bow) hurtMe(p, s, move.thorns, foe.x, foe.y);
    return;
  }
  if (foe.phase !== 'act') {
    foe.x = clamp(
      foe.x + Math.cos(dir) * strike.push,
      ARENA.left + enemy.radius,
      ARENA.right - enemy.radius,
    );
    foe.y = clamp(
      foe.y + Math.sin(dir) * strike.push,
      ARENA.top + enemy.radius,
      ARENA.bottom - enemy.radius,
    );
  }
  // 몰아치면 휘청한다. 날뛰는 중에는 버틴다
  const daze = pathOf(p, 'daze');
  if (daze > 0 && !heavy && me.hits % DAZE_EVERY === 0 && foe.phase !== 'act') {
    s.events.push({ type: 'interrupt', x: foe.x, y: foe.y });
    floor(p, s, daze);
    return;
  }
  const stop = (strike.interrupt ?? 0) + (heavy ? talentsOf(p).heavyStop : 0);
  if (stop > 0 && foe.phase === 'windup') {
    s.events.push({ type: 'interrupt', x: foe.x, y: foe.y });
    foe.queue = [foe.queue[0]!];
    setPhase(s, 'stunned', stop);
  }
}

// ── 둔갑 (M8-06a) ───────────────────────────────────────────

/** 가짜를 친 자리가 터지기까지 */
const FAKE_MS = 520;

/** 맞은 가짜는 사라지고 그 자리가 잠깐 뒤에 터진다. 하나라도 맞았으면 true */
function popTwins(p: DuelPlan, s: DuelState, struck: (x: number, y: number) => boolean): boolean {
  const { foe } = s;
  if (foe.twins.length === 0) return false;
  const move = foeMove(p, s);
  const hit = foe.twins.filter((v) => struck(v.x, v.y));
  if (move.kind !== 'split' || hit.length === 0) return false;
  foe.twins = foe.twins.filter((v) => !hit.includes(v));
  for (const { x, y } of hit) {
    s.events.push({ type: 'fake', x, y });
    s.hazards.push({
      kind: 'mark',
      id: s.hazardCount++,
      born: s.t,
      at: s.t + FAKE_MS,
      follow: false,
      x,
      y,
      r: move.radius,
      stay: 0,
      damage: move.damage,
      emoji: move.emoji,
    });
  }
  return true;
}

/** 둔갑한 진짜나 덮쳐 오던 것이 맞았다: 재주가 풀리고 주저앉는다(이 한 대부터 빈틈) */
function unmask(p: DuelPlan, s: DuelState): void {
  const { foe } = s;
  const move = foeMove(p, s);
  if (foe.phase !== 'act' || (move.kind !== 'split' && move.kind !== 'veil')) return;
  floor(p, s, move.stun);
  s.events.push({ type: 'unmask', x: foe.x, y: foe.y, dive: move.kind === 'veil' });
}

/** 껍질을 깨는 힘 */
const CHIP = { light: 1, heavy: 3, bomb: 5 };

/** 굳은 껍질을 친다. 다 깨지면 주저앉는다(그 한 대부터 빈틈) */
function chip(p: DuelPlan, s: DuelState, power: number): void {
  const { foe } = s;
  const move = foeMove(p, s);
  if (foe.phase !== 'act' || move.kind !== 'crust') return;
  foe.shell -= power;
  if (foe.shell > 0) {
    s.events.push({ type: 'chip', x: foe.x, y: foe.y });
    return;
  }
  floor(p, s, move.stun);
  s.events.push({ type: 'crack', x: foe.x, y: foe.y });
}

/** 창끝의 번개가 번지는 거리 */
const ARC_REACH = 105;

/** 맞은 적에게서 둘레의 불씨·거미줄·여의주로 번개가 번진다 */
function arcOut(p: DuelPlan, s: DuelState): void {
  const { x, y } = s.foe;
  const near = (cx: number, cy: number) => Math.hypot(cx - x, cy - y) <= ARC_REACH;
  const to = s.hazards.flatMap((h) =>
    (h.kind === 'coal' || h.kind === 'silk' || h.kind === 'orb') && near(h.x, h.y)
      ? [{ x: h.x, y: h.y }]
      : [],
  );
  s.events.push({ type: 'arc', from: { x, y }, to });
  if (to.length === 0) return;
  snuff(s, near);
  shear(s, near);
  knockOrb(p, s, CHIP.light, near);
}

/** 여의주를 친다. 다 깎이면 깨지며 적이 주저앉는다 */
function knockOrb(
  p: DuelPlan,
  s: DuelState,
  power: number,
  struck: (x: number, y: number) => boolean,
): boolean {
  let hit = false;
  for (const h of s.hazards) {
    if (h.kind !== 'orb' || !struck(h.x, h.y)) continue;
    const { x, y } = h;
    h.hp -= power;
    hit = true;
    if (h.hp > 0) {
      s.events.push({ type: 'orbHit', x, y, left: h.hp });
      continue;
    }
    s.hazards = s.hazards.filter((v) => v !== h);
    s.events.push({ type: 'orbBreak', x, y });
    floor(p, s, h.stun);
    return true;
  }
  return hit;
}

/** 꺼진 등불을 켠다. 다 켜면 어둠이 걷히며 적이 주저앉는다 */
function light(p: DuelPlan, s: DuelState, struck: (x: number, y: number) => boolean): boolean {
  const h = s.hazards.find((v) => v.kind === 'lamps');
  if (h?.kind !== 'lamps') return false;
  let hit = false;
  for (const v of h.lamps) {
    if (v.lit || !struck(v.x, v.y)) continue;
    v.lit = true;
    hit = true;
    s.events.push({ type: 'lit', x: v.x, y: v.y, left: h.lamps.filter((l) => !l.lit).length });
  }
  if (hit && h.lamps.every((v) => v.lit)) {
    s.events.push({ type: 'dawn' });
    floor(p, s, h.stun);
  }
  return hit;
}

/** 거미줄을 밟았을 때 걸음에 곱하는 값 */
const SILK_SLOW = 0.45;
export const onSilk = (s: DuelState): boolean =>
  s.hazards.some(
    (h) => h.kind === 'silk' && s.t >= h.born && Math.hypot(h.x - s.me.x, h.y - s.me.y) < h.r,
  );

/** 닿은 거미줄을 걷는다. 치던 것은 그대로 나아간다 */
function shear(s: DuelState, struck: (x: number, y: number) => boolean): void {
  s.hazards = s.hazards.filter((h) => {
    if (h.kind !== 'silk' || !struck(h.x, h.y)) return true;
    s.events.push({ type: 'cut', x: h.x, y: h.y });
    return false;
  });
}

/** 닿은 불씨를 끈다 */
function snuff(s: DuelState, struck: (x: number, y: number) => boolean): boolean {
  let hit = false;
  s.hazards = s.hazards.filter((h) => {
    if (h.kind !== 'coal' || !struck(h.x, h.y)) return true;
    s.events.push({ type: 'snuff', x: h.x, y: h.y });
    hit = true;
    return false;
  });
  return hit;
}

/** 싸움터에 둥글게 서서, 그 가운데 하나가 진짜가 된다 */
function splitUp(p: DuelPlan, s: DuelState, count: number): void {
  const { foe } = s;
  const rng = createRng(p.seed, 'duel-split', foe.phraseCount, foe.queue.length);
  const turn = rng.range(0, Math.PI * 2);
  const spots = Array.from({ length: count }, (_, i) => {
    const a = turn + (i / count) * Math.PI * 2;
    return {
      x: (ARENA.left + ARENA.right) / 2 + Math.cos(a) * 112,
      y: (ARENA.top + ARENA.bottom) / 2 + Math.sin(a) * 132,
    };
  });
  const [real] = spots.splice(rng.int(0, count - 1), 1);
  Object.assign(foe, real);
  foe.twins = spots;
}

// ── 사냥꾼 비법 (M8-08d) ────────────────────────────────────

/** 하던 것을 멈추고 주저앉는다. 이미 주저앉았으면 더 긴 쪽을 따르고, 온통 덮던 것도 함께 멎는다 */
function floor(p: DuelPlan, s: DuelState, ms: number): void {
  const { foe } = s;
  const r = duelEnemy(p).radius;
  // 가장자리를 넘나들던 것은 안쪽에 떨어진다
  foe.x = clamp(foe.x, ARENA.left + r, ARENA.right - r);
  foe.y = clamp(foe.y, ARENA.top + r, ARENA.bottom - r);
  foe.queue = [foe.queue[0]!];
  // 온통 덮던 것과 길을 막던 몸통도 함께 멎는다
  s.hazards = s.hazards.filter(
    (h) => !['flood', 'body', 'breath', 'lamps', 'tiles', 'noose'].includes(h.kind),
  );
  setPhase(s, 'stunned', foe.phase === 'stunned' ? Math.max(ms, foe.until - s.t) : ms);
}

/** 땅에 있는 적이 덫을 밟으면 발이 묶인다 */
function springTrap(p: DuelPlan, s: DuelState): void {
  const { trap, foe } = s;
  if (!trap || foe.phase === 'stunned') return;
  if (foe.phase === 'act' && ['leap', 'veil'].includes(foeMove(p, s).kind)) return;
  const { radius, stunMs } = p.config.player.trap;
  if (Math.hypot(foe.x - trap.x, foe.y - trap.y) > radius) return;
  s.trap = null;
  floor(p, s, stunMs);
  s.events.push({ type: 'trapped', ...trap });
}

/** 고비가 있는 적의 체력이 크게 줄면 내가 선 곳의 옆쪽에 급소가 보인다 */
function showVital(p: DuelPlan, s: DuelState): void {
  const { foe, me } = s;
  if (s.vital && s.t >= s.vital.until) s.vital = null;
  const { at, ms } = p.config.player.vital;
  if (!p.kit?.vital || !duelEnemy(p).rage) return;
  const below = at.filter((k) => foe.hp <= foe.maxHp * k).length;
  if (below <= s.vitals) return;
  s.vitals = below;
  const mine = Math.atan2(me.y - foe.y, me.x - foe.x);
  const first = createRng(p.seed, 'duel-vital', below).chance(0.5) ? 1 : -1;
  // 벽에 붙어 돌아갈 수 없는 쪽이면 반대쪽
  const room = (side: number) => {
    const x = foe.x + Math.cos(mine + side * VITAL_TURN) * 60;
    const y = foe.y + Math.sin(mine + side * VITAL_TURN) * 60;
    return x > ARENA.left && x < ARENA.right && y > ARENA.top && y < ARENA.bottom;
  };
  const side = room(first) || !room(-first) ? first : -first;
  s.vital = { dir: mine + side * VITAL_TURN, until: s.t + ms };
  s.events.push({ type: 'spot' });
}
/** 내가 선 쪽에서 이만큼 돌아간 곳에 보인다 */
const VITAL_TURN = (110 * Math.PI) / 180;

/** 급소가 있는 쪽에서 쳤으면 주저앉는다(이 한 대부터 빈틈) */
function strikeVital(p: DuelPlan, s: DuelState): void {
  const { vital, foe, me } = s;
  const { arc, stunMs } = p.config.player.vital;
  if (!vital) return;
  const from = Math.atan2(me.y - foe.y, me.x - foe.x);
  if (angleDiff(from, vital.dir) > (arc * Math.PI) / 360) return;
  s.vital = null;
  floor(p, s, stunMs);
  s.events.push({ type: 'vital', x: foe.x, y: foe.y });
}

// ── 동료 ────────────────────────────────────────────────────

const PET_RUN = 420;

function stepPet(p: DuelPlan, s: DuelState, dt: number, use: boolean): void {
  const def = p.kit?.pet;
  const { pet, me, foe } = s;
  if (!def || !pet) return;
  // 1초마다 조금씩 찬다
  if (def.boon?.kind === 'regen' && Math.floor(s.t / 1000) > Math.floor(s.t / 1000 - dt))
    me.hp = Math.min(me.maxHp, me.hp + Math.max(1, Math.round(me.maxHp * def.boon.value)));
  if (pet.burst) return stepBurst(p, s, def);
  if (use && canBurst(p, s)) return startBurst(s, 0);
  if (use && s.t >= pet.readyAt) {
    charge(p, s, ENERGY.trick);
    pet.readyAt = s.t + def.cooldownMs * talentsOf(p).cooldown;
    pet.from = s.t;
    s.events.push({ type: 'trick' });
    if (denOf(p, 'buddy') > 0) {
      refreshDash(s);
      me.throwReadyAt = 0;
    }
    give(s, def);
    if (def.kind === 'ram') pet.rushing = true;
    else {
      pet.until = s.t + def.ms;
      // 이미 준비하던 공격도 늦춘다
      if (def.kind === 'swirl' && foe.phase === 'windup')
        foe.until += (foe.until - s.t) * def.power;
      // 뛰어들려던 곳과 달려들려던 쪽도 동료에게로
      if (def.kind === 'bark' && foe.phase === 'windup') aimAt(p, s);
    }
  }
  if (pet.afterAt !== null && s.t >= pet.afterAt && !pet.rushing) after(p, s, def);
  if (s.outcome !== 'playing') return;
  if (s.t < pet.stopUntil && (foe.phase === 'windup' || foeIsCurled(p, s))) {
    pet.stopUntil = s.t;
    stop(s, pet.stopMs);
  }
  const walk = (x: number, y: number, speed: number, stopAt: number): boolean => {
    const d = Math.hypot(x - pet.x, y - pet.y);
    // 소수점 오차로 코앞에서 영영 닿지 못하는 일이 없게 반 걸음은 봐준다
    if (d <= stopAt + 0.5) return true;
    const step = Math.min(d - stopAt, speed * def.pace * dt);
    pet.x = clamp(pet.x + ((x - pet.x) / d) * step, ARENA.left + 10, ARENA.right - 10);
    pet.y = clamp(pet.y + ((y - pet.y) / d) * step, ARENA.top + 10, ARENA.bottom - 10);
    return false;
  };
  if (pet.rushing) {
    if (!walk(foe.x, foe.y, PET_RUN * 1.2, duelEnemy(p).radius + 8)) return;
    pet.rushing = false;
    // 뛰어올라 있으면 헛받는다 → 내려올 때까지 기다렸다 받는다
    if (foeIsAway(s) || (foe.phase === 'act' && foeMove(p, s).kind === 'leap')) pet.rushing = true;
    else ram(p, s, def);
  } else if (trickOn(p, s, 'bark')) {
    // 적을 사이에 두고 나와 반대쪽으로 달아난다
    const a = Math.atan2(foe.y - me.y, foe.x - me.x);
    walk(foe.x + Math.cos(a) * 95, foe.y + Math.sin(a) * 95, PET_RUN * 0.6, 12);
  } else if (trickOn(p, s, 'swirl')) {
    const a = s.t / 170;
    walk(foe.x + Math.cos(a) * 34, foe.y - 30 + Math.sin(a) * 12, PET_RUN, 1);
  } else if (pet.riding) {
    // 타고 있으면 한 몸이고, 재주를 부리고 왔으면 얼른 돌아와 다시 태운다
    if (isMounted(s) || walk(me.x, me.y + MOUNT_Y, PET_RUN * 1.6, 6))
      Object.assign(pet, { x: me.x, y: me.y + MOUNT_Y });
  } else walk(me.x + (me.x > foe.x ? 24 : -24), me.y + 16, PET_RUN * 0.6, 6);
}

/** 탄 펫은 내 발치에 있다 */
const MOUNT_Y = 6;
/** 지금 등에 타고 있는지. 한 걸음에 움직이는 만큼은 떨어져 있어도 탄 것으로 본다 */
export const isMounted = ({ pet, pack, me }: DuelState): boolean =>
  !me.dash &&
  ((!!pack && pack.riding >= 0) ||
    (!!pet?.riding &&
      !pet.rushing &&
      !pet.burst &&
      Math.hypot(pet.x - me.x, pet.y - MOUNT_Y - me.y) < 16));

/** 재주에 이어 때리기까지와, 신난 동안(M9-04) */
const AFTER_MS = 420;
const FURY_MS = 6000;
/** 재주를 부린 뒤 이만큼 안에 준비하는 첫 공격을 멈춘다 */
const STOP_MS = 4500;

/** 자란 펫이 재주를 부리면 저마다의 새 힘이 함께 듣는다 */
function give(s: DuelState, { gifts }: { gifts: PetGifts }): void {
  const { me } = s;
  const pet = s.pet!;
  if (gifts.strike) pet.afterAt = s.t + AFTER_MS;
  if (gifts.stun) {
    pet.stopUntil = s.t + STOP_MS;
    pet.stopMs = gifts.stun * 1000;
  }
  if (gifts.fury) {
    pet.fury = gifts.fury;
    pet.furyUntil = s.t + FURY_MS;
  }
  // 쌓이지는 않는다
  if (gifts.shield) pet.shield = Math.max(pet.shield, gifts.shield);
  if (gifts.heal && me.hp < me.maxHp) {
    const amount = Math.min(me.maxHp - me.hp, Math.ceil(me.maxHp * gifts.heal));
    me.hp += amount;
    s.events.push({ type: 'eat', amount });
  }
}

/** 이어 때린다. 숨었거나 뛰어올랐으면 내려올 때까지 기다린다 */
function after(p: DuelPlan, s: DuelState, { gifts }: DuelPet): void {
  const { foe } = s;
  if (foeIsAway(s) || (foe.phase === 'act' && foeMove(p, s).kind === 'leap')) return;
  s.pet!.afterAt = null;
  s.events.push({ type: 'after', x: foe.x, y: foe.y });
  wound(p, s, duelWeapon(p).heavy.damage * gifts.strike!, true);
}

// ── 큰 재주(M9-05): 때리고 피하면 기운이 차고, 가득 차면 펫 단추가 큰 재주가 된다 ──

/** 한 번에 차는 기운 */
const ENERGY = { light: 0.022, heavy: 0.06, dodge: 0.1, trick: 0.08 };
/** 큰 재주 하나의 길이와, 처음 때리기까지 */
export const BURST_MS = 1700;
export const BURST_RISE = 600;

export const burstOf = (p: DuelPlan, index: number) => p.kit?.pet?.bursts[index];

function charge(p: DuelPlan, s: DuelState, amount: number): void {
  const { pet } = s;
  if (!pet || pet.energy >= 1 || !burstOf(p, 0)) return;
  pet.energy = Math.min(1, pet.energy + amount);
  if (pet.energy >= 1) s.events.push({ type: 'brim' });
}

/** 숨거나 뛰어오른 적에게는 헛터지지 않게 기다린다 */
export const canBurst = (p: DuelPlan, s: DuelState): boolean =>
  !!s.pet &&
  s.pet.energy >= 1 &&
  !s.pet.burst &&
  !!burstOf(p, 0) &&
  !foeIsAway(s) &&
  !(s.foe.phase === 'act' && foeMove(p, s).kind === 'leap');

function startBurst(s: DuelState, index: number): void {
  const pet = s.pet!;
  pet.energy = 0;
  pet.rushing = false;
  pet.burst = { index, from: s.t, done: 0 };
  // 터뜨리는 동안과 그 뒤 잠깐은 다치지 않는다
  s.me.safeUntil = Math.max(s.me.safeUntil, s.t + BURST_MS + 500);
  s.events.push({ type: 'burst', index });
}

function stepBurst(p: DuelPlan, s: DuelState, def: DuelPet): void {
  const { me, foe } = s;
  const pet = s.pet!;
  const now = pet.burst!;
  const big = def.bursts[now.index]!;
  const age = s.t - now.from;
  const gap = (BURST_MS - BURST_RISE - 150) / Math.max(1, big.hits - 1);
  if (now.done < big.hits && age >= BURST_RISE + gap * now.done) {
    now.done += 1;
    if (now.done === 1 && big.carry) {
      const side = me.x > foe.x ? 1 : -1;
      const off = duelEnemy(p).radius + 26;
      me.x = clamp(foe.x + side * off, ARENA.left + 14, ARENA.right - 14);
      me.y = clamp(foe.y + 8, ARENA.top + 14, ARENA.bottom - 14);
      me.dir = side > 0 ? Math.PI : 0;
    }
    s.events.push({ type: 'crash', x: foe.x, y: foe.y });
    wound(p, s, duelWeapon(p).heavy.damage * big.power, true);
    if (s.outcome !== 'playing') return;
  }
  Object.assign(pet, big.carry ? { x: me.x, y: me.y } : {});
  if (age < BURST_MS) return;
  pet.burst = null;
  give(s, {
    gifts: {
      stun: big.stun,
      ...(big.heal && { heal: big.heal }),
      ...(big.shield && { shield: big.shield }),
      ...(big.fury && { fury: big.fury }),
    },
  });
  if (def.bursts[now.index + 1]) startBurst(s, now.index + 1);
}

/** 준비하던 공격을 멈추고 넘어뜨린다 */
function stop(s: DuelState, ms: number): void {
  const { foe } = s;
  s.events.push({ type: 'interrupt', x: foe.x, y: foe.y });
  foe.queue = [foe.queue[0]!];
  setPhase(s, 'stunned', ms);
}

/** 들이받기: 웅크림을 풀고, 준비하던 공격을 멈춘다 */
function ram(p: DuelPlan, s: DuelState, def: DuelPet): void {
  const f = s.foe;
  // 동료는 냄새로 진짜를 안다
  unmask(p, s);
  chip(p, s, CHIP.heavy);
  const amount = dealt(p, s, def.power, foeIsCrusted(p, s));
  const open = foeIsOpen(p, s);
  f.hp = Math.max(0, f.hp - amount);
  s.events.push({ type: 'hit', x: f.x, y: f.y, amount, heavy: true, open });
  if (f.hp <= 0) {
    s.outcome = 'won';
    return;
  }
  if (f.phase === 'windup' || foeIsCurled(p, s)) stop(s, def.ms);
}

// ── 적 ──────────────────────────────────────────────────────

function setPhase(s: DuelState, phase: DuelState['foe']['phase'], ms: number): void {
  if (s.evo && phase !== 'act') s.evo.under = false;
  if (phase !== 'act') {
    s.foe.twins = [];
    s.foe.dive = null;
  }
  s.foe.phase = phase;
  s.foe.from = s.t;
  s.foe.until = s.t + ms;
}

/** 고비를 여는 큰 공격 앞의 숨 고르기 */
const ENTER_MS = 700;

/** 이번 행동을 끝내고 다음 행동으로. 묶음이 끝났으면 새 묶음과 숨 고르기 */
function nextMove(p: DuelPlan, s: DuelState): void {
  const f = s.foe;
  const enemy = duelEnemy(p);
  const sweep = s.pack ? countMove(s, p.kit!.pack!) : false;
  f.queue.shift();
  const next = stagesOf(enemy)[f.stage];
  if (next && f.hp <= f.maxHp * next.below) {
    f.stage += 1;
    f.enraged = true;
    f.lastPhrase = -1;
    f.queue = [];
    s.events.push({ type: 'rage', last: f.stage > 1 });
    if (next.enter) {
      f.queue = [...next.enter];
      f.phraseCount += 1;
      return setPhase(s, 'gap', ENTER_MS);
    }
  }
  // 조이기는 준비하다 끊겨도 다시 한다. 한 번 끊었다고 고비의 불길이 통째로 사라지지 않게
  const squeeze = stagesOf(enemy)[f.stage - 1]?.enter?.find(
    (id) => find(enemy.moves, id).kind === 'squeeze',
  );
  if (squeeze && f.queue.length === 0 && !s.hazards.some((h) => h.kind === 'edge')) {
    f.queue = [squeeze];
    return setPhase(s, 'gap', ENTER_MS);
  }
  if (sweep) {
    f.queue.unshift(SWEEP_ID);
    return beginMove(p, s);
  }
  if (f.queue.length > 0) return beginMove(p, s);
  pickPhrase(p, s);
  setPhase(s, 'gap', enemy.gapMs);
}

function aim(p: DuelPlan, s: DuelState): void {
  const { foe } = s;
  const at = prey(p, s);
  foe.dir = Math.atan2(at.y - foe.y, at.x - foe.x);
  foe.vx = Math.cos(foe.dir);
  foe.vy = Math.sin(foe.dir);
}

/** 지금 노리는 것 쪽으로 방향과 뛰어들 곳을 정한다 */
function aimAt(p: DuelPlan, s: DuelState): void {
  const f = s.foe;
  const at = prey(p, s);
  aim(p, s);
  if (foeMove(p, s).kind === 'leap') {
    const r = duelEnemy(p).radius;
    f.tx = clamp(at.x, ARENA.left + r, ARENA.right - r);
    f.ty = clamp(at.y, ARENA.top + r, ARENA.bottom - r);
  }
}

function beginMove(p: DuelPlan, s: DuelState): void {
  const f = s.foe;
  const move = foeMove(p, s);
  f.spoiled = false;
  if (s.pack) pickTarget(s, move.kind !== 'rest');
  aimAt(p, s);
  if (move.kind === 'charge') f.bounces = move.bounces;
  const slow = trickOn(p, s, 'swirl') ? 1 + (p.kit?.pet?.power ?? 0) : 1;
  const windup = move.windup * slow;
  setPhase(s, 'windup', s.pack ? windupOf(s, windup, move.kind !== 'rest') : windup);
  if (move.kind === 'behind' && s.evo) s.evo.under = true;
}

function touchMe(
  p: DuelPlan,
  s: DuelState,
  damage: number,
  x: number,
  y: number,
  r: number,
): boolean {
  if (Math.hypot(s.me.x - x, s.me.y - y) > r + p.config.player.radius * 0.7) return false;
  hurtMe(p, s, damage, x, y);
  return true;
}

function stepFoe(p: DuelPlan, s: DuelState, dt: number): void {
  const f = s.foe;
  const enemy = duelEnemy(p);
  const r = enemy.radius;
  const inX = (x: number) => clamp(x, ARENA.left + r, ARENA.right - r);
  const inY = (y: number) => clamp(y, ARENA.top + r, ARENA.bottom - r);

  if (f.phase === 'gap') {
    // 아무도 안 남으면 두리번거린다(M9-70)
    if (s.pack && s.t < s.pack.lostUntil) {
      f.until = Math.max(f.until, s.pack.lostUntil + 200);
      return;
    }
    // 플레이어 둘레를 맴돌며 다가온다
    aim(p, s);
    const at = prey(p, s);
    const d = Math.hypot(at.x - f.x, at.y - f.y);
    const calm = s.pack ? gapWalk(s, r, d) : null;
    const forward = calm?.ahead ?? (d > 95 ? 1 : d < 60 ? -0.4 : 0.15);
    const side = f.side * (calm?.side ?? 0.6);
    f.x = inX(f.x + (f.vx * forward - f.vy * side) * enemy.speed * dt);
    f.y = inY(f.y + (f.vy * forward + f.vx * side) * enemy.speed * dt);
    if (s.t >= f.until) beginMove(p, s);
    return;
  }
  const move = foeMove(p, s);
  if (f.phase === 'windup') {
    // 돌진·던지기는 준비의 앞 60% 동안만 따라 겨눈다 → 방향이 굳은 뒤 비켜날 시간이 남는다
    if (
      ['charge', 'throw', 'yank', 'moons'].includes(move.kind) &&
      s.t < f.from + move.windup * 0.6
    )
      aim(p, s);
    if (s.t >= f.until) startAct(p, s, move);
    return;
  }
  if (f.phase === 'act') {
    if (move.kind === 'leap' && f.dive) stepBelly(p, s, move);
    else if (move.kind === 'leap') {
      const k = clamp((s.t - f.from) / Math.max(1, move.air), 0, 1);
      f.x = f.sx + (f.tx - f.sx) * k;
      f.y = f.sy + (f.ty - f.sy) * k;
      if (k >= 1) {
        s.events.push({ type: 'land', x: f.x, y: f.y });
        const { hp } = s.me;
        touchMe(p, s, move.damage, f.x, f.y, move.radius);
        if (move.swallow && s.me.hp < hp && s.me.hp > 0) return swallowMe(s, move.swallow);
        stampEcho(s, move.radius, move.damage);
        if (s.pack && strike(s, handsOf(p, s), move.damage, move.windup))
          setPhase(s, 'stunned', WHIFF_MS);
        else setPhase(s, 'recover', move.recover);
      }
    } else if (move.kind === 'charge') {
      f.x += f.vx * move.speed * dt;
      f.y += f.vy * move.speed * dt;
      const { trail } = move;
      if (trail && Math.hypot(f.x - f.trail.x, f.y - f.trail.y) >= trail.every) {
        f.trail = { x: f.x, y: f.y };
        const { radius, stay, damage, emoji } = trail;
        const until = s.t + stay;
        const id = s.hazardCount++;
        // 달려 나간 바로 뒤에 붙는다
        s.hazards.push({
          kind: 'pool',
          id,
          born: s.t,
          until,
          ...f.trail,
          r: radius,
          damage,
          emoji,
        });
      }
      if (!f.struck && touchMe(p, s, move.damage, f.x, f.y, r)) f.struck = true;
      if (s.pack && !s.pack.rammed && !s.pack.whiff) {
        const mate = s.pack.mates[s.pack.target];
        if (mate && Math.hypot(mate.x - f.x, mate.y - f.y) <= r + 16) {
          s.pack.rammed = true;
          strike(s, handsOf(p, s), move.damage, move.windup);
        }
      }
      if (shortOut(p, s)) return;
      const hitX = f.x <= ARENA.left + r || f.x >= ARENA.right - r;
      const hitY = f.y <= ARENA.top + r || f.y >= ARENA.bottom - r;
      if (hitX || hitY) {
        f.x = inX(f.x);
        f.y = inY(f.y);
        s.events.push({ type: 'wall', x: f.x, y: f.y });
        runEcho(p, s, move.speed, move.damage);
        if (f.bounces > 0) {
          f.bounces -= 1;
          f.struck = false;
          if (hitX) f.vx = -f.vx;
          if (hitY) f.vy = -f.vy;
        } else {
          if (s.pack?.whiff) s.events.push({ type: 'whiff', x: f.x, y: f.y });
          setPhase(s, 'stunned', move.stun);
        }
      }
    } else if (move.kind === 'yank') reel(p, s, move, dt);
    else if (move.kind === 'veil') stepDive(p, s, move, dt);
    else {
      if (move.kind === 'gust') blow(p, s, move, dt);
      if (move.kind === 'spin') {
        const back = move.flip && s.t > f.from + move.hold / 2 ? -1 : 1;
        f.dir += ((move.turn * Math.PI) / 180) * f.side * back * dt;
        const reach = move.half + p.config.player.radius * 0.6;
        const rx = s.me.x - f.x;
        const ry = s.me.y - f.y;
        const struck = armAngles(move.arms, f.dir).some((a) => {
          const along = rx * Math.cos(a) + ry * Math.sin(a);
          const across = ry * Math.cos(a) - rx * Math.sin(a);
          return along > 0 && along < move.length && Math.abs(across) < reach;
        });
        if (struck) hurtMe(p, s, move.damage, f.x, f.y);
      }
      if (s.t >= f.until) {
        if (move.kind === 'split')
          for (const { x, y } of [f, ...f.twins]) {
            s.events.push({ type: 'drop', x, y });
            touchMe(p, s, move.damage, x, y, move.radius);
          }
        if (move.kind === 'behind') strikeBehind(s, move, evoHands(p, s));
        if (move.kind === 'crust') {
          s.events.push({ type: 'blast', x: f.x, y: f.y, r: move.radius });
          touchMe(p, s, move.damage, f.x, f.y, move.radius);
        }
        setPhase(s, 'recover', move.recover);
      }
    }
    return;
  }
  // recover · stunned
  if (s.t < f.until) return;
  if (f.phase === 'stunned' && move.kind === 'charge') {
    setPhase(s, 'recover', move.recover);
    return;
  }
  if (move.kind === 'rest' && move.heal && !f.spoiled && f.phase === 'recover') {
    const amount = Math.min(move.heal, f.maxHp - f.hp);
    f.hp += amount;
    if (amount > 0) s.events.push({ type: 'foeHeal', amount });
  }
  nextMove(p, s);
}

function startAct(p: DuelPlan, s: DuelState, move: CombatMove): void {
  const f = s.foe;
  const { pack } = s;
  if (pack) onAct(s, move.kind !== 'rest');
  switch (move.kind) {
    case 'swipe': {
      const sweeps = move.id === SWEEP_ID;
      s.events.push({ type: 'land', x: f.x, y: f.y });
      // 펫을 노린 할퀴기는 등 뒤에 닿지 않는다. 온 둘레를 치는 것은 휩쓸기뿐이다(M9-70)
      if (!pack || sweeps || pack.target < 0 || !isBehind(s))
        touchMe(p, s, move.damage, f.x, f.y, move.radius);
      stampEcho(s, move.radius, move.damage);
      setPhase(s, 'recover', move.recover);
      if (!pack || s.outcome !== 'playing') return;
      if (sweeps) sweepAll(s, handsOf(p, s));
      else if (strike(s, handsOf(p, s), move.damage, move.windup)) setPhase(s, 'stunned', WHIFF_MS);
      return;
    }
    case 'throw':
      shoot(s, move, throwAngles(move, f.dir));
      setPhase(s, 'recover', move.recover);
      if (pack?.whiff) {
        strike(s, handsOf(p, s), move.damage, move.windup);
        setPhase(s, 'stunned', WHIFF_MS);
      } else if (pack) pack.due = { at: s.t + 300, damage: move.damage, windup: move.windup };
      return;
    case 'leap':
      f.sx = f.x;
      f.sy = f.y;
      setPhase(s, 'act', move.air);
      return;
    case 'charge':
      f.struck = false;
      f.trail = { x: f.x, y: f.y };
      f.sx = f.x;
      f.sy = f.y;
      setPhase(s, 'act', 1e9);
      return;
    case 'curl':
      setPhase(s, 'act', move.hold);
      return;
    case 'spin':
    case 'gust':
      setPhase(s, 'act', move.hold);
      return;
    case 'moons':
      startVolley(s, move);
      // 셋이 다 돌아온 뒤에야 빈틈이 난다
      setPhase(s, 'act', move.every * (move.count - 1) + EVO.back);
      return;
    case 'halo':
      startHalo(s, move);
      setPhase(s, 'recover', move.recover);
      return;
    case 'behind':
      riseBehind(s, evoHands(p, s));
      setPhase(s, 'act', EVO.behind.warn);
      return;
    case 'split':
      setPhase(s, 'act', move.hold);
      splitUp(p, s, move.count);
      return;
    case 'flood':
      setPhase(s, 'act', move.waves * move.every);
      spread(p, s, move);
      return;
    case 'breath':
      raisePillars(p, s, move);
      setPhase(s, 'act', move.tell);
      return;
    case 'web':
      castWeb(p, s, move);
      setPhase(s, 'recover', move.recover);
      return;
    case 'sweep':
      castWalls(p, s, move);
      setPhase(s, 'recover', move.recover);
      return;
    case 'shade':
      s.hazards = s.hazards.filter((h) => h.kind !== 'shade');
      for (let i = 0; i < move.count; i++)
        s.hazards.push({
          kind: 'shade',
          id: s.hazardCount++,
          born: s.t,
          until: s.t + move.hold,
          lag: move.lag * (i + 1),
          r: move.radius,
          path: [],
          damage: move.damage,
          emoji: '',
        });
      setPhase(s, 'recover', move.recover);
      return;
    case 'crust':
      f.shell = move.shell;
      setPhase(s, 'act', move.hold);
      return;
    case 'brood': {
      const turn = createRng(p.seed, 'duel-brood', s.hazardCount).range(0, Math.PI * 2);
      for (let i = 0; i < move.count; i++) {
        const a = turn + (i / move.count) * Math.PI * 2;
        const v = 210 + (i % 2) * 60;
        s.hazards.push({
          kind: 'coal',
          id: s.hazardCount++,
          born: s.t,
          x: f.x,
          y: f.y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          until: s.t + COAL_FLY_MS,
          r: COAL_RADIUS,
          speed: move.speed,
          heal: move.heal,
          damage: move.damage,
          emoji: move.emoji,
        });
      }
      setPhase(s, 'recover', move.recover);
      return;
    }
    case 'silk':
      laySilk(p, s, move);
      setPhase(s, 'recover', move.recover);
      return;
    case 'strand':
      tieStrands(p, s, move);
      setPhase(s, 'recover', move.recover);
      return;
    case 'echo':
      f.echo = { until: s.t + move.hold, lag: move.lag, mul: move.mul };
      setPhase(s, 'recover', move.recover);
      return;
    case 'moon':
      raiseMoon(p, s, move);
      setPhase(s, 'recover', move.recover);
      return;
    case 'whirl':
      s.hazards = s.hazards.filter((h) => h.kind !== 'whirl');
      s.hazards.push({
        kind: 'whirl',
        id: s.hazardCount++,
        born: s.t,
        at: s.t + move.tell,
        until: s.t + move.tell + move.hold,
        x: (ARENA.left + ARENA.right) / 2,
        y: (ARENA.top + ARENA.bottom) / 2,
        r: move.radius,
        pull: move.pull,
        damage: move.damage,
        emoji: '',
      });
      setPhase(s, 'recover', move.recover);
      return;
    case 'tiles':
      layTiles(p, s, move);
      setPhase(s, 'recover', move.recover);
      return;
    case 'noose':
      for (let i = 0; i < move.count; i++)
        s.hazards.push({
          kind: 'noose',
          id: s.hazardCount++,
          born: s.t + i * move.every,
          at: s.t + i * move.every + move.tell,
          follow: true,
          x: 0,
          y: 0,
          from: move.radius,
          speed: move.speed,
          gap: 0,
          half: (move.gap * Math.PI) / 360,
          hit: false,
          damage: move.damage,
          emoji: move.emoji,
        });
      setPhase(s, 'recover', move.recover);
      return;
    case 'band':
      setPhase(s, 'recover', callBand(p, s, move) > 0 ? move.recover : move.idle);
      return;
    case 'lamps':
      setLamps(p, s, move);
      setPhase(s, 'act', move.tell);
      return;
    case 'orb':
      floatOrb(p, s, move);
      setPhase(s, 'recover', move.recover);
      return;
    case 'yank': {
      const [rx, ry] = [s.me.x - f.x, s.me.y - f.y];
      const along = rx * f.vx + ry * f.vy;
      const across = Math.abs(ry * f.vx - rx * f.vy);
      const { hp } = s.me;
      if (along > 0 && along < move.length && across < move.half + p.config.player.radius * 0.7)
        hurtMe(p, s, move.damage, f.x, f.y);
      if (s.me.hp >= hp || s.outcome !== 'playing') return setPhase(s, 'recover', move.recover);
      s.me.kx = s.me.ky = 0;
      s.events.push({ type: 'hook' });
      setPhase(s, 'act', move.hold);
      return;
    }
    case 'squeeze': {
      const old = s.hazards.find((h) => h.kind === 'edge');
      const from = old?.kind === 'edge' ? edgeInset(s, old) : 0;
      s.hazards = s.hazards.filter((h) => h.kind !== 'edge');
      s.hazards.push({
        kind: 'edge',
        id: s.hazardCount++,
        born: s.t + EDGE_TELL,
        until: s.t + move.hold,
        from,
        margin: move.margin,
        damage: move.damage,
        emoji: move.emoji,
      });
      setPhase(s, 'recover', move.recover);
      return;
    }
    case 'veil':
      setPhase(s, 'act', 1e9);
      startDive(p, s, move, move.dives);
      return;
    case 'rain':
      dropMarks(p, s, move);
      setPhase(s, 'recover', move.recover);
      return;
    case 'ring':
      for (let i = 0; i < move.rings; i++)
        s.hazards.push({
          kind: 'ring',
          id: s.hazardCount++,
          born: s.t + i * move.every,
          x: f.x,
          y: f.y,
          speed: move.speed,
          gaps: ringGaps(move, s, i),
          half: (move.gap * Math.PI) / 360,
          hit: false,
          damage: move.damage,
          emoji: move.emoji,
        });
      s.events.push({ type: 'land', x: f.x, y: f.y });
      setPhase(s, 'recover', move.recover);
      return;
    case 'rest':
      setPhase(s, 'recover', move.recover);
  }
}

function shoot(
  s: DuelState,
  { speed, damage, emoji }: { speed: number; damage: number; emoji: string },
  angles: number[],
): void {
  const { x, y } = s.foe;
  for (const a of angles)
    s.shots.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, damage, emoji });
}

// ── 숨기와 맞바람 (M8-06a) ──────────────────────────────────

type Veil = Extract<CombatMove, { kind: 'veil' }>;

/** 노리는 것을 지나는 길의 한쪽 끝에 숨는다. 끝은 싸움터 바로 밖이다 */
function lineUp(p: DuelPlan, s: DuelState, move: Veil): void {
  const { foe } = s;
  const { x, y } = prey(p, s);
  const r = duelEnemy(p).radius;
  /** 그쪽으로 얼마나 가면 싸움터를 벗어나는가 */
  const out = (dx: number, dy: number) =>
    Math.min(
      dx > 0 ? (ARENA.right + r - x) / dx : dx < 0 ? (ARENA.left - r - x) / dx : 1e9,
      dy > 0 ? (ARENA.bottom + r - y) / dy : dy < 0 ? (ARENA.top - r - y) / dy : 1e9,
    );
  // 너무 바투 숨지 않는다
  if (out(-foe.vx, -foe.vy) < 130) {
    foe.vx = -foe.vx;
    foe.vy = -foe.vy;
  }
  const back = out(-foe.vx, -foe.vy);
  foe.dir = Math.atan2(foe.vy, foe.vx);
  foe.x = x - foe.vx * back;
  foe.y = y - foe.vy * back;
  const dive = foe.dive!;
  dive.until = dive.at + ((back + out(foe.vx, foe.vy)) / move.speed) * 1000;
}

function startDive(p: DuelPlan, s: DuelState, move: Veil, left: number): void {
  const { foe } = s;
  const a = createRng(p.seed, 'duel-veil', foe.phraseCount, foe.queue.length, left).range(
    0,
    Math.PI * 2,
  );
  foe.vx = Math.cos(a);
  foe.vy = Math.sin(a);
  foe.struck = false;
  foe.dive = { left, at: s.t + move.tell, until: 0 };
  lineUp(p, s, move);
}

function stepDive(p: DuelPlan, s: DuelState, move: Veil, dt: number): void {
  const { foe } = s;
  const dive = foe.dive!;
  if (s.t < dive.at) {
    // 앞의 절반 동안만 따라 겨눈다
    if (s.t < dive.at - move.tell / 2) lineUp(p, s, move);
    return;
  }
  if (move.body && s.t - dt * 1000 < dive.at) {
    const { half, stay, damage } = move.body;
    const grow = dive.until - dive.at;
    const far = (move.speed * grow) / 1000;
    s.hazards.push({
      kind: 'body',
      id: s.hazardCount++,
      born: s.t,
      until: s.t + grow + stay,
      grow,
      a: { x: foe.x, y: foe.y },
      b: { x: foe.x + foe.vx * far, y: foe.y + foe.vy * far },
      half,
      damage,
      emoji: '',
    });
  }
  foe.x += foe.vx * move.speed * dt;
  foe.y += foe.vy * move.speed * dt;
  const r = duelEnemy(p).radius;
  if (!foe.struck && touchMe(p, s, move.damage, foe.x, foe.y, r)) foe.struck = true;
  if (s.t < dive.until) return;
  if (dive.left > 1) return startDive(p, s, move, dive.left - 1);
  foe.x = clamp(foe.x, ARENA.left + r, ARENA.right - r);
  foe.y = clamp(foe.y, ARENA.top + r, ARENA.bottom - r);
  s.events.push({ type: 'land', x: foe.x, y: foe.y });
  setPhase(s, 'recover', move.recover);
}

/** 밀어내며 부채꼴로 날린다. 짝수 번에는 한가운데가, 홀수 번에는 그 옆이 빈다 */
function blow(
  p: DuelPlan,
  s: DuelState,
  move: Extract<CombatMove, { kind: 'gust' }>,
  dt: number,
): void {
  const { me, foe } = s;
  const body = p.config.player.radius;
  if (!me.dash) {
    const a = Math.atan2(me.y - foe.y, me.x - foe.x);
    me.x = clamp(me.x + Math.cos(a) * move.push * dt, ARENA.left + body, ARENA.right - body);
    me.y = clamp(me.y + Math.sin(a) * move.push * dt, ARENA.top + body, ARENA.bottom - body);
  }
  const age = s.t - foe.from;
  const turn = Math.floor(age / move.every);
  if (turn === Math.floor((age - dt * 1000) / move.every) || age >= move.hold) return;
  aim(p, s);
  shoot(s, move, throwAngles({ ...move, count: move.count + (turn % 2) }, foe.dir));
}

// ── 번개 그물과 장막 (M8-06a) ───────────────────────────────

/** 구슬을 싸움터 둘레에 고르게 심는다. 먼저 있던 그물은 걷는다 */
function castWeb(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'web' }>): void {
  const id = s.hazardCount++;
  const turn = createRng(p.seed, 'duel-web', id).range(0, Math.PI * 2);
  s.hazards = s.hazards.filter((h) => h.kind !== 'web');
  s.hazards.push({
    kind: 'web',
    id,
    born: s.t,
    at: s.t + move.every,
    spots: Array.from({ length: move.nodes }, (_, i) => {
      const a = turn + (i / move.nodes) * Math.PI * 2;
      return {
        x: (ARENA.left + ARENA.right) / 2 + Math.cos(a) * 118,
        y: (ARENA.top + ARENA.bottom) / 2 + Math.sin(a) * 142,
      };
    }),
    r: move.radius,
    half: move.half,
    every: move.every,
    left: move.strikes,
    stun: move.stun,
    damage: move.damage,
    emoji: move.emoji,
  });
}

/** 돌진하던 적이 구슬에 부딪혔으면 감전되어 주저앉고 그물이 걷힌다 */
function shortOut(p: DuelPlan, s: DuelState): boolean {
  const { foe } = s;
  const r = duelEnemy(p).radius;
  for (const h of s.hazards) {
    if (h.kind !== 'web') continue;
    const node = h.spots.find((v) => Math.hypot(v.x - foe.x, v.y - foe.y) <= h.r + r);
    if (!node) continue;
    s.hazards = s.hazards.filter((v) => v !== h);
    floor(p, s, h.stun);
    s.events.push({ type: 'shock', x: node.x, y: node.y });
    return true;
  }
  return false;
}

/** 나에게서 먼 쪽 끝에서 밀려온다. 틈은 앞의 틈에서 걸어서 닿을 만한 곳에 난다 */
function castWalls(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'sweep' }>): void {
  const { me } = s;
  const rng = createRng(p.seed, 'duel-sweep', s.hazardCount);
  const half = move.gap / 2;
  // 앞의 장막이 아직 지나가는 중이면 같은 쪽에서 그 뒤를 잇는다(엇갈리면 피할 길이 없다)
  const before = s.hazards.filter((h) => h.kind === 'wall').at(-1);
  let last = before?.gap ?? null;
  const flat = before ? before.nx !== 0 : rng.chance(0.4);
  const nx = before?.nx ?? (flat ? (me.x > (ARENA.left + ARENA.right) / 2 ? 1 : -1) : 0);
  const ny = before?.ny ?? (flat ? 0 : me.y > (ARENA.top + ARENA.bottom) / 2 ? 1 : -1);
  const speed = before?.speed ?? move.speed;
  const first = Math.max(s.t + WALL_TELL, before ? before.born + move.every : 0);
  const [lo, hi] = flat ? [ARENA.top, ARENA.bottom] : [ARENA.left, ARENA.right];
  // 다음 줄이 올 때까지 여유 있게 걸을 수 있는 거리
  const walk = (p.config.player.speed * (move.every - 350)) / 1000 + half;
  for (let i = 0; i < move.waves; i++) {
    const from: number = last ?? (flat ? me.y : me.x);
    const reach = Math.max(60, walk);
    const gap = rng.range(
      Math.max(lo + half, Math.min(hi - half, from - reach)),
      Math.min(hi - half, Math.max(lo + half, from + reach)),
    );
    s.hazards.push({
      kind: 'wall',
      id: s.hazardCount++,
      born: first + i * move.every,
      nx,
      ny,
      speed,
      gap,
      half,
      hit: false,
      damage: move.damage,
      emoji: move.emoji,
    });
    last = gap;
  }
}

/** 장막의 두께 */
const WALL_WIDTH = 16;

/** 떨어뜨릴 자리를 차례로 표시한다 */
function dropMarks(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'rain' }>): void {
  const f = s.foe;
  const at = prey(p, s);
  const dir = Math.atan2(at.y - f.y, at.x - f.x);
  const rng = createRng(p.seed, 'duel-rain', s.hazardCount);
  const r = move.radius;
  for (let i = 0; i < move.count; i++) {
    let { x, y } = at;
    if (move.shape === 'line') {
      const far = duelEnemy(p).radius + r * (0.8 + i * 1.5);
      x = f.x + Math.cos(dir) * far;
      y = f.y + Math.sin(dir) * far;
      if (x < ARENA.left || x > ARENA.right || y < ARENA.top || y > ARENA.bottom) break;
    } else if (move.shape === 'scatter' && i > 0) {
      x = rng.range(ARENA.left + r, ARENA.right - r);
      y = rng.range(ARENA.top + r, ARENA.bottom - r);
    }
    const born = s.t + i * move.every;
    s.hazards.push({
      kind: 'mark',
      id: s.hazardCount++,
      born,
      at: born + move.delay,
      follow: move.shape === 'chase',
      x,
      y,
      r,
      stay: move.stay ?? 0,
      damage: move.damage,
      emoji: move.emoji,
    });
  }
}

/** 덮칠 때마다 멀쩡할 자리를 정한다. 앞의 자리에서 걸어서 닿을 만한 곳이다 */
function spread(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'flood' }>): void {
  const rng = createRng(p.seed, 'duel-flood', s.hazardCount);
  const r = move.radius;
  // 어느 자리에 섰든 다음 차례에 갈 곳이 있게, 자리마다 저마다의 다음 자리를 둔다
  let last: Spot[] = [];
  for (let i = 0; i < move.waves; i++) {
    const spots: Spot[] = [];
    for (let tries = 0; spots.length < move.safe; tries++) {
      const from = last[spots.length] ?? s.me;
      const a = rng.range(0, Math.PI * 2);
      const far = rng.range(80, 80 + move.every / 18);
      const x = clamp(from.x + Math.cos(a) * far, ARENA.left + r, ARENA.right - r);
      const y = clamp(from.y + Math.sin(a) * far, ARENA.top + r, ARENA.bottom - r);
      const clear =
        Math.hypot(x - from.x, y - from.y) > 60 &&
        Math.hypot(x - s.foe.x, y - s.foe.y) > duelEnemy(p).radius + r * 0.7 &&
        spots.every((v) => Math.hypot(x - v.x, y - v.y) > r * 2.2);
      if (!clear && tries < 50) continue;
      spots.push({ x, y });
      tries = 0;
    }
    const born = s.t + i * move.every;
    s.hazards.push({
      kind: 'flood',
      id: s.hazardCount++,
      born,
      at: born + move.every,
      spots,
      r,
      damage: move.damage,
      emoji: move.emoji,
    });
    last = spots;
  }
}

// ── 차례로 터지는 바닥과 올가미 (M9-20c) ────────────────────

/** 칸마다 차례를 나눈다. 어느 칸에 섰든 바로 옆에 차례가 다른 칸이 있다 */
function layTiles(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'tiles' }>): void {
  const { cols, rows, waves } = move;
  const rng = createRng(p.seed, 'duel-tiles', s.hazardCount);
  const [w, h] = [(ARENA.right - ARENA.left) / cols, (ARENA.bottom - ARENA.top) / rows];
  let turns: number[] = [];
  const stuck = (i: number) => {
    const [c, r] = [i % cols, Math.floor(i / cols)];
    return ![
      [c - 1, r],
      [c + 1, r],
      [c, r - 1],
      [c, r + 1],
    ].some(
      ([x, y]) =>
        x! >= 0 && x! < cols && y! >= 0 && y! < rows && turns[y! * cols + x!] !== turns[i],
    );
  };
  for (let tries = 0; tries < 40; tries++) {
    turns = Array.from({ length: cols * rows }, (_, i) => i % waves);
    for (let i = turns.length - 1; i > 0; i--) {
      const k = rng.int(0, i);
      [turns[i], turns[k]] = [turns[k]!, turns[i]!];
    }
    if (turns.every((_, i) => !stuck(i))) break;
  }
  // 숫자가 겹치면 읽을 수 없다
  s.hazards = s.hazards.filter((v) => v.kind !== 'tiles');
  s.hazards.push({
    kind: 'tiles',
    id: s.hazardCount++,
    born: s.t,
    tiles: turns.map((turn, i) => ({
      x: ARENA.left + (i % cols) * w,
      y: ARENA.top + Math.floor(i / cols) * h,
      w,
      h,
      turn: turn + 1,
      at: s.t + move.tell + turn * move.every,
    })),
    damage: move.damage,
    emoji: move.emoji,
  });
}

/** 남은 부하들이 가장자리에서 내 자리를 지나 맞은편까지 달린다. 온 수를 돌려준다 */
function callBand(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'band' }>): number {
  const mates = (p.band ?? []).slice(0, move.max);
  const rng = createRng(p.seed, 'duel-band', s.hazardCount);
  const { x, y } = prey(p, s);
  const { left, right, top, bottom } = ARENA;
  const turn = rng.range(0, Math.PI * 2);
  /** (x, y)에서 이 방향으로 싸움터 가장자리까지의 거리 */
  const reach = (dx: number, dy: number) =>
    Math.min(
      dx > 0 ? (right - x) / dx : dx < 0 ? (left - x) / dx : Infinity,
      dy > 0 ? (bottom - y) / dy : dy < 0 ? (top - y) / dy : Infinity,
    );
  mates.forEach((mate, i) => {
    // 한꺼번에 같은 줄로 오지 않게 방향을 고루 돌린다
    const a = turn + i * 2.4 + rng.range(-0.2, 0.2);
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    const [back, on] = [reach(-dx, -dy), reach(dx, dy)];
    const at = s.t + move.tell + i * move.every;
    s.hazards.push({
      kind: 'ghost',
      id: s.hazardCount++,
      born: s.t,
      at,
      until: at + ((back + on) / move.speed) * 1000,
      a: { x: x - dx * back, y: y - dy * back },
      b: { x: x + dx * on, y: y + dy * on },
      r: move.radius,
      hit: false,
      damage: move.damage,
      emoji: '',
      mate,
    });
  });
  s.events.push({ type: 'whistle', mates: mates.length });
  return mates.length;
}

/** 올가미가 나를 두른다. 트인 쪽은 싸움터 안쪽을 본다 */
function throwNoose(p: DuelPlan, s: DuelState, h: Extract<Hazard, { kind: 'noose' }>): void {
  const rng = createRng(p.seed, 'duel-noose', h.id);
  const { x, y } = prey(p, s);
  h.x = x;
  h.y = y;
  h.follow = false;
  const [cx, cy] = [(ARENA.left + ARENA.right) / 2, (ARENA.top + ARENA.bottom) / 2];
  h.gap = Math.atan2(cy - y, cx - x) + rng.range(-0.9, 0.9);
}

// ── 거미줄 (M8-06b) ─────────────────────────────────────────

/** 한꺼번에 남아 있는 거미줄의 수 */
const SILKS = 9;

/** 끈끈한 자리를 깐다. 첫째는 내 발밑, 나머지는 서로 떨어뜨려 */
function laySilk(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'silk' }>): void {
  const rng = createRng(p.seed, 'duel-silk', s.hazardCount);
  const { left, top, right, bottom } = ARENA;
  const old = s.hazards.flatMap((h) => (h.kind === 'silk' ? [h] : []));
  const spots: Spot[] = old.map(({ x, y }) => ({ x, y }));
  for (let i = 0; i < move.count; i++) {
    let at: Spot = { x: s.me.x, y: s.me.y };
    for (let n = 0; i > 0 && n < 12; n++) {
      at = { x: rng.range(left + 24, right - 24), y: rng.range(top + 24, bottom - 24) };
      if (spots.every((v) => Math.hypot(v.x - at.x, v.y - at.y) > move.radius * 1.8)) break;
    }
    spots.push(at);
    s.hazards.push({
      kind: 'silk',
      id: s.hazardCount++,
      born: s.t + i * 70,
      until: s.t + move.stay,
      ...at,
      r: move.radius,
      damage: 0,
      emoji: '',
    });
  }
  const over = old.length + move.count - SILKS;
  if (over > 0) {
    const gone = new Set(old.slice(0, over).map((h) => h.id));
    s.hazards = s.hazards.filter((h) => !gone.has(h.id));
  }
}

// ── 여의주 (M8-06b) ─────────────────────────────────────────

/** 나에게서 떨어진 곳에 구슬을 띄운다. 이미 떠 있으면 그대로 둔다 */
function floatOrb(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'orb' }>): void {
  if (s.hazards.some((h) => h.kind === 'orb')) return;
  const rng = createRng(p.seed, 'duel-orb', s.hazardCount);
  let at: Spot = s.foe;
  for (let n = 0; n < 16; n++) {
    at = {
      x: rng.range(ARENA.left + 50, ARENA.right - 50),
      y: rng.range(ARENA.top + 60, ARENA.bottom - 60),
    };
    const far = Math.hypot(at.x - s.me.x, at.y - s.me.y);
    const clear = Math.hypot(at.x - s.foe.x, at.y - s.foe.y) > 100;
    if (clear && far > 100 && far < 230) break;
  }
  s.hazards.push({
    kind: 'orb',
    id: s.hazardCount++,
    born: s.t,
    x: at.x,
    y: at.y,
    r: move.radius,
    hp: move.shell,
    shell: move.shell,
    at: s.t + move.every,
    every: move.every,
    left: move.strikes,
    delay: move.delay,
    blast: move.blast,
    stun: move.stun,
    heal: Math.round(s.foe.maxHp * move.heal),
    damage: move.damage,
    emoji: move.emoji,
  });
}

// ── 등불과 배 속 (M8-11a) ───────────────────────────

/** 꺼진 등불을 싸움터에 고르게 놓는다. 하나는 늘 나에게서 가깝다 */
function setLamps(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'lamps' }>): void {
  const { me } = s;
  const rng = createRng(p.seed, 'duel-lamps', s.hazardCount, s.foe.phraseCount);
  const [cx, cy] = [(ARENA.left + ARENA.right) / 2, (ARENA.top + ARENA.bottom) / 2];
  const mine = Math.atan2(me.y - cy, me.x - cx) + rng.range(-0.4, 0.4);
  const lamps = Array.from({ length: move.count }, (_, i) => {
    const a = mine + (i / move.count) * Math.PI * 2;
    return { x: cx + Math.cos(a) * 104, y: cy + Math.sin(a) * 128, lit: false };
  });
  s.hazards = s.hazards.filter((h) => h.kind !== 'lamps');
  s.hazards.push({
    kind: 'lamps',
    id: s.hazardCount++,
    born: s.t,
    at: s.t + move.tell,
    lamps,
    r: move.radius,
    stun: move.stun,
    damage: move.damage,
    emoji: '',
  });
}

type LeapMove = Extract<CombatMove, { kind: 'leap' }>;

/** 삼켜졌다. 바깥의 것은 모두 사라지고 한가운데에 해가 뜬다 */
function swallowMe(s: DuelState, w: NonNullable<LeapMove['swallow']>): void {
  const [x, y] = [(ARENA.left + ARENA.right) / 2, (ARENA.top + ARENA.bottom) / 2];
  s.shots = [];
  s.foe.dive = { left: 0, at: s.t + w.hold, until: 0 };
  s.hazards = [
    {
      kind: 'orb',
      id: s.hazardCount++,
      born: s.t,
      x,
      y,
      r: w.radius,
      hp: w.shell,
      shell: w.shell,
      at: s.t + w.every,
      every: w.every,
      left: Math.ceil(w.hold / w.every) + 1,
      delay: w.delay,
      blast: w.blast,
      stun: w.stun,
      heal: 0,
      damage: w.strike,
      emoji: w.emoji,
    },
  ];
  // 해 위에 겹쳐 서지 않게 아래쪽에 내려선다
  Object.assign(s.me, { x, y: y + 95, kx: 0, ky: 0 });
  if (s.pet) Object.assign(s.pet, { x: x + 40, y: y + 110 });
  Object.assign(s.foe, { x, y });
  s.events.push({ type: 'swallow' });
}

/** 배 속: 해를 깨면 주저앉으며 끝나고(knockOrb), 못 깨면 뱉어진다 */
function stepBelly(p: DuelPlan, s: DuelState, move: LeapMove): void {
  if (foeIsAway(s)) return;
  const { me, foe } = s;
  s.hazards = [];
  me.safeUntil = Math.min(me.safeUntil, s.t);
  s.events.push({ type: 'spit', x: me.x, y: me.y });
  hurtMe(p, s, move.swallow!.spit, foe.x, foe.y);
  setPhase(s, 'recover', move.recover);
}

// ── 기둥과 숨결 (M8-06b) ─────────────────────────────

/** 적 둘레에 고르게 기둥을 세운다. 하나는 늘 내가 걸어갈 만한 데 있다 */
function raisePillars(
  p: DuelPlan,
  s: DuelState,
  move: Extract<CombatMove, { kind: 'breath' }>,
): void {
  const { foe, me } = s;
  const rng = createRng(p.seed, 'duel-pillar', s.hazardCount, foe.phraseCount);
  // 기둥 뒤에 설 자리가 남게 벽에서 떨어뜨린다
  const pad = move.radius + 30;
  const mine = Math.atan2(me.y - foe.y, me.x - foe.x) + rng.range(-0.55, 0.55);
  const spots = Array.from({ length: move.count }, (_, i) => {
    const a = mine + (i / move.count) * Math.PI * 2 + (i ? rng.range(-0.3, 0.3) : 0);
    const far = rng.range(95, 125);
    return {
      x: clamp(foe.x + Math.cos(a) * far, ARENA.left + pad, ARENA.right - pad),
      y: clamp(foe.y + Math.sin(a) * far, ARENA.top + pad, ARENA.bottom - pad),
    };
  });
  s.hazards.push({
    kind: 'breath',
    id: s.hazardCount++,
    born: s.t,
    at: s.t + move.tell,
    x: foe.x,
    y: foe.y,
    spots,
    r: move.radius,
    damage: move.damage,
    emoji: '',
  });
}

// ── 뒤따르는 그림자와 이지러지는 달 (M8-06b) ─────────────────

/** 후려치거나 덮친 자리를 그림자가 뒤늦게 한 번 더 친다 */
function stampEcho(s: DuelState, r: number, damage: number): void {
  const { foe } = s;
  if (!foe.echo || s.t >= foe.echo.until) return;
  s.hazards.push({
    kind: 'mark',
    id: s.hazardCount++,
    born: s.t,
    at: s.t + foe.echo.lag,
    follow: false,
    x: foe.x,
    y: foe.y,
    r,
    stay: 0,
    damage: Math.round(damage * foe.echo.mul),
    emoji: '🐾',
  });
}

/** 방금 달려온 길을 그림자가 뒤늦게 따라 달린다. 다음 길은 여기서부터 잰다 */
function runEcho(p: DuelPlan, s: DuelState, speed: number, damage: number): void {
  const { foe } = s;
  const a = { x: foe.sx, y: foe.sy };
  const b = { x: foe.x, y: foe.y };
  foe.sx = foe.x;
  foe.sy = foe.y;
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  if (!foe.echo || s.t >= foe.echo.until || far < 30) return;
  const at = s.t + foe.echo.lag;
  s.hazards.push({
    kind: 'ghost',
    id: s.hazardCount++,
    born: s.t,
    at,
    until: at + (far / speed) * 1000,
    a,
    b,
    r: duelEnemy(p).radius * 0.85,
    hit: false,
    damage: Math.round(damage * foe.echo.mul),
    emoji: '',
  });
}

/** 달빛이 다음에 흘러갈 곳: 지금 자리에서 넉넉히 떨어진 데 */
function driftTo(p: DuelPlan, s: DuelState, from: Spot, r: number): Spot {
  const rng = createRng(p.seed, 'duel-moon', Math.round(s.t));
  let to = from;
  for (let n = 0; n < 12; n++) {
    to = {
      x: rng.range(ARENA.left + r * 0.8, ARENA.right - r * 0.8),
      y: rng.range(ARENA.top + r * 0.8, ARENA.bottom - r * 0.8),
    };
    if (Math.hypot(to.x - from.x, to.y - from.y) > 110) break;
  }
  return to;
}

/** 내 가까이에 달빛 한 자리를 남긴다. 이미 떠 있으면 그대로 둔다 */
function raiseMoon(p: DuelPlan, s: DuelState, move: Extract<CombatMove, { kind: 'moon' }>): void {
  if (s.hazards.some((h) => h.kind === 'moon')) return;
  const r = move.radius;
  const from = {
    x: clamp(s.me.x, ARENA.left + r * 0.8, ARENA.right - r * 0.8),
    y: clamp(s.me.y, ARENA.top + r * 0.8, ARENA.bottom - r * 0.8),
  };
  const to = driftTo(p, s, from, r);
  s.hazards.push({
    kind: 'moon',
    id: s.hazardCount++,
    born: s.t,
    at: s.t + move.tell,
    until: s.t + move.tell + move.hold,
    ...from,
    tx: to.x,
    ty: to.y,
    r,
    speed: move.speed,
    damage: move.damage,
    emoji: '',
  });
}

/** 점을 지나 싸움터 끝에서 끝까지 가는 줄 */
function across(x: number, y: number, a: number): [Spot, Spot] {
  const [dx, dy] = [Math.cos(a), Math.sin(a)];
  const out = (kx: number, ky: number) => {
    const w = kx > 0 ? (ARENA.right - x) / kx : kx < 0 ? (ARENA.left - x) / kx : 1e9;
    const h = ky > 0 ? (ARENA.bottom - y) / ky : ky < 0 ? (ARENA.top - y) / ky : 1e9;
    const d = Math.min(w, h);
    return { x: x + kx * d, y: y + ky * d };
  };
  return [out(-dx, -dy), out(dx, dy)];
}

/** 줄을 맨다. 바둑판은 벌마다 반 칸씩 어긋나 서 있던 칸에서 옮겨야 한다 */
function tieStrands(
  p: DuelPlan,
  s: DuelState,
  move: Extract<CombatMove, { kind: 'strand' }>,
): void {
  const { left, top, right, bottom } = ARENA;
  const rng = createRng(p.seed, 'duel-strand', s.hazardCount);
  const [ox, oy] = [rng.next() * move.gap, rng.next() * move.gap];
  const turn = rng.range(0, Math.PI);
  for (let i = 0; i < move.count; i++) {
    const lines: [Spot, Spot][] = [];
    if (move.shape === 'aim') lines.push(across(0, 0, turn + i * 1.05));
    else if (move.shape === 'bands') {
      // 첫 띠는 내가 선 자리를 지난다
      const tall = turn < Math.PI / 2;
      const [from, to, mine] = tall ? [left, right, s.me.x] : [top, bottom, s.me.y];
      const start = from + ((mine - from + (i % 2) * (move.gap / 2)) % move.gap);
      for (let v = start; v <= to; v += move.gap)
        lines.push(
          tall
            ? [
                { x: v, y: top },
                { x: v, y: bottom },
              ]
            : [
                { x: left, y: v },
                { x: right, y: v },
              ],
        );
    } else {
      const shift = (i % 2) * (move.gap / 2);
      for (let x = left + ((ox + shift) % move.gap); x <= right; x += move.gap)
        lines.push([
          { x, y: top },
          { x, y: bottom },
        ]);
      for (let y = top + ((oy + shift) % move.gap); y <= bottom; y += move.gap)
        lines.push([
          { x: left, y },
          { x: right, y },
        ]);
    }
    const born = s.t + i * move.every;
    s.hazards.push({
      kind: 'strand',
      id: s.hazardCount++,
      born,
      at: born + move.tell,
      aim: move.shape === 'aim',
      lines,
      half: move.half,
      damage: move.damage,
      emoji: '',
    });
  }
}

/** 실에 걸린 나를 끌어당긴다. 구르면 끊긴다 */
function reel(
  p: DuelPlan,
  s: DuelState,
  move: Extract<CombatMove, { kind: 'yank' }>,
  dt: number,
): void {
  const { me, foe } = s;
  const d = Math.hypot(foe.x - me.x, foe.y - me.y);
  if (me.dash) s.events.push({ type: 'free' });
  if (me.dash || s.t >= foe.until || d < duelEnemy(p).radius + p.config.player.radius + 8)
    return setPhase(s, 'recover', move.recover);
  me.x += ((foe.x - me.x) / d) * move.pull * dt;
  me.y += ((foe.y - me.y) / d) * move.pull * dt;
}

/** 두 점을 잇는 줄에서 나와 가장 가까운 곳 */
function nearest(v: Spot, a: Spot, b: Spot): Spot {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const k = clamp(((v.x - a.x) * dx + (v.y - a.y) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
  return { x: a.x + dx * k, y: a.y + dy * k };
}

/** 고인 것을 밟으면 떨어진 것에 맞는 것보다 덜 다친다 */
const POOL_MUL = 0.6;

/** 소용돌이의 힘이 가장 약해지는 거리 */
const WHIRL_REACH = 260;

function stepHazards(p: DuelPlan, s: DuelState, dt: number): void {
  const { me } = s;
  const body = p.config.player.radius;
  const left: Hazard[] = [];
  for (const h of s.hazards) {
    if (s.t < h.born) {
      left.push(h);
      continue;
    }
    if (h.kind === 'web') {
      if (s.t >= h.at) {
        h.at += h.every;
        h.left -= 1;
        s.events.push({ type: 'zap', spots: h.spots });
        for (const [a, b] of webLinks(h.spots)) {
          const near = nearest(me, a, b);
          if (Math.hypot(me.x - near.x, me.y - near.y) > h.half + body * 0.7) continue;
          hurtMe(p, s, h.damage, near.x, near.y + 1);
          break;
        }
      }
      if (h.left > 0) left.push(h);
    } else if (h.kind === 'wall') {
      const at = wallAt(s, h);
      if (at > span(h.nx, h.ny)[1] + WALL_WIDTH) continue;
      const mine = me.x * h.nx + me.y * h.ny;
      const across = h.nx === 0 ? me.x : me.y;
      if (!h.hit && Math.abs(mine - at) < WALL_WIDTH / 2 + body * 0.4)
        // 발만 걸쳐도 봐준다
        if (Math.abs(across - h.gap) > h.half - body * 0.3) {
          const safe = s.t < me.safeUntil;
          hurtMe(p, s, h.damage, me.x - h.nx, me.y - h.ny);
          h.hit = !safe;
        }
      left.push(h);
    } else if (h.kind === 'coal') {
      const { foe } = s;
      if (s.t >= h.until) {
        const back = Math.atan2(foe.y - h.y, foe.x - h.x);
        h.vx = Math.cos(back) * h.speed;
        h.vy = Math.sin(back) * h.speed;
      }
      h.x = clamp(h.x + h.vx * dt, ARENA.left + h.r, ARENA.right - h.r);
      h.y = clamp(h.y + h.vy * dt, ARENA.top + h.r, ARENA.bottom - h.r);
      const home = Math.hypot(foe.x - h.x, foe.y - h.y) < duelEnemy(p).radius + 4;
      // 숨었거나 뛰어오른 적에게는 못 돌아간다
      const flying = foe.phase === 'act' && foeMove(p, s).kind === 'leap';
      if (s.t >= h.until && home && !flying && !foeIsAway(s)) {
        const amount = Math.min(h.heal, foe.maxHp - foe.hp);
        foe.hp += amount;
        if (amount > 0) s.events.push({ type: 'foeHeal', amount });
        continue;
      }
      // 막 튀어나올 때는 스쳐도 안 데인다
      if (s.t > h.born + 220) touchMe(p, s, h.damage, h.x, h.y, h.r);
      left.push(h);
    } else if (h.kind === 'body') {
      if (s.t >= h.until) continue;
      const near = nearest(me, h.a, bodyTip(s, h));
      if (Math.hypot(me.x - near.x, me.y - near.y) < h.half + body * 0.5)
        hurtMe(p, s, h.damage, near.x, near.y + 0.1);
      left.push(h);
    } else if (h.kind === 'orb') {
      if (s.t >= h.at && h.left === 0) {
        const { foe } = s;
        const amount = Math.min(h.heal, foe.maxHp - foe.hp);
        foe.hp += amount;
        if (amount > 0) s.events.push({ type: 'foeHeal', amount });
        continue;
      }
      if (s.t >= h.at) {
        h.left -= 1;
        h.at += h.every;
        left.push({
          kind: 'mark',
          id: s.hazardCount++,
          born: s.t,
          at: s.t + h.delay,
          follow: false,
          x: me.x,
          y: me.y,
          r: h.blast,
          stay: 0,
          damage: h.damage,
          emoji: h.emoji,
        });
      }
      left.push(h);
    } else if (h.kind === 'breath') {
      if (s.t < h.at) {
        left.push(h);
        continue;
      }
      const { x, y, spots, r } = h;
      s.events.push({ type: 'breath', from: { x, y }, spots, r });
      if (!isCovered(me, h, spots, r)) hurtMe(p, s, h.damage, x, y);
    } else if (h.kind === 'tiles') {
      const now = h.tiles.filter((v) => s.t >= v.at);
      if (now.length > 0) {
        s.events.push({ type: 'crumble', tiles: now });
        // 발만 걸친 것은 봐준다
        const under = now.find(
          (v) =>
            me.x > v.x + body * 0.4 &&
            me.x < v.x + v.w - body * 0.4 &&
            me.y > v.y + body * 0.4 &&
            me.y < v.y + v.h - body * 0.4,
        );
        if (under) hurtMe(p, s, h.damage, under.x + under.w / 2, under.y + under.h / 2);
        h.tiles = h.tiles.filter((v) => !now.includes(v));
      }
      if (h.tiles.length > 0) left.push(h);
    } else if (h.kind === 'noose') {
      if (h.follow) throwNoose(p, s, h);
      const r = nooseRadius(s, h);
      if (r < NOOSE_END) continue;
      const d = Math.hypot(me.x - h.x, me.y - h.y);
      if (s.t >= h.at && !h.hit && Math.abs(d - r) < RING_WIDTH / 2 + body * 0.4) {
        const a = Math.atan2(me.y - h.y, me.x - h.x);
        if (!inGap(a, [h.gap], h.half)) {
          const safe = s.t < me.safeUntil;
          hurtMe(p, s, h.damage, h.x, h.y);
          h.hit = !safe;
        }
      }
      left.push(h);
    } else if (h.kind === 'lamps') {
      if (s.t < h.at) {
        left.push(h);
        continue;
      }
      const spots = h.lamps.filter((v) => v.lit);
      s.events.push({ type: 'dusk', spots, r: h.r });
      const safe = spots.some((v) => Math.hypot(me.x - v.x, me.y - v.y) <= h.r + body * 0.4);
      if (!safe) hurtMe(p, s, h.damage, s.foe.x, s.foe.y);
    } else if (h.kind === 'ghost') {
      if (s.t >= h.until) continue;
      const { x, y } = ghostAt(s, h);
      if (s.t >= h.at && !h.hit) h.hit = touchMe(p, s, h.damage, x, y, h.r);
      left.push(h);
    } else if (h.kind === 'moon') {
      if (s.t >= h.until) continue;
      const far = Math.hypot(h.tx - h.x, h.ty - h.y);
      if (far < 4) {
        const to = driftTo(p, s, h, h.r);
        h.tx = to.x;
        h.ty = to.y;
      } else {
        h.x += ((h.tx - h.x) / far) * h.speed * dt;
        h.y += ((h.ty - h.y) / far) * h.speed * dt;
      }
      // 발만 걸쳐도 멀쩡하고, 다치면 빛 쪽으로 밀려난다
      const dark = Math.hypot(me.x - h.x, me.y - h.y) > h.r + body * 0.4;
      if (dark && s.t >= h.at && s.t >= me.safeUntil)
        hurtMe(p, s, h.damage, me.x * 2 - h.x, me.y * 2 - h.y);
      left.push(h);
    } else if (h.kind === 'whirl') {
      if (s.t >= h.until) continue;
      left.push(h);
      if (s.t < h.at) continue;
      const off = Math.hypot(h.x - me.x, h.y - me.y);
      // 구르는 동안에는 물살을 가른다. 멀리서는 약하고 가까울수록 세다
      if (!me.dash && off > 1) {
        const near = 1.25 - 0.6 * Math.min(1, off / WHIRL_REACH);
        const step = Math.min(off, h.pull * near * dt);
        me.x += ((h.x - me.x) / off) * step;
        me.y += ((h.y - me.y) / off) * step;
      }
      if (off < h.r + body * 0.4) touchMe(p, s, h.damage, h.x, h.y, h.r);
    } else if (h.kind === 'silk') {
      if (s.t < h.until) left.push(h);
    } else if (h.kind === 'strand') {
      if (h.aim) {
        const [a, b] = h.lines[0]!;
        h.lines = [across(me.x, me.y, Math.atan2(b.y - a.y, b.x - a.x))];
        h.aim = false;
      }
      if (s.t < h.at) {
        left.push(h);
        continue;
      }
      for (const [a, b] of h.lines) s.events.push({ type: 'snap', a, b });
      for (const [a, b] of h.lines) {
        const near = nearest(me, a, b);
        if (Math.hypot(me.x - near.x, me.y - near.y) > h.half + body * 0.6) continue;
        hurtMe(p, s, h.damage, near.x, near.y + 1);
        break;
      }
    } else if (h.kind === 'edge') {
      if (s.t >= h.until) continue;
      const inset = edgeInset(s, h) - body * 0.4;
      const [cx, cy] = [(ARENA.left + ARENA.right) / 2, (ARENA.top + ARENA.bottom) / 2];
      const out =
        me.x < ARENA.left + inset ||
        me.x > ARENA.right - inset ||
        me.y < ARENA.top + inset ||
        me.y > ARENA.bottom - inset;
      // 한 번에 안쪽으로 튕겨 나온다
      if (out) hurtMe(p, s, h.damage, me.x + (me.x - cx), me.y + (me.y - cy));
      left.push(h);
    } else if (h.kind === 'shade') {
      if (s.t >= h.until) continue;
      h.path.push({ t: s.t, x: me.x, y: me.y });
      while (h.path.length > 1 && h.path[1]!.t <= s.t - h.lag) h.path.shift();
      const { x, y } = h.path[0]!;
      if (s.t - h.born >= h.lag) touchMe(p, s, h.damage, x, y, h.r);
      left.push(h);
    } else if (h.kind === 'mark') {
      if (h.follow) {
        const at = prey(p, s);
        h.x = at.x;
        h.y = at.y;
        h.follow = false;
      }
      if (s.t < h.at) {
        left.push(h);
        continue;
      }
      s.events.push({ type: 'drop', x: h.x, y: h.y });
      touchMe(p, s, h.damage, h.x, h.y, h.r);
      if (h.stay > 0)
        left.push({
          kind: 'pool',
          id: s.hazardCount++,
          born: s.t,
          until: s.t + h.stay,
          x: h.x,
          y: h.y,
          r: h.r * 0.85,
          damage: Math.max(1, Math.round(h.damage * POOL_MUL)),
          emoji: h.emoji,
        });
    } else if (h.kind === 'flood') {
      if (s.t < h.at) {
        left.push(h);
        continue;
      }
      s.events.push({ type: 'flood' });
      // 발만 걸쳐도 멀쩡하다
      if (h.spots.every((v) => Math.hypot(me.x - v.x, me.y - v.y) > h.r + body * 0.4))
        hurtMe(p, s, h.damage, me.x, me.y + 1);
    } else if (h.kind === 'pool') {
      if (s.t >= h.until) continue;
      // 가장자리를 스치는 것은 봐준다
      if (s.t >= me.safeUntil && Math.hypot(me.x - h.x, me.y - h.y) < h.r)
        hurtMe(p, s, h.damage, h.x, h.y);
      left.push(h);
    } else {
      const r = ringRadius(p, s.t - h.born, h.speed);
      if (r > RING_END) continue;
      const d = Math.hypot(me.x - h.x, me.y - h.y);
      if (!h.hit && Math.abs(d - r) < RING_WIDTH / 2 + body * 0.4) {
        const a = Math.atan2(me.y - h.y, me.x - h.x);
        if (!inGap(a, h.gaps, h.half)) {
          // 구르기로 넘는 동안은 지나가고, 맞으면 이 고리는 더 때리지 않는다
          const safe = s.t < me.safeUntil;
          hurtMe(p, s, h.damage, h.x, h.y);
          h.hit = !safe;
        }
      }
      left.push(h);
    }
  }
  s.hazards = left;
}
/** 고리가 이만큼 커지면 싸움터를 다 벗어난 것이다 */
const RING_END = 520;

function stepShots(p: DuelPlan, s: DuelState, dt: number): void {
  s.shots = s.shots.filter((shot) => {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    if (shot.x < ARENA.left || shot.x > ARENA.right || shot.y < ARENA.top || shot.y > ARENA.bottom)
      return false;
    if (s.t < s.me.safeUntil) return true;
    const hit = touchMe(p, s, shot.damage, shot.x - shot.vx * 0.02, shot.y - shot.vy * 0.02, 5);
    if (hit && s.events.some((e) => e.type === 'parry')) {
      const { parry, mirror } = talentsOf(p).shield!;
      sendBack(p, s, shot, parry * (1 + mirror));
    }
    return !hit;
  });
}

/** 딱 맞춰 막은 날아오는 것은 던진 쪽으로 되돌아간다 */
function sendBack(p: DuelPlan, s: DuelState, shot: Projectile, power: number): void {
  const { x, y } = s.me;
  const a = Math.atan2(s.foe.y - y, s.foe.x - x);
  s.rocks.push({
    ...shot,
    x,
    y,
    vx: Math.cos(a) * 420,
    vy: Math.sin(a) * 420,
    damage: duelWeapon(p).heavy.damage * power,
  });
}

export interface DuelResult {
  outcome: 'won' | 'lost' | 'quit';
  ms: number;
  hp: number;
  foeHp: number;
  hitsTaken: number;
}

/** 지금 고비의 이름과 빛깔(없으면 undefined) */
export const foeStage = (p: DuelPlan, s: DuelState) => stagesOf(duelEnemy(p))[s.foe.stage - 1];

/** 차례로 오는 고비들 */
export function stagesOf(e: CombatEnemy) {
  const all = [e.rage, e.last, e.end, e.peak];
  return all.flatMap((v) => v ?? []);
}

export const duelResult = (s: DuelState): DuelResult => ({
  outcome: s.outcome === 'playing' ? 'quit' : s.outcome,
  ms: Math.round(s.t),
  hp: s.me.hp,
  foeHp: s.foe.hp,
  hitsTaken: s.hitsTaken,
});
