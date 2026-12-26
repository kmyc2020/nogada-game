/** 오늘 이 숲의 주인은 어떤 모습인가(M9-98): 내 힘과 상처와 날짜에서 뽑아 화면에 건넨다. 저장하지 않는다 */
import type { FieldDef, GameData } from '../data';
import { combatOf } from '../data/foes';
import { doorBoss, doorOpensOn } from './field';
import { squadFor, meNow } from './mates';
import type { GameState } from './state';
import { canHold, HAULED, hurtNow, rootReady, wildOf, type LordDef } from './wild';

export type LordRank = 1 | 2 | 3 | 4 | 5;
export interface LordPlan {
  def: LordDef;
  rank: LordRank;
  /** 이 단계로 처음 마주친다 */
  fresh: boolean;
  /** 진짜 최대 체력과 다친 몫 */
  hp: number;
  hurt: number;
  /** none = 이겨서 숲에 없다, sign = 처음 온 날이라 기척뿐, here = 돌아다닌다 */
  at: 'none' | 'sign' | 'here';
  /** 오늘 뽑을 수 있는 자리 */
  ready: boolean[];
  hold: number;
  /** 아직 산삼을 지고 나와 본 적이 없다 */
  teach: boolean;
}
/** 가볍게 치는 것은 1초에 이만큼 */
const HITS = 1.8;

/** 지금의 나와 펫들이 쉬지 않고 때리면 이기는 데 걸리는 시간(초) */
export function secondsToBeat(state: GameState, data: GameData, hp: number): number {
  const me = meNow(state, data);
  if (!me) return Infinity;
  const mates = squadFor(state, data, me)?.mates ?? [];
  const bites = mates.reduce(
    (n, { def, down }) => n + (down ? 0 : def.bite / (def.biteMs / 1000)),
    0,
  );
  return hp / (me.light * HITS + bites);
}
export function rankOf(sec: number, ranks: LordDef['ranks']): LordRank {
  return (1 + ranks.filter((n) => sec < n).length) as LordRank;
}

export function lordPlan(state: GameState, data: GameData, field: FieldDef): LordPlan | null {
  const def = field.owner;
  const door = def && field.doors.find((d) => d.id === def.door);
  if (!door || state.fields.out?.abyss) return null;
  const today = state.clock.day;
  const r = wildOf(state, field.id);
  const boss = doorBoss(state, data, field, door);
  const enemy = combatOf(data.combat).enemies.find((e) => e.id === boss.foeId)!;
  const hp = Math.round(enemy.hp * boss.hp);
  const rank = rankOf(secondsToBeat(state, data, hp), def.ranks);
  const away = doorOpensOn(state, data, door) !== null;
  return {
    def,
    rank,
    fresh: rank > r.rank,
    hp,
    hurt: hurtNow(r, today),
    at: away ? 'none' : r.seen === 0 || r.seen === today ? 'sign' : 'here',
    ready: def.roots.map((_, i) => rootReady(r, def, i, today)),
    hold: canHold(state, def),
    teach: !state.stats[HAULED],
  };
}
