/**
 * 달 없는 밤 마을 지키기(M9-20c, IDEAS 18가)의 규칙. 판과 함께 뒤에서 받는다.
 *
 * 숲가의 밤을 5칸 × 6줄로 본다. 위(0줄)가 숲, 아래(5줄) 너머가 마을이다. 내 차례에 일손을 써서 울타리·덫·등불을 놓거나
 * 돌을 던지고, 차례를 넘기면 이웃과 펫이 움직인 다음 적이 한 걸음씩 내려온다. 마을에 닿은 적은 마을 등불을 끄고 사라진다.
 * 우연은 누가 어느 줄로 오는지뿐이고 다음 차례에 올 자리는 미리 보인다. 시간 제한은 없다.
 */
import type { WatchConfig } from '../data/schema';
import { createRng } from './rng';
import { WATCH_LIGHTS } from './watchNight';

export const COLS = 5;
export const ROWS = 6;
/** 여기부터는 마을 불빛이 닿아 늘 보인다 */
export const NEAR_ROW = 3;
export const MAX_LAMPS = 3;
const GONG_REST = 4;
/** 마지막 적이 온 뒤 날이 밝기까지 */
const DAWN = 5;

export type FoeKind = keyof WatchConfig['foes'];
export type PieceKind = 'fence' | 'trap' | 'lamp';
/** 거드는 이웃의 재주 */
export type HelpKind = WatchConfig['helpers'][number]['help'] | 'pet';

export interface Helper {
  id: string;
  help: HelpKind;
  /** 펫만: 무는 힘 1~3 */
  power: number;
}
export interface WatchSetup {
  seed: string;
  level: WatchConfig['levels'][number];
  foes: WatchConfig['foes'];
  helpers: Helper[];
  /** 밤이 오기 전에 세워 둘 수 있는 것의 수 */
  prep: number;
}
export interface Foe {
  no: number;
  kind: FoeKind;
  hp: number;
  c: number;
  /** -1이면 아직 숲속(다음 차례에 나온다) */
  r: number;
}
export type Thing =
  | { kind: 'fence'; hp: number; c: number; r: number }
  | { kind: 'trap' | 'lamp'; c: number; r: number }
  | { kind: 'helper'; helper: Helper; hp: number; c: number; r: number };
/** 화면이 보여 줄 일 */
export type WatchEvent =
  | { type: 'hit'; c: number; r: number; damage: number; by: 'stone' | 'trap' | HelpKind }
  | { type: 'down'; c: number; r: number; kind: FoeKind }
  | { type: 'break'; c: number; r: number; what: Thing['kind'] }
  | { type: 'push'; no: number }
  | { type: 'reach'; c: number; kind: FoeKind }
  | { type: 'gong' };

export interface WatchGame {
  setup: WatchSetup;
  phase: 'prep' | 'night' | 'won' | 'lost';
  prep: number;
  waiting: Helper[];
  turn: number;
  hands: number;
  lights: number;
  gongAt: number;
  foes: Foe[];
  things: Thing[];
  events: WatchEvent[];
}

export type WatchAct =
  | { type: PieceKind; c: number; r: number }
  | { type: 'helper'; id: string; c: number; r: number }
  | { type: 'stone'; c: number; r: number }
  /** 밤이 오기 전에만: 놓은 것을 도로 든다 */
  | { type: 'back'; c: number; r: number }
  | { type: 'gong' }
  | { type: 'next' };

/** 이 밤에 오는 적: 차례마다 누가 어느 줄로 오는지. 처음부터 다 정해져 있다 */
export function wavesOf(setup: WatchSetup): { turn: number; c: number; kind: FoeKind }[] {
  const { level, seed } = setup;
  const rng = createRng(seed, 'watch');
  const bag = level.come.flatMap(({ foe, count }) => Array.from({ length: count }, () => foe));
  const order: FoeKind[] = [];
  while (bag.length > 0) order.push(...bag.splice(rng.int(0, bag.length - 1), 1));
  const out: { turn: number; c: number; kind: FoeKind }[] = [];
  const used = new Set<string>();
  order.forEach((kind, i) => {
    // 고르게 나누되 뒤로 갈수록 조금 촘촘하다
    let turn = Math.floor(((i + rng.next() * 0.8) / order.length) ** 0.85 * level.turns);
    let c = rng.int(0, COLS - 1);
    while (used.has(`${turn}/${c}`)) {
      c = (c + 1) % COLS;
      if (rng.chance(0.2)) turn++;
    }
    used.add(`${turn}/${c}`);
    out.push({ turn, c, kind });
  });
  if (level.boss) out.push({ turn: level.turns, c: rng.int(1, COLS - 2), kind: level.boss });
  return out.sort((a, b) => a.turn - b.turn);
}

const at = <T extends { c: number; r: number }>(list: readonly T[], c: number, r: number) =>
  list.find((x) => x.c === c && x.r === r);
export const thingAt = (g: WatchGame, c: number, r: number) => at(g.things, c, r);
export const foeAt = (g: WatchGame, c: number, r: number) => at(g.foes, c, r);

const helping = (g: WatchGame, help: HelpKind) =>
  g.things.flatMap((t) => (t.kind === 'helper' && t.helper.help === help ? [t] : []));

/** 등불이나 횃불 든 이웃이 비추는 칸 */
export const isLit = (g: WatchGame, c: number, r: number): boolean =>
  g.things.some((t) => t.kind === 'lamp' && Math.abs(t.c - c) <= 1 && Math.abs(t.r - r) <= 1) ||
  helping(g, 'light').some((t) => Math.abs(t.r - r) <= 1);
/** 누구인지 보이는지. 어두운 숲가에서는 눈만 반짝인다 */
export const isSeen = (g: WatchGame, f: Pick<Foe, 'c' | 'r'>): boolean =>
  f.r >= NEAR_ROW || isLit(g, f.c, Math.max(0, f.r));

export const handsOf = (g: WatchGame): number => 2 + helping(g, 'food').length;
/** 날이 밝기까지 남은 차례. 날이 밝으면 모두 숲으로 돌아간다 */
export const toDawn = (g: WatchGame): number => Math.max(0, g.setup.level.turns + DAWN - g.turn);
export const gongRest = (g: WatchGame): number => Math.max(0, g.gongAt - g.turn);

const comers = (setup: WatchSetup, turn: number): Foe[] =>
  wavesOf(setup).flatMap((w, no) =>
    w.turn === turn ? [{ no, kind: w.kind, hp: setup.foes[w.kind].hp, c: w.c, r: -1 }] : [],
  );

export const startWatch = (setup: WatchSetup): WatchGame => ({
  setup,
  phase: 'prep',
  prep: setup.prep,
  waiting: [...setup.helpers],
  turn: 0,
  hands: 0,
  lights: WATCH_LIGHTS,
  gongAt: 0,
  foes: comers(setup, 0),
  things: [],
  events: [],
});

const inside = (c: number, r: number) => c >= 0 && c < COLS && r >= 1 && r < ROWS;

export function canDo(g: WatchGame, a: WatchAct): boolean {
  if (g.phase === 'won' || g.phase === 'lost') return false;
  if (a.type === 'next') return true;
  if (a.type === 'back') return g.phase === 'prep' && !!thingAt(g, a.c, a.r);
  if (a.type === 'gong') return g.phase === 'night' && g.hands > 0 && gongRest(g) === 0;
  if (a.type === 'stone') {
    const f = foeAt(g, a.c, a.r);
    return g.phase === 'night' && g.hands > 0 && !!f && isSeen(g, f);
  }
  const free = inside(a.c, a.r) && !thingAt(g, a.c, a.r) && !foeAt(g, a.c, a.r);
  if (a.type === 'helper')
    return g.phase === 'prep' && free && g.waiting.some((h) => h.id === a.id);
  if (a.type === 'lamp' && g.things.filter((t) => t.kind === 'lamp').length >= MAX_LAMPS)
    return false;
  return free && (g.phase === 'prep' ? g.prep > 0 : g.hands > 0);
}

const FENCE_HP = 3;
const HELPER_HP = 3;

export function act(before: WatchGame, a: WatchAct): WatchGame {
  if (!canDo(before, a)) return before;
  const g: WatchGame = { ...structuredClone(before), events: [] };
  if (a.type === 'next') return next(g);
  if (a.type === 'back') {
    const t = thingAt(g, a.c, a.r)!;
    g.things = g.things.filter((x) => x !== t);
    if (t.kind === 'helper') g.waiting.unshift(t.helper);
    else g.prep++;
    return g;
  }
  if (a.type === 'helper') {
    const i = g.waiting.findIndex((h) => h.id === a.id);
    const [helper] = g.waiting.splice(i, 1);
    g.things.push({ kind: 'helper', helper: helper!, hp: HELPER_HP, c: a.c, r: a.r });
    return g;
  }
  if (g.phase === 'prep') g.prep--;
  else g.hands--;
  if (a.type === 'gong') {
    g.gongAt = g.turn + GONG_REST;
    g.events.push({ type: 'gong' });
    // 뒤에 선 적부터 물러나야 앞의 적이 물러날 자리가 난다
    for (const f of [...g.foes].sort((x, y) => x.r - y.r)) if (f.r >= 0) push(g, f);
  } else if (a.type === 'stone') hurt(g, foeAt(g, a.c, a.r)!, 1, 'stone');
  else if (a.type === 'fence')
    g.things.push({
      kind: 'fence',
      hp: FENCE_HP + (g.setup.helpers.some((h) => h.help === 'mend') ? 1 : 0),
      c: a.c,
      r: a.r,
    });
  else g.things.push({ kind: a.type, c: a.c, r: a.r });
  return g;
}

function hurt(g: WatchGame, f: Foe, damage: number, by: 'stone' | 'trap' | HelpKind) {
  f.hp -= damage;
  g.events.push({ type: 'hit', c: f.c, r: f.r, damage, by });
  if (f.hp > 0) return;
  g.foes = g.foes.filter((x) => x !== f);
  g.events.push({ type: 'down', c: f.c, r: f.r, kind: f.kind });
}
/** 한 줄 물러난다. 뒤가 막혔으면 그대로 */
function push(g: WatchGame, f: Foe) {
  if (f.r < 1 || foeAt(g, f.c, f.r - 1) || thingAt(g, f.c, f.r - 1)) return;
  f.r--;
  g.events.push({ type: 'push', no: f.no });
}
const near = (t: { c: number; r: number }, f: Foe) =>
  f.r >= 0 && Math.max(Math.abs(t.c - f.c), Math.abs(t.r - f.r)) === 1;
/** 마을에 가까운 적부터 */
const closest = (list: Foe[]) => [...list].sort((a, b) => b.r - a.r || a.c - b.c)[0];

function help(g: WatchGame) {
  for (const t of g.things) {
    if (t.kind !== 'helper') continue;
    const by = t.helper.help;
    const ahead = () => closest(g.foes.filter((f) => f.c === t.c && f.r >= 0 && f.r < t.r));
    const beside = () => g.foes.filter((f) => near(t, f));
    if (by === 'shoot') {
      const f = ahead();
      if (f) hurt(g, f, 1, by);
    } else if (by === 'smash') {
      for (const f of beside()) hurt(g, f, 1, by);
    } else if (by === 'pet') {
      const f = closest(beside());
      if (f) hurt(g, f, t.helper.power, by);
    } else if (by === 'talk') {
      const f = ahead();
      if (f && g.turn % 2 === 1) push(g, f);
    } else if (by === 'mend')
      for (const w of g.things)
        if (w.kind === 'fence' && Math.abs(w.c - t.c) <= 1 && Math.abs(w.r - t.r) <= 1)
          w.hp = Math.min(FENCE_HP + 1, w.hp + 1);
  }
}

/** 연기에 막혔거나 그물에 걸려 이번에 못 움직이는지 */
const isHeld = (g: WatchGame, f: Foe): boolean =>
  helping(g, 'net').some((t) => closest(g.foes.filter((x) => near(t, x))) === f) ||
  (g.turn % 2 === 1 && helping(g, 'smoke').some((t) => near(t, f)));

function step(g: WatchGame, f: Foe): boolean {
  const { trait, bite } = g.setup.foes[f.kind];
  const r = f.r + 1;
  if (r >= ROWS) {
    g.foes = g.foes.filter((x) => x !== f);
    g.lights -= bite > 2 ? 2 : 1;
    g.events.push({ type: 'reach', c: f.c, kind: f.kind });
    return false;
  }
  // 나는 것은 불빛에 들어가지 못하고 어두운 옆줄로 비켜 간다
  if (trait === 'fly' && isLit(g, f.c, r)) {
    const side = [f.c - 1, f.c + 1].find(
      (c) => c >= 0 && c < COLS && !isLit(g, c, r) && !foeAt(g, c, Math.max(0, f.r)),
    );
    if (side !== undefined && f.r >= 0) f.c = side;
    return false;
  }
  if (foeAt(g, f.c, r)) return false;
  const thing = thingAt(g, f.c, r);
  if (thing && trait === 'douse' && thing.kind === 'lamp') {
    g.things = g.things.filter((t) => t !== thing);
    g.events.push({ type: 'break', c: f.c, r, what: 'lamp' });
    return false;
  }
  const over =
    !thing ||
    thing.kind === 'lamp' ||
    trait === 'fly' ||
    (thing.kind === 'fence' && trait === 'climb');
  if (!over && (thing.kind === 'fence' || thing.kind === 'helper')) {
    thing.hp -= bite;
    if (thing.hp <= 0) {
      g.things = g.things.filter((t) => t !== thing);
      g.events.push({ type: 'break', c: f.c, r, what: thing.kind });
    }
    return false;
  }
  f.r = r;
  if (thing?.kind !== 'trap' || trait === 'fly') return true;
  g.things = g.things.filter((t) => t !== thing);
  hurt(g, f, 2, 'trap');
  return false;
}

/** 차례를 넘긴다: 이웃과 펫 → 적 → 새로 오는 적 */
function next(g: WatchGame): WatchGame {
  if (g.phase === 'prep') return { ...g, phase: 'night', hands: handsOf(g) };
  help(g);
  for (const f of [...g.foes].sort((a, b) => b.r - a.r)) {
    if (!g.foes.includes(f) || isHeld(g, f)) continue;
    for (let i = 0; i < g.setup.foes[f.kind].steps; i++) if (!step(g, f)) break;
  }
  g.lights = Math.max(0, g.lights);
  g.turn++;
  g.foes.push(...comers(g.setup, g.turn).filter((f) => !foeAt(g, f.c, -1)));
  if (g.lights <= 0) g.phase = 'lost';
  else if (toDawn(g) === 0 || (toDawn(g) < DAWN && g.foes.length === 0)) g.phase = 'won';
  g.hands = handsOf(g);
  return g;
}
