/**
 * 필드 (M8-08a, LOOP §5): 숲을 걸어 다니다 적과 부딪히면 화면이 바뀌지 않고 그 자리에서 싸운다.
 *
 * - 걷기와 적의 움직임은 여기서, 싸움은 전투 장면(`duel`)의 규칙과 그림을 필드의 그 자리로 옮겨 쓴다.
 * - 적은 어슬렁거리다 나를 알아보면 쫓아온다. 나보다 느리고 집에서 멀어지면 돌아가므로 피해 지나갈 수 있다.
 * - 먼저 때리면 적이 잠깐 어지러운 채로 싸움이 시작된다. 우두머리는 돌문을 두드리면 뛰쳐나온다.
 * - 일어난 일은 그때그때 `ctx.report`로 알린다(싸운 결과·주운 것·쉰 것). 보상과 시간은 코어가 셈한다.
 */
import type { Action } from '../../core/actions';
import { ARENA, duelWeapon, type DuelInput, type DuelPlan } from '../../core/duel';
import { combatFor } from '../../core/fighter';
import { createSteps, drawTails, SILVER } from '../../gfx/silver';
import type { FieldTrip, PlanDoor, PlanFoe, PlanNode } from '../../core/fieldPlan';
import type { BigLoad } from '../../core/wild';
import type { LordPlan } from '../../core/wildPlan';
import type { FightResult } from '../../core/field';
import type { DuelPet, PetLook } from '../../core/pets';
import type { Squad } from '../../core/mates';
import { createRng } from '../../core/rng';
import type { CombatBase, CombatEnemy, FieldsConfig, WandererDef, WayDef } from '../../data/schema';
import { combatOf } from '../../data/foes';
import { shadow } from '../../gfx/figure';
import { isCalm } from '../../gfx/comfort';
import { drawGlow } from '../../gfx/glow';
import { drawHearts, drawPet } from '../../gfx/pet';
import { drawGround, drawProp, drawWaves } from '../../world/art';
import {
  canStand,
  clearLine,
  findPath,
  groundAt,
  nearestFree,
  slide,
  type Point,
} from '../../world/walk';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls } from '../duel/controls';
import { createMateGuide, type MateGuide } from '../duel/mateGuide';
import { drawNod, NOD } from '../pack/nodArt';
import { cue, setOverPlace } from '../../audio/cue';
import { seaNear } from '../../audio/nature';
import { disc, bar, drawHero, emojiAt, foeAt, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import type { RoadEventId } from '../../data';
import {
  drawBamboo,
  drawBoom,
  drawDoor,
  drawBundle,
  drawFire,
  drawHole,
  drawNode,
  drawRing,
  drawMaster,
  drawRoad,
  drawSecret,
  drawSignpost,
  drawWay,
  drawWork,
  paintAir,
} from './draw';
import { createBodied } from './bodied';
import { bridgeOf, drawFellAim, drawFelled, FELL, treeAhead, underTree, type Felled } from './fell';
import { createLair } from './lair';
import { arenaCorner, fieldWalk, placeArena, rideWalk, type FieldWalk } from './map';

type Ctx = CanvasRenderingContext2D;

export interface PackedFood {
  itemId: string;
  emoji: string;
  heal: number;
}

export interface MeetInfo {
  /** 친해지면 쓰는 재주(처음 단계) */
  duel: DuelPet;
  name: string;
  /** 지금까지 먹이를 준 횟수와 친해지기까지의 횟수 */
  bond: number;
  need: number;
  /** 좋아하는 것 그림 */
  likes: string[];
  /** 건넬 먹이(창고에 없으면 null) */
  treat: string | null;
}

/** 다친 펫(M9-73): 쓰러져 업힌 펫, 모닥불에서 나을 펫이 있나, 강아지가 함께 이겨야 하는 적, 지금 약을 먹일 펫 */
export interface PetCareLook {
  down: readonly string[];
  hurt: boolean;
  wants: readonly string[];
  next: { no: number; name: string; emoji: string; cure: string; up: boolean } | null;
}

export interface FieldPlan {
  trip: FieldTrip;
  params: FieldsConfig['params'];
  combat: CombatBase;
  /** 처음 서는 자리 */
  start: readonly [number, number];
  season: string;
  minutesLeft: number;
  /** 허리춤의 먹을 것(앞에서부터 먹는다) */
  foods: PackedFood[];
  /** 큰 재주의 기운(M9-05). 필드를 옮겨도 나들이 내내 이어진다 */
  spirit?: { now: number; mates?: Map<number, { zeal: number; wait: number }> };
  /** 지금 함께 싸울 펫들(M9-73). 싸움이 붙을 때마다 다시 본다 */
  squad?(): Squad | null;
  /** 다친 펫의 모습. 걷는 동안 자주 다시 본다 */
  care?(): PetCareLook;
  /** 뒤를 따라 걷는 나머지 펫(앞의 둘은 fighter.pet과 trip.buddy) */
  tail?: readonly (PetLook & { id: string })[];
  /** 펫 내보내기를 아직 몇 번 안 해 봤다 */
  teach?: boolean;
  /** 나무 넘기기를 배웠다(M9-82) */
  fell?: boolean;
  items: Readonly<Record<string, { emoji: string; name: string }>>;
  /** 귀한 것의 빛깔(물건 ID별) */
  glows: Readonly<Record<string, string>>;
  meet: MeetInfo | null;
  /** 숨은 곳을 여는 열쇠의 그림(화약·동료·발자국) */
  keys: Readonly<Record<string, string>>;
  /** 방금 이긴 자리에서 따라나선 펫(없으면 null). follows = 데리고 다닌다 */
  joined?: () => { duel: DuelPet; line: string; follows: boolean } | null;
  /** 들어선 뒤에 열쇠가 생겼는지 지금 상태로 다시 본다 */
  canOpen?: (secretId: string) => boolean;
  /** 노가다 자리(낚시·광맥)와 거기서 한 판 하기 */
  work: {
    kind: 'water' | 'vein';
    at: readonly number[];
    look: readonly number[];
    name: string;
  } | null;
  startWork?: () => void;
  /** 철에만 열리는 길의 들머리(M9-50b)와 거기 들어서기 */
  way?: Pick<WayDef, 'id' | 'at' | 'look'> | null;
  enterWay?: () => void;
  /** 끝없는 굴의 구멍 앞에서 '사용'을 눌렀다(M8-11a). 층이나 힘을 고르는 창을 띄운다 */
  atHole?: () => void;
  /** 쪽지를 지녔으면(M9-30i) 여기를 파 본다. 무엇이 나왔는지 한마디로 답한다 */
  digs?: () => boolean;
  dig?: (at: Point) => { say?: 'dug' | 'dugNear'; loot?: { itemId: string; qty: number }[] };
  /** 이어진 곳의 팻말. exits와 같은 순서 */
  signs: readonly string[];
  /** 배낭에 이미 든 것 */
  bag: Readonly<Record<string, number>>;
  /** 들어설 때 크게 보여 주는 이름 */
  name: string;
  /** 처음 온 사람에게 하는 안내 */
  hint: boolean;
  /** 어둠에서 밝아지며 시작한다. 바로 창이 뜰 때는 뒤가 새까맣지 않게 끈다 */
  fade: boolean;
  /** 돌문을 두드렸을 때 먼저 묻는다(처음 보는 우두머리의 버릇). 들어간다고 하면 지금 준비대로의 세기를 준다. 없으면 바로 싸운다 */
  peek?(door: PlanDoor): Promise<OpenDoor | null> | null;
  /** 짐을 지고 가다 만나는 일(core/road). must = 풀어야 지나간다. foe = 싸우기로 하면 나오는 적 */
  road: {
    id: RoadEventId;
    at: readonly [number, number];
    must: boolean;
    foe: RoadFoe | null;
  } | null;
  /** 모닥불 곁의 떠돌이 고수(M9-20c)와 말 걸기. gone = 꺾어서 떠난다 */
  wanderer?: Pick<WandererDef, 'look' | 'arm'> & { at: readonly [number, number] };
  meetWanderer?(): Promise<{ gone: boolean; minutesLeft: number }>;
  /** 숲의 주인(M9-98). 그런 숲이 아니면 없다 */
  lord?: LordPlan | null;
  /** 등에 진 산삼과 마지막에 고른 것. 화면이 들고 있고 장면이 고쳐 쓴다 */
  pack?: BigLoad;
  /** 만난 일을 물어본다. 창이 고르는 것까지 맡고, 여기서는 그 결과만 받는다 */
  meetRoad?(): Promise<RoadReply>;
}

/** 들어가기로 한 문. breath = 새끼 용의 숨결로 끝낸다(M8-06e) */
export type OpenDoor = PlanDoor & { breath?: boolean };

type RoadFoe = Omit<PlanFoe, 'index' | 'at'>;
export interface RoadReply {
  /** 끝났다 / 싸우기로 했다(싸움은 장면이 벌이고 알린다) / 나중에 */
  kind: 'done' | 'fight' | 'later';
  /** 내준 먹을 것과 화약 */
  fed: number;
  blown: number;
  minutesLeft: number;
  /** 배낭에 들어온 것 */
  got: readonly { itemId: string; qty: number }[];
}

/** 필드에는 끝이 없다. 나가고 들어오는 것은 규칙이 정한다 */
export type FieldResult = null;

/** flee·cower = 전설 펫이나 숲의 주인을 보고 달아나다 주저앉아 떤다(M9-04). flung = 멧돼지에 받혀 날아가는 중 */
type FoeMode = 'roam' | 'notice' | 'chase' | 'flee' | 'cower' | 'back' | 'flung' | 'gone';
const FLUNG = { ms: 420, speed: 460 } as const;
const FLEE_MS = 1500;

interface Foe extends Point {
  key: number;
  def: CombatEnemy;
  plan: Omit<PlanFoe, 'index'>;
  /** 우두머리면 나온 문 */
  door: PlanDoor | null;
  /** 길에서 만난 너구리 떼의 두목 */
  road: boolean;
  mode: FoeMode;
  /** 지금 모습이 끝나는 시각(놀람·쉬기) */
  until: number;
  goal: Point;
  /** 이때까지 얼음에 자빠져 있다(M9-107) */
  slipped: number;
  face: number;
  moving: boolean;
  /** 무서워 달아나는 자리. 없으면 나에게서 */
  from?: Point | null;
}
interface Node extends Point {
  plan: PlanNode;
  hits: number;
  shakeAt: number;
  taken: boolean;
}
interface Stone extends Point {
  vx: number;
  vy: number;
  until: number;
  /** 맞힐 적 없이 던졌다. 떨어지는 소리가 멧돼지를 부른다 */
  bait: boolean;
}
interface Fly extends Point {
  emoji: string;
  vx: number;
  at: number;
}
interface Note extends Point {
  text: string;
  size: number;
  color: string;
  at: number;
}

/** 몸 가운데에서 발까지. 땅에 설 수 있는지는 발로 본다 */
const FEET = 12;
const FOOT_R = 7;
/** 탄 채로 뛰어넘는 거리와 시간(M9-05 ③). 막힌 곳이면 더 멀리 닿는 땅을 찾는다 */
const LEAP = { near: 100, far: 190, ms: 420, high: 46 };
/** 용과 불새가 구르면 이만큼 안의 적이 달아난다 */
const SCARE_R = 120;
/** 물을 헤엄치는 펫이 물에서 더 빠른 만큼 */
const SWIM = 1.3;
/** 타고 가야 닿는 숨은 곳은 바로 곁까지 가야 한다 */
const RIDE_NEAR = 34;
/** 테두리가 그어지는 동안은 아직 싸우지 않는다 */
const RING_MS = 420;
const RING_OUT_MS = 350;
const NOTE_MS = 1100;
const FLY_MS = 900;
const GUEST_MS = 2600;
/** 용의 숨결이 닿아 있는 동안 */
const BREATH_MS = 700;
/** 용이 동료를 인정하는 장면: 이긴 뒤 숨 고르기와, 넘기려고 누르는 시간 */
const NOD_WAIT_MS = 1200;
const NOD_SKIP_MS = 500;
interface Nod {
  at: number;
  /** 소리를 낸 데까지 */
  cued: number;
  held: number;
  fresh: boolean;
}
/** 숨결의 빛깔: 불·안개·번개·그림자 */
const BREATH_COLORS = ['#e8590c', '#b197fc', '#f59f00', '#5f3dc4'] as const;
/** 먼저 때렸을 때 적이 어지러운 시간 */
const FIRST_STUN_MS = 1100;
/** 싸움이 끝난 뒤 다른 적이 못 알아보는 시간 */
const CALM_MS = 1600;
/** 필드에서 활이 먼저 닿는 거리와, 줍고 캐는 것에 손이 닿는 거리 */
const FIELD_SHOT = 120;
const HAND_REACH = 70;
const NEAR = 52;
/** 던질 적이 없으면 돌은 이만큼 앞에 떨어진다. 그리로 온 멧돼지가 대나무 채찍 안에 선다 */
const BAIT = 100;
/** 길에서 만난 일이 말을 걸어 오는 거리. 길 폭을 덮어 모르고 지나치지 않게 한다 */
const ROAD_NEAR = 84;
/** 우두머리가 문에서 이만큼 뛰쳐나온다(싸움터가 뒤의 비탈에 걸리지 않게) */
const KNOCK_OUT = 56;
/** 지도 끝에서 이만큼 안이면 나가는 것으로 친다 */
const EDGE = 34;
const GROUND_PAD = 140;
/** 하루가 이만큼(분) 남았을 때부터 저녁빛이 든다 */
const DUSK_MIN = 180;
const FADE_MS = 450;
const NAME_MS = 1900;

const LISTEN_MS = 700;

export function createFieldScene(
  plan: FieldPlan,
  ctx: SceneContext<FieldResult>,
): Scene<FieldResult> {
  const { trip, params } = plan;
  const told = new Set<string>();
  const WELL: PetCareLook = { down: [], hurt: false, wants: [], next: null };
  let care = plan.care?.() ?? WELL;
  let careAt = 0;
  const lookAfter = () => {
    care = plan.care?.() ?? WELL;
    careAt = now;
  };
  const isDown = (p: { id: string } | null) => !!p && care.down.includes(p.id);
  const { field: map, fighter } = trip;
  const { speed, sight } = params;
  const combat = combatFor(combatOf(plan.combat), fighter);
  const cfg = combat.player;
  const label = (key: string) => ctx.labels[key] ?? key;
  const weapon = duelWeapon({
    config: combat,
    weaponId: fighter.weaponId,
    enemyId: '',
    gearId: '',
    seed: '',
  });
  let walkable = fieldWalk(map, FOOT_R);
  /** 길을 찾을 때는 몸을 조금 크게 쳐서 다리 모서리나 나무에 걸리지 않게 한다 */
  let routes = fieldWalk(map, FOOT_R + 4);
  /** 등에 타고 있으면 그 펫이 지나는 땅(M9-05 ③) */
  const mount = trip.mount;
  const rides = mount && {
    land: rideWalk(map, FOOT_R, mount.ride.pass),
    paths: rideWalk(map, FOOT_R + 4, mount.ride.pass),
  };
  let up = mount !== null;
  const land = () => (up && rides ? rides.land : (bodied?.land() ?? walkable));
  const paths = () => (up && rides ? rides.paths : (bodied?.paths() ?? routes));
  const broken = new Set<(typeof map.props)[number]>();
  let leap: { from: Point; to: Point; at: number } | null = null;
  const shards: (Point & { at: number })[] = [];
  /** 싸울 때: 나무와 바위는 비켜서 있고 비탈과 물만 막는다 */
  let bare = fieldWalk(map, FOOT_R, true);
  /** 이번 나들이에 넘긴 나무와, 물 위에 놓인 만큼의 땅(M9-82) */
  const felled: Felled[] = [];
  const bridges: FieldTrip['field']['areas'] = [];
  /** 부순 바위·쓰러진 나무·놓인 다리에 맞춰 걸을 땅을 다시 만든다 */
  function regrow() {
    const now = { ...map, areas: [...map.areas, ...bridges] };
    walkable = rideWalk(now, FOOT_R, [], broken);
    routes = rideWalk(now, FOOT_R + 4, [], broken);
    bare = fieldWalk(now, FOOT_R, true);
    bodied?.regrow(now, broken);
    lair?.regrow({ ...now, props: now.props.filter((p) => !broken.has(p)) });
    if (!rides || !mount) return;
    rides.land = rideWalk(now, FOOT_R, mount.ride.pass, broken);
    rides.paths = rideWalk(now, FOOT_R + 4, mount.ride.pass, broken);
  }
  const rng = createRng(trip.seed, 'field');
  const controls = new Controls();
  const spirit = plan.spirit ?? { now: 0 };
  controls.roaming = controls.strides = true;
  controls.strip = false;

  let now = 0;
  const { maxHp } = fighter;
  let hp = trip.hp;
  let foods = [...plan.foods];
  let { bombs, fireLit } = trip;
  let { minutesLeft } = plan;
  /** 필드를 떠났거나 쓰러져 화면이 곧 바뀐다 */
  let left = false;
  let beaten = 0;
  const bag = new Map(Object.entries(plan.bag));
  const lit = new Set(trip.doors.filter((d) => d.lit).map((d) => d.id));
  const shut = new Map(trip.doors.map((d) => [d.id, d.opensOn]));
  const secrets = trip.secrets.map((s) => ({
    ...s,
    x: s.def.at[0],
    y: s.def.at[1],
    /** 그림이 놓이는 자리 */
    look: s.def.look ?? s.def.at,
  }));
  type Secret = (typeof secrets)[number];
  /** 함께 다니는 동료(여기서 친해졌으면 바로 따라온다) */
  let pet = fighter.pet;
  /** 뒤따르는 둘째 */
  let buddy = trip.buddy;
  let gave = false;
  /** 용의 숨결을 맞는 적(M8-06e) */
  let blast: { foe: Foe; at: number } | null = null;
  const skyAt = { x: plan.start[0] + 30, y: plan.start[1], face: -1, moving: true };
  const mine = (id: string) => pet?.id === id || buddy?.id === id;
  /** 새로 만나 인사하고 마당으로 뛰어가는 펫 */
  let guest: ({ pet: DuelPet; at: number } & Point) | null = null;
  const me = {
    x: plan.start[0],
    y: plan.start[1],
    dir: plan.start[1] > map.height / 2 ? -Math.PI / 2 : Math.PI / 2,
    moving: false,
    swing: null as { heavy: boolean; at: number; dir: number; done: boolean } | null,
    dash: null as { until: number; dx: number; dy: number } | null,
    dashReadyAt: 0,
    throwReadyAt: 0,
    safeUntil: 0,
  };
  const petAt = { x: me.x - 26, y: me.y + 14, face: 1, moving: false };
  const buddyAt = { x: me.x - 52, y: me.y + 18, face: 1, moving: false };
  const tail = (plan.tail ?? []).map((look, i) => ({
    look,
    at: { x: me.x - 26 * (i + 3), y: me.y + 16, face: 1, moving: false },
  }));
  let path: Point[] = [];
  let aimAt: { foe: Foe } | { node: Node } | null = null;
  let fight: {
    scene: DuelScene;
    /** 싸움터의 펫 차례대로 저장의 번호 */
    nos: readonly number[];
    guide: MateGuide | null;
    foe: Foe;
    origin: Point;
    from: Point;
    at: number;
    meWas: Point;
    /** 싸움이 시작될 때 용이 인정한 동료 수 */
    nod: number;
  } | null = null;
  let nod: Nod | null = null;
  let closing: { origin: Point; from: Point; at: number } | null = null;
  let calmUntil = 1200;
  let hintUntil = plan.hint ? 7000 : 0;
  let stones: Stone[] = [];
  let flies: Fly[] = [];
  let notes: Note[] = [];
  const cam = { x: 0, y: 0, z: 1, ready: false };
  /** 멀리 당겼던 화면이 제자리로 돌아올 때까지는 천천히 움직인다 */
  let easeUntil = 0;
  let view: StageView = { width: 360, height: 640 };

  const enemyOf = (id: string) => combat.enemies.find((e) => e.id === id)!;
  const makeFoe = (of: Foe['plan'], key: number, door: PlanDoor | null = null): Foe => ({
    key,
    def: enemyOf(of.foeId),
    plan: of,
    door,
    road: false,
    x: of.at[0],
    y: of.at[1],
    mode: 'roam',
    until: 300 + key * 400,
    goal: { x: of.at[0], y: of.at[1] },
    slipped: -1e9,
    face: key % 2 ? 1 : -1,
    moving: false,
  });
  const foes = trip.foes.map((f) => makeFoe(f, f.index));
  const nodes: Node[] = trip.nodes.map((n) => ({
    plan: n,
    x: n.at[0],
    y: n.at[1],
    hits: 0,
    shakeAt: -1e9,
    taken: false,
  }));
  const [meetX, meetY] = map.meets.at;
  const bundles = trip.bundles.map((b) => ({ ...b, x: b.at[0], y: b.at[1], taken: false }));
  const [fireX, fireY] = map.fire;

  /** 먹고 바뀐 몸(M9-107): 타고 있지 않을 때의 걷기와 구르기 */
  /** 진화한 모습(M9-89) */
  const silver = fighter.evo?.level && !fighter.evo.plain ? createSteps() : null;
  const bodied = fighter.body
    ? createBodied(fighter.body, {
        map,
        r: FOOT_R,
        feet: FEET,
        me,
        bugs: () =>
          foes
            .filter((f) => f.mode !== 'gone' && f.mode !== 'flung')
            .map((f) => ({ id: f.key, x: f.x, y: f.y, r: f.def.radius })),
        bump: (id) => {
          const f = foes.find((v) => v.key === id);
          if (f && now > calmUntil && !wary()) engage(f, true);
        },
        slip: (id, ms) => {
          const f = foes.find((v) => v.key === id);
          if (f && now > f.slipped + 900) f.slipped = now + ms;
        },
        shoo: (id, from) => {
          const f = foes.find((v) => v.key === id);
          if (!f || f.door || f.road || f.def.tint || f.mode === 'flee') return;
          Object.assign(f, { mode: 'flee', until: now + FLEE_MS, from: { x: from.x, y: from.y } });
        },
      })
    : null;

  const say = (text: string, x: number, y: number, size = 18, color = '#2b8a3e') =>
    notes.push({ text, x, y, size, color, at: now });
  const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

  /** 규칙에 알린다. 받아들여졌는지를 돌려준다 */
  function tell(action: Action): boolean {
    const reply = ctx.report?.(action) ?? { ok: true };
    minutesLeft = reply.minutesLeft ?? minutesLeft;
    hp = reply.hp ?? hp;
    return reply.ok;
  }

  /** 숲의 주인(M9-98). 받히면 줄어든 체력을 띄운다 */
  const lair = plan.lord
    ? createLair(
        plan.lord,
        map,
        (key) =>
          ctx.labels[`wild.${key}.${controls.touch ? 'touch' : 'keys'}`] ?? label(`wild.${key}`),
        (action) => {
          const was = hp;
          const ok = tell(action);
          if (hp < was) say(`-${was - hp}`, me.x, me.y - 34, 22, '#c92a2a');
          return ok;
        },
        () => now < hintUntil,
        plan.pack,
      )
    : null;
  /** 짐을 지고 들어설 마을 */
  let gateTo = '';

  /** 몸을 한 걸음 옮긴다. 막히면 미끄러진다 */
  function step(land: FieldWalk, p: Point, dx: number, dy: number) {
    const to = slide(land, { x: p.x, y: p.y + FEET }, dx, dy);
    p.x = to.x;
    p.y = to.y - FEET;
  }

  function gain(itemId: string, qty: number, x: number, y: number) {
    const it = plan.items[itemId] ?? { emoji: '📦', name: itemId };
    bag.set(itemId, (bag.get(itemId) ?? 0) + qty);
    for (let i = 0; i < qty; i++)
      flies.push({ emoji: it.emoji, x, y, vx: ((i % 5) - 1) * 40, at: now + i * 80 });
    const rare = itemId in plan.glows;
    say(
      rare ? `✨ ${it.name}!` : `${it.emoji} +${qty}`,
      x,
      y - 30,
      rare ? 22 : 18,
      rare ? '#d9480f' : undefined,
    );
  }
  const gainAll = (items: readonly { itemId: string; qty: number }[], x: number, y: number) =>
    items.forEach((i, n) => gain(i.itemId, i.qty, x, y - n * 20));

  // ── 적 ──────────────────────────────────────────────

  /** 전설 펫을 보면 약한 적은 놀라 달아난다(M9-04). 초전설이면 웬만한 적은 다 그렇다 */
  function isScared(f: Foe): boolean {
    if (f.door || f.road || f.def.tint) return false;
    const rank = Math.max(...[pet, buddy, trip.dragon].map((p) => p?.rank ?? 0));
    if (rank < 3) return false;
    const blow = weapon.heavy.damage * fighter.attackMul;
    return f.plan.hp <= blow * (rank > 3 ? 12 : 6);
  }

  function notice(f: Foe) {
    f.mode = 'notice';
    f.until = now + sight.noticeMs;
    f.moving = false;
  }

  function stepFoe(f: Foe, dt: number) {
    if (f.mode === 'gone') return;
    const home = { x: f.plan.at[0], y: f.plan.at[1] };
    const d = dist(f, me);
    const toward = (to: Point, v: number) => {
      const gap = dist(f, to);
      if (gap < 4) return true;
      const go = Math.min(gap, v * dt);
      const was = { x: f.x, y: f.y };
      step(walkable, f, ((to.x - f.x) / gap) * go, ((to.y - f.y) / gap) * go);
      f.moving = true;
      if (Math.abs(to.x - f.x) > 3) f.face = Math.sign(to.x - f.x);
      return dist(was, f) < go * 0.2;
    };
    f.moving = false;
    // 얼음을 밟고 자빠졌다. 그동안 치면 먼저 친 것이다
    if (now < f.slipped) {
      if (d < f.def.radius + cfg.radius && now > calmUntil && !me.dash && !leap && !wary())
        engage(f, true);
      return;
    }
    if (f.mode === 'flung') {
      step(
        walkable,
        f,
        Math.cos(f.goal.x) * FLUNG.speed * dt,
        Math.sin(f.goal.x) * FLUNG.speed * dt,
      );
      if (now >= f.until) f.mode = 'cower';
      return;
    }
    if (lair && !f.door && !f.road) {
      const away = lair.fling(feetOf(f));
      if (away !== null) return fling(f, away);
      const dread = lair.dread(f);
      if (dread && f.mode !== 'cower') {
        f.mode = 'flee';
        f.until = now + FLEE_MS;
        f.from = dread;
      }
    }
    if (f.mode === 'roam' || f.mode === 'back') {
      if (f.mode === 'roam' && now > calmUntil && d < sight.notice)
        if (clearLine(walkable, feetOf(f), feetOf(me))) {
          notice(f);
          return;
        }
      if (f.mode === 'back') {
        if (toward(home, speed.back)) {
          f.mode = 'roam';
          f.until = now + 700;
        }
      } else if (now >= f.until && toward(f.goal, speed.roam)) {
        f.until = now + rng.range(700, 2300);
        const a = rng.range(0, Math.PI * 2);
        const r = rng.range(20, 62);
        f.goal = { x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r * 0.8 };
      }
    } else if (f.mode === 'notice') {
      f.face = Math.sign(me.x - f.x) || f.face;
      if (now < f.until) return;
      f.mode = isScared(f) ? 'flee' : 'chase';
      f.until = now + FLEE_MS;
    } else if (f.mode === 'flee') {
      // 달아나다 막히거나 지치면 그 자리에서 떤다. 먼저 덤비지 않는다
      const from = f.from ?? me;
      const a = Math.atan2(f.y - from.y, f.x - from.x);
      const to = { x: f.x + Math.cos(a) * 60, y: f.y + Math.sin(a) * 60 };
      if (now >= f.until || dist(f, home) > sight.leash || toward(to, speed.chase * 1.15))
        f.mode = 'cower';
      if (f.mode === 'cower') f.from = null;
    } else if (f.mode === 'cower') {
      f.face = Math.sign(f.x - me.x) || f.face;
      if (d > sight.lose) f.mode = 'back';
    } else {
      toward(me, speed.chase);
      if (d > sight.lose || dist(f, home) > sight.leash) {
        f.mode = 'back';
        say('…', f.x, f.y - 40, 20, '#5c5c5c');
      }
    }
    if (d < f.def.radius + cfg.radius && now > calmUntil && !me.dash && !leap && !wary())
      // 겁먹은 적은 부딪쳐도 내가 먼저 친다
      engage(f, f.mode === 'flee' || f.mode === 'cower');
  }
  const feetOf = (p: Point) => ({ x: p.x, y: p.y + FEET });
  /** 대나무나 멧돼지에 매달려 있거나 멧돼지가 코앞이면 다른 적과는 싸움이 붙지 않는다 */
  const wary = () => !!lair && (lair.busy() || lair.near(me));
  /** 볼링핀처럼 날려 보낸다 */
  function fling(f: Foe, dir: number) {
    f.mode = 'flung';
    f.until = now + FLUNG.ms;
    f.goal = { x: dir, y: 0 };
    cue('hit', 6);
    say(label('wild.bowl'), f.x, f.y - 40, 18, '#d9480f');
  }

  // ── 싸움 ────────────────────────────────────────────

  /** 새끼 용이 있으면 보통 적은 숨결 한 번에 전리품을 놓고 쓰러진다(M8-06e) */
  function engage(foe: Foe, first: boolean) {
    if (!trip.dragon || isDown(trip.dragon) || care.wants.includes(foe.def.id))
      return startFight(foe, first);
    if (blast) return;
    blast = { foe, at: now };
    foe.moving = false;
    path = [];
    aimAt = null;
    say(trip.dragon.trickName, foe.x, foe.y - 56, 20, BREATH_COLORS[0]);
  }
  function stepBlast() {
    if (!blast || now - blast.at < BREATH_MS) return;
    const { foe } = blast;
    blast = null;
    foe.mode = 'gone';
    if (tellFight(foe, { outcome: 'won', hp, ate: 0, bombs: 0 })) winFrom(foe, foe);
  }

  function startFight(foe: Foe, first: boolean) {
    const origin = placeArena(map, me, foe);
    const squad = plan.squad?.() ?? null;
    const riding = up && mount ? (squad?.mates.findIndex((m) => m.def.id === mount.id) ?? -1) : -1;
    const { door } = foe;
    const grand = !!door && !door.elite;
    const duel: DuelPlan = {
      config: combat,
      seed: `${trip.seed}/${foe.door?.id ?? foe.key}`,
      enemyId: foe.def.id,
      weaponId: fighter.weaponId,
      glow: fighter.glow,
      blade: fighter.blade,
      shield: fighter.shield,
      gearId: '',
      foe: { hp: foe.plan.hp, damage: foe.plan.damage },
      ...(foe.plan.band && { band: foe.plan.band }),
      ...(foe.plan.crew && { crew: true }),
      kit: {
        hp,
        maxHp,
        attackMul: fighter.attackMul,
        foods,
        bombs,
        ...(squad && {
          pack: {
            mates: squad.mates.map((m, i) => {
              const kept = spirit.mates?.get(squad.nos[i]!);
              // 용은 기운이 아니라 숨결의 쉼으로 센다
              const zeal = m.def.breath ? 0 : (kept?.zeal ?? spirit.now);
              return { ...m, zeal, wait: m.def.breath ? (kept?.wait ?? 0) : 0 };
            }),
            nod: squad.nod,
            boon: squad.boon,
            sweep: !!door && squad.mates.length > 1,
            boss: !!door && !door.elite,
            meek: !door,
            riding: riding < 0 ? null : riding,
          },
        }),
        ride: riding < 0 ? null : mount!.ride,
        talents: fighter.talents,
        trap: fighter.trap,
        vital: fighter.vital,
        ...(fighter.soul && { soul: fighter.soul }),
        ...(fighter.body && { body: fighter.body }),
        ...(fighter.evo && { evo: fighter.evo }),
        x: me.x - origin.x,
        y: me.y - origin.y,
      },
    };
    const scene = createDuelScene(
      duel,
      { labels: ctx.labels, finish: () => endFight() },
      {
        autoStart: true,
        controls,
        overMs: grand ? 1500 : 1100,
        grand,
        star: !door,
        mates: { fresh: null, teach: !!plan.teach && (squad?.mates.length ?? 0) < 3 },
      },
    );
    const s = scene.state;
    s.foe.x = foe.x - origin.x;
    s.foe.y = foe.y - origin.y;
    s.me.dir = me.dir;
    s.me.safeUntil = 500;
    s.foe.until = foe.def.gapMs + 200;
    // 숲에서 다친 만큼 덜 찬 채로 시작한다(M9-98)
    if (door && lair) s.foe.hp = Math.max(1, Math.round(s.foe.hp * lair.call(door.id)));
    if (first) {
      s.foe.hp = Math.max(1, s.foe.hp - Math.round(weapon.light.damage * fighter.attackMul));
      s.foe.phase = 'stunned';
      s.foe.until = FIRST_STUN_MS;
      say(label('first'), foe.x, foe.y - 52, 20, '#d9480f');
    }
    const from = { x: (me.x + foe.x) / 2, y: (me.y + foe.y) / 2 };
    leap = null;
    bodied?.stop();
    fight = {
      scene,
      nos: squad?.nos ?? [],
      guide: squad ? createMateGuide(controls, label, told, !!plan.teach) : null,
      nod: squad?.nod.length ?? 0,
      foe,
      origin,
      from,
      at: now,
      meWas: { x: me.x, y: me.y },
    };
    closing = null;
    controls.roaming = controls.strides = false;
    path = [];
    aimAt = null;
    stones = [];
    me.swing = null;
    me.dash = null;
    // 구경하던 적은 싸움터 밖으로 비켜선다
    for (const f of foes) {
      if (f === foe || f.mode === 'gone') continue;
      f.moving = false;
      if (inArena(origin, f, 30)) f.mode = 'back';
    }
  }

  const inArena = (o: Point, p: Point, pad = 0) =>
    p.x > o.x + ARENA.left - pad &&
    p.x < o.x + ARENA.right + pad &&
    p.y > o.y + ARENA.top - pad &&
    p.y < o.y + ARENA.bottom + pad;

  function stepFight(dtMs: number, input: InputFrame) {
    const f = fight!;
    // 테두리가 다 그어질 때까지는 스틱만 읽어 손이 끊기지 않게 한다
    if (now - f.at < RING_MS) {
      controls.read(input, extras());
      controls.take();
      return;
    }
    const s = f.scene.state;
    f.guide?.tick(s, now);
    f.scene.update(dtMs, input, now);
    if (!fight) return;
    // 나는 비탈과 물에 들어가지 못한다. 적은 막지 않는다(돌진은 싸움터 끝에 닿아야 멈춘다)
    const keep = (p: Point, was: Point) => {
      const at = { x: p.x + f.origin.x, y: p.y + f.origin.y };
      if (!canStand(bare.def, at.x, at.y + FEET, FOOT_R)) {
        const from = { ...was };
        step(bare, from, at.x - was.x, at.y - was.y);
        at.x = from.x;
        at.y = from.y;
        p.x = at.x - f.origin.x;
        p.y = at.y - f.origin.y;
      }
      was.x = at.x;
      was.y = at.y;
    };
    keep(s.me, f.meWas);
  }

  const extras = () => ({
    bomb: trip.bombs > 0,
    pet: fight ? pet !== null : mount !== null && !lair?.busy(),
    mend: !fight && care.next !== null && !lair?.busy(),
    aim: !fight && !!lair?.aims(),
  });

  function endFight() {
    const { scene, foe, origin, from, nos, nod: before } = fight!;
    const s = scene.state;
    const won = s.outcome === 'won';
    const result = {
      outcome: won ? 'won' : 'lost',
      hp: won ? s.me.hp : 0,
      ate: foods.length - s.me.food,
      bombs: bombs - s.me.bombs,
      hits: s.hitsTaken,
      ...(s.pack && {
        mates: s.pack.mates.map((m, i) => ({
          no: nos[i]!,
          hp: Math.min(1, m.hp / m.def.maxHp),
          out: m.went,
        })),
      }),
    } as const;
    hp = Math.ceil(result.hp);
    foods = foods.slice(result.ate);
    bombs = s.me.bombs;
    me.x = s.me.x + origin.x;
    me.y = s.me.y + origin.y;
    me.dir = s.me.dir;
    if (s.pack) {
      // 싸우던 자리에서 그대로 따라나선다
      spirit.mates ??= new Map();
      for (const [i, m] of s.pack.mates.entries())
        spirit.mates.set(nos[i]!, { zeal: m.zeal, wait: m.trickLeft });
      const lead = s.pack.mates.find((m) => m.def.id === pet?.id);
      if (lead) Object.assign(petAt, { x: lead.x + origin.x, y: lead.y + origin.y });
    }
    controls.mates = [];
    fight = null;
    // 태우고 가던 펫이 쓰러졌으면 내려선다
    if (up && s.pack?.mates.some((m) => m.def.id === mount?.id && m.mode === 'down')) up = false;
    // 비켜서 있던 나무나 바위와 겹치면 가까운 빈 곳으로
    const f = feetOf(me);
    if (!canStand(land().def, f.x, f.y, FOOT_R) && nearestFree(land(), f) !== null)
      step(land(), me, 0, 0);
    closing = { origin, from, at: now };
    controls.roaming = controls.strides = true;
    calmUntil = now + CALM_MS;
    if (foe.door) lair?.back(foe.door.id, won);
    // 싸우는 소리는 멀리까지 들린다
    else lair?.noise('hit', feetOf(me));
    const again = !won && !!foe.door?.again;
    left = !won && !again;
    const ok = tellFight(foe, result);
    // 용이 방금 함께 싸운 동료를 인정했다
    if (ok && won && (plan.squad?.()?.nod.length ?? 0) > before)
      nod = { at: now + NOD_WAIT_MS, cued: 0, held: 0, fresh: false };
    lookAfter();
    foe.mode = 'gone';
    if (again && ok) {
      hp = maxHp;
      me.x = fireX;
      me.y = fireY + 34;
      Object.assign(petAt, { x: me.x - 26, y: me.y });
      say(label('again'), me.x, me.y - 52, 17, '#d9480f');
    }
    if (won && ok) winFrom(foe, { x: s.foe.x + origin.x, y: s.foe.y + origin.y });
  }

  const tellFight = (foe: Foe, result: FightResult) =>
    tell(
      foe.road
        ? { type: 'field/road', choice: 'fight', result }
        : foe.door
          ? { type: 'field/door', door: foe.door.id, result }
          : { type: 'field/fight', foe: foe.key, result },
    );

  /** 이긴 자리에서 전리품과 따라나서는 펫 */
  function winFrom(foe: Foe, { x, y }: Point) {
    beaten += 1;
    if (foe.door) shut.set(foe.door.id, Infinity);
    if (foe.road && road) road.done = true;
    gainAll(foe.plan.loot, x, y);
    if (trip.hole?.kind === 'down' && holeOpen()) {
      const [hx, hy] = trip.hole.at;
      say(label('holeOpen'), me.x, me.y - 66, 20, '#7048e8');
      if (Math.hypot(me.x - hx, me.y - hy) > 260) say('⬆️', me.x, me.y - 96, 26, '#7048e8');
    }
    welcome(x, y);
  }

  // ── 걷기 ────────────────────────────────────────────

  const nearFire = () => fireLit && Math.hypot(me.x - fireX, me.y - fireY) < NEAR;
  const nearMeet = () =>
    plan.meet && !gave && Math.hypot(me.x - meetX, me.y - meetY) < NEAR + 14 ? plan.meet : null;
  const nearDoor = () =>
    trip.doors.find((d) => Math.hypot(me.x - d.at[0], me.y - d.at[1] - 20) < NEAR + 14) ?? null;

  // ── 숨은 곳 ─────────────────────────────────────────

  /** 지금 열 수 있는지. 화약을 쓰거나 여기서 동료가 생기면 달라진다 */
  function hasKey({ open, can, def }: Secret): boolean {
    if (def.open.by === 'ride') return can && up;
    if (open) return true;
    if (def.open.by === 'bomb') return bombs > 0;
    // 우두머리를 이기고 여기서 쪽지를 받을 수 있다
    if (def.open.by === 'clue') return can || !!plan.canOpen?.(def.id);
    const { open: how } = def;
    // 함께하는 펫이면 곁에서 안 걸어도 열고(can), 여기서 막 사귄 펫도 연다
    return can || (how.by === 'pet' && mine(how.pet));
  }

  const nearWork = () =>
    plan.work && dist({ x: plan.work.at[0]!, y: plan.work.at[1]! }, me) < NEAR ? plan.work : null;

  const nearWay = () =>
    plan.way && dist({ x: plan.way.at[0], y: plan.way.at[1] }, me) < NEAR ? plan.way : null;

  // ── 떠돌이 고수 ─────────────────────────────────────

  let master = plan.wanderer ?? null;
  const masterAt: Point = { x: master?.at[0] ?? 0, y: master?.at[1] ?? 0 };
  const nearMaster = () => master !== null && dist(masterAt, me) < NEAR;
  function meetMaster() {
    path = [];
    aimAt = null;
    void plan.meetWanderer?.().then((r) => {
      ({ minutesLeft } = r);
      if (r.gone) master = null;
    });
  }

  // ── 끝없는 굴의 구멍 ────────────────────────────────

  /** 이 층의 적이 남아 있지 않으면 구멍이 열린다 */
  const holeOpen = () =>
    trip.hole?.kind === 'enter'
      ? trip.hole.open
      : foes.every((f) => f.mode === 'gone') && [...shut.values()].every((v) => v !== null);
  const nearHole = () => {
    const { hole } = trip;
    return hole && Math.hypot(me.x - hole.at[0], me.y - hole.at[1]) < NEAR + 34 ? hole : null;
  };
  function atHole() {
    if (trip.hole!.kind === 'down' && !holeOpen())
      say(label('holeShut'), me.x, me.y - 40, 15, '#5c5c5c');
    else plan.atHole?.();
  }

  const canSearch = (s: Secret) => s.fullOn === null && hasKey(s);

  /** 다치지 않았거나 먹을 것이 없으면 같은 단추로 땅을 판다 */
  const canDig = () => !!plan.digs?.() && !up && (hp >= maxHp || foods.length === 0);
  function dig() {
    const { x, y } = feetOf(me);
    boomAt = { x, y: y + 14, at: now, bomb: false };
    cue('hit');
    const got = plan.dig!({ x, y });
    if (got.say)
      say(label(got.say), me.x, me.y - 40, 16, got.say === 'dug' ? '#5c5c5c' : '#d9480f');
    if (got.loot) gainAll(got.loot, x, y - 16);
  }

  /** 손닿는 숨은 곳. 지금 못 여는 곳은 다쳐서 먹을 것이 급하면 비켜 준다 */
  function nearSecret(): Secret | null {
    const s = secrets.find(
      (v) => dist(v, me) < (v.def.open.by === 'ride' && up ? RIDE_NEAR : NEAR + 10),
    );
    if (!s) return null;
    return canSearch(s) || hp >= maxHp || foods.length === 0 ? s : null;
  }

  /** 열쇠가 있으면 열어서 꺼내고, 없으면 무엇이 있어야 하는지 알려 준다 */
  function search(s: Secret) {
    const [x, y] = s.look;
    const tellMe = (key: string) => say(label(key), me.x, me.y - 40, 15, '#5c5c5c');
    if (s.fullOn !== null) return tellMe('secretEmpty');
    if (!hasKey(s)) return tellMe(s.def.open.by === 'ride' ? 'secret-ride' : `secret-${s.def.art}`);
    if (!tell({ type: 'field/secret', secret: s.def.id })) return;
    if (!s.open) {
      if (s.def.open.by === 'bomb') bombs -= 1;
      boomAt = { x, y, at: now, bomb: s.def.open.by === 'bomb' };
      say(label('secretFound'), x, y - 76, 20, '#d9480f');
    }
    // 보자마자 열었으면 '찾았다'는 말을 또 보내지 않는다(그 거절이 꺼낸 소식을 덮는다)
    s.open = s.seen = true;
    s.fullOn = Infinity;
    gainAll(s.loot, x, y - 16);
  }

  // ── 길에서 만난 일 ──────────────────────────────────

  const road = plan.road && {
    ...plan.road,
    done: false,
    asked: false,
    x: plan.road.at[0],
    y: plan.road.at[1],
  };
  let roadFight = false;
  /** 숨은 곳이 열리는 순간의 먼지 */
  let boomAt: { x: number; y: number; at: number; bomb: boolean } | null = null;
  const nearRoad = () => (road && !road.done && dist(road, me) < ROAD_NEAR ? road : null);

  /** 창을 띄워 묻고 고른 대로 따른다 */
  function meetRoad() {
    if (!road || road.done || !plan.meetRoad) return;
    road.asked = true;
    path = [];
    aimAt = null;
    void plan.meetRoad().then((r) => {
      minutesLeft = r.minutesLeft;
      foods = foods.slice(r.fed);
      bombs -= r.blown;
      if (r.kind === 'fight') roadFight = true;
      if (r.kind !== 'done') return;
      road.done = true;
      gainAll(r.got, road.x, road.y - 20);
    });
  }

  /** 너구리 두목이 떼에서 뛰쳐나온다 */
  function roadBurst() {
    const of = road!.foe!;
    const foe = makeFoe({ ...of, at: [road!.x, road!.y] }, -2);
    foe.road = true;
    // 떼 한가운데 서 있었으면 조금 물러서서 맞선다
    const gap = foe.def.radius + cfg.radius + 24;
    if (dist(foe, me) < gap) step(bare, me, 0, foe.y + gap - me.y);
    if (trip.dragon && !isDown(trip.dragon)) foes.push(foe);
    engage(foe, false);
  }

  /** 엿보고 들어가기로 한 문. 다음 걸음에 싸움이 붙는다 */
  let opened: OpenDoor | null = null;

  /** 돌문을 두드린다: 우두머리가 뛰쳐나와 그 자리에서 싸운다 */
  function knock(d: PlanDoor) {
    if (shut.get(d.id) !== null) say(label('doorShut'), d.at[0], d.at[1] - 104, 15, '#5c5c5c');
    // 굴 안에서는 싸움에 시간이 들지 않는다(한 층 내려갈 때 든다)
    else if (trip.hole?.kind !== 'down' && minutesLeft < params.doorMin)
      say(label('doorLate'), d.at[0], d.at[1] - 104, 15, '#5c5c5c');
    else {
      const look = plan.peek?.(d);
      if (look) void look.then((ready) => ready && (opened = ready));
      else burst(d);
    }
  }

  /** 흔적이 모자라 잠긴 큰 사냥의 문 */
  const sealed = ({ hunt }: PlanDoor) => !!hunt && hunt.found < hunt.need;

  function burst(d: OpenDoor) {
    const foe = makeFoe({ ...d, at: [d.at[0], d.at[1] + KNOCK_OUT] }, -1, d);
    const gap = foe.def.radius + cfg.radius + 24;
    if (dist(foe, me) < gap) step(bare, me, 0, foe.y + gap - me.y);
    if (!d.breath) return startFight(foe, false);
    foes.push(foe);
    engage(foe, false);
  }

  /** 이긴 자리에서 펫이 튀어나와 따라온다. 이미 데리고 다니는 펫이 있으면 잠깐 인사하고 마당으로 간다 */
  function welcome(x: number, y: number) {
    const found = plan.joined?.();
    if (!found) return;
    say(found.line, x, y - 64, 22, '#d9480f');
    if (found.follows) comeAlong(found.duel, x, y);
    else guest = { pet: found.duel, x, y, at: now };
  }

  function give(m: MeetInfo) {
    if (!m.treat || !tell({ type: 'field/meet', itemId: m.treat })) {
      say(label('noTreat'), meetX, meetY - 74, 15, '#5c5c5c');
      return;
    }
    gave = true;
    say(`${plan.items[m.treat]?.emoji ?? ''} ❤️`, meetX, meetY - 30, 24, '#c2255c');
    if (m.bond + 1 < m.need) return;
    comeAlong(m.duel, meetX, meetY);
  }

  /** 빈 자리에 새 펫이 붙는다. 둘이 다 찼으면 마당으로 갔다 */
  function comeAlong(duel: DuelPet, x: number, y: number) {
    if (pet && buddy) return;
    Object.assign(pet ? buddyAt : petAt, { x, y });
    if (pet) buddy = duel;
    else pet = duel;
  }

  /** 흰 범 새끼의 등에 타고 있는지(M8-06c). 싸울 때는 내려선다 */
  const riding = (p: DuelPet) => up && p.id === mount?.id && (p === pet || pet?.id !== mount.id);
  const onBack = () => ({
    x: me.x,
    y: me.y + 6,
    moving: me.moving,
    ...(Math.abs(Math.cos(me.dir)) > 0.1 && { face: Math.cos(me.dir) }),
  });
  /** 뒤를 졸졸 따라온다. 둘째는 첫째의 뒤에 */
  function followMe(dt: number) {
    trot(skyAt, me.x - (Math.cos(me.dir) > 0 ? -34 : 34), me.y - 6, dt * 1.8);
    for (const [i, { at }] of tail.entries())
      trot(
        at,
        me.x - Math.sign(Math.cos(me.dir) || 1) * 26 * (i + 3),
        me.y + 14 + (i % 2) * 12,
        dt,
      );
    const quick = dt * (pet?.pace ?? 1);
    const quick2 = dt * (buddy?.pace ?? 1);
    const side = Math.cos(me.dir) > 0 ? -26 : 26;
    if (pet && riding(pet)) {
      Object.assign(petAt, onBack());
      return trot(buddyAt, me.x + side, me.y + 14, quick2);
    }
    if (!lair?.herds()) trot(petAt, me.x + side, me.y + 14, quick);
    if (buddy && riding(buddy)) Object.assign(buddyAt, onBack());
    else trot(buddyAt, me.x + side * 2, me.y + 20, quick2);
  }
  /** 쓰러진 펫은 내 등에 업혀 축 늘어져 있다 */
  function carried(g: Ctx, look: PetLook, i: number) {
    const x = me.x - Math.sign(Math.cos(me.dir) || 1) * 5;
    const y = me.y - 6 - i * 9;
    return {
      x: me.x,
      y: me.y + FEET + 0.1 + i * 0.01,
      draw: () => {
        g.save();
        g.translate(x, y);
        g.rotate(Math.PI / 2);
        g.globalAlpha = 0.85;
        drawPet(g, look.emoji, 0, 0, 0, { ...look, size: 18 });
        g.restore();
        textAt(g, '🩹', x + 9, y - 8, 11, '#fff', false);
      },
    };
  }

  function trot(at: typeof petAt, tx: number, ty: number, dt: number) {
    const d = Math.hypot(tx - at.x, ty - at.y);
    at.moving = d > 5;
    if (d <= 3) return;
    const go = Math.min(d, Math.max(70, d * 5) * dt);
    if (Math.abs(tx - at.x) > 2) at.face = tx - at.x;
    at.x += ((tx - at.x) / d) * go;
    at.y += ((ty - at.y) / d) * go;
  }

  /** 지도 끝에 닿으면 이어진 곳으로 나간다 */
  function leave() {
    const { width: w, height: h } = map;
    if (me.x > EDGE && me.x < w - EDGE && me.y > EDGE && me.y < h - EDGE) return;
    const exit = map.exits.find((e) => Math.hypot(e.at[0] - me.x, e.at[1] - me.y) < 90);
    if (!exit) return;
    const blocked = road?.must && !road.done;
    if (blocked) meetRoad();
    else if (lair && (lair.load() > 0 || lair.riding())) {
      // 짐을 졌거나 탔으면 마을로 들어서는 장면부터 본다. 다른 숲으로는 못 간다
      if (exit.at[1] > h / 2 && !exit.to.startsWith('field.')) {
        gateTo = exit.to;
        path = [];
        lair.enterGate();
        return;
      }
      lair.refuse();
    } else left = tell({ type: 'field/go', to: exit.to });
    if (!left) stepIn(exit.at);
  }
  /** 못 나가면(날이 저묾) 안쪽으로 물러선다 */
  function stepIn([ex, ey]: readonly [number, number]) {
    const { width: w, height: h } = map;
    if (ex < EDGE * 2 || ex > w - EDGE * 2) step(land(), me, ex > w / 2 ? -40 : 40, 0);
    else step(land(), me, 0, ey > h / 2 ? -40 : 40);
    path = [];
    aimAt = null;
    lair?.put(feetOf(me));
  }
  /** 마을 어귀의 장면을 다 봤으면 산삼을 넘기고 나간다 */
  function passGate(input: InputFrame) {
    controls.read(input, extras(), now);
    controls.take();
    const how = lair!.gate(now, input, view);
    if (!how) return;
    const big = how === 'none' ? null : { spots: lair!.spots(), how };
    // 날이 저물어 못 들어가도 고른 것은 남는다
    if (big && plan.pack) plan.pack.how = big.how;
    left = tell({ type: 'field/go', to: gateTo, ...(big && { big }) });
    if (left) return;
    lair!.endGate();
    stepIn(map.exits.find((e) => e.to === gateTo)!.at);
  }

  /** 활은 필드에서도 멀리서 먼저 쏜다(M9-03). 줍는 것은 다가가야 한다 */
  const foeReach = Math.min(weapon.light.reach, FIELD_SHOT);
  const nodeReach = Math.min(weapon.light.reach, HAND_REACH);
  /** 멀리서 쏠 때는 사이가 막히지 않아야 한다 */
  const inSight = (p: Point) =>
    !weapon.bow || dist(p, me) < 80 || clearLine(walkable, feetOf(p), feetOf(me));

  function nearestTarget(): { p: Point; hit(): void } | null {
    let best: { p: Point; hit(): void } | null = null;
    let bestD = Infinity;
    const reach = foeReach + cfg.radius;
    const boar = lair?.prey();
    if (boar && dist(boar, me) - 24 < reach && inSight(boar))
      return { p: boar, hit: () => lair!.hit(weapon.light.damage * fighter.attackMul) };
    for (const f of foes) {
      const d = dist(f, me) - f.def.radius;
      if (f.mode !== 'gone' && d < reach + 10 && d < bestD && inSight(f)) {
        const beaten = () => fling(f, Math.atan2(f.y - me.y, f.x - me.x));
        best = { p: f, hit: () => (wary() && !f.road ? beaten() : engage(f, true)) };
        bestD = d;
      }
    }
    if (best) return best;
    for (const n of nodes) {
      const d = dist(n, me) - 18;
      if (!n.taken && d < nodeReach + cfg.radius && d < bestD) {
        best = { p: n, hit: () => hitNode(n) };
        bestD = d;
      }
    }
    return best;
  }

  /** 자연 소리(M9-03): 갯벌에서는 물가에 다가갈수록 파도가 커진다 */
  let listenAt = 0;
  function listen() {
    listenAt = now + LISTEN_MS;
    const sea = map.theme === 'shore' ? seaNear(map.areas, me) : 0;
    setOverPlace({ ground: map.theme, sea });
  }

  function hitNode(n: Node) {
    n.hits += 1;
    n.shakeAt = now;
    cue(n.plan.art === 'rock' ? 'pick' : 'dig');
    if (n.hits < (n.plan.art === 'rock' ? 2 : 1)) return;
    n.taken = true;
    if (!tell({ type: 'field/pick', node: n.plan.index })) return;
    const { itemId, qty, rare } = n.plan;
    gainAll([{ itemId, qty }, ...(rare ? [{ itemId: rare, qty: 1 }] : [])], n.x, n.y);
  }

  /** 지금 공격하면 넘어갈 나무. 칠 것이 앞에 있으면 그것부터 친다 */
  function ripe() {
    if (!plan.fell || fight || leap || up || lair?.busy() || drops() || nearestTarget())
      return null;
    return treeAhead(map.props, broken, feetOf(me), me.dir);
  }
  function fell() {
    const tree = ripe();
    if (!tree) return;
    const f = feetOf(me);
    broken.add(tree);
    felled.push({ tree, dir: Math.atan2(tree.y - f.y, tree.x - f.x), at: now, landed: false });
    cue('knock');
  }
  /** 쓰러진 나무: 줄에 있던 적이 깔리고, 물 위에 걸치면 다리가 된다 */
  function stepFelled() {
    for (const t of felled) {
      if (t.landed || now - t.at < FELL.fallMs) continue;
      t.landed = true;
      const { tree, dir } = t;
      const over = bridgeOf(map, tree, dir);
      bridges.push(...over);
      regrow();
      cue('heavy');
      cue(over.length > 0 ? 'splash' : 'thud');
      for (const d of [45, 90, 125])
        shards.push({ x: tree.x + Math.cos(dir) * d, y: tree.y + Math.sin(dir) * d, at: now });
      say(label(over.length > 0 ? 'fell.bridge' : 'fell.down'), tree.x, tree.y - 70, 24, '#8a4b14');
      lair?.noise('hit', tree);
      const tough: Foe[] = [];
      for (const f of foes) {
        if (f.mode === 'gone' || f.mode === 'flung' || blast?.foe === f) continue;
        if (!underTree(tree, dir, feetOf(f), f.def.radius)) continue;
        say(label('fell.hit'), f.x, f.y - 40, 20, '#d43d3d');
        if (wary() && !f.road) fling(f, dir);
        else if (
          f.door ||
          f.road ||
          f.def.tint ||
          f.plan.band ||
          f.plan.crew ||
          care.wants.includes(f.def.id)
        )
          tough.push(f);
        else {
          f.mode = 'gone';
          if (tellFight(f, { outcome: 'won', hp, ate: 0, bombs: 0 })) winFrom(f, f);
        }
      }
      // 센 적은 반쯤 깔린 채로 싸움이 붙는다
      for (const f of tough) f.plan = { ...f.plan, hp: Math.ceil(f.plan.hp / 2) };
      if (tough[0]) return engage(tough[0], true);
    }
  }

  function swing() {
    if (me.swing || me.dash) return;
    const t = nearestTarget();
    if (t) me.dir = Math.atan2(t.p.y - me.y, t.p.x - me.x);
    else {
      const f = feetOf(me);
      const tree = ripe();
      if (tree) me.dir = Math.atan2(tree.y - f.y, tree.x - f.x);
    }
    me.swing = { heavy: false, at: now, dir: me.dir, done: false };
    cue(weapon.bow ? 'bow' : 'swing');
  }

  /** 땅·적·덤불을 눌렀다 */
  function onTap(p: Point) {
    if (lair?.busy()) {
      if (lair.riding()) path = findPath(lair.world.big, feetOf(me), p) ?? [];
      return;
    }
    const foe = foes.find((f) => f.mode !== 'gone' && dist(f, p) < f.def.radius + 14);
    const node = nodes.find((n) => !n.taken && dist(n, p) < 26);
    aimAt = foe ? { foe } : node ? { node } : null;
    path = findPath(paths(), feetOf(me), node ? { x: node.x, y: node.y + 26 } : p) ?? [];
  }

  /** 눌러 둔 곳으로 걸어간다 */
  function follow(): Point {
    if (aimAt) {
      const t = 'foe' in aimAt ? aimAt.foe : aimAt.node;
      const r = 'foe' in aimAt ? aimAt.foe.def.radius : 18;
      const gone = 'foe' in aimAt ? aimAt.foe.mode === 'gone' : aimAt.node.taken;
      if (gone) aimAt = null;
      else if (dist(t, me) - r < ('foe' in aimAt ? foeReach : nodeReach) + 2 && inSight(t)) {
        path = [];
        swing();
        return { x: 0, y: 0 };
      } else if ('foe' in aimAt) path = findPath(paths(), feetOf(me), feetOf(t)) ?? [];
    }
    while (path[0] && dist(path[0], feetOf(me)) < 5) path.shift();
    const to = path[0];
    if (!to) return { x: 0, y: 0 };
    const d = dist(to, feetOf(me));
    return { x: (to.x - me.x) / d, y: (to.y - me.y - FEET) / d };
  }

  /** 사용: 모닥불·동물·돌문 옆에서는 그것을, 아니면 먹을 것을 */
  function use() {
    const m = nearMeet();
    const d = nearDoor();
    const byFire = nearFire();
    if (!byFire && m) return give(m);
    if (!byFire && d) return knock(d);
    if (!byFire && nearRoad()) return meetRoad();
    if (!byFire && nearMaster()) return meetMaster();
    const s = nearSecret();
    if (!byFire && s) return search(s);
    if (!byFire && nearWork()) return plan.startWork?.();
    if (!byFire && nearWay()) return plan.enterWay?.();
    if (!byFire && nearHole()) return atHole();
    if (!byFire && canDig()) return dig();
    const heal = byFire ? Math.round(maxHp * params.fireHeal) : (foods[0]?.heal ?? 0);
    const amount = Math.min(heal, maxHp - hp);
    if (amount <= 0 && !(byFire && care.hurt)) {
      if (hp >= maxHp) say(label('full'), me.x, me.y - 34, 15, '#5c5c5c');
      return;
    }
    if (!tell({ type: byFire ? 'field/rest' : 'field/eat' })) return;
    if (byFire) fireLit = false;
    else foods = foods.slice(1);
    hp += amount;
    if (amount > 0) say(`+${amount}`, me.x, me.y - 34, 22);
    if (byFire && care.hurt) say(label('petsRested'), me.x, me.y - 58, 15);
    lookAfter();
  }

  /** 걷다가 바로 약 한 병 */
  function mend() {
    const { next } = care;
    if (!next || !tell({ type: 'pet/heal', pet: next.no })) return;
    cue(next.up ? 'great' : 'eat');
    say(`${next.emoji} ${label(next.up ? 'petUp' : 'petMended')}`, me.x, me.y - 44, 17);
    lookAfter();
  }

  function walk(dtMs: number, cmd: DuelInput) {
    const dt = dtMs / 1000;
    if (lair && inLair(dt, cmd)) return;
    let len = Math.hypot(cmd.moveX, cmd.moveY);
    let mx = cmd.moveX / Math.max(1, len);
    let my = cmd.moveY / Math.max(1, len);
    if (len > 0.15 || cmd.dash || cmd.attackPressed) {
      path = [];
      aimAt = null;
    } else if (path.length > 0 || aimAt) {
      ({ x: mx, y: my } = follow());
      len = Math.hypot(mx, my);
    }
    me.moving = len > 0.15;
    if (bodied) {
      const over = bodied.step(dtMs, now, { mx, my, tap: cmd.dash === true });
      if (fight || blast) return;
      if (over && me.dash) {
        me.dash = null;
        me.dashReadyAt = now + cfg.dash.cooldownMs * fighter.talents.cooldown;
      }
      bodied.floor(now, fireLit ? [{ x: fireX, y: fireY, r: 20 }] : []);
    }
    if (cmd.dash && now >= me.dashReadyAt && !leap && !bodied?.rolling()) {
      const a = me.moving ? Math.atan2(my, mx) : me.dir;
      if (bodied && !up) {
        me.dash = { until: Infinity, dx: 0, dy: 0 };
        bodied.roll(a);
      } else if (!(up && mount?.ride.feat === 'leap' && jump(a, mount.ride.hop ?? 1)))
        me.dash = { until: now + cfg.dash.ms, dx: Math.cos(a), dy: Math.sin(a) };
      if (!bodied?.rolling()) cue('dash');
      me.dashReadyAt = now + cfg.dash.cooldownMs * fighter.talents.cooldown;
      if (up && mount?.ride.feat === 'scare') scareAll();
    }
    if (me.dash && now >= me.dash.until) me.dash = null;
    if (cmd.throw && now >= me.throwReadyAt) {
      me.throwReadyAt = now + cfg.throw.cooldownMs / 2;
      const f = foes
        .filter((v) => v.mode !== 'gone' && dist(v, me) < 260)
        .sort((a, b) => dist(a, me) - dist(b, me))[0];
      const a = f ? Math.atan2(f.y - me.y, f.x - me.x) : me.dir;
      const { speed } = cfg.throw;
      const bait = !f && lair !== null;
      cue('throw');
      stones.push({
        x: me.x,
        y: me.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        until: now + (bait ? (BAIT / speed) * 1000 : 700),
        bait,
      });
    }
    if (cmd.eat) use();
    if (fight) return;
    if (cmd.pet && mount && (up || !isDown(mount))) hopOn();
    else if (cmd.pet && pet) say(pet.sound, petAt.x, petAt.y - 22, 17, '#2f6f3f');
    if (cmd.attackPressed && drops()) lair!.drop();
    else if ((cmd.attackPressed || cmd.attackHeld) && !drops()) swing();
    if (me.swing) {
      if (!me.swing.done && now >= me.swing.at + weapon.light.hitAt) {
        me.swing.done = true;
        const target = nearestTarget();
        if (target) target.hit();
        else fell();
        if (fight) return;
      }
      if (me.swing && now >= me.swing.at + weapon.light.duration) me.swing = null;
    }
    const v = me.dash
      ? cfg.dash.speed
      : pace() *
        (up ? 1 : (bodied?.pace() ?? 1)) *
        (me.swing ? cfg.slow : 1) *
        rideSpeed() *
        (1 - 0.06 * (lair?.load() ?? 0));
    // 구르는 바뀐 몸은 스스로 움직인다. 여기서 또 걸으면 물 위에서 물가로 끌려온다
    if (leap) flyOver();
    else if (!bodied?.rolling())
      step(land(), me, (me.dash ? me.dash.dx : mx) * v * dt, (me.dash ? me.dash.dy : my) * v * dt);
    if (up && mount?.ride.feat === 'smash') smash();
    if (me.moving && !me.swing && !bodied?.rolling()) me.dir = Math.atan2(my, mx);
    if (me.moving || me.dash) lair?.noise(me.dash || controls.running ? 'run' : 'walk', feetOf(me));
    for (const n of nodes) push(n.taken ? null : n, 27);
    push({ x: fireX, y: fireY }, 26);

    if (plan.meet && !(gave && mine(plan.meet.duel.id))) push({ x: meetX, y: meetY }, 28);
    for (const d of trip.doors) {
      const [x, y] = d.at;
      push({ x, y: y - 34 }, 46);
      if (!lit.has(d.id) && Math.hypot(me.x - x, me.y - y) < 130) {
        lit.add(d.id);
        tell({ type: 'field/light', door: d.id });
      }
    }
    if (master) push({ x: masterAt.x, y: masterAt.y + 8 }, 16);
    if (plan.work?.kind === 'vein') push({ x: plan.work.look[0]!, y: plan.work.look[1]! - 16 }, 30);
    for (const s of secrets) {
      if (s.def.art === 'wall' || s.def.art === 'burrow') push({ x: s.x, y: s.y - 20 }, 34);
      if (!s.seen && dist(s, me) < 130) {
        s.seen = true;
        tell({ type: 'field/spot', secret: s.def.id });
      }
    }
    for (const b of bundles) {
      if (b.taken || dist(b, feetOf(me)) > 40) continue;
      if (!tell({ type: 'field/bundle', no: b.no })) continue;
      b.taken = true;
      cue('good');
      say(label('bundleGot'), b.x, b.y - 112, 20, '#d9480f');
      gainAll(b.items, b.x, b.y - 14);
    }
    if (nearRoad() && !road!.asked) meetRoad();
    followMe(dt);
    leave();
  }

  // ── 숲의 주인(M9-98) ────────────────────────────────

  /** 곁에 필드의 쓸거리가 있으면 들어가기 단추는 그것이 먼저다 */
  const nearSpot = () =>
    (nearFire() && (hp < maxHp || care.hurt)) ||
    !!(nearMeet() || nearDoor() || nearRoad() || nearMaster() || nearSecret()) ||
    !!(nearWork() || nearWay() || nearHole());
  /** 산삼을 졌으면 공격 단추는 내려놓기다. 칠 것이 앞에 있으면 그것부터 친다 */
  const drops = () => !!lair && lair.load() > 0 && !nearestTarget();
  /** 마우스가 가리키는 쪽 */
  function aimDir(): number | null {
    const at = controls.cursor;
    if (!at) return null;
    return Math.atan2(at.y / cam.z + cam.y - me.y - FEET, at.x / cam.z + cam.x - me.x);
  }
  /** 숲의 주인의 판을 한 걸음 돌린다. 껴안고 날고 뽑고 타는 동안은 거기서 나를 움직인다 */
  function inLair(dt: number, cmd: DuelInput): boolean {
    const was = lair!.busy();
    const mine = (was || !nearSpot()) && !leap;
    let { moveX: mx, moveY: my } = cmd;
    if (Math.hypot(mx, my) > 0.15) {
      if (was) path = [];
    } else if (lair!.riding() && path.length > 0) ({ x: mx, y: my } = follow());
    const at = { ...feetOf(me), dir: me.dir, moving: me.moving };
    if (me.dash || leap) lair!.world.safe = Math.max(lair!.world.safe, 0.08);
    const herder = pet && !isDown(pet) && !riding(pet) ? petAt : null;
    lair!.tick(
      dt,
      now,
      at,
      {
        mx,
        my,
        keys: !controls.touch,
        run: controls.running,
        use: mine && controls.useHeld,
        tapUse: mine && cmd.eat === true,
        roll: was && cmd.dash,
        attack: was && cmd.attackPressed,
        held: was && cmd.attackHeld,
        stone: false,
        aim: aimDir(),
      },
      herder,
    );
    const busy = lair!.busy();
    // 처음 안내가 멧돼지를 가리지 않게 걷는다
    if (busy || lair!.near(me)) hintUntil = Math.min(hintUntil, now + 300);
    const hugging = lair!.world.move.mode === 'hug';
    controls.strides = !hugging && !lair!.riding();
    controls.only = lair!.riding() ? ['eat'] : null;
    if (!was && !busy) return false;
    if (!was) {
      up = false;
      path = [];
    }
    if (bodied?.rolling()) bodied.stop();
    Object.assign(me, { x: at.x, y: at.y - FEET, dir: at.dir, moving: at.moving });
    me.swing = null;
    me.dash = null;
    aimAt = null;
    followMe(dt);
    if (!lair!.aloft()) leave();
    return true;
  }

  // ── 타는 맛(M9-05 ③) ────────────────────────────────

  /** 걷거나 달리는 빠르기. 타고 있으면 절반만 더 빨라진다 */
  function pace(): number {
    if (!controls.running) return speed.walk;
    return up ? (speed.walk + speed.run) / 2 : speed.run;
  }

  function rideSpeed(): number {
    if (!up || !mount) return 1;
    const { speed: fast, feat } = mount.ride;
    const wet = feat === 'swim' && groundAt(map, me.x, me.y + FEET) === 'sea';
    return fast * (wet ? SWIM : 1);
  }
  /** 타고 내린다. 물이나 비탈 위에서는 내리지 않는다 */
  function hopOn() {
    if (leap) return;
    if (up) {
      const f = feetOf(me);
      if (!canStand((bodied?.land() ?? walkable).def, f.x, f.y, FOOT_R))
        return say(label('noLand'), me.x, me.y - 44, 15, '#5c5c5c');
    }
    bodied?.stop();
    me.dash = null;
    up = !up;
    path = [];
    aimAt = null;
    cue('dash');
    say(label(up ? 'rideOn' : 'rideOff'), me.x, me.y - 44, 16);
  }
  /** 뛰어넘어 내려설 땅을 찾는다. 막힌 것이 있으면 그 너머까지 본다 */
  function jump(a: number, hop: number): boolean {
    const from = feetOf(me);
    for (let d = LEAP.near * hop; d <= LEAP.far * hop; d += 6) {
      const to = { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d };
      if (!canStand(walkable.def, to.x, to.y, FOOT_R)) continue;
      leap = { from: { x: me.x, y: me.y }, to: { x: to.x, y: to.y - FEET }, at: now };
      return true;
    }
    return false;
  }
  const leapK = () => (leap ? Math.min(1, (now - leap.at) / LEAP.ms) : 0);
  function flyOver() {
    const k = leapK();
    const { from, to } = leap!;
    me.x = from.x + (to.x - from.x) * k;
    me.y = from.y + (to.y - from.y) * k;
    if (k >= 1) leap = null;
  }
  /** 숯돼지: 달리다 부딪힌 바위가 부서진다. 그 자리는 이번 나들이 동안 길이 된다 */
  function smash() {
    const f = feetOf(me);
    let any = false;
    for (const p of map.props) {
      if (p.kind !== 'rock' || broken.has(p) || Math.hypot(p.x - f.x, p.y - f.y) > 24) continue;
      broken.add(p);
      shards.push({ x: p.x, y: p.y, at: now });
      any = true;
    }
    if (!any) return;
    cue('crack');
    regrow();
  }
  /** 불새와 용: 구르면 곁의 적이 달아난다 */
  function scareAll() {
    shards.push({ x: me.x, y: me.y + FEET, at: now });
    for (const f of foes) {
      if (f.mode === 'gone' || f.door || f.road || f.def.tint || dist(f, me) > SCARE_R) continue;
      f.mode = 'flee';
      f.until = now + FLEE_MS;
    }
  }

  function push(p: Point | null, r: number) {
    if (!p || leap || bodied?.rolling()) return;
    const d = dist(me, p);
    if (d >= r) return;
    const a = d > 0.01 ? Math.atan2(me.y - p.y, me.x - p.x) : Math.PI / 2;
    step(land(), me, Math.cos(a) * (r - d), Math.sin(a) * (r - d));
  }

  function stepStones(dt: number) {
    stones = stones.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const hit = foes.find((f) => f.mode !== 'gone' && dist(f, s) < f.def.radius + 6);
      if (hit) {
        // 멀리서 맞히면 한 마리만 불러낼 수 있다
        if (!['chase', 'flee', 'cower'].includes(hit.mode)) notice(hit);
        say(label('lured'), hit.x, hit.y - 44, 15, '#c92a2a');
        return false;
      }
      if (now >= s.until && s.bait) lair?.stone(feetOf(s));
      return now < s.until;
    });
  }

  // ── 갱신 ────────────────────────────────────────────

  function moveCamera(dt: number) {
    const to = !fight && lair ? lair.look(view) : null;
    if (to) easeUntil = now + 700;
    const z = to?.z ?? 1;
    const w = view.width / z;
    const h = view.height / z;
    const tall = h > w;
    let x: number;
    let y: number;
    if (fight) {
      ({ x, y } = arenaCorner(fight.origin, view));
    } else {
      x = (to?.x ?? me.x) - w / 2;
      y = to ? to.y - h / 2 : me.y - h * (tall ? 0.45 : 0.52);
      const clamp = (v: number, lo: number, hi: number) =>
        lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v));
      x = clamp(x, -20, map.width + 20 - w);
      y = clamp(y, -56, map.height + (tall ? 150 : 40) - h);
    }
    const rate = fight ? 7 : (to?.speed ?? (now < easeUntil ? 5.5 : 9));
    const k = cam.ready ? 1 - Math.exp(-dt * rate) : 1;
    // 배율이 바뀌어도 화면 가운데를 기준으로 움직인다
    const [ox, oy] = [cam.x + view.width / 2 / cam.z, cam.y + view.height / 2 / cam.z];
    cam.z += (z - cam.z) * k;
    if (Math.abs(z - cam.z) < 0.003) cam.z = z;
    cam.x = ox + (x + w / 2 - ox) * k - view.width / 2 / cam.z;
    cam.y = oy + (y + h / 2 - oy) * k - view.height / 2 / cam.z;
    cam.ready = true;
  }

  /** 인정 장면. 꾹 누르면 넘어간다(앞에서 누르고 있던 손은 치지 않는다) */
  function watch(n: Nod, dtMs: number, input: InputFrame) {
    const age = now - n.at;
    for (const { at, sound, tone } of NOD.cues.slice(n.cued))
      if (age >= at) {
        cue(sound, tone);
        n.cued += 1;
      }
    const down = input.isDown;
    n.held = down && n.fresh ? n.held + dtMs : 0;
    n.fresh ||= !down;
    controls.read(input, extras(), now);
    controls.take();
    if (age < NOD.ms && n.held < NOD_SKIP_MS) return;
    nod = null;
    calmUntil = now + CALM_MS;
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    if (left) return;
    const dt = dtMs / 1000;
    controls.place(view.width, view.height);
    notes = notes.filter((n) => now - n.at < NOTE_MS);
    flies = flies.filter((f) => now - f.at < FLY_MS);
    if (closing && now - closing.at > RING_OUT_MS) closing = null;
    if (now >= listenAt) listen();
    if (nod && now >= nod.at) return watch(nod, dtMs, input);
    if (lair?.gating()) return passGate(input);
    if (fight) {
      stepFight(dtMs, input);
      if (fight)
        for (const f of foes)
          if (f !== fight.foe && f.mode === 'back') stepBack(f, dt, fight.origin);
      moveCamera(dt);
      return;
    }
    stepBlast();
    if (opened && !blast) {
      const d = opened;
      opened = null;
      return burst(d);
    }
    if (roadFight && !blast) {
      roadFight = false;
      return roadBurst();
    }
    controls.read(input, extras(), now);
    // 세게 부딪힌 순간에는 모두 잠깐 멎는다. 누른 것은 남는다
    if (lair?.still(now)) return moveCamera(dt);
    if (controls.tap)
      onTap({ x: controls.tap.x / cam.z + cam.x, y: controls.tap.y / cam.z + cam.y });
    if (now - careAt > 600) lookAfter();
    if (controls.takeMend()) mend();
    walk(dtMs, controls.take());
    if (!fight && !left) stepFelled();
    if (!fight && !left) {
      stepStones(dt);
      for (const f of foes) {
        if (blast?.foe !== f) stepFoe(f, dt);
        if (fight) break;
      }
    }
    moveCamera(dt);
  }

  /** 싸움이 벌어진 동안 비켜서는 적: 싸움터를 벗어나면 멈춰 구경한다 */
  function stepBack(f: Foe, dt: number, o: Point) {
    f.moving = inArena(o, f, 34);
    if (!f.moving) return;
    const cx = o.x + (ARENA.left + ARENA.right) / 2;
    const cy = o.y + (ARENA.top + ARENA.bottom) / 2;
    const a = Math.atan2(f.y - cy, f.x - cx);
    step(bare, f, Math.cos(a) * 150 * dt, Math.sin(a) * 150 * dt);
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
  function paintGround(g: Ctx, rect: { x: number; y: number; w: number; h: number }) {
    const k = g.getTransform().a;
    const fits =
      ground &&
      ground.k === k &&
      rect.x >= ground.x &&
      rect.y >= ground.y &&
      rect.x + rect.w <= ground.x + ground.w &&
      rect.y + rect.h <= ground.y + ground.h;
    if (!fits) {
      const canvas = ground?.canvas ?? document.createElement('canvas');
      const area = {
        x: Math.floor(rect.x - GROUND_PAD),
        y: Math.floor(rect.y - GROUND_PAD),
        w: Math.ceil(rect.w + GROUND_PAD * 2),
        h: Math.ceil(rect.h + GROUND_PAD * 2),
      };
      canvas.width = Math.ceil(area.w * k);
      canvas.height = Math.ceil(area.h * k);
      const c = canvas.getContext('2d')!;
      c.setTransform(k, 0, 0, k, -area.x * k, -area.y * k);
      drawGround(c, map, plan.season, area);
      ground = { canvas, ...area, k };
    }
    const { canvas, x, y } = ground!;
    // 화소에 맞춰 그대로 붙인다. 소수점 자리에 늘려 붙이면 느린 폰에서 세 배 느리다
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(canvas, Math.round((x - rect.x) * k), Math.round((y - rect.y) * k));
    g.restore();
  }

  /** 숲의 주인이 있는 숲은 땅 전체를 한 번 구워 두고, 발자국과 쓰러진 대나무를 그 위에 새긴다 */
  let whole: { canvas: HTMLCanvasElement; g: Ctx; k: number; x: number; w: number } | null = null;
  const WHOLE = { y: -76, h: map.height + 250 };
  function paintWhole(g: Ctx, rect: { x: number; y: number; w: number; h: number }, base: number) {
    const k = Math.min(2, base);
    const x = Math.min(-40, Math.floor((map.width - view.width) / 2) - 40);
    if (whole?.k !== k || whole.x !== x) {
      const canvas = whole?.canvas ?? document.createElement('canvas');
      const w = map.width - x * 2;
      canvas.width = Math.ceil(w * k);
      canvas.height = Math.ceil(WHOLE.h * k);
      const c = canvas.getContext('2d')!;
      c.setTransform(k, 0, 0, k, -x * k, -WHOLE.y * k);
      drawGround(c, map, plan.season, { x, y: WHOLE.y, w, h: WHOLE.h });
      lair!.bake(c);
      whole = { canvas, g: c, k, x, w };
    }
    const { canvas, w } = whole;
    if (cam.z === 1 && k === base) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(canvas, Math.round((x - rect.x) * k), Math.round((WHOLE.y - rect.y) * k));
      g.restore();
      return;
    }
    // 당기고 미는 동안에는 보이는 데만 잘라 붙인다
    const sx = Math.max(x, rect.x - 20);
    const sy = Math.max(WHOLE.y, rect.y - 20);
    const sw = Math.min(x + w, rect.x + rect.w + 20) - sx;
    const sh = Math.min(WHOLE.y + WHOLE.h, rect.y + rect.h + 20) - sy;
    g.drawImage(canvas, (sx - x) * k, (sy - WHOLE.y) * k, sw * k, sh * k, sx, sy, sw, sh);
  }

  function paintProp(g: Ctx, p: FieldTrip['field']['props'][number]) {
    const near = fight ? null : me;
    if (p.kind !== 'bamboo') {
      drawProp(g, p, plan.season, now, 1.4);
      return;
    }
    const dx = near ? p.x - near.x : 99;
    const dy = near ? p.y - near.y - FEET : 99;
    const d = Math.hypot(dx, dy * 1.5);
    const bend = d < 34 ? (Math.sign(dx) || 1) * (34 - d) * 0.5 : 0;
    // 나를 가리는 대나무는 비쳐 보인다
    const hides = Math.abs(dx) < 24 && dy > -6 && dy < 72;
    const boar = fight ? null : lair?.at();
    const veils = boar && Math.abs(p.x - boar.x) < 28 && p.y > boar.y - 4 && p.y < boar.y + 72;
    if (hides || veils) g.globalAlpha *= 0.5;
    drawBamboo(g, p.x, p.y, now, bend);
  }

  /** 용의 입에서 적까지 뻗는 네 빛깔 숨결 */
  function drawBreath(g: Ctx, x: number, y: number, { foe, at }: { foe: Foe; at: number }) {
    const k = Math.min(1, (now - at) / (BREATH_MS * 0.4));
    const [dx, dy] = [(foe.x - x) * k, (foe.y - y) * k];
    const side = Math.atan2(dy, dx) + Math.PI / 2;
    // 빛깔을 번갈아 얹어 넷이 다 보이게 한다
    for (let n = 0; n < 40; n++) {
      const c = n % BREATH_COLORS.length;
      const t = (n + 1) / 40;
      const wave = Math.sin(now / 70 + n * 0.25 + c * 1.6) * (4 + t * 20);
      g.globalAlpha = 0.85 - t * 0.3;
      g.fillStyle = BREATH_COLORS[c]!;
      g.beginPath();
      g.arc(
        x + dx * t + Math.cos(side) * wave,
        y + dy * t + Math.sin(side) * wave,
        3 + t * 9,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function paintFoe(g: Ctx, f: Foe) {
    const r = f.def.radius;
    if (f.def.tint) drawGlow(g, f.x, f.y, r * 2.1, f.def.tint, now);
    const hop = f.moving
      ? Math.abs(Math.sin(now / (f.mode === 'chase' || f.mode === 'flee' ? 75 : 130) + f.key)) * 5
      : 0;
    shadow(g, f.x, f.y + r * 0.8, r);
    if (f.mode === 'flung') {
      const q = 1 - (f.until - now) / FLUNG.ms;
      g.save();
      g.translate(f.x, f.y - Math.sin(q * Math.PI) * 34);
      g.rotate(q * Math.PI * 4);
      foeAt(g, f.def, 0, 0, r * 2.3);
      g.restore();
      return;
    }
    g.save();
    // 얼음에 자빠져 발을 구른다
    const down = now < f.slipped;
    const shake = f.mode === 'cower' ? Math.sin(now / 28) * 1.6 : 0;
    g.translate(f.x + shake, f.y - hop - (f.mode === 'notice' ? 5 : 0));
    g.scale(f.face > 0 ? -1 : 1, 1);
    if (down) g.rotate(1.25 + Math.sin(now / 60) * 0.12);
    const step = f.moving ? Math.sin(now / (f.mode === 'chase' ? 75 : 130) + f.key) : 0;
    foeAt(g, f.def, 0, r * 0.12, r * 2.3, { step, raise: f.mode === 'chase' ? 0.8 : 0 });
    g.restore();
    const top = f.y - r - 18;
    if (f.def.tint && f.mode === 'roam') textAt(g, f.def.name, f.x, top, 14, '#5b3d8a');
    if (fight) emojiAt(g, '👀', f.x, top, 14);
    else if (down) emojiAt(g, '💫', f.x, top, 17);
    else if (f.mode === 'notice') textAt(g, '❗', f.x, top - 4, 24, '#c92a2a');
    else if (f.mode === 'chase') emojiAt(g, '💢', f.x + r, top + 8, 16);
    else if (f.mode === 'flee') emojiAt(g, '💦', f.x - f.face * r, top + 8, 17);
    else if (f.mode === 'cower') emojiAt(g, '😨', f.x, top, 17);
  }

  /** 만난 동물: 머리 위에 하트와 좋아하는 것 */
  function paintMeet(g: Ctx, m: MeetInfo) {
    drawPet(g, m.duel.emoji, meetX, meetY, now, { face: me.x - meetX, size: 32, moving: gave });
    const top = meetY - 34;
    drawHearts(g, meetX, top, m.bond + (gave ? 1 : 0), m.need);
    if (gave) return;
    const w = m.likes.length * 22 + 16;
    g.fillStyle = 'rgba(255,253,246,0.95)';
    g.strokeStyle = '#8d6b45';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(meetX - w / 2, top - 42, w, 30, 13);
    g.fill();
    g.stroke();
    m.likes.forEach((e, i) =>
      emojiAt(g, e, meetX + (i - (m.likes.length - 1) / 2) * 22, top - 26, 17),
    );
  }

  const lift = () => Math.sin(leapK() * Math.PI) * LEAP.high;
  function paintMe(g: Ctx) {
    g.save();
    if (up && !fight)
      g.translate(0, -17 - (me.moving && !leap ? Math.abs(Math.sin(now / 85)) * 5 : 0) - lift());
    if (silver && !bodied) drawTails(g, me.x, me.y, me.dir, now);
    drawHero(g, {
      me: up || bodied ? { ...me, dash: null } : me,
      t: now,
      now,
      cfg,
      weapon,
      glow: fighter.glow ?? (silver ? SILVER : null),
      blade: fighter.blade,
      shield: fighter.shield,
      path: fighter.path?.def.kind ?? null,
      ...(bodied && !up && { wear: (figure: () => void) => bodied.wear(g, figure, now) }),
    });
    g.restore();
  }

  /** 매달리고 날고 타는 동안은 숲의 주인 쪽 그림으로, 아니면 여느 나와 등에 진 산삼 */
  function paintSelf(g: Ctx) {
    if (lair?.busy()) return lair.drawMe(g);
    const packed = lair && lair.load() > 0 ? lair : null;
    if (packed?.isBehind()) packed.drawPack(g);
    paintMe(g);
    if (packed && !packed.isBehind()) packed.drawPack(g);
  }

  /** 싸움터가 그어진 정도 */
  const ringK = () =>
    fight
      ? Math.min(1, (now - fight.at) / RING_MS)
      : closing
        ? 1 - Math.min(1, (now - closing.at) / RING_OUT_MS)
        : 0;

  function render(g: Ctx, stage: StageView) {
    view = stage;
    if (nod && now >= nod.at) {
      const { at, held } = nod;
      drawNod(g, now - at, isCalm(), label('nod'), label('skip'), held / NOD_SKIP_MS, stage);
      return;
    }
    if (lair?.gating()) return lair.paintGate(g, stage, !controls.touch);
    if (!cam.ready) moveCamera(0);
    const rect = { x: cam.x, y: cam.y, w: stage.width / cam.z, h: stage.height / cam.z };
    const base = g.getTransform().a;
    g.save();
    if (lair) {
      const quake = isCalm() ? 0 : lair.shake(now);
      g.fillStyle = '#6c8a4a';
      g.fillRect(0, 0, stage.width, stage.height);
      g.translate(Math.sin(now * 0.9) * quake, Math.cos(now * 1.1) * quake);
      lair.view(stage, {
        x: cam.x + rect.w / 2,
        y: cam.y + rect.h / 2,
        z: cam.z,
      });
      lair.trail(whole?.g ?? null);
    }
    g.scale(cam.z, cam.z);
    g.translate(-cam.x, -cam.y);
    if (lair) paintWhole(g, rect, base);
    else paintGround(g, rect);
    drawWaves(g, map, rect, now);
    const k = ringK();
    const ring = fight ?? closing;
    if (ring) drawRing(g, rect, ring.origin, ring.from, k);

    if (!fight) bodied?.under(g);
    if (silver && !fight && !up) silver.walk(me.x, me.y, now);
    silver?.draw(g, now);
    // 넘길 나무 앞에 서면 쓰러질 자리가 보인다
    const tree = fight ? null : ripe();
    if (tree) {
      const f = feetOf(me);
      drawFellAim(g, tree, Math.atan2(tree.y - f.y, tree.x - f.x), isCalm() ? 0 : now);
    }
    const seen = (x: number, y: number) =>
      x > rect.x - 40 && x < rect.x + rect.w + 40 && y > rect.y - 20 && y < rect.y + rect.h + 90;
    const near = (p: Point, tall = 160) =>
      p.x > rect.x - 80 &&
      p.x < rect.x + rect.w + 80 &&
      p.y > rect.y - 30 &&
      p.y < rect.y + rect.h + tall;
    if (trip.hole && seen(...trip.hole.at)) drawHole(g, ...trip.hole.at, now, holeOpen());
    // 발끝이 아래에 있는 것을 나중에 그린다
    const items: { y: number; x: number; draw(): void; lean?: boolean }[] = [];
    for (const [i, p] of map.props.entries())
      if (seen(p.x, p.y) && !broken.has(p) && !lair?.fx.felled.has(i))
        items.push({ x: p.x, y: p.y, lean: p.kind !== 'flower', draw: () => paintProp(g, p) });
    for (const t of felled)
      if (near(t.tree, 220))
        items.push({
          x: t.tree.x,
          y: t.landed ? t.tree.y - 60 : t.tree.y,
          lean: true,
          draw: () => drawFelled(g, t, plan.season, now, isCalm()),
        });
    for (const { x, y, lean, paint } of lair?.items(g, near, fight !== null) ?? [])
      items.push({ x, y, draw: paint, ...(lean && { lean }) });
    for (const n of nodes)
      if (!n.taken && seen(n.x, n.y)) {
        const shake = now - n.shakeAt < 260 ? Math.sin((now - n.shakeAt) / 22) : 0;
        const item = plan.items[n.plan.itemId]?.emoji ?? '';
        const glow = plan.glows[n.plan.itemId] ?? (n.plan.rare && '#ffd43b');
        items.push({
          x: n.x,
          y: n.y + 12,
          lean: true,
          draw: () => {
            if (glow) drawGlow(g, n.x, n.y - 4, 28, glow, now);
            drawNode(g, n.plan.art, n.x, n.y, shake, item);
          },
        });
      }
    for (const b of bundles)
      if (!b.taken && seen(b.x, b.y))
        items.push({ x: b.x, y: b.y + 8, draw: () => drawBundle(g, b.x, b.y, now) });
    items.push({
      x: fireX,
      y: fireY + 8,
      lean: true,
      draw: () => drawFire(g, fireX, fireY, now, fireLit),
    });
    map.exits.forEach((e, i) => {
      const [ex, ey] = e.at;
      // 옆으로 난 길은 길 위쪽에, 위아래로 난 길은 길 오른쪽에 팻말을 세운다
      const side = ex < EDGE * 2 || ex > map.width - EDGE * 2;
      const x = side ? (ex > map.width / 2 ? ex - 46 : ex + 46) : ex + 62;
      const y = side ? ey - 36 : ey > map.height / 2 ? map.height - 40 : 118;
      items.push({ x, y, draw: () => drawSignpost(g, x, y, plan.signs[i]!) });
    });
    for (const d of trip.doors)
      if (seen(d.at[0], d.at[1]))
        items.push({
          x: d.at[0],
          y: d.at[1],
          draw: () =>
            drawDoor(g, d.at[0], d.at[1], now, {
              open: shut.get(d.id) === null && fight?.foe.door?.id !== d.id && !sealed(d),
              lit: lit.has(d.id),
              elite: d.elite,
              hunt: d.hunt,
              emoji: enemyOf(d.foeId).emoji,
            }),
        });
    for (const s of secrets) {
      const [x, y] = s.look;
      if (!seen(x, y)) continue;
      const key = s.open ? null : (plan.keys[s.def.id] ?? null);
      items.push({
        x,
        y,
        lean: true,
        draw: () =>
          drawSecret(g, s.def.art, x, y, now, { open: s.open, full: s.fullOn === null, key }),
      });
    }
    const { work, meet } = plan;
    if (work && seen(work.look[0]!, work.look[1]!))
      items.push({
        x: work.look[0]!,
        y: work.look[1]!,
        lean: true,
        draw: () => drawWork(g, work.kind, work.look[0]!, work.look[1]!, now),
      });
    const { way } = plan;
    if (way && seen(way.look[0], way.look[1]))
      items.push({
        x: way.look[0],
        y: way.look[1],
        lean: true,
        draw: () => drawWay(g, way.id, way.look[0], way.look[1], now),
      });
    if (master && seen(masterAt.x, masterAt.y)) {
      const { look, arm } = master;
      items.push({
        x: masterAt.x,
        y: masterAt.y + 14,
        draw: () => drawMaster(g, look, arm, masterAt.x, masterAt.y, me.x, now),
      });
    }
    if (meet && !(gave && mine(meet.duel.id)) && seen(meetX, meetY))
      items.push({ x: meetX, y: meetY + 12, lean: true, draw: () => paintMeet(g, meet) });
    if (road && !(road.done && road.id !== 'bridge') && !fight?.foe.road && seen(road.x, road.y))
      items.push({
        x: road.x,
        y: road.id === 'bridge' ? road.y - 40 : road.y + 14,
        lean: true,
        draw: () => drawRoad(g, road.id, road.x, road.y, now, road.done),
      });
    for (const f of foes)
      if (f.mode !== 'gone' && f !== fight?.foe && seen(f.x, f.y))
        items.push({ x: f.x, y: f.y + f.def.radius * 0.8, draw: () => paintFoe(g, f) });
    const starting = fight !== null && now - fight.at < RING_MS;
    const flying = !fight && lair?.world.move.mode === 'air';
    if (!fight && !flying) items.push({ x: me.x, y: me.y + FEET, draw: () => paintSelf(g) });
    for (const [friend, at] of [
      [pet, petAt],
      [buddy, buddyAt],
    ] as const)
      if (!fight && friend && !isDown(friend))
        items.push({
          x: at.x,
          // 등에 탔으면 바로 뒤(아래)에 그린다
          y: riding(friend) ? me.y + FEET - 0.1 : at.y + 9,
          draw: () =>
            drawPet(g, friend.emoji, at.x, at.y, now, {
              ...friend,
              ...at,
              whole: true,
              size: riding(friend) ? 46 : 22,
              ...(riding(friend) && leap && { lift: lift() }),
            }),
        });
    if (!fight)
      for (const { look, at } of tail.filter((t) => !isDown(t.look)))
        items.push({
          x: at.x,
          y: at.y + 9,
          draw: () => drawPet(g, look.emoji, at.x, at.y, now, { ...look, ...at, whole: true }),
        });
    const { dragon } = trip;
    if (!fight) {
      const fallen = [pet, buddy, ...tail.map((t) => t.look), trip.dragon].filter(
        (p) => p !== null && isDown(p),
      );
      for (const [i, p] of fallen.entries()) items.push(carried(g, p!, i));
    }
    if (!fight && dragon && !isDown(dragon) && !(up && dragon.id === mount?.id))
      items.push({
        x: skyAt.x,
        y: skyAt.y + 60,
        draw: () => {
          const face = blast ? blast.foe.x - skyAt.x : skyAt.face;
          drawPet(g, dragon.emoji, skyAt.x, skyAt.y, now, {
            ...dragon,
            whole: true,
            face,
            size: 34,
            lift: 44 + Math.sin(now / 380) * 5,
          });
          if (blast) drawBreath(g, skyAt.x + Math.sign(face) * 16, skyAt.y - 48, blast);
        },
      });
    if (guest && now - guest.at < GUEST_MS) {
      const { pet: p, x, y, at } = guest;
      const run = Math.max(0, now - at - GUEST_MS / 2) / 1000;
      const gx = x + run * 190;
      items.push({
        x: gx,
        y: y + 9,
        draw: () => drawPet(g, p.emoji, gx, y, now, { ...p, face: 1, moving: true, size: 30 }),
      });
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      // 싸움터 안(과 바로 아래)에 선 나무는 비켜서 거의 안 보인다
      const o = ring?.origin;
      const inside =
        o &&
        it.lean &&
        it.x > o.x + ARENA.left - 14 &&
        it.x < o.x + ARENA.right + 14 &&
        it.y > o.y + ARENA.top - 6 &&
        it.y < o.y + ARENA.bottom + 74;
      g.globalAlpha = inside ? 1 - 0.97 * k : 1;
      it.draw();
    }
    g.globalAlpha = 1;
    if (tree && felled.length === 0) {
      textAt(g, label('fell.tip'), tree.x, tree.y - 74, 15, '#8a4b14');
    }
    if (lair && !fight) lair.drawAim(g);
    if (flying) paintSelf(g);
    if (!fight) bodied?.over(g, now);
    if (boomAt) {
      const q = (now - boomAt.at) / 600;
      if (q > 1) boomAt = null;
      else drawBoom(g, boomAt.x, boomAt.y - 20, q, boomAt.bomb);
    }
    for (const s of shards) {
      const q = (now - s.at) / 600;
      if (q < 1) drawBoom(g, s.x, s.y - 8, q, false);
    }
    for (const s of stones) {
      shadow(g, s.x, s.y + 12, 5);
      emojiAt(g, cfg.throw.emoji, s.x, s.y, 15);
    }
    if (fight) {
      g.save();
      g.translate(fight.origin.x, fight.origin.y);
      fight.scene.paintFight(g);
      g.restore();
    }
    for (const f of flies) {
      const q = (now - f.at) / FLY_MS;
      if (q < 0) continue;
      // 튀어 올랐다가 나에게 날아온다
      const pull = Math.max(0, (q - 0.45) / 0.55) ** 2;
      const x = f.x + f.vx * Math.min(q, 0.45) * 2;
      const y = f.y - Math.sin(Math.min(1, q / 0.45) * Math.PI) * 38;
      emojiAt(g, f.emoji, x + (me.x - x) * pull, y + (me.y - y) * pull, 22 - pull * 8);
    }
    for (const n of notes) {
      const q = (now - n.at) / NOTE_MS;
      g.globalAlpha = Math.min(1, 2 - q * 2);
      textAt(g, n.text, n.x, n.y - q * 24, n.size, n.color);
    }
    g.globalAlpha = 1;
    if (lair && !fight) lair.drawBits(g, rect);
    g.restore();
    paintAir(g, stage, map, {
      cam,
      now,
      me,
      fire: fireLit ? { x: fireX, y: fireY } : null,
      ring: k,
      sky: plan.trip.sky?.id,
      deep: plan.trip.hole?.kind === 'down',
    });
    paintDusk(g, stage);
    if (lair && !fight) lair.over(g, stage);

    g.fillStyle = 'rgba(28,40,20,0.5)';
    g.beginPath();
    g.roundRect(4, 7, 350, fight && !starting ? 54 : 30, 12);
    g.fill();
    if (fight && !starting) {
      fight.scene.paintHud(g, stage);
      fight.guide?.draw(g, stage, fight.scene.state, now);
    } else paintHud(g, stage);
  }

  /** 저녁이 될수록 어두워진다. 들어설 때는 어둠에서 밝아진다 */
  function paintDusk(g: Ctx, { width: w, height: h }: StageView) {
    const late = Math.max(0, 1 - minutesLeft / DUSK_MIN);
    if (late > 0) {
      const warm = Math.min(1, late * 2) * (1 - late);
      g.fillStyle = `rgba(255,140,50,${(warm * 0.36).toFixed(3)})`;
      g.fillRect(0, 0, w, h);
      g.fillStyle = `rgba(24,28,74,${(late * late * 0.42).toFixed(3)})`;
      g.fillRect(0, 0, w, h);
    }
    if (plan.fade && now < FADE_MS) {
      g.fillStyle = `rgba(16,24,14,${(1 - now / FADE_MS).toFixed(3)})`;
      g.fillRect(0, 0, w, h);
    }
    if (now < NAME_MS && !fight) {
      g.globalAlpha = Math.min(1, (NAME_MS - now) / 500);
      textAt(g, plan.name, w / 2, h * 0.3, 32, '#2f5d34');
      g.globalAlpha = 1;
    }
  }

  /** 화면 밖의 보따리가 어느 쪽인지 가장자리에 알린다 */
  function paintBundleWay(g: Ctx, stage: StageView) {
    const b = bundles.find((v) => !v.taken);
    if (!b) return;
    const [x, y] = [(b.x - cam.x) * cam.z, (b.y - cam.y) * cam.z];
    if (x > 10 && x < stage.width - 10 && y > 60 && y < stage.height - 10) return;
    const ex = Math.max(26, Math.min(stage.width - 26, x));
    const ey = Math.max(92, Math.min(stage.height - (controls.touch ? 190 : 40), y));
    disc(g, ex, ey, 19, 'rgba(255,250,235,0.92)');
    emojiAt(g, '🎒', ex, ey, 20);
    g.save();
    g.translate(ex, ey);
    g.rotate(Math.atan2(y - ey, x - ex));
    g.fillStyle = '#d9480f';
    g.beginPath();
    g.moveTo(31, 0);
    g.lineTo(21, -7);
    g.lineTo(21, 7);
    g.fill();
    g.restore();
  }

  function paintHud(g: Ctx, stage: StageView) {
    paintBundleWay(g, stage);
    bar(g, 14, `${weapon.emoji} ${label('me')}`, hp, maxHp, '#2f9e6e');
    let x = 24;
    // 마지막에 얻은 것부터 화면에 들어가는 만큼
    for (const [id, qty] of [...bag].reverse().slice(0, 7)) {
      emojiAt(g, plan.items[id]?.emoji ?? '📦', x, 48, 17);
      textAt(g, String(qty), x + 19, 49, 14, '#3a2f22');
      x += 46;
    }
    if (now < hintUntil && beaten === 0 && !fight) {
      g.globalAlpha = Math.min(1, (hintUntil - now) / 600);
      g.fillStyle = 'rgba(30,40,20,0.62)';
      const w = Math.min(stage.width - 24, 340);
      g.beginPath();
      g.roundRect((stage.width - w) / 2, 66, w, 54, 14);
      g.fill();
      textAt(g, label('hint1'), stage.width / 2, 84, 14, '#fff', false);
      textAt(g, label('hint2'), stage.width / 2, 104, 13, '#e6edd6', false);
      g.globalAlpha = 1;
    }
    const wild = lair?.buttons(drops()) ?? {};
    if (lair?.riding()) return controls.draw(g, wild);
    const { eat, ...others } = wild;
    const ours = lair?.busy() || !nearSpot();
    controls.draw(g, {
      attack: { on: true, title: label('attack') },
      dash: {
        on: now >= me.dashReadyAt,
        title: label(up && mount?.ride.feat === 'leap' ? 'leap' : 'dash'),
      },
      throw: { on: now >= me.throwReadyAt, title: label('throw') },
      run: {
        on: controls.running,
        title: label('run'),
        ...(controls.running && { color: '#2f8f5b' }),
      },
      eat: (ours && eat) || useLook(),
      ...(trip.bombs > 0 && { bomb: { on: false, title: `${cfg.bomb.emoji}${bombs}` } }),
      ...(mount &&
        !lair?.busy() && {
          pet: {
            on: up || !isDown(mount),
            title: [pet, buddy, trip.dragon].find((p) => p?.id === mount.id)?.emoji ?? '🐾',
            sub: label(up ? 'getOff' : 'getOn'),
          },
        }),
      ...(care.next && {
        mend: { on: true, title: care.next.cure, sub: label(care.next.up ? 'mendUp' : 'mend') },
      }),
      ...others,
    });
  }

  function useLook() {
    const m = nearMeet();
    if (nearFire()) return { on: hp < maxHp || care.hurt, title: label('rest'), color: '#c0582b' };
    if (m) return { on: !!m.treat, title: label('give'), color: '#c2255c' };
    if (nearDoor()) return { on: true, title: label('knock'), color: '#8f2f2f' };
    if (nearRoad()) return { on: true, title: label('road'), color: '#7a5c2e' };
    if (nearMaster()) return { on: true, title: label('talk'), color: '#364fc7' };
    const s = nearSecret();
    if (s) return { on: canSearch(s), title: label('search'), color: '#5b6f2e' };
    const w = nearWork();
    if (w) return { on: true, title: label(`work-${w.kind}`), color: '#2b6777' };
    if (nearWay()) return { on: true, title: label('way'), color: '#2b6777' };
    const o = nearHole();
    if (o) return { on: o.kind === 'enter' || holeOpen(), title: label('hole'), color: '#5f3dc4' };
    if (canDig()) return { on: true, title: label('dig'), color: '#8a6237' };
    const title = `${foods[0]?.emoji ?? combat.food.emoji}${foods.length}`;
    return { on: foods.length > 0 && hp < maxHp, title };
  }

  return {
    update,
    render,
    currentResult: () => null,
    inspect: () => ({
      phase: fight ? 'fight' : lair?.gating() ? 'gate' : nod && now >= nod.at ? 'nod' : 'walk',
      me: fight
        ? { x: fight.scene.state.me.x + fight.origin.x, y: fight.scene.state.me.y + fight.origin.y }
        : { x: me.x, y: me.y },
      hp: fight ? fight.scene.state.me.hp : hp,
      foods: foods.length,
      beaten,
      left,
      hole: trip.hole && { x: trip.hole.at[0], y: trip.hole.at[1], open: holeOpen() },
      nodes: nodes.map((n) => ({ x: n.x, y: n.y, taken: n.taken })),
      bundles: bundles.filter((b) => !b.taken).map(({ no, x, y }) => ({ no, x, y })),
      pet: pet?.id ?? null,
      up,
      body: bodied?.peek() ?? null,
      buddy: buddy?.id ?? null,
      secrets: secrets.map((s) => ({ id: s.def.id, x: s.x, y: s.y, open: s.open, seen: s.seen })),
      wanderer: master && { ...masterAt },
      path: (x: number, y: number) =>
        findPath(lair?.riding() ? lair.world.big : land(), feetOf(me), { x, y }),
      felled: felled.map((t) => ({ x: t.tree.x, y: t.tree.y, landed: t.landed })),
      way: plan.way ? { x: plan.way.at[0], y: plan.way.at[1] } : null,
      road: road && { id: road.id, x: road.x, y: road.y, done: road.done },
      foes: foes.map((f) => ({ id: f.def.id, x: f.x, y: f.y, mode: f.mode, hp: f.plan.hp })),
      origin: fight?.origin ?? null,
      cam: { x: cam.x, y: cam.y, z: cam.z },
      big: lair?.spots() ?? [],
      lair: lair?.peek() ?? null,
      stage: { width: view.width, height: view.height },
      duel: fight?.scene.inspect?.() ?? null,
    }),
  };
}

export const fieldMinigame = defineMinigame<FieldPlan, FieldResult>(
  'field.walk',
  createFieldScene,
  {
    pad: true,
  },
);
