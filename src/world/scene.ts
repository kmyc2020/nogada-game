/**
 * 마을 장면 (MV-02): 캔버스에 마을을 그리고 캐릭터를 움직인다.
 * 게임 상태는 바꾸지 않는다 — 장소에 닿으면 `onEnter`로 알리기만 한다. 걷는 데는 게임 시간이 들지 않는다.
 *
 * 조작: 왼쪽 스틱(화면 어디든 끌면 그 자리가 스틱)이나 방향키·WASD로 걷고, 오른쪽 단추(`act`)로 행동한다.
 *       글쇠는 Space 공격, Shift 달리기(짧게 누르면 구르기), Q 던지기, E·Enter 사용(들어가기·말 걸기) — 전투와 같다.
 *       땅을 누르면 걸어가고, 건물을 누르면 문 앞까지 가서 들어간다.
 */
import { PET_RANKS } from '../core/pets';
import type { GameData, Look, Place, RegionMap } from '../data';
import { isCalm } from '../gfx/comfort';
import { HERO } from '../gfx/figure';
import { createSteps, drawTails } from '../gfx/silver';
import { drawPet } from '../gfx/pet';
import { quality } from '../gfx/quality';
import { RunKey } from '../gfx/gait';
import { Stick, STICK_R } from '../gfx/stick';
import { createActs, type Body } from './acts';
import {
  drawBubble,
  drawFigure,
  drawGround,
  drawGuide,
  drawLabel,
  drawNameTag,
  drawBacked,
  drawPlace,
  drawProp,
  drawWaves,
  emoji,
  noise,
  overlaps,
  shadow,
  type Rect,
} from './art';
import {
  AFFAIR_GOAL,
  BIG_GOAL,
  CASE_GOAL,
  FOLK_GOAL,
  NOTE_GOAL,
  createHappening,
  HAPPENING_GOAL,
  opensWindow,
  type HappeningVerb,
} from './happening';
import type { WorldView } from './view';
import type { Overheard } from './gather';
import { drawDisc, drawSeaRoad, drawSky, isLit, isWild, NIGHT_HOUR, windOf } from './sky';
import {
  drawBeacon,
  drawBonfire,
  drawEgg,
  drawGuard,
  drawLamps,
  drawStele,
  drawWork,
} from './works';
import { mapOn } from '../core/calendar';
import {
  buildWalkMap,
  canStand,
  findPath,
  placeAt,
  placeNear,
  slide,
  type Point,
  type WalkMap,
} from './walk';

export type Act = 'attack' | 'dash' | 'throw' | 'use';
/** '사용'을 누르면 할 일 */
export type UseTarget =
  | { kind: 'place'; id: string }
  | { kind: 'talk' }
  | { kind: 'happening'; verb: HappeningVerb }
  | { kind: 'dig' };

/** `walkTo`에 주면 그 이웃에게 걸어가 말을 건다 */
export const neighborGoal = (id: string) => `@${id}`;

export interface WorldOptions {
  data: GameData;
  view: WorldView;
  /** 숲에 나가 있던 저장을 다시 연 것이면 마을 문에서 시작한다 */
  outside: boolean;
  /** 시작 화면의 배경: 사람들은 걸어 다니지만 조작도 이름표도 없다(M9-01) */
  scenery?: boolean;
  /** 화면 위·아래를 덮는 상태줄과 단추 높이(CSS px) */
  insets: { top: number; bottom: number };
  /** 주민이 하는 말: 소문이 없을 때의 인사, 맞았을 때의 비명 */
  words: {
    hello: readonly string[];
    ouch: readonly string[];
    folk: { quiet: string; loud: string; feet: string; swept: string };
  };
  /** 이웃(ID)이나 그 마을에서 몇째로 걷는 사람이 할 말(M9-40d). 뒤에 받는 글이라 아직이면 null이고 list에서 한다 */
  onSay?(who: string | number, list: readonly string[]): string | null;
  /** 한자리에 있는 두 이웃이 나누는 말(M9-40g). 들려줄 것이 없으면 null */
  onOverhear?(a: string, b: string): Overheard | null;
  /** 막대기나 돌에 맞은 사람이 있다 */
  onOuch?(): void;
  onEnter(placeId: string): void;
  /** 마을 문 쪽으로 계속 걸었다: 창 없이 바로 나선다(M8-08a) */
  onWalkOut(placeId: string): void;
  onTarget(target: UseTarget | null): void;
  /** 오늘의 일 한 조각을 해냈다 / 떠돌이 장수에게 말을 걸었다 */
  onHappening(part: number): void;
  onTrade(): void;
  /** 이어지는 사건의 사람에게 말을 걸었다(M9-30h) */
  onAffair(): void;
  /** 큰 날씨를 함께 준비하자는 사람에게 말을 걸었다(M9-50a) */
  onBig(): void;
  onCase(): void;
  onCall(): void;
  /** 떠내려온 병을 주웠다 / 쪽지를 지닌 채 여기를 파 본다(M9-30i) */
  onNote(): void;
  onDig(x: number, y: number): void;
  /** 부탁이 있는 이웃에게 말을 걸었다 */
  onNeighbor(id: string): void;
}

export interface WorldHandle {
  setView(view: WorldView): void;
  /** 창이나 판이 덮고 있으면 멈춘다 */
  setPaused(paused: boolean): void;
  /** 걸어가서 들어간다 */
  walkTo(placeId: string): void;
  /** 오른쪽 단추 */
  act(act: Act): void;
  /** 그 앞으로 바로 옮긴다 */
  warp(placeId: string): void;
  position(): Point & { moving: boolean; regionId: string; near: string | null };
  /** 받지 못한 조각을 다시 할 수 있게 한다 */
  retryHappening(part: number): void;
  /** 테스트용: 오늘의 일의 모습 */
  happening(): Readonly<Record<string, unknown>> | null;
  /** 테스트용: 바뀐 몸 */
  body(): Readonly<Record<string, unknown>> | null;
  destroy(): void;
}

/** 화면 짧은 쪽에 보이는 최소 폭·높이(그림 px) */
const MIN_W = 360;
const MIN_H = 400;
const TALK_MS = 5200;

interface Walker {
  /** 이웃의 ID, 이름이 없으면 몇째인지 */
  key: string | number;
  look: Look;
  path: Point[];
  i: number;
  x: number;
  y: number;
  dir: 1 | -1;
  wait: number;
  moving: boolean;
  lookX: number;
  marketDay: boolean;
  /** 이름 있는 이웃이면 그 ID */
  id: string | null;
}

interface Person extends Point {
  look: Look;
  lookX: number;
  step: number;
  back?: boolean;
  /** 구르는 각도(rad) */
  spin?: number;
  tool?: string;
}

const KEYS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};
const ACT_KEYS: Record<string, Act> = {
  Space: 'attack',
  KeyJ: 'attack',
  KeyK: 'dash',
  KeyQ: 'throw',
  KeyL: 'throw',
  Enter: 'use',
  KeyE: 'use',
};
const RUN_KEYS = ['ShiftLeft', 'ShiftRight'];
/** 이만큼 가까우면 말을 걸 수 있다 */
const TALK_REACH = 40;

/** 전설 펫을 알아보는 주민(M9-05). 그런 펫과 걸을 때 받는다 */
let aweArt: typeof import('./awe') | null = null;
let askedAwe = false;
const askAwe = () => {
  if (askedAwe) return;
  askedAwe = true;
  import('./awe').then(
    (m) => (aweArt = m),
    () => (askedAwe = false),
  );
};
/** 큰 날씨가 온 마을(M9-50a). 그 며칠에만 받는다 */
let bigArt: typeof import('./bigArt') | null = null;
let askedBig = false;
const askBig = (then: () => void) => {
  if (bigArt || askedBig) return;
  askedBig = true;
  import('./bigArt').then(
    (m) => {
      bigArt = m;
      then();
    },
    () => (askedBig = false),
  );
};
/** 명절날의 마을 꾸밈(M9-40c). 그날에만 받는다 */
let feteArt: typeof import('./fete') | null = null;
let askedFete = false;
const askFete = (then: () => void) => {
  if (feteArt || askedFete) return;
  askedFete = true;
  import('./fete').then(
    (m) => {
      feteArt = m;
      then();
    },
    () => (askedFete = false),
  );
};
/** 마을이 고른 것과 원님이 정한 것(M9-40h). 있을 때만 받는다 */
let courtArt: typeof import('./court') | null = null;
let askedCourt = false;
const askCourt = (then: () => void) => {
  if (courtArt || askedCourt) return;
  askedCourt = true;
  import('./court').then(
    (m) => {
      courtArt = m;
      then();
    },
    () => (askedCourt = false),
  );
};
/** 원님 댁과 담 위의 사람, 감나무(M9-91) */
let folkArt: typeof import('./folk') | null = null;
let askedFolk = false;
const askFolk = (then: () => void) => {
  if (folkArt || askedFolk) return;
  askedFolk = true;
  import('./folk').then(
    (m) => {
      folkArt = m;
      then();
    },
    () => (askedFolk = false),
  );
};
/** 먹고 바뀐 몸(M9-107). 바뀐 날에만 받는다 */
let bodyArt: typeof import('./bodied') | null = null;
let askedBody = false;
const askBody = () => {
  if (bodyArt || askedBody) return;
  askedBody = true;
  import('./bodied').then(
    (m) => (bodyArt = m),
    () => (askedBody = false),
  );
};
/** 이웃이 모이는 자리와 엿듣기(M9-40g) */
let gatherArt: typeof import('./gather') | null = null;
const LEGEND = PET_RANKS.indexOf('legend');

export function createWorld(host: HTMLElement, opts: WorldOptions): WorldHandle {
  const { data } = opts;
  const cfg = data.maps.walk;
  let view = opts.view;
  let def: RegionMap = mapOn(data, view, view.regionId, view.day, view.steps);
  let map: WalkMap = buildWalkMap(def, cfg.radius);
  let walkers: Walker[] = [];
  let awe: import('./awe').Awe | null = null;
  let worn: import('./bodied').TownBody | null = null;
  /** 오늘의 몸에 맞춘다. 돌아왔는데 길이 없는 데면 마을 어귀로 */
  function wearBody() {
    const id = opts.scenery ? null : view.body;
    if (id) askBody();
    if (worn?.id === (id ?? undefined) && worn?.def === def) return;
    const was = worn;
    if (was?.def === def) was.stop();
    worn =
      id && bodyArt
        ? bodyArt.createTownBody(id, { def, r: cfg.radius, me, close: !!view.folk.inn?.hole })
        : null;
    if (!was || id || was.def !== def) return;
    stop();
    const [x, y] = def.spawn;
    Object.assign(me, slide(map, me, 0, 0));
    if (!findPath(map, { x, y }, me)) Object.assign(me, { x, y });
  }
  const footing = () => worn?.land() ?? map;
  const [startX, startY] =
    (opts.outside && def.places.find((p) => p.window.type === 'field')?.at) || def.spawn;
  const silver = createSteps();
  const me = { x: startX, y: startY, lookX: 0.4, dir: 0.4, back: false, moving: false };
  /** 따라오는 동료: 내가 지나온 길을 조금 뒤에서 밟는다 */
  /** 뒤따르는 펫이 서 있는 자리. 앞에 선 순서대로 */
  const pets: { x: number; y: number; face: number; moving: boolean }[] = [];
  let trail: Point[] = [];
  let path: Point[] = [];
  let goal: string | null = null;
  let running = false;
  let near: string | null = null;
  let target: UseTarget | null = null;
  let roll: { from: number; until: number; dx: number; dy: number } | null = null;
  let rollReadyAt = 0;
  let paused = false;
  /** who는 움직이는 사람 그대로라 말풍선이 따라간다 */
  let talk: { who: Point; text: string; until: number } | null = null;
  let gossipAt = 0;
  let ouchAt = 0;
  let clock = 0;
  let gather: ReturnType<typeof import('./gather').createGather> | null = null;
  let ripple: (Point & { at: number }) | null = null;

  const canvas = document.createElement('canvas');
  canvas.className = 'world__canvas';
  host.appendChild(canvas);
  const g = canvas.getContext('2d')!;
  let scale = 1;
  let vw = MIN_W;
  let vh = MIN_H;
  let dpr = 1;
  const cam = { x: 0, y: 0, ready: false };

  function layout() {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    dpr = Math.min(2, window.devicePixelRatio || 1) * quality.scale;
    scale = Math.max(0.75, Math.min(2.2, Math.min(w / MIN_W, h / MIN_H)));
    vw = w / scale;
    vh = h / scale;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    cam.ready = false;
    draw();
  }

  function makeWalkers() {
    gather = null;
    walkers = def.walkers.map((w, n) => makeWalker(w, n, null));
    placeNeighbors();
  }
  function makeWalker(
    w: {
      look: Look;
      path: readonly (readonly [number, number])[];
      marketDay?: boolean | undefined;
    },
    n: number,
    id: string | null,
  ): Walker {
    const pts = w.path.map(([x, y]) => ({ x, y }));
    const start = n % pts.length;
    const p = pts[start]!;
    return {
      id,
      key: id ?? n,
      look: w.look,
      path: pts,
      i: start,
      x: p.x,
      y: p.y,
      dir: 1,
      wait: id ? 0 : n * 700,
      moving: false,
      lookX: 0,
      marketDay: !!w.marketDay,
    };
  }
  const onScreen = (p: Point) =>
    p.x > cam.x - 30 && p.x < cam.x + vw + 30 && p.y > cam.y - 30 && p.y < cam.y + vh + 30;
  /** 이웃을 지금 있을 자리에 세운다. 자리가 바뀌는 것이 보이면 거기까지 걸어간다 */
  function placeNeighbors(jump = false) {
    view.neighbors.forEach((v, n) => {
      const [x, y] = v.at;
      const w = walkers.find((a) => a.id === v.id);
      if (!w) {
        walkers.push(makeWalker({ look: v.look, path: [v.at] }, n, v.id));
        return;
      }
      const old = w.path.at(-1) ?? w;
      if (!jump && old.x === x && old.y === y) return;
      w.path = [
        ...((!jump &&
          cam.ready &&
          (onScreen(w) || onScreen({ x, y })) &&
          findPath(map, w, { x, y })) ||
          []),
        { x, y },
      ];
      if (w.path.length === 1) Object.assign(w, { x, y });
    });
  }
  /** 이웃 곁에서 말을 걸 자리: 문이나 다른 사람보다 그 이웃이 가깝다 */
  function beside(who: Walker): Point {
    const side = me.x < who.x ? -26 : 26;
    const spots = [
      [side, 4],
      [-side, 4],
      [0, 30],
      [0, -26],
    ].map(([dx, dy]) => ({ x: who.x + dx!, y: who.y + dy! }));
    return (
      spots.find(
        (p) =>
          canStand(def, p.x, p.y, cfg.radius) &&
          !placeNear(def, p) &&
          talker(p) === who &&
          ![todays, tales, bottle].some((t) => t.reach(p, clock)),
      ) ?? spots[0]!
    );
  }
  const neighborOf = (w: Walker) => view.neighbors.find((v) => v.id === w.id) ?? null;

  const pointOf = (place: Place): Point => ({ x: place.at[0], y: place.at[1] });
  const placeOf = (id: string) => def.places.find((p) => p.id === id);

  const talker = (at: Point = me) => {
    let best: Walker | null = null;
    let bestD = TALK_REACH;
    for (const w of people()) {
      const d = Math.hypot(w.x - at.x, w.y - at.y);
      if (d < bestD) {
        best = w;
        bestD = d;
      }
    }
    return best;
  };

  function setNear() {
    near = placeNear(def, me)?.id ?? null;
    // 문 앞보다 오늘의 일이 더 가까우면 그것부터
    const near2 = [todays, tales, bottle, bigs, probe, calls].flatMap(
      (t) => t.reach(me, clock) ?? [],
    );
    const hap = near2.sort((a, b) => a.d - b.d)[0];
    const door = near ? placeOf(near)! : null;
    const doorD = door ? Math.hypot(door.at[0] - me.x, door.at[1] - me.y) : Infinity;
    const next: UseTarget | null =
      hap && hap.d < doorD
        ? { kind: 'happening', verb: hap.verb }
        : near
          ? { kind: 'place', id: near }
          : talker()
            ? { kind: 'talk' }
            : view.dig
              ? { kind: 'dig' }
              : null;
    const same = JSON.stringify(next) === JSON.stringify(target);
    if (same) return;
    target = next;
    opts.onTarget(next);
  }

  function face(dx: number, dy: number) {
    me.dir = Math.atan2(dy, dx);
    if (Math.abs(dx) > 0.2 * Math.abs(dy)) me.lookX = Math.sign(dx) * 0.9;
    else me.lookX *= 0.8;
    me.back = dy < 0 && Math.abs(dy) > Math.abs(dx);
  }

  function chat(who: Walker) {
    const neighbor = neighborOf(who);
    if (neighbor && !neighbor.lines) {
      stop();
      held.clear();
      opts.onNeighbor(neighbor.id);
      return;
    }
    const list = neighbor?.lines ?? (view.gossip.length > 0 ? view.gossip : opts.words.hello);
    const text = opts.onSay?.(who.key, neighbor?.lines ?? view.gossip);
    talk = { who, text: text ?? list[gossipAt++ % list.length]!, until: clock + TALK_MS };
    who.lookX = Math.sign(me.x - who.x);
  }

  // ── 몸짓 ─────────────────────────────────────────────────
  const acts = createActs({
    map: () => def,
    season: () => view.seasonId,
    bodies: () => [
      ...people().map((w): Body => ({ x: w.x, y: w.y, key: w })),
      ...def.places.flatMap((p): Body[] =>
        p.keeper?.pos ? [{ x: p.keeper.pos[0], y: p.keeper.pos[1], key: p.id }] : [],
      ),
    ],
    onStrike: (within, now) => todays.struck(within, now),
    onOuch(b) {
      const { ouch } = opts.words;
      const who = walkers.find((w) => w === b.key) ?? b;
      talk = { who, text: ouch[ouchAt++ % ouch.length]!, until: clock + 1600 };
      opts.onOuch?.();
    },
  });

  // ── 오늘의 일(M8-01) ─────────────────────────────────────
  const todays = createHappening({
    map: () => map,
    onDo: opts.onHappening,
    onTrade: opts.onTrade,
    burst: (x, y, z, color, n) => acts.burst(x, y, z, color, n, clock),
    throwAt: (to, land) => acts.throwAt(me, to, clock, land),
  });
  todays.setView(view.happening);
  /** 이어지는 사건(M9-30h)은 오늘의 일과 따로 서 있다 */
  const tales = createHappening({
    map: () => map,
    onDo: () => {},
    onTrade: opts.onAffair,
    burst: () => {},
    throwAt: () => {},
  });
  tales.setView(view.affair);
  /** 떠내려온 쪽지(M9-30i) */
  const bottle = createHappening({
    map: () => map,
    onDo: () => {},
    onTrade: opts.onNote,
    burst: () => {},
    throwAt: () => {},
  });
  bottle.setView(view.bottle);
  /** 큰 날씨 준비(M9-50a) */
  const bigs = createHappening({
    map: () => map,
    onDo: () => {},
    onTrade: opts.onBig,
    burst: () => {},
    throwAt: () => {},
  });
  bigs.setView(view.bigHelp);
  /** 수상한 사건(M9-40f) */
  const probe = createHappening({
    map: () => map,
    onDo: () => {},
    onTrade: opts.onCase,
    burst: () => {},
    throwAt: () => {},
  });
  probe.setView(view.probe);
  /** 담 위에서 부르는 사람(M9-91) */
  const calls = createHappening({
    map: () => map,
    onDo: () => {},
    onTrade: opts.onCall,
    burst: () => {},
    throwAt: () => {},
  });
  calls.setView(view.call);
  const GOALS: Record<string, typeof todays> = {
    [HAPPENING_GOAL]: todays,
    [AFFAIR_GOAL]: tales,
    [CASE_GOAL]: probe,
    [NOTE_GOAL]: bottle,
    [BIG_GOAL]: bigs,
    [FOLK_GOAL]: calls,
  };
  const useHappening = () => {
    if (target?.kind !== 'happening') return;
    const { verb } = target;
    const who =
      { listen: tales, read: bottle, ready: bigs, call: calls, probe }[verb as string] ?? todays;
    who.use(me, clock);
  };
  /** 목표 이름 → 서야 할 자리 */
  const standOf = (id: string) => GOALS[id]?.stand(clock) ?? null;

  function act(kind: Act) {
    if (paused) return;
    if (kind === 'use') {
      if (target?.kind === 'happening') useHappening();
      else if (near) enter(near);
      else {
        const who = talker();
        if (who) chat(who);
        else if (view.dig && !roll) {
          stop();
          acts.burst(me.x, me.y + 6, 2, '#8a6237', 12, clock);
          opts.onDig(me.x, me.y);
        }
      }
      return;
    }
    if (kind === 'attack') {
      if (!roll) acts.swing(me.dir, clock);
    } else if (kind === 'throw') {
      if (!roll && !todays.aim(me, clock)) acts.throwStone(me, me.dir, clock);
    } else if (worn?.rolling()) worn.drop(clock);
    else if (clock >= rollReadyAt) {
      stop();
      if (worn) {
        worn.roll(me.dir, clock);
        me.moving = true;
        rollReadyAt = clock + cfg.roll.cooldownMs;
        return;
      }
      roll = {
        from: clock,
        until: clock + cfg.roll.ms,
        dx: Math.cos(me.dir),
        dy: Math.sin(me.dir),
      };
      // 첫 프레임을 기다리지 않고 구르는 중임을 바로 알린다
      me.moving = true;
      rollReadyAt = clock + cfg.roll.cooldownMs;
    }
  }

  function go(to: Point, enter: string | null) {
    const found = findPath(footing(), me, to);
    if (!found) return;
    path = found;
    goal = enter;
    let len = 0;
    let prev: Point = me;
    for (const p of found) {
      len += Math.hypot(p.x - prev.x, p.y - prev.y);
      prev = p;
    }
    running = len > 220;
  }

  /** 이웃에게 걸어간다. 가는 동안 이웃은 서서 기다린다 */
  function visit(who: Walker) {
    if (Math.hypot(who.x - me.x, who.y - me.y) < TALK_REACH) chat(who);
    else go(beside(who), neighborGoal(who.id!));
  }

  function stop() {
    path = [];
    goal = null;
    me.moving = false;
  }

  // ── 입력 ─────────────────────────────────────────────────
  const held = new Set<string>();
  const run = new RunKey();
  const stick = new Stick();
  let finger: { id: number; startX: number; startY: number; onBase: boolean } | null = null;

  /** 스틱이 쉬는 자리(CSS px) */
  const home = () => ({ x: 74, y: Math.max(90, host.clientHeight - 78) });
  const local = (e: PointerEvent): Point => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onDown = (e: PointerEvent) => {
    if (paused || finger || e.button > 0) return;
    const p = local(e);
    const h = home();
    const onBase = Math.hypot(p.x - h.x, p.y - h.y) < STICK_R + 14;
    finger = { id: e.pointerId, startX: p.x, startY: p.y, onBase };
    if (onBase) {
      stop();
      stick.press(p.x, p.y, h);
    }
    canvas.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!finger || finger.id !== e.pointerId) return;
    const p = local(e);
    // 스틱 밖이라도 끌면 그 자리가 스틱이 된다
    if (!stick.active && Math.hypot(p.x - finger.startX, p.y - finger.startY) > 12) {
      stop();
      stick.press(finger.startX, finger.startY);
    }
    stick.move(p.x, p.y);
  };
  const onUp = (e: PointerEvent) => {
    if (!finger || finger.id !== e.pointerId) return;
    const f = finger;
    finger = null;
    const pushed = stick.active;
    stick.release();
    if (pushed || f.onBase || e.type === 'pointercancel') return;
    tap({ x: cam.x + f.startX / scale, y: cam.y + f.startY / scale });
  };

  function tap(p: Point) {
    const who = people().find((w) => Math.hypot(w.x - p.x, w.y - 6 - p.y) < 19);
    if (who) {
      if (who.id) visit(who);
      else chat(who);
      return;
    }
    for (const id of Object.keys(GOALS)) {
      const spot = standOf(id);
      if (!spot || Math.hypot(spot.x - p.x, spot.y - 14 - p.y) >= 34) continue;
      go(spot, id);
      return;
    }
    const place = placeAt(def, p);
    if (place) go(pointOf(place), place.id);
    else {
      go(p, null);
      ripple = { ...(path.at(-1) ?? p), at: clock };
    }
  }

  const typing = (t: EventTarget | null) =>
    t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(t.tagName);
  const onKeyDown = (e: KeyboardEvent) => {
    if (paused || opts.scenery || e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYS[e.code]) {
      if (e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      held.add(e.code);
      if (path.length > 0) stop();
    } else if (RUN_KEYS.includes(e.code)) {
      if (!e.repeat && !(e.target instanceof HTMLInputElement)) run.set(true, clock);
    } else if (ACT_KEYS[e.code] && !typing(e.target) && !e.repeat) {
      e.preventDefault();
      act(ACT_KEYS[e.code]!);
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    held.delete(e.code);
    if (RUN_KEYS.includes(e.code) && run.set(false, clock)) act('dash');
  };
  const onBlur = () => {
    held.clear();
    run.drop();
    finger = null;
    stick.release();
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function enter(id: string) {
    stop();
    held.clear();
    run.drop();
    roll = null;
    opts.onEnter(id);
  }

  // ── 움직임 ───────────────────────────────────────────────
  function moveMe(dt: number) {
    if (roll) {
      if (clock >= roll.until) roll = null;
      else {
        const next = slide(map, me, roll.dx * cfg.roll.speed * dt, roll.dy * cfg.roll.speed * dt);
        me.x = next.x;
        me.y = next.y;
        me.moving = true;
        return;
      }
    }
    const push = stick.vector();
    let dx = push.x;
    let dy = push.y;
    for (const k of held) {
      dx += KEYS[k]![0];
      dy += KEYS[k]![1];
    }
    const n = Math.hypot(dx, dy);
    if (worn?.rolling()) {
      worn.step(dt, clock, { x: dx, y: dy });
      me.moving = true;
      return;
    }
    const quick = worn?.pace() ?? 1;
    if (n > 0) {
      const pace = (run.running ? cfg.runMul : cfg.pushMul) * quick;
      const dist = cfg.speed * view.walkMul * pace * Math.max(0.35, Math.min(1, n)) * dt;
      const next = slide(footing(), me, (dx / n) * dist, (dy / n) * dist);
      me.moving = Math.hypot(next.x - me.x, next.y - me.y) > dist * 0.1;
      me.x = next.x;
      me.y = next.y;
      face(dx, dy);
      pushGate(dy / n, dt);
      return;
    }
    pushed = 0;
    if (path.length === 0) {
      me.moving = false;
      return;
    }
    let left = cfg.speed * view.walkMul * (running || run.running ? cfg.runMul : 1) * quick * dt;
    me.moving = true;
    while (left > 0 && path.length > 0) {
      const p = path[0]!;
      const d = Math.hypot(p.x - me.x, p.y - me.y);
      if (d > 0.5) face(p.x - me.x, p.y - me.y);
      if (d <= left) {
        me.x = p.x;
        me.y = p.y;
        left -= d;
        path.shift();
      } else {
        me.x += ((p.x - me.x) / d) * left;
        me.y += ((p.y - me.y) / d) * left;
        left = 0;
      }
    }
    if (path.length === 0) {
      setNear();
      me.moving = false;
      const id = goal;
      goal = null;
      if (id && GOALS[id]) {
        if (target?.kind === 'happening' && opensWindow(target.verb)) useHappening();
      } else if (id?.startsWith('@')) {
        const who = walkers.find((w) => w.id && neighborGoal(w.id) === id);
        if (who) chat(who);
      } else if (id) {
        me.back = true;
        enter(id);
      }
    }
  }

  /** 문 앞에서 문 쪽으로 이만큼 걸으면 나선다(초) */
  const GATE_PUSH = 0.22;
  let pushed = 0;
  function pushGate(dirY: number, dt: number) {
    const gate = near ? placeOf(near) : null;
    // 문이 아래에 있으면(섬의 배) 아래로 민다
    const into = gate && gate.art.y > gate.at[1] ? dirY : -dirY;
    if (gate?.window.type !== 'field' || into < 0.7 || Math.abs(me.x - gate.at[0]) > 34) {
      pushed = 0;
      return;
    }
    pushed += dt;
    if (pushed < GATE_PUSH) return;
    // 손을 떼었다가 다시 걸어야 또 나선다
    pushed = -Infinity;
    stop();
    held.clear();
    stick.release();
    opts.onWalkOut(gate.id);
  }

  const PET_GAP = 30;
  function movePets(dt: number) {
    const last = trail.at(-1);
    if (!last || Math.hypot(last.x - me.x, last.y - me.y) > 4) trail.push({ x: me.x, y: me.y });
    seatPets();
    // 따라오는 펫이 없으면 온 길을 쌓아 두지 않는다
    if (pets.length === 0) trail = trail.slice(-1);
    let left = PET_GAP;
    let to: Point = me;
    let n = 0;
    let cut = 0;
    for (let i = trail.length - 1; i > 0 && n < pets.length; i--) {
      const a = trail[i]!;
      const b = trail[i - 1]!;
      left -= Math.hypot(a.x - b.x, a.y - b.y);
      to = b;
      if (left > 0) continue;
      stepPet(pets[n]!, to, dt * view.pets[n]!.pace);
      n += 1;
      left += PET_GAP;
      cut = i - 1;
    }
    // 아직 온 길이 짧으면 제자리에 있다
    for (const p of pets.slice(n)) p.moving = false;
    if (n > 0 && n === pets.length) trail = trail.slice(cut);
  }
  /** 자리가 없는 펫은 곁에 세운다 */
  function seatPets() {
    while (pets.length < view.pets.length)
      pets.push({ x: me.x - 24 * (pets.length + 1), y: me.y + 4, face: 1, moving: false });
    pets.length = view.pets.length;
  }
  function stepPet(pet: (typeof pets)[number], to: Point, dt: number) {
    const d = Math.hypot(to.x - pet.x, to.y - pet.y);
    pet.moving = d > 2;
    if (!pet.moving) return;
    if (Math.abs(to.x - pet.x) > 1) pet.face = to.x - pet.x;
    const step = Math.min(d, Math.max(60, d * 6) * dt);
    pet.x += ((to.x - pet.x) / d) * step;
    pet.y += ((to.y - pet.y) / d) * step;
  }
  /** 옮겨 왔을 때 동료도 곁에 둔다 */
  function callPets() {
    trail = [];
    pets.length = 0;
    seatPets();
  }

  /** 함께 걷는 가장 귀한 펫(전설부터) */
  const star = () =>
    view.pets.reduce<WorldView['pets'][number] | null>(
      (best, p) => (p.rank >= LEGEND && p.rank > (best?.rank ?? 0) ? p : best),
      null,
    );
  function moveAwe(dt: number) {
    const pet = star();
    if (!pet || opts.scenery) return;
    askAwe();
    awe ??= aweArt?.createAwe() ?? null;
    const home =
      isWild(view.weatherId) ||
      view.hour >= NIGHT_HOUR ||
      me.y > data.mapByRegion[def.region]!.height;
    awe?.update(me, people(), { name: pet.name, mythic: pet.rank > LEGEND }, !home, dt, clock);
  }

  /** 이웃은 제자리에 서 있다가 때가 바뀌면 다음 자리로 걸어간다. 내가 다가가면 잠깐 멈춰 기다린다 */
  function moveNeighbor(w: Walker, dt: number) {
    const near = Math.hypot(me.x - w.x, me.y - w.y) < TALK_REACH + 8;
    w.wait = near ? w.wait + dt : 0;
    const close = near && w.wait < 5;
    const to = w.path[0]!;
    const d = Math.hypot(to.x - w.x, to.y - w.y);
    w.moving = d > 0.5 && !close;
    if (!w.moving) {
      const mate = walkers.find((x) => x.id && x.id === neighborOf(w)?.mate);
      const at = near ? me : mate;
      w.lookX = at ? Math.max(-0.9, Math.min(0.9, (at.x - w.x) / 16)) : 0;
      return;
    }
    if (Math.abs(to.x - w.x) > 3) w.lookX = Math.sign(to.x - w.x) * 0.9;
    const k = Math.min(1, (78 * dt) / d);
    w.x += (to.x - w.x) * k;
    w.y += (to.y - w.y) * k;
    if (k === 1 && w.path.length > 1) w.path.shift();
  }

  function moveWalkers(dt: number) {
    for (const w of walkers) {
      if (talk?.who === w || awe?.gazing(w, clock) || (w.id && goal === neighborGoal(w.id))) {
        w.moving = false;
        continue;
      }
      if (w.id) {
        moveNeighbor(w, dt);
        continue;
      }
      if (w.wait > 0) {
        w.wait -= dt * 1000;
        w.moving = false;
        continue;
      }
      let next = w.i + w.dir;
      if (next < 0 || next >= w.path.length) {
        w.dir = w.dir === 1 ? -1 : 1;
        next = w.i + w.dir;
      }
      const p = w.path[next]!;
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      const s = 42 * dt;
      w.moving = true;
      if (Math.abs(p.x - w.x) > 3) w.lookX = Math.sign(p.x - w.x) * 0.9;
      if (d <= s) {
        w.x = p.x;
        w.y = p.y;
        w.i = next;
        w.wait = 900 + noise(w.x, clock) * 2600;
      } else {
        w.x += ((p.x - w.x) / d) * s;
        w.y += ((p.y - w.y) / d) * s;
      }
    }
  }

  /** 지금 밖에 나와 있는 주민: 장날에는 많고, 비 오거나 밤이면 적다 */
  function people(): Walker[] {
    const wet = isWild(view.weatherId);
    const list = walkers.filter((w) => !w.marketDay || view.marketDay);
    return wet || view.hour >= NIGHT_HOUR + 1
      ? list.filter((w, i) => w.id !== null || i % 2 === 0)
      : list;
  }

  // ── 그리기 ───────────────────────────────────────────────
  function moveCamera(dt: number) {
    const top = opts.insets.top / scale;
    const bottom = opts.insets.bottom / scale;
    const fit = (v: number, view: number, size: number, a: number, b: number) =>
      size + a + b <= view
        ? (size + a + b - view) / 2 - a
        : Math.max(-a, Math.min(size + b - view, v));
    const tx = fit(me.x - vw / 2, vw, def.width, 0, 0);
    const ty = fit(me.y - (vh + top - bottom) / 2, vh, def.height, top + 34, bottom);
    if (!cam.ready) {
      cam.x = tx;
      cam.y = ty;
      cam.ready = true;
    } else {
      const k = 1 - Math.exp(-dt * 7);
      cam.x += (tx - cam.x) * k;
      cam.y += (ty - cam.y) * k;
    }
  }

  // 움직이지 않는 땅은 화면보다 넓게 한 번 그려 두고, 벗어날 때만 다시 그린다(M7-06)
  const GROUND_PAD = 96;
  const ground = document.createElement('canvas');
  const gg = ground.getContext('2d')!;
  let painted: { key: string; x: number; y: number } | null = null;
  function pasteGround(rect: Rect, s: number, season: string) {
    const pad = GROUND_PAD;
    const w = Math.ceil((rect.w + pad * 2) * s);
    const h = Math.ceil((rect.h + pad * 2) * s);
    const key = `${def.region}/${season}/${w}x${h}`;
    const off = (a: number, b: number) => Math.abs(a - b) > pad - 1;
    if (painted?.key !== key || off(rect.x, painted.x) || off(rect.y, painted.y)) {
      if (ground.width !== w || ground.height !== h) {
        ground.width = w;
        ground.height = h;
      }
      // 점(픽셀) 경계에 맞춰 그려야 옮겨 붙여도 흐려지지 않는다
      const x = Math.round((rect.x - pad) * s) / s;
      const y = Math.round((rect.y - pad) * s) / s;
      gg.setTransform(s, 0, 0, s, -x * s, -y * s);
      drawGround(gg, def, season, { x, y, w: w / s, h: h / s });
      painted = { key, x: x + pad, y: y + pad };
    }
    const left = painted.x - pad;
    const top = painted.y - pad;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(ground, Math.round((left - rect.x) * s), Math.round((top - rect.y) * s));
    g.setTransform(s, 0, 0, s, -rect.x * s, -rect.y * s);
  }

  function draw() {
    if (!cam.ready) moveCamera(0);
    const s = scale * dpr;
    // 땅과 건물이 따로 떨리지 않게 화면 자리를 점 경계에 맞춘다
    const rect: Rect = {
      x: Math.round(cam.x * s) / s,
      y: Math.round(cam.y * s) / s,
      w: vw,
      h: vh,
    };
    g.setTransform(s, 0, 0, s, -rect.x * s, -rect.y * s);
    const now = clock;
    const season = view.seasonId;
    const lit = isLit(view);
    const wind = windOf(view.weatherId);
    const calm = isCalm();
    pasteGround(rect, s, season);
    drawWaves(g, def, rect, calm ? 0 : now);
    if (view.skies.includes('searoad')) drawSeaRoad(g, def, calm ? 0 : now);
    acts.drawRings(g, now);
    if (ripple && now - ripple.at < 500) {
      const k = (now - ripple.at) / 500;
      g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`;
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(ripple.x, ripple.y + 10, 6 + k * 12, 3 + k * 6, 0, 0, 7);
      g.stroke();
    }

    // 아래쪽에 있는 것이 앞에 오게 순서를 맞춘다
    const items: { y: number; draw(): void }[] = [];
    for (const p of def.props) {
      if (!overlaps({ x: p.x - 40, y: p.y - 60, w: 80, h: 80 }, rect)) continue;
      items.push({
        y: p.kind === 'flower' ? -1e6 + p.y : p.y,
        draw: () => {
          const tilt = acts.shake(p, now);
          if (tilt === 0) return drawProp(g, p, season, now, wind);
          g.save();
          g.translate(p.x, p.y);
          g.rotate(tilt);
          g.translate(-p.x, -p.y);
          drawProp(g, p, season, now, wind);
          g.restore();
        },
      });
    }
    for (const w of def.works) {
      const look = view.works[w.id] ?? 'none';
      if (!overlaps({ x: w.x - 130, y: w.y - 60, w: w.w + 260, h: w.h + 90 }, rect)) continue;
      items.push({
        // 부두는 바닥, 등불 줄은 하늘
        y: w.kind === 'pier' ? -1e5 : w.kind === 'lanterns' ? 1e5 : w.y + w.h - 4,
        draw: () => drawWork(g, w, look, now),
      });
    }
    // 전설 장부를 다 채우면 집 왼쪽에 이름을 새긴 비석이 선다(M8-06e)
    const house = view.stele && def.places.find((p) => p.id === 'place.home')?.art;
    if (house) {
      const [x, y] = [house.x - 24, house.y + house.h - 2];
      items.push({ y: y + 4, draw: () => drawStele(g, x, y, calm ? 0 : now) });
    }
    if (gatherArt) items.push(...gatherArt.gatherItems(g, view, calm ? 0 : now, lit));
    if (view.fete) {
      askFete(() => paused && draw());
      if (feteArt) items.push(...feteArt.feteItems(g, view.fete, calm ? 0 : now));
    }
    if (view.big) {
      askBig(() => paused && draw());
      if (bigArt) items.push(...bigArt.bigItems(g, view.big, def, calm ? 0 : now));
    }
    if (view.court) {
      askCourt(() => paused && draw());
      if (courtArt)
        items.push(...courtArt.courtItems(g, view.court, calm ? 0 : now, lit, view.marketDay));
    }
    const f = view.folk;
    if (f.manor || f.bear || f.bat || f.smelt || f.giant || f.snowman || f.dock || f.inn) {
      askFolk(() => paused && draw());
      const { folk } = view;
      if (folkArt)
        items.push(
          ...folkArt.folkItems(g, opts.scenery ? { ...folk, put: null } : folk, {
            now: calm ? 0 : now,
            lit,
            seasonId: view.seasonId,
            heroX: me.x,
            heroY: me.y,
          }),
        );
    }
    for (const { at, art } of view.changes) {
      // 무지개는 하늘에 그린다
      if (art === 'rainbow') continue;
      const draw = { lamps: drawLamps, bonfire: drawBonfire, beacon: drawBeacon, guard: drawGuard }[
        art
      ];
      items.push({ y: at[1] + 6, draw: () => draw(g, at[0], at[1], calm ? 0 : now, lit) });
    }
    for (const p of def.places) {
      if (!overlaps({ x: p.art.x - 50, y: p.art.y - 60, w: p.art.w + 100, h: p.art.h + 90 }, rect))
        continue;
      const st = view.places[p.id];
      const mine = !!view.shop && p.window.type === 'shop' && p.window.site === view.shop.spotId;
      const flat = ['farm', 'spot', 'ice'].includes(p.art.kind);
      items.push({
        y: flat ? -1e5 + p.art.y : p.art.y + p.art.h - 4,
        draw: () => {
          drawPlace(
            g,
            p,
            {
              locked: st?.locked ?? false,
              lit,
              ...(p.art.kind === 'farm' && { plots: view.plots }),
              ...(p.art.kind === 'yard' && { yard: view.yard }),
              ...(p.art.kind === 'stage' && { fair: view.fair }),
              ...(p.art.kind === 'masters' && { passed: view.passed }),
              ...(p.art.kind === 'tower' && { night: view.night }),
              ...(p.art.kind === 'lot' && { work: view.works[p.window.site ?? ''] ?? 'none' }),
              ...(mine && { mine, goods: view.shop!.goods }),
            },
            season,
            now,
          );
          if (st?.backed) drawBacked(g, p.art, st.backed, calm ? 0 : now);
        },
      });
      if (p.art.kind === 'hearth')
        view.eggs.forEach((color, i) =>
          items.push({
            y: p.art.y + p.art.h + 6,
            draw: () =>
              drawEgg(
                g,
                p.art.x - 10 - i * 17,
                p.art.y + p.art.h + 4,
                color,
                calm ? 0 : now + i * 700,
              ),
          }),
        );
      if (p.keeper?.pos)
        addPerson(items, {
          x: p.keeper.pos[0],
          y: p.keeper.pos[1] - acts.hop(p.id, now),
          look: p.keeper.look,
          lookX:
            Math.abs(me.x - p.keeper.pos[0]) < 120 ? Math.sign(me.x - p.keeper.pos[0]) * 0.8 : 0,
          step: 0,
        });
      if (mine && view.shop!.clerk)
        addPerson(items, {
          x: p.at[0] + 26,
          y: p.at[1] - 6,
          look: { shirt: '#d98a4a', hat: 'scarf' },
          lookX: -0.6,
          step: 0,
        });
    }
    for (const [siteId, spots] of Object.entries(def.crews)) {
      const n = Math.min(view.crews[siteId]?.length ?? 0, spots.length);
      const site = data.workSiteById[siteId];
      for (let i = 0; i < n; i++) {
        const [x, y] = spots[i]!;
        const beat = Math.sin(now / 260 + i * 1.7);
        const afloat = siteId === 'worksite.fishery';
        addPerson(
          items,
          {
            x,
            y: y + (afloat ? Math.sin(now / 800 + i) * 2 : 0),
            look: view.crews[siteId]![i]!,
            lookX: beat > 0 ? 0.7 : -0.7,
            step: afloat ? 0 : beat * 0.4,
            ...(site && { tool: site.emoji }),
          },
          afloat,
        );
      }
    }
    for (const { x, y, pets: crew } of view.posts)
      crew.forEach((look, i) => {
        // 일하느라 제자리에서 왔다 갔다 한다
        const at = x + (i - (crew.length - 1) / 2) * 28;
        const t = now / 900 + i * 2.1 + x;
        const px = at + (calm ? 0 : Math.sin(t) * 7);
        items.push({
          y: y + 9,
          draw: () =>
            drawPet(g, look.emoji, px, y + 4, now, {
              ...look,
              face: Math.cos(t) > 0 ? 1 : -1,
              moving: !calm && Math.sin(t * 1.7) > 0,
            }),
        });
      });
    for (const w of people()) {
      const pose = worn?.pose(w, now);
      addPerson(items, {
        x: w.x,
        y: w.y - acts.hop(w, now) - (awe?.hop(w, now) ?? 0) - (pose?.hop ?? 0),
        ...(pose?.tilt && { spin: pose.tilt }),
        look: w.look,
        lookX: w.lookX,
        step: w.moving ? Math.sin(now / 110) : 0,
      });
    }
    const step =
      me.moving && !roll ? Math.sin(now / (run.running || (running && path.length) ? 55 : 75)) : 0;
    const back = me.back && me.moving;
    const suit = worn;
    if (view.silver && !opts.scenery && !suit) {
      if (!roll) silver.walk(me.x, me.y, now);
      items.push({ y: -Infinity, draw: () => silver.draw(g, now) });
      const dir = me.moving ? Math.atan2(me.back ? -1 : 0.4, me.lookX || 0.4) : me.dir;
      items.push({ y: me.y + 11.9, draw: () => drawTails(g, me.x, me.y, dir, now) });
    }
    if (suit)
      items.push({
        y: suit.high() ? Infinity : me.y + 12,
        draw: () => suit.hero(g, () => drawFigure(g, HERO, { look: me.lookX, step, back }), now),
      });
    else
      addPerson(items, {
        x: me.x,
        y: me.y,
        look: HERO,
        lookX: me.lookX,
        back,
        step,
        ...(roll && {
          spin: ((now - roll.from) / cfg.roll.ms) * Math.PI * 2 * (roll.dx < 0 ? -1 : 1),
        }),
      });
    view.pets.forEach((look, i) => {
      const at = pets[i];
      if (at)
        items.push({
          // 새끼 용은 머리 위 하늘에서 따라온다(M8-06e)
          y: at.y + (look.soars ? 60 : 9),
          draw() {
            const pet = () =>
              drawPet(g, look.emoji, at.x, at.y + 4, now, {
                ...at,
                ...look,
                whole: true,
                ...(look.soars && { size: 34, moving: false, lift: 44 + Math.sin(now / 380) * 5 }),
              });
            // 데리고 다니는 펫도 같은 것을 먹었다. 하늘에 있는 용만 빼고
            if (worn && !look.soars) worn.pet(g, at, 22, now, pet);
            else pet();
          },
        });
    });
    if (acts.swinging()) items.push({ y: me.y + 12.5, draw: () => acts.drawSwing(g, me, now) });
    const adored = !opts.scenery && star() ? awe : null;
    if (adored) items.push(...adored.items(g, now));
    items.push(
      ...acts.items(g),
      ...todays.items(g, now),
      ...tales.items(g, now),
      ...bigs.items(g, now),
      ...probe.items(g, now),
      ...bottle.items(g, now),
    );
    for (const k of view.keeps)
      items.push({
        y: k.y,
        draw() {
          shadow(g, k.x, k.y + 4, 13);
          emoji(g, k.emoji, k.x, k.y - 10, 32);
        },
      });
    items.sort((a, b) => a.y - b.y);
    worn?.under(g, now);
    for (const it of items) it.draw();
    worn?.over(g, now);
    acts.drawBits(g, now);
    if (view.big && !calm) bigArt?.drawBigAir(g, view.big, rect, now);
    if (view.fete && !calm) feteArt?.drawFeteAir(g, view.fete, rect, now);

    // 구름섬 위에는 비도 눈도 오지 않는다
    const above = me.y > data.mapByRegion[def.region]!.height;
    drawSky(g, above ? { ...view, weatherId: 'weather.clear' } : view, {
      rect,
      now,
      calm,
      def,
      me,
    });

    if (opts.scenery) return;
    folkArt?.drawFolkNight(g, view.folk, opts.words.folk, rect, {
      now: calm ? 0 : now,
      lit,
      seasonId: view.seasonId,
      heroX: me.x,
      heroY: me.y,
    });
    folkArt?.drawForfeits(
      g,
      view.folk.rivals,
      { me, of: (id) => people().find((w) => w.id === id) ?? null, talking: talk !== null },
      rect,
      calm ? 0 : now,
    );
    // 이름표는 어둠 위에 그려 밤에도 읽힌다
    for (const p of def.places) {
      const box = { x: p.art.x - 40, y: p.art.y - 60, w: p.art.w + 80, h: p.art.h + 70 };
      if (!overlaps(box, rect)) continue;
      const st = view.places[p.id];
      drawLabel(g, p, {
        locked: st?.locked ?? false,
        mark: st?.mark ?? null,
        near: near === p.id,
        now,
        hero: me,
      });
    }
    for (const w of walkers) {
      const v = neighborOf(w);
      if (v && (!talk || talk.who !== w || talk.until <= now))
        drawNameTag(g, v.name, v.mark, w.x, w.y - 35 - acts.hop(w, now), now);
    }
    const guide =
      view.guide && near !== view.guide ? def.places.find((p) => p.id === view.guide) : null;
    if (guide) {
      // 갈 곳이 화면 밖이면 캐릭터 옆에서 화살표로 가리킨다
      const m = 24;
      const [tx, ty] = guide.at;
      const seen = tx > rect.x + m && tx < rect.x + vw - m && ty > rect.y + 150 && ty < rect.y + vh;
      if (!seen) drawGuide(g, me.x, me.y - 4, Math.atan2(ty - me.y, tx - me.x), now);
    }
    drawTodayBadge(rect);
    drawDisc(g, view, { x: rect.x + rect.w / 2, y: rect.y + opts.insets.top / scale + 34 }, now);
    adored?.drawWords(g, people(), !!talk, rect, now);
    if (talk && talk.until > now) drawBubble(g, talk.text, talk.who.x, talk.who.y - 28, rect);
    if (!paused) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      stick.draw(g, home());
    }
  }

  /** 오늘의 일이 화면 밖이면 가장자리에서 가리킨다 */
  function drawTodayBadge(rect: Rect) {
    for (const sign of [
      ...todays.signs(me, clock),
      ...tales.signs(me, clock),
      ...bigs.signs(me, clock),
      ...probe.signs(me, clock),
      ...calls.signs(me, clock),
      ...bottle.signs(me, clock),
    ])
      drawBadge(rect, sign, sign.emoji);
  }

  function drawBadge(rect: Rect, at: Point, icon: string) {
    const top = rect.y + opts.insets.top / scale + 26;
    const bottom = rect.y + rect.h - opts.insets.bottom / scale - 24;
    const left = rect.x + 26;
    const right = rect.x + rect.w - 26;
    const x = Math.max(left, Math.min(right, at.x));
    const y = Math.max(top, Math.min(bottom, at.y));
    if (Math.hypot(at.x - x, at.y - y) < 46) return;
    const a = Math.atan2(at.y - y, at.x - x);
    g.fillStyle = '#c0582b';
    g.beginPath();
    g.moveTo(x + Math.cos(a) * 25, y + Math.sin(a) * 25);
    g.lineTo(x + Math.cos(a + 0.6) * 15, y + Math.sin(a + 0.6) * 15);
    g.lineTo(x + Math.cos(a - 0.6) * 15, y + Math.sin(a - 0.6) * 15);
    g.fill();
    g.beginPath();
    g.arc(x, y, 17, 0, 7);
    g.fill();
    g.fillStyle = '#fff8e6';
    g.beginPath();
    g.arc(x, y, 14.5, 0, 7);
    g.fill();
    emoji(g, icon, x, y + 1, 17);
  }

  function addPerson(items: { y: number; draw(): void }[], p: Person, onBoat = false) {
    if (p.x < cam.x - 40 || p.x > cam.x + vw + 40 || p.y < cam.y - 40 || p.y > cam.y + vh + 40)
      return;
    items.push({
      y: p.y + 12,
      draw() {
        if (onBoat) {
          g.fillStyle = '#8a5a34';
          g.beginPath();
          g.moveTo(p.x - 25, p.y + 5);
          g.lineTo(p.x + 25, p.y + 5);
          g.quadraticCurveTo(p.x + 18, p.y + 19, p.x + 8, p.y + 19);
          g.lineTo(p.x - 10, p.y + 19);
          g.quadraticCurveTo(p.x - 20, p.y + 19, p.x - 25, p.y + 5);
          g.fill();
        } else shadow(g, p.x, p.y + 13, 11);
        g.save();
        g.translate(p.x, p.y);
        if (p.spin) g.rotate(p.spin);
        drawFigure(g, p.look, {
          look: p.lookX,
          step: p.step,
          ...(p.back && { back: true }),
          blink: Math.sin(clock / 700 + p.x) > 0.985,
        });
        g.restore();
        if (onBoat) {
          g.fillStyle = '#a56f40';
          g.fillRect(p.x - 25, p.y + 4, 50, 5);
        }
        if (p.tool) emoji(g, p.tool, p.x + 13, p.y + 2 + p.step * 5, 12);
      },
    });
  }

  // ── 흐름 ─────────────────────────────────────────────────
  let raf = 0;
  let last = 0;
  function frame(t: number) {
    raf = 0;
    if (paused) return;
    const slow = last > 0 && quality.frame(t - last);
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0);
    last = t;
    if (slow) layout();
    clock += dt * 1000;
    if (talk && talk.until <= clock) talk = null;
    moveMe(dt);
    // 들어가면서 멈췄을 수 있다
    if (paused) return;
    movePets(dt);
    moveAwe(dt);
    moveWalkers(dt);
    if (!opts.scenery && gatherArt) {
      gather ??= gatherArt.createGather(opts.onOverhear);
      talk = gather.update(me, walkers, view.neighbors, talk, clock);
    }
    wearBody();
    if (worn) talk = worn.update(people(), talk, clock);
    acts.update(me, dt, clock);
    todays.update(me, dt, clock);
    tales.update(me, dt, clock);
    bigs.update(me, dt, clock);
    probe.update(me, dt, clock);
    calls.update(me, dt, clock);
    bottle.update(me, dt, clock);
    setNear();
    moveCamera(dt);
    draw();
    wake();
  }
  function wake() {
    if (!paused && raf === 0) raf = requestAnimationFrame(frame);
  }

  makeWalkers();
  import('./gather').then(
    (m) => {
      gatherArt = m;
      if (paused) draw();
    },
    () => {},
  );
  const observer = new ResizeObserver(layout);
  observer.observe(host);
  layout();
  setNear();
  wake();

  return {
    setView(next) {
      const from = view.regionId;
      const { outAt, day } = view;
      const moved = next.regionId !== from;
      view = next;
      todays.setView(view.happening);
      tales.setView(view.affair);
      bigs.setView(view.bigHelp);
      probe.setView(view.probe);
      calls.setView(view.call);
      bottle.setView(view.bottle);
      if (!moved) placeNeighbors(view.day !== day);
      // 옆 마을로 갔거나, 날이 바뀌어 바닷길이 드러나거나 잠겼다
      const now = mapOn(data, view, view.regionId, view.day, view.steps);
      if (now !== def) {
        def = now;
        map = buildWalkMap(def, cfg.radius);
        if (!moved && !canStand(def, me.x, me.y, cfg.radius)) [me.x, me.y] = def.spawn;
      }
      if (moved) {
        makeWalkers();
        stop();
        talk = null;
        roll = null;
        acts.clear();
        // 걸어서 왔으면 마지막 숲으로 난 문, 고갯길·뱃길로 왔으면 떠나온 곳으로 가는 길목에 선다
        const gates = def.places.filter((p) => p.window.type === 'travel');
        const gate =
          def.places.find((p) => p.window.type === 'field' && p.window.site === outAt) ??
          gates.find((p) => p.window.site === from) ??
          gates[0];
        me.x = gate ? gate.at[0] : def.spawn[0];
        me.y = gate ? gate.at[1] : def.spawn[1];
        callPets();
        cam.ready = false;
        setNear();
      }
      seatPets();
      if (paused) draw();
    },
    setPaused(next) {
      if (paused === next) return;
      paused = next;
      last = 0;
      held.clear();
      finger = null;
      stick.release();
      if (paused) {
        stop();
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        draw();
      } else wake();
    },
    walkTo(id) {
      if (GOALS[id]) {
        const spot = standOf(id);
        if (spot) go(spot, id);
        return;
      }
      const who = walkers.find((w) => w.id && neighborGoal(w.id) === id);
      if (who) return visit(who);
      const p = placeOf(id);
      if (p) go(pointOf(p), id);
    },
    act,
    retryHappening: (part) => todays.retry(part),
    happening: () => todays.inspect(clock) ?? tales.inspect(clock),
    warp(id) {
      const who = walkers.find((w) => w.id && neighborGoal(w.id) === id);
      const spot = standOf(id) ?? (who ? beside(who) : null);
      const p = placeOf(id);
      if (!p && !spot) return;
      stop();
      me.x = spot?.x ?? p!.at[0];
      me.y = spot?.y ?? p!.at[1];
      me.back = false;
      callPets();
      cam.ready = false;
      setNear();
      if (paused) draw();
    },
    position: () => ({ x: me.x, y: me.y, moving: me.moving, regionId: view.regionId, near }),
    body: () => worn?.peek() ?? null,
    destroy() {
      paused = true;
      if (raf) cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.remove();
    },
  };
}
