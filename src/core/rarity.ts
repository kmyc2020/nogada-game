/**
 * 등급과 귀한 것 (M8-07a, LOOP §1). 물건·장비·도구·동료·적이 같은 다섯 등급을 쓴다.
 *
 * 노가다 판을 직접 시작하면 레어나 에픽이 숨어 있을 수 있다. 있는지·무엇인지는 (저장 시드·날·시각·자리)와
 * 그때의 운으로 정해져서 다시 불러와도 같다. 판 안에서 직접 찾아 손에 넣어야 내 것이 된다.
 * 에픽은 못 만난 판마다 조금씩 잘 나오고, 손에 넣으면 처음으로 돌아간다.
 */
import type { FindDef, GameData, Rarity } from '../data';
import { onJob } from './gems';
import { isUnlocked, statValue } from './progression';
import { deriveRng } from './rng';
import type { GameState } from './state';
import { STAT } from './statIds';

/** 판에 숨은 귀한 것 */
export interface Find {
  itemId: string;
  grade: Rarity;
  /** 등급 빛깔 */
  color: string;
}

export const rarityOf = (data: GameData, itemId: string): Rarity | null =>
  data.itemById[itemId]?.rarity ?? null;

/** 물건의 등급. 잘 만든 공방 물건과 음식은 품질의 등급이 더 높을 수 있다 */
export function lotRarity(data: GameData, itemId: string, quality = 0): Rarity | null {
  const own = rarityOf(data, itemId);
  const tiers = data.dishByItem[itemId] ? data.cooking.tiers : data.market.quality;
  const made = tiers[quality]?.rarity;
  return made && gradeRank(data, made) > gradeRank(data, own) ? made : own;
}

/** 등급 순서(일반 0 … 초전설 4). 테두리 점 수와 같다 */
export const gradeRank = (data: GameData, grade: Rarity | null): number =>
  grade ? data.rarity.grades.findIndex((g) => g.id === grade) : 0;

/** 전설과 초전설: 크게 알리고, 노가다 판에서 따로 꾸민다 */
export const isGreat = (grade: string | null | undefined): boolean =>
  grade === 'legend' || grade === 'mythic';

export const gradeColor = (data: GameData, grade: Rarity | null): string =>
  data.rarity.grades[gradeRank(data, grade)]!.color;

/** 이 노가다의 귀한 것 운. extra는 미끼처럼 판마다 더하는 운 */
export function luckOf(idle: GameState, data: GameData, jobId: string, extra = 0): number {
  const state = onJob(idle, jobId);
  const stat = data.rarity.luck[jobId];
  if (!stat) return 0;
  return Math.max(0, statValue(state, data, stat) + statValue(state, data, STAT.luckAll) + extra);
}

/** 확률에 곱하는 것(M8-07b): 눈썰미, 하루 첫 판 */
function luckMul(state: GameState, data: GameData, jobId: string): number {
  const first =
    (state.today.jobs[jobId] ?? 0) === 0 ? statValue(state, data, STAT.luckFirstMul) : 0;
  return statValue(state, data, STAT.luckMul) * (1 + first);
}

export const isEpicOpen = (state: GameState, data: GameData) =>
  isUnlocked(state, data, data.rarity.epic.unlock);

/** 지금까지 직접 한, 귀한 것이 나올 수 있는 판 수 */
const huntRounds = (state: GameState, data: GameData) =>
  Object.keys(data.rarity.luck).reduce((n, job) => n + (state.stats[`rounds.${job}`] ?? 0), 0);

/** 직접 한 판에 만날 확률 */
export function findChance(
  idle: GameState,
  data: GameData,
  jobId: string,
  grade: 'rare' | 'epic',
  extra = 0,
): number {
  if (!data.rarity.luck[jobId]) return 0;
  const state = onJob(idle, jobId);
  const luck = luckOf(state, data, jobId, extra);
  const { rare, epic } = data.rarity;
  const mul = luckMul(state, data, jobId);
  if (grade === 'rare') {
    // 첫 레어는 늦어도 정해진 판 안에 나온다
    if (!state.stats['finds.rare'] && huntRounds(state, data) + 1 >= rare.firstBy) return 1;
    return Math.min(1, Math.min(rare.max, rare.base + rare.perLuck * luck) * mul);
  }
  if (!isEpicOpen(state, data)) return 0;
  const missed = (state.finds[jobId] ?? 0) * epic.perMiss;
  const fog = statValue(state, data, STAT.luckEpicMul);
  return Math.min(1, (Math.min(epic.max, epic.base + epic.perLuck * luck) + missed) * mul * fog);
}

const poolOf = (
  data: GameData,
  siteId: string,
  grade: Rarity,
  can: (f: Pick<FindDef, 'power'>) => boolean,
  more: NonNullable<FindRoll['more']>,
) => {
  const own = data.findsBySite[siteId] ?? [];
  return [...own, ...more.filter((m) => !own.some((f) => f.item === m.item))].filter(
    (f) => rarityOf(data, f.item) === grade && can(f),
  );
};

/** 지금 낚싯대가 버티는 고기인지(낚시가 아니면 늘 된다) */
export function canLand(state: GameState, data: GameData): (f: Pick<FindDef, 'power'>) => boolean {
  const max = statValue(state, data, STAT.fishingMaxPower);
  return (f) => f.power === undefined || f.power <= max;
}

export interface FindRoll {
  /** 난수 열쇠(날·시각이나 심은 칸 번호) */
  key: [number, number];
  /** 확률에 곱하는 값(밭 한 칸, 빠른 작업) */
  share?: number;
  extraLuck?: number;
  grades?: readonly ('rare' | 'epic')[];
  /** 등급마다 확률에 곱하는 값과 이 판에만 더 섞이는 것(밤낚시, M8-07f) */
  mul?: Readonly<Record<'rare' | 'epic', number>>;
  more?: readonly { item: string; power?: number }[];
  /** 지금 손에 넣을 수 있는 것인지(낚싯대가 버티는지) */
  can?: (f: Pick<FindDef, 'power'>) => boolean;
}

/** 이 자리에서 귀한 것이 나오는지, 나오면 무엇인지. 에픽부터 본다 */
export function rollFind(
  state: GameState,
  data: GameData,
  jobId: string,
  siteId: string,
  roll: FindRoll,
): Find | null {
  const { key, share = 1, extraLuck = 0, grades = ['epic', 'rare'], can = () => true } = roll;
  const { mul, more = [] } = roll;
  // 숲의 노가다 자리는 멀리 나간 보람이 있다
  const far = state.jobs.active?.field ? data.fields.params.workLuck : 1;
  const rng = deriveRng(state.meta.seed, 'find', ...key, `${jobId}/${siteId}`);
  for (const grade of grades) {
    const hit = rng.next();
    const pick = rng.next();
    const pool = poolOf(data, siteId, grade, can, more);
    if (pool.length === 0) continue;
    const chance =
      findChance(state, data, jobId, grade, extraLuck) * share * far * (mul?.[grade] ?? 1);
    if (hit >= chance) continue;
    const { item } = pool[Math.floor(pick * pool.length)]!;
    return { itemId: item, grade, color: gradeColor(data, grade) };
  }
  return null;
}

/** 공방: 잘 만든 판에서 하나가 더 좋은 품질로 나오는지(그 품질 순번, 없으면 null) */
export function rollMasterwork(
  state: GameState,
  data: GameData,
  recipeId: string,
  quality: number,
  key: [number, number],
): number | null {
  const config = data.rarity.workshop;
  if (quality < config.minQuality) return null;
  const jobId = data.jobs.workshop.id;
  const rng = deriveRng(state.meta.seed, 'find', ...key, `${jobId}/${recipeId}`);
  for (const grade of ['epic', 'rare'] as const)
    if (rng.next() < findChance(state, data, jobId, grade)) return config.quality[grade];
  return null;
}

/** 손에 넣은 귀한 것을 센다(초안을 바꾼다) */
export function countFinds(draft: GameState, grades: readonly (Rarity | null)[]): void {
  for (const grade of grades)
    if (grade) draft.stats[`finds.${grade}`] = (draft.stats[`finds.${grade}`] ?? 0) + 1;
}

/** 직접 한 판이 끝났을 때: 얻은 귀한 것을 세고 에픽을 못 만난 판 수를 고친다(초안을 바꾼다) */
export function recordFinds(
  draft: GameState,
  data: GameData,
  jobId: string,
  grades: readonly (Rarity | null)[],
): void {
  countFinds(draft, grades);
  if (!data.rarity.luck[jobId]) return;
  if (grades.includes('epic')) draft.finds[jobId] = 0;
  else if (isEpicOpen(draft, data)) draft.finds[jobId] = (draft.finds[jobId] ?? 0) + 1;
}
