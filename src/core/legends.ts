/**
 * 전설 찾기 (M8-07f, LOOP §2): 자리·때·방법이 모두 맞는 판에서만 전설이 나온다.
 *
 * - 조건이 맞으면 정해진 확률로 만나고, 못 만날 때마다 확률이 오른다. (저장 시드·날·시각)으로 정해져 다시 불러와도 같다.
 * - 셋 가운데 둘이 맞으면 징조가 보이고, 맞은 것이 실마리로 남는다. 헛걸음이 없다.
 * - 실마리는 전설마다 넷(소문·자리·때·방법)이고 이웃·명성·에픽·징조 어느 길로도 모인다. 다 모으면 조건이 그대로 적힌다.
 */
import { onJob } from './gems';
import { soarOf, giftsOf, hasPet, isWith } from './pets';
import type { GameData, LegendDef, ToolDef } from '../data';
import { moonOn, skyOn } from './calendar';
import type { GameEvent } from './events';
import { careAverage, isRipe } from './farm';
import { fameTier } from './fame';
import { isUnlocked, statValue } from './progression';
import { neighborRecord } from './neighbors';
import { gradeColor, type Find } from './rarity';
import { deriveRng } from './rng';
import type { GameState, Planting } from './state';
import { STAT } from './statIds';
import { dayEndOf, hoursLeftOf } from './time';
import { isRainbowUp } from './hunts';
import { isJobClosedByWeather, peakWeatherOn, weatherOn } from './world';

export interface LegendsState {
  /** 전설 ID → 아는 실마리 번호(0 소문, 1 자리, 2 때, 3 방법) */
  clues: Record<string, number[]>;
  /** 전설 ID → 조건이 맞았는데 못 만난 판 수 */
  misses: Record<string, number>;
  /** 전설 ID → 마지막으로 만난 날(M8-06d) */
  last: Record<string, number>;
}
export const NEW_LEGENDS: LegendsState = { clues: {}, misses: {}, last: {} };

export const CLUES = { rumor: 0, site: 1, when: 2, how: 3 } as const;

export const cluesOf = (state: GameState, id: string): readonly number[] =>
  state.legends.clues[id] ?? [];

/** 실마리를 다 모아 조건이 그대로 적혔는지 */
export const isLegendKnown = (state: GameState, def: LegendDef): boolean =>
  cluesOf(state, def.id).length >= def.clues.length;

/** 세 조건이 저마다 맞는지. how가 null이면 해 보지 않아 모른다 */
export interface LegendMatch {
  site: boolean;
  when: boolean;
  how: boolean | null;
}

export const isFullMatch = (m: LegendMatch): boolean => m.site && m.when && m.how === true;

/** 그날(그리고 그 시각)이 이 전설의 때인지. 초전설은 하루에 하나라, 이미 만난 날은 아니다 */
export const isLegendTime = (
  state: GameState,
  data: GameData,
  def: LegendDef,
  day: number,
  hour = Infinity,
): boolean =>
  !(isMythic(data, def) && state.legends.last[def.id] === day) &&
  isRightSky(state, data, def, day, hour);

/** 달·날씨·하늘·시각이 맞는지 */
export function isRightSky(
  state: GameState,
  data: GameData,
  def: LegendDef,
  day: number,
  hour = Infinity,
): boolean {
  const { moon, weather, high, rainbow, sky, next, fromHour } = def.when;
  const airOn = high ? peakWeatherOn : weatherOn;
  const has = (d: number) => skyOn(data, state.meta, d).some((s) => s.id === sky);
  if (moon && moonOn(data, day) !== moon) return false;
  if (weather && airOn(data, state.meta, day).id !== weather) return false;
  if (sky && !has(day) && !(next && has(day - 1))) return false;
  if (rainbow && !isRainbowUp(state, data, day)) return false;
  return hour >= (fromHour ?? 0);
}

/** 전설인지 초전설인지 */
export const legendGrade = (data: GameData, def: LegendDef) =>
  data.itemById[def.item]!.rarity as 'legend' | 'mythic';
const isMythic = (data: GameData, def: LegendDef) => legendGrade(data, def) === 'mythic';

/** 그 전설을 캘 솜씨가 있는지: 방법에 명성 단이 적힌 것만 본다 */
export const hasSkill = (state: GameState, data: GameData, def: LegendDef): boolean =>
  !('trick' in def.how) || jobTier(state, data, def.job) >= (def.how.trick ?? 0);

/** 조건이 맞은 판에서 만날 확률 */
export function legendChance(state: GameState, data: GameData, def: LegendDef): number {
  if (def.sure) return 1;
  // 새끼 용이 함께면 전설은 조건이 맞은 첫 판에 나온다(M8-06e)
  if (!isMythic(data, def) && soarOf(state, data)) return 1;
  const { base, perMiss } = isMythic(data, def) ? data.legends.mythic : data.legends.chance;
  const missed = state.legends.misses[def.id] ?? 0;
  return Math.min(
    1,
    (base + perMiss * missed) * statValue(onJob(state, def.job), data, STAT.luckMul),
  );
}

/** 이 판에서 만나는지(조건이 모두 맞을 때만 묻는다) */
export function rollLegend(
  state: GameState,
  data: GameData,
  def: LegendDef,
  day: number,
  hour: number,
): Find | null {
  const rng = deriveRng(state.meta.seed, 'legend', day, hour, def.id);
  if (rng.next() >= legendChance(state, data, def)) return null;
  const grade = legendGrade(data, def);
  return { itemId: def.item, grade, color: gradeColor(data, grade) };
}

/** 판을 하는 동안 보이는 징조 */
export interface LegendOmen {
  legendId: string;
  color: string;
  text: string;
}

/** 이 판에서 조건을 맞춘 전설(맞은 조건이 가장 많은 하나) */
export interface LegendSight {
  def: LegendDef;
  match: LegendMatch;
}

const score = (m: LegendMatch) => Number(m.site) + Number(m.when) + Number(m.how === true);

/** 노가다 판의 전설: 미끼는 고른 것, 솜씨는 배운 것으로 본다. 숨은 물속에서 정해지므로 아직 모른다 */
export function legendSight(
  state: GameState,
  data: GameData,
  jobId: string,
  siteId: string,
  day: number,
  hour: number,
  bait: string | null = null,
): LegendSight | null {
  // 실마리는 마을 쪽 자리를 가리킨다. 숲의 노가다 자리에는 없다
  if (state.jobs.active?.field) return null;
  const seen = data.legends.legends
    .filter((l) => l.job === jobId && l.site)
    .map((def) => {
      const match: LegendMatch = {
        site: def.site === siteId,
        when: isLegendTime(state, data, def, day, hour),
        how: null,
      };
      if ('bait' in def.how) match.how = def.how.bait === bait;
      if (!hasSkill(state, data, def)) match.how = false;
      else if ('trick' in def.how && !('breath' in def.how)) match.how = true;
      return { def, match };
    });
  return pickSight(seen);
}

const jobTier = (state: GameState, data: GameData, jobId: string) => {
  const field = data.fameByJob[jobId];
  return field ? fameTier(state, data, field.id) : 0;
};

const pickSight = (seen: LegendSight[]): LegendSight | null =>
  seen.reduce<LegendSight | null>(
    (best, s) =>
      // 둘 다 맞으면 뒤에 적힌 초전설이 먼저다
      score(s.match) >= 2 &&
      score(s.match) >= (best ? score(best.match) + Number(!isFullMatch(s.match)) : 0)
        ? s
        : best,
    null,
  );

/** 숨은 곳을 살펴볼 때의 전설: 그 자리에 있고, 하늘과 함께 간 동료를 본다 */
export function searchSight(
  state: GameState,
  data: GameData,
  secretId: string,
): LegendSight | null {
  const { day } = state.clock;
  return pickSight(
    data.legends.legends.flatMap((def) =>
      def.site === secretId
        ? [
            {
              def,
              match: {
                site: true,
                when: isLegendTime(state, data, def, day),
                how: 'pet' in def.how ? isWith(state, def.how.pet) : hasSkill(state, data, def),
              },
            },
          ]
        : [],
    ),
  );
}

/** 거둘 때의 전설: 같은 작물 여러 칸, 하늘, 거름과 돌봄 */
export function harvestSight(
  state: GameState,
  data: GameData,
  ripe: readonly Planting[],
): LegendSight | null {
  const crops = [...new Set(ripe.map((p) => p.cropId))].map((id) =>
    ripe.filter((p) => p.cropId === id),
  );
  const seen = data.legends.legends.flatMap((def) => {
    const { how, plots } = def;
    if (!plots) return [];
    const when = isLegendTime(state, data, def, state.clock.day, state.clock.hour);
    return crops.map((list) => {
      const site = list.length >= plots && (!def.crop || list[0]!.cropId === def.crop);
      const good = 'moss' in how && list.filter((p) => p.moss && careAverage(data, p) >= how.care);
      return {
        def,
        match: { site, when, how: good ? good.length >= plots : hasSkill(state, data, def) },
      };
    });
  });
  return pickSight(seen);
}

/** 판이 끝난 뒤의 전설 소식. missed = 어긋난 조건(0 자리, 1 때, 2 방법), 모두 맞았는데 못 만났으면 null */
export interface LegendNews {
  legendId: string;
  missed: number | null;
}

/** 이 만남에서 알게 되는 실마리 */
export function cluesFrom(match: LegendMatch): number[] {
  const out: number[] = [];
  if (match.site) out.push(CLUES.site);
  if (match.when) out.push(CLUES.when);
  // 방법은 맞았을 때, 그리고 바로 그 앞에서 막혔을 때 드러난다
  if (match.how) out.push(CLUES.how);
  return out;
}

/** 징조를 보여 줄지: 새로 알게 되는 것이 있거나, 모두 맞아 확률이 오르는 판 */
export function omenFor(
  state: GameState,
  data: GameData,
  { def, match }: LegendSight,
): LegendOmen | null {
  const known = cluesOf(state, def.id);
  if (!isFullMatch(match) && cluesFrom(match).every((c) => known.includes(c))) return null;
  return { legendId: def.id, color: gradeColor(data, legendGrade(data, def)), text: def.omen };
}

/** 실마리를 적는다(초안을 바꾼다). 새로 알게 된 번호만 돌려준다 */
export function learnClues(draft: GameState, def: LegendDef, clues: readonly number[]): number[] {
  const known = cluesOf(draft, def.id);
  const fresh = clues.filter((c) => c < def.clues.length && !known.includes(c));
  if (fresh.length > 0) draft.legends.clues[def.id] = [...known, ...fresh].sort((a, b) => a - b);
  return fresh;
}

const nextClue = (state: GameState, def: LegendDef): number[] => {
  const known = cluesOf(state, def.id);
  const next = def.clues.findIndex((_, i) => !known.includes(i));
  return next < 0 ? [] : [next];
};

/**
 * 판을 마친 뒤(초안을 바꾼다): 만났으면 처음으로, 조건이 맞았는데 못 만났으면 다음 확률이 오른다.
 * 새로 알게 된 것이나 오른 확률이 없으면 null
 */
export function settleSight(
  draft: GameState,
  sight: LegendSight,
  got: boolean,
  emit: (event: GameEvent) => void,
): LegendNews | null {
  const { def, match } = sight;
  // 숨은 물속에서야 드러난다. 때와 자리가 맞았으면 한 번 노린 판이다
  const tried = match.site && match.when && match.how !== false;
  const fresh = learnClues(draft, def, got ? def.clues.map((_, i) => i) : cluesFrom(match));
  for (const clue of fresh) emit({ type: 'legend/clue', id: def.id, clue, from: 'omen' });
  if (got) {
    draft.legends.misses[def.id] = 0;
    draft.legends.last[def.id] = draft.clock.day;
    draft.stats[`legends.${def.id}`] = (draft.stats[`legends.${def.id}`] ?? 0) + 1;
    return null;
  }
  if (tried) draft.legends.misses[def.id] = (draft.legends.misses[def.id] ?? 0) + 1;
  if (!tried && fresh.length === 0) return null;
  const missed = !match.site ? 0 : !match.when ? 1 : match.how === false ? 2 : null;
  return { legendId: def.id, missed };
}

/** 이웃의 하트 이야기, 명성 단, 에픽을 얻은 일로 실마리를 얻는다. 모든 행동 뒤에 지난다 */
export function gatherClues(
  before: GameState,
  draft: GameState,
  data: GameData,
  events: GameEvent[],
): void {
  const { legends, fame, fameAll } = data.legends;
  // 초전설의 실마리는 아래에서 한꺼번에 듣는다
  const plain = legends.filter((l) => !isMythic(data, l));
  const learn = (def: LegendDef, from: 'neighbor' | 'fame' | 'find') => {
    for (const clue of learnClues(draft, def, nextClue(draft, def)))
      events.push({ type: 'legend/clue', id: def.id, clue, from });
  };
  const epic = (jobId: string, finds: readonly { grade: string }[] | undefined) => {
    for (const f of finds ?? []) {
      if (f.grade !== 'epic') continue;
      const def = plain.find((l) => l.job === jobId && !isLegendKnown(draft, l));
      if (def) learn(def, 'find');
    }
  };
  for (const e of [...events]) {
    if (e.type === 'neighbor/told') {
      const heart = data.neighborById[e.id]?.hearts[e.heart];
      for (const id of heart?.clues ?? []) learn(data.legendById[id]!, 'neighbor');
    } else if (e.type === 'fame/raised') {
      const from = fameTier(before, data, e.field);
      const steps = fame.filter((t) => t > from && t <= e.tier).length;
      for (const def of plain)
        if (data.fameByJob[def.job]?.id === e.field)
          for (let i = 0; i < (e.tier >= fameAll ? def.clues.length : steps); i++)
            learn(def, 'fame');
    } else if (e.type === 'fair/finished') {
      // 장날에 모인 사람들에게서 듣는다
      const def = e.opening && plain.find((l) => !isLegendKnown(draft, l));
      if (def) learn(def, 'neighbor');
    } else if (e.type === 'tavern/finished') {
      // 단골이 된 손님은 길에서 들은 이야기를 풀어놓는다
      for (const g of e.guests) {
        const def = g.regular && plain.find((l) => !isLegendKnown(draft, l));
        if (def) learn(def, 'neighbor');
      }
    } else if (e.type === 'job/completed') epic(e.jobId, e.finds);
    else if (e.type === 'farm/harvested') epic(data.jobs.farmcare.id, e.finds);
  }
  // 초전설: 그 분야의 전설을 하나 찾거나, 그 분야 이웃의 이야기를 끝까지 들으면 모두 안다
  for (const def of legends) {
    if (!isMythic(data, def) || isLegendKnown(draft, def)) continue;
    const field = data.fameByJob[def.job]?.id;
    const met = plain.some(
      (l) => data.fameByJob[l.job]?.id === field && (draft.stats[`legends.${l.id}`] ?? 0) > 0,
    );
    const friend = data.neighbors.people.some(
      (n) => n.field === field && neighborRecord(draft, n.id).told >= n.hearts.length,
    );
    if (met || friend) while (!isLegendKnown(draft, def)) learn(def, met ? 'find' : 'neighbor');
  }
}

/** 지금 낚싯대가 이 전설을 못 버티면, 버티는 것 가운데 가장 싼 낚싯대. 버티면 null */
export function rodNeeded(state: GameState, data: GameData, def: LegendDef): ToolDef | null {
  const power = def.power ?? 0;
  if (statValue(state, data, STAT.fishingMaxPower) >= power) return null;
  const base = data.statById[STAT.fishingMaxPower]?.default ?? 0;
  const lift = (t: ToolDef) =>
    t.effects.reduce(
      (n, e) => n + (e.stat === STAT.fishingMaxPower && 'add' in e ? e.add : 0),
      base,
    );
  const rods = data.tools.filter((t) => t.slot === data.jobs.fishing.toolSlot && !t.deprecated);
  return rods.filter((t) => lift(t) >= power).sort((a, b) => a.price - b.price)[0] ?? null;
}

/** 그 숨은 곳이 있는 필드 */
export const fieldOfSecret = (data: GameData, secretId: string) =>
  data.fields.fields.find((f) => f.secrets.some((s) => s.id === secretId));

/** 이 밭의 전설을 거둘 채비가 되었는지: 다 자란 같은 작물이 넉넉하고 솜씨가 있다 */
function plotsReady(state: GameState, data: GameData, def: LegendDef): boolean {
  const { how, plots, crop } = def;
  if (!plots || !hasSkill(state, data, def)) return false;
  const ready = state.farm.plantings.filter(
    (p) =>
      isRipe(data, p, state.clock.day) &&
      (!crop || p.cropId === crop) &&
      (!('moss' in how) || (p.moss && careAverage(data, p) >= how.care)),
  );
  return ready.some((p) => ready.filter((q) => q.cropId === p.cropId).length >= plots);
}

/** 지금 거두면 놓치고 저녁까지 기다리면 만나는 밭의 전설(붉은 달 무). 없으면 null */
export const harvestLater = (state: GameState, data: GameData): LegendDef | null =>
  data.legends.legends.find(
    (def) =>
      state.clock.hour < (def.when.fromHour ?? 0) &&
      isLegendKnown(state, def) &&
      isLegendTime(state, data, def, state.clock.day) &&
      plotsReady(state, data, def),
  ) ?? null;

/** 조건을 다 아는 전설 가운데 오늘 만나러 갈 수 있는 것 */
export function legendsToday(state: GameState, data: GameData): LegendDef[] {
  const { day, hour } = state.clock;
  return data.legends.legends.filter((def) => {
    if (!isLegendKnown(state, def) || !isLegendTime(state, data, def, day)) return false;
    const job = data.jobById[def.job]!;
    // 거두면 되돌릴 수 없으므로, 밭의 전설은 그 시각이 되어서야 부른다
    if (def.plots) return hour >= (def.when.fromHour ?? 0) && plotsReady(state, data, def);
    if (!hasSkill(state, data, def)) return false;
    const field = fieldOfSecret(data, def.site!);
    if (field) {
      const { how } = def;
      const known = !('pet' in how) || giftsOf(state, how.pet) > 0 || hasPet(state, how.pet);
      // 이미 꺼내 간 자리는 다시 찰 때까지 비어 있다(유성우 이튿날의 구덩이)
      const taken = state.fields.secrets[def.site!] ?? 0;
      const { again } = field.secrets.find((s) => s.id === def.site)!;
      const empty = taken > 0 && taken + again > day;
      return known && !empty && isUnlocked(state, data, field.unlock);
    }
    if (!isUnlocked(state, data, job.unlock)) return false;
    if (isJobClosedByWeather(data, state.meta, day, job.id)) return false;
    if (rodNeeded(state, data, def)) return false;
    const start = Math.max(hour, def.when.fromHour ?? 0);
    return hoursLeftOf(state, data) >= job.hours && start + job.hours <= dayEndOf(state, data);
  });
}
