/**
 * 콘텐츠 데이터 검증과 GameData 생성.
 * 1단계: 파일별 zod 스키마(형식)  2단계: 교차참조(없는 ID, 중복, 분류 규칙, 순서·순환, 코어 필수 능력치).
 * 순수 함수라 게임·시뮬레이터·검증 스크립트·테스트가 같이 쓴다.
 */
import { z } from 'zod';
import { flickData } from './flick';
import { riverData } from './river';
import { rodData } from './rod';
import { sledData } from './sled';
import { REQUIRED_STAT_IDS, RECORD_IDS } from '../core/statIds';
import { rivalData } from './rivals';
import {
  FILE_SCHEMAS,
  fishingSchema,
  diveSchema,
  miningSchema,
  carrySchema,
  haggleSchema,
  farmcareSchema,
  exploreSchema,
  workshopSchema,
  type BankConfig,
  type CarryConfig,
  type CarryErrand,
  type CustomerType,
  type Condition,
  type Effect,
  type FishingConfig,
  type FishingZone,
  type GameConfig,
  type EventDef,
  type GradeDef,
  type HaggleConfig,
  type HaggleStall,
  type FarmcareConfig,
  type ExploreConfig,
  type ExploreSite,
  type GearConfig,
  type PetDef,
  type PetsConfig,
  type WorkshopConfig,
  type WorkersConfig,
  type WorksConfig,
  type AssetDef,
  type HappeningDef,
  type HappeningsConfig,
  type NeighborDef,
  type NeighborsConfig,
  type CookingConfig,
  type SecretDish,
  type FindDef,
  type LevelConfig,
  type FameConfig,
  type FameField,
  type LegendDef,
  type LegendsConfig,
  type RarityConfig,
  type DishDef,
  type ProjectDef,
  type CombatBase,
  type FoeCard,
  type MapsConfig,
  type Place,
  type PlaceWindow,
  type RegionMap,
  type WorkSite,
  type RecipeDef,
  type ItemDef,
  type MarketConfig,
  type MasteryConfig,
  type FarmConfig,
  type CropDef,
  type FieldDef,
  type AbyssConfig,
  type FairConfig,
  type InnConfig,
  type WanderersConfig,
  type WatchConfig,
  type MuseumConfig,
  type ExamsConfig,
  type CardsConfig,
  type TavernConfig,
  type FeudConfig,
  type GroveConfig,
  type TradeConfig,
  type AffairsConfig,
  type NotesConfig,
  type NightConfig,
  type CasesConfig,
  type WaysConfig,
  type FeteConfig,
  type CourtConfig,
  type RingConfig,
  type FieldsConfig,
  type ShopConfig,
  type ShopSpot,
  type MasteryLevel,
  type ReputationConfig,
  type QuestClient,
  type QuestsConfig,
  type QuestTemplate,
  type DiveConfig,
  type DiveSite,
  type MiningConfig,
  type MiningLayer,
  type RawGameData,
  type RegionDef,
  type StatDef,
  type SupplyDef,
  type TermProduct,
  type WeatherDef,
  type WorldConfig,
  type ToolDef,
  type OutfitDef,
  type ToolsFile,
} from './schema';

export interface DataIssue {
  /** 문제가 있는 파일. 예) `items.json`, `jobs/fishing.json` */
  file: string;
  /** 파일 안의 위치. 예) `[3].category`, `zones[0].catches[2].item` */
  path: string;
  message: string;
}

export interface JobDef {
  id: string;
  name: string;
  emoji: string;
  unlock: Condition;
  /** 이 노가다에 장착해야 하는 도구 슬롯(없으면 도구 없이) */
  toolSlot?: string;
  /** 한 판에 쓰는 게임 시간 */
  hours: number;
}

export type SlotDef = ToolsFile['slots'][number];

/** 검증을 통과한 콘텐츠 데이터와 ID 색인 */
export interface GameData {
  game: GameConfig;
  items: readonly ItemDef[];
  itemById: Readonly<Record<string, ItemDef>>;
  regions: readonly RegionDef[];
  regionById: Readonly<Record<string, RegionDef>>;
  /** order 오름차순 */
  grades: readonly GradeDef[];
  gradeById: Readonly<Record<string, GradeDef>>;
  slots: readonly SlotDef[];
  slotById: Readonly<Record<string, SlotDef>>;
  /** 일옷(M9-20b) */
  outfits: readonly OutfitDef[];
  tools: readonly ToolDef[];
  toolById: Readonly<Record<string, ToolDef>>;
  /** 마을에서 파는 소모품 */
  supplies: readonly SupplyDef[];
  supplyByItem: Readonly<Record<string, SupplyDef>>;
  stats: readonly StatDef[];
  statById: Readonly<Record<string, StatDef>>;
  market: MarketConfig;
  bank: BankConfig;
  /** 날씨·사건·소문 */
  world: WorldConfig;
  /** 의뢰 게시판 */
  quests: QuestsConfig;
  questTemplateById: Readonly<Record<string, QuestTemplate>>;
  questClientById: Readonly<Record<string, QuestClient>>;
  /** 평판 범위와 단계(min 오름차순) */
  reputation: ReputationConfig;
  /** 숙련도: 빠른 작업 설정과 노가다별 단계(노가다 ID → 단계, xp 오름차순) */
  mastery: MasteryConfig;
  masteryLevelsByJob: Readonly<Record<string, readonly MasteryLevel[]>>;
  /** 밭과 작물(M3-02) */
  farm: FarmConfig;
  cropById: Readonly<Record<string, CropDef>>;
  /** 가게(M3-06) */
  shop: ShopConfig;
  workers: WorkersConfig;
  works: WorksConfig;
  /** 오늘의 일(M8-01) */
  happenings: HappeningsConfig;
  happeningById: Readonly<Record<string, HappeningDef>>;
  /** 이웃(M8-01) */
  neighbors: NeighborsConfig;
  /** 요리(M8-02b). 음식 물건 ID → 음식 */
  cooking: CookingConfig;
  /** 등급과 귀한 것(M8-07a) */
  rarity: RarityConfig;
  /** 내 레벨과 스탯(M8-07b) */
  level: LevelConfig;
  /** 분야 명성(M8-07d). 노가다 ID·물건 분류 → 분야 */
  fame: FameConfig;
  fameById: Readonly<Record<string, FameField>>;
  legends: LegendsConfig;
  legendById: Readonly<Record<string, LegendDef>>;
  fameByJob: Readonly<Record<string, FameField>>;
  fameByCategory: Readonly<Record<string, FameField>>;
  /** 나오는 곳(낚시 자리·층·작물·탐험지) → 귀한 것 */
  findsBySite: Readonly<Record<string, readonly FindDef[]>>;
  dishByItem: Readonly<Record<string, DishDef>>;
  neighborById: Readonly<Record<string, NeighborDef>>;
  assetById: Readonly<Record<string, AssetDef>>;
  projectById: Readonly<Record<string, ProjectDef>>;
  combat: CombatBase;
  /** 장비 강화·대장장이(M5-03) */
  gear: GearConfig;
  /** 동료(M5-05) */
  pets: PetsConfig;
  petById: Readonly<Record<string, PetDef>>;
  enemyById: Readonly<Record<string, FoeCard>>;
  maps: MapsConfig;
  mapByRegion: Readonly<Record<string, RegionMap>>;
  /** 지역 ID나 필드 ID → 걸어 다니는 지도 */
  mapById: Readonly<Record<string, RegionMap>>;
  fields: FieldsConfig;
  abyss: AbyssConfig;
  fair: FairConfig;
  inn: InnConfig;
  wanderers: WanderersConfig;
  watch: WatchConfig;
  museum: MuseumConfig;
  exams: ExamsConfig;
  cards: CardsConfig;
  tavern: TavernConfig;
  feud: FeudConfig;
  grove: GroveConfig;
  trade: TradeConfig;
  affairs: AffairsConfig;
  notes: NotesConfig;
  night: NightConfig;
  fete: FeteConfig;
  cases: CasesConfig;
  ways: WaysConfig;
  court: CourtConfig;
  ring: RingConfig;
  fieldById: Readonly<Record<string, FieldDef>>;
  /** 산길 ID → 그 산길이 바뀐 필드들(M8-08). 없으면 아직 산길 */
  fieldsBySite: Readonly<Record<string, readonly FieldDef[]>>;
  placeById: Readonly<Record<string, Place>>;
  workSiteById: Readonly<Record<string, WorkSite>>;
  spotById: Readonly<Record<string, ShopSpot>>;
  weatherById: Readonly<Record<string, WeatherDef>>;
  eventById: Readonly<Record<string, EventDef>>;
  jobs: {
    fishing: FishingConfig;
    mining: MiningConfig;
    carry: CarryConfig;
    haggle: HaggleConfig;
    farmcare: FarmcareConfig;
    workshop: WorkshopConfig;
    explore: ExploreConfig;
    dive: DiveConfig;
  };
  /** 공방 레시피(M3-04) */
  recipeById: Readonly<Record<string, RecipeDef>>;
  /** 노가다 목록(화면 표시 순서) */
  jobList: readonly JobDef[];
  jobById: Readonly<Record<string, JobDef>>;
  zoneById: Readonly<Record<string, FishingZone>>;
  /** 광맥 층 */
  layerById: Readonly<Record<string, MiningLayer>>;
  /** 짐 나르기 일감 */
  errandById: Readonly<Record<string, CarryErrand>>;
  /** 좌판 흥정 자리 */
  stallById: Readonly<Record<string, HaggleStall>>;
  /** 탐험지(M5-04) */
  trailById: Readonly<Record<string, ExploreSite>>;
  /** 물질 자리(M6-04) */
  reefById: Readonly<Record<string, DiveSite>>;
  termProductById: Readonly<Record<string, TermProduct>>;
  customerTypeById: Readonly<Record<string, CustomerType>>;
}

export type ValidationResult = { ok: true; data: GameData } | { ok: false; issues: DataIssue[] };

const FILE_NAMES = {
  game: 'game.json',
  items: 'items.json',
  regions: 'regions.json',
  grades: 'grades.json',
  tools: 'tools.json',
  stats: 'stats.json',
  market: 'market.json',
  bank: 'bank.json',
  world: 'world.json',
  quests: 'quests.json',
  reputation: 'reputation.json',
  mastery: 'mastery.json',
  farm: 'farm.json',
  shop: 'shop.json',
  workers: 'workers.json',
  works: 'works.json',
  happenings: 'happenings.json',
  neighbors: 'neighbors.json',
  cooking: 'cooking.json',
  rarity: 'rarity.json',
  level: 'level.json',
  fame: 'fame.json',
  legends: 'legends.json',
  combat: 'combat.json',
  gear: 'gear.json',
  pets: 'pets.json',
  maps: 'maps.json',
  fields: 'fields.json',
  abyss: 'abyss.json',
  fair: 'fair.json',
  inn: 'inn.json',
  wanderers: 'wanderers.json',
  watch: 'watch.json',
  museum: 'museum.json',
  exams: 'exams.json',
  cards: 'cards.json',
  tavern: 'tavern.json',
  feud: 'feud.json',
  grove: 'grove.json',
  trade: 'trade.json',
  affairs: 'affairs.json',
  notes: 'notes.json',
  night: 'night.json',
  fete: 'fete.json',
  cases: 'cases.json',
  ways: 'ways.json',
  court: 'court.json',
  ring: 'ring.json',
  fishing: 'jobs/fishing.json',
  mining: 'jobs/mining.json',
  carry: 'jobs/carry.json',
  haggle: 'jobs/haggle.json',
  farmcare: 'jobs/farmcare.json',
  workshop: 'jobs/workshop.json',
  explore: 'jobs/explore.json',
  dive: 'jobs/dive.json',
} as const;

function formatPath(path: readonly PropertyKey[]): string {
  let out = '';
  for (const part of path) {
    if (typeof part === 'number') out += `[${part}]`;
    else out += out === '' ? String(part) : `.${String(part)}`;
  }
  return out === '' ? '(파일 전체)' : out;
}

function parseFile<S extends z.ZodType>(
  schema: S,
  value: unknown,
  file: string,
  issues: DataIssue[],
): z.infer<S> | undefined {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    issues.push({ file, path: formatPath(issue.path), message: issue.message });
  }
  return undefined;
}

function indexById<T extends { id: string }>(
  list: readonly T[],
  file: string,
  pathOf: (index: number) => string,
  issues: DataIssue[],
): Record<string, T> {
  const out: Record<string, T> = {};
  list.forEach((entry, index) => {
    if (Object.hasOwn(out, entry.id)) {
      issues.push({ file, path: pathOf(index), message: `ID가 중복됩니다: ${entry.id}` });
      return;
    }
    out[entry.id] = entry;
  });
  return out;
}

/** 조건 트리에서 참조하는 ID를 모은다 */
function collectConditionRefs(
  condition: Condition,
  out: {
    grades: string[];
    stats: string[];
    records: string[];
    bosses: string[];
    doors: string[];
    projects: string[];
    skies: string[];
  } = {
    grades: [],
    stats: [],
    records: [],
    bosses: [],
    doors: [],
    projects: [],
    skies: [],
  },
) {
  if ('grade' in condition) out.grades.push(condition.grade);
  else if ('stat' in condition) out.stats.push(condition.stat);
  else if ('record' in condition) out.records.push(condition.record);
  else if ('boss' in condition) out.bosses.push(condition.boss);
  else if ('door' in condition) out.doors.push(condition.door);
  else if ('project' in condition) out.projects.push(condition.project);
  else if ('sky' in condition) out.skies.push(condition.sky);
  else if ('all' in condition) condition.all.forEach((c) => collectConditionRefs(c, out));
  else if ('any' in condition) condition.any.forEach((c) => collectConditionRefs(c, out));
  else if ('not' in condition) collectConditionRefs(condition.not, out);
  return out;
}

const findsBySite = (finds: readonly FindDef[]): Record<string, FindDef[]> => {
  const out: Record<string, FindDef[]> = {};
  for (const f of finds) for (const s of f.sites) (out[s] ??= []).push(f);
  return out;
};

/** 필드도 마을과 같은 걷는 지도로 본다(장소·주민은 없다) */
const fieldMap = (f: FieldDef): RegionMap => ({
  region: f.id,
  width: f.width,
  height: f.height,
  spawn: f.spawn,
  areas: f.areas,
  props: f.props,
  places: [],
  works: [],
  crews: {},
  walkers: [],
});

/** 비법 음식을 여느 음식의 꼴로 편다: 재료 종류로 정해지는 음식의 효과에 비법의 효과를 등급마다 더한다 */
function secretDish(
  cooking: CookingConfig,
  itemById: Readonly<Record<string, ItemDef>>,
  secret: SecretDish,
): DishDef {
  const have: Record<string, number> = {};
  for (const id of secret.items) {
    const g =
      cooking.groups.find((x) => x.items.includes(id)) ??
      cooking.groups.find((x) => x.categories.includes(itemById[id]?.category ?? ''));
    if (g) have[g.id] = (have[g.id] ?? 0) + 1;
  }
  const base = cooking.dishes.find((d) =>
    Object.entries(d.needs).every(([g, n]) => (have[g] ?? 0) >= n),
  )!;
  const each = (x: number) => cooking.tiers.map(() => x);
  return {
    ...base,
    item: secret.item,
    desc: secret.desc,
    effects: [
      ...base.effects,
      ...secret.effects.map((e) =>
        'mul' in e ? { stat: e.stat, mul: each(e.mul) } : { stat: e.stat, add: each(e.add) },
      ),
    ],
  };
}

export function validateGameData(raw: RawGameData): ValidationResult {
  const issues: DataIssue[] = [];

  // ── 1단계: 파일별 형식 ──
  const game = parseFile(FILE_SCHEMAS.game, raw.game, FILE_NAMES.game, issues);
  const items = parseFile(FILE_SCHEMAS.items, raw.items, FILE_NAMES.items, issues);
  const regions = parseFile(FILE_SCHEMAS.regions, raw.regions, FILE_NAMES.regions, issues);
  const grades = parseFile(FILE_SCHEMAS.grades, raw.grades, FILE_NAMES.grades, issues);
  const toolsFile = parseFile(FILE_SCHEMAS.tools, raw.tools, FILE_NAMES.tools, issues);
  const stats = parseFile(FILE_SCHEMAS.stats, raw.stats, FILE_NAMES.stats, issues);
  const market = parseFile(FILE_SCHEMAS.market, raw.market, FILE_NAMES.market, issues);
  const bank = parseFile(FILE_SCHEMAS.bank, raw.bank, FILE_NAMES.bank, issues);
  const world = parseFile(FILE_SCHEMAS.world, raw.world, FILE_NAMES.world, issues);
  const quests = parseFile(FILE_SCHEMAS.quests, raw.quests, FILE_NAMES.quests, issues);
  const reputation = parseFile(
    FILE_SCHEMAS.reputation,
    raw.reputation,
    FILE_NAMES.reputation,
    issues,
  );
  const mastery = parseFile(FILE_SCHEMAS.mastery, raw.mastery, FILE_NAMES.mastery, issues);
  const farm = parseFile(FILE_SCHEMAS.farm, raw.farm, FILE_NAMES.farm, issues);
  const shop = parseFile(FILE_SCHEMAS.shop, raw.shop, FILE_NAMES.shop, issues);
  const workers = parseFile(FILE_SCHEMAS.workers, raw.workers, FILE_NAMES.workers, issues);
  const combat = parseFile(FILE_SCHEMAS.combat, raw.combat, FILE_NAMES.combat, issues);
  const gear = parseFile(FILE_SCHEMAS.gear, raw.gear, FILE_NAMES.gear, issues);
  const pets = parseFile(FILE_SCHEMAS.pets, raw.pets, FILE_NAMES.pets, issues);
  const explore = parseFile(exploreSchema, raw.jobs.explore, FILE_NAMES.explore, issues);
  const works = parseFile(FILE_SCHEMAS.works, raw.works, FILE_NAMES.works, issues);
  const cooking = parseFile(FILE_SCHEMAS.cooking, raw.cooking, FILE_NAMES.cooking, issues);
  const rarity = parseFile(FILE_SCHEMAS.rarity, raw.rarity, FILE_NAMES.rarity, issues);
  const level = parseFile(FILE_SCHEMAS.level, raw.level, FILE_NAMES.level, issues);
  const abyss = parseFile(FILE_SCHEMAS.abyss, raw.abyss, FILE_NAMES.abyss, issues);
  const fair = parseFile(FILE_SCHEMAS.fair, raw.fair, FILE_NAMES.fair, issues);
  const inn = parseFile(FILE_SCHEMAS.inn, raw.inn, FILE_NAMES.inn, issues);
  const exams = parseFile(FILE_SCHEMAS.exams, raw.exams, FILE_NAMES.exams, issues);
  const cards = parseFile(FILE_SCHEMAS.cards, raw.cards, FILE_NAMES.cards, issues);
  const tavern = parseFile(FILE_SCHEMAS.tavern, raw.tavern, FILE_NAMES.tavern, issues);
  const feud = parseFile(FILE_SCHEMAS.feud, raw.feud, FILE_NAMES.feud, issues);
  const trade = parseFile(FILE_SCHEMAS.trade, raw.trade, FILE_NAMES.trade, issues);
  const affairs = parseFile(FILE_SCHEMAS.affairs, raw.affairs, FILE_NAMES.affairs, issues);
  const notes = parseFile(FILE_SCHEMAS.notes, raw.notes, FILE_NAMES.notes, issues);
  const night = parseFile(FILE_SCHEMAS.night, raw.night, FILE_NAMES.night, issues);
  const ways = parseFile(FILE_SCHEMAS.ways, raw.ways, FILE_NAMES.ways, issues);
  const cases = parseFile(FILE_SCHEMAS.cases, raw.cases, FILE_NAMES.cases, issues);
  const fete = parseFile(FILE_SCHEMAS.fete, raw.fete, FILE_NAMES.fete, issues);
  const court = parseFile(FILE_SCHEMAS.court, raw.court, FILE_NAMES.court, issues);
  const grove = parseFile(FILE_SCHEMAS.grove, raw.grove, FILE_NAMES.grove, issues);
  const watch = parseFile(FILE_SCHEMAS.watch, raw.watch, FILE_NAMES.watch, issues);
  const museum = parseFile(FILE_SCHEMAS.museum, raw.museum, FILE_NAMES.museum, issues);
  const wanderers = parseFile(FILE_SCHEMAS.wanderers, raw.wanderers, FILE_NAMES.wanderers, issues);
  const ring = parseFile(FILE_SCHEMAS.ring, raw.ring, FILE_NAMES.ring, issues);
  const fame = parseFile(FILE_SCHEMAS.fame, raw.fame, FILE_NAMES.fame, issues);
  const legends = parseFile(FILE_SCHEMAS.legends, raw.legends, FILE_NAMES.legends, issues);
  const neighbors = parseFile(FILE_SCHEMAS.neighbors, raw.neighbors, FILE_NAMES.neighbors, issues);
  const happenings = parseFile(
    FILE_SCHEMAS.happenings,
    raw.happenings,
    FILE_NAMES.happenings,
    issues,
  );
  const maps = parseFile(FILE_SCHEMAS.maps, raw.maps, FILE_NAMES.maps, issues);
  const fields = parseFile(FILE_SCHEMAS.fields, raw.fields, FILE_NAMES.fields, issues);
  const fishing = parseFile(fishingSchema, raw.jobs.fishing, FILE_NAMES.fishing, issues);
  const dive = parseFile(diveSchema, raw.jobs.dive, FILE_NAMES.dive, issues);
  const mining = parseFile(miningSchema, raw.jobs.mining, FILE_NAMES.mining, issues);
  const carry = parseFile(carrySchema, raw.jobs.carry, FILE_NAMES.carry, issues);
  const haggle = parseFile(haggleSchema, raw.jobs.haggle, FILE_NAMES.haggle, issues);
  const farmcare = parseFile(farmcareSchema, raw.jobs.farmcare, FILE_NAMES.farmcare, issues);
  const workshop = parseFile(workshopSchema, raw.jobs.workshop, FILE_NAMES.workshop, issues);

  if (
    !game ||
    !items ||
    !regions ||
    !grades ||
    !toolsFile ||
    !stats ||
    !market ||
    !bank ||
    !world ||
    !quests ||
    !reputation ||
    !mastery ||
    !farm ||
    !shop ||
    !workers ||
    !works ||
    !happenings ||
    !neighbors ||
    !cooking ||
    !rarity ||
    !level ||
    !abyss ||
    !fair ||
    !inn ||
    !wanderers ||
    !watch ||
    !museum ||
    !exams ||
    !cards ||
    !tavern ||
    !feud ||
    !grove ||
    !trade ||
    !affairs ||
    !notes ||
    !night ||
    !fete ||
    !cases ||
    !ways ||
    !court ||
    !ring ||
    !fame ||
    !legends ||
    !combat ||
    !gear ||
    !pets ||
    !explore ||
    !maps ||
    !fields ||
    !fishing ||
    !mining ||
    !dive ||
    !carry ||
    !haggle ||
    !farmcare ||
    !workshop ||
    issues.length > 0
  ) {
    return { ok: false, issues };
  }

  // ── 2단계: 교차참조 ──
  const push = (file: string, path: string, message: string) =>
    issues.push({ file, path, message });

  const itemById = indexById(items, FILE_NAMES.items, (i) => `[${i}].id`, issues);
  const regionById = indexById(regions, FILE_NAMES.regions, (i) => `[${i}].id`, issues);
  const flick = z
    .object({
      region: z.string(),
      gift: z.string(),
      foes: z.tuple([
        z.object({ id: z.literal('granpa'), stone: z.literal('flat') }),
        z.object({ id: z.literal('kid'), stone: z.literal('bouncy') }),
        z.object({ id: z.literal('bear'), stone: z.literal('ember') }),
      ]),
    })
    .safeParse(flickData);
  if (!flick.success) push('flick.json', 'foes', flick.error.message);
  if (!regionById[flickData.region]) push('flick.json', 'region', '없는 온천 지역입니다');
  if (!itemById[flickData.gift]) push('flick.json', 'gift', '없는 알까기 보상입니다');

  const river = z
    .strictObject({
      region: z.string(),
      place: z.string(),
      rooms: z.literal(3),
      fish: z.array(z.string()).min(1),
      junk: z.array(z.enum(['boot', 'tofu', 'hat'])).min(1),
      seat: z.tuple([z.number(), z.number()]),
      cave: z.strictObject({
        place: z.string(),
        gifts: z.array(z.string()).min(1),
        perch: z.tuple([z.number(), z.number()]),
      }),
      ridge: z.strictObject({
        place: z.string(),
        gifts: z.array(z.string()).min(1),
        seat: z.tuple([z.number(), z.number()]),
      }),
      smelt: z.strictObject({ gifts: z.array(z.string()).min(1) }),
    })
    .safeParse(riverData);
  if (!river.success) push('river.json', '', river.error.message);
  if (!regionById[riverData.region]) push('river.json', 'region', '없는 지역입니다');
  for (const id of [
    ...riverData.fish,
    ...riverData.cave.gifts,
    ...riverData.ridge.gifts,
    ...riverData.smelt.gifts,
  ])
    if (!itemById[id]) push('river.json', 'gifts', `없는 물건입니다: ${id}`);

  const sled = z
    .strictObject({
      region: z.string(),
      place: z.string(),
      finds: z.array(z.string()).min(1),
      snowman: z.tuple([z.number(), z.number()]),
    })
    .safeParse(sledData);
  if (!sled.success) push('sled.json', '', sled.error.message);
  if (!regionById[sledData.region]) push('sled.json', 'region', '없는 지역입니다');
  sledData.finds.forEach((id, i) => {
    if (!itemById[id]) push('sled.json', `finds[${i}]`, `없는 물건입니다: ${id}`);
  });

  const rod = z
    .strictObject({
      region: z.string(),
      place: z.string(),
      neighbor: z.string(),
      finds: z.array(z.string()).min(1),
      boat: z.tuple([z.number(), z.number()]),
      sweeper: z.tuple([z.number(), z.number()]),
    })
    .safeParse(rodData);
  if (!rod.success) push('rod.json', '', rod.error.message);
  if (!regionById[rodData.region]) push('rod.json', 'region', '없는 지역입니다');
  if (!neighbors.people.some((n) => n.id === rodData.neighbor))
    push('rod.json', 'neighbor', '없는 이웃입니다');
  rodData.finds.forEach((id, i) => {
    if (!itemById[id]) push('rod.json', `finds[${i}]`, `없는 물건입니다: ${id}`);
  });

  const gradeById = indexById(grades, FILE_NAMES.grades, (i) => `[${i}].id`, issues);
  const slotById = indexById(toolsFile.slots, FILE_NAMES.tools, (i) => `slots[${i}].id`, issues);
  const toolById = indexById(toolsFile.tools, FILE_NAMES.tools, (i) => `tools[${i}].id`, issues);
  const statById = indexById(stats, FILE_NAMES.stats, (i) => `[${i}].id`, issues);
  const zoneById = indexById(fishing.zones, FILE_NAMES.fishing, (i) => `zones[${i}].id`, issues);
  const reefById = indexById(dive.sites, FILE_NAMES.dive, (i) => `sites[${i}].id`, issues);
  const layerById = indexById(mining.layers, FILE_NAMES.mining, (i) => `layers[${i}].id`, issues);
  const errandById = indexById(carry.errands, FILE_NAMES.carry, (i) => `errands[${i}].id`, issues);
  const stallById = indexById(haggle.stalls, FILE_NAMES.haggle, (i) => `stalls[${i}].id`, issues);
  const trailById = indexById(explore.sites, FILE_NAMES.explore, (i) => `sites[${i}].id`, issues);
  const neighborById = indexById(
    neighbors.people,
    FILE_NAMES.neighbors,
    (i) => `people[${i}].id`,
    issues,
  );
  const happeningById = indexById(
    happenings.kinds,
    FILE_NAMES.happenings,
    (i) => `kinds[${i}].id`,
    issues,
  );
  const assetById = indexById(works.assets, FILE_NAMES.works, (i) => `assets[${i}].id`, issues);
  const projectById = indexById(
    works.projects,
    FILE_NAMES.works,
    (i) => `projects[${i}].id`,
    issues,
  );
  const petById = indexById(pets.pets, FILE_NAMES.pets, (i) => `pets[${i}].id`, issues);
  const recipeById = indexById(
    workshop.recipes,
    FILE_NAMES.workshop,
    (i) => `recipes[${i}].id`,
    issues,
  );
  const termProductById = indexById(
    bank.term.products,
    FILE_NAMES.bank,
    (i) => `term.products[${i}].id`,
    issues,
  );
  const questTemplateById = indexById(
    quests.templates,
    FILE_NAMES.quests,
    (i) => `templates[${i}].id`,
    issues,
  );
  const questClientById = indexById(
    quests.clients,
    FILE_NAMES.quests,
    (i) => `clients[${i}].id`,
    issues,
  );
  const customerTypeById = indexById(
    haggle.customers,
    FILE_NAMES.haggle,
    (i) => `customers[${i}].id`,
    issues,
  );
  const weatherById = indexById(
    world.weather.kinds,
    FILE_NAMES.world,
    (i) => `weather.kinds[${i}].id`,
    issues,
  );
  const eventById = indexById(
    world.events.kinds,
    FILE_NAMES.world,
    (i) => `events.kinds[${i}].id`,
    issues,
  );
  indexById(world.rumors.sources, FILE_NAMES.world, (i) => `rumors.sources[${i}].id`, issues);
  indexById(game.calendar.seasons, FILE_NAMES.game, (i) => `calendar.seasons[${i}].id`, issues);

  const jobList: JobDef[] = [
    {
      id: fishing.id,
      name: fishing.name,
      emoji: fishing.emoji,
      unlock: fishing.unlock,
      toolSlot: fishing.toolSlot,
      hours: fishing.round.hours,
    },
    {
      id: mining.id,
      name: mining.name,
      emoji: mining.emoji,
      unlock: mining.unlock,
      ...(mining.toolSlot ? { toolSlot: mining.toolSlot } : {}),
      hours: mining.round.hours,
    },
    {
      id: carry.id,
      name: carry.name,
      emoji: carry.emoji,
      unlock: carry.unlock,
      ...(carry.toolSlot ? { toolSlot: carry.toolSlot } : {}),
      hours: carry.round.hours,
    },
    {
      id: haggle.id,
      name: haggle.name,
      emoji: haggle.emoji,
      unlock: haggle.unlock,
      ...(haggle.toolSlot ? { toolSlot: haggle.toolSlot } : {}),
      hours: haggle.round.hours,
    },
    {
      id: farmcare.id,
      name: farmcare.name,
      emoji: farmcare.emoji,
      unlock: farmcare.unlock,
      ...(farmcare.toolSlot ? { toolSlot: farmcare.toolSlot } : {}),
      hours: farmcare.round.hours,
    },
    {
      id: workshop.id,
      name: workshop.name,
      emoji: workshop.emoji,
      unlock: workshop.unlock,
      hours: workshop.round.hours,
    },
    {
      id: explore.id,
      name: explore.name,
      emoji: explore.emoji,
      unlock: explore.unlock,
      toolSlot: explore.toolSlot,
      hours: explore.round.hours,
    },
    {
      id: dive.id,
      name: dive.name,
      emoji: dive.emoji,
      // 맨몸으로도 할 수 있으므로 도구를 시작 조건으로 걸지 않는다
      unlock: dive.unlock,
      hours: dive.round.hours,
    },
  ];
  const jobById = indexById(jobList, 'jobs/*.json', (i) => `[${i}].id`, issues);

  // 분류 접두어: ID의 첫 마디가 종류를 나타낸다
  const prefixChecks: [readonly { id: string }[], string, string, (i: number) => string][] = [
    [regions, 'region', FILE_NAMES.regions, (i) => `[${i}].id`],
    [grades, 'grade', FILE_NAMES.grades, (i) => `[${i}].id`],
    [toolsFile.slots, 'slot', FILE_NAMES.tools, (i) => `slots[${i}].id`],
    [toolsFile.tools, 'tool', FILE_NAMES.tools, (i) => `tools[${i}].id`],
    [fishing.zones, 'zone', FILE_NAMES.fishing, (i) => `zones[${i}].id`],
    [mining.layers, 'mine', FILE_NAMES.mining, (i) => `layers[${i}].id`],
    [carry.errands, 'errand', FILE_NAMES.carry, (i) => `errands[${i}].id`],
    [haggle.stalls, 'stall', FILE_NAMES.haggle, (i) => `stalls[${i}].id`],
    [farmcare.fields, 'field', FILE_NAMES.farmcare, (i) => `fields[${i}].id`],
    [workshop.recipes, 'recipe', FILE_NAMES.workshop, (i) => `recipes[${i}].id`],
    [explore.sites, 'trail', FILE_NAMES.explore, (i) => `sites[${i}].id`],
    [dive.sites, 'reef', FILE_NAMES.dive, (i) => `sites[${i}].id`],
    [bank.term.products, 'term', FILE_NAMES.bank, (i) => `term.products[${i}].id`],
    [haggle.customers, 'customer', FILE_NAMES.haggle, (i) => `customers[${i}].id`],
    [quests.templates, 'quest', FILE_NAMES.quests, (i) => `templates[${i}].id`],
    [quests.clients, 'client', FILE_NAMES.quests, (i) => `clients[${i}].id`],
    [fame.fields, 'fame', FILE_NAMES.fame, (i) => `fields[${i}].id`],
    [legends.legends, 'legend', FILE_NAMES.legends, (i) => `legends[${i}].id`],
    [reputation.tiers, 'rep', FILE_NAMES.reputation, (i) => `tiers[${i}].id`],
    [jobList, 'job', 'jobs/*.json', () => 'id'],
    [game.calendar.seasons, 'season', FILE_NAMES.game, (i) => `calendar.seasons[${i}].id`],
    [world.weather.kinds, 'weather', FILE_NAMES.world, (i) => `weather.kinds[${i}].id`],
    [world.events.kinds, 'event', FILE_NAMES.world, (i) => `events.kinds[${i}].id`],
    [world.big.kinds, 'big', FILE_NAMES.world, (i) => `big.kinds[${i}].id`],
    [world.rumors.sources, 'source', FILE_NAMES.world, (i) => `rumors.sources[${i}].id`],
  ];
  for (const [list, prefix, file, pathOf] of prefixChecks) {
    list.forEach((entry, i) => {
      if (!entry.id.startsWith(`${prefix}.`)) {
        push(file, pathOf(i), `ID는 '${prefix}.'로 시작해야 합니다: ${entry.id}`);
      }
    });
  }

  // 모든 콘텐츠 ID는 서로 달라야 한다(종류가 달라도)
  const globalSeen = new Map<string, string>();
  const allIds: [string, string][] = [
    ...items.map((x) => [x.id, FILE_NAMES.items] as [string, string]),
    ...regions.map((x) => [x.id, FILE_NAMES.regions] as [string, string]),
    ...grades.map((x) => [x.id, FILE_NAMES.grades] as [string, string]),
    ...toolsFile.slots.map((x) => [x.id, FILE_NAMES.tools] as [string, string]),
    ...toolsFile.tools.map((x) => [x.id, FILE_NAMES.tools] as [string, string]),
    ...fishing.zones.map((x) => [x.id, FILE_NAMES.fishing] as [string, string]),
    ...mining.layers.map((x) => [x.id, FILE_NAMES.mining] as [string, string]),
    ...carry.errands.map((x) => [x.id, FILE_NAMES.carry] as [string, string]),
    ...haggle.stalls.map((x) => [x.id, FILE_NAMES.haggle] as [string, string]),
    ...farmcare.fields.map((x) => [x.id, FILE_NAMES.farmcare] as [string, string]),
    ...workshop.recipes.map((x) => [x.id, FILE_NAMES.workshop] as [string, string]),
    ...explore.sites.map((x) => [x.id, FILE_NAMES.explore] as [string, string]),
    ...dive.sites.map((x) => [x.id, FILE_NAMES.dive] as [string, string]),
    ...bank.term.products.map((x) => [x.id, FILE_NAMES.bank] as [string, string]),
    ...haggle.customers.map((x) => [x.id, FILE_NAMES.haggle] as [string, string]),
    ...quests.templates.map((x) => [x.id, FILE_NAMES.quests] as [string, string]),
    ...quests.clients.map((x) => [x.id, FILE_NAMES.quests] as [string, string]),
    ...works.assets.map((x) => [x.id, FILE_NAMES.works] as [string, string]),
    ...happenings.kinds.map((x) => [x.id, FILE_NAMES.happenings] as [string, string]),
    ...fame.fields.map((x) => [x.id, FILE_NAMES.fame] as [string, string]),
    ...legends.legends.map((x) => [x.id, FILE_NAMES.legends] as [string, string]),
    ...neighbors.people.map((x) => [x.id, FILE_NAMES.neighbors] as [string, string]),
    ...gear.engrave.traits.map((x) => [x.id, FILE_NAMES.gear] as [string, string]),
    ...works.projects.map((x) => [x.id, FILE_NAMES.works] as [string, string]),
    ...reputation.tiers.map((x) => [x.id, FILE_NAMES.reputation] as [string, string]),
    ...jobList.map((x) => [x.id, 'jobs/*.json'] as [string, string]),
    ...game.calendar.seasons.map((x) => [x.id, FILE_NAMES.game] as [string, string]),
    ...world.weather.kinds.map((x) => [x.id, FILE_NAMES.world] as [string, string]),
    ...world.events.kinds.map((x) => [x.id, FILE_NAMES.world] as [string, string]),
    ...world.rumors.sources.map((x) => [x.id, FILE_NAMES.world] as [string, string]),
  ];
  for (const [id, file] of allIds) {
    const prev = globalSeen.get(id);
    if (prev !== undefined && prev !== file) {
      push(file, '(ID)', `다른 파일(${prev})에서 이미 쓰는 ID입니다: ${id}`);
    }
    globalSeen.set(id, file);
  }

  // 참조 검사 도우미
  const checkCondition = (condition: Condition, file: string, path: string) => {
    const refs = collectConditionRefs(condition);
    for (const g of refs.grades) {
      if (!gradeById[g]) push(file, path, `없는 등급을 참조합니다: ${g}`);
    }
    for (const s of refs.stats) {
      if (!statById[s]) push(file, path, `없는 능력치를 참조합니다: ${s}`);
    }
    for (const b of refs.bosses) {
      if (!trailById[b]) push(file, path, `없는 탐험지를 참조합니다: ${b}`);
    }
    for (const d of refs.doors) {
      if (!fields.fields.some((f) => f.doors.some((x) => x.id === d)))
        push(file, path, `없는 돌문을 참조합니다: ${d}`);
    }
    for (const p of refs.projects) {
      if (!projectById[p]) push(file, path, `없는 마을 사업을 참조합니다: ${p}`);
    }
    for (const k of refs.skies) {
      if (!world.sky.kinds.some((x) => x.id === k))
        push(file, path, `없는 하늘을 참조합니다: ${k}`);
    }
    for (const r of refs.records) {
      const [kind, id] = [r.slice(0, r.indexOf('.')), r.slice(r.indexOf('.') + 1)];
      const ok =
        RECORD_IDS.includes(r) ||
        (kind === 'rounds' && !!jobById[id]) ||
        (kind === 'favors' && !!neighborById[id]) ||
        rivalData.list.some((x) => x.record === r);
      if (!ok) push(file, path, `없는 기록을 참조합니다: ${r}`);
    }
  };
  const checkEffects = (effects: readonly Effect[], file: string, path: string) => {
    effects.forEach((e, i) => {
      if (!statById[e.stat]) push(file, `${path}[${i}].stat`, `없는 능력치입니다: ${e.stat}`);
    });
  };
  const checkItemRef = (id: string, file: string, path: string) => {
    const item = itemById[id];
    if (!item) push(file, path, `없는 물건을 참조합니다: ${id}`);
    else if (item.deprecated) push(file, path, `더 이상 쓰지 않는(deprecated) 물건입니다: ${id}`);
  };

  // stats
  for (const id of REQUIRED_STAT_IDS) {
    if (!statById[id])
      push(FILE_NAMES.stats, '(파일 전체)', `코어 규칙에 필요한 능력치가 없습니다: ${id}`);
  }

  // items
  items.forEach((item, i) => {
    const prefix = item.id.split('.')[0];
    if (prefix !== item.category) {
      push(
        FILE_NAMES.items,
        `[${i}].id`,
        `ID의 첫 마디(${prefix})와 분류(${item.category})가 같아야 합니다`,
      );
    }
    if (!market.categories[item.category]) {
      push(
        FILE_NAMES.items,
        `[${i}].category`,
        `market.json에 없는 시장 분류입니다: ${item.category}`,
      );
    }
    if (item.perish !== undefined && !market.freshness[item.perish]) {
      push(
        FILE_NAMES.items,
        `[${i}].perish`,
        `market.json에 없는 신선도 유형입니다: ${item.perish}`,
      );
    }
  });

  // market
  const [factorLo, factorHi] = market.priceFactorRange;
  if (factorLo > 1 || factorHi < 1) {
    push(FILE_NAMES.market, 'priceFactorRange', '변동 배율 구간은 1을 포함해야 합니다');
  }
  for (const [key, profile] of Object.entries(market.freshness)) {
    profile.multipliers.forEach((m, i) => {
      const prev = profile.multipliers[i - 1];
      if (prev !== undefined && m > prev) {
        push(
          FILE_NAMES.market,
          `freshness.${key}.multipliers[${i}]`,
          '신선도 배율은 날이 갈수록 커질 수 없습니다',
        );
      }
    });
  }

  // bank
  const tiers = bank.deposit.tiers;
  checkCondition(bank.deposit.unlock, FILE_NAMES.bank, 'deposit.unlock');
  tiers.forEach((tier, i) => {
    const isLast = i === tiers.length - 1;
    if (isLast && tier.upTo !== null) {
      push(
        FILE_NAMES.bank,
        `deposit.tiers[${i}].upTo`,
        '마지막 구간의 upTo는 null(끝 없음)이어야 합니다',
      );
    }
    if (!isLast && tier.upTo === null) {
      push(
        FILE_NAMES.bank,
        `deposit.tiers[${i}].upTo`,
        '마지막이 아닌 구간에는 upTo가 있어야 합니다',
      );
    }
    const prev = tiers[i - 1];
    if (prev && prev.upTo !== null && tier.upTo !== null && tier.upTo <= prev.upTo) {
      push(FILE_NAMES.bank, `deposit.tiers[${i}].upTo`, '구간 upTo는 앞 구간보다 커야 합니다');
    }
  });

  checkCondition(bank.term.unlock, FILE_NAMES.bank, 'term.unlock');

  // quests: 의뢰 틀의 의뢰인·물건, 보수는 기준가보다 높게, 평판 범위
  checkCondition(quests.unlock, FILE_NAMES.quests, 'unlock');
  if (!regionById[quests.region])
    push(FILE_NAMES.quests, 'region', `없는 지역입니다: ${quests.region}`);

  // reputation: 범위는 0을 포함, 단계는 min 오름차순이고 첫 단계가 범위의 맨 아래
  indexById(reputation.tiers, FILE_NAMES.reputation, (i) => `tiers[${i}].id`, issues);
  if (reputation.min > 0 || reputation.max < 0 || reputation.min >= reputation.max) {
    push(FILE_NAMES.reputation, 'min', '평판 범위는 처음 값 0을 포함해야 합니다');
  }
  reputation.tiers.forEach((tier, i) => {
    const prev = reputation.tiers[i - 1];
    if (i === 0 && tier.min !== reputation.min) {
      push(
        FILE_NAMES.reputation,
        `tiers[0].min`,
        '첫 단계의 min은 평판 범위의 min과 같아야 합니다',
      );
    }
    if (prev && tier.min <= prev.min) {
      push(FILE_NAMES.reputation, `tiers[${i}].min`, '평판 단계는 min이 커지는 순서여야 합니다');
    }
    if (tier.min > reputation.max) {
      push(FILE_NAMES.reputation, `tiers[${i}].min`, '평판 범위를 넘는 단계입니다');
    }
    checkEffects(tier.effects, FILE_NAMES.reputation, `tiers[${i}].effects`);
  });

  // farm: 작물 물건·계절, 수확량 범위, 품질 단계 수, 열림 조건
  const cropById = indexById(farm.crops, FILE_NAMES.farm, (i) => `crops[${i}].id`, issues);
  checkCondition(farm.unlock, FILE_NAMES.farm, 'unlock');
  if (!regionById[farm.region]) push(FILE_NAMES.farm, 'region', `없는 지역입니다: ${farm.region}`);
  checkItemRef(farm.moss.item, FILE_NAMES.farm, 'moss.item');
  farm.pairs.forEach((pair, i) => {
    for (const id of pair.crops) {
      const crop = farm.crops.find((c) => c.id === id);
      if (!crop) push(FILE_NAMES.farm, `pairs[${i}].crops`, `없는 작물입니다: ${id}`);
      else if ((pair.days ?? 0) >= crop.growthDays)
        push(FILE_NAMES.farm, `pairs[${i}].days`, '자라는 날보다 많이 줄일 수 없습니다');
    }
  });
  farm.crops.forEach((crop, i) => {
    const path = `crops[${i}]`;
    if (!itemById[crop.item])
      push(FILE_NAMES.farm, `${path}.item`, `없는 물건입니다: ${crop.item}`);
    crop.seasons.forEach((id, j) => {
      if (!game.calendar.seasons.some((x) => x.id === id))
        push(FILE_NAMES.farm, `${path}.seasons[${j}]`, `없는 계절입니다: ${id}`);
    });
    if (crop.yield[0] > crop.yield[1])
      push(FILE_NAMES.farm, `${path}.yield`, '수확량 최소가 최대보다 큽니다');
  });
  if (farm.qualityThresholds.length > market.quality.length - 1)
    push(
      FILE_NAMES.farm,
      'qualityThresholds',
      `품질 기준이 market.json의 품질 단계(${market.quality.length}개)보다 많습니다`,
    );
  if (farm.qualityThresholds.some((x, i, a) => i > 0 && x <= a[i - 1]!))
    push(FILE_NAMES.farm, 'qualityThresholds', '품질 기준은 커지는 순서여야 합니다');
  if (market.quality[0]?.mul !== 1)
    push(FILE_NAMES.market, 'quality[0].mul', '보통 품질(0)의 배율은 1이어야 합니다');

  // bank.loan: 열림 조건, 처음 신용 단계, 신용 단계별 이율이 0 이상, 예금보다 비싼 이율
  checkCondition(bank.loan.unlock, FILE_NAMES.bank, 'loan.unlock');
  if (bank.loan.credit.start >= bank.loan.credit.tiers.length)
    push(FILE_NAMES.bank, 'loan.credit.start', '없는 신용 단계입니다');
  const maxSaveRate = Math.max(
    ...bank.deposit.tiers.map((t) => t.dailyRate),
    ...bank.term.products.map((p) => p.dailyRate),
  );
  bank.loan.credit.tiers.forEach((tier, i) => {
    if (bank.loan.dailyRate + tier.rateAdd <= maxSaveRate)
      push(
        FILE_NAMES.bank,
        `loan.credit.tiers[${i}].rateAdd`,
        '대출 이율이 예금 이율 이하면 빌려서 맡기기만 해도 돈이 붙습니다',
      );
  });

  // shop: 자리 지역, 열림 조건, 손님 개수·평판 비율 순서
  const spotById = indexById(shop.spots, FILE_NAMES.shop, (i) => `spots[${i}].id`, issues);
  checkCondition(shop.unlock, FILE_NAMES.shop, 'unlock');
  shop.spots.forEach((spot, i) => {
    if (!regionById[spot.region])
      push(FILE_NAMES.shop, `spots[${i}].region`, `없는 지역입니다: ${spot.region}`);
  });
  if (shop.sales.qty[0] > shop.sales.qty[1])
    push(FILE_NAMES.shop, 'sales.qty', '손님이 사는 개수 최소가 최대보다 큽니다');
  if (shop.reputation.fairRatio >= shop.reputation.gougeRatio)
    push(FILE_NAMES.shop, 'reputation', 'fairRatio는 gougeRatio보다 작아야 합니다');

  // combat: ID 중복(적의 버릇은 foes.ts의 foeIssues가 본다)
  {
    const unique = (ids: readonly string[], path: string) => {
      ids.forEach((id, i) => {
        if (ids.indexOf(id) !== i)
          push(FILE_NAMES.combat, `${path}[${i}].id`, `ID가 중복되었습니다: ${id}`);
      });
    };
    unique(
      combat.weapons.map((w) => w.id),
      'weapons',
    );
    unique(
      combat.gears.map((g) => g.id),
      'gears',
    );
    unique(
      combat.enemies.map((e) => e.id),
      'enemies',
    );
  }

  const enemyById = indexById(combat.enemies, FILE_NAMES.combat, (i) => `enemies[${i}].id`, []);
  // fields: 산길의 방·동료 갈림길, 이어진 곳이 서로를 가리키는지
  const fieldById = indexById(fields.fields, FILE_NAMES.fields, (i) => `fields[${i}].id`, issues);
  checkItemRef(fields.params.scroll, FILE_NAMES.fields, 'params.scroll');
  const { raccoons, child, trader } = fields.road;
  for (const l of [...raccoons.loot, ...child.gifts])
    checkItemRef(l.item, FILE_NAMES.fields, 'road');
  if (!combat.enemies.some((e) => e.id === raccoons.foe))
    push(FILE_NAMES.fields, 'road.raccoons.foe', `없는 적입니다: ${raccoons.foe}`);
  const { bandits } = fields.road;
  for (const l of bandits.loot) checkItemRef(l.item, FILE_NAMES.fields, 'road.bandits');
  if (!combat.enemies.some((e) => e.id === bandits.foe))
    push(FILE_NAMES.fields, 'road.bandits.foe', `없는 적입니다: ${bandits.foe}`);
  if (!fields.fields.some((f) => f.doors.some((d) => d.id === bandits.door && d.guard?.band)))
    push(FILE_NAMES.fields, 'road.bandits.door', `두목의 문이 아닙니다: ${bandits.door}`);
  for (const c of trader.categories)
    if (!items.some((i) => i.category === c))
      push(FILE_NAMES.fields, 'road.trader.categories', `물건이 없는 분류입니다: ${c}`);
  fields.fields.forEach((f, i) => {
    const file = FILE_NAMES.fields;
    const at = `fields[${i}]`;
    checkCondition(f.unlock, file, `${at}.unlock`);
    const site = trailById[f.site];
    if (!site) return push(file, `${at}.site`, `없는 탐험지입니다: ${f.site}`);
    if (f.owner) {
      const { door, brew } = f.owner;
      if (!f.doors.some((d) => d.id === door))
        push(file, `${at}.owner.door`, `이 숲에 없는 문입니다: ${door}`);
      if (!itemById[brew.item]) push(file, `${at}.owner.brew`, `없는 물건입니다: ${brew.item}`);
    }
    for (const [key, kind] of [
      ['foes', 'fight'],
      ['nodes', 'gather'],
    ] as const) {
      const part = f[key];
      for (const id of Object.keys(part.rooms))
        if (site.rooms.find((r) => r.id === id)?.kind !== kind)
          push(file, `${at}.${key}.rooms`, `${kind} 방이 아닙니다: ${id}`);
      if (part.count[0] > part.count[1] || part.count[1] > part.spots.length)
        push(file, `${at}.${key}.count`, '구간이 뒤집혔거나 자리보다 많습니다');
    }
    const points = [
      f.spawn,
      f.fire,
      f.meets.at,
      ...f.exits.map((e) => e.at),
      ...f.doors.map((d) => d.at),
      ...f.secrets.flatMap((s) => [s.at, ...(s.look ? [s.look] : [])]),
      ...(f.work ? [f.work.at, f.work.look ?? f.work.at] : []),
      ...f.foes.spots,
      ...f.nodes.spots,
    ];
    if (points.some(([x, y]) => x < 0 || y < 0 || x > f.width || y > f.height))
      push(file, at, '지도 밖의 자리가 있습니다');
    if (f.work) {
      const { job, site } = f.work;
      const sites = { [fishing.id]: fishing.zones, [mining.id]: mining.layers }[job];
      if (!sites?.some((s) => s.id === site))
        push(file, `${at}.work`, `없는 노가다 자리입니다: ${job} ${site}`);
    }
    f.secrets.forEach((s, j) => {
      const { open } = s;
      if (open.by === 'pet' && !pets.pets.some((p) => p.id === open.pet))
        push(file, `${at}.secrets[${j}].open`, `없는 동료입니다: ${open.pet}`);
      if (s.only && !legends.legends.some((l) => l.id === s.only && l.site === s.id))
        push(file, `${at}.secrets[${j}].only`, `이 자리의 전설이 아닙니다: ${s.only}`);
      if ('legend' in open && !legends.legends.some((l) => l.id === open.legend))
        push(file, `${at}.secrets[${j}].open`, `없는 전설입니다: ${open.legend}`);
      for (const l of s.loot) checkItemRef(l.item, file, `${at}.secrets[${j}].loot`);
    });
    for (const { to } of f.exits) {
      const back = fieldById[to]
        ? fieldById[to]!.exits.some((e) => e.to === f.id)
        : maps.maps
            .find((m) => m.region === to)
            ?.places.some((p) => p.window.type === 'field' && p.window.site === f.id);
      if (!back) push(file, `${at}.exits`, `돌아오는 길이 없습니다: ${to}`);
    }
  });
  if (pets.sky.isles.length < pets.sky.count)
    push(FILE_NAMES.pets, 'sky.isles', '하루에 뜨는 수보다 섬이 적습니다');
  pets.sky.isles.forEach((x, i) =>
    x.loot.forEach((l) => checkItemRef(l.item, FILE_NAMES.pets, `sky.isles[${i}].loot`)),
  );
  indexById(
    fields.fields.flatMap((f) => f.secrets),
    FILE_NAMES.fields,
    (i) => `secrets[${i}].id`,
    issues,
  );
  const doors = fields.fields.flatMap((f) => f.doors);
  indexById(doors, FILE_NAMES.fields, (i) => `doors[${i}].id`, issues);
  for (const { id, guard } of doors) {
    if (!guard) continue;
    const foe = combat.enemies.find((e) => e.id === guard.foe);
    if (['hunt', 'final'].includes(guard.rank) !== !!guard.hunt)
      push(
        FILE_NAMES.fields,
        `${id}.guard.hunt`,
        '큰 사냥(rank hunt·final)에만, 그리고 꼭 있어야 합니다',
      );
    if (guard.hunt) {
      const { nature, region } = guard.hunt;
      if (![fields.hunts.whole, ...fields.hunts.natures].some((n) => n.id === nature))
        push(FILE_NAMES.fields, `${id}.guard.hunt.nature`, `없는 성질입니다: ${nature}`);
      if (!regionById[region])
        push(FILE_NAMES.fields, `${id}.guard.hunt.region`, `없는 지역입니다: ${region}`);
      checkCondition(guard.hunt.unlock, FILE_NAMES.fields, `${id}.guard.hunt.unlock`);
      const { sky, change } = guard.hunt;
      for (const w of sky?.weather ?? [])
        if (!world.weather.kinds.some((k) => k.id === w))
          push(FILE_NAMES.fields, `${id}.guard.hunt.sky`, `없는 날씨입니다: ${w}`);
      for (const d of sky?.days ?? [])
        if (!world.sky.kinds.some((k) => k.id === d))
          push(FILE_NAMES.fields, `${id}.guard.hunt.sky`, `없는 하늘의 날입니다: ${d}`);
      if (sky && [sky.weather, sky.moon, sky.days].filter(Boolean).length !== 1)
        push(FILE_NAMES.fields, `${id}.guard.hunt.sky`, '날씨·달·하늘의 날 가운데 하나만 정합니다');
      for (const key of ['foe', 'fury'] as const)
        if (sky?.[key] && !combat.enemies.some((e) => e.id === sky[key] && e.tips))
          push(
            FILE_NAMES.fields,
            `${id}.guard.hunt.sky.${key}`,
            `버릇이 적힌 적이 아닙니다: ${sky[key]}`,
          );
      if (sky && !guard.loot.some((l) => l.item === sky.more))
        push(
          FILE_NAMES.fields,
          `${id}.guard.hunt.sky.more`,
          `이 문이 주지 않는 물건입니다: ${sky.more}`,
        );
      if (change && !regionById[change.region])
        push(FILE_NAMES.fields, `${id}.guard.hunt.change`, `없는 지역입니다: ${change.region}`);
      if (change?.short)
        for (const x of change.short.between)
          if (!regionById[x])
            push(FILE_NAMES.fields, `${id}.guard.hunt.change.short`, `없는 지역입니다: ${x}`);
      if (change?.dig) {
        const { site, items } = change.dig;
        if (!workers.sites.some((x) => x.id === site && x.kind === 'gather'))
          push(FILE_NAMES.fields, `${id}.guard.hunt.change.dig`, `없는 일터입니다: ${site}`);
        for (const x of items)
          if (!itemById[x])
            push(FILE_NAMES.fields, `${id}.guard.hunt.change.dig`, `없는 물건입니다: ${x}`);
      }
      for (const stat of change?.calm ?? [])
        if (!statById[stat])
          push(FILE_NAMES.fields, `${id}.guard.hunt.change.calm`, `없는 능력치입니다: ${stat}`);
    }
    if (!foe) push(FILE_NAMES.fields, `${id}.guard.foe`, `없는 적입니다: ${guard.foe}`);
    else if (!foe.tips) push(FILE_NAMES.combat, foe.id, '문을 지키는 적에게 버릇(tips)이 없습니다');
    for (const l of guard.loot) {
      checkItemRef(l.item, FILE_NAMES.fields, `${id}.guard.loot`);
      if (l.qty[0] > l.qty[1])
        push(FILE_NAMES.fields, `${id}.guard.loot`, '구간의 최소가 최대보다 큽니다');
    }
  }
  fields.hunts.natures.forEach((n, i) => {
    const at = `hunts.natures[${i}]`;
    n.food.items.forEach((id) => checkItemRef(id, FILE_NAMES.fields, `${at}.food.items`));
    for (const g of n.food.groups)
      if (!cooking.groups.some((x) => x.id === g))
        push(FILE_NAMES.fields, `${at}.food.groups`, `없는 재료 종류입니다: ${g}`);
    if (!gear.gems.natures.some((x) => x.id === n.gem))
      push(FILE_NAMES.fields, `${at}.gem`, `없는 보석 성질입니다: ${n.gem}`);
    if (!gear.alloys.list.some((x) => x.id === n.alloy))
      push(FILE_NAMES.fields, `${at}.alloy`, `없는 쇠입니다: ${n.alloy}`);
  });
  gear.engrave.traits.forEach(({ from }, i) => {
    if (!from) return;
    if (
      !doors.some(
        (d) => d.id === from.door && (from.fury ? d.guard?.hunt?.sky?.fury : d.guard?.hunt),
      )
    )
      push(
        FILE_NAMES.gear,
        `engrave.traits[${i}].from.door`,
        `큰 사냥의 문이 아닙니다: ${from.door}`,
      );
    for (const x of from.items)
      checkItemRef(x.item, FILE_NAMES.gear, `engrave.traits[${i}].from.items`);
  });
  for (const site of explore.sites) {
    const foe = combat.enemies.find((e) => e.id === site.boss.foe);
    if (foe && !foe.tips) push(FILE_NAMES.combat, foe.id, '우두머리에게 버릇(tips)이 없습니다');
    const mine = fields.fields.filter((f) => f.site === site.id);
    if (mine.filter((f) => f.deep).length !== 1)
      push(FILE_NAMES.fields, 'fields', `안쪽(deep) 필드가 하나여야 합니다: ${site.id}`);
    if (mine.flatMap((f) => f.doors).filter((d) => !d.guard).length !== 1)
      push(FILE_NAMES.fields, 'fields', `우두머리 문이 하나여야 합니다: ${site.id}`);
    const forks = mine.flatMap((f) => f.meets.forks);
    if (new Set(forks).size !== forks.length)
      push(FILE_NAMES.fields, 'fields', `동료를 만나는 번호가 겹칩니다: ${site.id}`);
  }

  /** 그 산길의 그 번호로 동료나 버섯이 나오는 필드가 있는지 */
  const meetsAt = (siteId: string, fork: number) =>
    fields.fields.some((f) => f.site === siteId && f.meets.forks.includes(fork));

  // maps: 지역마다 지도 하나, 장소가 가리키는 자리, 모든 노가다·가게 자리에 갈 수 있는지
  const placeById: Record<string, Place> = {};
  maps.maps.forEach((map, i) => {
    const at = `maps[${i}]`;
    const file = FILE_NAMES.maps;
    if (!regionById[map.region]) push(file, `${at}.region`, `없는 지역입니다: ${map.region}`);
    if (maps.maps.findIndex((m) => m.region === map.region) !== i)
      push(file, `${at}.region`, `지역의 지도가 두 개입니다: ${map.region}`);
    const skyParts = map.skyIsle?.parts ?? [];
    const skyWorks = works.projects.filter((p) => p.sky).map((p) => p.id);
    if (map.skyIsle && skyParts.map((p) => p.project).join() !== skyWorks.join())
      push(file, `${at}.skyIsle`, '하늘 나루의 단계와 차례가 works.json과 다릅니다');
    [
      ...map.places,
      ...(map.seaIsle ? [map.seaIsle.place] : []),
      ...skyParts.flatMap((p) => p.places),
    ].forEach((place, j) => {
      const path = `${at}.places[${j}]`;
      if (placeById[place.id]) push(file, `${path}.id`, `ID가 중복되었습니다: ${place.id}`);
      placeById[place.id] = place;
      const [x, y] = place.at;
      if (x < 0 || y < 0 || x > map.width || y > (map.skyIsle?.height ?? map.height))
        push(file, `${path}.at`, '지도 밖입니다');
      const { type, site } = place.window;
      const sites: Partial<Record<PlaceWindow['type'], Record<string, { region: string }>>> = {
        fishing: zoneById,
        mining: layerById,
        dive: reefById,
        stall: stallById,
        shop: spotById,
      };
      if (type === 'travel' && site) {
        if (!regionById[map.region]?.travel.some((r) => r.to === site))
          push(file, `${path}.window.site`, `이 지역에서 가는 길이 없습니다: ${site}`);
        return;
      }
      if (type === 'works' && site) {
        if (!works.projects.some((p) => p.id === site && p.finale))
          push(file, `${path}.window.site`, `마지막 사업(finale)이 아닙니다: ${site}`);
        return;
      }
      // 온천과 언 강과 썰매 터는 그 숲이 열리면 함께 열린다
      if (['field', 'spa', 'river', 'icecave', 'ridge', 'sled'].includes(type)) {
        // 숲은 두 마을에서 드나들 수 있다. 이 마을로 난 길이 있으면 된다
        const field = fieldById[site ?? ''];
        if (!field) push(file, `${path}.window.site`, `없는 자리입니다: ${site ?? '(비어 있음)'}`);
        else if (!field.exits.some((e) => e.to === map.region))
          push(file, `${path}.window.site`, `이 마을로 나오는 길이 없습니다: ${site}`);
        return;
      }
      const known = sites[type];
      if (known) {
        const found = site ? known[site] : undefined;
        if (!found) push(file, `${path}.window.site`, `없는 자리입니다: ${site ?? '(비어 있음)'}`);
        else if (found.region !== map.region)
          push(file, `${path}.window.site`, `다른 지역의 자리입니다: ${site}`);
      } else if (site) push(file, `${path}.window.site`, `${type} 창에는 site를 쓰지 않습니다`);
    });
    const types = new Set(map.places.map((p) => p.window.type));
    for (const need of ['home', 'market', 'travel'] as const)
      if (!types.has(need)) push(file, `${at}.places`, `${need} 장소가 없습니다`);
    const reachable = new Set(
      [...map.places, ...(map.seaIsle ? [map.seaIsle.place] : [])].map(
        (p) => fieldById[p.window.site ?? '']?.site ?? p.window.site,
      ),
    );
    for (const s of [
      ...fishing.zones,
      ...mining.layers,
      ...dive.sites,
      ...haggle.stalls.filter((st) => !st.shop),
      ...shop.spots,
      ...explore.sites,
    ])
      if (s.region === map.region && !reachable.has(s.id))
        push(file, `${at}.places`, `이 자리로 가는 장소가 없습니다: ${s.id}`);
    if (gear.smiths.some((x) => x.region === map.region) && !types.has('smith'))
      push(file, `${at}.places`, '대장장이 장소가 없습니다');
    for (const site of workers.sites)
      if (site.region === map.region && !map.crews[site.id])
        push(file, `${at}.crews`, `일꾼이 설 자리가 없습니다: ${site.id}`);
  });
  for (const r of regions)
    if (!r.deprecated && !maps.maps.some((m) => m.region === r.id))
      push(FILE_NAMES.maps, 'maps', `지도가 없는 지역입니다: ${r.id}`);

  // workers: 사람마다 잘하는 일터와 버릇이 있는지, 이름이 겹치지 않는지(M9-30f)
  workers.people.forEach((x, i) => {
    const at = `people[${i}]`;
    if (!workers.sites.some((s) => s.id === x.knack))
      push(FILE_NAMES.workers, `${at}.knack`, `없는 일터입니다: ${x.knack}`);
    if (!workers.quirks.some((q) => q.id === x.quirk))
      push(FILE_NAMES.workers, `${at}.quirk`, `없는 버릇입니다: ${x.quirk}`);
    if (workers.people.some((y, j) => j < i && (y.id === x.id || y.name === x.name)))
      push(FILE_NAMES.workers, at, `겹치는 사람입니다: ${x.name}`);
  });

  // workers: 일터 지역·생산물, 숙련 단계 순서, 철마다 나오는 것이 있는지
  const workSiteById = indexById(
    workers.sites,
    FILE_NAMES.workers,
    (i) => `sites[${i}].id`,
    issues,
  );
  checkCondition(workers.unlock, FILE_NAMES.workers, 'unlock');
  workers.levels.forEach((l, i) => {
    if (i === 0 ? l.days !== 0 : l.days <= workers.levels[i - 1]!.days)
      push(FILE_NAMES.workers, `levels[${i}].days`, '0에서 시작해 오름차순이어야 합니다');
  });
  workers.sites.forEach((site, i) => {
    const path = `sites[${i}]`;
    if (site.unlock) checkCondition(site.unlock, FILE_NAMES.workers, `${path}.unlock`);
    if (!regionById[site.region])
      push(FILE_NAMES.workers, `${path}.region`, `없는 지역입니다: ${site.region}`);
    if (site.kind !== 'gather') return;
    site.products.forEach((p, j) => {
      if (!itemById[p.item])
        push(FILE_NAMES.workers, `${path}.products[${j}].item`, `없는 물건입니다: ${p.item}`);
    });
    for (const season of game.calendar.seasons) {
      const any = site.products.some((p) => {
        const crop = farm.crops.find((c) => c.item === p.item);
        return !crop || crop.seasons.includes(season.id);
      });
      if (!any)
        push(FILE_NAMES.workers, `${path}.products`, `${season.name}에 나오는 물건이 없습니다`);
    }
  });

  // works: 설비가 키우는 일터·만드는 레시피, 사업에 내는 물건, 사업소와 지도 자리
  {
    const file = FILE_NAMES.works;
    checkCondition(works.unlock, file, 'unlock');
    if (!regionById[works.region]) push(file, 'region', `없는 지역입니다: ${works.region}`);
    works.assets.forEach((a, i) => {
      const at = `assets[${i}]`;
      checkCondition(a.unlock, file, `${at}.unlock`);
      checkEffects(a.effects, file, `${at}.effects`);
      if (a.site && !workSiteById[a.site.id])
        push(file, `${at}.site.id`, `없는 일터입니다: ${a.site.id}`);
      if (a.make && !regionById[a.make.region])
        push(file, `${at}.make.region`, `없는 지역입니다: ${a.make.region}`);
      a.make?.items.forEach((x, j) => checkItemRef(x.item, file, `${at}.make.items[${j}].item`));
      for (const r of a.auto?.recipes ?? [])
        if (!recipeById[r]) push(file, `${at}.auto.recipes`, `없는 레시피입니다: ${r}`);
      if (a.effects.length === 0 && !a.site && !a.auto && !a.make)
        push(file, at, '하는 일이 없는 설비입니다');
    });
    works.projects.forEach((p, i) => {
      const at = `projects[${i}]`;
      checkCondition(p.unlock, file, `${at}.unlock`);
      checkEffects(p.effects, file, `${at}.effects`);
      p.needs.forEach((need, j) => {
        const path = `${at}.needs[${j}]`;
        if (!!need.item === !!need.category)
          push(file, path, 'item과 category 가운데 하나만 적어야 합니다');
        if (need.item) checkItemRef(need.item, file, `${path}.item`);
        if (need.category && (!market.categories[need.category] || !need.name || !need.emoji))
          push(file, path, '분류로 받을 때는 있는 분류와 이름·그림이 필요합니다');
        if (need.quality >= market.quality.length) push(file, `${path}.quality`, '없는 품질입니다');
      });
    });
    if (works.projects.filter((p) => p.finale).length > 1)
      push(file, 'projects', '마지막 사업은 하나여야 합니다');
    const drawn = maps.maps.flatMap((m) => [
      ...m.works.map((w) => w.id),
      ...m.places.flatMap((p) => (p.window.site ? [p.window.site] : [])),
    ]);
    for (const id of [...works.assets, ...works.projects].map((x) => x.id))
      if (!drawn.includes(id)) push(FILE_NAMES.maps, 'works', `마을에 보일 자리가 없습니다: ${id}`);
    maps.maps.forEach((m, i) =>
      m.works.forEach((w, j) => {
        if (!assetById[w.id] && !projectById[w.id])
          push(FILE_NAMES.maps, `maps[${i}].works[${j}].id`, `없는 설비·사업입니다: ${w.id}`);
      }),
    );
  }

  // mastery: 노가다마다 한 번, 경험치 오름차순, 빠른 작업은 물건·품삯을 버는 노가다만
  const masteryLevelsByJob: Record<string, readonly MasteryLevel[]> = {};
  if (mastery.quick.minRecent > mastery.quick.recentRounds) {
    push(FILE_NAMES.mastery, 'quick.minRecent', 'minRecent는 recentRounds보다 클 수 없습니다');
  }
  for (const id of Object.keys(mastery.firstRound.rate))
    if (!jobById[id]) push(FILE_NAMES.mastery, 'firstRound.rate', `없는 노가다: ${id}`);
  mastery.jobs.forEach((entry, i) => {
    const path = `jobs[${i}]`;
    if (!jobById[entry.job])
      push(FILE_NAMES.mastery, `${path}.job`, `없는 노가다입니다: ${entry.job}`);
    if (masteryLevelsByJob[entry.job]) {
      push(FILE_NAMES.mastery, `${path}.job`, `숙련 단계가 두 번 정의됐습니다: ${entry.job}`);
    }
    masteryLevelsByJob[entry.job] = entry.levels;
    entry.levels.forEach((level, j) => {
      const prev = entry.levels[j - 1];
      if (prev && level.xp <= prev.xp) {
        push(
          FILE_NAMES.mastery,
          `${path}.levels[${j}].xp`,
          '숙련 단계는 경험치가 커지는 순서여야 합니다',
        );
      }
      if (level.quick && entry.job === haggle.id) {
        push(
          FILE_NAMES.mastery,
          `${path}.levels[${j}].quick`,
          '파는 노가다(좌판 흥정)에는 빠른 작업을 열 수 없습니다',
        );
      }
      checkEffects(level.effects, FILE_NAMES.mastery, `${path}.levels[${j}].effects`);
    });
    if (entry.levels.filter((l) => l.quick).length > 1) {
      push(FILE_NAMES.mastery, `${path}.levels`, '빠른 작업은 한 단계에서만 엽니다');
    }
  });
  quests.templates.forEach((tpl, i) => {
    const path = `templates[${i}]`;
    checkCondition(tpl.unlock, FILE_NAMES.quests, `${path}.unlock`);
    if (!questClientById[tpl.client]) {
      push(FILE_NAMES.quests, `${path}.client`, `없는 의뢰인입니다: ${tpl.client}`);
    }
    const item = itemById[tpl.item];
    if (!item) push(FILE_NAMES.quests, `${path}.item`, `없는 물건입니다: ${tpl.item}`);
    else if (item.deprecated) {
      push(FILE_NAMES.quests, `${path}.item`, `더 쓰지 않는(deprecated) 물건입니다: ${tpl.item}`);
    }
    if (item && (item.category === 'meal') !== (tpl.tier !== undefined))
      push(FILE_NAMES.quests, `${path}.tier`, '음식 의뢰에만, 음식 의뢰라면 꼭 적습니다');
    if (tpl.tier !== undefined && !cooking.tiers[tpl.tier]?.min)
      push(FILE_NAMES.quests, `${path}.tier`, '재료 값이 정해진 음식 등급이어야 합니다');
    if (tpl.gift) checkItemRef(tpl.gift.item, FILE_NAMES.quests, `${path}.gift.item`);
    if (tpl.rewardMul[0] <= 1) {
      push(
        FILE_NAMES.quests,
        `${path}.rewardMul`,
        '의뢰 보수 배율은 1보다 커야 합니다(장터보다 높은 보수)',
      );
    }
  });
  const topFreeRate = Math.max(...tiers.map((t) => t.dailyRate));
  bank.term.products.forEach((p, i) => {
    const prev = bank.term.products[i - 1];
    if (prev && (p.days <= prev.days || p.dailyRate < prev.dailyRate)) {
      push(
        FILE_NAMES.bank,
        `term.products[${i}]`,
        '정기예금은 기간이 긴 순서로, 길수록 이율이 같거나 높아야 합니다',
      );
    }
    if (p.dailyRate <= topFreeRate) {
      push(
        FILE_NAMES.bank,
        `term.products[${i}].dailyRate`,
        '정기예금 이율은 자유예금의 가장 높은 이율보다 높아야 합니다(묶어 둘 이유)',
      );
    }
  });

  // grades: order는 1부터 빈틈없이, 승급 조건은 더 낮은 등급만 참조(순환 방지)
  const sortedGrades = [...grades].sort((a, b) => a.order - b.order);
  sortedGrades.forEach((grade, i) => {
    const index = grades.indexOf(grade);
    if (grade.order !== i + 1) {
      push(
        FILE_NAMES.grades,
        `[${index}].order`,
        `등급 순서는 1부터 빈틈없이 이어져야 합니다(기대값 ${i + 1}, 실제 ${grade.order})`,
      );
    }
    checkEffects(grade.effects, FILE_NAMES.grades, `[${index}].effects`);
    if (i === 0) {
      if (grade.requires)
        push(FILE_NAMES.grades, `[${index}].requires`, '첫 등급에는 승급 조건을 둘 수 없습니다');
      return;
    }
    if (!grade.requires) {
      push(FILE_NAMES.grades, `[${index}].requires`, '첫 등급이 아니면 승급 조건이 있어야 합니다');
      return;
    }
    checkCondition(grade.requires, FILE_NAMES.grades, `[${index}].requires`);
    for (const ref of collectConditionRefs(grade.requires).grades) {
      const target = gradeById[ref];
      if (target && target.order >= grade.order) {
        push(
          FILE_NAMES.grades,
          `[${index}].requires`,
          `승급 조건이 같거나 더 높은 등급(${ref})을 요구합니다(순환)`,
        );
      }
    }
  });

  // slots·tools
  toolsFile.slots.forEach((slot, i) => {
    if (slot.job !== undefined && !jobById[slot.job])
      push(FILE_NAMES.tools, `slots[${i}].job`, `없는 노가다를 참조합니다: ${slot.job}`);
  });
  const supplyByItem: Record<string, SupplyDef> = {};
  toolsFile.supplies.forEach((supply, i) => {
    const path = `supplies[${i}]`;
    checkItemRef(supply.item, FILE_NAMES.tools, `${path}.item`);
    if (supplyByItem[supply.item])
      push(FILE_NAMES.tools, `${path}.item`, `같은 물건을 두 번 팝니다: ${supply.item}`);
    supplyByItem[supply.item] = supply;
    if (!jobById[supply.job])
      push(FILE_NAMES.tools, `${path}.job`, `없는 노가다를 참조합니다: ${supply.job}`);
    if (itemById[supply.item]?.perish !== undefined)
      push(FILE_NAMES.tools, `${path}.item`, '소모품은 상하지 않아야 합니다');
    const resale = itemById[supply.item]?.basePrice ?? 0;
    if (resale >= supply.price)
      push(
        FILE_NAMES.tools,
        `${path}.price`,
        '사는 값이 되파는 기준가보다 비싸야 합니다(사고팔아 돈이 불어나지 않게)',
      );
    checkCondition(supply.unlock, FILE_NAMES.tools, `${path}.unlock`);
    supply.made?.inputs.forEach((x, j) =>
      checkItemRef(x.item, FILE_NAMES.tools, `${path}.made.inputs[${j}].item`),
    );
  });
  toolsFile.outfits.forEach((x, i) => {
    const at = `outfits[${i}]`;
    if (toolsFile.outfits.findIndex((y) => y.id === x.id || y.job === x.job) !== i)
      push(FILE_NAMES.tools, at, '같은 일의 옷이 이미 있습니다');
    if (!jobById[x.job]) push(FILE_NAMES.tools, `${at}.job`, `없는 노가다입니다: ${x.job}`);
    checkCondition(x.unlock, FILE_NAMES.tools, `${at}.unlock`);
    checkEffects(
      [...Object.values(x.parts).flatMap((part) => part.effects), ...x.full.effects],
      FILE_NAMES.tools,
      `${at}.effects`,
    );
  });
  const tierSeen = new Set<string>();
  toolsFile.tools.forEach((tool, i) => {
    if (!slotById[tool.slot])
      push(FILE_NAMES.tools, `tools[${i}].slot`, `없는 슬롯입니다: ${tool.slot}`);
    const tierKey = `${tool.slot}${tool.style ? `(${tool.style})` : ''}#${tool.tier}`;
    if (tierSeen.has(tierKey))
      push(
        FILE_NAMES.tools,
        `tools[${i}].tier`,
        `같은 슬롯에 같은 단계가 이미 있습니다: ${tool.slot} ${tool.tier}단계`,
      );
    tierSeen.add(tierKey);
    checkCondition(tool.unlock, FILE_NAMES.tools, `tools[${i}].unlock`);
    checkEffects(tool.effects, FILE_NAMES.tools, `tools[${i}].effects`);
    const isWeapon = tool.slot === explore.toolSlot;
    if (isWeapon !== (tool.style !== undefined))
      push(FILE_NAMES.tools, `tools[${i}].style`, '무기에는 종류가 있어야 하고, 무기에만 씁니다');
    if (tool.style !== undefined && !combat.weapons.some((w) => w.id === tool.style))
      push(FILE_NAMES.tools, `tools[${i}].style`, `없는 무기 종류입니다: ${tool.style}`);
    if (tool.made) {
      const smith = gear.smiths.find((x) => x.region === tool.made!.region);
      // 작업 도구는 단계와 상관없이 적힌 마을의 대장간에서 만든다(M8-09a)
      if (!smith || (slotById[tool.slot]?.gear && smith.maxTier < tool.tier))
        push(FILE_NAMES.tools, `tools[${i}].made.region`, '이 단계를 벼릴 대장장이가 없습니다');
      const { door } = tool.made;
      if (door && !fields.fields.some((f) => f.doors.some((d) => d.id === door && d.guard?.hunt)))
        push(FILE_NAMES.tools, `tools[${i}].made.door`, `큰 사냥의 문이 아닙니다: ${door}`);
      tool.made.items.forEach((m, j) =>
        checkItemRef(m.item, FILE_NAMES.tools, `tools[${i}].made.items[${j}].item`),
      );
    }
  });

  // gear: 장비 칸마다 강화 비율과 단계별 재료, 대장장이 지역
  checkItemRef(gear.upgrade.past.item, FILE_NAMES.gear, 'upgrade.past.item');
  const levels = gear.upgrade.moneyRatio.length;
  for (const slot of toolsFile.slots.filter((x) => x.gear)) {
    if (gear.upgrade.rate[slot.id] === undefined)
      push(FILE_NAMES.gear, `upgrade.rate.${slot.id}`, '강화 비율이 없습니다');
    const materials = gear.upgrade.materials[slot.id] ?? [];
    const top = Math.max(
      0,
      ...toolsFile.tools.filter((x) => x.slot === slot.id).map((x) => x.tier),
    );
    if (materials.length < top)
      push(FILE_NAMES.gear, `upgrade.materials.${slot.id}`, `${top}단계까지 있어야 합니다`);
    materials.forEach((list, i) =>
      list.forEach((m, j) => {
        const path = `upgrade.materials.${slot.id}[${i}][${j}]`;
        checkItemRef(m.item, FILE_NAMES.gear, `${path}.item`);
        if (m.qty.length !== levels)
          push(FILE_NAMES.gear, `${path}.qty`, `강화 단계 수(${levels})만큼 있어야 합니다`);
      }),
    );
  }
  if (!slotById[gear.engrave.slot]?.gear)
    push(FILE_NAMES.gear, 'engrave.slot', `장비 칸이 아닙니다: ${gear.engrave.slot}`);
  gear.engrave.items.forEach((x, i) =>
    checkItemRef(x.item, FILE_NAMES.gear, `engrave.items[${i}].item`),
  );
  if (gear.forge.slot !== gear.engrave.slot)
    push(FILE_NAMES.gear, 'forge.slot', `무기 칸이 아닙니다: ${gear.forge.slot}`);
  gear.forge.items.forEach((x, i) =>
    checkItemRef(x.item, FILE_NAMES.gear, `forge.items[${i}].item`),
  );
  if (gear.forge.tiers.some((t, i) => i > 0 && t <= gear.forge.tiers[i - 1]!))
    push(FILE_NAMES.gear, 'forge.tiers', '단계마다 점수가 늘어나야 합니다');
  gear.paths.list.forEach((x, i) => {
    const at = `paths.list[${i}]`;
    if (gear.paths.list.findIndex((y) => y.id === x.id) !== i)
      push(FILE_NAMES.gear, `${at}.id`, `ID가 겹칩니다: ${x.id}`);
    if (gear.paths.list.filter((y) => y.style === x.style).length !== 2)
      push(FILE_NAMES.gear, `${at}.style`, `갈래는 무기마다 둘이어야 합니다: ${x.style}`);
  });
  for (const w of combat.weapons)
    if (!gear.paths.list.some((x) => x.style === w.id))
      push(FILE_NAMES.gear, 'paths.list', `갈래가 없는 무기입니다: ${w.id}`);
  gear.souls.forEach((x, i) => {
    const at = `souls[${i}]`;
    if (gear.souls.findIndex((y) => y.id === x.id || y.door === x.door) !== i)
      push(FILE_NAMES.gear, at, `넋이나 그 주인이 겹칩니다: ${x.id}`);
    if (!fields.fields.some((f) => f.doors.some((d) => d.id === x.door)))
      push(FILE_NAMES.gear, `${at}.door`, `없는 문입니다: ${x.door}`);
  });
  if (gear.paths.tiers.some((t, i) => i > 0 && t <= gear.paths.tiers[i - 1]!))
    push(FILE_NAMES.gear, 'paths.tiers', '단계마다 익힘이 늘어나야 합니다');
  gear.smiths.forEach((x, i) => {
    if (!regionById[x.region])
      push(FILE_NAMES.gear, `smiths[${i}].region`, `없는 지역입니다: ${x.region}`);
  });
  gear.alloys.list.forEach((x, i) => {
    const at = `alloys.list[${i}]`;
    if (gear.alloys.list.findIndex((y) => y.id === x.id) !== i)
      push(FILE_NAMES.gear, `${at}.id`, `ID가 겹칩니다: ${x.id}`);
    x.items.forEach((n, j) => checkItemRef(n.item, FILE_NAMES.gear, `${at}.items[${j}].item`));
    checkEffects(x.weapon, FILE_NAMES.gear, `${at}.weapon`);
    checkEffects(x.armor, FILE_NAMES.gear, `${at}.armor`);
  });
  // 보석(M8-09b): 광물 가운데 보석은 모두 성질이 하나, 짝은 성질 둘의 모든 짝에 하나씩
  const { natures, pairs, power, extra } = gear.gems;
  const natureIds = natures.map((n) => n.id);
  const stones = natures.flatMap((n) => n.items);
  for (const id of stones) checkItemRef(id, FILE_NAMES.gear, `gems.natures(${id})`);
  for (const item of Object.values(itemById).filter((x) => x.category === 'gem' && !x.deprecated)) {
    if (stones.filter((id) => id === item.id).length !== 1)
      push(FILE_NAMES.gear, 'gems.natures', `보석의 성질이 하나여야 합니다: ${item.id}`);
    if (power[item.rarity ?? 'common'] === undefined)
      push(FILE_NAMES.gear, 'gems.power', `등급의 힘이 없습니다: ${item.rarity}`);
  }
  for (const id of gear.gems.workSlots)
    if (!slotById[id]?.job || slotById[id]?.gear)
      push(FILE_NAMES.gear, 'gems.workSlots', `작업 도구 칸이 아닙니다: ${id}`);
  if (!jobById[extra.job])
    push(FILE_NAMES.gear, 'gems.extra.job', `없는 노가다입니다: ${extra.job}`);
  const pairKey = (a: string, b: string) => [a, b].sort().join('+');
  const pairKeys = pairs.map((p) => pairKey(...p.natures));
  natureIds.forEach((a, i) =>
    natureIds.slice(i).forEach((b) => {
      if (pairKeys.filter((k) => k === pairKey(a, b)).length !== 1)
        push(FILE_NAMES.gear, 'gems.pairs', `짝이 하나씩 있어야 합니다: ${a} + ${b}`);
    }),
  );
  for (const x of [...natures, ...pairs])
    for (const e of [...x.gear, ...x.work])
      if (!statById[e.stat])
        push(FILE_NAMES.gear, `gems(${x.name})`, `없는 능력치입니다: ${e.stat}`);
  // 수리(M8-09a): 구간은 내려가며 망가짐(0)으로 끝나고, 재료는 만들 때의 절반을 넘지 않는다
  const { bands, hand } = gear.repair;
  if (bands.at(-1)!.min !== 0 || bands.some((b, i) => i > 0 && b.min >= bands[i - 1]!.min))
    push(FILE_NAMES.gear, 'repair.bands', '높은 것부터 0까지 내려가야 합니다');
  if (!workshop.facilities.some((f) => f.slot === hand.facility))
    push(FILE_NAMES.gear, 'repair.hand.facility', `공방 설비가 아닙니다: ${hand.facility}`);
  if (!regionById[hand.region])
    push(FILE_NAMES.gear, 'repair.hand.region', `없는 지역입니다: ${hand.region}`);
  for (const tool of toolsFile.tools.filter((x) => slotById[x.slot]?.gear)) {
    if (
      !toolsFile.tools.some((x) => x.slot === tool.slot && x.style === tool.style && x.tier === 1)
    )
      push(FILE_NAMES.tools, tool.id, '망가졌을 때 대신 쓸 1단이 없습니다');
    const made = tool.made?.items ?? [];
    for (const b of bands)
      for (const m of made)
        if (Math.floor(m.qty * (b.items[itemById[m.item]?.category ?? ''] ?? 0) + 1e-9) * 2 > m.qty)
          push(
            FILE_NAMES.gear,
            `repair.bands.${b.min}`,
            `${tool.id}: 재료가 만들 때의 절반을 넘습니다`,
          );
  }

  // pets: 만나는 곳(한 갈림길에 하나), 좋아하는 것, 단계 수, 돕는 노가다
  for (const [id, { cap, steps }] of Object.entries(pets.grades)) {
    if (steps[0] !== 1 || steps.some((n, i) => i > 0 && n <= steps[i - 1]!))
      push(FILE_NAMES.pets, `grades.${id}.steps`, '1부터 오름차순이어야 합니다');
    if (steps.at(-1)! < cap)
      push(FILE_NAMES.pets, `grades.${id}.cap`, '상한까지의 값이 정해져 있어야 합니다');
  }
  if (pets.slots[pets.company - 1] !== 1 || pets.slots.some((n, i) => n < (pets.slots[i - 1] ?? 1)))
    push(FILE_NAMES.pets, 'slots', '곁에서 걷는 수만큼은 1레벨부터, 그 뒤는 오름차순이어야 합니다');
  if (!toolsFile.supplies.some((x) => x.item === pets.extra.tonic.item))
    push(FILE_NAMES.pets, 'extra.tonic.item', '소모품으로 파는 물건이어야 합니다');
  if (pets.extra.meal.minTier + pets.extra.meal.add.length !== cooking.tiers.length)
    push(FILE_NAMES.pets, 'extra.meal', '음식 등급 끝까지 값이 있어야 합니다');
  if (pets.yard[0]!.price !== 0)
    push(FILE_NAMES.pets, 'yard[0].price', '처음 모습의 값은 0이어야 합니다');
  pets.posts.forEach((post, i) => {
    const at = `posts[${i}]`;
    if (pets.posts.findIndex((p) => p.id === post.id) !== i)
      push(FILE_NAMES.pets, `${at}.id`, `같은 ID가 있습니다: ${post.id}`);
    if (!regions.some((r) => r.id === post.region))
      push(FILE_NAMES.pets, `${at}.region`, `없는 지역입니다: ${post.region}`);
    const site = workers.sites.find((w) => w.id === post.worksite);
    if (post.worksite && (!site || site.region !== post.region || site.kind !== post.kind))
      push(FILE_NAMES.pets, `${at}.worksite`, `맞는 일꾼의 일터가 아닙니다: ${post.worksite}`);
    if (post.kind === 'craft' && !post.worksite)
      push(
        FILE_NAMES.pets,
        `${at}.worksite`,
        '만드는 일터에는 레시피를 빌려 올 곳이 있어야 합니다',
      );
    if (post.kind === 'gather' && !post.worksite === !post.products)
      push(FILE_NAMES.pets, at, 'worksite와 products 가운데 하나만 있어야 합니다');
    for (const { item } of post.products ?? [])
      if (!itemById[item]) push(FILE_NAMES.pets, `${at}.products`, `없는 물건입니다: ${item}`);
  });
  pets.duos.forEach((duo, i) => {
    const at = `duos[${i}]`;
    for (const id of duo.pets)
      if (!pets.pets.some((p) => p.id === id))
        push(FILE_NAMES.pets, `${at}.pets`, `없는 펫입니다: ${id}`);
    const same = (o: typeof duo) => duo.pets.every((id) => o.pets.includes(id));
    if (duo.pets[0] === duo.pets[1] || pets.duos.findIndex(same) !== i)
      push(FILE_NAMES.pets, `${at}.pets`, '서로 다른 두 종류의 짝이 하나씩 있어야 합니다');
    if (!pets.pets.some((p) => p.meet && duo.pets.includes(p.id)))
      push(FILE_NAMES.pets, `${at}.pets`, '짝에는 일반 여섯 가운데 하나가 끼어야 합니다');
    checkEffects(duo.effects, FILE_NAMES.pets, `${at}.effects`);
  });
  pets.skills.list.forEach((skill, i) => {
    const at = `skills.list[${i}]`;
    if (pets.skills.list.findIndex((s) => s.id === skill.id) !== i)
      push(FILE_NAMES.pets, at, '같은 재주가 둘 있습니다');
    if (!skill.effects.length && !skill.duel && !skill.gift)
      push(FILE_NAMES.pets, at, '하는 일이 없는 재주입니다');
    checkEffects(skill.effects, FILE_NAMES.pets, `${at}.effects`);
  });
  for (const { id, value } of pets.gear.slots) {
    if (value.length !== pets.gear.cost.length)
      push(FILE_NAMES.pets, `gear.${id}`, '값과 힘의 단계 수가 다릅니다');
    for (const c of pets.gear.cost)
      for (const { item } of c.items[id] ?? [{ item: '' }])
        if (!itemById[item]) push(FILE_NAMES.pets, `gear.${id}`, `없는 물건입니다: ${item}`);
  }
  for (const { nature } of pets.gear.gems)
    if (!gear.gems.natures.some((n) => n.id === nature))
      push(FILE_NAMES.pets, 'gear.gems', `없는 성질입니다: ${nature}`);
  for (const { id, when } of pets.coats) {
    const known: readonly string[] = [
      ...world.weather.kinds,
      ...world.sky.kinds,
      ...game.calendar.seasons,
    ].map((k) => k.id);
    for (const x of [...(when.weather ?? []), ...(when.sky ?? []), when.season ?? known[0]!])
      if (!known.includes(x)) push(FILE_NAMES.pets, id, `없는 날씨·철입니다: ${x}`);
  }
  if (pets.ways.minTier >= cooking.tiers.length)
    push(FILE_NAMES.pets, 'ways.minTier', '그런 음식 등급이 없습니다');
  if (pets.ways.minLevel > pets.grades.common.cap)
    push(FILE_NAMES.pets, 'ways.minLevel', '동료가 닿을 수 없는 단계입니다');
  pets.pets.forEach((pet, i) => {
    const at = `pets[${i}]`;
    const { meet, from } = pet;
    if ([meet, from, pet.rescue].filter(Boolean).length !== 1)
      push(
        FILE_NAMES.pets,
        at,
        '만나는 곳(meet)·이겨서 얻는 곳(from)·구해 오는 곳(rescue) 가운데 하나만 있어야 합니다',
      );
    if (meet) {
      if (!trailById[meet.site])
        push(FILE_NAMES.pets, `${at}.meet.site`, `없는 탐험지입니다: ${meet.site}`);
      else if (!meetsAt(meet.site, meet.fork))
        push(FILE_NAMES.pets, `${at}.meet.fork`, '만날 수 있는 필드가 없습니다');
      if (
        pets.pets.some((o, j) => j < i && o.meet?.site === meet.site && o.meet.fork === meet.fork)
      )
        push(FILE_NAMES.pets, `${at}.meet`, '한 갈림길에는 동료 하나만 나옵니다');
      if (!pet.attr)
        push(FILE_NAMES.pets, `${at}.attr`, '만나서 사귀는 동물은 속성이 정해져 있습니다');
    }
    if (from) {
      if ((pet.rarity === 'legend' || pet.rarity === 'mythic') !== !!from.egg)
        push(FILE_NAMES.pets, `${at}.from.egg`, '전설과 초전설 펫만 알을 남깁니다');
      if (from.egg) checkItemRef(from.egg, FILE_NAMES.pets, `${at}.from.egg`);
      if (!pet.rarity || !pets.grades[pet.rarity].drop)
        push(
          FILE_NAMES.pets,
          `${at}.rarity`,
          '이겨서 얻는 펫은 얻는 확률이 있는 등급이어야 합니다',
        );
      const guards = [
        ...fields.fields.flatMap((f) =>
          f.doors.flatMap((x) => [x.guard?.foe, x.guard?.hunt?.sky?.foe].filter((e) => !!e)),
        ),
        ...explore.sites.map((x) => x.boss.foe),
      ];
      const odds = explore.sites.flatMap((x) =>
        x.rooms.flatMap((r) => (r.kind === 'fight' && r.odd ? [r.foe] : [])),
      );
      for (const [path, list, known] of [
        ['foes', from.foes, guards],
        ['odd', from.odd, odds],
      ] as const)
        list.forEach((id, j) => {
          if (!known.includes(id))
            push(FILE_NAMES.pets, `${at}.from.${path}[${j}]`, `그 자리에 없는 적입니다: ${id}`);
          if (
            pets.pets.some(
              (o, k) =>
                k < i &&
                o.from?.[path].includes(id) &&
                // 최종 보스는 전설과 초전설을 하나씩 준다
                (o.rarity === 'mythic') === (pet.rarity === 'mythic'),
            )
          )
            push(FILE_NAMES.pets, `${at}.from.${path}[${j}]`, `다른 펫을 주는 적입니다: ${id}`);
        });
    }
    if (pet.soar) {
      pet.soar.offer.forEach((id) => checkItemRef(id, FILE_NAMES.pets, `${at}.soar.offer`));
      if (pet.soar.tier >= cooking.tiers.length)
        push(FILE_NAMES.pets, `${at}.soar.tier`, '그런 음식 등급이 없습니다');
      if (!from?.egg || pets.pets.some((o, j) => j < i && o.soar))
        push(FILE_NAMES.pets, `${at}.soar`, '알에서 깨어나는 한 마리만 하늘에서 함께합니다');
    }
    if (pet.likes.categories.length + pet.likes.items.length === 0)
      push(FILE_NAMES.pets, `${at}.likes`, '좋아하는 것이 있어야 합니다');
    pet.likes.items.forEach((id, j) =>
      checkItemRef(id, FILE_NAMES.pets, `${at}.likes.items[${j}]`),
    );
    pet.likes.categories.forEach((c, j) => {
      if (!items.some((x) => x.category === c))
        push(FILE_NAMES.pets, `${at}.likes.categories[${j}]`, `없는 분류입니다: ${c}`);
    });
    for (const [path, list] of [
      ['trick.cooldownMs', pet.trick.cooldownMs],
      ['trick.ms', pet.trick.ms],
      ['trick.power', pet.trick.power],
      ['help.rate', pet.help.rate],
    ] as const)
      if (list.length !== 5) push(FILE_NAMES.pets, `${at}.${path}`, '값이 다섯 개 있어야 합니다');
    pet.help.jobs.forEach((id, j) => {
      if (!jobById[id]) push(FILE_NAMES.pets, `${at}.help.jobs[${j}]`, `없는 노가다입니다: ${id}`);
    });
  });

  // happenings: 자리가 있는 지역, 날씨·사건, 비트는 노가다 자리, 주는 물건
  const checkGifts = (gifts: (typeof happenings.pools)[string], at: string) => {
    const file = FILE_NAMES.happenings;
    gifts.forEach((g, j) => {
      if (g.unlock) checkCondition(g.unlock, file, `${at}[${j}].unlock`);
      g.items.forEach((x, k) => checkItemRef(x.item, file, `${at}[${j}].items[${k}].item`));
    });
    if (gifts.every((g) => g.unlock))
      push(file, at, '처음부터 받을 수 있는 것이 하나는 있어야 합니다');
  };
  happenings.kinds.forEach((h, i) => {
    const file = FILE_NAMES.happenings;
    const at = `kinds[${i}]`;
    const { play } = h;
    const needs = <T>(list: readonly T[], ok: (x: T) => boolean, path: string, what: string) =>
      list.forEach((x, j) => {
        if (!ok(x)) push(file, `${at}.${path}[${j}]`, `없는 ${what}입니다: ${String(x)}`);
      });
    if (h.unlock) checkCondition(h.unlock, file, `${at}.unlock`);
    needs(h.after ?? [], (id) => !!weatherById[id], 'after', '날씨');
    needs(h.not ?? [], (id) => !!weatherById[id], 'not', '날씨');
    if (h.event && !eventById[h.event]) push(file, `${at}.event`, `없는 사건입니다: ${h.event}`);
    if (h.season && !game.calendar.seasons.some((s) => s.id === h.season))
      push(file, `${at}.season`, `없는 철입니다: ${h.season}`);
    if (h.spots && Object.keys(h.spots).length === 0)
      push(file, `${at}.spots`, '생기는 지역이 없습니다');
    for (const [region, spot] of Object.entries(h.spots ?? {})) {
      const map = maps.maps.find((m) => m.region === region);
      if (!map) push(file, `${at}.spots.${region}`, `지도가 없는 지역입니다: ${region}`);
      needs(
        spot.places ?? [],
        (id) => !!map?.places.some((p) => p.id === id),
        `spots.${region}.places`,
        '장소',
      );
      if (play.kind === 'magpie' && !spot.places?.length)
        push(file, `${at}.spots.${region}.places`, '앉을 지붕이 있어야 합니다');
    }
    if (play.kind === 'school')
      needs(play.zones, (id) => !!zoneById[id], 'play.zones', '낚시 자리');
    if (play.kind === 'leak') needs(play.layers, (id) => !!layerById[id], 'play.layers', '광맥 층');
    if (play.kind === 'moving')
      needs(play.errands, (id) => !!errandById[id], 'play.errands', '일감');
    if (play.kind === 'mushroom') {
      checkItemRef(play.item, file, `${at}.play.item`);
      const site = trailById[play.site];
      if (!site) push(file, `${at}.play.site`, `없는 탐험지입니다: ${play.site}`);
      else if (!meetsAt(play.site, play.fork))
        push(file, `${at}.play.fork`, '버섯이 날 필드가 없습니다');
    }
    if (play.kind === 'barter') {
      play.tiers.forEach((t, j) =>
        t.forEach((id, k) => checkItemRef(id, file, `${at}.play.tiers[${j}][${k}]`)),
      );
      if (play.base.length !== grades.length)
        push(file, `${at}.play.base`, `등급 수(${grades.length})만큼 있어야 합니다`);
    }
    if (play.kind === 'magpie' && !petById[play.pet])
      push(file, `${at}.play.pet`, `없는 동료입니다: ${play.pet}`);
    if ('gifts' in play) checkGifts(play.gifts, `${at}.play.gifts`);
    if ('pool' in play && !happenings.pools[play.pool])
      push(file, `${at}.play.pool`, `없는 선물 묶음입니다: ${play.pool}`);
  });
  for (const [id, list] of Object.entries(happenings.pools)) checkGifts(list, `pools.${id}`);
  for (const region of maps.maps.map((m) => m.region))
    if (!happenings.corners[region])
      push(FILE_NAMES.happenings, `corners.${region}`, '일이 놓일 빈자리가 없습니다');

  // neighbors: 다니는 마을, 부탁하는 물건, 잃은 물건이 있는 산길, 보상 효과
  const spokenFor = neighbors.people.flatMap((n) => n.clients);
  quests.clients.forEach((c) => {
    if (spokenFor.filter((id) => id === c.id).length !== 1)
      push(FILE_NAMES.neighbors, 'people', `의뢰인은 이웃 한 명과 이어져야 합니다: ${c.id}`);
  });
  neighbors.bond.hearts.forEach((min, i, all) => {
    if (i > 0 && min <= all[i - 1]!)
      push(FILE_NAMES.neighbors, `bond.hearts[${i}]`, '점점 커져야 합니다');
  });
  const legendById = indexById(
    legends.legends,
    FILE_NAMES.legends,
    (i) => `legends[${i}].id`,
    issues,
  );
  const spotRegion = new Map(neighbors.spots.map((s) => [s.id, s.region]));
  {
    const { eaves, open, cold, cool } = neighbors.whereabouts;
    const used = [eaves, ...open, ...[cold, cool].flatMap((x) => Object.entries(x).flat())];
    for (const id of used)
      if (!spotRegion.has(id)) push(FILE_NAMES.neighbors, 'whereabouts', `없는 자리입니다: ${id}`);
  }
  neighbors.people.forEach((n, i) => {
    const file = FILE_NAMES.neighbors;
    const at = `people[${i}]`;
    for (const id of [n.work, ...n.day.flat()])
      if (spotRegion.get(id) !== n.region)
        push(file, `${at}.day`, `이 마을에 없는 자리입니다: ${id}`);
    if (!maps.maps.some((m) => m.region === n.region))
      push(file, `${at}.region`, `지도가 없는 지역입니다: ${n.region}`);
    checkCondition(n.unlock, file, `${at}.unlock`);
    checkEffects(n.reward.effects, file, `${at}.reward.effects`);
    if (n.field && !fame.fields.some((f) => f.id === n.field))
      push(file, `${at}.field`, `없는 분야입니다: ${n.field}`);
    n.loves.forEach((c, j) => {
      if (!market.categories[c]) push(file, `${at}.loves[${j}]`, `없는 분류입니다: ${c}`);
    });
    n.clients.forEach((c, j) => {
      if (!questClientById[c]) push(file, `${at}.clients[${j}]`, `없는 의뢰인입니다: ${c}`);
    });
    if (n.hearts.length !== neighbors.bond.hearts.length)
      push(file, `${at}.hearts`, '하트 수만큼 적어야 합니다');
    n.hearts.forEach((h, j) => {
      if (h.gift) checkEffects(h.gift.effects, file, `${at}.hearts[${j}].gift.effects`);
      for (const id of h.clues ?? [])
        if (!legendById[id]) push(file, `${at}.hearts[${j}].clues`, `없는 전설입니다: ${id}`);
    });
    n.favors.forEach((f, j) => {
      const here = `${at}.favors[${j}]`;
      f.needs.forEach((need, k) =>
        need.items.forEach((id, m) => checkItemRef(id, file, `${here}.needs[${k}].items[${m}]`)),
      );
      if (!f.lost) return;
      const { item, site } = f.lost;
      checkItemRef(item, file, `${here}.lost.item`);
      if (!trailById[site]) push(file, `${here}.lost.site`, `없는 탐험지입니다: ${site}`);
      if (!f.needs.some((need) => need.items.includes(item)))
        push(file, `${here}.lost.item`, '찾은 물건을 부탁 물건(needs)에도 적어야 합니다');
    });
  });

  // cooking: 재료, 등급 순서, 음식 물건, 효과가 등급마다 있는지, 마지막은 아무거나 넣은 음식
  {
    const file = FILE_NAMES.cooking;
    checkCondition(cooking.unlock, file, 'unlock');
    cooking.groups.forEach((g, i) => {
      if (g.categories.length + g.items.length === 0) push(file, `groups[${i}]`, '재료가 없습니다');
      g.categories.forEach((c, j) => {
        if (!market.categories[c])
          push(file, `groups[${i}].categories[${j}]`, `없는 분류입니다: ${c}`);
      });
      g.items.forEach((id, j) => checkItemRef(id, file, `groups[${i}].items[${j}]`));
    });
    cooking.tiers.forEach((t, i) => {
      if (i === 0 ? t.min !== 0 : t.min <= cooking.tiers[i - 1]!.min)
        push(file, `tiers[${i}].min`, '0부터 시작해 점점 커져야 합니다');
    });
    [...cooking.dishes, cooking.sky.dish].forEach((d, i) => {
      const at = cooking.dishes[i] ? `dishes[${i}]` : 'sky.dish';
      checkItemRef(d.item, file, `${at}.item`);
      if (!pets.ways.kinds.some((w) => w.id === d.way))
        push(file, `${at}.way`, `없는 방향입니다: ${d.way}`);
      if (!itemById[d.item]?.keep)
        push(file, `${at}.item`, '음식은 팔지 않는 물건(keep)이어야 합니다');
      const wanted = Object.values(d.needs).reduce((n, q) => n + q, 0);
      if (wanted > cooking.slots) push(file, `${at}.needs`, '한 번에 넣는 재료보다 많습니다');
      if ((wanted === 0) !== i >= cooking.dishes.length - 1)
        push(file, `${at}.needs`, '아무거나 넣은 음식은 맨 마지막에 하나만 둡니다');
      for (const g of Object.keys(d.needs))
        if (!cooking.groups.some((x) => x.id === g))
          push(file, `${at}.needs`, `없는 재료 종류입니다: ${g}`);
      d.effects.forEach((e, j) => {
        if (!statById[e.stat])
          push(file, `${at}.effects[${j}].stat`, `없는 능력치입니다: ${e.stat}`);
        if (('add' in e ? e.add : e.mul).length !== cooking.tiers.length)
          push(file, `${at}.effects[${j}]`, '값을 등급 수만큼 적어야 합니다');
      });
    });
  }

  // 내 요리(M9-20a): 모든 재료에 맛이 하나씩, 맛 짝, 등급 수만큼의 값
  {
    const file = FILE_NAMES.cooking;
    const { own } = cooking;
    const check = (e: DishDef['effects'][number], at: string) => {
      if (!statById[e.stat]) push(file, at, `없는 능력치입니다: ${e.stat}`);
      if (('add' in e ? e.add : e.mul).length !== cooking.tiers.length)
        push(file, at, '값을 등급 수만큼 적어야 합니다');
    };
    own.items.forEach((id, i) => {
      checkItemRef(id, file, `own.items[${i}]`);
      if (!itemById[id]?.keep) push(file, `own.items[${i}]`, '음식은 keep이어야 합니다');
    });
    const tasteOf = new Map<string, string>();
    own.tastes.forEach((x, i) => {
      const at = `own.tastes[${i}]`;
      check(x.effect, `${at}.effect`);
      if (!pets.ways.kinds.some((w) => w.id === x.way)) push(file, `${at}.way`, '없는 방향입니다');
      for (const id of x.items) {
        checkItemRef(id, file, `${at}.items`);
        if (tasteOf.has(id)) push(file, `${at}.items`, `맛이 둘입니다: ${id}`);
        tasteOf.set(id, x.id);
      }
    });
    own.pairs.forEach((x, i) => {
      check(x.effect, `own.pairs[${i}].effect`);
      if (x.tastes[0] === x.tastes[1] || !x.tastes.every((t) => own.tastes.some((y) => y.id === t)))
        push(file, `own.pairs[${i}].tastes`, '맛 짝이 올바르지 않습니다');
    });
  }

  // 비법 음식(M8-10a): 재료 수, 겹치지 않는지, 쪽지를 주는 곳
  {
    const file = FILE_NAMES.cooking;
    const seen = new Set<string>();
    cooking.secrets.forEach((s, i) => {
      const at = `secrets[${i}]`;
      checkItemRef(s.item, file, `${at}.item`);
      if (!itemById[s.item]?.keep) push(file, `${at}.item`, '음식은 keep이어야 합니다');
      if (s.items.length !== cooking.slots) push(file, `${at}.items`, '재료 수가 맞지 않습니다');
      s.items.forEach((id, j) => {
        checkItemRef(id, file, `${at}.items[${j}]`);
        const item = itemById[id];
        if (
          !cooking.groups.some(
            (g) => g.items.includes(id) || g.categories.includes(item?.category ?? ''),
          )
        )
          push(file, `${at}.items[${j}]`, `요리 재료가 아닙니다: ${id}`);
      });
      const k = [...s.items].sort().join();
      if (seen.has(k)) push(file, `${at}.items`, '재료가 다른 비법과 같습니다');
      seen.add(k);
      if (!cooking.tiers[s.tier]) push(file, `${at}.tier`, `없는 등급입니다: ${s.tier}`);
      checkEffects(s.effects, file, `${at}.effects`);
      const { note } = s;
      if (!note) return;
      const ok =
        'door' in note
          ? fields.fields.some((f) => f.doors.some((d) => d.id === note.door))
          : 'neighbor' in note
            ? neighbors.people.some((n) => n.id === note.neighbor)
            : fame.fields.some((f) => f.id === note.fame);
      if (!ok) push(file, `${at}.note`, '없는 곳입니다');
    });
  }

  // rarity: 등급 차례, 운 능력치, 나오는 곳마다 레어가 있는지, 등급이 붙은 물건은 얻을 길이 있는지
  {
    const file = FILE_NAMES.rarity;
    if (rarity.grades.map((g) => g.id).join() !== 'common,rare,epic,legend,mythic')
      push(file, 'grades', '일반·레어·에픽·전설·초전설 차례로 적어야 합니다');
    checkCondition(rarity.epic.unlock, file, 'epic.unlock');
    for (const [job, stat] of Object.entries(rarity.luck)) {
      if (!jobById[job]) push(file, `luck.${job}`, `없는 노가다입니다: ${job}`);
      if (!statById[stat]) push(file, `luck.${job}`, `없는 능력치입니다: ${stat}`);
    }
    if (!questClientById[rarity.collector.client])
      push(file, 'collector.client', `없는 의뢰인입니다: ${rarity.collector.client}`);
    if (questTemplateById[rarity.collector.template])
      push(file, 'collector.template', '의뢰 틀 ID와 겹칩니다');
    for (const [grade, q] of Object.entries(rarity.workshop.quality))
      if (market.quality[q]?.rarity !== grade)
        push(file, `workshop.quality.${grade}`, `market.json의 ${q}번 품질이 ${grade}가 아닙니다`);
    const fishing_ = fishing.zones.map((z) => z.id);
    const sites = [
      ...fishing_,
      ...mining.layers.map((l) => l.id),
      ...farm.crops.map((c) => c.id),
      ...explore.sites.map((s) => s.id),
      ...dive.sites.map((s) => s.id),
    ];
    rarity.finds.forEach((f, i) => {
      const at = `finds[${i}]`;
      checkItemRef(f.item, file, `${at}.item`);
      const grade = itemById[f.item]?.rarity;
      if (grade !== 'rare' && grade !== 'epic')
        push(file, `${at}.item`, '물건의 등급이 레어나 에픽이어야 합니다');
      if (!itemById[f.item]?.wild) push(file, `${at}.item`, '장터에서 팔지 않아야 합니다(wild)');
      f.sites.forEach((s, j) => {
        if (!sites.includes(s)) push(file, `${at}.sites[${j}]`, `없는 곳입니다: ${s}`);
      });
      if (f.sites.some((s) => fishing_.includes(s)) !== (f.power !== undefined))
        push(file, `${at}.power`, '고기의 힘은 낚시 자리에서만 적습니다');
    });
    const found = findsBySite(rarity.finds);
    for (const s of sites)
      if (!found[s]?.some((f) => itemById[f.item]?.rarity === 'rare') && !s.startsWith('crop.'))
        push(file, 'finds', `레어가 나오지 않는 곳입니다: ${s}`);
    const made = new Set(workshop.recipes.map((r) => r.output.item));
    // 큰 사냥의 보스만 주는 것(M8-06a)
    const hunted = new Set(
      fields.fields.flatMap((f) =>
        f.doors.flatMap((d) => (d.guard?.hunt ? d.guard.loot.map((l) => l.item) : [])),
      ),
    );
    items.forEach((it, i) => {
      const wild =
        rarity.finds.some((f) => f.item === it.id) ||
        legends.legends.some((l) => l.item === it.id) ||
        hunted.has(it.id) ||
        it.id === abyss.lord.prize ||
        grove.animals.some((a) => a.treasure === it.id);
      if (it.rarity && !made.has(it.id) && !wild)
        push(FILE_NAMES.items, `[${i}].rarity`, '얻을 길이 없는 귀한 것입니다');
    });
  }

  // legends: 자리·때·방법이 있는 것인지, 이웃 길만으로도 실마리가 다 모이는지
  legends.legends.forEach((l, i) => {
    const file = FILE_NAMES.legends;
    const at = `legends[${i}]`;
    checkItemRef(l.item, file, `${at}.item`);
    const item = itemById[l.item];
    const mythic = item?.rarity === 'mythic';
    if ((!mythic && item?.rarity !== 'legend') || !item?.wild)
      push(file, `${at}.item`, '등급이 전설이나 초전설이고 장터에서 팔지 않아야 합니다(wild)');
    // 조건이 함께 맞으면 뒤에 적힌 것이 먼저라, 초전설은 맨 뒤에 모아 적는다
    if (!mythic && legends.legends.slice(0, i).some((x) => itemById[x.item]?.rarity === 'mythic'))
      push(file, at, '초전설은 맨 뒤에 적어야 합니다');
    const sites: Record<string, readonly { id: string }[]> = {
      [fishing.id]: fishing.zones,
      [mining.id]: mining.layers,
      [dive.id]: dive.sites,
      [explore.id]: fields.fields.flatMap((f) => f.secrets),
    };
    // 초전설은 다른 일의 솜씨로도 숨은 곳에서 캔다(별똥 쇠)
    const known = [
      ...(sites[l.job] ?? []),
      ...(mythic ? fields.fields.flatMap((f) => f.secrets.filter((s) => s.only === l.id)) : []),
    ];
    if (l.job === farmcare.id ? !l.plots || l.site : !known.some((s) => s.id === l.site))
      push(file, `${at}.site`, `그 노가다에 없는 자리입니다: ${l.site ?? '(없음)'}`);
    if ((l.job === fishing.id) !== (l.power !== undefined))
      push(file, `${at}.power`, '고기의 힘은 낚시 전설에만 적습니다');
    const { weather } = l.when;
    if (weather && !world.weather.kinds.some((w) => w.id === weather))
      push(file, `${at}.when.weather`, `없는 날씨입니다: ${weather}`);
    const { sky } = l.when;
    if (sky && !world.sky.kinds.some((k) => k.id === sky))
      push(file, `${at}.when.sky`, `없는 하늘입니다: ${sky}`);
    if (l.crop && !cropById[l.crop]) push(file, `${at}.crop`, `없는 작물입니다: ${l.crop}`);
    if (mythic && !('trick' in l.how && l.how.trick))
      push(file, `${at}.how`, '초전설은 솜씨(trick)가 있어야 얻습니다');
    if (!mythic && (l.job === explore.id) !== 'pet' in l.how)
      push(file, `${at}.how`, '함께 갈 동료는 탐험 전설에만 적습니다');
    if ('pet' in l.how) {
      const { pet } = l.how;
      if (!pets.pets.some((p) => p.id === pet))
        push(file, `${at}.how.pet`, `없는 동료입니다: ${pet}`);
    }
    if ('bait' in l.how) {
      const { bait } = l.how;
      if (!fishing.baits.some((b) => b.item === bait))
        push(file, `${at}.how.bait`, `없는 미끼입니다: ${bait}`);
    }
    const told = neighbors.people.map(
      (n) => n.hearts.filter((h) => h.clues?.includes(l.id)).length,
    );
    // 초전설의 실마리는 그 분야의 전설을 찾거나 이웃과 끝까지 친해지면 한꺼번에 듣는다
    if (!mythic && Math.max(...told) < l.clues.length)
      push(file, `${at}.clues`, '한 이웃과 친해지는 것만으로 실마리를 다 모을 수 있어야 합니다');
  });

  // level: 능력치, 겹치지 않는 스탯, 재주는 점수가 커지는 차례
  {
    const file = FILE_NAMES.level;
    if (new Set(level.stats.map((s) => s.id)).size !== level.stats.length)
      push(file, 'stats', '스탯이 겹칩니다');
    level.stats.forEach((s, i) => {
      for (const e of [...s.per, ...s.talents.flatMap((t) => t.effects)])
        if (!statById[e.stat]) push(file, `stats[${i}]`, `없는 능력치입니다: ${e.stat}`);
      if (s.talents.some((t, k) => k > 0 && t.at <= s.talents[k - 1]!.at))
        push(file, `stats[${i}].talents`, '점수가 커지는 차례로 적어야 합니다');
    });
  }

  // abyss: 가리키는 필드·싸움터·적이 있는지
  {
    const file = FILE_NAMES.abyss;
    const bad = (path: string, id: string) => push(file, path, `없는 것을 가리킵니다: ${id}`);
    const rooms = explore.sites.flatMap((s) => s.rooms.map((r) => r.id));
    if (!fields.fields.some((f) => f.id === abyss.at)) bad('at', abyss.at);
    abyss.bands.forEach((b, i) => {
      for (const id of b.rooms) if (!rooms.includes(id)) bad(`bands[${i}].rooms`, id);
      for (const id of b.elites) if (!enemyById[id]) bad(`bands[${i}].elites`, id);
    });
    abyss.mixes.forEach(({ of }, i) => {
      for (const n of of) if (!abyss.bands[n]) bad(`mixes[${i}].of`, String(n));
    });
    for (const id of abyss.trial.foes)
      if (
        !fields.fields.some((f) =>
          f.doors.some((d) => d.guard?.rank === 'final' && d.guard.foe === id),
        )
      )
        bad('trial.foes', id);
    if (!enemyById[abyss.lord.foe]) bad('lord.foe', abyss.lord.foe);
    checkItemRef(abyss.lord.prize, FILE_NAMES.abyss, 'lord.prize');
    abyss.bosses.forEach((pair, i) => {
      for (const id of pair) if (!enemyById[id] || !abyss.souls[id]) bad(`bosses[${i}]`, id);
    });
    for (const e of abyss.essence) if (!pets.grades[e.grade as never]) bad('essence', e.grade);
    const boonById = indexById(abyss.boons, file, (i) => `boons[${i}].id`, issues);
    for (const id of abyss.show) if (!boonById[id]) bad('show', id);
    abyss.boons.forEach((b, i) =>
      b.pair?.forEach((id) => {
        if (!boonById[id] || boonById[id].pair)
          push(file, `boons[${i}].pair`, `홑 힘이 아닙니다: ${id}`);
      }),
    );
  }

  // fair: 철마다 겨루기 하나, 가리키는 분야·이웃·도구 칸이 있는지, 꾸미개 ID가 겹치지 않는지
  {
    const file = FILE_NAMES.fair;
    const bad = (path: string, id: string) => push(file, path, `없는 것을 가리킵니다: ${id}`);
    if (!regionById[fair.region]) bad('region', fair.region);
    for (const { id } of game.calendar.seasons)
      if (fair.contests.filter((c) => c.season === id).length !== 1)
        push(file, 'contests', `철마다 겨루기가 하나여야 합니다: ${id}`);
    fair.contests.forEach((c, i) => {
      if (!fame.fields.some((f) => f.id === c.field)) bad(`contests[${i}].field`, c.field);
      if (!neighbors.people.some((n) => n.id === c.host)) bad(`contests[${i}].host`, c.host);
      for (const p of c.prep)
        if (
          p.kind === 'tool' &&
          !toolsFile.tools.some((t) => t.slot === p.slot && t.tier >= p.tier)
        )
          bad(`contests[${i}].prep`, p.slot);
    });
    const pieces = [...fair.contests, ...fair.masters].map((x) => x.prize);
    fair.home.forEach((h, i) => {
      for (const { item } of h.items) if (!itemById[item]) bad(`home[${i}].items`, item);
      checkCondition(h.unlock, file, `home[${i}].unlock`);
      for (const e of h.effects) if (!statById[e.stat]) bad(`home[${i}].effects`, e.stat);
    });
    const inns = inn.rivals.flatMap((r) => r.prize ?? []);
    indexById([...pieces, ...fair.decor, ...inns], file, () => 'prize.id', issues);
  }

  // inn: 가리키는 고장·이웃·분야가 있는지, 장사가 겹치지 않는지
  {
    const file = FILE_NAMES.inn;
    const bad = (path: string, id: string) => push(file, path, `없는 것을 가리킵니다: ${id}`);
    if (!regionById[inn.region]) bad('region', inn.region);
    if (!neighbors.people.some((n) => n.id === inn.host)) bad('host', inn.host);
    if (!fame.fields.some((f) => f.id === inn.field)) bad('field', inn.field);
    indexById(inn.rivals, file, (i) => `rivals[${i}].id`, issues);
  }

  // museum: 물건 분류가 있는지, 한 물건이 두 방에 놓이지 않는지
  {
    const seen = new Set<string>();
    museum.rooms.forEach((r, i) => {
      if (i > 0 && r.opens <= museum.rooms[i - 1]!.opens)
        push(FILE_NAMES.museum, `rooms[${i}].opens`, '앞방보다 늦게 열려야 합니다');
      for (const c of [...r.all, ...r.fine]) {
        if (!market.categories[c] || seen.has(c))
          push(FILE_NAMES.museum, `rooms[${i}]`, `없거나 겹친 분류입니다: ${c}`);
        seen.add(c);
      }
    });
    indexById(museum.rooms, FILE_NAMES.museum, (i) => `rooms[${i}].id`, issues);
  }

  // watch: 지역·재료·이웃이 있는지
  {
    const file = FILE_NAMES.watch;
    const real = (ok: boolean, path: string, id: string) =>
      ok || push(file, path, `없는 것을 가리킵니다: ${id}`);
    real(
      regions.some((r) => r.id === watch.region),
      'region',
      watch.region,
    );
    real(
      grades.some((g) => g.id === watch.grade),
      'grade',
      watch.grade,
    );
    watch.give.forEach((g, i) => real(!!itemById[g.item], `give[${i}].item`, g.item));
    watch.helpers.forEach((h, i) =>
      real(
        neighbors.people.some((n) => n.id === h.who),
        `helpers[${i}].who`,
        h.who,
      ),
    );
  }

  // exams: 자리·물건·능력치가 있는지
  {
    const file = FILE_NAMES.exams;
    const real = (list: readonly { id: string }[], path: string, id: string) =>
      list.some((x) => x.id === id) || push(file, path, `없는 것을 가리킵니다: ${id}`);
    real(regions, 'region', exams.region);
    real(grades, 'grade', exams.grade);
    indexById(exams.exams, file, (i) => `exams[${i}].id`, issues);
    const sites = [
      ...fishing.zones,
      ...mining.layers,
      ...carry.errands,
      ...haggle.stalls,
      ...farmcare.fields,
      ...dive.sites,
    ];
    exams.exams.forEach(({ test, skill }, i) => {
      const at = `exams[${i}]`;
      for (const e of skill.effects) real(stats, `${at}.skill`, e.stat);
      if ('site' in test) real(sites, `${at}.test.site`, test.site);
      const goods =
        test.kind === 'fishing'
          ? [test.target]
          : test.kind === 'haggle'
            ? test.goods
            : test.kind === 'dive'
              ? test.items
              : [];
      for (const id of goods) real(items, `${at}.test`, id);
      if (test.kind === 'haggle')
        for (const id of test.customers) real(haggle.customers, `${at}.test`, id);
    });
  }

  indexById(
    haggle.params.fussy.guests,
    FILE_NAMES.haggle,
    (i) => `params.fussy.guests[${i}].id`,
    issues,
  );

  // cards: 묶음의 장수, 있는 그림과 이웃인지
  {
    const file = FILE_NAMES.cards;
    const kinds = new Set(cards.cards.map((c) => c.id));
    const pack = (path: string, list: Record<string, number>, size: number | null) => {
      for (const id of Object.keys(list))
        if (!kinds.has(id)) push(file, path, `없는 그림입니다: ${id}`);
      const n = Object.values(list).reduce((a, b) => a + b, 0);
      if (size !== null && n !== size) push(file, path, `묶음은 ${size}장이어야 합니다: ${n}장`);
    };
    pack('starter', cards.starter, cards.deck);
    indexById(cards.cards, file, (i) => `cards[${i}].id`, issues);
    indexById(cards.rivals, file, (i) => `rivals[${i}].id`, issues);
    cards.rivals.forEach((r, i) => {
      pack(`rivals[${i}].deck`, r.deck, cards.deck);
      pack(`rivals[${i}].prize`, r.prize, null);
      if (!neighbors.people.some((n) => n.id === r.who))
        push(file, `rivals[${i}].who`, `없는 이웃입니다: ${r.who}`);
    });
  }

  // notes: 답이 진짜 있는 곳인지, 상은 등급마다 있는지
  notes.riddles.forEach(({ region, places, box }, i) => {
    const map = maps.maps.find((m) => m.region === region);
    const at = `riddles[${i}]`;
    if (!map) push(FILE_NAMES.notes, `${at}.region`, '없는 마을입니다');
    if (!places === !box) push(FILE_NAMES.notes, at, 'places와 box 가운데 하나만 적습니다');
    for (const id of places ?? [])
      if (map && !map.places.some((p) => p.id === id))
        push(FILE_NAMES.notes, `${at}.places`, `그 마을에 없는 장소입니다: ${id}`);
  });
  notes.pictures.forEach(({ where }, i) => {
    if (![...fields.fields.map((f) => f.id), ...maps.maps.map((m) => m.region)].includes(where))
      push(FILE_NAMES.notes, `pictures[${i}].where`, '없는 마을이나 필드입니다');
  });
  notes.gifts.flat().forEach(([id]) => checkItemRef(id, FILE_NAMES.notes, 'gifts'));
  if (notes.gifts.length !== grades.length)
    push(FILE_NAMES.notes, 'gifts', '등급 수와 같아야 합니다');
  for (const k of ['wants', 'goods'] as const)
    night[k].forEach((id, i) => checkItemRef(id, FILE_NAMES.night, `${k}[${i}]`));
  if (night.names.length !== night.shirts.length)
    push(FILE_NAMES.night, 'shirts', '이름과 수가 같아야 합니다');

  // fete: 있는 철의 날이고, 다른 큰 날과 겹치지 않는지
  const cal = game.calendar;
  const busy = (day: number) =>
    day === cal.seasonLength ||
    (day >= feud.war.firstDay && day < feud.war.firstDay + feud.war.days) ||
    feud.auction.days.includes(day) ||
    cal.seasons.some(
      (_, i) =>
        (i * cal.seasonLength + day - market.marketDay.firstDay) % market.marketDay.interval === 0,
    );
  if (!maps.maps.some((m) => m.region === fete.region))
    push(FILE_NAMES.fete, 'region', '지도가 없는 지역입니다');
  const taken = new Set<string>();
  for (const [key, list] of [
    ['list', fete.list],
    ['birthdays', fete.birthdays],
  ] as const)
    list.forEach((f, i) => {
      const at = `${key}[${i}]`;
      if (!cal.seasons.some((s) => s.id === f.season) || f.day > cal.seasonLength)
        push(FILE_NAMES.fete, at, '없는 날입니다');
      if (key === 'list' && busy(f.day)) push(FILE_NAMES.fete, at, '다른 큰 날과 겹칩니다');
      if (taken.has(`${f.season}/${f.day}`)) push(FILE_NAMES.fete, at, '날이 겹칩니다');
      taken.add(`${f.season}/${f.day}`);
      if (key === 'birthdays' && !neighbors.people.some((n) => n.id === f.id))
        push(FILE_NAMES.fete, at, `없는 이웃입니다: ${f.id}`);
    });
  fete.list.forEach((f, i) =>
    checkEffects(f.food.effects, FILE_NAMES.fete, `list[${i}].food.effects`),
  );

  // world.big: 큰 날씨가 가리키는 철·날씨·필드·물건이 있는지
  world.big.kinds.forEach((k, i) => {
    const at = `big.kinds[${i}]`;
    if (!game.calendar.seasons.some((s) => s.id === k.season))
      push(FILE_NAMES.world, `${at}.season`, `없는 계절입니다: ${k.season}`);
    for (const id of k.skies)
      if (!world.weather.kinds.some((w) => w.id === id))
        push(FILE_NAMES.world, `${at}.skies`, `없는 날씨입니다: ${id}`);
    if (!fields.fields.some((f) => f.id === k.gift.field))
      push(FILE_NAMES.world, `${at}.gift.field`, `없는 필드입니다: ${k.gift.field}`);
    if (!itemById[k.gift.item])
      push(FILE_NAMES.world, `${at}.gift.item`, `없는 물건입니다: ${k.gift.item}`);
  });
  // ways: 있는 철과 필드인지
  indexById(ways.list, FILE_NAMES.ways, (i) => `list[${i}]`, issues);
  ways.list.forEach((w, i) => {
    if (!game.calendar.seasons.some((s) => s.id === w.season))
      push(FILE_NAMES.ways, `list[${i}].season`, `없는 계절입니다: ${w.season}`);
    if (!fields.fields.some((f) => f.id === w.field))
      push(FILE_NAMES.ways, `list[${i}].field`, `없는 필드입니다: ${w.field}`);
  });

  // cases: 있는 마을과 이웃인지
  if (!maps.maps.some((m) => m.region === cases.region))
    push(FILE_NAMES.cases, 'region', '지도가 없는 지역입니다');
  checkCondition(cases.unlock, FILE_NAMES.cases, 'unlock');
  indexById(cases.list, FILE_NAMES.cases, (i) => `list[${i}]`, issues);
  cases.list.forEach((c, i) => {
    for (const id of [...c.folk, ...(c.friend ? [c.friend] : [])])
      if (!neighbors.people.some((n) => n.id === id))
        push(FILE_NAMES.cases, `list[${i}]`, `없는 이웃입니다: ${id}`);
  });
  // court: 바라는 이웃이 있고 서로 다르며, 마을 사업과 이름이 겹치지 않는지
  if (!maps.maps.some((m) => m.region === court.region))
    push(FILE_NAMES.court, 'region', '지도가 없는 지역입니다');
  checkCondition(court.unlock, FILE_NAMES.court, 'unlock');
  court.picks.forEach(({ id, wish }, i) => {
    const at = `picks[${i}]`;
    if (wish[0] === wish[1] || wish.some((w) => !neighbors.people.some((n) => n.id === w)))
      push(FILE_NAMES.court, at, '없는 이웃이거나 같은 이웃입니다');
    if (court.picks.findIndex((p) => p.id === id) !== i) push(FILE_NAMES.court, at, 'ID 중복');
  });

  // affairs: 갈래가 모두 이어지고, 어느 단계에서나 가진 것 없이 고를 수 있는 길이 있는지
  affairs.list.forEach((a, i) => {
    const file = FILE_NAMES.affairs;
    const seen = new Set<string>();
    const ends = new Set<string>();
    const queue = [a.start];
    for (const id of queue) {
      const step = a.steps[id];
      const at = `list[${i}].steps.${id}`;
      if (seen.has(id)) continue;
      seen.add(id);
      if (!step) {
        push(file, at, '없는 단계입니다');
        continue;
      }
      if (step.picks.every((p) => p.give || p.pay))
        push(file, at, '가진 것이 없어도 고를 수 있는 것이 하나는 있어야 합니다');
      step.picks.forEach((p, j) => {
        if (p.give) checkItemRef(p.give.item, file, `${at}.picks[${j}].give`);
        if (!!p.to === !!p.end) push(file, `${at}.picks[${j}]`, 'to와 end 가운데 하나만 적습니다');
        if (!!p.board !== !!p.skin) push(file, `${at}.picks[${j}]`, 'board와 skin은 함께 적습니다');
        if (p.to) queue.push(p.to);
        if (p.end) ends.add(p.end);
      });
    }
    for (const id of Object.keys(a.steps))
      if (!seen.has(id)) push(file, `list[${i}].steps.${id}`, '닿을 수 없는 단계입니다');
    for (const id of new Set([...ends, ...Object.keys(a.ends)]))
      if (!a.ends[id] || !ends.has(id))
        push(file, `list[${i}].ends.${id}`, '끝과 고르기가 맞지 않습니다');
    for (const [id, end] of Object.entries(a.ends))
      if (end.item) checkItemRef(end.item.item, file, `list[${i}].ends.${id}.item`);
  });

  // trade: 짝과 사람과 자리가 있는지
  {
    const file = FILE_NAMES.trade;
    const { grand, backing, house } = trade;
    [...grand.pairs, ...grand.clashes].flat().forEach((id) => {
      if (!grand.merchants.some((m) => m.id === id))
        push(file, 'grand', `없는 장사꾼입니다: ${id}`);
    });
    const duos = [...grand.pairs, ...grand.clashes].map((p) => [...p].sort().join('+'));
    if (new Set(duos).size !== duos.length) push(file, 'grand', '겹치는 짝이 있습니다');
    for (const b of backing) {
      if (!neighbors.people.some((n) => n.id === b.neighbor))
        push(file, 'backing', `없는 이웃입니다: ${b.neighbor}`);
      if (!maps.maps.some((m) => m.places.some((p) => p.id === b.place)))
        push(file, 'backing', `없는 장소입니다: ${b.place}`);
    }
    for (const b of house.branches)
      if (!regions.some((r) => r.id === b.region))
        push(file, 'house.branches', `없는 지역입니다: ${b.region}`);
  }

  // grove: 나는 물건과 철이 있는지
  {
    const file = FILE_NAMES.grove;
    const { trees, animals, flowers } = grove;
    for (const [path, id] of [
      ...trees.map((x) => ['trees', x.item] as const),
      ...animals.flatMap((x) =>
        [x.item, ...(x.treasure ? [x.treasure] : [])].map((i) => ['animals', i] as const),
      ),
      ...flowers.map((x) => ['flowers', x.item] as const),
    ])
      if (!items.some((i) => i.id === id)) push(file, path, `없는 물건입니다: ${id}`);
    for (const { season } of [...trees, ...flowers])
      if (season && !game.calendar.seasons.some((s) => s.id === season))
        push(file, 'season', `없는 철입니다: ${season}`);
  }

  // feud: 철마다 하나씩, 날짜가 철 안에 있고 겨루기와 경매가 겹치지 않는지, 비싸지는 차례인지
  {
    const file = FILE_NAMES.feud;
    const { war, auction } = feud;
    const { seasonLength, seasons } = game.calendar;
    if (!neighbors.people.some((n) => n.id === feud.who))
      push(file, 'who', `없는 이웃입니다: ${feud.who}`);
    if (seasons.some((s, i) => war.seasons[i]?.season !== s.id))
      push(file, 'war.seasons', '철마다 하나씩 차례대로 있어야 합니다');
    const last = war.firstDay + war.days - 1;
    if (last > seasonLength || war.toWin > war.days) push(file, 'war', '날짜가 맞지 않습니다');
    for (const d of auction.days)
      if (d > seasonLength || (d >= war.firstDay && d <= last))
        push(file, 'auction.days', `쓸 수 없는 날입니다: ${d}`);
    const prices = auction.pool.map((id) => items.find((i) => i.id === id)?.basePrice ?? 0);
    prices.forEach((p, i) => {
      if (p === 0) push(file, 'auction.pool', `없는 물건입니다: ${auction.pool[i]}`);
      if (i > 0 && p < prices[i - 1]!)
        push(file, 'auction.pool', `값의 차례가 아닙니다: ${auction.pool[i]}`);
    });
  }

  // tavern: 음식마다 결이 있고, 부탁마다 낼 수 있는 음식이 둘은 있는지(비법을 몰라도 하나)
  {
    const file = FILE_NAMES.tavern;
    const tags = new Set(tavern.tags.map((t) => t.id));
    const plain = new Set(cooking.dishes.map((d) => d.item));
    for (const d of [...cooking.dishes, ...cooking.secrets, cooking.sky.dish])
      if (!tavern.traits[d.item]) push(file, 'traits', `결이 없는 음식입니다: ${d.item}`);
    for (const [id, list] of Object.entries(tavern.traits))
      for (const t of list) if (!tags.has(t)) push(file, `traits.${id}`, `없는 결입니다: ${t}`);
    if (!neighbors.people.some((n) => n.id === tavern.host))
      push(file, 'host', `없는 이웃입니다: ${tavern.host}`);
    if (!fame.fields.some((f) => f.id === tavern.field))
      push(file, 'field', `없는 것을 가리킵니다: ${tavern.field}`);
    indexById(tavern.patrons, file, (i) => `patrons[${i}].id`, issues);
    const needs = tavern.patrons.flatMap((p) => p.needs);
    if (new Set(needs.map((n) => n.id)).size !== needs.length)
      push(file, 'patrons', '부탁 ID가 겹칩니다');
    for (const n of needs) {
      const fits = Object.entries(tavern.traits)
        .filter(([, l]) => n.want.every((t) => l.includes(t)) && !(n.no && l.includes(n.no)))
        .map(([id]) => id);
      if (fits.length < 2 || !fits.some((id) => plain.has(id)))
        push(file, n.id, '맞는 음식이 모자랍니다');
    }
  }

  // wanderers: 분야·능력치가 있는지, 첫 두 칼이 겹치는 초식이 없는지(수첩으로 짚을 수 있어야 한다)
  {
    const file = FILE_NAMES.wanderers;
    if (!fame.fields.some((f) => f.id === wanderers.field))
      push(file, 'field', `없는 것을 가리킵니다: ${wanderers.field}`);
    wanderers.spots.forEach((s, i) => {
      if (!fields.fields.some((f) => f.id === s.field))
        push(file, `spots[${i}].field`, `없는 것을 가리킵니다: ${s.field}`);
    });
    indexById(wanderers.people, file, (i) => `people[${i}].id`, issues);
    wanderers.people.forEach((w, i) => {
      checkEffects(w.art.effects, file, `people[${i}].art.effects`);
      const heads = w.forms.map((f) => f.lines.slice(0, 2).join(''));
      if (new Set(heads).size < heads.length)
        push(file, `people[${i}].forms`, '첫 두 칼이 같은 초식이 있습니다');
    });
  }

  // ring: 가리키는 펫·속성·재주·물건, 고수마다 다른 재주
  {
    const file = FILE_NAMES.ring;
    const attrs = pets.attrs.map((a) => a.id);
    const check = (ok: boolean, path: string, id: string) => {
      if (!ok) push(file, path, `없는 것을 가리킵니다: ${id}`);
    };
    for (const id of ring.rules.cycle) check(attrs.includes(id), 'rules.cycle', id);
    ring.masters.forEach((m, i) => {
      check(
        pets.skills.list.some((s) => s.id === m.skill && s.group === 'master'),
        `masters[${i}].skill`,
        m.skill,
      );
      if (m.gift) check(!!itemById[m.gift.item], `masters[${i}].gift`, m.gift.item);
      for (const p of m.pets) {
        check(
          pets.pets.some((x) => x.id === p.pet),
          `masters[${i}].pets`,
          p.pet,
        );
        check(attrs.includes(p.attr), `masters[${i}].pets`, p.attr);
      }
      for (const h of m.habits) {
        if ((h.way === 'loop') !== !!h.loop)
          push(file, `masters[${i}]`, 'loop에는 차례가 있어야 합니다');
        if (h.sign > 0 !== (h.lie === 'sign' || h.lie === 'calm') || (h.sign > 0 && !m.cue))
          push(file, `masters[${i}]`, '신호(sign·cue)와 거짓말의 버릇이 맞지 않습니다');
      }
    });
    indexById(ring.masters, file, (i) => `masters[${i}].id`, issues);
    indexById(
      ring.masters.map((m) => ({ id: m.skill })),
      file,
      () => 'masters.skill',
      issues,
    );
  }

  // fame: 노가다와 물건 분류는 한 분야에만, 단은 점수가 커지는 차례
  const fameById = indexById(fame.fields, FILE_NAMES.fame, (i) => `fields[${i}].id`, issues);
  const fameBy = (keys: (f: FameField) => readonly string[]) =>
    Object.fromEntries(fame.fields.flatMap((f) => keys(f).map((k) => [k, f])));
  {
    const file = FILE_NAMES.fame;
    const once = (list: string[], path: string) => {
      if (new Set(list).size !== list.length) push(file, path, '두 분야에 함께 적혀 있습니다');
    };
    once(
      fame.fields.flatMap((f) => f.jobs),
      'fields.jobs',
    );
    once(
      fame.fields.flatMap((f) => f.categories),
      'fields.categories',
    );
    fame.fields.forEach((f, i) => {
      for (const job of f.jobs)
        if (!jobById[job]) push(file, `fields[${i}].jobs`, `없는 노가다입니다: ${job}`);
      for (const c of f.categories)
        if (!items.some((it) => it.category === c))
          push(file, `fields[${i}].categories`, `물건이 없는 분류입니다: ${c}`);
    });
    if (fame.tiers.some((t, i) => i > 0 && t.min <= fame.tiers[i - 1]!.min))
      push(file, 'tiers', '점수가 커지는 차례로 적어야 합니다');
  }

  // jobs/explore: 먹을 것, 방이 가리키는 적과 물건, 갈림길이 가리키는 방
  checkCondition(explore.unlock, FILE_NAMES.explore, 'unlock');
  checkItemRef(explore.params.bombItem, FILE_NAMES.explore, 'params.bombItem');
  explore.foods.forEach((f, i) => checkItemRef(f.item, FILE_NAMES.explore, `foods[${i}].item`));
  explore.sites.forEach((site, i) => {
    const at = `sites[${i}]`;
    const foeRef = (id: string, path: string) => {
      if (!combat.enemies.some((e) => e.id === id))
        push(FILE_NAMES.explore, path, `없는 적입니다: ${id}`);
    };
    const lootRef = (loot: readonly { item: string; qty: [number, number] }[], path: string) =>
      loot.forEach((l, j) => {
        checkItemRef(l.item, FILE_NAMES.explore, `${path}[${j}].item`);
        if (l.qty[0] > l.qty[1])
          push(FILE_NAMES.explore, `${path}[${j}].qty`, '구간의 최소가 최대보다 큽니다');
      });
    checkCondition(site.unlock, FILE_NAMES.explore, `${at}.unlock`);
    if (!regionById[site.region]?.jobs.includes(explore.id))
      push(FILE_NAMES.explore, `${at}.region`, `지역 ${site.region}에서 탐험을 할 수 없습니다`);
    checkItemRef(site.rare, FILE_NAMES.explore, `${at}.rare`);
    indexById(site.rooms, FILE_NAMES.explore, (j) => `${at}.rooms[${j}].id`, issues);
    site.rooms.forEach((room, j) => {
      if (room.kind === 'fight') {
        foeRef(room.foe, `${at}.rooms[${j}].foe`);
        const like = site.rooms.find((r) => r.id === room.odd);
        if (room.odd && (like?.kind !== 'fight' || like.odd))
          push(FILE_NAMES.explore, `${at}.rooms[${j}].odd`, `보통 싸움터가 아닙니다: ${room.odd}`);
      }
      lootRef(room.loot, `${at}.rooms[${j}].loot`);
    });
    foeRef(site.boss.foe, `${at}.boss.foe`);
    lootRef(site.boss.loot, `${at}.boss.loot`);
    checkEffects(site.reward.effects, FILE_NAMES.explore, `${at}.reward.effects`);
    const { legend } = site.reward;
    if (legend && !legends.legends.some((l) => l.id === legend))
      push(FILE_NAMES.explore, `${at}.reward.legend`, `없는 전설입니다: ${legend}`);
  });

  // regions
  regions.forEach((region, i) => {
    checkCondition(region.unlock, FILE_NAMES.regions, `[${i}].unlock`);
    region.jobs.forEach((job, j) => {
      if (!jobById[job])
        push(FILE_NAMES.regions, `[${i}].jobs[${j}]`, `없는 노가다를 참조합니다: ${job}`);
    });
    for (const key of Object.keys(region.priceMultipliers)) {
      if (!market.categories[key])
        push(FILE_NAMES.regions, `[${i}].priceMultipliers.${key}`, `없는 시장 분류입니다: ${key}`);
    }
    region.specialties.forEach((key, j) => {
      if (!market.categories[key])
        push(FILE_NAMES.regions, `[${i}].specialties[${j}]`, `없는 시장 분류입니다: ${key}`);
    });
    region.travel.forEach((t, j) => {
      if (!regionById[t.to])
        push(FILE_NAMES.regions, `[${i}].travel[${j}].to`, `없는 지역입니다: ${t.to}`);
      if (t.to === region.id)
        push(FILE_NAMES.regions, `[${i}].travel[${j}].to`, '자기 자신으로는 이동할 수 없습니다');
      if (regionById[t.to] && !regionById[t.to]!.travel.some((back) => back.to === region.id))
        push(FILE_NAMES.regions, `[${i}].travel[${j}].to`, '돌아오는 길이 없습니다');
    });
  });

  // jobs/fishing
  checkCondition(fishing.unlock, FILE_NAMES.fishing, 'unlock');
  const fishingSlot = slotById[fishing.toolSlot];
  if (!fishingSlot) push(FILE_NAMES.fishing, 'toolSlot', `없는 슬롯입니다: ${fishing.toolSlot}`);
  else if (fishingSlot.job !== fishing.id)
    push(
      FILE_NAMES.fishing,
      'toolSlot',
      `슬롯 ${fishing.toolSlot}은 다른 노가다(${fishingSlot.job})의 것입니다`,
    );
  fishing.zones.forEach((zone, i) => {
    const path = `zones[${i}]`;
    checkCondition(zone.unlock, FILE_NAMES.fishing, `${path}.unlock`);
    const region = regionById[zone.region];
    if (!region) push(FILE_NAMES.fishing, `${path}.region`, `없는 지역입니다: ${zone.region}`);
    else if (!region.jobs.includes(fishing.id))
      push(
        FILE_NAMES.fishing,
        `${path}.region`,
        `지역 ${zone.region}의 jobs에 ${fishing.id}가 없습니다`,
      );
    const seen = new Set<string>();
    let near = 0;
    let far = 0;
    zone.catches.forEach((c, j) => {
      checkItemRef(c.item, FILE_NAMES.fishing, `${path}.catches[${j}].item`);
      if (seen.has(c.item))
        push(
          FILE_NAMES.fishing,
          `${path}.catches[${j}].item`,
          `같은 구역에 같은 물건이 두 번 있습니다: ${c.item}`,
        );
      seen.add(c.item);
      near += c.weightNear;
      far += c.weightFar;
    });
    if (near <= 0 || far <= 0)
      push(
        FILE_NAMES.fishing,
        `${path}.catches`,
        'weightNear·weightFar 합이 각각 0보다 커야 합니다',
      );
  });

  const baitSeen = new Set<string>();
  fishing.lords.forEach((lord, i) => {
    const path = `lords[${i}]`;
    if (!fishing.zones.some((z) => z.id === lord.zone))
      push(FILE_NAMES.fishing, `${path}.zone`, `없는 낚시 구역입니다: ${lord.zone}`);
    if (!fishing.baits.some((b) => b.item === lord.bait))
      push(FILE_NAMES.fishing, `${path}.bait`, `미끼가 아닙니다: ${lord.bait}`);
    for (const sky of lord.skies) {
      const kind = world.weather.kinds.find((w) => w.id === sky);
      if (!kind || kind.closes?.includes(fishing.id))
        push(FILE_NAMES.fishing, `${path}.skies`, `낚시할 수 있는 날씨가 아닙니다: ${sky}`);
    }
    checkItemRef(lord.gift.item, FILE_NAMES.fishing, `${path}.gift.item`);
    checkEffects(lord.power, FILE_NAMES.fishing, `${path}.power`);
  });
  fishing.baits.forEach((bait, i) => {
    const path = `baits[${i}]`;
    checkItemRef(bait.item, FILE_NAMES.fishing, `${path}.item`);
    if (baitSeen.has(bait.item))
      push(FILE_NAMES.fishing, `${path}.item`, `같은 미끼가 두 번 있습니다: ${bait.item}`);
    baitSeen.add(bait.item);
    if (!bait.keep && supplyByItem[bait.item]?.job !== fishing.id)
      push(
        FILE_NAMES.fishing,
        `${path}.item`,
        `낚시용 소모품(tools.json supplies, job ${fishing.id})이 아닙니다: ${bait.item}`,
      );
    bait.catches.forEach((c, j) => {
      const p = `${path}.catches[${j}]`;
      if ('item' in c) checkItemRef(c.item, FILE_NAMES.fishing, `${p}.item`);
      else if ('category' in c && !market.categories[c.category])
        push(FILE_NAMES.fishing, `${p}.category`, `없는 시장 분류입니다: ${c.category}`);
    });
  });
  toolsFile.supplies.forEach((supply, i) => {
    if (supply.job === fishing.id && !baitSeen.has(supply.item))
      push(
        FILE_NAMES.tools,
        `supplies[${i}].item`,
        `낚시 소모품인데 jobs/fishing.json baits에 없습니다: ${supply.item}`,
      );
  });

  // market.buy
  checkCondition(market.buy.unlock, FILE_NAMES.market, 'buy.unlock');
  if (market.newsletter.interval > market.historyDays)
    push(
      FILE_NAMES.market,
      'newsletter.interval',
      '소식지 간격은 시세 기록 날 수(historyDays)를 넘을 수 없습니다',
    );
  market.buy.categories.forEach((c, i) => {
    if (!market.categories[c])
      push(FILE_NAMES.market, `buy.categories[${i}]`, `없는 시장 분류입니다: ${c}`);
  });

  // jobs/mining
  checkCondition(mining.unlock, FILE_NAMES.mining, 'unlock');
  if (mining.toolSlot) {
    const slot = slotById[mining.toolSlot];
    if (!slot) push(FILE_NAMES.mining, 'toolSlot', `없는 슬롯입니다: ${mining.toolSlot}`);
    else if (slot.job !== mining.id)
      push(
        FILE_NAMES.mining,
        'toolSlot',
        `슬롯 ${mining.toolSlot}은 다른 노가다(${slot.job})의 것입니다`,
      );
  }
  if (mining.params.startRevealed >= mining.params.size * mining.params.size)
    push(FILE_NAMES.mining, 'params.startRevealed', '미리 판 칸이 판 전체보다 많을 수 없습니다');
  checkItemRef(mining.params.blastItem, FILE_NAMES.mining, 'params.blastItem');
  checkItemRef(mining.params.propItem, FILE_NAMES.mining, 'params.propItem');
  mining.layers.forEach((layer, i) => {
    const path = `layers[${i}]`;
    checkCondition(layer.unlock, FILE_NAMES.mining, `${path}.unlock`);
    const region = regionById[layer.region];
    if (!region) push(FILE_NAMES.mining, `${path}.region`, `없는 지역입니다: ${layer.region}`);
    else if (!region.jobs.includes(mining.id))
      push(
        FILE_NAMES.mining,
        `${path}.region`,
        `지역 ${layer.region}의 jobs에 ${mining.id}가 없습니다`,
      );
    const size = layer.size ?? mining.params.size;
    const cells = size * size;
    if (layer.oreCount[1] + layer.crackCount[1] + mining.params.startRevealed > cells)
      push(
        FILE_NAMES.mining,
        `${path}.oreCount`,
        '광석·금 간 칸·미리 판 칸이 판에 다 들어가지 않습니다',
      );
    const seen = new Set<string>();
    layer.ores.forEach((o, j) => {
      checkItemRef(o.item, FILE_NAMES.mining, `${path}.ores[${j}].item`);
      const item = itemById[o.item];
      if (item?.perish !== undefined)
        push(
          FILE_NAMES.mining,
          `${path}.ores[${j}].item`,
          `광맥에서 나오는 물건은 상하지 않아야 합니다: ${o.item}`,
        );
      if (seen.has(o.item))
        push(
          FILE_NAMES.mining,
          `${path}.ores[${j}].item`,
          `같은 층에 같은 물건이 두 번 있습니다: ${o.item}`,
        );
      seen.add(o.item);
    });
  });

  // jobs/dive
  checkCondition(dive.unlock, FILE_NAMES.dive, 'unlock');
  if (slotById[dive.toolSlot]?.job !== dive.id)
    push(FILE_NAMES.dive, 'toolSlot', `물질 도구의 슬롯이 아닙니다: ${dive.toolSlot}`);
  dive.sites.forEach((site, i) => {
    const path = `sites[${i}]`;
    checkCondition(site.unlock, FILE_NAMES.dive, `${path}.unlock`);
    if (!regionById[site.region]?.jobs.includes(dive.id))
      push(FILE_NAMES.dive, `${path}.region`, `${dive.id}를 하는 지역이 아닙니다: ${site.region}`);
    for (let row = 1; row < dive.params.rows; row++) {
      const n = site.bands.filter((b) => row >= b.depth[0] && row <= b.depth[1]).length;
      if (n !== 1)
        push(
          FILE_NAMES.dive,
          `${path}.bands`,
          `깊이 ${row}에 맞는 구간이 ${n}개입니다(1개여야 함)`,
        );
    }
    site.bands.forEach((b, j) => {
      const sum = Object.values(b.chance).reduce((n, x) => n + x, 0);
      if (sum > 1)
        push(FILE_NAMES.dive, `${path}.bands[${j}].chance`, `확률의 합이 1보다 큽니다: ${sum}`);
      for (const key of ['items', 'piles'] as const)
        b[key].forEach((e, k) =>
          checkItemRef(e.item, FILE_NAMES.dive, `${path}.bands[${j}].${key}[${k}].item`),
        );
    });
  });

  // jobs/carry
  checkCondition(carry.unlock, FILE_NAMES.carry, 'unlock');
  if (carry.toolSlot) {
    const slot = slotById[carry.toolSlot];
    if (!slot) push(FILE_NAMES.carry, 'toolSlot', `없는 슬롯입니다: ${carry.toolSlot}`);
    else if (slot.job !== carry.id)
      push(
        FILE_NAMES.carry,
        'toolSlot',
        `슬롯 ${carry.toolSlot}은 다른 노가다(${slot.job})의 것입니다`,
      );
  }
  if (carry.params.dropLean >= Math.PI / 2)
    push(FILE_NAMES.carry, 'params.dropLean', '떨어지는 기울기는 90도(π/2)보다 작아야 합니다');
  carry.errands.forEach((errand, i) => {
    const path = `errands[${i}]`;
    checkCondition(errand.unlock, FILE_NAMES.carry, `${path}.unlock`);
    const region = regionById[errand.region];
    if (!region) push(FILE_NAMES.carry, `${path}.region`, `없는 지역입니다: ${errand.region}`);
    else if (!region.jobs.includes(carry.id))
      push(
        FILE_NAMES.carry,
        `${path}.region`,
        `지역 ${errand.region}의 jobs에 ${carry.id}가 없습니다`,
      );
  });

  // jobs/farmcare
  checkCondition(farmcare.unlock, FILE_NAMES.farmcare, 'unlock');
  if (farmcare.toolSlot) {
    const slot = slotById[farmcare.toolSlot];
    if (!slot) push(FILE_NAMES.farmcare, 'toolSlot', `없는 슬롯입니다: ${farmcare.toolSlot}`);
    else if (slot.job !== farmcare.id)
      push(
        FILE_NAMES.farmcare,
        'toolSlot',
        `슬롯 ${farmcare.toolSlot}은 다른 노가다(${slot.job})의 것입니다`,
      );
  }
  {
    const p = farmcare.params;
    const cells = p.size * p.size;
    for (const key of ['dry', 'weeds', 'bugs'] as const) {
      if (p[key][0] > p[key][1])
        push(FILE_NAMES.farmcare, `params.${key}`, '구간의 최소가 최대보다 큽니다');
    }
    if (p.dry[1] + p.weeds[1] + p.bugs[1] > cells)
      push(FILE_NAMES.farmcare, 'params', `처음 놓이는 일거리가 밭 칸 수(${cells})보다 많습니다`);
    if (p.dry[0] + p.weeds[0] + p.bugs[0] === 0)
      push(FILE_NAMES.farmcare, 'params', '처음 놓이는 일거리가 하나도 없을 수 있습니다');
  }
  farmcare.fields.forEach((field, i) => {
    const path = `fields[${i}]`;
    checkCondition(field.unlock, FILE_NAMES.farmcare, `${path}.unlock`);
    const region = regionById[field.region];
    if (!region) push(FILE_NAMES.farmcare, `${path}.region`, `없는 지역입니다: ${field.region}`);
    else if (!region.jobs.includes(farmcare.id))
      push(
        FILE_NAMES.farmcare,
        `${path}.region`,
        `지역 ${field.region}의 jobs에 ${farmcare.id}가 없습니다`,
      );
  });

  // jobs/workshop
  checkCondition(workshop.unlock, FILE_NAMES.workshop, 'unlock');
  const facilitySlots = new Set<string>();
  workshop.facilities.forEach((f, i) => {
    const path = `facilities[${i}]`;
    const slot = slotById[f.slot];
    if (!slot) push(FILE_NAMES.workshop, `${path}.slot`, `없는 슬롯입니다: ${f.slot}`);
    else if (slot.job !== workshop.id)
      push(FILE_NAMES.workshop, `${path}.slot`, `슬롯 ${f.slot}의 job이 ${workshop.id}가 아닙니다`);
    if (facilitySlots.has(f.slot))
      push(FILE_NAMES.workshop, `${path}.slot`, `같은 설비가 두 번 있습니다: ${f.slot}`);
    facilitySlots.add(f.slot);
    if (!statById[f.batchStat])
      push(FILE_NAMES.workshop, `${path}.batchStat`, `없는 능력치입니다: ${f.batchStat}`);
    if (f.mulStat && !statById[f.mulStat])
      push(FILE_NAMES.workshop, `${path}.mulStat`, `없는 능력치입니다: ${f.mulStat}`);
    if (f.bands.length !== workshop.params.turns)
      push(
        FILE_NAMES.workshop,
        `${path}.bands`,
        `차례 수(${workshop.params.turns})만큼 있어야 합니다`,
      );
    if (f.bands.some((b) => b > workshop.params.gaugeMax))
      push(FILE_NAMES.workshop, `${path}.bands`, '목표가 눈금 최댓값보다 큽니다');
    if (f.drift[0] > f.drift[1])
      push(FILE_NAMES.workshop, `${path}.drift`, '구간의 최소가 최대보다 큽니다');
  });
  {
    const p = workshop.params;
    if (p.start[0] > p.start[1] || p.start[1] > p.gaugeMax)
      push(FILE_NAMES.workshop, 'params.start', '처음 눈금 구간이 잘못되었습니다');
    if (p.qualityThresholds.some((t, i) => i > 0 && t <= p.qualityThresholds[i - 1]!))
      push(FILE_NAMES.workshop, 'params.qualityThresholds', '오름차순이어야 합니다');
    if (p.qualityThresholds.length >= market.quality.length)
      push(
        FILE_NAMES.workshop,
        'params.qualityThresholds',
        `품질 단계(market.json quality ${market.quality.length}개)보다 적어야 합니다`,
      );
  }
  workshop.recipes.forEach((recipe, i) => {
    const path = `recipes[${i}]`;
    checkCondition(recipe.unlock, FILE_NAMES.workshop, `${path}.unlock`);
    if (!facilitySlots.has(recipe.facility))
      push(FILE_NAMES.workshop, `${path}.facility`, `공방 설비가 아닙니다: ${recipe.facility}`);
    const region = regionById[recipe.region];
    if (!region) push(FILE_NAMES.workshop, `${path}.region`, `없는 지역입니다: ${recipe.region}`);
    else if (!region.jobs.includes(workshop.id))
      push(
        FILE_NAMES.workshop,
        `${path}.region`,
        `지역 ${recipe.region}의 jobs에 ${workshop.id}가 없습니다`,
      );
    const seen = new Set<string>();
    recipe.inputs.forEach((input, j) => {
      if (!itemById[input.item])
        push(FILE_NAMES.workshop, `${path}.inputs[${j}].item`, `없는 물건입니다: ${input.item}`);
      if (seen.has(input.item))
        push(
          FILE_NAMES.workshop,
          `${path}.inputs[${j}].item`,
          `재료가 두 번 있습니다: ${input.item}`,
        );
      seen.add(input.item);
    });
    if (!itemById[recipe.output.item])
      push(FILE_NAMES.workshop, `${path}.output.item`, `없는 물건입니다: ${recipe.output.item}`);
    if (seen.has(recipe.output.item))
      push(FILE_NAMES.workshop, `${path}.output.item`, '제품이 재료와 같습니다');
  });

  // jobs/haggle
  checkCondition(haggle.unlock, FILE_NAMES.haggle, 'unlock');
  if (haggle.toolSlot) {
    const slot = slotById[haggle.toolSlot];
    if (!slot) push(FILE_NAMES.haggle, 'toolSlot', `없는 슬롯입니다: ${haggle.toolSlot}`);
    else if (slot.job !== haggle.id)
      push(
        FILE_NAMES.haggle,
        'toolSlot',
        `슬롯 ${haggle.toolSlot}은 다른 노가다(${slot.job})의 것입니다`,
      );
  }
  {
    const hp = haggle.params;
    if (hp.priceMin >= hp.priceMax)
      push(FILE_NAMES.haggle, 'params.priceMin', '값 고르기 최소 배율은 최대보다 작아야 합니다');
    if (hp.startPrice < hp.priceMin || hp.startPrice > hp.priceMax)
      push(FILE_NAMES.haggle, 'params.startPrice', '처음 값은 값 고르기 범위 안이어야 합니다');
    if (hp.bands[0] <= 1 || hp.bands[1] <= hp.bands[0])
      push(FILE_NAMES.haggle, 'params.bands', '반응 구간은 1 < [0] < [1] 이어야 합니다');
  }
  haggle.stalls.forEach((stall, i) => {
    const path = `stalls[${i}]`;
    checkCondition(stall.unlock, FILE_NAMES.haggle, `${path}.unlock`);
    if (stall.shop !== undefined) {
      const spot = shop.spots.find((s) => s.id === stall.shop);
      if (!spot) push(FILE_NAMES.haggle, `${path}.shop`, `없는 가게 자리입니다: ${stall.shop}`);
      else if (spot.region !== stall.region)
        push(FILE_NAMES.haggle, `${path}.shop`, '가게 자리와 흥정 자리의 지역이 다릅니다');
    }
    const region = regionById[stall.region];
    if (!region) push(FILE_NAMES.haggle, `${path}.region`, `없는 지역입니다: ${stall.region}`);
    else if (!region.jobs.includes(haggle.id))
      push(
        FILE_NAMES.haggle,
        `${path}.region`,
        `지역 ${stall.region}의 jobs에 ${haggle.id}가 없습니다`,
      );
  });
  const categoryIds = new Set(Object.keys(market.categories));
  haggle.customers.forEach((c, i) => {
    const path = `customers[${i}]`;
    if (c.walkAway <= 1)
      push(FILE_NAMES.haggle, `${path}.walkAway`, '떠나는 배율은 1보다 커야 합니다');
    for (const category of Object.keys(c.prefers)) {
      if (!categoryIds.has(category))
        push(FILE_NAMES.haggle, `${path}.prefers`, `없는 시장 분류입니다: ${category}`);
    }
    if (Object.keys(c.prefers).length > 0 && Object.values(c.prefers).every((w) => w === 0))
      push(FILE_NAMES.haggle, `${path}.prefers`, '아무것도 보지 않는 손님입니다');
  });

  // world
  if (!weatherById[world.calm.weather])
    push(FILE_NAMES.world, 'calm.weather', `없는 날씨입니다: ${world.calm.weather}`);
  world.weather.kinds.forEach((w, i) => {
    checkEffects(w.effects, FILE_NAMES.world, `weather.kinds[${i}].effects`);
    (w.closes ?? []).forEach((jobId, j) => {
      if (!jobById[jobId])
        push(FILE_NAMES.world, `weather.kinds[${i}].closes[${j}]`, `없는 노가다입니다: ${jobId}`);
    });
  });
  const worldCategories = new Set(Object.keys(market.categories));
  world.weather.kinds.forEach((w, i) => {
    const path = `weather.kinds[${i}]`;
    (w.prices ?? []).forEach((p) => {
      if ('item' in p ? !itemById[p.item] : !worldCategories.has(p.category))
        push(FILE_NAMES.world, `${path}.prices`, '없는 물건이나 시장 분류입니다');
    });
    (w.ages ?? []).forEach((a) => {
      if (!worldCategories.has(a.category))
        push(FILE_NAMES.world, `${path}.ages`, `없는 시장 분류입니다: ${a.category}`);
    });
  });
  const { seasonLength } = game.calendar;
  for (const season of game.calendar.seasons) {
    const path = `weather.cards.${season.id}`;
    const cards = world.weather.cards[season.id];
    if (!cards) {
      push(FILE_NAMES.world, 'weather.cards', `계절 ${season.id}의 날씨 카드가 없습니다`);
      continue;
    }
    for (const id of Object.keys(cards)) {
      if (!weatherById[id]) push(FILE_NAMES.world, path, `없는 날씨입니다: ${id}`);
    }
    const total = Object.values(cards).reduce((a, b) => a + b, 0);
    if (total !== seasonLength)
      push(FILE_NAMES.world, path, `카드가 ${total}장입니다(한 철은 ${seasonLength}일)`);
  }
  for (const id of Object.keys(world.weather.cards)) {
    if (!game.calendar.seasons.some((s) => s.id === id))
      push(FILE_NAMES.world, 'weather.cards', `없는 계절입니다: ${id}`);
  }
  const firstCards = world.weather.cards[game.calendar.seasons[0]!.id] ?? {};
  if ((firstCards[world.calm.weather] ?? 0) < world.calm.days)
    push(FILE_NAMES.world, 'calm.days', '첫 철의 카드에 처음 며칠의 날씨가 모자랍니다');
  const { moon } = world;
  if (moon.full > moon.period || moon.new > moon.period || moon.full === moon.new)
    push(FILE_NAMES.world, 'moon', '보름과 그믐은 한 바퀴 안의 서로 다른 날이어야 합니다');
  game.calendar.seasons.forEach((season, i) => {
    season.prices.forEach((p, j) => {
      const path = `calendar.seasons[${i}].prices[${j}]`;
      if ('item' in p) {
        if (!itemById[p.item]) push(FILE_NAMES.game, path, `없는 물건입니다: ${p.item}`);
      } else if (!worldCategories.has(p.category)) {
        push(FILE_NAMES.game, path, `없는 시장 분류입니다: ${p.category}`);
      }
    });
    season.catches.forEach((c, j) => {
      const path = `calendar.seasons[${i}].catches[${j}]`;
      if (!itemById[c.item]) push(FILE_NAMES.game, path, `없는 물건입니다: ${c.item}`);
    });
  });
  world.events.kinds.forEach((ev, i) => {
    ev.prices.forEach((p, j) => {
      const path = `events.kinds[${i}].prices[${j}]`;
      if ('item' in p) {
        if (!itemById[p.item]) push(FILE_NAMES.world, path, `없는 물건입니다: ${p.item}`);
      } else if (!worldCategories.has(p.category)) {
        push(FILE_NAMES.world, path, `없는 시장 분류입니다: ${p.category}`);
      }
    });
  });
  {
    const sources = world.rumors.sources;
    if (sources.every((s) => s.trueWeight <= 0))
      push(FILE_NAMES.world, 'rumors.sources', '진짜 소문을 전하는 출처가 없습니다');
    if (world.rumors.falseChance > 0 && sources.every((s) => s.falseWeight <= 0))
      push(FILE_NAMES.world, 'rumors.sources', '헛소문을 전하는 출처가 없습니다');
  }

  // game
  const { calendar, start } = game;
  if (calendar.dayEndHour <= calendar.dayStartHour)
    push(FILE_NAMES.game, 'calendar.dayEndHour', '하루 끝 시각은 시작 시각보다 늦어야 합니다');
  const firstGrade = sortedGrades[0];
  if (!gradeById[start.gradeId])
    push(FILE_NAMES.game, 'start.gradeId', `없는 등급입니다: ${start.gradeId}`);
  else if (firstGrade && start.gradeId !== firstGrade.id)
    push(FILE_NAMES.game, 'start.gradeId', `시작 등급은 첫 등급(${firstGrade.id})이어야 합니다`);
  if (!regionById[start.regionId])
    push(FILE_NAMES.game, 'start.regionId', `없는 지역입니다: ${start.regionId}`);
  const startSlots = new Set<string>();
  start.tools.forEach((id, i) => {
    const tool = toolById[id];
    if (!tool) {
      push(FILE_NAMES.game, `start.tools[${i}]`, `없는 도구입니다: ${id}`);
      return;
    }
    if (tool.deprecated)
      push(FILE_NAMES.game, `start.tools[${i}]`, `더 이상 쓰지 않는(deprecated) 도구입니다: ${id}`);
    if (startSlots.has(tool.slot))
      push(
        FILE_NAMES.game,
        `start.tools[${i}]`,
        `같은 슬롯(${tool.slot})의 도구를 두 개 줄 수 없습니다`,
      );
    startSlots.add(tool.slot);
  });

  if (issues.length > 0) return { ok: false, issues };

  return {
    ok: true,
    data: {
      game,
      items,
      itemById,
      regions,
      regionById,
      grades: sortedGrades,
      gradeById,
      slots: toolsFile.slots,
      slotById,
      outfits: toolsFile.outfits,
      tools: toolsFile.tools,
      toolById,
      supplies: toolsFile.supplies,
      supplyByItem,
      stats,
      statById,
      market,
      bank,
      world,
      weatherById,
      eventById,
      jobs: { fishing, mining, carry, haggle, farmcare, workshop, explore, dive },
      trailById,
      reefById,
      recipeById,
      jobList,
      jobById,
      zoneById,
      layerById,
      errandById,
      stallById,
      termProductById,
      customerTypeById,
      quests,
      questTemplateById,
      questClientById,
      reputation,
      mastery,
      masteryLevelsByJob,
      farm,
      cropById,
      shop,
      spotById,
      workers,
      combat,
      gear,
      pets,
      petById,
      enemyById,
      maps,
      mapByRegion: Object.fromEntries(maps.maps.map((m) => [m.region, m])),
      mapById: Object.fromEntries([
        ...maps.maps.map((m) => [m.region, m] as const),
        ...fields.fields.map((f) => [f.id, fieldMap(f)] as const),
      ]),
      fields,
      fieldById,
      fieldsBySite: Object.fromEntries(
        explore.sites
          .map((s) => [s.id, fields.fields.filter((f) => f.site === s.id)] as const)
          .filter(([, list]) => list.length > 0),
      ),
      placeById,
      workSiteById,
      works,
      happenings,
      happeningById,
      neighbors,
      neighborById,
      cooking,
      dishByItem: Object.fromEntries(
        [
          ...cooking.dishes,
          cooking.sky.dish,
          ...cooking.secrets.map((s) => secretDish(cooking, itemById, s)),
          // 내 요리의 빈자리. 지은 것은 core/ownDish의 withOwn이 채운다
          ...cooking.own.items.map((item): DishDef => ({
            item,
            way: cooking.own.tastes[0]!.way,
            needs: {},
            desc: '내가 맛을 섞어 지은 음식입니다.',
            effects: [],
          })),
        ].map((d) => [d.item, d]),
      ),
      rarity,
      level,
      abyss,
      fair,
      inn,
      wanderers,
      watch,
      museum,
      exams,
      cards,
      tavern,
      feud,
      grove,
      trade,
      affairs,
      notes,
      night,
      fete,
      cases,
      ways,
      court,
      ring,
      fame,
      fameById,
      legends,
      legendById,
      fameByJob: fameBy((f) => f.jobs),
      fameByCategory: fameBy((f) => f.categories),
      findsBySite: findsBySite(rarity.finds),
      assetById,
      projectById,
    },
  };
}

export function formatIssues(issues: readonly DataIssue[]): string {
  return issues.map((i) => `- ${i.file} ${i.path}: ${i.message}`).join('\n');
}
