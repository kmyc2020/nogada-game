/**
 * reduce(state, action, data) → { state, events }
 * 모든 상태 변경은 여기를 지난다. 처리기는 immer draft를 고치고, 이벤트를 내보내거나 거부한다.
 * 거부된 액션은 상태를 그대로 두고 'action/rejected' 이벤트 하나만 돌려준다.
 */
import { isRegular, noteGuests } from './guests';
import { boostEarned, cheatOn } from './cheats';
import { outfitOf, ownedParts } from './outfit';
import { STAT } from './statIds';
import { produce } from 'immer';
import type { GameData } from '../data';
import type { Action, ActionType } from './actions';
import { isLoggable, type FoundItem, type GameEvent, type RejectReason } from './events';
import { LOG_LIMIT, type ActiveJob, type GameState, type Lot } from './state';
import { addToInventory, removeFromInventory } from './inventory';
import { jobRules, jobSite, type JobReward } from './jobs';
import { palsFor, palUses } from './jobs/pal';
import { canFishDark, nightBoatWaits } from './jobs/fishing';
import { gatherClues, settleSight } from './legends';
import { statValue, isUnlocked } from './progression';
import { addSalePressure, isSpoiled } from './market';
import { storageFree } from './storage';
import {
  canSpendHours,
  earn,
  hoursLeftOf,
  minutesLeftOf,
  spend,
  spendHours,
  spendMinutes,
} from './time';
import { isJobClosedByWeather, weatherOn } from './world';
import { fameTier, gainFame } from './fame';
import { changeReputation, reputationTier } from './reputation';
import { isQuickUnlocked, masteryLevel, quickReward, recordRecent } from './mastery';
import { applyCare, moonGrow, pollinate } from './farm';
import { isGreat, canLand, countFinds, rarityOf, recordFinds, rollFind } from './rarity';
import { BOX, hasBox, minutesToEvening } from './together';
import { mendGear, mendTool, payRepair } from './repair';
import { isCraftedItem, recordCraftSale } from './workshop';
import { cargoVolume } from './region';
import { crossMinOf, warpFee, waystones, loadBlock, openRoad } from './road';
import { addBond, clientNeighbor } from './neighbors';
import { withOwn } from './ownDish';
import { isSealed, sniffTrace } from './hunts';
import { happeningHere, happeningTrade, hasRoomFor, isTwisted } from './happenings';
import { trailRecord } from './explore';
import { bottleAt, digAt, noteGift } from './notes';
import { doorOpensOn, fieldNow, intoBag, maxHpOf, openField, packable, whereAt } from './field';
import { roundHelp, petsGain, type PetHelp } from './pets';
import { autoSpend, selfLevel, xpFrom } from './growth';
import { deriveRng } from './rng';
import { firstRoundBonus, handBonus, type FirstRoundBonus } from './variety';

export interface ReduceResult {
  state: GameState;
  events: GameEvent[];
}

export interface HandlerContext {
  data: GameData;
  /** 변경 전 상태(읽기 전용). selector를 쓸 때 사용 */
  before: GameState;
  emit(event: GameEvent): void;
  /** 액션을 거부한다(던진 뒤 draft 변경은 모두 버려진다). 좁히기를 위해 `return ctx.reject(...)`로 쓴다 */
  reject(reason: RejectReason): never;
}

export type Handler<A extends Action> = (draft: GameState, action: A, ctx: HandlerContext) => void;
export type HandlerTable = { [T in ActionType]: Handler<Extract<Action, { type: T }>> };

class ActionRejected extends Error {
  constructor(readonly reason: RejectReason) {
    super(reason);
  }
}

/** job/start·job/quick 공통 검사. 통과하면 노가다·규칙·자리를 돌려준다 */
function checkJobStart(ctx: HandlerContext, jobId: string, zoneId: string) {
  const { data, before } = ctx;
  const job = data.jobById[jobId];
  if (!job) return ctx.reject('unknown-job');
  const rules = jobRules(data, jobId);
  const zone = jobSite(data, jobId, zoneId);
  if (!zone || !rules) return ctx.reject('unknown-zone');
  if (before.jobs.active) return ctx.reject('job-in-progress');
  if (!isUnlocked(before, data, job.unlock) || !isUnlocked(before, data, zone.unlock)) {
    return ctx.reject('locked');
  }
  if (zone.region !== before.player.regionId) return ctx.reject('locked');
  if (job.toolSlot && !before.tools.equipped[job.toolSlot]) return ctx.reject('no-tool');
  // 직접 고치기는 새로 얻는 것이 없다
  if (rules.producesItems && !mendTool(data, zoneId) && storageFree(before, data) <= 0)
    return ctx.reject('storage-full');
  const blocked = rules.startBlock?.(before, data, zoneId);
  if (blocked) return ctx.reject(blocked);
  if (isJobClosedByWeather(data, before.meta, before.clock.day, jobId)) {
    return ctx.reject('weather-closed');
  }
  const night = !canSpendHours(before, data, job.hours);
  if (night && !nightBoatWaits(before, data, jobId)) return ctx.reject('not-enough-time');
  return { job, rules, zone, night };
}

/** 오늘의 일에 손을 댔다고 적는다(그날 처음이면 해 본 날 수도 센다) */
function joinHappening(draft: GameState, part: number): void {
  const { happening } = draft;
  if (happening.done.includes(part)) return;
  if (happening.done.length === 0) {
    const key = `did.${happening.id}`;
    draft.stats[key] = (draft.stats[key] ?? 0) + 1;
  }
  happening.done.push(part);
}

/** 동료가 보탠 물건과 돈을 더한다(판·거두기 공통) */
export function addHelp(
  draft: GameState,
  help: readonly PetHelp[],
  statPrefix: string,
  stock = draft.inventory,
): void {
  for (const h of help) {
    for (const { itemId, qty, quality } of h.items) {
      addToInventory(stock, itemId, qty, 0, quality);
      draft.stats[statPrefix + itemId] = (draft.stats[statPrefix + itemId] ?? 0) + qty;
    }
    if (h.money > 0) earn(draft, h.money);
    draft.stats['pets.helped'] = (draft.stats['pets.helped'] ?? 0) + 1;
  }
}

/** 얻은 것 가운데 귀한 것. 공방은 재료가 귀해도 걸작·보물로 나온 하나만 센다 */
export function foundItems(
  data: GameData,
  got: readonly { itemId: string }[],
  masterwork?: number,
): FoundItem[] {
  if (got.length > 0 && isCraftedItem(data, got[0]!.itemId)) {
    const grade = masterwork && data.market.quality[masterwork]?.rarity;
    return grade ? [{ itemId: got[0]!.itemId, grade, quality: masterwork }] : [];
  }
  return got.flatMap(({ itemId }) => {
    const grade = rarityOf(data, itemId);
    return grade ? [{ itemId, grade }] : [];
  });
}

/** 아끼는 손(M8-07b): 쓴 미끼·화약 가운데 남은 것 */
function keptSupplies(
  { before, data }: HandlerContext,
  used: readonly { itemId: string; qty: number }[],
): { itemId: string; qty: number }[] {
  const save = statValue(before, data, STAT.supplySave);
  if (save <= 0) return [];
  const { day, hour } = before.clock;
  const rng = deriveRng(before.meta.seed, 'keep', day, hour);
  return used.flatMap(({ itemId, qty }) => {
    if (data.itemById[itemId]?.category !== 'supply') return [];
    const n = Array.from({ length: qty }, () => rng.chance(save)).filter(Boolean).length;
    return n > 0 ? [{ itemId, qty: n }] : [];
  });
}

/** 밭을 돌본 뒤 펫이 앞당긴 칸 수: 달 토끼는 모두 이튿날 익게, 꿀벌은 몇 칸을 하루 빨리 */
function growFast(
  draft: GameState,
  { before, data }: HandlerContext,
  { jobId, day }: { jobId: string; day: number },
  cared: boolean,
): { moon: number; pollen: number } {
  const pals = cared ? palsFor(before, data, jobId) : [];
  const moon = palUses({ pals }, 'moon') > 0 ? moonGrow(draft, data, day) : 0;
  return { moon, pollen: pollinate(draft, data, day, palUses({ pals }, 'pollen')) };
}

const helpMoney = (help: readonly PetHelp[]) => help.reduce((n, h) => n + h.money, 0);

const withFirst = (items: { itemId: string; qty: number }[], first: FirstRoundBonus | null) =>
  items.map((i) => ({
    ...i,
    qty: i.qty + (first?.items.find((f) => f.itemId === i.itemId)?.qty ?? 0),
  }));

/**
 * 얻은 물건 목록에 동료가 보탠 것을 합친다(알림용). quality는 품질을 따로 적지 않은 목록의 품질.
 * 전설 펫이 가져온 명품은 품질을 적는 목록에만 새 줄로 넣는다(판 결과는 펫의 줄에 따로 나온다)
 */
export function withHelp<T extends { itemId: string; qty: number }>(
  items: readonly T[],
  help: readonly PetHelp[],
  quality = 0,
): T[] {
  const out = items.map((i) => ({ ...i }));
  for (const h of help)
    for (const got of h.items) {
      const same = out.find(
        (i) =>
          i.itemId === got.itemId &&
          ((i as { quality?: number }).quality ?? quality) === got.quality,
      );
      const like = items.find((i) => i.itemId === got.itemId);
      if (same) same.qty += got.qty;
      else if (like && 'quality' in like) out.push({ ...like, ...got });
    }
  return out;
}

/**
 * 판 하나를 셈한다: 보상, 덤, 동료, 경험치 기준, 귀한 것, 기록. 필드 나들이도 돌아올 때 한 판으로 셈한다(M8-08a).
 * consumed는 이미 재고에서 뺀 소모품. outing이 있으면 시간은 이미 흘렀고, 만난 동물도 이미 적었다.
 */
export function finishRound(
  draft: GameState,
  ctx: HandlerContext,
  active: ActiveJob,
  rewards: JobReward,
  consumed: { itemId: string; qty: number }[],
  outing?: { hours: number; met: { petId: string; friend: boolean }[]; firstWin: boolean },
): void {
  const rules = jobRules(ctx.data, active.jobId)!;
  const job = ctx.data.jobById[active.jobId]!;
  const items = [...rewards.items].map(([itemId, qty]) => ({ itemId, qty }));
  const money = rewards.money;
  /** 숲에서 한 판은 배낭에, 나머지는 창고에 */
  const stock = active.field ? draft.fields.out!.haul : draft.inventory;
  const kept = keptSupplies(ctx, consumed);
  for (const { itemId, qty } of consumed) {
    draft.stats[`used.${itemId}`] = (draft.stats[`used.${itemId}`] ?? 0) + qty;
  }
  for (const { itemId, qty } of kept) addToInventory(draft.inventory, itemId, qty);
  const sold = rewards.sell ?? [];
  for (const lot of sold) {
    const removed = removeFromInventory(
      draft.inventory,
      lot.itemId,
      lot.qty,
      (l) => l.age === lot.age && l.quality === lot.quality,
    );
    if (!removed) return ctx.reject('invalid-result');
    addSalePressure(draft, ctx.data, draft.player.regionId, lot.itemId, lot.qty);
    recordCraftSale(draft, ctx.data, lot.itemId, lot.qty);
    draft.stats['sold.units'] = (draft.stats['sold.units'] ?? 0) + lot.qty;
  }
  for (const [key, n] of Object.entries(rewards.stats ?? {})) {
    draft.stats[key] = (draft.stats[key] ?? 0) + n;
  }
  if (rewards.reputation) changeReputation(draft, ctx.data, rewards.reputation);
  const cared =
    rewards.care !== undefined
      ? {
          score: rewards.care,
          plots: applyCare(draft, ctx.data, active.day, rewards.care),
          // 돌보지 않고 그만뒀으면 벌도 토끼도 쉰다
          ...growFast(draft, ctx, active, rewards.care > 0),
        }
      : null;
  if (money > 0) {
    earn(draft, money);
    draft.stats[`earned.${active.jobId}`] = (draft.stats[`earned.${active.jobId}`] ?? 0) + money;
  }
  for (const { itemId, qty } of items) {
    const best = rewards.masterwork === undefined ? 0 : 1;
    addToInventory(stock, itemId, qty - best, 0, rewards.quality ?? 0);
    if (best) addToInventory(stock, itemId, best, 0, rewards.masterwork);
    const key = `${rules.statPrefix}${itemId}`;
    draft.stats[key] = (draft.stats[key] ?? 0) + qty;
  }
  const help = roundHelp(
    ctx.before,
    ctx.data,
    active.jobId,
    active.zoneId,
    items,
    money,
    rewards.quality,
  );
  addHelp(draft, help, rules.statPrefix, stock);
  // 하루 첫 판 덤(M8-02a): 탐험에서 진 날은 없다
  const first = rewards.trip?.lost
    ? null
    : firstRoundBonus(ctx.before, ctx.data, active.jobId, items, money);
  for (const { itemId, qty } of first?.items ?? []) {
    addToInventory(stock, itemId, qty, 0, rewards.quality ?? 0);
    const key = `${rules.statPrefix}${itemId}`;
    draft.stats[key] = (draft.stats[key] ?? 0) + qty;
  }
  // 손재주 덤(M8-07b)
  const hand = rewards.trip?.lost ? null : handBonus(ctx.before, ctx.data, active.jobId, items);
  for (const { itemId, qty } of hand?.items ?? []) {
    addToInventory(stock, itemId, qty, 0, rewards.quality ?? 0);
    const key = `${rules.statPrefix}${itemId}`;
    draft.stats[key] = (draft.stats[key] ?? 0) + qty;
  }
  if (first && first.money > 0) {
    earn(draft, first.money);
    const key = `earned.${active.jobId}`;
    draft.stats[key] = (draft.stats[key] ?? 0) + first.money;
  }
  // 직접 고치기는 만든 것이 없으니 하루 첫 판 덤을 쓰지 않는다
  if (!rewards.mend) draft.today.jobs[active.jobId] = (draft.today.jobs[active.jobId] ?? 0) + 1;
  const met = outing?.met ?? [];
  // 탐험에서 지면 쉬어야 한다. 숲에서 쓰러졌으면 그날 저녁에 깬다(M9-76d)
  // 보약이 있으면 털고 일어난다(이웃 쑥뜸, M8-01)
  const downed = rewards.trip?.lost && statValue(ctx.before, ctx.data, STAT.exploreTonic) <= 0;
  const hours = active.night ? 0 : downed ? hoursLeftOf(draft, ctx.data) : job.hours;
  if (active.field) {
    passMinutes(draft, ctx.data, hours * 60);
    // 이 판에서 터뜨린 화약은 허리춤에서도 준다
    const { out } = draft.fields;
    out!.bombs = packable(draft, ctx.data, { foods: [], bombs: out!.bombs }).bombs;
  } else if (outing) spendMinutes(draft, ctx.data, downed ? minutesToEvening(draft) : 0);
  else {
    spendHours(draft, ctx.data, hours);
    // 필드에 다녀온 날은 한 시간이 안 되는 끝이 남아 있다
    if (downed) spendMinutes(draft, ctx.data, minutesLeftOf(draft, ctx.data));
  }
  if (active.night) draft.today.nightBoat = true;
  if (rewards.named) draft.today.named = true;
  const firstWin =
    outing?.firstWin ??
    (!!rewards.trip?.won && trailRecord(ctx.before, rewards.trip.siteId).wins === 0);
  if (outing && rewards.trip) {
    // 이긴 것과 희귀 재료는 그 자리에서 이미 적었다
    const record = trailRecord(draft, rewards.trip.siteId);
    const best = Math.max(record.best, rewards.trip.reached);
    draft.explore[rewards.trip.siteId] = { ...record, trips: record.trips + 1, best };
  }
  draft.stats[`rounds.${active.jobId}`] = (draft.stats[`rounds.${active.jobId}`] ?? 0) + 1;
  // 비 오는 날의 일(별명, M9-40d)
  if (weatherOn(ctx.data, draft.meta, active.day).wet)
    draft.stats['odd.rain'] = (draft.stats['odd.rain'] ?? 0) + 1;
  const finds = foundItems(
    ctx.data,
    items.flatMap(({ itemId, qty }) => Array.from({ length: qty }, () => ({ itemId }))),
    rewards.masterwork,
  );
  recordFinds(
    draft,
    ctx.data,
    active.jobId,
    finds.map((f) => f.grade),
  );
  draft.jobs.active = null;
  // 숙련: 직접 끝낸 판 하나에 경험치 1. 소모품을 쓰지 않고 팔지도 않은 보통 판은 빠른 작업 기준으로 남긴다
  const levelBefore = masteryLevel(ctx.before, ctx.data, active.jobId);
  draft.jobs.mastery[active.jobId] =
    (draft.jobs.mastery[active.jobId] ?? 0) +
    (cheatOn(ctx.before, 'learn') ? ctx.data.game.cheats.xpMul : 1);
  const twisted = isTwisted(ctx.before, ctx.data, active.zoneId);
  if (twisted) joinHappening(draft, 0);
  if (rewards.guests) noteGuests(draft, active.day, rewards.guests);
  if (rewards.guest) draft.stats['guests.met'] = (draft.stats['guests.met'] ?? 0) + 1;
  const plain =
    !rewards.mend && !rewards.trip && !twisted && !rewards.guest && !active.dark && !active.field;
  const legend = finds.some((f) => isGreat(f.grade));
  if (!rewards.mend && !rewards.trip) sniffTrace(draft, ctx.data, ctx.emit);
  const omen = rewards.sight && settleSight(draft, rewards.sight, legend, ctx.emit);
  if (consumed.length === 0 && sold.length === 0 && plain) {
    recordRecent(draft, ctx.data, active.jobId, active.zoneId, {
      items: Object.fromEntries(items.map(({ itemId, qty }) => [itemId, qty])),
      money,
    });
  }
  const levelAfter = masteryLevel(draft, ctx.data, active.jobId);
  ctx.emit({
    type: 'job/completed',
    jobId: active.jobId,
    zoneId: active.zoneId,
    items: withFirst(withFirst(withHelp(items, help, rewards.quality), first), hand),
    ...(money > 0 ? { money: money + helpMoney(help) + (first?.money ?? 0) } : {}),
    ...(help.length > 0 ? { help } : {}),
    ...(first ? { first } : {}),
    ...(hand ? { hand } : {}),
    ...(kept.length > 0 ? { kept } : {}),
    ...(met.length > 0 ? { met } : {}),
    ...(finds.length > 0 ? { finds } : {}),
    ...(omen && { omen }),
    ...(consumed.length > 0 ? { consumed } : {}),
    ...(sold.length > 0 ? { sold } : {}),
    ...(cared ? { care: cared } : {}),
    ...(rewards.quality ? { quality: rewards.quality } : {}),
    ...(rewards.guest ? { guest: rewards.guest } : {}),
    ...(rewards.guests
      ? {
          guests: rewards.guests.map((m) => ({
            ...m,
            regular: !isRegular(ctx.before, ctx.data, m.id) && isRegular(draft, ctx.data, m.id),
          })),
        }
      : {}),
    ...(rewards.trip
      ? {
          trip: {
            siteId: rewards.trip.siteId,
            won: rewards.trip.won,
            lost: rewards.trip.lost,
            rare: rewards.trip.rare,
            firstWin,
          },
        }
      : {}),
    hours: outing?.hours ?? hours,
  });
  if (levelAfter > levelBefore) {
    const level = ctx.data.masteryLevelsByJob[active.jobId]![levelAfter - 1]!;
    ctx.emit({
      type: 'mastery/leveled',
      jobId: active.jobId,
      level: levelAfter,
      name: level.name,
      quick: !!level.quick,
    });
  }
}

// ── 필드 (M8-08a) ──────────────────────────────────────────

/** 나들이와 지금 있는 필드. 마을에 있으면 거부한다 */
export function outingOf(draft: GameState, ctx: HandlerContext) {
  const { out } = draft.fields;
  const field = fieldNow(draft, ctx.data);
  if (!out || !field) return ctx.reject('not-in-field');
  const site = ctx.data.trailById[field.site]!;
  return { out, field, site, today: draft.fields.days[field.id]! };
}

export function passMinutes(draft: GameState, data: GameData, minutes: number): void {
  draft.fields.out!.minutes += spendMinutes(draft, data, minutes);
}

/** 이웃한 필드로 건너간다 */
export function crossTo(draft: GameState, ctx: HandlerContext, to: string): void {
  const { data, before } = ctx;
  passMinutes(draft, data, crossMinOf(draft, data, to));
  draft.fields.out!.at = to;
  const first = !draft.fields.days[to];
  openField(draft, before, data, data.fieldById[to]!);
  openRoad(draft, data);
  ctx.emit({ type: 'field/entered', fieldId: to, from: whereAt(before), first });
}

/** 허리춤을 챙겨 마을 밖으로 나선다 */
function setOut(
  draft: GameState,
  ctx: HandlerContext,
  to: string,
  want: { foods: readonly string[]; bombs: number },
  load: Lot[],
): void {
  const { data, before } = ctx;
  // 짐으로 실은 것은 허리춤에 차지 못한다
  const pack = packable(draft, data, want);
  draft.fields.out = {
    at: to,
    hp: maxHpOf(before, data),
    // 달래의 도시락은 맨 나중에 먹는다
    belt: [...pack.foods, ...(hasBox(before) ? [BOX] : [])],
    bombs: pack.bombs,
    pack,
    bag: {},
    used: {},
    met: [],
    fights: 0,
    minutes: 0,
    won: null,
    rare: false,
    load,
    haul: [],
    wear: {},
    abyss: null,
  };
  crossTo(draft, ctx, to);
}

/** 필드에 나가 있는 동안 할 수 있는 일. 나머지는 마을에서만 한다 */
const FIELD_ACTIONS =
  /^(field|wander|abyss|self|debug|pin|note)\/|^(tool\/equip|pet\/(take|heal)|meal\/eat|ending\/see|job\/complete|job\/cancel)$/;

/** 끝없는 굴에서도 되는 필드의 일. 땅 위의 것(줍기·길·이정표)은 손이 닿지 않는다 */
const DEEP_ACTIONS = /^field\/(fight|door|eat|scroll|camp|walk)$/;

/** 한 일만큼 경험치를 더한다. 모든 행동 뒤에 지난다(M8-07b) */
function gainXp(before: GameState, draft: GameState, data: GameData, events: GameEvent[]): void {
  const mul = cheatOn(before, 'learn') ? data.game.cheats.xpMul : 1;
  const xp = xpFrom(before, draft, data, events) * mul;
  if (xp <= 0) return;
  draft.self.xp += xp;
  events.push({ type: 'self/gained', xp });
  for (const up of petsGain(draft, data, xp * statValue(before, data, STAT.petsXpMul)))
    events.push({ type: 'pet/leveled', ...up });
  const from = selfLevel(before, data);
  const to = selfLevel(draft, data);
  if (to <= from) return;
  if (draft.self.auto) autoSpend(draft, data);
  events.push({ type: 'self/leveled', level: to, points: to - from });
}

/** 자랑거리만큼 그 분야의 이름이 알려진다. 모든 행동 뒤에 지난다(M8-07d) */
function spreadFame(before: GameState, draft: GameState, data: GameData, events: GameEvent[]) {
  const done = events.find((e) => e.type === 'quest/delivered');
  const quest =
    done?.type === 'quest/delivered' && before.quests.active.find((q) => q.id === done.questId);
  for (const { field, points } of gainFame(draft, data, events, quest ? quest.itemId : null)) {
    events.push({ type: 'fame/gained', field, points });
    const tier = fameTier(draft, data, field);
    if (tier > fameTier(before, data, field)) events.push({ type: 'fame/raised', field, tier });
  }
}

/** 하던 일을 하면 이웃과 친해진다. 내려가는 일은 없다. 모든 행동 뒤에 지난다(M8-07e) */
function befriend(before: GameState, draft: GameState, data: GameData, events: GameEvent[]): void {
  const { bond, people } = data.neighbors;
  const closer = (id: string, points: number) =>
    events.push({
      type: 'neighbor/closer',
      id,
      points,
      hearts: addBond(draft, data, id, points),
    });
  for (const e of [...events]) {
    if (e.type === 'neighbor/helped') closer(e.id, bond.favor);
    else if (e.type === 'neighbor/shown') closer(e.id, bond.show);
    else if (e.type === 'fair/finished') closer(e.host, e.won ? bond.favor : bond.show);
    else if (e.type === 'watch/finished') for (const id of e.neighbors) closer(id, e.hearts);
    else if (e.type === 'feast/held') for (const id of e.guests) closer(id, 1);
    else if (e.type === 'court/picked') closer(e.friend, 1);
    else if (e.type === 'case/solved') {
      if (e.friend) closer(e.friend, data.cases.bond);
    } else if (e.type === 'neighbor/greeted') closer(e.id, e.hearts);
    else if (e.type === 'card/finished') {
      if (e.hearts > 0) closer(e.neighbor, e.hearts);
    } else if (e.type === 'feud/finished') {
      if (e.hearts > 0) closer(e.who, e.hearts);
    } else if (e.type === 'tavern/finished') {
      if (e.hearts > 0) closer(e.host, e.hearts);
    } else if (e.type === 'inn/finished') {
      if (e.first) closer(e.host, bond.show);
    } else if (e.type === 'quest/delivered') {
      const quest = before.quests.active.find((q) => q.id === e.questId);
      const friend = quest && clientNeighbor(data, quest.clientId);
      if (friend) closer(friend.id, bond.quest);
    } else if (e.type === 'fame/raised') {
      for (const n of people) if (n.field === e.field) closer(n.id, bond.fame);
    }
  }
  // 장사 평판이 지금까지 가장 높은 단계에 올랐을 때
  const now = reputationTier(draft, data).min;
  const best = before.stats[BEST_REPUTATION] ?? reputationTier(before, data).min;
  if (now <= best) return;
  draft.stats[BEST_REPUTATION] = now;
  for (const n of people) if (n.field === null) closer(n.id, bond.fame);
}
const BEST_REPUTATION = 'reputation.best';

/** 첫 화면에서 바로 누를 수 있는 일. 나머지는 창·판·필드 묶음과 함께 받는다(core/reducerLate) */
export const early = {
  'outfit/wear': (draft, { setId }, ctx) => {
    if (setId !== null && !outfitOf(ctx.data, setId)) return ctx.reject('unknown-tool');
    if (ctx.before.jobs.active || ctx.before.fields.out) return ctx.reject('job-in-progress');
    if (setId === null) draft.outfit.worn = {};
    else {
      const parts = ownedParts(ctx.before, setId);
      if (parts.length === 0) return ctx.reject('tool-not-owned');
      for (const part of parts) draft.outfit.worn[part] = setId;
    }
    ctx.emit({ type: 'outfit/worn', setId });
  },
  'field/enter': (draft, { to, foods, bombs, cargo = [] }, ctx) => {
    const { data, before } = ctx;
    const field = data.fieldById[to];
    const job = data.jobs.explore;
    if (before.fields.out || !field?.exits.some((e) => e.to === before.player.regionId))
      return ctx.reject('unknown-field');
    if (before.jobs.active) return ctx.reject('job-in-progress');
    if (!isUnlocked(before, data, job.unlock) || !isUnlocked(before, data, field.unlock))
      return ctx.reject('locked');
    if (!before.tools.equipped[job.toolSlot]) return ctx.reject('no-tool');
    const wrong = loadBlock(before, data, cargo);
    if (wrong) return ctx.reject(wrong);
    if (storageFree(before, data) + cargoVolume(data, cargo) <= 0)
      return ctx.reject('storage-full');
    if (isJobClosedByWeather(data, before.meta, before.clock.day, job.id))
      return ctx.reject('weather-closed');
    if (minutesLeftOf(before, data) < crossMinOf(before, data, to, cargo.length > 0))
      return ctx.reject('not-enough-time');
    const load: Lot[] = [];
    for (const { itemId, age, quality, qty } of cargo) {
      const same = (l: Lot) => l.age === age && l.quality === quality;
      if (!removeFromInventory(draft.inventory, itemId, qty, same))
        return ctx.reject('not-enough-items');
      addToInventory(load, itemId, qty, age, quality);
    }
    setOut(draft, ctx, to, { foods, bombs }, load);
  },
  'field/warp': (draft, { door: doorId, foods, bombs }, ctx) => {
    const { data, before } = ctx;
    const job = data.jobs.explore;
    const spot = waystones(before, data).find((w) => w.door.id === doorId);
    if (before.fields.out || !spot) return ctx.reject('unknown-field');
    if (before.jobs.active) return ctx.reject('job-in-progress');
    if (!isUnlocked(before, data, spot.field.unlock)) return ctx.reject('locked');
    if (!before.tools.equipped[job.toolSlot]) return ctx.reject('no-tool');
    if (doorOpensOn(before, data, spot.door) !== null) return ctx.reject('door-closed');
    if (isSealed(before, data, spot.door)) return ctx.reject('door-sealed');
    if (storageFree(before, data) <= 0) return ctx.reject('storage-full');
    if (isJobClosedByWeather(data, before.meta, before.clock.day, job.id))
      return ctx.reject('weather-closed');
    const { doorMin } = data.fields.params;
    if (minutesLeftOf(before, data) < crossMinOf(before, data, null, false) + doorMin)
      return ctx.reject('not-enough-time');
    const fee = warpFee(before, data, spot.door);
    if (before.player.money < fee) return ctx.reject('not-enough-money');
    spend(draft, fee);
    draft.stats['spent.waystone'] = (draft.stats['spent.waystone'] ?? 0) + fee;
    setOut(draft, ctx, spot.field.id, { foods, bombs }, []);
  },
  'field/work': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const { work } = outingOf(draft, ctx).field;
    if (!work) return ctx.reject('nothing-here');
    if (before.jobs.active) return ctx.reject('job-in-progress');
    const job = data.jobById[work.job]!;
    if (
      !isUnlocked(before, data, job.unlock) ||
      !isUnlocked(before, data, jobSite(data, job.id, work.site)!.unlock)
    )
      return ctx.reject('locked');
    if (job.toolSlot && !before.tools.equipped[job.toolSlot]) return ctx.reject('no-tool');
    if (isJobClosedByWeather(data, before.meta, before.clock.day, job.id))
      return ctx.reject('weather-closed');
    // 한 판 하고도 이웃한 곳으로 건너갈 만큼은 남아 있어야 한다
    if (minutesLeftOf(before, data) < job.hours * 60 + crossMinOf(before, data, null))
      return ctx.reject('not-enough-time');
    const { day, hour } = draft.clock;
    draft.jobs.active = { jobId: job.id, zoneId: work.site, day, hour, field: true };
    ctx.emit({ type: 'job/started', jobId: job.id, zoneId: work.site });
  },
  'job/start': (draft, { jobId, zoneId, dark }, ctx) => {
    const { night } = checkJobStart(ctx, jobId, zoneId);
    if (dark && (jobId !== ctx.data.jobs.fishing.id || !canFishDark(ctx.before, ctx.data)))
      return ctx.reject('locked');
    const { day, hour } = draft.clock;
    draft.jobs.active = {
      jobId,
      zoneId,
      day,
      hour,
      ...(night && { night }),
      ...(dark && { dark }),
    };
    ctx.emit({ type: 'job/started', jobId, zoneId });
  },
  'job/quick': (draft, { jobId, zoneId }, ctx) => {
    const { data, before } = ctx;
    const { job, rules, night } = checkJobStart(ctx, jobId, zoneId);
    if (night) return ctx.reject('not-enough-time');
    if (!isQuickUnlocked(before, data, jobId)) return ctx.reject('locked');
    const reward = quickReward(before, data, jobId, zoneId);
    if (!reward) return ctx.reject('no-recent');
    const items = [...reward.items].map(([itemId, qty]) => ({ itemId, qty }));
    // 빠른 작업에서도 가끔 레어까지는 나온다(M8-07a)
    const find = rollFind(before, data, jobId, zoneId, {
      key: [before.clock.day, before.clock.hour],
      share: data.rarity.quickShare,
      grades: ['rare'],
      can: canLand(before, data),
    });
    if (find) items.push({ itemId: find.itemId, qty: 1 });
    const finds = foundItems(data, find ? [find] : []);
    countFinds(
      draft,
      finds.map((f) => f.grade),
    );
    for (const { itemId, qty } of items) {
      addToInventory(draft.inventory, itemId, qty);
      const key = `${rules.statPrefix}${itemId}`;
      draft.stats[key] = (draft.stats[key] ?? 0) + qty;
    }
    if (reward.money > 0) {
      earn(draft, reward.money);
      draft.stats[`earned.${jobId}`] = (draft.stats[`earned.${jobId}`] ?? 0) + reward.money;
    }
    const help = roundHelp(before, data, jobId, zoneId, items, reward.money);
    addHelp(draft, help, rules.statPrefix);
    spendHours(draft, data, job.hours);
    draft.stats[`quick.${jobId}`] = (draft.stats[`quick.${jobId}`] ?? 0) + 1;
    ctx.emit({
      type: 'job/completed',
      jobId,
      zoneId,
      items: withHelp(items, help),
      ...(reward.money > 0 ? { money: reward.money + helpMoney(help) } : {}),
      ...(help.length > 0 ? { help } : {}),
      ...(finds.length > 0 ? { finds } : {}),
      hours: job.hours,
      quick: true,
    });
  },
  'job/complete': (draft, { result }, ctx) => {
    const active = draft.jobs.active;
    if (!active) return ctx.reject('no-active-job');
    const rules = jobRules(ctx.data, active.jobId);
    const rewards = rules?.rewards(ctx.before, ctx.data, result);
    if (!rewards) return ctx.reject('invalid-result');
    const consumed = [...(rewards.consume ?? [])].map(([itemId, qty]) => ({ itemId, qty }));
    // 계획이 가진 수만큼만 쓰게 하므로 모자랄 수 없다(모자라면 성과를 받지 않는다)
    for (const { itemId, qty } of consumed)
      if (!removeFromInventory(draft.inventory, itemId, qty, rewards.consumeFilter))
        return ctx.reject('invalid-result');
    if (rewards.mend) {
      const { toolId, cost, keen } = rewards.mend;
      payRepair(draft, cost);
      mendGear(draft, ctx.data, toolId, keen);
      ctx.emit({ type: 'gear/repaired', toolId, price: cost.money, byHand: true, keen });
    }
    finishRound(draft, ctx, { ...active }, rewards, consumed);
  },
  'happening/do': (draft, { part }, ctx) => {
    const { data, before } = ctx;
    if (before.jobs.active) return ctx.reject('job-in-progress');
    const def = happeningHere(before, data);
    const trade = def && happeningTrade(before, data, part);
    if (!trade) return ctx.reject('no-happening');
    if (before.happening.done.includes(part)) return ctx.reject('already-done');
    for (const { itemId, qty } of trade.give)
      if (
        !removeFromInventory(draft.inventory, itemId, qty, (l) => !isSpoiled(data, l.itemId, l.age))
      )
        return ctx.reject('not-enough-items');
    if (!hasRoomFor(before, data, part)) return ctx.reject('storage-full');
    for (const { itemId, qty } of trade.get) {
      addToInventory(draft.inventory, itemId, qty);
      draft.stats[`found.${itemId}`] = (draft.stats[`found.${itemId}`] ?? 0) + qty;
    }
    const was = before.player.reputation;
    if (trade.reputation) changeReputation(draft, data, trade.reputation);
    joinHappening(draft, part);
    ctx.emit({
      type: 'happening/done',
      id: def.id,
      part,
      given: trade.give,
      items: trade.get,
      reputation: draft.player.reputation - was,
    });
  },
  'note/take': (draft, _action, ctx) => {
    if (!bottleAt(ctx.before, ctx.data)) return ctx.reject('nothing-here');
    draft.note.held = true;
    ctx.emit({ type: 'note/taken', id: ctx.before.note.id! });
  },
  'note/dig': (draft, { x, y }, ctx) => {
    const { before, data } = ctx;
    const { id, held, found } = before.note;
    if (!id || !held || before.jobs.active) return ctx.reject('nothing-here');
    const r = digAt(before, data, x, y);
    if (r !== 'found') return ctx.emit({ type: 'note/dug', near: r === 'near' });
    const { money, items } = noteGift(before, data, id);
    const { out } = draft.fields;
    if (out) intoBag(draft, data, items);
    else {
      const size = items.reduce((n, i) => n + i.qty * data.itemById[i.itemId]!.volume, 0);
      if (size > storageFree(before, data)) return ctx.reject('storage-full');
      for (const { itemId, qty } of items) {
        addToInventory(draft.inventory, itemId, qty);
        draft.stats[`found.${itemId}`] = (draft.stats[`found.${itemId}`] ?? 0) + qty;
      }
    }
    earn(draft, money);
    draft.note = {
      id: null,
      held: false,
      day: before.clock.day + data.notes.restDays,
      found: [...found, id],
    };
    const prize = data.notes.prizes.find((p) => p.after === found.length + 1)?.id ?? null;
    ctx.emit({ type: 'note/found', id, money, items, prize });
  },
  'job/cancel': (draft, _action, ctx) => {
    const active = draft.jobs.active;
    if (!active) return ctx.reject('no-active-job');
    draft.jobs.active = null;
    ctx.emit({ type: 'job/cancelled', jobId: active.jobId });
  },
} satisfies Partial<HandlerTable>;

const handlers: Partial<HandlerTable> = { ...early };
/** 뒤에 받은 일들을 더한다 */
export function addHandlers(late: Omit<HandlerTable, keyof typeof early>): void {
  Object.assign(handlers, late);
}

/** 일이 끝난 뒤 덧붙여 적는 것(그림일기, M9-50a). 뒤에 받은 일들과 함께 온다 */
type Keeper = (before: GameState, after: GameState, data: GameData) => GameState;
let keep: Keeper = (_, after) => after;
export const setKeeper = (next: Keeper): void => {
  keep = next;
};

export function reduce(state: GameState, action: Action, content: GameData): ReduceResult {
  const data = withOwn(state, content);
  const events: GameEvent[] = [];
  const ctx: HandlerContext = {
    data,
    before: state,
    emit: (event) => events.push(event),
    reject: (reason) => {
      throw new ActionRejected(reason);
    },
  };
  const handler = handlers[action.type] as Handler<Action> | undefined;
  if (!handler) throw new Error(`아직 받지 않은 일입니다: ${action.type}`);
  try {
    if (state.fields.out && !FIELD_ACTIONS.test(action.type)) ctx.reject('in-field');
    if (state.fields.out?.abyss && /^field/.test(action.type) && !DEEP_ACTIONS.test(action.type))
      ctx.reject('nothing-here');
    if (state.jobs.active?.field && action.type.startsWith('field/')) ctx.reject('job-in-progress');
    const next = produce(state, (draft) => {
      handler(draft, action, ctx);
      boostEarned(state, draft, data, action.type);
      gainXp(state, draft, data, events);
      spreadFame(state, draft, data, events);
      befriend(state, draft, data, events);
      gatherClues(state, draft, data, events);
      const logged = events.filter(isLoggable);
      if (logged.length > 0) {
        draft.log.push(...logged);
        if (draft.log.length > LOG_LIMIT) draft.log.splice(0, draft.log.length - LOG_LIMIT);
      }
    });
    return { state: next === state ? next : keep(state, next, data), events };
  } catch (error) {
    if (error instanceof ActionRejected) {
      return {
        state,
        events: [{ type: 'action/rejected', action: action.type, reason: error.reason }],
      };
    }
    throw error;
  }
}
