/** 끝없는 굴 봇(M8-11a): 화면과 같은 행동으로 한 층씩 내려가 어디까지 버티는지 본다 */
import { abyssCombat, abyssOf, boonOffer, isBossFloor } from '../src/core/abyss';
import type { Action } from '../src/core/actions';
import { withTrait } from '../src/core/duel';
import { withShape } from '../src/core/forge';
import { foodHeal } from '../src/core/explore';
import { fieldTripFor } from '../src/core/fieldPlan';
import { standIn } from '../src/core/field.testkit';
import { maxHpOf } from '../src/core/field';
import { addToInventory } from '../src/core/inventory';
import { reduce } from '../src/core/reducer';
import { createInitialState, type GameState } from '../src/core/state';
import type { GameData, SelfStat } from '../src/data';
import { combatOf } from '../src/data/foes';
import { playDuel, type DuelSkill } from './duelBot';

export interface DiverKit {
  weapon: string;
  armor: string;
  plus: number;
  points: Partial<Record<SelfStat, number>>;
  /** 깨어난 전설 장비 */
  awake?: boolean;
}
export interface DiveLog {
  /** 끝까지 비운 층 */
  cleared: number;
  /** 보스마다 싸운 시간(초) */
  bosses: Record<number, number>;
  /** 마지막 싸움이 끝난 모습: 고비, 남은 체력의 몫(적), 맞은 수, 내 최대 체력 */
  last?: { stage: number; foe: number; hits: number; maxHp: number };
  /** 보통 층 하나를 비우는 데 걸린 싸움 시간(초) */
  floorSec: Record<number, number>;
}

function ready(data: GameData, kit: DiverKit, seed: string, start: number): GameState {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g6';
  s.player.regionId = 'region.meonmul';
  for (const id of [kit.weapon, kit.armor]) {
    s.tools.owned.push(id);
    s.tools.equipped[data.toolById[id]!.slot] = id;
    s.gear.plus[id] = kit.plus;
    if (kit.awake) s.gear.awake.push(id);
  }
  Object.assign(s.self.points, kit.points);
  s.fields.doors['door.charcoal'] = 1;
  s.fields.abyss = start - 1;
  const food = 'supply.herbtea';
  addToInventory(s.inventory, food, 60);
  const out = standIn(s, data, data.fieldById[data.abyss.at]!);
  out.fields.out!.hp = maxHpOf(out, data);
  out.fields.out!.belt = Array(4).fill(food);
  return out;
}

/** 싸움에 듣는 힘부터 고른다(사람이 고를 만한 차례) */
const LIKES = [
  ...['attack', 'hp', 'guard', 'burst', 'twin', 'turtle', 'mist', 'well', 'blaze', 'range'],
  ...['ward', 'arc', 'light', 'heavy', 'fang', 'spring', 'open', 'finish', 'calm', 'leech'],
  ...['endure', 'cooldown'],
];
const like = (stat: string) => (LIKES.includes(stat) ? LIKES.indexOf(stat) : LIKES.length);

/** 지금 층에 남은 첫 적과 싸운다 */
function fight(data: GameData, state: GameState, skill: DuelSkill) {
  const trip = fieldTripFor(state, data)!;
  const foe = trip.doors[0] ?? trip.foes[0]!;
  const { fighter } = trip;
  const config = withShape(
    withTrait(combatOf(abyssCombat(state, data)), fighter.trait),
    fighter.shape,
  );
  const foods = trip.belt.map((itemId) => ({
    itemId,
    emoji: '',
    heal: Math.round(foodHeal(data, itemId) * fighter.foodMul),
  }));
  return playDuel(
    {
      config,
      seed: `${trip.seed}/${foe.foeId}/${trip.foes.length}`,
      enemyId: foe.foeId,
      weaponId: fighter.weaponId,
      gearId: '',
      foe: { hp: foe.hp, damage: foe.damage },
      kit: {
        hp: trip.hp,
        maxHp: fighter.maxHp,
        attackMul: fighter.attackMul,
        foods,
        bombs: 0,
        pet: null,
        talents: fighter.talents,
        trap: false,
        vital: false,
      },
    },
    skill,
  );
}

export function dive(
  data: GameData,
  kit: DiverKit,
  skill: DuelSkill,
  seed: string,
  start: number,
  end: number,
): DiveLog {
  let state = ready(data, kit, seed, start);
  const act = (action: Action) => {
    const r = reduce(state, action, data);
    const no = r.events.find((e) => e.type === 'action/rejected');
    if (no) throw new Error(`${action.type} ${JSON.stringify(no)}`);
    state = r.state;
  };
  const choose = () =>
    boonOffer(state, data).sort((a, b) => like(a.stat) - like(b.stat))[0]?.id ?? null;
  act({ type: 'abyss/enter', floor: start });
  while (abyssOf(state)!.picks > 0) act({ type: 'abyss/pick', boon: choose()! });
  const log: DiveLog = { cleared: start - 1, bosses: {}, floorSec: {} };
  for (let floor = start; floor <= end; floor++) {
    // 하루가 저물면 야영하고 이어 내려간다
    if (state.clock.hour >= 20) act({ type: 'field/camp' });
    const boss = isBossFloor(data.abyss, floor);
    let sec = 0;
    for (;;) {
      const trip = fieldTripFor(state, data)!;
      const foe = trip.doors[0] ?? trip.foes[0];
      if (!foe) break;
      const s = fight(data, state, skill);
      sec += s.t / 1000;
      log.last = {
        stage: s.foe.stage,
        foe: s.foe.hp / s.foe.maxHp,
        hits: s.hitsTaken,
        maxHp: s.me.maxHp,
      };
      const won = s.outcome === 'won';
      if (!won) {
        if (boss) log.bosses[floor] = sec;
        return log;
      }
      const result = {
        outcome: 'won' as const,
        hp: s.me.hp,
        ate: trip.belt.length - s.me.food,
        bombs: 0,
      };
      act(
        trip.doors[0]
          ? { type: 'field/door', door: trip.doors[0].id, result }
          : { type: 'field/fight', foe: trip.foes[0]!.index, result },
      );
    }
    (boss ? log.bosses : log.floorSec)[floor] = sec;
    log.cleared = floor;
    if (floor < end) act({ type: 'abyss/down', boon: choose() });
  }
  return log;
}

/** 다섯 문 이어 달리기(M8-11b): 이긴 문의 수, 맞은 수, 문마다 싸운 시간(초) */
export function race(data: GameData, kit: DiverKit, skill: DuelSkill, seed: string) {
  let state = structuredClone(ready(data, kit, seed, 1));
  for (const { doors } of data.fields.fields)
    for (const d of doors) if (d.guard?.rank === 'final') state.fields.doors[d.id] = 1;
  const act = (action: Action) => {
    const r = reduce(state, action, data);
    const no = r.events.find((e) => e.type === 'action/rejected');
    if (no) throw new Error(`${action.type} ${JSON.stringify(no)}`);
    state = r.state;
  };
  act({ type: 'abyss/trial' });
  const secs: number[] = [];
  let hits = 0;
  for (let n = 1; ; n++) {
    const trip = fieldTripFor(state, data)!;
    const s = fight(data, state, skill);
    secs.push(Math.round(s.t / 1000));
    hits += s.hitsTaken;
    if (s.outcome !== 'won') return { passed: n - 1, hits, secs };
    const result = {
      outcome: 'won' as const,
      hp: s.me.hp,
      ate: trip.belt.length - s.me.food,
      bombs: 0,
      hits: s.hitsTaken,
    };
    act({ type: 'field/door', door: trip.doors[0]!.id, result });
    if (n === data.abyss.trial.foes.length) return { passed: n, hits, secs };
    act({ type: 'abyss/down', boon: null });
  }
}
