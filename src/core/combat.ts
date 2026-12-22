/**
 * 턴제 전투 규칙 (PLAN §4.9, M5-01). 순수 함수만 있고 GameState를 건드리지 않는다.
 *
 * 한 차례: 적이 이번에 할 행동이 먼저 보인다 → 플레이어가 하나를 고른다 → 플레이어 행동, 적 행동 순으로 처리.
 * 무작위는 적이 다음에 고를 '행동 묶음'뿐이고 시드로 정해진다. 피해에는 운이 없다.
 */
import type {
  CombatConfig,
  CombatEnemy,
  CombatGear,
  CombatKit,
  CombatMove,
  CombatWeapon,
} from '../data/schema';
import { createRng } from './rng';

export type CombatAction =
  { type: 'strike' } | { type: 'gather' } | { type: 'block' } | { type: 'kit'; kitId: string };

export interface CombatSetup {
  seed: string;
  enemyId: string;
  weaponId: string;
  gearId: string;
}

export interface CombatState {
  setup: CombatSetup;
  /** 지금 차례(1부터) */
  turn: number;
  hp: number;
  enemyHp: number;
  /** 모은 힘 */
  power: number;
  /** 연달아 친 횟수 */
  combo: number;
  /** 적이 비틀거려 이번 차례에 빈틈이 있다 */
  staggered: boolean;
  /** 남은 준비물 */
  kit: Record<string, number>;
  /** 이번 묶음에서 앞으로 할 행동. 맨 앞이 이번 차례 */
  queue: string[];
  /** 지금까지 시작한 묶음 수(난수 키) */
  phraseCount: number;
  /** 직전 묶음의 번호(같은 묶음이 바로 이어지지 않게) */
  lastPhrase: number;
  enraged: boolean;
  outcome: 'playing' | 'won' | 'lost';
}

/** 한 차례에 일어난 일(화면 표시용) */
export interface CombatTurn {
  action: CombatAction;
  moveId: string;
  /** 플레이어가 준 피해 */
  dealt: number;
  /** 빈틈을 때려 피해가 커졌다 */
  onOpening: boolean;
  /** 웅크림이 줄인 피해 */
  guarded: number;
  /** 플레이어가 받은 피해(가시 포함) */
  taken: number;
  /** 막기가 줄인 피해 */
  blocked: number;
  healed: number;
  enemyHealed: number;
  /** 적의 행동을 끊었다 */
  broke: boolean;
  /** 막아서 적이 비틀거린다(다음 차례 빈틈) */
  staggers: boolean;
  /** 크게 맞아 모은 힘이 흩어졌다 */
  scattered: boolean;
  /** 이번 차례에 적이 화났다 */
  enraged: boolean;
}

function find<T extends { id: string }>(list: readonly T[], id: string): T {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(`없는 전투 데이터입니다: ${id}`);
  return found;
}

export const weaponOf = (c: CombatConfig, s: CombatState): CombatWeapon =>
  find(c.weapons, s.setup.weaponId);
export const gearOf = (c: CombatConfig, s: CombatState): CombatGear =>
  find(c.gears, s.setup.gearId);
export const enemyOf = (c: CombatConfig, s: CombatState): CombatEnemy =>
  find(c.enemies, s.setup.enemyId);
export const maxPower = (weapon: CombatWeapon) => weapon.damage.length - 1;

/** 적이 이번 차례에 할 행동 */
export function currentMove(c: CombatConfig, s: CombatState): CombatMove {
  return find(enemyOf(c, s).moves, s.queue[0]!);
}

/** 이번 차례에 적에게 빈틈이 있는가 */
export const hasOpening = (move: CombatMove, s: CombatState) => s.staggered || move.open === true;

/** 다음 행동 묶음을 고른다 */
function nextPhrase(enemy: CombatEnemy, s: CombatState): void {
  const phrases = s.enraged && enemy.rage ? enemy.rage.phrases : enemy.phrases;
  const rng = createRng(s.setup.seed, 'combat', enemy.id, s.phraseCount);
  const only = phrases.length === 1;
  const index = rng.weightedIndex(
    phrases.map((p, i) => (!only && i === s.lastPhrase ? 0 : p.weight)),
  );
  s.queue = [...phrases[index]!.moves];
  s.lastPhrase = index;
  s.phraseCount += 1;
}

export function startCombat(c: CombatConfig, setup: CombatSetup): CombatState {
  const enemy = find(c.enemies, setup.enemyId);
  find(c.weapons, setup.weaponId);
  const s: CombatState = {
    setup,
    turn: 1,
    hp: find(c.gears, setup.gearId).hp,
    enemyHp: enemy.hp,
    power: 0,
    combo: 0,
    staggered: false,
    kit: Object.fromEntries(c.kit.map((k) => [k.id, k.count])),
    queue: [],
    phraseCount: 0,
    lastPhrase: -1,
    enraged: false,
    outcome: 'playing',
  };
  nextPhrase(enemy, s);
  return s;
}

/** 지금 고를 수 있는 행동인가 */
export function canAct(c: CombatConfig, s: CombatState, action: CombatAction): boolean {
  if (s.outcome !== 'playing') return false;
  if (action.type === 'gather') return s.power < maxPower(weaponOf(c, s));
  if (action.type === 'kit') {
    const kit = c.kit.find((k) => k.id === action.kitId);
    if (!kit || (s.kit[kit.id] ?? 0) <= 0) return false;
    // 체력이 가득하면 먹을 이유가 없다(실수 방지)
    return !(kit.heal && !kit.damage && s.hp >= gearOf(c, s).hp);
  }
  return true;
}

/** 한 차례를 처리한다. 고를 수 없는 행동이면 null. 원래 상태는 바꾸지 않는다 */
export function act(
  c: CombatConfig,
  prev: CombatState,
  action: CombatAction,
): { state: CombatState; turn: CombatTurn } | null {
  if (!canAct(c, prev, action)) return null;
  const s: CombatState = { ...prev, kit: { ...prev.kit }, queue: [...prev.queue] };
  const weapon = weaponOf(c, s);
  const gear = gearOf(c, s);
  const enemy = enemyOf(c, s);
  const move = currentMove(c, s);
  const t: CombatTurn = {
    action,
    moveId: move.id,
    dealt: 0,
    onOpening: false,
    guarded: 0,
    taken: 0,
    blocked: 0,
    healed: 0,
    enemyHealed: 0,
    broke: false,
    staggers: false,
    scattered: false,
    enraged: false,
  };
  const opening = hasOpening(move, s);
  s.staggered = false;
  const hurt = (n: number) => {
    const lost = Math.min(s.hp, n);
    s.hp -= lost;
    t.taken += lost;
  };

  // ① 플레이어
  if (action.type === 'strike') {
    const combo = weapon.combo ? Math.min(weapon.combo.max, s.combo * weapon.combo.add) : 0;
    let dmg = Math.round(
      (weapon.damage[s.power]! + combo) * gear.attackMul * (opening ? c.player.openMul : 1),
    );
    t.onOpening = opening;
    const pierces = weapon.pierceAt !== undefined && s.power >= weapon.pierceAt;
    if (move.guard && !pierces) {
      t.guarded = Math.min(dmg, move.guard);
      dmg -= t.guarded;
    }
    t.dealt = dmg;
    s.power = 0;
    s.combo += 1;
    if (move.thorns && !pierces) hurt(move.thorns);
  } else {
    // 막는 동안에는 흐름이 이어진다. 힘을 모으거나 준비물을 쓰면 끊긴다
    if (action.type !== 'block') s.combo = 0;
    if (action.type === 'gather') s.power += 1;
    if (action.type === 'kit') {
      const kit: CombatKit = find(c.kit, action.kitId);
      s.kit[kit.id]! -= 1;
      if (kit.heal) {
        t.healed = Math.min(kit.heal, gear.hp - s.hp);
        s.hp += t.healed;
      }
      if (kit.damage) t.dealt = kit.damage;
    }
  }
  const breaks = move.breakAt !== undefined && t.dealt >= move.breakAt;
  t.dealt = Math.min(t.dealt, s.enemyHp);
  s.enemyHp -= t.dealt;
  if (s.enemyHp <= 0) {
    s.outcome = 'won';
    return { state: s, turn: t };
  }

  // ② 적
  if (move.attack) {
    const raw = move.attack.damage * move.attack.times;
    if (action.type === 'block') {
      const block = c.player.block + gear.blockAdd + (weapon.blockAdd ?? 0);
      t.blocked = Math.min(raw, block);
      t.staggers = move.big === true || weapon.blockStagger === true;
      s.staggered = t.staggers;
    } else if (move.big && s.power > 0) {
      s.power -= 1;
      t.scattered = true;
    }
    hurt(raw - t.blocked);
  }
  if (move.heal) {
    t.enemyHealed = Math.min(move.heal, enemy.hp - s.enemyHp);
    s.enemyHp += t.enemyHealed;
  }
  if (s.hp <= 0) {
    s.outcome = 'lost';
    return { state: s, turn: t };
  }

  // ③ 다음 차례 준비
  s.turn += 1;
  if (enemy.rage && !s.enraged && s.enemyHp <= enemy.hp * enemy.rage.below) {
    s.enraged = true;
    // 화나면 묶음 목록이 바뀌므로 직전 번호는 의미가 없다
    s.lastPhrase = -1;
    t.enraged = true;
  }
  if (breaks) {
    t.broke = true;
    s.queue = [enemy.stumble];
  } else {
    s.queue.shift();
  }
  if (s.queue.length === 0) nextPhrase(enemy, s);
  return { state: s, turn: t };
}

/** 고르기 전에 보여 줄 결과(피해에 운이 없으므로 정확하다). 고를 수 없으면 null */
export const previewAction = (c: CombatConfig, s: CombatState, action: CombatAction) =>
  act(c, s, action)?.turn ?? null;
