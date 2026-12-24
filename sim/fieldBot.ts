/** 필드 봇(M8-08a): 뒷산처럼 필드가 된 산길을 한 바퀴 돌고 온다. 화면과 똑같이 `field/*` 행동만 쓴다 */
import type { Action } from '../src/core/actions';
import { doorsIn } from '../src/core/dsl';
import { combatFor } from '../src/core/fighter';
import type { GameEvent } from '../src/core/events';
import { foodHeal } from '../src/core/explore';
import type { FightResult } from '../src/core/field';
import { fieldTripFor, type PlanFoe } from '../src/core/fieldPlan';
import { petFoods } from '../src/core/pets';
import { reduce } from '../src/core/reducer';
import type { GameState } from '../src/core/state';
import { minutesLeftOf } from '../src/core/time';
import type { GameData } from '../src/data';
import { combatOf } from '../src/data/foes';
import { playDuel, type DuelSkill } from './duelBot';
import { outfitState, type Outfit } from './exploreBot';

export interface OutingOptions {
  data: GameData;
  get: () => GameState;
  act: (action: Action) => GameEvent[];
  siteId: string;
  skill: DuelSkill;
  foods: readonly string[];
  bombs?: number;
  /** 우두머리 문을 두드릴지 */
  boss: boolean;
  /** 산길의 우두머리 대신 두드릴 문(정예) */
  door?: string;
  /** 싸움을 피하고 문으로 곧장 갈지 */
  straight?: boolean;
  /** 희귀 재료를 찾으러 가장 안쪽까지 곧장 갈지(싸움은 안쪽에서만) */
  seek?: boolean;
  /** 새 동물에게 먹이를 줄지 */
  feed?: boolean;
  /** 이만큼(분) 쓰면 더 들어가지 않고 돌아온다 */
  budget?: number;
}
export interface OutingLog {
  outcome: 'home' | 'won' | 'lost';
  /** 우두머리와 싸웠는지 */
  fought: boolean;
  /** 실제로 걸린 시간(ms): 싸움 + 걷고 줍는 어림 */
  ms: number;
  minutes: number;
  /** 문 안의 적과 싸운 시간 */
  duelMs: number;
  items: { itemId: string; qty: number }[];
  /** 그 가운데 하루 첫 판 덤 */
  extra: { itemId: string; qty: number }[];
}

/** 필드를 가로지르는 데와 줍거나 다가가는 데 걸리는 실제 시간(ms) */
const CROSS_MS = 14_000;
const REACH_MS = 5_000;

/** 우두머리 문까지 곧장 다녀오는 데 드는 시간(분) */
export function doorTripMinutes(data: GameData, siteId: string): number {
  const at = data.fieldsBySite[siteId]!.findIndex((f) => f.doors.some((d) => !d.guard));
  const { crossMin, doorMin } = data.fields.params;
  return (at + 1) * 2 * crossMin + doorMin;
}

/** 나서지 못하면 null */
export function playOuting(o: OutingOptions): OutingLog | null {
  const { data, get, act, skill } = o;
  const { params } = data.fields;
  const site = data.trailById[o.siteId]!;
  const [first, ...others] = data.fieldsBySite[o.siteId]!;
  // 정해 준 문이 없으면 산길의 우두머리를 찾아간다
  const goal = data.fieldsBySite[o.siteId]!.flatMap((f) => f.doors).find((d) =>
    o.door ? d.id === o.door : !d.guard,
  )!;
  const home = data.fieldsBySite[o.siteId]!.find((f) => f.doors.includes(goal))!;
  // 차례로 이어진 안쪽만 걷는다. 옆으로 갈라진 곳(도적 소굴)의 문이면 그리로 바로 간다
  let rest = others.filter((f, i) => f.exits.some((e) => e.to === [first, ...others][i]!.id));
  if (home !== first && !rest.includes(home)) rest = [home];
  const doorAt = [first, ...rest].indexOf(home);
  const log: OutingLog = {
    outcome: 'home',
    fought: false,
    ms: 0,
    minutes: 0,
    duelMs: 0,
    items: [],
    extra: [],
  };
  const did = (action: Action) => {
    const events = act(action);
    const done = events.find((e) => e.type === 'job/completed');
    if (done?.type === 'job/completed') {
      log.items = done.items;
      log.extra = done.first?.items ?? [];
    }
    return !events.some((e) => e.type === 'action/rejected');
  };
  const started = minutesLeftOf(get(), data);
  if (!did({ type: 'field/enter', to: first!.id, foods: [...o.foods], bombs: o.bombs ?? 0 }))
    return null;
  const { day } = get().clock;
  // 해가 져 다음 날이 되었으면 그날 남은 시간을 다 쓴 것이다
  const spent = () => started - (get().clock.day === day ? minutesLeftOf(get(), data) : 0);
  const trip = () => fieldTripFor(get(), data)!;
  const heal = (upTo: number) => {
    while (get().fields.out!.hp < trip().fighter.maxHp * upTo && did({ type: 'field/eat' }));
  };

  function duel(foe: Omit<PlanFoe, 'index'>, key: string, bombs: number): FightResult {
    const { fighter, hp, belt, seed } = trip();
    const s = playDuel(
      {
        config: combatFor(combatOf(data.combat), fighter),
        seed: `${seed}/${key}`,
        enemyId: foe.foeId,
        weaponId: fighter.weaponId,
        gearId: '',
        foe: { hp: foe.hp, damage: foe.damage },
        ...(foe.band && { band: foe.band }),
        kit: {
          hp,
          maxHp: fighter.maxHp,
          attackMul: fighter.attackMul,
          foods: belt.map((id) => ({
            emoji: '',
            heal: Math.round(foodHeal(data, id) * fighter.foodMul),
          })),
          bombs,
          pet: fighter.pet,
          talents: fighter.talents,
          trap: fighter.trap,
          vital: fighter.vital,
        },
      },
      skill,
    );
    log.ms += s.t;
    const won = s.outcome === 'won';
    if (!won) log.outcome = 'lost';
    return {
      outcome: won ? 'won' : 'lost',
      hp: won ? s.me.hp : 0,
      ate: belt.length - s.me.food,
      bombs: bombs - s.me.bombs,
    };
  }

  /** 이 필드에서 줍고 싸운다. 쓰러지면 false */
  function comb(): boolean {
    const now = trip();
    for (const n of now.nodes) {
      did({ type: 'field/pick', node: n.index });
      log.ms += REACH_MS;
    }
    // 열 수 있는 숨은 곳은 들여다본다
    for (const s of now.secrets)
      if (s.can && s.fullOn === null && (s.open || s.def.open.by !== 'bomb' || !o.boss)) {
        did({ type: 'field/secret', secret: s.def.id });
        log.ms += REACH_MS;
      }
    const pet = now.petId && data.petById[now.petId];
    const treat = o.feed && pet ? petFoods(get(), data, pet)[0] : undefined;
    if (treat) did({ type: 'field/meet', itemId: treat.itemId });
    if (o.straight || (o.seek && !now.field.deep)) return true;
    // 더 일찍 열리는 길목(갯벌)은 싸우지 않고 지나간다
    if (JSON.stringify(now.field.unlock) !== JSON.stringify(site.unlock)) return true;
    for (const foe of now.foes) {
      const left = minutesLeftOf(get(), data);
      if (left < params.crossMin * 2 + params.fightMin || spent() >= (o.budget ?? Infinity)) break;
      const { hp, fighter, fireLit } = trip();
      if (hp < fighter.maxHp * 0.55) {
        // 다쳤으면 모닥불에서 쉰다. 다 썼으면 그만 싸운다
        if (!fireLit) break;
        did({ type: 'field/rest' });
      }
      log.ms += REACH_MS;
      const result = duel(foe, String(foe.index), 0);
      did({ type: 'field/fight', foe: foe.index, result });
      if (result.outcome === 'lost') return false;
    }
    return true;
  }

  log.ms += CROSS_MS;
  if (!comb()) return { ...log, minutes: spent() };
  // 안쪽까지 갔다가 되돌아온다
  const roomy = o.seek || (!o.straight && spent() < (o.budget ?? Infinity) / 2);
  const deep = rest.filter((_, i) => roomy || (o.boss && i + 1 <= doorAt));
  const chain = [first!, ...deep];
  for (const to of deep) {
    // 들어갔다가 돌아 나올 만큼은 남긴다
    if (minutesLeftOf(get(), data) < params.crossMin * (chain.indexOf(to) + 2)) break;
    if (!did({ type: 'field/go', to: to.id })) break;
    log.ms += CROSS_MS;
    if (!comb()) return { ...log, minutes: spent() };
  }
  for (let i = chain.findIndex((f) => f.id === get().fields.out!.at); i >= 0; i--) {
    if (chain[i]!.id !== get().fields.out!.at) {
      if (!did({ type: 'field/go', to: chain[i]!.id })) break;
      log.ms += CROSS_MS;
    }
    const door = trip().doors.find((d) => d.id === goal.id);
    if (
      !o.boss ||
      !door ||
      door.opensOn !== null ||
      minutesLeftOf(get(), data) < params.doorMin + params.crossMin * (i + 1)
    )
      continue;
    if (trip().hp < trip().fighter.maxHp * 0.8) did({ type: 'field/rest' });
    heal(0.6);
    log.fought = true;
    const before = log.ms;
    const result = duel(door, door.id, trip().bombs);
    log.duelMs = log.ms - before;
    did({ type: 'field/door', door: door.id, result });
    if (result.outcome === 'lost') return { ...log, minutes: spent() };
    log.outcome = 'won';
  }
  if (!did({ type: 'field/go', to: site.region })) did({ type: 'field/walk' });
  return { ...log, minutes: spent() };
}

/** 차림을 정해 두고 한 번 다녀온다(균형 시험) */
export function runOuting(
  data: GameData,
  siteId: string,
  outfit: Outfit,
  skill: DuelSkill,
  seed: string,
  opts: Partial<Pick<OutingOptions, 'boss' | 'door' | 'straight' | 'budget'>> = {},
): OutingLog & { value: number } {
  let state = outfitState(data, outfit, seed);
  const site = data.trailById[siteId]!;
  state.player.gradeId = siteId === 'trail.backhill' ? 'grade.g4' : 'grade.g6';
  state.player.regionId = site.region;
  // 섬은 바위굴 우두머리를 이겨야 열린다
  if (site.region === 'region.meonmul')
    state.explore['trail.grotto'] = { trips: 1, best: 3, dry: 0, wins: 1, tired: 0 };
  // 앞의 문을 이겨야 열리는 필드(얼음 폭포)는 그 문들을 이긴 것으로 친다
  for (const { unlock, doors } of data.fieldsBySite[siteId]!)
    for (const id of doors.some((d) => d.id === opts.door) ? doorsIn(unlock) : [])
      state.fields.doors[id] = 1;
  for (const id of outfit.foods) state.inventory.push({ itemId: id, qty: 1, age: 0, quality: 0 });
  const log = playOuting({
    data,
    get: () => state,
    act: (action) => {
      const r = reduce(state, action, data);
      const no = r.events.find((e) => e.type === 'action/rejected');
      if (no?.type === 'action/rejected' && no.reason === 'invalid-result')
        throw new Error(`필드 봇의 싸움이 규칙과 맞지 않습니다: ${action.type}`);
      state = r.state;
      return r.events;
    },
    siteId,
    skill,
    foods: outfit.foods,
    bombs: outfit.bombs ?? 0,
    boss: true,
    ...opts,
  });
  if (!log) throw new Error('필드로 나서지 못했습니다');
  const worth = (items: OutingLog['items']) =>
    items.reduce((n, i) => n + data.itemById[i.itemId]!.basePrice * i.qty, 0);
  // 첫 판 덤은 어느 일에나 붙으므로 뺀다
  return { ...log, value: worth(log.items) - worth(log.extra) };
}
