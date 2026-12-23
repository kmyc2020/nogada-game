/** 탐험 봇(M5-04): 실력별 전투 봇으로 산길 하나를 끝까지 간다. 규칙은 화면과 같은 코어 함수 */
import { withTrait } from '../src/core/duel';
import {
  makeExplorePlan,
  replayExplore,
  type ExplorePlan,
  type ExploreResult,
} from '../src/core/jobs/explore';
import { foodHeal } from '../src/core/explore';
import { createRng } from '../src/core/rng';
import { createInitialState, type GameState } from '../src/core/state';
import type { GameData, SelfStat } from '../src/data';
import { playDuel, type DuelSkill } from './duelBot';

export interface Outfit {
  weapon: string;
  weaponPlus?: number;
  armor?: string;
  armorPlus?: number;
  foods: string[];
  bombs?: number;
  /** 데려가는 동료와 단계(M5-05) */
  pet?: string;
  petLevel?: number;
  /** 찍은 스탯(M8-07b) */
  points?: Partial<Record<SelfStat, number>>;
}

export interface Expedition {
  plan: ExplorePlan;
  result: ExploreResult;
  /** 싸운 시간(ms) */
  ms: number;
  /** 얻은 물건의 기준가 합과 쓴 준비물 값(파는 값) */
  value: number;
  cost: number;
  rare: boolean;
}

/** 차림을 갖춘 새 상태 */
export function outfitState(data: GameData, outfit: Outfit, seed: string): GameState {
  const state = structuredClone(createInitialState(data, { seed, now: 0 }));
  for (const id of [outfit.weapon, outfit.armor]) {
    if (!id) continue;
    state.tools.owned.push(id);
    state.tools.equipped[data.toolById[id]!.slot] = id;
  }
  Object.assign(state.self.points, outfit.points);
  state.gear.plus[outfit.weapon] = outfit.weaponPlus ?? 0;
  if (outfit.armor) state.gear.plus[outfit.armor] = outfit.armorPlus ?? 0;
  // 동물은 모두 친해진 뒤로 본다(만남 길이 없는 길을 잰다)
  for (const p of data.pets.pets)
    state.pets.friends[p.id] = {
      bond: p.meet.gifts,
      exp: p.id === outfit.pet ? (data.pets.grow[(outfit.petLevel ?? 1) - 2] ?? 0) : 0,
    };
  state.pets.with = outfit.pet ?? null;
  return state;
}

/** 갈림길 고르기: 다쳤으면 모닥불, 아니면 싸우거나(brave) 줍는다 */
export type Taste = 'brave' | 'careful' | 'any';

export function runExpedition(
  data: GameData,
  siteId: string,
  outfit: Outfit,
  skill: DuelSkill,
  seed: string,
  taste: Taste = 'any',
): Expedition {
  const state = outfitState(data, outfit, seed);
  const plan = makeExplorePlan(state, data, siteId, 1, 8)!;
  const { result, ms } = playTrip(data, plan, {
    skill,
    seed,
    taste,
    foods: outfit.foods,
    bombs: outfit.bombs ?? 0,
  });
  const replay = replayExplore(data, plan, result);
  if (!replay) throw new Error('탐험 봇의 결과가 규칙과 맞지 않습니다');
  const price = (id: string) => data.supplyByItem[id]?.price ?? data.itemById[id]!.basePrice;
  return {
    plan,
    result,
    ms,
    value: [...replay.items].reduce((n, [id, q]) => n + data.itemById[id]!.basePrice * q, 0),
    cost: result.used.reduce((n, u) => n + price(u.itemId) * u.qty, 0),
    rare: replay.trip.rare,
  };
}

export interface TripOptions {
  skill: DuelSkill;
  seed: string;
  taste?: Taste;
  foods: readonly string[];
  bombs?: number;
  /** 지름길로 시작하는 갈림길 */
  start?: number;
  /** 동물마다 건넬 먹이(있는 것만) */
  treats?: Readonly<Record<string, string | null>>;
}

/** 산길 계획 하나를 끝까지 가 본다. 경제 시뮬의 탐험도 이 함수로 한다(M5-08) */
export function playTrip(
  data: GameData,
  plan: ExplorePlan,
  opts: TripOptions,
): { result: ExploreResult; ms: number } {
  const { skill, seed, taste = 'any', start = 0 } = opts;
  const rng = createRng(seed, 'explore-bot');
  let hp = plan.maxHp;
  let foods = [...opts.foods];
  let bombs = opts.bombs ?? 0;
  let ms = 0;
  const used = new Map<string, number>();
  const healOf = (id: string) => Math.round(foodHeal(data, id) * plan.foodMul);
  const use = (id: string, n = 1) => n > 0 && used.set(id, (used.get(id) ?? 0) + n);
  const result: ExploreResult = {
    start,
    path: [],
    done: [],
    used: [],
    gifts: [],
    outcome: 'home',
  };

  for (const [i, stage] of plan.stages.entries()) {
    if (i < start) continue;
    const hurt = hp < plan.maxHp * 0.7;
    const want = (kind: string) => stage.findIndex((p) => p.kind === kind);
    let choice = rng.int(0, stage.length - 1);
    if (hurt && want('rest') >= 0) choice = want('rest');
    else if (taste === 'brave' && want('fight') >= 0) choice = want('fight');
    else if (taste === 'careful' && want('gather') >= 0) choice = want('gather');
    // 새 동물은 좋아하는 먹이가 있으면 먼저 만난다
    const friend = stage.findIndex((p) => p.kind === 'meet' && opts.treats?.[p.petId]);
    if (friend >= 0) choice = friend;
    // 빛나는 것이 보이는 길로 간다(M8-07a)
    const glow = stage.findIndex(
      (p) => p.kind === 'gather' && p.nodes.some((n) => n.itemId === plan.find?.itemId),
    );
    if (glow >= 0) choice = glow;
    const place = stage[choice]!;
    result.path.push(choice);
    if (place.kind === 'meet') {
      const treat = opts.treats?.[place.petId];
      result.done.push(treat ? [0] : []);
      if (treat) result.gifts.push({ petId: place.petId, itemId: treat });
      continue;
    }
    if (place.kind === 'gather') {
      result.done.push(place.nodes.map((_, n) => n));
      continue;
    }
    if (place.kind === 'rest') {
      hp = Math.min(plan.maxHp, hp + place.heal);
      result.done.push([0]);
      continue;
    }
    // 큰 싸움 앞에서는 먹고 들어간다
    while (place.kind === 'boss' && hp < plan.maxHp * 0.6 && foods.length > 0) {
      hp = Math.min(plan.maxHp, hp + healOf(foods[0]!));
      use(foods.shift()!);
    }
    const s = playDuel(
      {
        config: withTrait(data.combat, plan.trait),
        seed: `${plan.seed}/${i + 1}`,
        enemyId: place.foeId,
        weaponId: plan.weaponId,
        gearId: '',
        foe: { hp: place.foeHp, damage: place.foeDamage },
        kit: {
          hp,
          maxHp: plan.maxHp,
          attackMul: plan.attackMul,
          foods: foods.map((id) => ({ emoji: '', heal: healOf(id) })),
          // 화약은 우두머리에게 아껴 둔다
          bombs: place.kind === 'boss' ? bombs : 0,
          pet: plan.pet,
          talents: plan.talents,
        },
      },
      skill,
    );
    ms += s.t;
    foods.slice(0, foods.length - s.me.food).forEach((id) => use(id));
    foods = foods.slice(foods.length - s.me.food);
    if (place.kind === 'boss') {
      use(plan.bombItem, bombs - s.me.bombs);
      bombs = s.me.bombs;
    }
    hp = s.me.hp;
    if (s.outcome !== 'won') {
      result.done.push([]);
      result.outcome = 'lost';
      break;
    }
    result.done.push([0]);
    if (place.kind === 'boss') result.outcome = 'won';
  }
  result.used = [...used].map(([itemId, qty]) => ({ itemId, qty }));
  return { result, ms };
}
