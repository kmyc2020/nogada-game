/**
 * 탐험 한 판 (PLAN §4.9, M5-04).
 *
 * 갈림길마다 길이 둘셋 있고(싸움터·줍는 곳·모닥불), 고른 길을 지나 다음 갈림길로 간다. 끝에는 우두머리가 있다.
 * 무엇이 있는지는 모두 (저장 시드·날·시각·탐험지)로 정해진다. 화면은 지나온 길과 얻은 자리·먹은 것만 돌려주고,
 * 보상은 여기서 계획을 다시 보고 계산한다.
 */
import type { ExploreSite, GameData, TraitDef } from '../../data';
import { bossTired, trailRecord, type TripOutcome } from '../explore';
import { hasTrick } from '../fame';
import { traitOf } from '../gear';
import { mushroomTrail } from '../happenings';
import { lostItemAt } from '../neighbors';
import { companion, duelPet, foodValue, petLevel, petWay, petToMeet, type DuelPet } from '../pets';
import { deriveRng, type Rng } from '../rng';
import type { DuelTalents } from '../duel';
import { computeStats, statValue } from '../progression';
import { rollFind, type Find } from '../rarity';
import type { GameState } from '../state';
import { STAT } from '../statIds';

export interface Loot {
  itemId: string;
  qty: number;
}

/** 줍는 곳의 자리 하나. 위치는 싸움터 안의 비율(0~1) */
export interface ExploreNode extends Loot {
  x: number;
  y: number;
}

export type ExplorePlace =
  | {
      kind: 'fight' | 'boss';
      id: string;
      foeId: string;
      foeHp: number;
      foeDamage: number;
      loot: Loot[];
      rare: string | null;
    }
  | {
      kind: 'gather';
      id: string;
      art: 'bush' | 'rock' | 'mud' | 'mushroom' | 'cache';
      nodes: ExploreNode[];
      rare: string | null;
    }
  | { kind: 'rest'; id: string; heal: number }
  /** 친해질 수 있는 동물(M5-05). 먹이를 하나 건넬 수 있다 */
  | { kind: 'meet'; id: string; petId: string };

/** 싸우러 나가는 나: 무기·장비·스탯·동료에서 나온 힘. 산길과 필드가 함께 쓴다 */
export interface Fighter {
  weaponId: string;
  /** 무기에 새긴 버릇(M8-01) */
  trait: TraitDef | null;
  maxHp: number;
  attackMul: number;
  /** 먹은 것이 낫게 하는 양의 배율, 싸움 재주(M8-07b) */
  foodMul: number;
  talents: DuelTalents;
  /** 데려가는 동료(M5-05) */
  pet: DuelPet | null;
}

/** 무기가 없으면 null */
export function fighterOf(state: GameState, data: GameData): Fighter | null {
  const weapon = data.toolById[state.tools.equipped[data.jobs.explore.toolSlot] ?? ''];
  if (!weapon?.style) return null;
  const stats = computeStats(state, data);
  const friend = companion(state, data);
  return {
    weaponId: weapon.style,
    trait: traitOf(state, data, weapon.id),
    maxHp: Math.round(stats[STAT.combatHp]!),
    attackMul: stats[STAT.combatAttack]! / 10,
    foodMul: stats[STAT.combatFoodMul]!,
    talents: {
      cooldown: 1 - stats[STAT.combatQuick]!,
      stoneDelay: stats[STAT.combatStoneDelay]!,
      heavyStop: stats[STAT.combatHeavyStop]!,
      heavyEcho: stats[STAT.combatHeavyEcho]!,
      steady: stats[STAT.combatSteady]! > 0,
      endure: stats[STAT.combatEndure]!,
      dashes: stats[STAT.combatDashes]!,
      counter: stats[STAT.combatCounter]!,
      dashCut: stats[STAT.combatDashCut]!,
      open: stats[STAT.combatOpen]!,
    },
    pet: friend && duelPet(friend, petLevel(state, data, friend), petWay(state, data, friend.id)),
  };
}

export interface ExplorePlan extends Fighter {
  jobId: string;
  siteId: string;
  theme: ExploreSite['theme'];
  seed: string;
  /** 갈림길마다 고를 수 있는 곳. 맨 끝은 우두머리 하나 */
  stages: ExplorePlace[][];
  /** 시작할 수 있는 가장 깊은 갈림길(0부터) */
  best: number;
  packFood: number;
  packBombs: number;
  bombItem: string;
  /** 오늘 이 산길에 숨은 귀한 것(M8-07a). 줍는 곳의 자리 하나에 있다 */
  find?: Find;
  /** 발자국 읽기(M8-07d 비법 행위): 길마다 얻을 것과 다음 갈림길이 보인다 */
  tracks?: true;
}

export interface ExploreResult {
  /** 출발한 갈림길(0 = 처음, 지름길이면 그 갈림길) */
  start: number;
  /** 갈림길마다 고른 길 번호 */
  path: number[];
  /** 지나온 곳마다: 줍는 곳은 얻은 자리 번호들, 싸움은 [0]이면 이김, 모닥불은 [0]이면 쉼, 만남은 [0]이면 먹이를 줌 */
  done: number[][];
  /** 먹거나 던진 물건 */
  used: Loot[];
  /** 만난 동물에게 건넨 먹이 */
  gifts: { petId: string; itemId: string }[];
  outcome: 'home' | 'lost' | 'won';
}

/** 줍는 자리: 서로 겹치지 않게 3×3 칸에서 고른다(가운데 아래는 들어오는 길이라 비운다) */
const SPOTS: [number, number][] = [
  [0.18, 0.24],
  [0.5, 0.2],
  [0.82, 0.26],
  [0.16, 0.5],
  [0.5, 0.46],
  [0.84, 0.52],
  [0.22, 0.76],
  [0.8, 0.78],
];

/** 그날그날 더해지는 길 */
const EXTRA = new Set(['room.meet', 'room.mushroom', 'room.lost', 'room.secret', 'room.glow']);

function pickStage(
  site: GameData['jobs']['explore']['sites'][number],
  index: number,
  rng: Rng,
): string[] {
  const stage = site.stages[index]!;
  const picked = stage.always ? [stage.always] : [];
  const count = Math.max(picked.length, rng.int(stage.count[0], stage.count[1]));
  const left = Object.entries(stage.rooms).filter(([id]) => !picked.includes(id));
  while (picked.length < count && left.length > 0) {
    const i = rng.weightedIndex(left.map(([, w]) => w));
    picked.push(left[i]![0]);
    left.splice(i, 1);
  }
  // 늘 있는 방이 언제나 왼쪽이지 않게 섞는다
  for (let i = picked.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [picked[i], picked[j]] = [picked[j]!, picked[i]!];
  }
  return picked;
}

export function makeExplorePlan(
  state: GameState,
  data: GameData,
  siteId: string,
  day: number,
  hour: number,
): ExplorePlan | null {
  const config = data.jobs.explore;
  const site = data.trailById[siteId];
  const kit = fighterOf(state, data);
  if (!site || !kit) return null;
  const record = trailRecord(state, siteId);
  const key = [state.meta.seed, config.id, day, hour] as const;
  const rare =
    record.dry + 1 >= config.params.rareBy ||
    deriveRng(...key, `${siteId}/rare`).chance(config.params.rareChance);
  const { maxHp } = kit;
  const last = site.stages.length - 1;
  const mushrooms = mushroomTrail(state, data, siteId);
  /** 갈림길에 길을 하나 더한다. 길이 셋이면 하나를 대신한다(늘 있는 방과 오늘만 있는 길은 남긴다) */
  const addPlace = (i: number, places: ExplorePlace[], place: ExplorePlace, rng: Rng): boolean => {
    if (places.length < 3) {
      places.splice(rng.int(0, places.length), 0, place);
      return true;
    }
    const spare = [...places]
      .reverse()
      .find((p) => p.id !== site.stages[i]!.always && !EXTRA.has(p.id));
    if (spare) places[places.indexOf(spare)] = place;
    return !!spare;
  };
  const stages = site.stages.map((_, i): ExplorePlace[] => {
    const rng = deriveRng(...key, `${siteId}/stage${i}`);
    const places = pickStage(site, i, rng).map((id): ExplorePlace => {
      const room = site.rooms.find((r) => r.id === id)!;
      const hidden = i === last && rare ? site.rare : null;
      if (room.kind === 'rest')
        return { kind: 'rest', id, heal: Math.round(maxHp * config.params.restHeal) };
      if (room.kind === 'fight')
        return {
          kind: 'fight',
          id,
          foeId: room.foe,
          foeHp: room.hp,
          foeDamage: room.damage,
          loot: rollLoot(room.loot, rng),
          rare: hidden,
        };
      const spots = [...SPOTS];
      const nodes = Array.from({ length: rng.int(room.nodes[0], room.nodes[1]) }, () => {
        const [x, y] = spots.splice(rng.int(0, spots.length - 1), 1)[0]!;
        const loot = room.loot[rng.weightedIndex(room.loot.map((l) => l.weight))]!;
        return { itemId: loot.item, qty: rng.int(loot.qty[0], loot.qty[1]), x, y };
      });
      return { kind: 'gather', id, art: room.art, nodes, rare: hidden };
    });
    // 아직 안 친한 동물은 정해진 갈림길에 늘 나온다
    const pet = petToMeet(state, data, siteId, i);
    if (pet) addPlace(i, places, { kind: 'meet', id: 'room.meet', petId: pet.id }, rng);
    if (mushrooms?.fork === i) {
      // 비 갠 뒤 버섯(M8-01): 오늘만 난 길
      const spots = [...SPOTS];
      const [min, max] = mushrooms.nodes;
      const nodes = Array.from({ length: rng.int(min, max) }, () => {
        const [x, y] = spots.splice(rng.int(0, spots.length - 1), 1)[0]!;
        return { itemId: mushrooms.item, qty: 1, x, y };
      });
      addPlace(
        i,
        places,
        { kind: 'gather', id: 'room.mushroom', art: 'mushroom', nodes, rare: null },
        rng,
      );
    }
    return places;
  });
  const extraPlace = (fork: string, make: (rng: Rng) => ExplorePlace) => {
    const rng = deriveRng(...key, `${siteId}/${fork}`);
    const place = make(rng);
    const from = rng.int(0, last);
    for (let k = 0; k <= last; k++) {
      const i = (from + k) % (last + 1);
      if (addPlace(i, stages[i]!, place, rng)) return;
    }
  };
  // 이웃이 산에서 잃은 물건(M8-01)
  const lost = lostItemAt(state, data, siteId);
  if (lost)
    extraPlace('lost', (rng) => {
      const [x, y] = SPOTS[rng.int(0, SPOTS.length - 1)]!;
      const nodes = [{ itemId: lost, qty: 1, x, y }];
      return { kind: 'gather', id: 'room.lost', art: 'cache', nodes, rare: null };
    });
  // 살피가 숨겨 둔 자리(M8-01): 이 산길에서 나는 것이 배로 나온다
  else if (statValue(state, data, STAT.exploreSecret) > 0) {
    const { secret } = config.params;
    const table = site.rooms.flatMap((r) => (r.kind === 'gather' ? r.loot : []));
    extraPlace('secret', (rng) => {
      const spots = [...SPOTS];
      const nodes = Array.from({ length: rng.int(secret.nodes[0], secret.nodes[1]) }, () => {
        const [x, y] = spots.splice(rng.int(0, spots.length - 1), 1)[0]!;
        const loot = table[rng.weightedIndex(table.map((l) => l.weight))]!;
        return { itemId: loot.item, qty: rng.int(loot.qty[0], loot.qty[1]) * secret.qtyMul, x, y };
      });
      const rare = rng.chance(secret.rareChance) ? site.rare : null;
      return { kind: 'gather', id: 'room.secret', art: 'cache', nodes, rare };
    });
  }
  const find = rollFind(state, data, config.id, siteId, { key: [day, hour] });
  if (find) {
    // 지름길로 시작해도 만날 수 있게 가 본 곳보다 안쪽에 둔다
    const from = Math.min(record.best, last);
    const rng = deriveRng(...key, `${siteId}/find`);
    const spots = stages
      .slice(from)
      .flat()
      .flatMap((p) => (p.kind === 'gather' && !EXTRA.has(p.id) ? p.nodes : []));
    if (spots.length > 0) {
      const node = spots[rng.int(0, spots.length - 1)]!;
      node.itemId = find.itemId;
      node.qty = 1;
    } else {
      const [x, y] = SPOTS[rng.int(0, SPOTS.length - 1)]!;
      const nodes = [{ itemId: find.itemId, qty: 1, x, y }];
      // 희귀 재료가 꼭 나올 차례면 이 길에도 있다
      const sure = stages[last]!.every((p) => !('rare' in p) || p.rare !== null);
      addPlace(
        last,
        stages[last]!,
        {
          kind: 'gather',
          id: 'room.glow',
          art: 'cache',
          nodes,
          rare: sure ? site.rare : null,
        },
        rng,
      );
    }
  }
  const { boss } = site;
  const fresh = 1 - bossTired(state, data, siteId);
  stages.push([
    {
      kind: 'boss',
      id: `${site.id}.boss`,
      foeId: boss.foe,
      foeHp: boss.hp * fresh,
      foeDamage: boss.damage * fresh,
      loot: rollLoot(boss.loot, deriveRng(...key, `${siteId}/boss`)),
      rare: site.rare,
    },
  ]);
  return {
    jobId: config.id,
    siteId,
    theme: site.theme,
    seed: `${state.meta.seed}/${siteId}/${day}/${hour}`,
    stages,
    best: Math.min(record.best, site.stages.length),
    ...kit,
    packFood: config.params.packFood,
    packBombs: config.params.packBombs,
    bombItem: config.params.bombItem,
    ...(find && { find }),
    ...(hasTrick(state, data, config.id) && { tracks: true }),
  };
}

const rollLoot = (loot: readonly { item: string; qty: [number, number] }[], rng: Rng): Loot[] =>
  loot.map((l) => ({ itemId: l.item, qty: rng.int(l.qty[0], l.qty[1]) })).filter((l) => l.qty > 0);

export function explorePlanFor(state: GameState, data: GameData): ExplorePlan | null {
  const active = state.jobs.active;
  if (!active || active.jobId !== data.jobs.explore.id) return null;
  return makeExplorePlan(state, data, active.zoneId, active.day, active.hour);
}

/** 그곳에서 done만큼 했을 때 얻는 것 */
export function placeLoot(place: ExplorePlace, done: readonly number[]): Loot[] {
  if (place.kind === 'rest' || place.kind === 'meet' || done.length === 0) return [];
  if (place.kind === 'gather') {
    const out: Loot[] = done.map((i) => {
      const { itemId, qty } = place.nodes[i]!;
      return { itemId, qty };
    });
    // 희귀 재료는 자리를 모두 뒤지면 나온다
    if (place.rare && done.length === place.nodes.length) out.push({ itemId: place.rare, qty: 1 });
    return out;
  }
  return [...place.loot, ...(place.rare ? [{ itemId: place.rare, qty: 1 }] : [])];
}

export interface ExploreReplay {
  items: Map<string, number>;
  used: Map<string, number>;
  trip: TripOutcome;
  fights: number;
  /** 먹이를 받은 동물 */
  met: string[];
}

const isIndex = (v: unknown, n: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n;

/** 성과가 계획과 맞는지 보고 보상을 계산한다. 맞지 않으면 null */
export function replayExplore(
  data: GameData,
  plan: ExplorePlan,
  result: unknown,
): ExploreReplay | null {
  if (typeof result !== 'object' || result === null) return null;
  const { start, path, done, used, gifts, outcome } = result as Partial<ExploreResult>;
  if (!isIndex(start, plan.stages.length) || start > plan.best) return null;
  if (!Array.isArray(path) || !Array.isArray(done) || !Array.isArray(used)) return null;
  if (!Array.isArray(gifts)) return null;
  if (path.length !== done.length || start + path.length > plan.stages.length) return null;
  if (outcome !== 'home' && outcome !== 'lost' && outcome !== 'won') return null;

  const items = new Map<string, number>();
  let rare = false;
  let fights = 0;
  let cleared = true;
  const met: string[] = [];
  let last: ExplorePlace | undefined;
  for (const [i, choice] of path.entries()) {
    const stage = plan.stages[start + i]!;
    const did: unknown = done[i];
    if (!cleared || !isIndex(choice, stage.length) || !Array.isArray(did)) return null;
    const place = stage[choice]!;
    const max = place.kind === 'gather' ? place.nodes.length : 1;
    if (!did.every((v) => isIndex(v, max)) || new Set(did).size !== did.length) return null;
    const fight = place.kind === 'fight' || place.kind === 'boss';
    // 싸움은 이겨야 지나갈 수 있다
    cleared = !fight || did.length > 0;
    if (fight && cleared) fights += 1;
    if (place.kind === 'meet' && did.length > 0) met.push(place.petId);
    for (const l of placeLoot(place, did as number[])) {
      items.set(l.itemId, (items.get(l.itemId) ?? 0) + l.qty);
      if (l.itemId === data.trailById[plan.siteId]?.rare) rare = true;
    }
    last = place;
  }
  const won = last?.kind === 'boss' && cleared;
  if (won !== (outcome === 'won')) return null;
  if ((outcome === 'lost') !== !cleared) return null;

  const eaten = new Map<string, number>();
  let foods = 0;
  let bombs = 0;
  for (const u of used) {
    if (!u || typeof u.itemId !== 'string' || !Number.isInteger(u.qty) || u.qty <= 0) return null;
    if (u.itemId === plan.bombItem) bombs += u.qty;
    else if (data.jobs.explore.foods.some((f) => f.item === u.itemId)) foods += u.qty;
    else return null;
    eaten.set(u.itemId, (eaten.get(u.itemId) ?? 0) + u.qty);
  }
  if (foods > plan.packFood || bombs > plan.packBombs) return null;
  // 먹이는 만난 동물마다 좋아하는 것 하나씩
  if (gifts.length !== met.length) return null;
  for (const [i, gift] of gifts.entries()) {
    const pet = data.petById[met[i]!];
    if (!pet || gift?.petId !== pet.id || foodValue(data, pet, gift.itemId) <= 0) return null;
    eaten.set(gift.itemId, (eaten.get(gift.itemId) ?? 0) + 1);
  }

  const cleanStages = path.length - (cleared ? 0 : 1);
  const forks = plan.stages.length - 1;
  return {
    items,
    used: eaten,
    fights,
    met,
    trip: {
      siteId: plan.siteId,
      reached: Math.min(forks, start + cleanStages),
      atLast: start < forks && start + path.length >= forks,
      rare,
      won,
      bossLost: last?.kind === 'boss' && !cleared,
    },
  };
}
