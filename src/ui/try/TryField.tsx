/** 맛보기: 숲 (M8-08a). 주소 `?try=field`(대숲)나 `?try=field.pools`처럼 필드 ID로 연다.
 * `?try=door.seal`처럼 문 ID를 주면 그 문 앞에서 시작한다.
 * 큰 사냥의 적은 `?try=hunt.ember_fox`(M8-06a).
 * `?try=ride.<펫>`(charcoal_pig·tiny_spider·little_imugi·firebird·moon_rabbit·sky_whale)은 그 펫만 닿는 숨은 길 곁에서 탄다(M9-05 ③).
 * `?try=ride`는 흰 범 새끼를(M8-06c), `?try=ride.sky`는 천마를(M8-06d) 타고, `?try=ride.dragon`은 새끼 용과 함께(M8-06e) 대숲을 달린다.
 * `?try=field.fell`은 나무 넘기기를 배운 채 나무 앞에 선다(M9-82).
 * `?try=hunter`는 사냥꾼 비법을 다 배운 채 돌문 앞에서 시작한다.
 * 끝없는 굴은 `?try=abyss`(구멍 앞), `?try=abyss.10`처럼 층을 주면 그 층에서 바로 시작한다(M8-11a). 펫과 무기는 `DEEP`.
 * 특이한 적은 `?try=odd.silver_raccoon`(`explore.json`의 `room.odd_…`).
 * `?try=road`는 짐을 지고 솔재로 가는 길이고, `?try=road.bridge`처럼 만날 일을 고를 수도 있다. 진짜 규칙을 메모리에서만 돌려 저장을 건드리지 않는다 */
import { EVO_STAT } from '../../core/evolve';
import { BODY_IDS, type BodyId } from '../../core/body';
import { petCare } from '../../core/petHeal';
import { MOON } from '../../core/nod';
import { addPet, petGrade } from '../../core/pets';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { HAULED } from '../../core/wild';
import { addToInventory } from '../../core/inventory';
import type { GameEvent } from '../../core/events';
import { createInitialState, type GameState } from '../../core/state';
import { startPicks } from '../../core/abyss';
import { denFloor } from '../../core/abyssDens';
import { maxPlus } from '../../core/gear';
import { xpForLevel } from '../../core/growth';
import { doorFoeId, gatesOf, maxHpOf, roadOf } from '../../core/field';
import { huntDoors, traceNeed } from '../../core/hunts';
import { doorsIn } from '../../core/dsl';
import { isLegendTime } from '../../core/legends';
import { isJobClosedByWeather, peakWeatherOn } from '../../core/world';
import { reduce } from '../../core/reducer';
import type { CargoLot } from '../../core/region';
import { roadNow } from '../../core/road';
import type { FieldDef, GameData } from '../../data';
import { ROAD_EVENTS } from '../../data/schema';
import { fillFieldProps } from '../../data/fieldProps';
import { fieldWalk } from '../../minigames/field/map';
import { canStand } from '../../world/walk';
import { createGameStore } from '../../store/gameStore';
import type { KeyValueStore } from '../../store/storage';
import { GameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { installTestHooks } from '../testHooks';
import { FieldScreen } from '../field/FieldScreen';
import { formatMoney } from '../format';
import { lateText } from '../lateText';
import { windowText } from '../windowText';

const t = lateText.tryField;
/** 해 보는 사람의 차림: 그 산길에 갓 나설 만한 때 */
interface Outfit {
  grade: string;
  tier: number;
  food: string;
}
const OUTFITS: Record<string, Outfit> = {
  'trail.backhill': { grade: 'grade.g2', tier: 1, food: 'supply.riceball' },
  'trail.foggy': { grade: 'grade.g4', tier: 3, food: 'supply.herbtea' },
  'trail.grotto': { grade: 'grade.g5', tier: 4, food: 'supply.herbtea' },
  'trail.moonshade': { grade: 'grade.g5', tier: 5, food: 'supply.herbtea' },
  'trail.snowpeak': { grade: 'grade.g5', tier: 5, food: 'supply.herbtea' },
};
/** 갯벌은 바위굴 길목이지만 훨씬 일찍 열린다 */
const outfitFor = (field: FieldDef) =>
  field.id === 'field.mudflat'
    ? { grade: 'grade.g2', tier: 2, food: 'supply.riceball' }
    : OUTFITS[field.site]!;
const FOODS = 4;

/** 다 자란 펫 맛보기(`?try=grow`, `?try=grow.sky_whale.2`): 앞의 펫과 자란 횟수를 고른다(M9-04) */
const GROW = /^(?:grow|burst)(?:\.([a-z_]+))?(?:\.(\d))?$/;
function grownPets(s: GameState, data: GameData, id: string): void {
  const [, name = 'firebird', form = '3'] = GROW.exec(id) ?? [];
  const before = s.pets.owned.length;
  const lead = data.petById[`pet.${name}`] ?? data.petById['pet.firebird']!;
  for (const def of [lead, data.petById['pet.white_cub']!]) {
    const { cap, raise, grow = [] } = data.pets.grades[petGrade(def)];
    const level = grow.slice(0, Number(form)).at(-1) ?? 1;
    const own = addPet(s, data, def.id, { attr: 'light', exp: xpForLevel(data, level) });
    own.cap = Math.max(0, Math.ceil((level - cap) / raise.step));
  }
  const nos = s.pets.owned.map((p) => p.no);
  s.pets.with = [...nos.slice(before), ...nos.slice(0, before)];
}

/** 데리고 다니는 펫들과 싸우기(`?try=mates`, `?try=mates.3`): 어릴 때 · 자랐을 때 · 다 자란 전설들 · 다치고 쓰러진 펫 돌보기(M9-73)
 * · 한 번만 더 함께 이기면 용이 토끼를 인정하는 셋 · 최종진화한 둘과 물빛 용 · 약한 적을 별로 만드는 다 자란 전설 넷 · 어린 용(M9-80b).
 * 뒤에 레벨을 붙일 수 있다: `mates.8.100` */
const MATES = /^mates(?:\.(\d)(?:\.(\d+))?)?$/;
const TEAMS: { door: string; level: number; kinds: string[]; hp?: number[]; nod?: number }[] = [
  { door: 'boar', level: 3, kinds: ['puppy', 'goat'] },
  { door: 'boar', level: 12, kinds: ['puppy', 'goat', 'pony'] },
  {
    door: 'charcoal',
    level: 50,
    kinds: ['puppy', 'charcoal_pig', 'tiny_spider', 'white_cub', 'baby_dragon'],
  },
  { door: 'boar', level: 12, kinds: ['puppy', 'goat', 'pony'], hp: [0.3, 0, 1] },
  { door: 'tiger', level: 300, kinds: ['puppy', 'moon_rabbit', 'baby_dragon'], nod: 9 },
  { door: 'water_dragon', level: 1000, kinds: ['moon_rabbit', 'baby_dragon'], nod: 10 },
  { door: 'boar', level: 50, kinds: ['white_cub', 'tiny_spider', 'little_imugi', 'charcoal_pig'] },
  { door: 'charcoal', level: 12, kinds: ['puppy', 'baby_dragon'] },
  { door: 'boar', level: 15, kinds: ['puppy', 'white_weasel'] },
];
const teamOf = (id: string) => {
  const [, nth, level] = MATES.exec(id) ?? [];
  const team = TEAMS[Number(nth ?? 1) - 1] ?? TEAMS[0]!;
  return level ? { ...team, level: Math.max(1, Math.min(1000, Number(level))) } : team;
};
/** 최종진화한 둘 앞에서는 본디 용이 두어 번 물리고 쓰러진다. 큰 재주를 보게 숨결 한 번에 3할쯤 다치는 용을 세운다 */
const TOUGH = 90;
function toughDoor({ data, field: old }: { data: GameData; field: FieldDef }) {
  const doors = old.doors.map((d) =>
    d.id === 'door.water_dragon' && d.guard
      ? { ...d, guard: { ...d.guard, hp: d.guard.hp * TOUGH } }
      : d,
  );
  const field: FieldDef = { ...old, doors };
  const swap = (f: FieldDef) => (f.id === field.id ? field : f);
  return {
    data: {
      ...data,
      fieldById: { ...data.fieldById, [field.id]: field },
      fields: { ...data.fields, fields: data.fields.fields.map(swap) },
    },
    field,
  };
}
/** 굴의 무리 싸움(M9-101): `?try=abyss.층.펫.무기`. 펫 1은 숲에서 만나는 다섯, 2는 전설 다섯, 3은 초전설 다섯 */
const DEEP = /^abyss(?:\.(\d+)(?:\.(\d))?(?:\.(\w+))?)?$/;
const DEEP_TEAMS = [
  { level: 40, kinds: ['puppy', 'ember_fox', 'badger', 'bee', 'crow'] },
  { level: 60, kinds: ['white_cub', 'tiny_spider', 'little_imugi', 'charcoal_pig', 'pony'] },
  { level: 100, kinds: ['firebird', 'moon_rabbit', 'sky_whale', 'sky_horse', 'baby_dragon'] },
  { level: 40, kinds: ['white_weasel'] },
];
/** 그 방이 처음 나오는 층(M9-101 나): `?try=abyss.den.pour`. 이름은 core/abyssDens.ts */
const DEN = /^abyss\.den\.(\w+)$/;
function withDeep(s: GameState, data: GameData, id: string): void {
  const [, , nth = '1', arm] = DEEP.exec(id) ?? [];
  withTeam(s, data, DEEP_TEAMS[Number(nth) - 1] ?? DEEP_TEAMS[0]!);
  // 무기 대신 몸 이름을 주면 바뀐 몸으로 들어간다(M9-107)
  const body = BODY_IDS.find((b) => b === arm);
  if (body) s.kitchen.body = { day: s.clock.day, id: body };
  const weapon = arm && data.toolById[`tool.weapon.${arm}6`];
  if (!weapon) return;
  s.tools.owned.push(weapon.id);
  s.tools.equipped[data.jobs.explore.toolSlot] = weapon.id;
}

function withTeam(
  s: GameState,
  data: GameData,
  { level, kinds, hp, nod }: Omit<(typeof TEAMS)[number], 'door'>,
): void {
  s.pets.with = [];
  addToInventory(s.inventory, petCare.salve.item, 2);
  addToInventory(s.inventory, petCare.revive.rare, 1);
  for (const [i, kind] of kinds.entries()) {
    const def = data.petById[`pet.${kind}`]!;
    const own = addPet(s, data, def.id, { exp: xpForLevel(data, level) });
    own.cap = 99;
    own.hp = hp?.[i] ?? 1;
    if (nod && def.id === MOON) s.stats[`pet.nod.${own.no}`] = nod;
    if (kind === 'puppy' && level > 10) Object.assign(own, { form: 2, branch: 'b' });
    if (!def.soar && !s.pets.with.includes(own.no)) s.pets.with.push(own.no);
  }
}

/** 대숲의 주인과 만나기(`?try=boar`, `?try=boar.3`): 쫓길 때 · 맞설 때 · 쫓을 때 · 눕힐 때 · 태워 줄 때의 나로 선다(M9-98) */
const BOAR = /^boar(?:\.([1-5]))?$/;
const BOAR_ME: { level: number; sword: number; pets: readonly (readonly [string, number])[] }[] = [
  { level: 1, sword: 1, pets: [] },
  { level: 20, sword: 2, pets: [['puppy', 10]] },
  { level: 40, sword: 3, pets: [['puppy', 20]] },
  { level: 60, sword: 3, pets: [['white_cub', 20]] },
  { level: 100, sword: 5, pets: [['white_cub', 50]] },
];
function meetBoar(s: GameState, data: GameData, id: string): void {
  const nth = Number(BOAR.exec(id)?.[1] ?? 1);
  const { level, sword, pets } = BOAR_ME[nth - 1]!;
  const weapon = `tool.weapon.sword${sword}`;
  s.tools.owned.push(weapon);
  s.tools.equipped[data.jobs.explore.toolSlot] = weapon;
  s.self.xp = xpForLevel(data, level);
  s.self.points.might = level - 1;
  s.pets.with = [];
  for (const [kind, lv] of pets)
    s.pets.with.push(addPet(s, data, `pet.${kind}`, { exp: xpForLevel(data, lv) }).no);
  // 어제 처음 기척을 들었다. 산삼을 지고 나와 본 것은 맞수가 된 뒤부터
  s.clock.day = Math.max(s.clock.day, 8);
  s.fields.wild['field.bamboo'] = { seen: 1, hurt: 0, day: 0, rank: 0, roots: [] };
  if (nth > 1) s.stats[HAULED] = 2;
}

/** 창을 닫으면 사라지는 설정 자리 */
function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

function outForWalk(data: GameData, field: FieldDef, outfit = outfitFor(field)): GameState {
  const { grade, tier, food } = outfit;
  const [weapon, armor] = [`tool.weapon.sword${tier}`, tier > 1 && `tool.armor.vest${tier}`];
  // 저장과 무관한 맛보기라 시드는 화면에서 새로 만든다
  const s = structuredClone(
    createInitialState(data, { seed: seedToString(Math.floor(Math.random() * 2 ** 32)), now: 0 }),
  );
  s.player.gradeId = grade;
  // 안쪽 필드는 가장 가까운 마을에서 들어온 것으로 한다
  s.player.regionId = data.trailById[field.site]!.region;
  // 섬에 있다면 바위굴 우두머리는 이미 이겼다
  if (s.player.regionId === 'region.meonmul')
    s.explore['trail.grotto'] = { trips: 1, best: 3, dry: 0, wins: 1, tired: 0 };
  s.tools.owned.push(weapon);
  s.tools.equipped[data.jobs.explore.toolSlot] = weapon;
  if (armor) {
    s.tools.owned.push(armor);
    s.tools.equipped['slot.armor'] = armor;
  }
  addToInventory(s.inventory, food, FOODS);
  return s;
}

/** 초최종 보스 앞의 차림: 깨운 전설 장비, 다 자란 불새, 하늘 상(M8-11a) */
function readyForLord(s: GameState, data: GameData): void {
  for (const id of ['tool.weapon.sword7', 'tool.armor.vest7']) {
    s.tools.owned.push(id);
    s.tools.equipped[data.toolById[id]!.slot] = id;
    s.gear.plus[id] = maxPlus(data);
    s.gear.awake.push(id);
  }
  const { sky } = data.cooking;
  s.kitchen.meal = { day: s.clock.day, itemId: sky.dish.item, tier: sky.tier };
  s.self.xp = xpForLevel(data, 50);
  Object.assign(s.self.points, { might: 25, body: 25 });
  const bird = addPet(s, data, 'pet.firebird', { attr: 'light', exp: xpForLevel(data, 300) });
  s.pets.owned.find((p) => p.no === bird.no)!.cap = 2;
  s.pets.with = [bird.no];
  s.fields.out!.hp = maxHpOf(s, data);
}

/** 장삿길 맛보기의 짐: 생선과 다리를 고칠 목재 */
const CARGO: CargoLot[] = [
  { itemId: 'fish.mackerel', qty: 12, age: 0, quality: 0 },
  { itemId: 'wood.pine', qty: 4, age: 0, quality: 0 },
];

/** 짐을 지고 대숲에 나선 참. 첫 숲에서 그 일을 만나는 날을 고른다(없는 일이면 아무 일이나) */
function outForTrade(data: GameData, event: string): GameState {
  const gate = data.fieldById['field.bamboo']!;
  let s = outForWalk(data, gate);
  for (let i = 0; i < 200; i++) {
    s = outForWalk(data, gate);
    s.player.gradeId = 'grade.g4';
    for (const c of CARGO) addToInventory(s.inventory, c.itemId, c.qty);
    addToInventory(s.inventory, data.jobs.explore.params.bombItem, 2);
    const foods = Array.from({ length: FOODS }, () => outfitFor(gate).food);
    s = reduce(s, { type: 'field/enter', to: gate.id, foods, bombs: 2, cargo: CARGO }, data).state;
    const met = roadNow(s, data);
    if (met && (met === event || !gate.road!.events.some((e) => e === event))) break;
  }
  // 대숲에 없는 일(끊어진 다리)은 그 자리에 놓아 준다
  const wanted = ROAD_EVENTS.find((e) => e === event);
  if (wanted && roadNow(s, data) !== wanted) {
    s = structuredClone(s);
    s.fields.days[gate.id]!.road = { id: wanted };
  }
  // 도적에게 붙들린 내 상단의 짐 행렬(M9-30f)
  if (event === 'caravan') {
    s = structuredClone(s);
    s.trade.branches['region.soljae'] = { head: { neighbor: 'neighbor.moru' }, sold: 0 };
    s.trade.runs['region.soljae'] = {
      from: s.player.regionId,
      load: CARGO.map((c) => ({ ...c, cost: 0 })),
      held: gate.id,
      saved: false,
    };
  }
  return s;
}

/** 숨은 곳 맛보기(`?try=secret.…`): 그 앞에서 여는 열쇠를 갖추고 시작한다 */
function atSecret(data: GameData, id: string): GameData {
  const all = data.fields.fields.flatMap((f) => f.secrets.map((s) => ({ f, s })));
  const { f, s } = all.find((x) => x.s.id === id) ?? all[0]!;
  return {
    ...data,
    fieldById: {
      ...data.fieldById,
      [f.id]: { ...f, spawn: s.at, secrets: [s, ...f.secrets.filter((x) => x !== s)] },
    },
  };
}

/** 돌문 맛보기(`?try=door.…`): 그 문 앞에서 시작한다 */
function atDoor(data: GameData, id: string): { data: GameData; field: FieldDef } {
  const f =
    data.fields.fields.find((x) => x.doors.some((d) => d.id === id)) ?? data.fields.fields[0]!;
  const [x, y] = (f.doors.find((d) => d.id === id) ?? f.doors[0]!).at;
  const field: FieldDef = { ...f, spawn: [x, y + 70] };
  return { data: { ...data, fieldById: { ...data.fieldById, [f.id]: field } }, field };
}

/** 나무 넘기기(M9-82): 대숲 어귀의 나무 바로 아래 */
const FELL = 'field.fell';
function atTree(data: GameData): { data: GameData; field: FieldDef } {
  const f = data.fieldById['field.bamboo']!;
  // 곁의 밤송이는 치운다. 공격이 그것부터 줍는다
  const nodes = { ...f.nodes, spots: f.nodes.spots.filter(([x]) => x !== 600) };
  const field: FieldDef = { ...f, nodes, spawn: [604, 1440] };
  return { data: { ...data, fieldById: { ...data.fieldById, [f.id]: field } }, field };
}

/** 큰 사냥 맛보기(`?try=hunt.ember_fox`): 문이 열려 있고 준비 넷 가운데 셋을 갖춘 채 그 앞에 선다(M8-06a) */
interface HuntTry {
  outfit: Outfit;
  pet: string;
  meal: string;
  gem: string;
  /** 최종 보스는 넷을 다 갖추고 선다 */
  alloy?: string;
  /** 전설 무기를 들고 다른 문 앞에 서 본다 */
  weapon?: string;
  door?: string;
  /** 이 하늘의 날에, 그 문을 한 번 이긴 뒤로 */
  day?: string;
}
const HUNTS: Record<string, HuntTry> = {
  ember_fox: {
    outfit: OUTFITS['trail.grotto']!,
    pet: 'pet.otter',
    meal: 'meal.sea_stew',
    gem: 'gem.pearl',
  },
  charcoal: {
    outfit: { ...OUTFITS['trail.moonshade']!, tier: 6 },
    pet: 'pet.otter',
    meal: 'meal.sea_stew',
    gem: 'gem.pearl',
    alloy: 'alloy.snow',
  },
  mist_spider: {
    outfit: { ...OUTFITS['trail.moonshade']!, tier: 6 },
    pet: 'pet.magpie',
    meal: 'meal.herb_soup',
    gem: 'gem.ruby',
    alloy: 'alloy.moss',
  },
  thunder_imugi: {
    outfit: { ...OUTFITS['trail.moonshade']!, tier: 6 },
    pet: 'pet.badger',
    meal: 'meal.herb_bibim',
    gem: 'gem.jade',
    alloy: 'alloy.copper',
  },
  white_tiger: {
    outfit: { ...OUTFITS['trail.moonshade']!, tier: 6 },
    pet: 'pet.puppy',
    meal: 'meal.ginseng_porridge',
    gem: 'gem.amethyst',
    alloy: 'alloy.silver',
  },
  // 네 성질에 하나씩: 물 펫(불), 산나물 음식(안개), 옥(번개), 은쇠(그림자)
  water_dragon: {
    outfit: { ...OUTFITS['trail.moonshade']!, tier: 7 },
    pet: 'pet.otter',
    meal: 'meal.herb_soup',
    gem: 'gem.jade',
    alloy: 'alloy.silver',
  },
  // 월식 날의 성난 물빛 용(M8-06e). 전설 장비를 갖추고 선다
  raging_dragon: {
    outfit: { ...OUTFITS['trail.moonshade']!, tier: 7 },
    pet: 'pet.otter',
    meal: 'meal.herb_soup',
    gem: 'gem.jade',
    alloy: 'alloy.silver',
    door: 'water_dragon',
    day: 'sky.lunar',
  },
  // 전설 무기 '숯불 방망이'로 잿불 여우를 만난다
  flame: {
    outfit: { ...OUTFITS['trail.moonshade']!, tier: 6 },
    pet: 'pet.otter',
    meal: 'meal.sea_stew',
    gem: 'gem.pearl',
    weapon: 'tool.weapon.club7',
    door: 'ember_fox',
  },
  // 새 무기 '달빛 활'로 우두머리를 멀리서 쏜다(M9-03)
  bow: {
    outfit: { ...OUTFITS['trail.moonshade']!, tier: 6 },
    pet: 'pet.magpie',
    meal: 'meal.herb_soup',
    gem: 'gem.ruby',
    weapon: 'tool.weapon.bow6',
    door: 'mist_moth',
  },
  mist_moth: {
    outfit: OUTFITS['trail.grotto']!,
    pet: 'pet.magpie',
    meal: 'meal.herb_soup',
    gem: 'gem.ruby',
  },
  thunder_eel: {
    outfit: OUTFITS['trail.moonshade']!,
    pet: 'pet.badger',
    meal: 'meal.herb_bibim',
    gem: 'gem.jade',
  },
  shadow_crows: {
    outfit: OUTFITS['trail.moonshade']!,
    pet: 'pet.puppy',
    meal: 'meal.ginseng_porridge',
    gem: 'gem.amethyst',
  },
};
// 하늘의 날의 성난 보스 넷(M9-20c). 준비는 본디 보스와 같고 전설 장비를 든다
for (const door of ['charcoal', 'mist_spider', 'thunder_imugi', 'white_tiger'])
  HUNTS[`raging_${door}`] = {
    ...HUNTS[door]!,
    outfit: { ...OUTFITS['trail.moonshade']!, tier: 7 },
    door,
    day: 'sky.meteors',
  };
/** `burst.<펫>`은 숯덩이의 문 앞에서 다 자란 그 펫과 기운을 채워 시작한다(M9-05) */
const HUNT = /^(?:hunt|burst)\.?/;
const huntId = (id: string): string => {
  const hunt = id.replace(HUNT, '');
  return hunt in HUNTS ? hunt : id.startsWith('burst') ? 'charcoal' : 'ember_fox';
};

const huntDoor = (hunt: string) => `door.${HUNTS[hunt]!.door ?? hunt}`;

function readyForHunt(s: GameState, data: GameData, hunt: string): void {
  const { pet, meal, gem, alloy, weapon: legend, day } = HUNTS[hunt]!;
  const id = huntDoor(hunt);
  const slot = data.jobs.explore.toolSlot;
  if (legend) {
    s.tools.owned.push(legend);
    s.tools.equipped[slot] = legend;
  }
  const { door } = huntDoors(data).find((x) => x.door.id === id)!;
  s.fields.traces[id] = { found: traceNeed(data, door), missed: 0 };
  const sky = data.world.sky.kinds.find((k) => k.id === day);
  if (sky) {
    s.clock.day = sky.first;
    // 비바람에 길이 막히지 않은 날로
    while (isJobClosedByWeather(data, s.meta, s.clock.day, data.jobs.explore.id))
      s.clock.day += sky.every;
    s.fields.doors[id] = 1;
  }
  s.pets.with = [addPet(s, data, pet).no];
  const weapon = s.tools.equipped[slot]!;
  if (alloy) s.gear.alloy[weapon] = alloy;
  for (const id of Object.values(s.tools.equipped)) s.gear.plus[id] = 3;
  s.gear.gems[weapon] = [gem];
  s.kitchen.meal = { day: s.clock.day, itemId: meal, tier: 1 };
}

/** 넋을 넣은 무기를 들고 우두머리 앞에(M9-105): `?try=souled.tongue`. 엄니는 칼, 혀는 창, 비늘은 방망이 */
const SOULED = /^souled\.?/;
const SOUL_HANDS: Record<string, string> = { tusk: 'sword', tongue: 'spear', scale: 'club' };
const soulOf = (data: GameData, id: string) =>
  data.gear.souls.find((x) => x.kit === id.replace(SOULED, '')) ?? data.gear.souls[0]!;

function withSoul(s: GameState, data: GameData, fieldId: string): void {
  const soul = soulOf(data, fieldId);
  const slot = data.jobs.explore.toolSlot;
  const { tier } = data.toolById[s.tools.equipped[slot]!]!;
  const style = `style.${SOUL_HANDS[soul.kit]}`;
  const { id } = data.tools.find((x) => x.style === style && x.tier === tier)!;
  if (!s.tools.owned.includes(id)) s.tools.owned.push(id);
  s.tools.equipped[slot] = id;
  s.fields.doors[soul.door] = 1;
  // 이긴 문이 다시 열리고 길이 막히지 않은 날로
  s.clock.day = 10;
  while (isJobClosedByWeather(data, s.meta, s.clock.day, data.jobs.explore.id)) s.clock.day += 1;
  s.gear.souls[soul.id] = s.clock.day;
  s.gear.soulOf[id] = soul.id;
}

/** 진화한 칼로(M9-89): `?try=silver` 대숲, `.boar` 우두머리 앞, `.dragon` 물빛 용 앞, `.leak` 진화 전에 샐 때. `abyss.silver`는 굴 */
const SILVER = /^silver\b|\.silver$/;
const SILVER_DRAGON = 'silver.dragon';
function withSilver(s: GameState, data: GameData, fieldId: string): void {
  const slot = data.jobs.explore.toolSlot;
  const { tier } = data.toolById[s.tools.equipped[slot]!]!;
  const { id } = data.tools.find((x) => x.style === 'style.sword' && x.tier === tier)!;
  if (!s.tools.owned.includes(id)) s.tools.owned.push(id);
  s.tools.equipped[slot] = id;
  const { level } = data.level.evolve;
  const leaks = fieldId.endsWith('.leak');
  s.self.xp = xpForLevel(data, leaks ? level - 1 : level);
  if (!leaks) s.stats[EVO_STAT.done] = 1;
  // 그 레벨까지 온 사람답게 점수를 찍는다. 첫 칼과 맨몸이면 진화해도 티가 안 난다
  s.self.points.might = 50;
  s.self.points.body = level - 2 - 50;
}

/** 먹고 바뀐 몸으로 대숲의 냇가에(M9-107): `?try=ate.ice`. 뒤에 `.boar`를 붙이면 우두머리 앞 */
const ATE = /^ate\b/;
const ateOf = (id: string): BodyId => BODY_IDS.find((b) => b === id.split('.')[1]) ?? 'dough';
function atBrook(data: GameData): { data: GameData; field: FieldDef } {
  const field: FieldDef = { ...data.fieldById['field.bamboo']!, spawn: [330, 1120] };
  return { data: { ...data, fieldById: { ...data.fieldById, [field.id]: field } }, field };
}

/** 끝없는 굴 맛보기: 용의 갑옷과 칼을 갖추고 무너진 갱의 구멍 앞에 선다(M8-11a) */
const ABYSS = /^(abyss|trial)\.?/;
function atAbyss(data: GameData): { data: GameData; field: FieldDef } {
  const [x, y] = data.abyss.hole;
  const field: FieldDef = { ...data.fieldById[data.abyss.at]!, spawn: [x, y + 62] };
  return { data: { ...data, fieldById: { ...data.fieldById, [field.id]: field } }, field };
}

/** 레어 펫 맛보기(`?try=pet.mole`): 그 펫을 주는 정예 앞에 서고, 이기면 반드시 따라온다 */
function atPet(data: GameData, id: string): { data: GameData; field: FieldDef } {
  const def = data.petById[id];
  const at = data.fields.fields.flatMap((field) =>
    field.doors.filter((d) => def?.from?.foes[0] === doorFoeId(data, field, d)),
  )[0];
  const { pets } = data;
  const sure = Object.fromEntries(
    Object.entries(pets.grades).map(([k, g]) => [
      k,
      g.drop ? { ...g, drop: { ...g.drop, chance: 1, unlock: { all: [] } } } : g,
    ]),
  ) as typeof pets.grades;
  return atDoor({ ...data, pets: { ...pets, grades: sure } }, at?.id ?? '');
}

/** 사냥꾼 비법 맛보기(`?try=hunter`, `?try=hunter.imugi`): 명인이 되어 그 문 앞에 선다 */
const HUNTER = /^hunter\.?/;

/** 특이한 적 맛보기(`?try=odd.silver_raccoon`): 그 하나만 나온 필드에서 바로 앞에 선다 */
function atOdd(data: GameData, id: string): { data: GameData; field: FieldDef } | null {
  for (const f of data.fields.fields) {
    const site = data.trailById[f.site]!;
    const odd = site.rooms.find((r) => r.id === `room.${id.replace('.', '_')}`);
    if (odd?.kind !== 'fight' || !odd.odd || !(odd.odd in f.foes.rooms)) continue;
    const walk = fieldWalk(f, 12).def;
    const [x, y] = f.foes.spots.find(([sx, sy]) => canStand(walk, sx, sy + 190, 12))!;
    const field: FieldDef = {
      ...f,
      spawn: [x, y + 178],
      foes: { ...f.foes, count: [1, 1], spots: [[x, y]] },
    };
    const rooms = site.rooms.filter((r) => r.kind !== 'fight' || !r.odd || r === odd);
    return {
      data: {
        ...data,
        fields: {
          ...data.fields,
          params: { ...data.fields.params, odd: { chance: 1, scent: 1 } },
        },
        fieldById: { ...data.fieldById, [f.id]: field },
        trailById: { ...data.trailById, [f.site]: { ...site, rooms } },
      },
      field,
    };
  }
  return null;
}

/** 타는 맛을 보는 곳(M9-05 ③): 숨은 길이 바로 보이는 자리 */
const RIDES: Record<string, readonly [field: string, spawn: [number, number]]> = {
  charcoal_pig: ['field.deerpass', [400, 1050]],
  tiny_spider: ['field.flatrock', [830, 640]],
  little_imugi: ['field.well', [440, 930]],
  firebird: ['field.flatrock', [830, 640]],
  moon_rabbit: ['field.deerpass', [400, 1050]],
  sky_whale: ['field.well', [440, 930]],
};
const rideOf = (id: string | null | undefined) => (id?.startsWith('ride.') ? id.slice(5) : '');
function atRide(data: GameData, id: string) {
  const [at, spawn] = RIDES[id]!;
  const field = { ...data.fieldById[at]!, spawn };
  return { data: { ...data, fieldById: { ...data.fieldById, [at]: field } }, field };
}

function giveKey(s: GameState, data: GameData, { open }: FieldDef['secrets'][number]): void {
  if (open.by === 'bomb') addToInventory(s.inventory, data.jobs.explore.params.bombItem, 3);
  if (open.by === 'pet') {
    s.pets.with = [addPet(s, data, open.pet).no];
  }
  if (open.by === 'clue') {
    // 전설을 만날 조건을 모두 갖춘 날: 쪽지와 동료를 주고, 여러 번 헛걸음한 것으로 친다
    const { how } = data.legendById[open.legend]!;
    s.legends.clues[open.legend] = [0, 1, 2, 3];
    s.legends.misses[open.legend] = 9;
    if ('pet' in how) {
      s.pets.with = [addPet(s, data, how.pet).no];
    }
  }
  if (open.by === 'skill') {
    // 초전설의 자리: 그 하늘이 뜬 날의 명인으로 간다(M8-06d)
    const def = data.legendById[open.legend]!;
    s.legends.clues[def.id] = [0, 1, 2, 3];
    s.fame.points[data.fameByJob[def.job]!.id] = 1_000_000;
    while (!isLegendTime(s, data, def, s.clock.day)) s.clock.day += 1;
  }
  if (open.by === 'trick') s.fame.points[data.fameByJob[data.jobs.explore.id]!.id] = 1_000_000;
}

export function TryField(props: { data: GameData; fieldId: string | null }) {
  // 아래에서 필드를 베껴 고치기 전에 나무와 바위부터 채운다
  fillFieldProps(props.data);
  const secret = props.fieldId?.startsWith('secret') ? props.fieldId : null;
  const near = useMemo(
    () =>
      ABYSS.test(props.fieldId ?? '')
        ? atAbyss(props.data)
        : props.fieldId === FELL
          ? atTree(props.data)
          : MATES.test(props.fieldId ?? '')
            ? toughDoor(atDoor(props.data, `door.${teamOf(props.fieldId!).door}`))
            : HUNTER.test(props.fieldId ?? '')
              ? atDoor(props.data, `door.${props.fieldId!.replace(HUNTER, '') || 'boar'}`)
              : ATE.test(props.fieldId ?? '') || props.fieldId?.startsWith('silver')
                ? props.fieldId === SILVER_DRAGON
                  ? atDoor(props.data, huntDoor('water_dragon'))
                  : props.fieldId!.endsWith('.boar')
                    ? atDoor(props.data, 'door.boar')
                    : atBrook(props.data)
                : SOULED.test(props.fieldId ?? '')
                  ? atDoor(props.data, soulOf(props.data, props.fieldId!).door)
                  : HUNT.test(props.fieldId ?? '')
                    ? atDoor(props.data, huntDoor(huntId(props.fieldId!)))
                    : props.fieldId?.startsWith('door')
                      ? atDoor(props.data, props.fieldId)
                      : props.fieldId?.startsWith('odd')
                        ? atOdd(props.data, props.fieldId)
                        : props.fieldId?.startsWith('pet')
                          ? atPet(props.data, props.fieldId)
                          : rideOf(props.fieldId) in RIDES
                            ? atRide(props.data, rideOf(props.fieldId))
                            : null,
    [],
  );
  const data = useMemo(
    () => near?.data ?? (secret ? atSecret(props.data, secret) : props.data),
    [],
  );
  const spot = secret && Object.values(data.fieldById).find((f) => f.spawn === f.secrets[0]?.at);
  const disguised = props.fieldId === 'field.mask';
  const fieldId = disguised ? 'field.mossbog' : ((spot || near?.field)?.id ?? props.fieldId);
  const trade = fieldId?.startsWith('road') ? fieldId.slice('road.'.length) : null;
  const field = data.fieldById[fieldId ?? ''] ?? data.fields.fields[0]!;
  const [round, setRound] = useState(0);
  const [done, setDone] = useState<Extract<GameEvent, { type: 'job/completed' }> | null>(null);
  const [ended, setEnded] = useState(false);
  const [fights, setFights] = useState(0);
  /** 끝없는 굴에서 비운 가장 깊은 층 */
  const [depth, setDepth] = useState(0);
  const context = useMemo(() => {
    if (trade !== null)
      return {
        game: createGameStore(data, outForTrade(data, trade)),
        data,
        store: memoryStore(),
        storageOk: true,
        createNewGame: () => outForTrade(data, trade),
      };
    const deep = ABYSS.test(props.fieldId ?? '');
    const team = MATES.test(props.fieldId ?? '') ? teamOf(props.fieldId!) : null;
    const silver = SILVER.test(props.fieldId ?? '');
    const hunt =
      deep || props.fieldId === SILVER_DRAGON
        ? 'water_dragon'
        : HUNT.test(props.fieldId ?? '')
          ? huntId(props.fieldId!)
          : team && team.door in HUNTS
            ? team.door
            : null;
    const outfit = hunt
      ? HUNTS[hunt]!.outfit
      : silver
        ? HUNTS.water_dragon!.outfit
        : outfitFor(field);
    const ready = outForWalk(data, field, outfit);
    if (disguised) {
      ready.fields.doors['door.bandit_chief'] = ready.clock.day;
      ready.outfit.guises = ['bandit'];
      ready.outfit.guise = 'bandit';
    }
    // 높은 산은 눈 오는 날에 가 본다
    const { clock, meta } = ready;
    while (field.high && peakWeatherOn(data, meta, clock.day).id !== 'weather.snow') clock.day += 1;
    // 앞의 문을 이겨야 열리는 필드(얼음 폭포)
    for (const id of doorsIn(field.unlock)) ready.fields.doors[id] = 1;
    if (hunt) readyForHunt(ready, data, hunt);
    if (team) withTeam(ready, data, team);
    if (SOULED.test(props.fieldId ?? '')) withSoul(ready, data, props.fieldId!);
    if (silver) withSilver(ready, data, props.fieldId!);
    if (ATE.test(props.fieldId ?? ''))
      ready.kitchen.body = { day: ready.clock.day, id: ateOf(props.fieldId!) };
    if (props.fieldId === FELL) ready.stats['rivals.daepae'] = 1;
    if (DEEP.test(props.fieldId ?? '') || DEN.test(props.fieldId ?? ''))
      withDeep(ready, data, props.fieldId!);
    if (BOAR.test(props.fieldId ?? '')) meetBoar(ready, data, props.fieldId!);
    if (deep) ready.fields.doors['door.charcoal'] = 1;
    // 최종 보스 다섯을 모두 이긴 사람이 이어 달린다(M8-11b)
    if (props.fieldId === 'trial')
      for (const { door } of huntDoors(data))
        if (door.guard?.rank === 'final') ready.fields.doors[door.id] = 1;
    // 흰 범 새끼를 타고 달린다(M8-06c)
    if (props.fieldId === 'ride') addPet(ready, data, 'pet.white_cub', { attr: 'light' });
    if (rideOf(props.fieldId) in RIDES)
      addPet(ready, data, `pet.${rideOf(props.fieldId)}`, { attr: 'light' });
    if (GROW.test(props.fieldId ?? '')) grownPets(ready, data, props.fieldId!);
    // 새끼 용이 하늘에서 따라온다(M8-06e)
    if (props.fieldId === 'ride.dragon') addPet(ready, data, 'pet.baby_dragon', { attr: 'light' });
    // 천마를 타고 달린다(M8-06d)
    if (props.fieldId === 'ride.sky') addPet(ready, data, 'pet.sky_horse', { attr: 'wind' });
    if (spot) giveKey(ready, data, spot.secrets[0]!);
    if (HUNTER.test(props.fieldId ?? ''))
      ready.fame.points[data.fameByJob[data.jobs.explore.id]!.id] = data.fame.tiers[2]!.min;
    const game = createGameStore(data, ready);
    const { player } = game.getState();
    const foods = Array.from({ length: FOODS }, () => outfit.food);
    const gate = gatesOf(data, player.regionId).find((f) => f.site === field.site)!;
    game.dispatch({ type: 'field/enter', to: gate.id, foods, bombs: spot ? 3 : 0 });
    for (const { id, side } of roadOf(data, field.id, player.regionId)) {
      if (game.getState().fields.out?.at === field.id) break;
      // 다른 샛길에는 들르지 않는다(이끼 늪에서 절터와 소굴이 갈라진다)
      if (data.fieldById[id] && (!side || id === field.id))
        game.dispatch({ type: 'field/go', to: id });
    }
    if (props.fieldId === 'trial') {
      const s = structuredClone(game.getState());
      readyForLord(s, data);
      game.replaceState(s);
    }
    const den = DEN.exec(props.fieldId ?? '')?.[1];
    const floor = den
      ? denFloor(meta.seed, game.getState().clock.day, den)
      : parseInt(props.fieldId?.replace(ABYSS, '') ?? '', 10);
    if (deep && floor > 0) {
      const s = structuredClone(game.getState());
      const picks = startPicks(data, floor);
      s.fields.abyss = floor - 1;
      if (floor >= data.abyss.lord.every) readyForLord(s, data);
      s.fields.out!.abyss = { floor, day: s.clock.day, boons: [], picks, beaten: [], trial: null };
      game.replaceState(s);
    }
    return {
      game,
      data,
      store: memoryStore(),
      storageOk: true,
      createNewGame: () => outForWalk(data, field, outfit),
    };
  }, [round]);
  useEffect(() => installTestHooks(context.game), [context]);
  const goHome = () => location.assign(location.pathname);
  const outcome = done?.trip?.lost ? 'lost' : 'home';
  return (
    <GameContext.Provider value={context}>
      {!ended && (
        <FieldScreen
          arrive={disguised ? 'field.den' : null}
          brim={/^(burst|mates\.6)/.test(props.fieldId ?? '')}
          key={round}
          covered={false}
          onHome={(events, before) => {
            setFights(before.fields.out!.fights);
            setDepth(ABYSS.test(props.fieldId ?? '') ? before.fields.abyss : 0);
            const end = events.find((e) => e.type === 'job/completed');
            // 한 일 없이 돌아오면 셈이 없다
            setDone(end?.type === 'job/completed' ? end : null);
            setEnded(true);
          }}
          onReport={() => {}}
        />
      )}
      {ended && (
        <Dialog label={t.outcome[outcome]} testId="try-result" onClose={goHome}>
          <h2 class="dialog__title" data-outcome={outcome}>
            {outcome === 'lost' ? '😵' : field.emoji} {t.outcome[outcome]}
          </h2>
          <dl class="kv">
            <dt>{depth > 0 ? windowText.abyss.tryDone : t.beaten}</dt>
            <dd>{depth || fights}</dd>
            <dt>{t.found}</dt>
            <dd>
              {!done?.items.length
                ? t.none
                : done.items.map((b) => `${data.itemById[b.itemId]!.emoji} ${b.qty}`).join('  ')}
            </dd>
            {!!done?.money && (
              <>
                <dt>{t.sold}</dt>
                <dd>{formatMoney(done.money)}</dd>
              </>
            )}
          </dl>
          <p class="muted small">{t.note}</p>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={() => {
                setEnded(false);
                setRound(round + 1);
              }}
              data-testid="try-again"
            >
              {t.again}
            </button>
            <button type="button" class="button" onClick={goHome} data-testid="try-back">
              {t.back}
            </button>
          </div>
        </Dialog>
      )}
    </GameContext.Provider>
  );
}
