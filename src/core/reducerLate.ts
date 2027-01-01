/**
 * 창·판·필드에서만 하는 일들. 첫 화면을 가볍게 하려고 나눴다: src/ui/chunks.tsx가 창·판·필드 묶음과 함께 받는다.
 * 첫 화면 코드에서 부르는 일은 reducerBase.ts의 early에 둔다(scripts/first-screen.test.ts가 지킨다).
 */
import { canRiver, KIT_PET, lastRoom, riverFish, riverMarks, riverWins } from './river';
import { canRod, goodBag, packBag, rodAt, rodBag, rodDone, rodFind, rodMarks } from './rod';
import { canSled, goodHats, packHats, sledBest, sledFind, sledMarks, sledRides } from './sled';
import { canFlick, flickFoes, flickPrize, flickStones } from './flick';
import { winTogether } from './nod';
import { bigPay, bigValid, goredTo, HAULED, hurtNow, wildOf, type BigLoad } from './wild';
import { growPup, pupBlock, rememberWin } from './pupGrow';
import { anyHurt, cureOf, healBlock, healed, isDown, restPets } from './petHeal';
import {
  animalDef,
  flowerDef,
  fruitOn,
  FULL_HEARTS,
  giftOf,
  groveGoods,
  heartsOf,
  honeyIn,
  isGroveOpen,
  likes,
  maxLove,
  scionsFor,
  treeDef,
  type Animal,
} from './grove';
import {
  addHandlers,
  setKeeper,
  outingOf,
  passMinutes,
  crossTo,
  foundItems,
  addHelp,
  withHelp,
  type HandlerContext,
  finishRound,
  type HandlerTable,
  type early,
} from './reducerBase';
/**
 * reduce(state, action, data) → { state, events }
 * 모든 상태 변경은 여기를 지난다. 처리기는 immer draft를 고치고, 이벤트를 내보내거나 거부한다.
 * 거부된 액션은 상태를 그대로 두고 'action/rejected' 이벤트 하나만 돌려준다.
 */
import {
  dishTraits,
  isPatron,
  judgeDish,
  tavernBlock,
  tavernGuests,
  tavernPay,
  tavernRumor,
} from './tavern';
import {
  auctionBlock,
  auctionSeed,
  feudBlock,
  LOT_COUNT,
  lotsInside,
  MAX_SCORE,
  pickLots,
  warSeason,
} from './feud';
import { newNicknames } from './nicknames';
import { noteSaid } from './talk';
import { cartData } from '../data/cart';
import { CART_MARKET, cartBlock, cartRoutes, packCart, sackOf } from './cart';
import { cardBlock, cardRival, isDeckReady } from './cards';
import { examBlock } from './exams';
import { giveBlock, givenNow, nextNight, WATCH_LIGHTS, watchBlock, watchLevel } from './watchNight';
import { buyPart, outfitOf, outfitOpen, ownsPart, partPrice } from './outfit';
import { cleanName, findCoat, hatchNest, makeNest, nestBlock } from './petNest';
import {
  cherish,
  learn,
  equipBlock,
  gearCost,
  gemGift,
  goalBlock,
  makeGearBlock,
  playBlock,
  showBlock,
  showPay,
  wearGear,
} from './petSkills';
import { RECORD, STAT } from './statIds';
import { current } from 'immer';
import type { DoorDef, GameData } from '../data';
import { isFreshStart, type GameState } from './state';
import { capRoom, isBankUnlocked, isTermUnlocked } from './bank';
import { addToInventory, removeFromInventory } from './inventory';
import { itemCount } from './selectors';
import { fuse, fuseBlock, raise, raiseBlock, sendAllBlock, sendOff } from './essence';
import { promote, promoteBlock, promoteItems, promoteMeal, promotesTo } from './petUp';
import {
  CLUES,
  harvestSight,
  isFullMatch,
  learnClues,
  rollLegend,
  searchSight,
  settleSight,
} from './legends';
import {
  statValue,
  isUnlocked,
  nextGrade,
  priced,
  promotionBlock,
  unlocksBetween,
} from './progression';
import { shelfLuck, shelfRoom } from './shelf';
import {
  addSalePressure,
  isBuyable,
  isSpoiled,
  MARKET_FROZEN_FLAG,
  quoteBuy,
  quoteSale,
} from './market';
import { canStore, canStoreVolume, storageFree } from './storage';
import { SETTLE_STEPS } from './settlement';
import {
  canSpendHours,
  earn,
  minutesLeftOf,
  settleDay,
  spend,
  spendHours,
  spendMinutes,
} from './time';
import { innBlock, innRival } from './inn';
import {
  backBlock,
  backedStage,
  guestsOf,
  headNeighbors,
  isGrandOpen,
  isHouseOpen,
  loadRun,
  merchantsFor,
  sendBlock,
  touches,
} from './trade';
import { wandererBlock, wandererNow, wandererOf } from './wanderers';
import { ringBlock, ringMaster } from './ring';
import { cellBlock, nextWiden, putBlock } from './homeRoom';
import { fairBlock, fairLevel, fairToday, matchOf } from './fair';
import { canSwap } from './fame';
import { failQuest, isQuestBoardUnlocked, questBoard } from './quests';
import { MUSEUM_STEPS, museumFame } from './museum';
import { changeReputation } from './reputation';
import { borrowRoom, isLoanUnlocked, loanOwed } from './loan';
import { closeShop, currentSpot, isShopUnlocked, maxShopPrice } from './shop';
import {
  apprenticeRecipes,
  candidates,
  hasStory,
  isBonded,
  isWorkersUnlocked,
  maxWorkers,
} from './workers';
import {
  canStoreHarvest,
  freePlots,
  findOpens,
  harvestYield,
  seedBlock,
  sproutFinds,
  strainOf,
  canGrow,
  isFarmUnlocked,
  ripePlantings,
  sowCost,
  canMix,
  graftBlock,
  pairFor,
  rollGraft,
} from './farm';
import { recordFinds } from './rarity';
import { arrangePosts, orderBlock, postBlock, putAtPost, unpost } from './posts';
import { mendGear, payRepair, repairBlock, repairCost, settleWear } from './repair';
import { recordCraftSale, usableLot } from './workshop';
import { arriveAt, cargoVolume, planTrip, travel, tripBlock } from './region';
import { cryBlock } from './cry';
import { flewToday, skyBlock, skyIsles } from './petSky';
import { doFavor, petFavorBlock } from './petFavor';
import { eggBlock, feedEgg, petOfEgg } from './eggs';
import {
  crossMinOf,
  isDusk,
  openRoad,
  roadBlocks,
  roadChoices,
  roadFoe,
  roadNow,
  takeRoad,
} from './road';
import { pathTier } from './paths';
import { putSoul, soulBlock } from './soulGear';
import { canEvolve, EVO_STAT, evoOf } from './evolve';
import { bodyToday, brewOf, noteBrew } from './mealBody';
import { gemBlock, gemsIn, gemUse, pairOf, pairRecord } from './gems';
import {
  alloyBlock,
  awakenBlock,
  alloyCost,
  engraveBlock,
  engraveCost,
  gearPlus,
  isLent,
  isGear,
  madeItems,
  makeBlock,
  meldBlock,
  meldCost,
  upgradeBlock,
  toolPrice,
  upgradeCost,
  useIngredients,
} from './gear';
import { baitDef } from './jobs/fishing';
import { KNOWS_BAIT, KNOWS_SKY, lordBlock, lordOf, lordSize, lordSkyToday } from './lords';
import { forgeBlock, forgeCost, forgedShape, forgeSeed } from './forge';
import {
  currentFavor,
  favorBlock,
  giveFavor,
  isFavorHeard,
  neighborRecord,
  neighborsHere,
  NEW_NEIGHBOR,
  showable,
  untoldHeart,
} from './neighbors';
import {
  dishOf,
  groupOf,
  makeFirePlan,
  picksValue,
  replayFire,
  tierFor,
  eatBlock,
  feastTier,
  relished,
  planCook,
  secretRecord,
  todaysMeal,
  type Ingredient,
} from './cooking';
import { forgetBlock, freeOwnSlot, makeOwn, OWN_FIRE, ownSlotOf, renamed } from './ownDish';
import { isFury, isOwnSky, isSealed } from './hunts';
import { rollHappening } from './happenings';
import { affairBlock, affairHere, affairShare, rollAffair } from './affairs';
import { rollNote } from './notes';
import { bigToHelp } from './bigWeather';
import { wayHere } from './ways';
import { CASE_STARS, caseHere } from './cases';
import { frostAfter, frostBlock } from './frost';
import { feastBlock, feastGuests, feastPrice } from './feast';
import { FEAST } from '../data/feast';
import { canSail, cargoBlock, cargoPay, cargoToday, clearFog, dealBlock, dealToday } from './sail';
import { isleById, SAIL } from '../data/sail';
import { palaceBlock } from './palace';
import { canCarry, RUINS, sandAfter, sandBlock, sandSwap, swapBlock, wentToday } from './sand';
import { SAND } from '../data/sand';
import { feteOn, greetBlock, isFreeGift } from './fete';
import { keepDiary } from './diary';
import { isCourtOpen, judged, pickNow } from './court';
import { caseNow } from './courtCases';
import { BOX, eveFavor, eveNow, isFetched, soothe, soupReady, yardNow } from './together';
import { togetherData } from '../data/together';
import { FIRST_PAGE, folkCall, STALL_TALE, stallCalls, WALL_TALE } from './folk';
import { MADE_KINDS, markLost, markWon, rivalNow } from './rivals';
import { folkData } from '../data/folk';
import { fairDeals, nightBlock, nightRival, wrestleGift } from './night';
import { trailRecord } from './explore';
import { secretFullOn, secretHere, secretKey, secretLoot, secretOpen } from './secrets';
import {
  ABYSS_BOSS,
  abyssStarts,
  isLordFloor,
  isBossRoom,
  TRIAL_STAT,
  trialLeft,
  trialMinutes,
  trialWins,
  LORD_STAT,
  lordBeaten,
  boonOffer,
  boonSum,
  floorEssence,
  floorFoes,
  isAbyssOpen,
  isFloorClear,
  startPicks,
} from './abyss';
import { denOf } from './abyssDens';
import {
  applyFight,
  healOf,
  type FightResult,
  doorBeaten,
  doorBoss,
  doorOpensOn,
  intoBag,
  maxHpOf,
  openField,
  packable,
  petHere,
} from './field';
import {
  assetBlock,
  assetPrice,
  deliverable,
  ENDING_FLAG,
  finaleDay,
  hasAsset,
  NEW_PROJECT,
  projectBlock,
  projectMoneyLeft,
  takeForNeed,
  tryStart,
} from './works';
import {
  addPet,
  knewPet,
  soarOf,
  feedBlock,
  treatBlock,
  treatWay,
  foodValue,
  giveGift,
  growPet,
  harvestHelp,
  bestTeam,
  joinBlock,
  leadWith,
  mealSlots,
  tonicBlock,
  widen,
  petCap,
  petOf,
  petsOf,
  nextYard,
  rollPets,
  foodXp,
  yardBlock,
} from './pets';
import { cheatFlag } from './cheats';
import { autoSpend, levelProgress, pointsLeft, xpForLevel } from './growth';
import { deriveRng } from './rng';

/** 이긴 자리에서 펫이 따라나서면 알린다(M8-08e) */
/**
 * 최종 보스에게서 깨어난 채로 얻는 전설 장비(M8-06d). 제 하늘이면 확률이 높고, 못 얻을 때마다 그만큼 쌓인다.
 * 이미 벼려 둔 것이면 그것이 깨어난다
 */
function winAwake(draft: GameState, ctx: HandlerContext, door: DoorDef): void {
  const { data, before } = ctx;
  const tool = data.tools.find((x) => x.awake && isGear(data, x) && x.made?.door === door.id);
  if (!tool || before.gear.awake.includes(tool.id)) return;
  const { base, sky } = data.gear.awake.drop;
  const rate = isOwnSky(before, data, door) ? sky : base;
  const chance = rate + (before.gear.awakeMiss[tool.id] ?? 0);
  const { day, hour, minute } = before.clock;
  const rng = deriveRng(before.meta.seed, 'gear.awake', day, hour, `${door.id}.${minute}`);
  if (rng.next() * 100 >= chance) {
    draft.gear.awakeMiss[tool.id] = chance;
    return;
  }
  delete draft.gear.awakeMiss[tool.id];
  if (!draft.tools.owned.includes(tool.id)) draft.tools.owned.push(tool.id);
  draft.gear.awake.push(tool.id);
  ctx.emit({ type: 'gear/awakened', toolId: tool.id, by: 'boss' });
}

function meetByFight(draft: GameState, ctx: HandlerContext, foeId: string, ownSky = false): void {
  for (const { def, own } of rollPets(draft, ctx.data, foeId, ownSky)) {
    if (!own) {
      const itemId = def.from!.egg!;
      intoBag(draft, ctx.data, [{ itemId, qty: 1 }]);
      ctx.emit({ type: 'pet/egg', petId: def.id, itemId });
      continue;
    }
    draft.fields.out!.met.push({ petId: own.kind, friend: true });
    ctx.emit({
      type: 'pet/joined',
      petId: own.kind,
      no: own.no,
      attr: own.attr,
      follows: draft.pets.with.slice(0, ctx.data.pets.company).includes(own.no),
    });
  }
}

/** 하루를 정산하고 새날의 일을 정한다 */
function endDay(draft: GameState, ctx: HandlerContext): void {
  for (const event of settleDay(draft, ctx.data, SETTLE_STEPS)) ctx.emit(event);
  draft.happening = rollHappening(draft, ctx.data);
  draft.affair = rollAffair(draft, ctx.data);
  draft.note = rollNote(draft, ctx.data);
  draft.night.at = null;
}

/** 창고에서 꺼내 쓰고 쓴 것으로 적는다 */
const eatFrom = (draft: GameState, data: GameData) => (itemId: string, qty: number) => {
  if (itemId === BOX) {
    draft.together.box = draft.clock.day;
    return true;
  }
  if (!removeFromInventory(draft.inventory, itemId, qty, (l) => usableLot(data, l))) return false;
  const { used } = draft.fields.out!;
  used[itemId] = (used[itemId] ?? 0) + qty;
  return true;
};

/** 펫이 처음 쓰러지면 달래가 보따리에 넣어 둔 부활약이 나온다(M9-73) */
function firstDown(draft: GameState, ctx: HandlerContext): void {
  const down = petsOf(draft, ctx.data).find((p) => isDown(p.own));
  if (!down || draft.stats[DOWN_STAT]) return;
  draft.stats[DOWN_STAT] = 1;
  const itemId = cureOf(down);
  addToInventory(draft.inventory, itemId, 1);
  ctx.emit({ type: 'pet/first-down', no: down.own.no, itemId });
}
const DOWN_STAT = 'pet.down';

/** 나가서 싸우고 끝까지 서 있던 강아지는 이긴 적을 기억한다(M9-75) */
function remember(draft: GameState, ctx: HandlerContext, result: FightResult, foes: string[]) {
  if (result.outcome !== 'won') return;
  const stood = (result.mates ?? []).filter((m) => m.out && m.hp > 0).map((m) => m.no);
  for (const deed of rememberWin(draft, foes, stood)) ctx.emit({ type: 'pet/deed', ...deed });
  for (const no of winTogether(draft, stood)) ctx.emit({ type: 'pet/nod', no });
}

/** 싸움의 결과를 적고, 무기의 갈래가 한 단 자랐으면 알린다(M9-20b) */
function fought(draft: GameState, ctx: HandlerContext, ...rest: Tail<typeof applyFight>) {
  const { data } = ctx;
  const tiers = () => data.gear.paths.list.map((x) => pathTier(draft, data, x.id));
  const before = tiers();
  const wrong = applyFight(draft, data, ...rest);
  if (!wrong) firstDown(draft, ctx);
  if (!wrong)
    tiers().forEach((tier, i) => {
      if (tier > before[i]!)
        ctx.emit({ type: 'gear/skilled', pathId: data.gear.paths.list[i]!.id, tier });
    });
  return wrong;
}
type Tail<F> = F extends (draft: GameState, data: GameData, ...rest: infer R) => unknown
  ? R
  : never;

/** 마을에 닿는다. 배낭을 창고에 풀고 나들이를 탐험 한 판으로 셈한다. 한 일이 없으면 판으로 치지 않는다 */
function comeHome(
  draft: GameState,
  ctx: HandlerContext,
  /** 쓰러졌으면 그 자리 */
  fell: readonly [number, number] | null,
  big?: BigLoad,
): void {
  const lost = fell !== null;
  // 산삼을 지고 쓰러지면 뭉개져 약으로 쓸 수밖에 없다
  const brewed = lost && big && { ...big, how: 'brew' as const };
  const given = brewed
    ? bigValid(ctx.before, outingOf(draft, ctx).field, brewed) && brewed
    : !lost && big;
  const money = given ? haulBig(draft, ctx, given) : 0;
  const { out, field } = outingOf(draft, ctx);
  const { data } = ctx;
  const list = (r: Record<string, number>) =>
    Object.entries(r).map(([itemId, qty]) => ({ itemId, qty }));
  const { bag, used, met, fights, minutes, won, rare, load, haul, wear } = current(out);
  draft.fields.out = null;
  // 쓰러지면 그 나들이에서 얻은 것만 보따리로 남는다. 가져간 것은 잃지 않는다
  const left = lost && (Object.keys(bag).length > 0 || haul.length > 0);
  const fieldId = out.abyss ? data.abyss.at : field.id;
  if (left)
    draft.fields.bundles.push({
      no: Math.max(0, ...draft.fields.bundles.map((b) => b.no)) + 1,
      field: fieldId,
      at: [fell[0], fell[1]],
      day: draft.clock.day,
      bag,
      haul,
    });
  else for (const l of haul) addToInventory(draft.inventory, l.itemId, l.qty, l.age, l.quality);
  for (const l of load) addToInventory(draft.inventory, l.itemId, l.qty, l.age, l.quality);
  if (lost || fights > 0 || Object.keys(wear).length > 0)
    for (const toolId of settleWear(draft, wear)) ctx.emit({ type: 'gear/broke', toolId });
  if (!lost && !money && fights === 0 && met.length === 0 && Object.keys(bag).length === 0) return;
  const { day, hour } = draft.clock;
  // 산길을 이어 걸었으면 우두머리를 이긴 산길, 아니면 마지막에 걸은 산길의 판이다
  const siteId = won?.site ?? field.site;
  const known = data.fieldsBySite[siteId]!.filter((f) => draft.fields.days[f.id]).length;
  finishRound(
    draft,
    ctx,
    { jobId: data.jobs.explore.id, zoneId: siteId, day, hour },
    {
      items: new Map(lost ? [] : Object.entries(bag)),
      money,
      trip: {
        siteId,
        reached: known,
        won: !!won,
        rare: !lost && rare && !!bag[data.trailById[siteId]!.rare],
        lost,
      },
      ...(fights > 0 && { stats: { 'explore.fights': fights } }),
    },
    list(used),
    { hours: Math.round((minutes / 60) * 10) / 10, met, firstWin: !!won?.first },
  );
  if (!lost) return;
  // 쑥뜸을 받았으면 그 자리에서 털고 일어난다. 업힐 일이 없고 시간도 안 간다
  const up = statValue(ctx.before, data, STAT.exploreTonic) > 0;
  const fetched = !up && isFetched(draft);
  const first = fetched && draft.together.carried === 0;
  if (first) draft.together.carried = day;
  const healed = fetched ? soothe(draft) : 0;
  ctx.emit({ type: 'field/fell', fieldId, left, up, fetched, first, healed });
}

/** 산삼을 지고 마을에 들어섰다(M9-98). 약은 배낭에 담고, 넉살이 준 돈을 돌려준다 */
function haulBig(draft: GameState, ctx: HandlerContext, { spots, how }: BigLoad): number {
  const { data } = ctx;
  const { field } = outingOf(draft, ctx);
  const def = field.owner!;
  const r = wildOf(draft, field.id);
  const roots = def.roots.map((_, i) => (spots.includes(i) ? draft.clock.day : (r.roots[i] ?? 0)));
  draft.fields.wild[field.id] = { ...r, seen: r.seen || draft.clock.day, roots };
  draft.stats[HAULED] = (draft.stats[HAULED] ?? 0) + spots.length;
  if (how === 'sell') return bigPay(def, spots.length);
  intoBag(draft, data, [{ itemId: def.brew.item, qty: def.brew.qty * spots.length }]);
  return 0;
}

/** 끝없는 굴의 적과 싸운 결과(M8-11a). 싸움에는 시간이 들지 않고, 한 층 내려갈 때 든다 */
function fightDeep(
  draft: GameState,
  ctx: HandlerContext,
  index: number,
  result: FightResult,
  boss: boolean,
): void {
  const { data, before } = ctx;
  const { out } = outingOf(draft, ctx);
  const run = out.abyss!;
  const foe = floorFoes(before, data).find((f) => f.index === index);
  if (!foe || run.beaten.includes(index) || boss !== isBossRoom(data, run))
    return ctx.reject('nothing-here');
  const den = denOf(before, data, run);
  if ((result.gold && den !== 'gold') || (result.fell && den !== 'crumble'))
    return ctx.reject('invalid-result');
  const wrong = fought(draft, ctx, result, eatFrom(draft, data), boss ? 'boss' : 'foe');
  if (wrong) return ctx.reject(wrong);
  remember(draft, ctx, result, [foe.foeId]);
  const won = result.outcome === 'won';
  // 금딱지 하나마다 그 층 전리품의 4분의 1이 더 든다. 떨어졌으면 줍지 못한다
  const loot = result.fell
    ? []
    : foe.loot.map((l) => ({ ...l, qty: Math.round(l.qty * (1 + (result.gold ?? 0) / 4)) }));
  if (won) {
    run.beaten.push(index);
    intoBag(draft, data, loot);
    if (boss) out.fights += 1;
  }
  ctx.emit({
    type: 'field/fought',
    foeId: foe.foeId,
    outcome: result.outcome,
    items: won ? loot : [],
    scroll: false,
    ...(boss && { door: ABYSS_BOSS, rank: 'boss' as const }),
  });
  const [hx, hy] = data.abyss.hole;
  if (!won) return comeHome(draft, ctx, [hx, hy + 62]);
  if (run.trial !== null) {
    run.trial += result.hits ?? 0;
    return passTrial(draft, ctx, run.floor, run.trial);
  }
  if (!isFloorClear(draft, data)) return;
  const best = run.floor > draft.fields.abyss;
  if (best) draft.fields.abyss = run.floor;
  const essence = boss ? floorEssence(data, run.floor) : null;
  if (essence) {
    const { grade, qty } = essence;
    draft.pets.essence[grade] = (draft.pets.essence[grade] ?? 0) + qty;
    healBy(draft, data, data.abyss.rest.boss);
  }
  // 다섯 층마다의 큰 놈을 이기면 그 반만큼 낫는다
  else if (run.floor % data.abyss.mark === 0) healBy(draft, data, data.abyss.rest.boss / 2);
  // 초최종 보스는 이길 때마다 해 조각을 토해 낸다. 배낭이 아니라 창고로 바로 간다
  const prize = isLordFloor(data.abyss, run.floor)
    ? { itemId: data.abyss.lord.prize, qty: run.floor / data.abyss.lord.every }
    : null;
  const first = !!prize && !lordBeaten(draft);
  if (prize) {
    addToInventory(draft.inventory, prize.itemId, prize.qty);
    draft.stats[LORD_STAT] = (draft.stats[LORD_STAT] ?? 0) + 1;
  }
  ctx.emit({
    type: 'abyss/cleared',
    floor: run.floor,
    best,
    ...(essence && { essence: { grade: essence.grade, qty: essence.qty } }),
    ...(prize && { prize, first }),
  });
  // 무너지는 방에서 떨어지면 힘을 고르지 못하고 바로 다음 층이다. 시간이 모자라면 비운 것으로만 친다
  if (result.fell && minutesLeftOf(draft, data) >= data.abyss.floorMin) goDown(draft, ctx);
}

/** 한 층 아래로 */
function goDown(draft: GameState, ctx: HandlerContext): void {
  const { data } = ctx;
  const run = draft.fields.out!.abyss!;
  passMinutes(draft, data, data.abyss.floorMin);
  run.floor += 1;
  run.beaten = [];
  healBy(
    draft,
    data,
    run.trial === null
      ? data.abyss.rest.down + boonSum(draft, data, 'spring')
      : data.abyss.trial.rest,
  );
  ctx.emit({ type: 'abyss/entered', floor: run.floor });
}

/** 이어 달리기에서 하나를 이겼다. 다섯째면 기록을 남기고, 처음이면 무지개 옷을 입는다 */
function passTrial(draft: GameState, ctx: HandlerContext, n: number, hits: number): void {
  const { stats } = draft;
  const won = n >= ctx.data.abyss.trial.foes.length;
  const first = won && trialWins(draft) === 0;
  const best = won && (first || hits < stats[TRIAL_STAT.best]!);
  if (won) stats[TRIAL_STAT.wins] = trialWins(draft) + 1;
  if (best) stats[TRIAL_STAT.best] = hits;
  if (first) stats[TRIAL_STAT.robe] = 1;
  ctx.emit({ type: 'trial/passed', n, hits, won, best, first });
}

/** 최대 체력의 이만큼 낫는다 */
function healBy(draft: GameState, data: GameData, share: number): void {
  const out = draft.fields.out!;
  const max = maxHpOf(draft, data);
  out.hp = Math.min(max, out.hp + Math.round(max * share));
  restPets(draft, data);
}

/** 힘 하나를 얻는다. 체력이 늘면 는 만큼 바로 낫는다 */
function takeBoon(draft: GameState, ctx: HandlerContext, id: string): void {
  if (!boonOffer(ctx.before, ctx.data).some((b) => b.id === id)) return ctx.reject('nothing-here');
  const out = draft.fields.out!;
  const was = maxHpOf(draft, ctx.data);
  out.abyss!.boons.push(id);
  out.hp += maxHpOf(draft, ctx.data) - was;
}

/** 다 된 음식을 담는다. 넉넉한 손(명장 시험)을 배웠으면 하루 첫 음식은 두 그릇이다 */
function serve(draft: GameState, ctx: HandlerContext, item: string, tier: number): number {
  const { data, before } = ctx;
  const { day } = before.clock;
  let bowls = 1;
  if (before.exams.doubled !== day) {
    bowls += Math.round(statValue(before, data, STAT.cookingDouble));
    if (bowls > 1) draft.exams.doubled = day;
  }
  addToInventory(draft.inventory, item, bowls, 0, tier);
  return bowls;
}

/** 솥에 넣을 재료를 창고에서 덜고 그 물건들을 돌려준다 */
function potItems(draft: GameState, picks: readonly Ingredient[], ctx: HandlerContext): string[] {
  const { data, before } = ctx;
  if (!isUnlocked(before, data, data.cooking.unlock)) return ctx.reject('locked');
  if (before.jobs.active) return ctx.reject('job-in-progress');
  if (picks.length !== data.cooking.slots) return ctx.reject('invalid-amount');
  for (const p of picks) {
    if (!groupOf(data, p.itemId)) return ctx.reject('unknown-item');
    if (isSpoiled(data, p.itemId, p.age)) return ctx.reject('spoiled');
    const same = (l: { age: number; quality: number }) =>
      l.age === p.age && l.quality === p.quality;
    if (!removeFromInventory(draft.inventory, p.itemId, 1, same))
      return ctx.reject('not-enough-items');
  }
  return picks.map((p) => p.itemId);
}

/** 뒤뜰에서 할 수 있는 때인지 보고 초안을 돌려준다 */
function groveDraft(draft: GameState, ctx: HandlerContext): GameState {
  if (!isGroveOpen(ctx.before, ctx.data)) return ctx.reject('locked');
  if (ctx.before.player.regionId !== ctx.data.farm.region) return ctx.reject('wrong-region');
  if (ctx.before.jobs.active) return ctx.reject('job-in-progress');
  return draft;
}

function fonder(ctx: HandlerContext, a: Animal, love: number, liked: boolean): void {
  const was = heartsOf(ctx.data, a);
  a.love = Math.min(maxLove(ctx.data), a.love + love);
  const hearts = heartsOf(ctx.data, a);
  ctx.emit({ type: 'grove/closer', id: a.id, liked, hearts, up: hearts > was });
}

export const late: Omit<HandlerTable, keyof typeof early> = {
  'abyss/enter': (draft, { floor }, ctx) => {
    const { data, before } = ctx;
    const { out } = outingOf(draft, ctx);
    if (out.abyss || out.at !== data.abyss.at) return ctx.reject('nothing-here');
    if (!isAbyssOpen(before, data) || !abyssStarts(before, data).includes(floor))
      return ctx.reject('locked');
    if (minutesLeftOf(before, data) < data.abyss.floorMin) return ctx.reject('not-enough-time');
    passMinutes(draft, data, data.abyss.floorMin);
    const { day } = before.clock;
    out.abyss = { floor, day, boons: [], picks: startPicks(data, floor), beaten: [], trial: null };
    ctx.emit({ type: 'abyss/entered', floor });
  },
  'abyss/trial': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const { out } = outingOf(draft, ctx);
    if (out.abyss || out.at !== data.abyss.at) return ctx.reject('nothing-here');
    if (trialLeft(before, data).length > 0) return ctx.reject('locked');
    if (minutesLeftOf(before, data) < trialMinutes(data)) return ctx.reject('not-enough-time');
    passMinutes(draft, data, data.abyss.floorMin);
    out.abyss = { floor: 1, day: before.clock.day, boons: [], picks: 0, beaten: [], trial: 0 };
    ctx.emit({ type: 'abyss/entered', floor: 1 });
  },
  'self/robe': (draft, { on }, ctx) => {
    if (trialWins(ctx.before) === 0) return ctx.reject('locked');
    draft.stats[TRIAL_STAT.robe] = on ? 1 : 0;
  },
  'self/shadow': (draft, { won, left }, ctx) => {
    if (!canEvolve(ctx.before, ctx.data)) return ctx.reject('locked');
    if (!Number.isInteger(left) || left < 0 || left > 100) return ctx.reject('invalid-result');
    draft.stats[EVO_STAT.shadow] = Math.min(draft.stats[EVO_STAT.shadow] ?? 100, left);
    if (won) draft.stats[EVO_STAT.done] = 1;
  },
  'self/plain': (draft, { on }, ctx) => {
    if (evoOf(ctx.before) === 0) return ctx.reject('locked');
    draft.stats[EVO_STAT.plain] = on ? 1 : 0;
  },
  'abyss/pick': (draft, { boon }, ctx) => {
    const run = outingOf(draft, ctx).out.abyss;
    if (!run?.picks) return ctx.reject('nothing-here');
    takeBoon(draft, ctx, boon);
    run.picks -= 1;
  },
  'abyss/down': (draft, { boon }, ctx) => {
    const { data, before } = ctx;
    const run = outingOf(draft, ctx).out.abyss;
    if (!run || run.picks > 0 || !isFloorClear(before, data)) return ctx.reject('nothing-here');
    if (minutesLeftOf(before, data) < data.abyss.floorMin) return ctx.reject('not-enough-time');
    const { trial } = data.abyss;
    if (run.trial !== null) {
      if (boon !== null || run.floor >= trial.foes.length) return ctx.reject('nothing-here');
    } else if (boon !== null) takeBoon(draft, ctx, boon);
    else if (boonOffer(before, data).length > 0) return ctx.reject('nothing-here');
    goDown(draft, ctx);
  },
  'abyss/up': (draft, _action, ctx) => {
    const { out } = outingOf(draft, ctx);
    if (!out.abyss) return ctx.reject('nothing-here');
    out.abyss = null;
    out.hp = Math.min(out.hp, maxHpOf(draft, ctx.data));
  },
  'self/spend': (draft, { stat, qty }, ctx) => {
    if (!Number.isInteger(qty) || qty <= 0) return ctx.reject('invalid-amount');
    if (!ctx.data.level.stats.some((s) => s.id === stat)) return ctx.reject('unknown-stat');
    // 판 계획이 능력치를 본다
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    if (qty > pointsLeft(ctx.before, ctx.data)) return ctx.reject('no-points');
    draft.self.points[stat] += qty;
    ctx.emit({ type: 'self/spent', stat, qty, points: draft.self.points[stat] });
  },
  'self/reset': (draft, _action, ctx) => {
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    for (const s of ctx.data.level.stats) draft.self.points[s.id] = 0;
    draft.self.auto = false;
    ctx.emit({ type: 'self/reset' });
  },
  'self/auto': (draft, { on }, ctx) => {
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    draft.self.auto = on;
    if (on) autoSpend(draft, ctx.data);
    ctx.emit({ type: 'self/auto', on });
  },
  'pin/set': (draft, { pin }, { data, reject }) => {
    const known = { tool: data.toolById, plus: data.toolById, awake: data.toolById };
    const all = { ...known, work: data.projectById, pet: data.petById };
    if (pin && !all[pin.kind][pin.id]) return reject('unknown-tool');
    draft.pin = pin;
  },
  'tool/equip': (draft, action, ctx) => {
    const tool = ctx.data.toolById[action.toolId];
    if (!tool) return ctx.reject('unknown-tool');
    if (!draft.tools.owned.includes(tool.id)) return ctx.reject('tool-not-owned');
    // 판 계획이 장착 도구로 정해지므로 판 도중에는 바꿀 수 없다
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    if (isLent(draft, tool.id)) return ctx.reject('tool-lent');
    const previous = draft.tools.equipped[tool.slot] ?? null;
    if (previous === tool.id) return;
    draft.tools.equipped[tool.slot] = tool.id;
    ctx.emit({
      type: 'tool/equipped',
      slotId: tool.slot,
      toolId: tool.id,
      previousToolId: previous,
    });
  },
  'tool/unequip': (draft, { slotId }, ctx) => {
    const toolId = ctx.before.tools.equipped[slotId];
    if (!ctx.data.slotById[slotId]?.optional || !toolId) return ctx.reject('unknown-tool');
    if (ctx.before.jobs.active) return ctx.reject('job-in-progress');
    delete draft.tools.equipped[slotId];
    ctx.emit({ type: 'tool/unequipped', slotId, toolId });
  },
  'outfit/buy': (draft, { setId, part }, ctx) => {
    const { data, before } = ctx;
    const set = outfitOf(data, setId);
    if (!set) return ctx.reject('unknown-tool');
    if (ownsPart(before, setId, part)) return ctx.reject('already-owned');
    if (!outfitOpen(before, data, set)) return ctx.reject('locked');
    if (before.jobs.active) return ctx.reject('job-in-progress');
    const price = partPrice(before, data, set, part);
    if (before.player.money < price) return ctx.reject('not-enough-money');
    spend(draft, price);
    draft.stats['spent.tools'] = (draft.stats['spent.tools'] ?? 0) + price;
    buyPart(draft, setId, part);
    ctx.emit({ type: 'outfit/bought', setId, part, price });
  },
  'outfit/auto': (draft, { on }) => {
    draft.outfit.auto = on;
  },
  'tool/buy': (draft, { toolId, equip }, ctx) => {
    const { data, before } = ctx;
    const tool = data.toolById[toolId];
    if (!tool) return ctx.reject('unknown-tool');
    if (draft.tools.owned.includes(tool.id)) return ctx.reject('already-owned');
    if (tool.deprecated || !isUnlocked(before, data, tool.unlock)) return ctx.reject('locked');
    const price = toolPrice(before, data, tool);
    if (draft.player.money < price) return ctx.reject('not-enough-money');
    const gear = isGear(data, tool);
    if ((equip || gear) && draft.jobs.active) return ctx.reject('job-in-progress');
    const cannotMake = makeBlock(before, data, tool);
    if (cannotMake) return ctx.reject(cannotMake);
    spend(draft, price);
    const quality = useIngredients(draft, data, madeItems(tool), true);
    if (gear && quality > 0) draft.gear.quality[tool.id] = quality;
    draft.tools.owned.push(tool.id);
    const spent = gear ? 'spent.gear' : 'spent.tools';
    draft.stats[spent] = (draft.stats[spent] ?? 0) + price;
    ctx.emit({
      type: 'tool/bought',
      toolId: tool.id,
      price,
      ...(gear && quality > 0 ? { quality } : {}),
    });
    if (equip) {
      const previous = draft.tools.equipped[tool.slot] ?? null;
      draft.tools.equipped[tool.slot] = tool.id;
      ctx.emit({
        type: 'tool/equipped',
        slotId: tool.slot,
        toolId: tool.id,
        previousToolId: previous,
      });
    }
  },
  'gear/upgrade': (draft, { toolId }, ctx) => {
    const { data, before } = ctx;
    const block = upgradeBlock(before, data, toolId);
    if (block) return ctx.reject(block);
    const cost = upgradeCost(before, data, data.toolById[toolId]!, gearPlus(before, toolId));
    spend(draft, cost.money);
    useIngredients(draft, data, cost.items);
    draft.gear.plus[toolId] = cost.plus;
    draft.stats['spent.gear'] = (draft.stats['spent.gear'] ?? 0) + cost.money;
    ctx.emit({ type: 'gear/upgraded', toolId, plus: cost.plus, price: cost.money });
  },
  'gear/repair': (draft, { toolId }, ctx) => {
    const { data, before } = ctx;
    const block = repairBlock(before, data, toolId);
    if (block) return ctx.reject(block);
    const cost = repairCost(before, data, data.toolById[toolId]!)!;
    payRepair(draft, cost);
    mendGear(draft, data, toolId, false);
    ctx.emit({ type: 'gear/repaired', toolId, price: cost.money });
  },
  'gear/engrave': (draft, { toolId, traitId }, ctx) => {
    const { data, before } = ctx;
    const block = engraveBlock(before, data, toolId, traitId);
    if (block) return ctx.reject(block);
    const cost = engraveCost(before, data, data.toolById[toolId]!, traitId);
    spend(draft, cost.money);
    useIngredients(draft, data, cost.items);
    draft.gear.trait[toolId] = traitId;
    draft.stats['spent.gear'] = (draft.stats['spent.gear'] ?? 0) + cost.money;
    ctx.emit({ type: 'gear/engraved', toolId, traitId, price: cost.money });
  },
  'gear/path': (draft, { pathId }, ctx) => {
    const def = ctx.data.gear.paths.list.find((x) => x.id === pathId);
    if (!def) return ctx.reject('unknown-tool');
    if (ctx.before.jobs.active || ctx.before.fields.out) return ctx.reject('job-in-progress');
    if (ctx.before.gear.path[def.style] === pathId) return ctx.reject('already-done');
    draft.gear.path[def.style] = pathId;
    ctx.emit({ type: 'gear/pathed', pathId });
  },
  'gear/fuse': (draft, { toolId, guestId }, ctx) => {
    const { data, before } = ctx;
    const block = meldBlock(before, data, toolId, guestId);
    if (block) return ctx.reject(block);
    const price = guestId ? meldCost(before, data, data.toolById[toolId]!) : 0;
    if (guestId) {
      spend(draft, price);
      draft.stats['spent.gear'] = (draft.stats['spent.gear'] ?? 0) + price;
      draft.gear.fused[toolId] = guestId;
      // 힘을 내준 것을 들고 있었으면 받은 쪽으로 바꿔 든다
      const { slot } = data.toolById[toolId]!;
      if (draft.tools.equipped[slot] === guestId) draft.tools.equipped[slot] = toolId;
    } else delete draft.gear.fused[toolId];
    ctx.emit({ type: 'gear/fused', toolId, guestId, price });
  },
  'gear/soul-won': (draft, { toolId, soulId }, ctx) => {
    const block = soulBlock(ctx.before, ctx.data, toolId, soulId, true);
    if (block) return ctx.reject(block);
    draft.gear.souls[soulId] = draft.clock.day;
    putSoul(draft, toolId, soulId);
    ctx.emit({ type: 'gear/souled', toolId, soulId, won: true });
  },
  'gear/soul': (draft, { toolId, soulId }, ctx) => {
    const block = soulBlock(ctx.before, ctx.data, toolId, soulId);
    if (block) return ctx.reject(block);
    putSoul(draft, toolId, soulId);
    ctx.emit({ type: 'gear/souled', toolId, soulId, won: false });
  },
  'gear/forge': (draft, { toolId, strikes, keep }, ctx) => {
    const { data, before } = ctx;
    const block = forgeBlock(before, data, toolId);
    if (block) return ctx.reject(block);
    const cost = forgeCost(before, data, data.toolById[toolId]!);
    const shape = forgedShape(data.gear.forge, forgeSeed(before, toolId), strikes);
    spend(draft, cost.money);
    useIngredients(draft, data, cost.items);
    // 한 단계도 못 오른 모양은 밋밋한 것과 같다
    if (keep && shape.some((n) => n > 0)) draft.gear.shape[toolId] = shape;
    else if (keep) delete draft.gear.shape[toolId];
    draft.stats['forged.count'] = (draft.stats['forged.count'] ?? 0) + 1;
    draft.stats['spent.gear'] = (draft.stats['spent.gear'] ?? 0) + cost.money;
    ctx.emit({ type: 'gear/forged', toolId, shape, keep, price: cost.money });
  },
  'gear/alloy': (draft, { toolId, alloyId }, ctx) => {
    const { data, before } = ctx;
    const block = alloyBlock(before, data, toolId, alloyId);
    if (block) return ctx.reject(block);
    const alloy = data.gear.alloys.list.find((x) => x.id === alloyId)!;
    const cost = alloyCost(before, data, data.toolById[toolId]!, alloy);
    spend(draft, cost.money);
    useIngredients(draft, data, cost.items);
    draft.gear.alloy[toolId] = alloyId;
    draft.stats['spent.gear'] = (draft.stats['spent.gear'] ?? 0) + cost.money;
    ctx.emit({ type: 'gear/alloyed', toolId, alloyId, price: cost.money });
  },
  'gear/awaken': (draft, { toolId, itemId }, ctx) => {
    const { data, before } = ctx;
    const block = awakenBlock(before, data, toolId, itemId);
    if (block) return ctx.reject(block);
    useIngredients(draft, data, [{ itemId, qty: 1 }]);
    draft.gear.awake.push(toolId);
    ctx.emit({ type: 'gear/awakened', toolId, by: 'item' });
  },
  'gear/gem': (draft, { toolId, at, itemId }, ctx) => {
    const { data, before } = ctx;
    const block = gemBlock(before, data, toolId, at, itemId);
    if (block) return ctx.reject(block);
    const gems = [...gemsIn(before, toolId)];
    if (itemId && !removeFromInventory(draft.inventory, itemId, 1))
      return ctx.reject('not-enough-items');
    const [out] = itemId ? gems.splice(at, 1, itemId) : gems.splice(at, 1);
    if (out) {
      if (!canStore(draft, data, out, 1)) return ctx.reject('storage-full');
      addToInventory(draft.inventory, out, 1);
    }
    if (gems.length > 0) draft.gear.gems[toolId] = gems;
    else delete draft.gear.gems[toolId];
    const found = pairOf(data, gems);
    const record = found && pairRecord(gemUse(data, data.toolById[toolId]!), found.pair);
    const fresh = !!record && !draft.stats[record];
    if (fresh) draft.stats[record] = 1;
    ctx.emit({ type: 'gear/gemmed', toolId, itemId, pair: found?.pair.name ?? null, fresh });
  },
  'pet/feed': (draft, { pet, itemId, qty }, ctx) => {
    const { data, before } = ctx;
    const block = feedBlock(before, data, pet, itemId, qty);
    if (block) return ctx.reject(block);
    const fresh = (l: { itemId: string; age: number }) => !isSpoiled(data, l.itemId, l.age);
    if (!removeFromInventory(draft.inventory, itemId, qty, fresh))
      return ctx.reject('not-enough-items');
    const { def } = petOf(before, data, pet)!;
    const value = foodValue(data, def, itemId);
    draft.stats['spent.pets'] = (draft.stats['spent.pets'] ?? 0) + value * qty;
    const level = growPet(draft, data, pet, foodXp(data, value) * qty);
    ctx.emit({ type: 'pet/fed', petId: def.id, itemId, qty, level });
  },
  'pet/treat': (draft, { pet, itemId, age, quality }, ctx) => {
    const { data, before } = ctx;
    const block = treatBlock(before, data, pet, { itemId, age, quality });
    if (block) return ctx.reject(block);
    const same = (l: { age: number; quality: number }) => l.age === age && l.quality === quality;
    if (!removeFromInventory(draft.inventory, itemId, 1, same))
      return ctx.reject('not-enough-items');
    const next = treatWay(data, itemId, quality)!;
    const own = draft.pets.owned.find((p) => p.no === pet)!;
    own.way = next;
    ctx.emit({ type: 'pet/treated', petId: own.kind, itemId, way: next.id, rank: next.rank });
  },
  'pet/hatch': (draft, { egg, itemId, age, quality }, ctx) => {
    const { data, before } = ctx;
    const block = eggBlock(before, data, egg, { itemId, age, quality });
    if (block) return ctx.reject(block);
    const same = (l: { age: number; quality: number }) => l.age === age && l.quality === quality;
    if (!removeFromInventory(draft.inventory, itemId, 1, same))
      return ctx.reject('not-enough-items');
    for (const id of petOfEgg(data, egg)!.soar?.offer ?? [])
      if (!removeFromInventory(draft.inventory, id, 1)) return ctx.reject('egg-offer');
    const { def, bowls, own } = feedEgg(draft, data, egg, itemId);
    if (!own) return ctx.emit({ type: 'pet/warmed', petId: def.id, bowls });
    removeFromInventory(draft.inventory, egg, 1);
    ctx.emit({
      type: 'pet/joined',
      petId: def.id,
      no: own.no,
      attr: own.attr,
      follows: !!def.soar || draft.pets.with.slice(0, data.pets.company).includes(own.no),
    });
  },
  'pet/take': (draft, { pet }, ctx) => {
    const found = pet === null ? null : petOf(ctx.before, ctx.data, pet);
    if (pet !== null && !found) return ctx.reject('unknown-pet');
    if (found?.def.soar) return ctx.reject('already-done');
    // 판과 탐험의 계획이 데려간 동료를 본다
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    const next = pet === null ? [] : leadWith(ctx.before, ctx.data, pet);
    if (draft.pets.with.join() === next.join()) return;
    draft.pets.with = next;
    unpost(draft, next);
    ctx.emit({ type: 'pet/taken', petId: found?.def.id ?? null });
  },
  'pet/cry': (draft, { sky }, ctx) => {
    const { data, before } = ctx;
    const block = cryBlock(before, data, sky);
    if (block) return ctx.reject(block);
    draft.meta.called = { day: before.clock.day + 1, id: sky };
    ctx.emit({ type: 'pet/cried', petId: soarOf(before, data)!.def.id, sky });
  },
  'pet/leave': (draft, { pet }, ctx) => {
    if (!draft.pets.with.includes(pet)) return ctx.reject('unknown-pet');
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    draft.pets.with = draft.pets.with.filter((no) => no !== pet);
    ctx.emit({ type: 'pet/taken', petId: null });
  },
  'pet/join': (draft, { pet }, ctx) => {
    const block = joinBlock(ctx.before, ctx.data, pet);
    if (block) return ctx.reject(block);
    unpost(draft, [pet]);
    draft.pets.with.push(pet);
    ctx.emit({ type: 'pet/taken', petId: petOf(ctx.before, ctx.data, pet)!.def.id });
  },
  'pet/team': (draft, _action, ctx) => {
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    draft.pets.with = bestTeam(ctx.before, ctx.data);
    ctx.emit({ type: 'pet/teamed', pets: draft.pets.with.length });
  },
  'pet/heal': (draft, { pet: no }, ctx) => {
    const { data, before } = ctx;
    const block = healBlock(before, data, no);
    if (block) return ctx.reject(block);
    const pet = petOf(before, data, no)!;
    const itemId = cureOf(pet);
    const hp = healed(pet.own);
    removeFromInventory(draft.inventory, itemId, 1);
    draft.pets.owned.find((p) => p.no === no)!.hp = hp;
    ctx.emit({ type: 'pet/healed', no, itemId, hp, up: isDown(pet.own) });
  },
  'pet/pup': (draft, { pet: no, to }, ctx) => {
    const block = pupBlock(ctx.before, ctx.data, no, to);
    if (block) return ctx.reject(block);
    const first = growPup(
      draft.pets.owned.find((p) => p.no === no)!,
      to,
    );
    draft.together.grown ||= ctx.before.clock.day;
    ctx.emit({ type: 'pet/pup-grown', no, to, first });
  },
  'pet/tonic': (draft, _action, ctx) => {
    const block = tonicBlock(ctx.before, ctx.data);
    if (block) return ctx.reject(block);
    const { item, add, days } = ctx.data.pets.extra.tonic;
    removeFromInventory(draft.inventory, item, 1);
    widen(draft, 'tonic', add, days);
    ctx.emit({ type: 'pet/widened', add, days });
  },
  'pet/lock': (draft, { pet, on }, ctx) => {
    const own = draft.pets.owned.find((p) => p.no === pet);
    if (!own) return ctx.reject('unknown-pet');
    own.locked = on;
  },
  'pet/send': (draft, { pets, to, heir }, ctx) => {
    const { data, before } = ctx;
    const block = sendAllBlock(before, data, pets, heir);
    if (block) return ctx.reject(block);
    const kinds = pets.map((no) => petOf(before, data, no)!.def.id);
    const { money, essence, exp, level } = sendOff(draft, data, pets, to, heir);
    if (money > 0) {
      earn(draft, money);
      draft.stats['income.pets'] = (draft.stats['income.pets'] ?? 0) + money;
    }
    ctx.emit({
      type: 'pet/sent',
      kinds,
      money,
      essence,
      heir: heir === null ? null : petOf(before, data, heir)!.def.id,
      exp: heir === null ? 0 : exp,
      level,
    });
  },
  'pet/fuse': (draft, { grade }, ctx) => {
    const block = fuseBlock(ctx.before, ctx.data, grade);
    if (block) return ctx.reject(block);
    ctx.emit({ type: 'pet/fused', grade: fuse(draft, ctx.data, grade) });
  },
  'pet/raise': (draft, { pet }, ctx) => {
    const { data, before } = ctx;
    const block = raiseBlock(before, data, pet);
    if (block) return ctx.reject(block);
    raise(draft, data, pet);
    const now = petOf(draft, data, pet)!;
    ctx.emit({ type: 'pet/raised', petId: now.def.id, cap: petCap(data, now) });
  },
  'pet/promote': (draft, { pet, itemId }, ctx) => {
    const { data, before } = ctx;
    const block = promoteBlock(before, data, pet, itemId);
    if (block) return ctx.reject(block);
    const to = promotesTo(data, petOf(before, data, pet)!)!;
    // 재료는 값싼 품질부터, 음식은 전설 한 그릇
    const lot = promoteItems(before, data, to)
      .filter((l) => l.itemId === itemId)
      .sort((a, b) => a.quality - b.quality || b.age - a.age)[0]!;
    for (const l of [lot, promoteMeal(before, data, to)])
      if (l)
        removeFromInventory(
          draft.inventory,
          l.itemId,
          1,
          (x) => x.age === l.age && x.quality === l.quality,
        );
    const grade = promote(draft, data, pet);
    ctx.emit({ type: 'pet/promoted', petId: petOf(draft, data, pet)!.def.id, grade });
  },
  'pet/post': (draft, { pet, post }, ctx) => {
    const { data, before } = ctx;
    const block = postBlock(before, data, pet, post);
    if (block) return ctx.reject(block);
    if (post === null) unpost(draft, [pet]);
    else putAtPost(draft, pet, post);
    ctx.emit({ type: 'pet/posted', petId: petOf(before, data, pet)!.def.id, postId: post });
  },
  'pet/arrange': (draft, _action, ctx) => {
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    draft.pets.posts = arrangePosts(ctx.before, ctx.data);
    ctx.emit({ type: 'pet/arranged', pets: Object.values(draft.pets.posts).flat().length });
  },
  'pet/order': (draft, { post, order }, ctx) => {
    const block = orderBlock(ctx.before, ctx.data, post, order);
    if (block) return ctx.reject(block);
    if (order === null) delete draft.pets.orders[post];
    else draft.pets.orders[post] = order;
  },
  'pet/play': (draft, { pet: no, hearts }, ctx) => {
    const { data, before } = ctx;
    const block = playBlock(before, data, no);
    if (block) return ctx.reject(block);
    if (!Number.isInteger(hearts) || hearts < 1 || hearts > 3) return ctx.reject('invalid-amount');
    spendHours(draft, data, data.pets.skills.hours);
    const pet = petOf(draft, data, no)!;
    const skill = cherish(data, pet, hearts);
    ctx.emit({ type: 'pet/played', pet: no, hearts, skill, coat: findCoat(draft, data, pet) });
  },
  'pet/goal': (draft, { pet, skill }, ctx) => {
    const block = goalBlock(ctx.before, ctx.data, pet, skill);
    if (block) return ctx.reject(block);
    petOf(draft, ctx.data, pet)!.own.skills.goal = skill;
  },
  'pet/skill': (draft, { pet, skill, on }, ctx) => {
    const block = equipBlock(ctx.before, ctx.data, pet, skill, on);
    if (block) return ctx.reject(block);
    const { skills } = petOf(draft, ctx.data, pet)!.own;
    skills.on = on ? [...skills.on, skill] : skills.on.filter((id) => id !== skill);
  },
  'pet/show': (draft, { pet: no }, ctx) => {
    const { data, before } = ctx;
    const block = showBlock(before, data, no);
    if (block) return ctx.reject(block);
    const pet = petOf(draft, data, no)!;
    const money = showPay(data, pet);
    earn(draft, money);
    pet.own.bond += data.pets.skills.show.bond;
    draft.pets.showed = draft.clock.day;
    ctx.emit({ type: 'pet/showed', pet: no, money });
  },
  'pet/favor': (draft, { pet, door }, ctx) => {
    const block = petFavorBlock(ctx.before, ctx.data, pet, door);
    if (block) return ctx.reject(block);
    for (const e of doFavor(draft, ctx.data, pet, door)) ctx.emit(e);
  },
  'sky/fly': (draft, { pet }, ctx) => {
    const { data, before } = ctx;
    const block = skyBlock(before, data, pet);
    if (block) return ctx.reject(block);
    if (flewToday(before)) return;
    spendHours(draft, data, data.pets.sky.hours);
    draft.pets.sky.day = draft.clock.day;
    draft.pets.sky.got = [];
  },
  'sky/take': (draft, { isle: id }, ctx) => {
    const { data, before } = ctx;
    const isle = skyIsles(before, data).find((x) => x.def.id === id);
    const { sky } = draft.pets;
    if (!isle || sky.day !== draft.clock.day) return ctx.reject('nothing-here');
    if (sky.got.includes(id)) return ctx.reject('already-done');
    const first = !sky.seen.includes(id);
    sky.got.push(id);
    if (first) sky.seen.push(id);
    for (const { itemId, qty } of isle.loot) addToInventory(draft.inventory, itemId, qty);
    ctx.emit({ type: 'sky/taken', isle: id, first, items: isle.loot });
  },
  'pet/gear-make': (draft, { slot, at }, ctx) => {
    const { data, before } = ctx;
    const block = makeGearBlock(before, data, slot, at);
    if (block) return ctx.reject(block);
    const now = at === null ? null : draft.pets.gear[at]!;
    const cost = gearCost(data, slot, now?.tier ?? 0)!;
    spend(draft, cost.money);
    for (const { item, qty } of cost.items) removeFromInventory(draft.inventory, item, qty);
    if (now) now.tier += 1;
    else draft.pets.gear.push({ slot, tier: 1, gem: null, on: null });
  },
  'pet/gear-wear': (draft, { at, pet }, ctx) => {
    if (!draft.pets.gear[at]) return ctx.reject('unknown-item');
    if (pet !== null && !petOf(draft, ctx.data, pet)) return ctx.reject('unknown-pet');
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    wearGear(draft, at, pet);
  },
  'pet/gear-gem': (draft, { at, itemId }, ctx) => {
    const gear = draft.pets.gear[at];
    if (!gear || (itemId !== null && !gemGift(ctx.data, itemId))) return ctx.reject('unknown-item');
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    if (itemId !== null) {
      if (itemCount(draft, itemId) < 1) return ctx.reject('not-enough-items');
      removeFromInventory(draft.inventory, itemId, 1);
    }
    // 뺀 보석은 그대로 돌아온다
    if (gear.gem) addToInventory(draft.inventory, gear.gem, 1);
    gear.gem = itemId;
  },
  'pet/name': (draft, { pet, name }, ctx) => {
    const own = draft.pets.owned.find((p) => p.no === pet);
    if (!own) return ctx.reject('unknown-pet');
    own.name = cleanName(name);
  },
  'first/meet': (draft, { name }, ctx) => {
    if (!isFreshStart(ctx.before)) return ctx.reject('already-done');
    const id = 'neighbor.dallae';
    addPet(draft, ctx.data, 'pet.puppy', { locked: true }).name = cleanName(name);
    draft.neighbors[id] = { ...NEW_NEIGHBOR, shown: [], heard: 1 };
    draft.stats['first.met'] = 1;
    ctx.emit({ type: 'neighbor/heard', id, step: 0 });
  },
  'pet/coat': (draft, { pet, coat }, ctx) => {
    const own = draft.pets.owned.find((p) => p.no === pet);
    if (!own) return ctx.reject('unknown-pet');
    if (coat !== null && !own.coats.includes(coat)) return ctx.reject('locked');
    own.coat = coat;
  },
  'pet/nest': (draft, { type: _, ...want }, ctx) => {
    const block = nestBlock(ctx.before, ctx.data, want);
    if (block) return ctx.reject(block);
    draft.pets.nest = makeNest(ctx.before, ctx.data, want);
  },
  'pet/meet-young': (draft, _action, ctx) => {
    const { nest } = draft.pets;
    if (!nest || nest.day > draft.clock.day) return ctx.reject('nothing-here');
    ctx.emit({ type: 'pet/born', pet: hatchNest(draft, ctx.data, nest).no });
  },
  'flick/start': (draft, _, ctx) => {
    if (!canFlick(ctx.before, ctx.data)) return ctx.reject('nothing-here');
    draft.stats['flick.played'] = 1;
    if (flickStones(ctx.before).length) draft.stats['flick.picked'] = 1;
  },
  'flick/won': (draft, { id }, ctx) => {
    if (!canFlick(ctx.before, ctx.data) || !flickFoes(ctx.before).some((f) => f.id === id))
      return ctx.reject('nothing-here');
    const { record, daily, wins, first, item } = flickPrize(ctx.before, id);
    draft.stats[record] = wins + 1;
    const full = !!item && !canStore(draft, ctx.data, item, 1);
    if (item && !full) {
      addToInventory(draft.inventory, item, 1);
      draft.stats[daily] = draft.clock.day;
    }
    ctx.emit({ type: 'flick/prize', first, item: full ? null : item, full });
  },
  'river/start': (draft, { room, site = 'river' }, ctx) => {
    if (!canRiver(ctx.before, ctx.data, room, site)) return ctx.reject('nothing-here');
    draft.stats[riverMarks.toldKey(room, site)] = 1;
  },
  'river/gulped': (draft, { room }, ctx) => {
    if (!canRiver(ctx.before, ctx.data, 0, 'smelt')) return ctx.reject('nothing-here');
    draft.stats[riverMarks.GULPED] = room + 1;
  },
  'river/won': (draft, { room, site = 'river' }, ctx) => {
    if (!canRiver(ctx.before, ctx.data, room, site)) return ctx.reject('nothing-here');
    const wins = riverWins(ctx.before, room, site);
    draft.stats[riverMarks.wonKey(room, site)] = wins + 1;
    const last = room === lastRoom(site);
    const item = last ? riverFish(ctx.before, site) : null;
    const full = !!item && !canStore(draft, ctx.data, item, 1);
    if (item && !full) addToInventory(draft.inventory, item, 1);
    if (last && !full) draft.stats[riverMarks.dayKey(site)] = draft.clock.day;
    // 뱃속에서 나왔다. 흰 담비는 처음 한 번만 따라온다. 뱃속이 생기기 전에 이긴 저장도 다음에 얻는다
    const kit = site === 'smelt' && !knewPet(ctx.before, KIT_PET);
    if (site === 'smelt') draft.stats[riverMarks.GULPED] = 0;
    if (kit) addPet(draft, ctx.data, KIT_PET, { locked: true });
    ctx.emit({
      type: 'river/prize',
      first: wins === 0,
      item: full ? null : item,
      full,
      ...(kit && { kit }),
    });
  },
  'sled/start': (draft, _action, ctx) => {
    if (!canSled(ctx.before, ctx.data)) return ctx.reject('nothing-here');
    draft.stats[sledMarks.TOLD] = 1;
  },
  'sled/landed': (draft, { bumps, hats }, ctx) => {
    if (!canSled(ctx.before, ctx.data) || !Number.isInteger(bumps) || bumps < 0 || !goodHats(hats))
      return ctx.reject('nothing-here');
    const old = sledBest(ctx.before);
    const best = old === null || bumps < old;
    const rides = sledRides(ctx.before);
    draft.stats[sledMarks.RIDES] = rides + 1;
    draft.stats[sledMarks.HATS_ON] = packHats(hats);
    if (best) draft.stats[sledMarks.BEST] = bumps + 1;
    const item = sledFind(ctx.before);
    const full = !!item && !canStore(draft, ctx.data, item, 1);
    if (item && !full) {
      addToInventory(draft.inventory, item, 1);
      draft.stats[sledMarks.DAILY] = draft.clock.day;
    }
    ctx.emit({ type: 'sled/prize', item: full ? null : item, full, best, first: rides === 0 });
  },
  'rod/back': (draft, { at, ended, bag }, ctx) => {
    if (!canRod(ctx.before, ctx.data) || ![1, 2, 3, 4].includes(at) || !goodBag(bag))
      return ctx.reject('nothing-here');
    const had = rodBag(ctx.before);
    const done = rodDone(ctx.before);
    draft.stats[rodMarks.BAG] = packBag([...had, ...bag]);
    const home = ended && at === 4;
    if (home) draft.stats[rodMarks.DONE] = done + 1;
    else if (!done) draft.stats[rodMarks.AT] = Math.max(at, rodAt(ctx.before));
    const item = ended ? rodFind(ctx.before) : null;
    const full = !!item && !canStore(draft, ctx.data, item, 1);
    if (item && !full) {
      addToInventory(draft.inventory, item, 1);
      draft.stats[rodMarks.DAILY] = draft.clock.day;
    }
    ctx.emit({
      type: 'rod/prize',
      item: full ? null : item,
      full,
      fresh: rodBag(draft).length - had.length,
      first: home && !done,
    });
  },
  'outfit/guise': (draft, { guise }, ctx) => {
    if (draft.jobs.active || draft.fields.out) return ctx.reject('job-in-progress');
    if (guise !== null && !draft.outfit.guises.includes(guise)) return ctx.reject('tool-not-owned');
    draft.outfit.guise = guise;
  },
  'spa/heard': (draft) => {
    draft.pets.spa += 1;
  },
  'frost/did': (draft, { news }, ctx) => {
    const block = frostBlock(ctx.before, ctx.data);
    if (block) return ctx.reject(block);
    draft.frost = frostAfter(ctx.before.frost, ctx.before.clock.day, news);
  },
  'museum/visit': (draft, _action, { before, data }) => {
    const owed = museumFame(before, data);
    if (owed.steps === 0) return;
    draft.stats[MUSEUM_STEPS] = (draft.stats[MUSEUM_STEPS] ?? 0) + owed.steps;
    changeReputation(draft, data, owed.add);
  },
  'pet/build': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const block = yardBlock(before, data);
    if (block) return ctx.reject(block);
    const { price } = nextYard(before, data)!;
    spend(draft, price);
    draft.pets.yard += 1;
    draft.stats['spent.pets'] = (draft.stats['spent.pets'] ?? 0) + price;
    ctx.emit({ type: 'pet/yard-built', yard: draft.pets.yard, price });
  },
  'supply/buy': (draft, { itemId, qty }, ctx) => {
    const { data, before } = ctx;
    const supply = data.supplyByItem[itemId];
    if (!supply || !data.itemById[itemId]) return ctx.reject('unknown-item');
    if (supply.deprecated || !isUnlocked(before, data, supply.unlock)) return ctx.reject('locked');
    if (!Number.isInteger(qty) || qty <= 0) return ctx.reject('invalid-amount');
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    const price = priced(before, data, STAT.priceSupplies, supply.price) * qty;
    if (draft.player.money < price) return ctx.reject('not-enough-money');
    // 만들어 주는 것(M8-07f)은 qty번 만든다: 재료를 가져가고 한 번에 batch개가 나온다
    const got = qty * (supply.made?.batch ?? 1);
    for (const need of supply.made?.inputs ?? [])
      if (!removeFromInventory(draft.inventory, need.item, need.qty * qty))
        return ctx.reject('not-enough-items');
    if (!canStore(draft, data, itemId, got)) return ctx.reject('storage-full');
    spend(draft, price);
    addToInventory(draft.inventory, itemId, got);
    draft.stats['spent.supplies'] = (draft.stats['spent.supplies'] ?? 0) + price;
    ctx.emit({ type: 'supply/bought', itemId, qty: got, price });
  },
  'grade/promote': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const block = promotionBlock(before, data);
    if (block) return ctx.reject(block);
    const next = nextGrade(before, data)!;
    spend(draft, next.fee);
    draft.stats['spent.fees'] = (draft.stats['spent.fees'] ?? 0) + next.fee;
    const fromGradeId = draft.player.gradeId;
    draft.player.gradeId = next.id;
    const after = { ...before, player: { ...before.player, gradeId: next.id } };
    ctx.emit({
      type: 'grade/promoted',
      fromGradeId,
      gradeId: next.id,
      fee: next.fee,
      unlocks: unlocksBetween(before, after, data),
    });
  },
  'travel/go': (draft, { to, cargo = [] }, ctx) => {
    const { data, before } = ctx;
    const block = tripBlock(before, data, to, cargo);
    if (block) return ctx.reject(block);
    const plan = planTrip(before, data, to, cargo)!;
    if (!travel(draft, data, plan, cargo)) return ctx.reject('not-enough-items');
    const units = cargo.reduce((n, c) => n + c.qty, 0);
    draft.stats['spent.travel'] = (draft.stats['spent.travel'] ?? 0) + plan.fare;
    draft.stats['travel.trips'] = (draft.stats['travel.trips'] ?? 0) + 1;
    ctx.emit({
      type: 'travel/arrived',
      from: before.player.regionId,
      to,
      hours: plan.hours,
      fare: plan.fare,
      units,
    });
  },
  'cart/finish': (draft, report, ctx) => {
    const { data, before } = ctx;
    const { to, cart, layers, kept, sacks, done } = report;
    const block = cartBlock(before, data, to, cart);
    if (block) return ctx.reject(block);
    const route = cartRoutes(before, data).find((r) => r.to === to)!;
    const most = cartData.carts.find((c) => c.id === cart)!.layers;
    const loaded = packCart(before, data, route, most, report.items).slice(0, layers);
    const whole = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;
    if (
      !whole(layers, loaded.length) ||
      layers === 0 ||
      !whole(sacks, cartData.sack.most) ||
      new Set(kept).size !== kept.length ||
      !kept.every((i) => whole(i, layers - 1))
    )
      return ctx.reject('invalid-result');
    const sold = done ? loaded.filter((_, i) => kept.includes(i)) : [];
    const lost = loaded.filter((_, i) => !kept.includes(i));
    // 도중에 돌아왔으면 안 뺏긴 것은 창고에 그대로 있다
    for (const b of [...sold, ...lost])
      removeFromInventory(
        draft.inventory,
        b.itemId,
        b.qty,
        (l) => l.age === b.age && l.quality === b.quality,
      );
    for (const b of sold) {
      addSalePressure(draft, data, route.region, b.itemId, b.qty);
      recordCraftSale(draft, data, b.itemId, b.qty);
      draft.stats[`sold.${b.itemId}`] = (draft.stats[`sold.${b.itemId}`] ?? 0) + b.qty;
    }
    const goods = sold.reduce((n, b) => n + b.worth, 0);
    const bags = sacks * sackOf(loaded.reduce((n, b) => n + b.worth, 0));
    const money = goods + bags;
    earn(draft, money);
    const minutes = spendMinutes(
      draft,
      data,
      done ? route.minutes : Math.round(route.minutes * cartData.quit),
    );
    const count = (id: string, n: number) => (draft.stats[id] = (draft.stats[id] ?? 0) + n);
    count('income.market', goods);
    count(
      'sold.units',
      sold.reduce((n, b) => n + b.qty, 0),
    );
    count('cart.tries', 1);
    // 다음에도 그 수레에 그만큼 올려 준다
    draft.stats['cart.last'] = cartData.carts.findIndex((c) => c.id === cart);
    draft.stats['cart.layers'] = layers;
    count('cart.sacks', sacks);
    const best = done && money > (before.stats['cart.best'] ?? 0);
    if (done) {
      count('cart.trips', 1);
      count('cart.earned', money);
      if (best) draft.stats['cart.best'] = money;
    }
    const region = done && to !== CART_MARKET ? to : null;
    if (region) {
      arriveAt(draft, data, region);
      count('travel.trips', 1);
    }
    const units = (list: typeof loaded) => {
      const all = new Map<string, number>();
      for (const b of list) all.set(b.itemId, (all.get(b.itemId) ?? 0) + b.qty);
      return [...all].map(([itemId, qty]) => ({ itemId, qty }));
    };
    ctx.emit({
      type: 'cart/finished',
      from: before.player.regionId,
      to: region,
      done,
      money,
      sacks: bags,
      sold: units(sold),
      lost: units(lost),
      minutes,
      best,
    });
  },
  'field/lord': (draft, { hurt, gored, rank }, ctx) => {
    const { data } = ctx;
    const { out, field } = outingOf(draft, ctx);
    if (!field.owner) return ctx.reject('unknown-field');
    const { day } = draft.clock;
    const was = { ...wildOf(draft, field.id) };
    was.seen ||= day;
    if (rank !== undefined) {
      if (!Number.isInteger(rank) || rank < 1 || rank > 5) return ctx.reject('invalid-result');
      was.rank = Math.max(was.rank, rank);
    }
    if (hurt !== undefined) {
      if (!(hurt >= 0 && hurt <= 1)) return ctx.reject('invalid-result');
      was.hurt = Math.max(hurt, hurtNow(was, day));
      was.day = day;
    }
    draft.fields.wild[field.id] = was;
    if (gored) out.hp = goredTo(out.hp, maxHpOf(draft, data), field.owner);
  },
  'field/go': (draft, { to, big }, ctx) => {
    const { data } = ctx;
    const { field } = outingOf(draft, ctx);
    // 산삼은 이 숲과 이어진 마을로만 지고 나간다
    if (big && (data.fieldById[to] || !bigValid(draft, field, big)))
      return ctx.reject('invalid-result');
    if (!field.exits.some((e) => e.to === to)) return ctx.reject('unknown-field');
    if (roadBlocks(roadNow(draft, data))) return ctx.reject('road-blocked');
    if (minutesLeftOf(draft, data) < crossMinOf(draft, data, to))
      return ctx.reject('not-enough-time');
    if (data.fieldById[to]) {
      if (!isUnlocked(ctx.before, data, data.fieldById[to].unlock)) return ctx.reject('locked');
      // 잠입은 성공해도 쫓겨나도 들어온 이끼 늪 길목에서 끝난다.
      if (
        to === 'field.den' &&
        draft.outfit.guise === 'bandit' &&
        draft.outfit.guises.includes('bandit')
      ) {
        if (draft.stats['mask.day'] === draft.clock.day) return ctx.emit({ type: 'guise/used' });
        draft.stats['mask.day'] = draft.clock.day;
        passMinutes(draft, data, crossMinOf(draft, data, to));
        return ctx.emit({ type: 'guise/enter' });
      }
      return crossTo(draft, ctx, to);
    }
    const from = draft.player.regionId;
    const region = data.regionById[to];
    if (!region || region.deprecated || !isUnlocked(draft, data, region.unlock))
      return ctx.reject('locked');
    const { load } = draft.fields.out!;
    if (to !== from && load.length > 0 && !canStoreVolume(draft, data, cargoVolume(data, load), to))
      return ctx.reject('depot-full');
    const units = load.reduce((n, l) => n + l.qty, 0);
    passMinutes(draft, data, crossMinOf(draft, data, to));
    if (to === from) return comeHome(draft, ctx, null, big);
    // 옆 마을까지 걸어왔다(M8-08b). 얻은 것은 닿은 마을의 창고에 푼다
    const { minutes } = draft.fields.out!;
    arriveAt(draft, data, to);
    comeHome(draft, ctx, null, big);
    draft.stats['travel.trips'] = (draft.stats['travel.trips'] ?? 0) + 1;
    ctx.emit({
      type: 'travel/arrived',
      from,
      to,
      hours: Math.round((minutes / 60) * 10) / 10,
      fare: 0,
      units,
    });
  },
  'field/fight': (draft, { foe: index, result, big }, ctx) => {
    const { data } = ctx;
    const { out, today, field, site } = outingOf(draft, ctx);
    if (out.abyss) return fightDeep(draft, ctx, index, result, false);
    const foe = today.foes[index];
    const room = foe && site.rooms.find((r) => r.id === foe.room);
    if (!foe || foe.done || room?.kind !== 'fight') return ctx.reject('nothing-here');
    const kind = room.odd ? 'odd' : 'foe';
    const wrong = fought(draft, ctx, result, eatFrom(draft, data), kind);
    if (wrong) return ctx.reject(wrong);
    remember(draft, ctx, result, [room.foe]);
    const { outcome } = result;
    const won = outcome === 'won';
    passMinutes(draft, data, data.fields.params.fightMin);
    if (won) {
      foe.done = true;
      out.fights += 1;
      intoBag(draft, data, foe.loot);
      if (foe.scroll) addToInventory(draft.inventory, data.fields.params.scroll, 1);
    }
    ctx.emit({
      type: 'field/fought',
      foeId: room.foe,
      outcome,
      items: won ? foe.loot.map((l) => ({ ...l })) : [],
      scroll: won && !!foe.scroll,
      ...(room.odd && { rank: 'odd' as const }),
    });
    if (won) meetByFight(draft, ctx, room.foe);
    if (outcome === 'lost') comeHome(draft, ctx, field.foes.spots[foe.at]!, big);
  },
  'field/door': (draft, { door: doorId, result, big }, ctx) => {
    const { data, before } = ctx;
    const { out, field, site } = outingOf(draft, ctx);
    if (out.abyss) return fightDeep(draft, ctx, 0, result, true);
    const door = field.doors.find((d) => d.id === doorId);
    if (!door) return ctx.reject('unknown-field');
    if (doorOpensOn(before, data, door) !== null) return ctx.reject('door-closed');
    if (isSealed(before, data, door)) return ctx.reject('door-sealed');
    if (minutesLeftOf(before, data) < data.fields.params.doorMin)
      return ctx.reject('not-enough-time');
    const boss = doorBoss(before, data, field, door);
    const kind = door.guard?.rank ?? 'boss';
    const wrong = fought(draft, ctx, result, eatFrom(draft, data), kind);
    if (wrong) return ctx.reject(wrong);
    remember(draft, ctx, result, [boss.foeId]);
    passMinutes(draft, data, data.fields.params.doorMin);
    const { outcome } = result;
    const won = outcome === 'won';
    const record = trailRecord(draft, site.id);
    // 제 적이 지키는 문은 산길의 기록(길 열기·지친 우두머리)과 상관없다
    const { guard } = door;
    const firstWin = won && !doorBeaten(before, field, door);
    const fury = won && isFury(before, data, door);
    const firstFury = fury && !before.fields.furies[doorId];
    draft.fields.doors[doorId] ??= 0;
    if (fury) draft.fields.furies[doorId] = (before.fields.furies[doorId] ?? 0) + 1;
    if (won) {
      draft.fields.doors[doorId] = draft.clock.day;
      if (doorId === 'door.bandit_chief' && !draft.outfit.guises.includes('bandit')) {
        draft.outfit.guises.push('bandit');
        ctx.emit({ type: 'guise/found' });
      }
      // 숲의 주인은 졌다. 다시 나올 때는 멀쩡하다(M9-98)
      if (field.owner?.door === doorId)
        draft.fields.wild[field.id] = {
          ...wildOf(draft, field.id),
          seen: wildOf(draft, field.id).seen || 1,
          hurt: 0,
        };
      // 불새가 불러낸 것은 한 번뿐이다
      if (draft.pets.favor.door === doorId) draft.pets.favor.door = null;
      out.fights += 1;
      intoBag(draft, data, boss.loot);
    }
    if (guard) {
      // 이기고 진 것은 문에만 남는다
    } else if (won) {
      // 이어 걸으며 둘을 이겼으면 처음 이긴 쪽을 이 나들이의 판으로 친다
      if (firstWin || !out.won?.first) out.won = { site: site.id, first: firstWin };
      // 길이 뚫리는 효과는 이긴 자리에서 바로 얻는다
      const now = trailRecord(draft, site.id);
      draft.explore[site.id] = { ...now, wins: now.wins + 1, tired: 0 };
    } else {
      draft.explore[site.id] = { ...record, tired: record.tired + 1 };
    }
    ctx.emit({
      type: 'field/fought',
      foeId: boss.foeId,
      outcome,
      items: won ? boss.loot : [],
      scroll: false,
      door: doorId,
      ...(firstWin && { firstWin }),
      ...(firstFury && { firstFury }),
      ...(guard && { rank: guard.rank }),
    });
    if (won) meetByFight(draft, ctx, boss.foeId, isOwnSky(before, data, door));
    if (won && guard?.hunt) winAwake(draft, ctx, door);
    // 처음 이기면 전설의 자리를 그린 쪽지를 받는다
    const note = !guard && firstWin && site.reward.legend && data.legendById[site.reward.legend];
    if (note)
      for (const clue of learnClues(draft, note, [CLUES.site]))
        ctx.emit({ type: 'legend/clue', id: note.id, clue, from: 'find' });
    if (outcome === 'lost') {
      // 기다린 날을 한 번의 실수로 날리지 않게, 제 날씨에는 모닥불에서 다시 일어난다(M8-06b)
      if (isOwnSky(before, data, door)) {
        passMinutes(draft, data, data.fields.hunts.sky.againMin);
        out.hp = maxHpOf(draft, data);
        restPets(draft, data, true);
      } else comeHome(draft, ctx, [door.at[0], door.at[1] + 70], big);
    }
  },
  'field/pick': (draft, { node: index }, ctx) => {
    const { today } = outingOf(draft, ctx);
    const node = today.nodes[index];
    if (!node || node.done) return ctx.reject('nothing-here');
    node.done = true;
    const items = [
      { itemId: node.itemId, qty: node.qty },
      ...(node.rare ? [{ itemId: node.rare, qty: 1 }] : []),
    ];
    intoBag(draft, ctx.data, items);
    ctx.emit({ type: 'field/picked', items, rare: !!node.rare });
  },
  'field/bundle': (draft, { no }, ctx) => {
    const { out, field } = outingOf(draft, ctx);
    const found = draft.fields.bundles.find((b) => b.no === no);
    if (!found || out.abyss || found.field !== field.id) return ctx.reject('nothing-here');
    const { bag, haul } = current(found);
    draft.fields.bundles = draft.fields.bundles.filter((b) => b.no !== no);
    const items = Object.entries(bag).map(([itemId, qty]) => ({ itemId, qty }));
    intoBag(draft, ctx.data, items);
    out.haul.push(...haul);
    ctx.emit({
      type: 'field/bundle-found',
      items: [...items, ...haul.map(({ itemId, qty }) => ({ itemId, qty }))],
    });
  },
  'field/meet': (draft, { itemId }, ctx) => {
    const { data, before } = ctx;
    const { out, field, today } = outingOf(draft, ctx);
    const pet = petHere(before, data, field);
    if (!pet) return ctx.reject('nothing-here');
    if (foodValue(data, pet, itemId) <= 0) return ctx.reject('pet-dislikes');
    if (!eatFrom(draft, data)(itemId, 1)) return ctx.reject('not-enough-items');
    // 먹이로 준 것이 허리춤에 있던 마지막 하나면 허리춤에서도 뺀다
    out.belt = [
      ...packable(draft, data, { foods: out.belt, bombs: 0 }).foods,
      ...out.belt.filter((id) => id === BOX),
    ];
    today.fed = true;
    const friend = giveGift(draft, data, pet.id);
    out.met.push({ petId: pet.id, friend });
    ctx.emit({ type: 'field/met', petId: pet.id, itemId, friend });
  },
  'field/road': (draft, { choice, result, big }, ctx) => {
    const { data } = ctx;
    const { out, field } = outingOf(draft, ctx);
    const event = roadNow(draft, data);
    const picked = roadChoices(draft, data).find((c) => c.id === choice);
    if (!event || !picked) return ctx.reject('nothing-here');
    // 이미 붙은 싸움은 늦은 시각이라도 셈한다
    if (picked.block && choice !== 'fight') return ctx.reject(picked.block);
    const eat = eatFrom(draft, data);
    let items = picked.gets;
    if (choice === 'fight') {
      if (!result) return ctx.reject('invalid-result');
      const wrong = fought(draft, ctx, result, eat, 'foe');
      if (wrong) return ctx.reject(wrong);
      const won = result.outcome === 'won';
      const foe = roadFoe(ctx.before, data)!;
      remember(draft, ctx, result, [foe.foeId]);
      items = won ? foe.loot : [];
      passMinutes(draft, data, picked.minutes);
      ctx.emit({
        type: 'field/fought',
        foeId: foe.foeId,
        outcome: result.outcome,
        items,
        scroll: false,
      });
      if (!won) return comeHome(draft, ctx, field.road!.at, big);
      out.fights += 1;
      intoBag(draft, data, items);
    } else {
      if (choice === 'feed' && !eat(out.belt.shift()!, 1)) return ctx.reject('not-enough-items');
      if (choice === 'blast') {
        if (!eat(data.jobs.explore.params.bombItem, 1)) return ctx.reject('not-enough-items');
        out.bombs -= 1;
      }
      passMinutes(draft, data, picked.minutes);
    }
    takeRoad(draft, data, picked);
    ctx.emit({ type: 'field/road-met', event, choice, items });
  },
  'field/rest': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const { out, today } = outingOf(draft, ctx);
    if (today.rested) return ctx.reject('already-done');
    const max = maxHpOf(before, data);
    if (out.hp >= max && !anyHurt(before, data)) return ctx.reject('nothing-here');
    const heal = Math.min(max - out.hp, Math.round(max * data.fields.params.fireHeal));
    out.hp += heal;
    restPets(draft, data);
    today.rested = true;
    ctx.emit({ type: 'field/rested', heal });
  },
  'field/eat': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const { out } = outingOf(draft, ctx);
    const itemId = out.belt[0];
    const max = maxHpOf(before, data);
    if (!itemId || out.hp >= max) return ctx.reject('nothing-here');
    if (!eatFrom(draft, data)(itemId, 1)) return ctx.reject('not-enough-items');
    out.belt.shift();
    const heal = Math.min(max - out.hp, Math.round(healOf(before, data, itemId)));
    out.hp += heal;
    ctx.emit({ type: 'field/ate', itemId, heal });
  },
  'field/light': (draft, { door }, ctx) => {
    const { field } = outingOf(draft, ctx);
    if (!field.doors.some((d) => d.id === door)) return ctx.reject('unknown-field');
    if (door in draft.fields.doors) return ctx.reject('already-done');
    draft.fields.doors[door] = 0;
    ctx.emit({ type: 'field/lit', door });
  },
  'field/spot': (draft, { secret }, ctx) => {
    const { field } = outingOf(draft, ctx);
    if (!field.secrets.some((s) => s.id === secret && secretHere(ctx.before, ctx.data, s)))
      return ctx.reject('unknown-field');
    if (secret in draft.fields.secrets) return ctx.reject('already-done');
    draft.fields.secrets[secret] = 0;
    ctx.emit({ type: 'field/spotted', secret });
  },
  'field/secret': (draft, { secret: id }, ctx) => {
    const { data, before } = ctx;
    const { out, field } = outingOf(draft, ctx);
    const secret = field.secrets.find((s) => s.id === id);
    if (!secret || !secretHere(before, data, secret)) return ctx.reject('unknown-field');
    if (!secretKey(before, data, secret)) return ctx.reject('locked');
    if (secretFullOn(before, secret) !== null) return ctx.reject('nothing-here');
    const first = !secretOpen(before, secret);
    if (first && secret.open.by === 'bomb') {
      if (!eatFrom(draft, data)(data.jobs.explore.params.bombItem, 1))
        return ctx.reject('not-enough-items');
      out.bombs -= 1;
    }
    const items = secretLoot(before, data, secret);
    const sight = searchSight(before, data, id);
    draft.fields.secrets[id] = draft.clock.day;
    intoBag(draft, data, items);
    const got = !!sight && items.some((i) => i.itemId === sight.def.item);
    const legend = sight && settleSight(draft, sight, got, ctx.emit);
    ctx.emit({ type: 'field/secret-taken', secret: id, first, items, ...(legend && { legend }) });
  },
  'field/way': (draft, { id }, ctx) => {
    const { data, before } = ctx;
    outingOf(draft, ctx);
    const way = wayHere(before, data);
    if (way?.id !== id) return ctx.reject('nothing-here');
    const { minutes } = data.ways;
    if (minutesLeftOf(draft, data) < minutes) return ctx.reject('not-enough-time');
    draft.ways.went[id] = before.clock.day;
    passMinutes(draft, data, minutes);
    const first = before.ways.went[id] === undefined;
    ctx.emit({ type: 'field/way-done', id, prize: first ? way.prize.id : null });
  },
  'field/scroll': (draft, { big }, ctx) => {
    const { field } = outingOf(draft, ctx);
    if (big && !bigValid(draft, field, big)) return ctx.reject('invalid-result');
    const { scroll } = ctx.data.fields.params;
    if (!eatFrom(draft, ctx.data)(scroll, 1)) return ctx.reject('not-enough-items');
    comeHome(draft, ctx, null, big);
  },
  'field/camp': (draft, _action, ctx) => {
    const { data } = ctx;
    const { out, field } = outingOf(draft, ctx);
    // 이어 달리는 동안에는 쉬어 갈 수 없다
    if (out.abyss && out.abyss.trial !== null) return ctx.reject('nothing-here');
    endDay(draft, ctx);
    const pack = packable(draft, data, out.pack);
    out.belt = [...pack.foods, ...out.belt.filter((id) => id === BOX)];
    out.bombs = pack.bombs;
    out.hp = maxHpOf(draft, data);
    openField(draft, current(draft), data, field);
    openRoad(draft, data);
    ctx.emit({ type: 'field/camped', fieldId: field.id });
  },
  'field/walk': (draft, { big }, ctx) => {
    const { data } = ctx;
    const { field } = outingOf(draft, ctx);
    if (big && !bigValid(draft, field, big)) return ctx.reject('invalid-result');
    const { lateHours } = data.fields.params;
    if (!isDusk(draft, data)) return ctx.reject('too-early');
    comeHome(draft, ctx, null, big);
    endDay(draft, ctx);
    spendHours(draft, data, lateHours);
  },
  'day/sleep': (draft, _action, ctx) => {
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    endDay(draft, ctx);
  },
  'market/buy': (draft, { itemId, qty }, ctx) => {
    const { data, before } = ctx;
    if (!data.itemById[itemId]) return ctx.reject('unknown-item');
    if (!isBuyable(before, data, itemId)) return ctx.reject('locked');
    if (!Number.isInteger(qty) || qty <= 0) return ctx.reject('invalid-amount');
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    if (!canStore(before, data, itemId, qty)) return ctx.reject('storage-full');
    const regionId = draft.player.regionId;
    const { cost } = quoteBuy(before, data, itemId, qty, regionId);
    if (draft.player.money < cost) return ctx.reject('not-enough-money');
    spend(draft, cost);
    addToInventory(draft.inventory, itemId, qty);
    addSalePressure(draft, data, regionId, itemId, -qty);
    draft.stats['spent.market'] = (draft.stats['spent.market'] ?? 0) + cost;
    draft.stats['bought.units'] = (draft.stats['bought.units'] ?? 0) + qty;
    draft.stats[`bought.${itemId}`] = (draft.stats[`bought.${itemId}`] ?? 0) + qty;
    ctx.emit({ type: 'market/bought', regionId, itemId, qty, cost });
  },
  'market/sell': (draft, action, ctx) => {
    const { data } = ctx;
    const { itemId, age } = action;
    const quality = action.quality ?? 0;
    if (!data.itemById[itemId] || data.itemById[itemId].keep) return ctx.reject('unknown-item');
    if (!Number.isInteger(action.qty) || action.qty <= 0) return ctx.reject('invalid-amount');
    if (isSpoiled(data, itemId, age)) return ctx.reject('spoiled');
    const regionId = draft.player.regionId;
    const quote = quoteSale(ctx.before, data, itemId, age, action.qty, regionId, quality);
    const removed = removeFromInventory(
      draft.inventory,
      itemId,
      action.qty,
      (lot) => lot.age === age && lot.quality === quality,
    );
    if (!removed) return ctx.reject('not-enough-items');
    addSalePressure(draft, data, regionId, itemId, action.qty);
    recordCraftSale(draft, data, itemId, action.qty);
    earn(draft, quote.net);
    draft.stats['income.market'] = (draft.stats['income.market'] ?? 0) + quote.net;
    draft.stats['sold.units'] = (draft.stats['sold.units'] ?? 0) + action.qty;
    draft.stats[`sold.${itemId}`] = (draft.stats[`sold.${itemId}`] ?? 0) + action.qty;
    ctx.emit({
      type: 'market/sold',
      regionId,
      itemId,
      age,
      quality,
      qty: action.qty,
      revenue: quote.net,
      fee: quote.fee,
    });
  },
  'bank/deposit': (draft, { amount }, ctx) => {
    if (!isBankUnlocked(ctx.before, ctx.data)) return ctx.reject('locked');
    if (!Number.isInteger(amount) || amount <= 0) return ctx.reject('invalid-amount');
    if (amount > draft.player.money) return ctx.reject('not-enough-money');
    if (amount > capRoom(ctx.before, ctx.data)) return ctx.reject('deposit-cap');
    draft.player.money -= amount;
    draft.bank.deposit += amount;
    ctx.emit({ type: 'bank/deposited', amount, balance: draft.bank.deposit });
  },
  'bank/withdraw': (draft, { amount }, ctx) => {
    if (!isBankUnlocked(ctx.before, ctx.data)) return ctx.reject('locked');
    if (!Number.isInteger(amount) || amount <= 0) return ctx.reject('invalid-amount');
    if (amount > draft.bank.deposit) return ctx.reject('not-enough-deposit');
    draft.bank.deposit -= amount;
    draft.player.money += amount;
    ctx.emit({ type: 'bank/withdrew', amount, balance: draft.bank.deposit });
  },
  'bank/term-open': (draft, { productId, amount }, ctx) => {
    const { data, before } = ctx;
    const product = data.termProductById[productId];
    if (!product) return ctx.reject('unknown-term');
    if (!isTermUnlocked(before, data)) return ctx.reject('locked');
    if (!Number.isInteger(amount) || amount < data.bank.term.minAmount) {
      return ctx.reject('invalid-amount');
    }
    if (draft.bank.terms.length >= data.bank.term.maxAccounts) return ctx.reject('term-limit');
    if (amount > draft.player.money) return ctx.reject('not-enough-money');
    if (amount > capRoom(before, data)) return ctx.reject('deposit-cap');
    const termId = draft.bank.nextTermId;
    draft.bank.nextTermId += 1;
    draft.player.money -= amount;
    draft.bank.terms.push({
      id: termId,
      productId,
      amount,
      dailyRate: product.dailyRate,
      days: product.days,
      startDay: draft.clock.day,
    });
    ctx.emit({ type: 'bank/term-opened', termId, productId, amount });
  },
  'bank/term-cancel': (draft, { termId }, ctx) => {
    const index = draft.bank.terms.findIndex((t) => t.id === termId);
    if (index < 0) return ctx.reject('unknown-term');
    const [term] = draft.bank.terms.splice(index, 1);
    draft.player.money += term!.amount;
    ctx.emit({ type: 'bank/term-cancelled', termId, amount: term!.amount });
  },
  'quest/accept': (draft, { key }, ctx) => {
    const { data, before } = ctx;
    if (!isQuestBoardUnlocked(before, data)) return ctx.reject('locked');
    if (draft.player.regionId !== data.quests.region) return ctx.reject('wrong-region');
    const offer = questBoard(before, data).find((o) => o.key === key);
    if (!offer) return ctx.reject('unknown-quest');
    if (draft.quests.taken.includes(key)) return ctx.reject('quest-taken');
    if (draft.quests.active.length >= data.quests.maxActive) return ctx.reject('quest-limit');
    const day = draft.clock.day;
    const quest = {
      id: draft.quests.nextId,
      templateId: offer.templateId,
      clientId: offer.clientId,
      itemId: offer.itemId,
      qty: offer.qty,
      reward: offer.reward,
      acceptedDay: day,
      dueDay: day + offer.days - 1,
      minTier: offer.minTier,
    };
    draft.quests.nextId += 1;
    draft.quests.active.push(quest);
    draft.quests.taken.push(key);
    ctx.emit({
      type: 'quest/accepted',
      questId: quest.id,
      templateId: quest.templateId,
      dueDay: quest.dueDay,
    });
  },
  'quest/deliver': (draft, { questId }, ctx) => {
    const { data } = ctx;
    const quest = draft.quests.active.find((q) => q.id === questId);
    if (!quest) return ctx.reject('unknown-quest');
    // 판 계획(흥정 진열·지불 의사)이 재고·평판으로 정해지므로 판 도중에는 납품하지 않는다
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    if (draft.player.regionId !== data.quests.region) return ctx.reject('wrong-region');
    const { itemId, qty, reward, templateId } = quest;
    const removed = removeFromInventory(
      draft.inventory,
      itemId,
      qty,
      (lot) => !isSpoiled(data, itemId, lot.age) && lot.quality >= quest.minTier,
    );
    if (!removed) return ctx.reject('not-enough-items');
    draft.quests.active = draft.quests.active.filter((q) => q.id !== questId);
    earn(draft, reward);
    recordCraftSale(draft, data, itemId, qty);
    const { gift } = data.questTemplateById[templateId] ?? {};
    if (gift) addToInventory(draft.inventory, gift.item, gift.qty);
    draft.stats['income.quests'] = (draft.stats['income.quests'] ?? 0) + reward;
    draft.stats['quests.completed'] = (draft.stats['quests.completed'] ?? 0) + 1;
    const reputation = changeReputation(draft, data, data.quests.reputation.complete);
    ctx.emit({
      type: 'quest/delivered',
      questId,
      templateId,
      reward,
      reputation,
      ...(gift && { gift }),
    });
  },
  'bank/borrow': (draft, { amount }, ctx) => {
    const { data, before } = ctx;
    if (!isLoanUnlocked(before, data)) return ctx.reject('locked');
    if (!Number.isInteger(amount) || amount <= 0 || amount < data.bank.loan.minAmount)
      return ctx.reject('invalid-amount');
    if (amount > borrowRoom(before, data)) return ctx.reject('loan-cap');
    const day = draft.clock.day;
    if (draft.bank.loan) draft.bank.loan.principal += amount;
    else
      draft.bank.loan = {
        principal: amount,
        interest: 0,
        startDay: day,
        dueDay: day + data.bank.loan.termDays - 1,
        overdue: false,
      };
    // 빌린 돈은 현금 이동(하루 수입이 아님)
    draft.player.money += amount;
    draft.stats['loan.borrowed'] = (draft.stats['loan.borrowed'] ?? 0) + amount;
    ctx.emit({ type: 'bank/borrowed', amount, owed: loanOwed(draft.bank.loan) });
  },
  'bank/repay': (draft, { amount }, ctx) => {
    const { data } = ctx;
    const loan = draft.bank.loan;
    if (!loan) return ctx.reject('no-loan');
    if (!Number.isInteger(amount) || amount <= 0 || amount > loanOwed(loan))
      return ctx.reject('invalid-amount');
    if (amount > draft.player.money) return ctx.reject('not-enough-money');
    const interestPaid = Math.min(amount, loan.interest);
    loan.interest -= interestPaid;
    loan.principal -= amount - interestPaid;
    // 이자는 붙는 밤에 비용으로 셌으므로(정산 리포트) 갚는 돈은 모두 현금 이동
    draft.player.money -= amount;
    let creditUp: number | undefined;
    if (loanOwed(loan) === 0) {
      const max = data.bank.loan.credit.tiers.length - 1;
      if (!loan.overdue && draft.clock.day > loan.startDay && draft.bank.credit < max) {
        draft.bank.credit += 1;
        creditUp = draft.bank.credit;
      }
      draft.bank.loan = null;
    }
    ctx.emit({
      type: 'bank/repaid',
      amount,
      interestPaid,
      owed: loanOwed(draft.bank.loan),
      ...(creditUp !== undefined ? { creditUp } : {}),
    });
  },
  'shop/rent': (draft, { spotId }, ctx) => {
    const { data, before } = ctx;
    if (!isShopUnlocked(before, data)) return ctx.reject('locked');
    const spot = data.spotById[spotId];
    if (!spot || spot.deprecated) return ctx.reject('unknown-spot');
    if (draft.shop.spotId !== null) return ctx.reject('shop-rented');
    if (draft.player.regionId !== spot.region) return ctx.reject('wrong-region');
    // 첫 밤 임대료는 정산 때 낸다. 그만한 돈도 없으면 빌릴 수 없다
    if (draft.player.money < spot.rent) return ctx.reject('not-enough-money');
    draft.shop = { spotId, slots: Array.from({ length: spot.slots }, () => null), clerk: false };
    ctx.emit({ type: 'shop/rented', spotId });
  },
  'shop/close': (draft, _action, ctx) => {
    const spotId = draft.shop.spotId;
    if (spotId === null) return ctx.reject('no-shop');
    closeShop(draft);
    ctx.emit({ type: 'shop/closed', spotId });
  },
  'shop/set-slot': (draft, { slot, itemId, quality, price }, ctx) => {
    const { data, before } = ctx;
    const spot = currentSpot(before, data);
    if (!spot) return ctx.reject('no-shop');
    if (!Number.isInteger(slot) || slot < 0 || slot >= draft.shop.slots.length)
      return ctx.reject('unknown-slot');
    if (!data.itemById[itemId] || data.itemById[itemId].keep) return ctx.reject('unknown-item');
    if (!Number.isInteger(quality) || quality < 0 || quality >= data.market.quality.length)
      return ctx.reject('unknown-item');
    if (!Number.isInteger(price) || price < 1 || price > maxShopPrice(data, itemId, quality))
      return ctx.reject('bad-price');
    draft.shop.slots[slot] = { itemId, quality, price };
    ctx.emit({ type: 'shop/slot-set', slot, itemId, quality, price });
  },
  'shop/clear-slot': (draft, { slot }, ctx) => {
    if (draft.shop.spotId === null) return ctx.reject('no-shop');
    if (!Number.isInteger(slot) || slot < 0 || slot >= draft.shop.slots.length)
      return ctx.reject('unknown-slot');
    draft.shop.slots[slot] = null;
    ctx.emit({ type: 'shop/slot-cleared', slot });
  },
  'shop/hire': (draft, _action, ctx) => {
    if (draft.shop.spotId === null) return ctx.reject('no-shop');
    if (draft.shop.clerk) return ctx.reject('clerk-hired');
    draft.shop.clerk = true;
    ctx.emit({ type: 'shop/clerk', hired: true });
  },
  'shop/fire': (draft, _action, ctx) => {
    if (!draft.shop.clerk) return ctx.reject('no-clerk');
    draft.shop.clerk = false;
    ctx.emit({ type: 'shop/clerk', hired: false });
  },
  'worker/hire': (draft, { siteId, who }, ctx) => {
    const { data, before } = ctx;
    if (!isWorkersUnlocked(before, data)) return ctx.reject('locked');
    const site = data.workSiteById[siteId];
    if (!site || site.deprecated) return ctx.reject('unknown-worksite');
    if (site.unlock && !isUnlocked(before, data, site.unlock)) return ctx.reject('locked');
    if (draft.player.regionId !== site.region) return ctx.reject('wrong-region');
    if (draft.workers.crew.length >= maxWorkers(before, data)) return ctx.reject('worker-limit');
    const came = candidates(before, data, siteId);
    const person = who === undefined ? came[0] : came.find((p) => p.id === who);
    if (!person) return ctx.reject('unknown-worker');
    if (draft.player.money < site.hireFee) return ctx.reject('not-enough-money');
    spend(draft, site.hireFee);
    const workerId = draft.workers.nextId;
    draft.workers.nextId += 1;
    draft.workers.crew.push({ id: workerId, siteId, days: 0, who: person.id, heard: 0 });
    draft.stats['workers.hired'] = (draft.stats['workers.hired'] ?? 0) + 1;
    ctx.emit({ type: 'worker/hired', siteId, workerId, fee: site.hireFee });
  },
  'grand/seat': (draft, { spot, who }, ctx) => {
    const { data, before } = ctx;
    const { trade } = draft;
    if (!isGrandOpen(before, data)) return ctx.reject('locked');
    if (!(spot in trade.stalls)) return ctx.reject('nothing-here');
    if (who !== null && !merchantsFor(before, data).some((m) => m.id === who))
      return ctx.reject('locked');
    const from = who === null ? -1 : trade.stalls.indexOf(who);
    if (from >= 0) trade.stalls[from] = trade.stalls[spot]!;
    trade.stalls[spot] = who;
    const near = touches(data, trade.stalls);
    const fresh = near.filter((t) => !trade.found.includes(t.id)).map((t) => t.id);
    trade.found.push(...fresh);
    const guests = guestsOf(data, trade.stalls);
    const of = (good: boolean) =>
      near.filter((t) => t.good === good && fresh.includes(t.id)).map((t) => t.id);
    ctx.emit({ type: 'grand/seated', pairs: of(true), clashes: of(false), guests });
    const next = data.trade.grand.stars[trade.stars];
    if (next && guests >= next.guests) {
      trade.stars += 1;
      earn(draft, next.gift);
      ctx.emit({ type: 'grand/star', stars: trade.stars, gift: next.gift });
    }
  },
  'neighbor/back': (draft, { id }, ctx) => {
    const { data, before } = ctx;
    const block = backBlock(before, data, id);
    if (block) return ctx.reject(block);
    const stage = backedStage(before, id);
    spend(draft, data.trade.stages[stage]!.money);
    draft.trade.backed[id] = stage + 1;
    ctx.emit({ type: 'neighbor/backed', id, stage: stage + 1 });
  },
  'house/open': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const { regionId } = before.player;
    const def = data.trade.house.branches.find((b) => b.region === regionId);
    if (!isHouseOpen(before, data) || !def) return ctx.reject('locked');
    if (before.trade.branches[regionId]) return ctx.reject('already-done');
    if (before.player.money < def.money) return ctx.reject('not-enough-money');
    spend(draft, def.money);
    draft.trade.branches[regionId] = { head: null, sold: 0 };
    ctx.emit({ type: 'house/opened', regionId });
  },
  'house/head': (draft, { pick }, ctx) => {
    const { data, before } = ctx;
    const { regionId } = before.player;
    const branch = draft.trade.branches[regionId];
    if (!branch) return ctx.reject('locked');
    const { crew } = draft.workers;
    const back = branch.head && 'worker' in branch.head ? branch.head.worker : null;
    const swapIn = pick && 'worker' in pick ? crew.findIndex((w) => w.id === pick.worker) : -1;
    if (pick && 'worker' in pick && swapIn < 0) return ctx.reject('unknown-worker');
    if (pick && 'neighbor' in pick)
      if (!headNeighbors(before, data).some((n) => n.id === pick.neighbor))
        return ctx.reject('locked');
    // 돌아올 일꾼의 자리가 있어야 한다. 바꿔 앉히면 서로 자리를 바꾼다
    if (back && swapIn < 0 && crew.length >= maxWorkers(before, data))
      return ctx.reject('worker-limit');
    const chosen = swapIn >= 0 ? crew.splice(swapIn, 1)[0]! : null;
    if (back) crew.push(back);
    branch.head = chosen
      ? { worker: chosen }
      : pick && 'neighbor' in pick
        ? { neighbor: pick.neighbor }
        : null;
    ctx.emit({ type: 'house/headed', regionId, left: pick === null });
  },
  'house/send': (draft, { to, cargo }, ctx) => {
    const { data, before } = ctx;
    const block = sendBlock(before, data, to, cargo);
    if (block) return ctx.reject(block);
    for (const c of cargo)
      if (
        !removeFromInventory(
          draft.inventory,
          c.itemId,
          c.qty,
          (l) => l.age === c.age && l.quality === c.quality,
        )
      )
        return ctx.reject('not-enough-items');
    loadRun(draft, to, cargo);
    ctx.emit({ type: 'house/sent', to, qty: cargo.reduce((n, c) => n + c.qty, 0) });
  },
  'worker/listen': (draft, { workerId }, ctx) => {
    const worker = draft.workers.crew.find((w) => w.id === workerId);
    if (!worker) return ctx.reject('unknown-worker');
    if (!hasStory(ctx.data, worker)) return ctx.reject('already-done');
    worker.heard += 1;
    ctx.emit({
      type: 'worker/heard',
      workerId,
      story: worker.heard,
      last: isBonded(ctx.data, worker),
    });
  },
  'worker/fire': (draft, { workerId }, ctx) => {
    const index = draft.workers.crew.findIndex((w) => w.id === workerId);
    const worker = draft.workers.crew[index];
    if (!worker) return ctx.reject('unknown-worker');
    const { siteId } = worker;
    draft.workers.crew.splice(index, 1);
    ctx.emit({ type: 'worker/fired', siteId, workerId });
  },
  'worker/recipe': (draft, { siteId, recipeId }, ctx) => {
    const { data, before } = ctx;
    const site = data.workSiteById[siteId];
    if (!site || site.kind !== 'craft') return ctx.reject('unknown-worksite');
    if (recipeId === null) delete draft.workers.recipes[siteId];
    else {
      if (!data.recipeById[recipeId]) return ctx.reject('unknown-zone');
      if (!apprenticeRecipes(before, data, site).some((r) => r.id === recipeId))
        return ctx.reject('no-facility');
      draft.workers.recipes[siteId] = recipeId;
    }
    ctx.emit({ type: 'worker/recipe-set', siteId, recipeId });
  },
  'farm/sow': (draft, { cropId, plots, mate, moss }, ctx) => {
    const { data, before } = ctx;
    if (!isFarmUnlocked(before, data)) return ctx.reject('locked');
    if (draft.player.regionId !== data.farm.region) return ctx.reject('wrong-region');
    const crop = data.cropById[cropId];
    if (!crop || crop.deprecated) return ctx.reject('unknown-crop');
    if (!Number.isInteger(plots) || plots <= 0) return ctx.reject('invalid-amount');
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    if (!canGrow(before, data, crop)) return ctx.reject('out-of-season');
    if (plots > freePlots(before, data)) return ctx.reject('no-free-plot');
    // 섞어 심기(M8-07f): 짝 작물과 한 칸씩 번갈아 심는다
    const other = mate === undefined ? undefined : data.cropById[mate];
    if (mate !== undefined) {
      if (!other || other.deprecated || !pairFor(data, cropId, mate))
        return ctx.reject('unknown-crop');
      if (!canMix(before, data)) return ctx.reject('locked');
      if (!canGrow(before, data, other)) return ctx.reject('out-of-season');
      if (plots < 2) return ctx.reject('invalid-amount');
    }
    const mates = other ? Math.floor(plots / 2) : 0;
    const cost =
      sowCost(before, data, crop, plots - mates) +
      (other ? sowCost(before, data, other, mates) : 0);
    const { item: mossItem, luckMul } = data.farm.moss;
    if (moss && !removeFromInventory(draft.inventory, mossItem, plots))
      return ctx.reject('not-enough-items');
    if (draft.player.money < cost) return ctx.reject('not-enough-money');
    if (!canSpendHours(draft, data, data.farm.sowHours)) return ctx.reject('not-enough-time');
    spend(draft, cost);
    spendHours(draft, data, data.farm.sowHours);
    const mul = (moss ? luckMul : 1) * ((mate && pairFor(data, cropId, mate)?.luckMul) || 1);
    const first = draft.farm.nextId;
    const rows = [
      sproutFinds(before, data, crop, plots - mates, mul, first),
      other ? sproutFinds(before, data, other, mates, mul, first + plots - mates) : [],
    ];
    for (let i = 0; i < plots; i++) {
      const row = other ? i % 2 : 0;
      const id = row ? other!.id : cropId;
      draft.farm.plantings.push({
        id: draft.farm.nextId,
        cropId: id,
        sownDay: draft.clock.day,
        care: [],
        find: rows[row]![other ? Math.floor(i / 2) : i]!,
        strain: strainOf(before, id),
        ...(moss && { moss }),
        ...(other && { mate: row ? cropId : other.id }),
      });
      draft.farm.nextId += 1;
    }
    draft.stats['spent.farm'] = (draft.stats['spent.farm'] ?? 0) + cost;
    ctx.emit({ type: 'farm/sown', cropId, plots, cost, ...(mate !== undefined && { mate }) });
  },
  'farm/harvest': (draft, _action, ctx) => {
    const { data, before } = ctx;
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    if (draft.player.regionId !== data.farm.region) return ctx.reject('wrong-region');
    const ripe = ripePlantings(before, data);
    if (ripe.length === 0) return ctx.reject('nothing-to-harvest');
    if (!canSpendHours(draft, data, data.farm.harvestHours)) return ctx.reject('not-enough-time');
    const opened = ripe.filter((p) => findOpens(data, p));
    const faded = ripe.filter((p) => p.find).length - opened.length;
    const { day, hour } = before.clock;
    const sight = harvestSight(before, data, ripe);
    const legend =
      sight && isFullMatch(sight.match) ? rollLegend(before, data, sight.def, day, hour) : null;
    const yields = [
      ...(legend ? [{ itemId: legend.itemId, qty: 1, quality: 0 }] : []),
      ...ripe.map((p) => harvestYield(before, data, p)),
      ...opened.map((p) => ({ itemId: p.find!, qty: 1, quality: 0 })),
    ];
    if (!canStoreHarvest(before, data, yields)) return ctx.reject('storage-full');
    spendHours(draft, data, data.farm.harvestHours);
    const items = new Map<string, { itemId: string; qty: number; quality: number }>();
    for (const y of yields) {
      addToInventory(draft.inventory, y.itemId, y.qty, 0, y.quality);
      const key = `${y.itemId}/${y.quality}`;
      const entry = items.get(key) ?? { itemId: y.itemId, qty: 0, quality: y.quality };
      entry.qty += y.qty;
      items.set(key, entry);
      draft.stats[`harvested.${y.itemId}`] = (draft.stats[`harvested.${y.itemId}`] ?? 0) + y.qty;
    }
    const done = new Set(ripe.map((p) => p.id));
    draft.farm.plantings = draft.farm.plantings.filter((p) => !done.has(p.id));
    draft.stats['farm.harvests'] = (draft.stats['farm.harvests'] ?? 0) + ripe.length;
    const finds = foundItems(
      data,
      [...(legend ? [legend.itemId] : []), ...opened.map((p) => p.find!)].map((itemId) => ({
        itemId,
      })),
    );
    const omen = sight && settleSight(draft, sight, !!legend, ctx.emit);
    recordFinds(
      draft,
      data,
      data.jobs.farmcare.id,
      finds.map((f) => f.grade),
    );
    const help = harvestHelp(before, data, [...items.values()]);
    addHelp(draft, help, 'harvested.');
    ctx.emit({
      type: 'farm/harvested',
      items: withHelp([...items.values()], help),
      plots: ripe.length,
      ...(help.length > 0 ? { help } : {}),
      ...(finds.length > 0 ? { finds } : {}),
      ...(faded > 0 ? { faded } : {}),
      ...(omen && { omen }),
    });
  },
  'farm/graft': (draft, { stock, scion }, ctx) => {
    const { data, before } = ctx;
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    if (draft.player.regionId !== data.farm.region) return ctx.reject('wrong-region');
    const plot = (id: number) => before.farm.plantings.find((p) => p.id === id);
    const base = plot(stock);
    const block = graftBlock(before, data, base, plot(scion));
    if (block || !base) return ctx.reject(block ?? 'nothing-to-tend');
    const itemId = rollGraft(before, data, base);
    draft.farm.plantings = draft.farm.plantings.filter((p) => p.id !== scion);
    if (itemId) draft.farm.plantings.find((p) => p.id === stock)!.find = itemId;
    draft.farm.graftMisses = itemId ? 0 : before.farm.graftMisses + 1;
    draft.today.graft = true;
    ctx.emit({ type: 'farm/grafted', cropId: base.cropId, itemId });
  },
  'farm/seed': (draft, { plantingId }, ctx) => {
    const { data, before } = ctx;
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    if (draft.player.regionId !== data.farm.region) return ctx.reject('wrong-region');
    const plot = before.farm.plantings.find((p) => p.id === plantingId);
    if (!plot) return ctx.reject('nothing-to-harvest');
    const block = seedBlock(before, data, plot);
    if (block) return ctx.reject(block);
    const strain = strainOf(before, plot.cropId) + 1;
    draft.farm.strains[plot.cropId] = strain;
    draft.farm.plantings = draft.farm.plantings.filter((p) => p.id !== plantingId);
    ctx.emit({ type: 'farm/seeded', cropId: plot.cropId, strain });
  },
  'quest/abandon': (draft, { questId }, ctx) => {
    const quest = draft.quests.active.find((q) => q.id === questId);
    if (!quest) return ctx.reject('unknown-quest');
    if (draft.jobs.active) return ctx.reject('job-in-progress');
    failQuest(draft, ctx.data, quest);
    ctx.emit({
      type: 'quest/abandoned',
      questId,
      templateId: quest.templateId,
      reputation: draft.player.reputation,
    });
  },
  'works/buy': (draft, { assetId }, ctx) => {
    const block = assetBlock(ctx.before, ctx.data, assetId);
    if (block) return ctx.reject(block);
    const price = assetPrice(ctx.before, ctx.data, ctx.data.assetById[assetId]!);
    spend(draft, price);
    draft.works.assets[assetId] = { day: draft.clock.day, resting: false };
    draft.stats['spent.works'] = (draft.stats['spent.works'] ?? 0) + price;
    ctx.emit({ type: 'works/bought', assetId, price });
  },
  'works/rest': (draft, { assetId, resting }, ctx) => {
    if (!hasAsset(ctx.before, assetId)) return ctx.reject('unknown-work');
    draft.works.assets[assetId]!.resting = resting;
    ctx.emit({ type: 'works/rested', assetId, resting });
  },
  'project/fund': (draft, { projectId, amount }, ctx) => {
    const { data, before } = ctx;
    const block = projectBlock(before, data, projectId);
    if (block) return ctx.reject(block);
    const project = data.projectById[projectId]!;
    if (!Number.isInteger(amount) || amount <= 0 || amount > projectMoneyLeft(before, project))
      return ctx.reject('invalid-amount');
    if (before.player.money < amount) return ctx.reject('not-enough-money');
    spend(draft, amount);
    const record = (draft.works.projects[projectId] ??= { ...NEW_PROJECT, items: {} });
    record.paid += amount;
    draft.stats['spent.works'] = (draft.stats['spent.works'] ?? 0) + amount;
    ctx.emit({
      type: 'project/funded',
      projectId,
      amount,
      started: tryStart(draft, project),
    });
  },
  'project/deliver': (draft, { projectId, need, qty }, ctx) => {
    const { data, before } = ctx;
    const block = projectBlock(before, data, projectId);
    if (block) return ctx.reject(block);
    const project = data.projectById[projectId]!;
    const def = project.needs[need];
    if (!def || !Number.isInteger(qty) || qty <= 0) return ctx.reject('invalid-amount');
    if (qty > deliverable(before, data, project, need)) return ctx.reject('not-enough-items');
    takeForNeed(draft, data, def, qty);
    const record = (draft.works.projects[projectId] ??= { ...NEW_PROJECT, items: {} });
    record.items[need] = (record.items[need] ?? 0) + qty;
    ctx.emit({
      type: 'project/delivered',
      projectId,
      need,
      qty,
      started: tryStart(draft, project),
    });
  },
  'ending/see': (draft, _, ctx) => {
    if (finaleDay(ctx.before, ctx.data) === null) return ctx.reject('locked');
    draft.flags[ENDING_FLAG] = true;
    ctx.emit({ type: 'ending/seen' });
  },
  'big/ready': (draft, _, ctx) => {
    const { data, before } = ctx;
    const big = bigToHelp(before, data);
    if (!big) return ctx.reject('nothing-here');
    draft.diary.ready[big.def.id] = big.start;
    const { reputation } = data.world.big;
    changeReputation(draft, data, reputation);
    ctx.emit({ type: 'big/readied', id: big.def.id, reputation });
  },
  'case/solve': (draft, { id, stars }, ctx) => {
    const { data, before } = ctx;
    if (before.jobs.active) return ctx.reject('job-in-progress');
    const best = before.cases.done[id];
    const def = data.cases.list.find((c) => c.id === id);
    if (!def || (!best && caseHere(before, data) !== def)) return ctx.reject('nothing-here');
    const got = Math.min(CASE_STARS, Math.max(1, Math.round(stars)));
    draft.cases.done[id] = Math.max(best ?? 0, got);
    const was = before.player.reputation;
    if (!best) {
      draft.cases.day = before.clock.day + data.cases.restDays + 1;
      changeReputation(draft, data, data.cases.reputation);
    }
    ctx.emit({
      type: 'case/solved',
      id,
      stars: got,
      first: !best,
      friend: (!best && def.friend) || null,
      reputation: draft.player.reputation - was,
    });
  },
  'fete/enjoy': (draft, { ate, played }, ctx) => {
    const { data, before } = ctx;
    const { day } = before.clock;
    const fete = feteOn(data, day);
    if (!fete || before.player.regionId !== data.fete.region) return ctx.reject('nothing-here');
    // 음식의 힘이 판 계획을 바꾸므로 판 도중에는 놀지 않는다
    if (before.jobs.active) return ctx.reject('job-in-progress');
    if (ate) draft.fete.ate = day;
    if (played) draft.fete.went[fete.id] = day;
    const prize = played && before.fete.went[fete.id] === undefined ? fete.prize.id : null;
    ctx.emit({ type: 'fete/enjoyed', id: fete.id, ate, prize });
  },
  'court/judge': (draft, { id, blame, way }, ctx) => {
    const { data, before } = ctx;
    const def = caseNow(before, data);
    if (def?.id !== id || !def.ways[way]) return ctx.reject('nothing-here');
    const right = def.liar === blame;
    draft.court.cases[id] = { way, right };
    draft.court.day = before.clock.day;
    if (right) changeReputation(draft, data, 1);
    const n = judged(before) + 1;
    const prize = data.court.prizes.find((p) => p.after === n)?.id ?? null;
    ctx.emit({ type: 'court/judged', id, right, way, prize });
  },
  'court/rule': (draft, { id, option }, ctx) => {
    const { data, before } = ctx;
    const rule = data.court.rules.find((r) => r.id === id);
    if (!rule?.options.includes(option)) return ctx.reject('nothing-here');
    if (!isCourtOpen(before, data) || judged(before) < rule.after) return ctx.reject('locked');
    draft.court.rules[id] = option;
    ctx.emit({ type: 'court/ruled', id, option });
  },
  'court/pick': (draft, { id, to }, ctx) => {
    const { data, before } = ctx;
    const pick = pickNow(before, data);
    if (pick?.id !== id || !pick.options[to]) return ctx.reject('nothing-here');
    if (before.player.regionId !== data.court.region) return ctx.reject('wrong-region');
    draft.court.picks[id] = { to, day: before.clock.day };
    ctx.emit({ type: 'court/picked', id, to, friend: pick.wish[to] });
  },
  'feast/hold': (draft, { plan }, ctx) => {
    const { data, before } = ctx;
    const block = feastBlock(before, data, plan);
    if (block) return ctx.reject(block);
    for (const id of plan.foods)
      removeFromInventory(draft.inventory, id, FEAST.qty, (l) => !isSpoiled(data, id, l.age));
    spend(draft, feastPrice(plan));
    const guests = feastGuests(before, data, plan);
    const first = guests.filter((id) => !before.feast.came.includes(id));
    draft.feast = { last: before.clock.day, came: [...before.feast.came, ...first] };
    ctx.emit({ type: 'feast/held', guests, first });
  },
  'sail/find': (draft, { isle: id }, ctx) => {
    const { data, before } = ctx;
    const isle = isleById(id);
    if (!isle || !canSail(before, data)) return ctx.reject('nothing-here');
    if (before.sail.found.includes(id)) return ctx.reject('already-done');
    draft.sail.found.push(id);
    if (isle.gift) addToInventory(draft.inventory, isle.gift[0], isle.gift[1]);
    if (isle.fame) changeReputation(draft, data, isle.fame);
    ctx.emit({ type: 'sail/found', isle: id });
  },
  'sail/win': (draft, { isle }, ctx) => {
    if (!ctx.before.sail.found.includes(isle)) return ctx.reject('nothing-here');
    if (!ctx.before.sail.won.includes(isle)) draft.sail.won.push(isle);
  },
  'sail/trade': (draft, { isle }, ctx) => {
    const { data, before } = ctx;
    if (!before.sail.found.includes(isle)) return ctx.reject('nothing-here');
    const block = dealBlock(before, data, isle);
    if (block) return ctx.reject(block);
    const { want, give } = dealToday(before, isle)!;
    removeFromInventory(draft.inventory, want[0], want[1], (l) => !isSpoiled(data, want[0], l.age));
    addToInventory(draft.inventory, give[0], give[1]);
    draft.sail.day = before.clock.day;
  },
  'sail/deliver': (draft, { isle, kept }, ctx) => {
    const { data, before } = ctx;
    const block = cargoBlock(before, data);
    if (block) return ctx.reject(block);
    const { boxes, minutes } = SAIL.cargo;
    if (!Number.isInteger(kept) || kept < 1 || kept > boxes) return ctx.reject('invalid-result');
    if (!cargoToday(before).some((o) => o.isle.id === isle)) return ctx.reject('nothing-here');
    const money = cargoPay(before, data, isle, kept);
    draft.sail.cargo = before.clock.day;
    spendMinutes(draft, data, minutes);
    earn(draft, money);
    ctx.emit({ type: 'sail/delivered', isle, kept, money });
  },
  'sail/fog': (draft, { fog }, ctx) => {
    draft.sail.fog = clearFog(ctx.before.sail.fog, fog);
  },
  'palace/help': (draft, { folk }, ctx) => {
    const { data, before } = ctx;
    const block = palaceBlock(before, folk);
    if (block) return ctx.reject(block);
    const { id, after } = data.fete.palace;
    const lit = Math.min(after, before.palace.lit + 1);
    draft.palace = {
      day: before.clock.day,
      lit,
      helped: { ...before.palace.helped, [folk]: (before.palace.helped[folk] ?? 0) + 1 },
    };
    const prize = lit === after && before.palace.lit < after ? id : null;
    ctx.emit({ type: 'palace/helped', folk, lit, prize });
  },
  'sand/go': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const block = sandBlock(before, data);
    if (block) return ctx.reject(block);
    if (wentToday(before)) return;
    spendHours(draft, data, SAND.hours);
    draft.sand.day = before.clock.day;
    draft.sand.did = [];
  },
  'sand/do': (draft, { what, score }, ctx) => {
    const { data, before } = ctx;
    const next =
      wentToday(before) && !sandBlock(before, data) && sandAfter(before.sand, what, score);
    if (!next) return ctx.reject('nothing-here');
    draft.sand = next;
    if (next.dug === RUINS && before.sand.dug < RUINS) changeReputation(draft, data, SAND.fame);
  },
  'sand/swap': (draft, { id }, ctx) => {
    const { data, before } = ctx;
    const block =
      sandBlock(before, data) ?? (wentToday(before) ? swapBlock(before.sand, id) : 'nothing-here');
    if (block) return ctx.reject(block);
    const food = SAND.foods.some((f) => f.id === id);
    if (food && !canCarry(before, data)) return ctx.reject('storage-full');
    draft.sand = sandSwap(before.sand, id)!;
    if (food) addToInventory(draft.inventory, id, 1);
  },
  'neighbor/greet': (draft, { id, gift }, ctx) => {
    const { data, before } = ctx;
    const block = greetBlock(before, data, id, gift);
    if (block) return ctx.reject(block);
    const free = isFreeGift(gift);
    if (!free) {
      if (before.jobs.active) return ctx.reject('job-in-progress');
      const fresh = (l: { age: number }) => !isSpoiled(data, gift, l.age);
      if (!removeFromInventory(draft.inventory, gift, 1, fresh))
        return ctx.reject('not-enough-items');
    }
    draft.fete.greeted[id] = before.clock.day;
    ctx.emit({ type: 'neighbor/greeted', id, gift, hearts: free ? 1 : 2 });
  },
  'neighbor/hear': (draft, { id }, ctx) => {
    const { data, before } = ctx;
    const def = neighborsHere(before, data).find((n) => n.id === id);
    if (!def || !currentFavor(before, def)) return ctx.reject('no-favor');
    if (isFavorHeard(before, def)) return ctx.reject('already-done');
    const record = neighborRecord(before, id);
    const { step } = record;
    draft.neighbors[id] = { ...record, shown: [...record.shown], heard: step + 1 };
    ctx.emit({ type: 'neighbor/heard', id, step });
  },
  'neighbor/listen': (draft, { id }, ctx) => {
    const { data, before } = ctx;
    const def = neighborsHere(before, data).find((n) => n.id === id);
    const heart = def ? untoldHeart(before, data, def) : null;
    if (heart === null) return ctx.reject('no-favor');
    // 단골 값·전시대처럼 판 계획을 바꿀 수 있으므로 판 도중에는 듣지 않는다
    if (before.jobs.active) return ctx.reject('job-in-progress');
    draft.neighbors[id]!.told = heart + 1;
    ctx.emit({ type: 'neighbor/told', id, heart });
  },
  'neighbor/show': (draft, { id, itemId, quality }, ctx) => {
    const { data, before } = ctx;
    const def = neighborsHere(before, data).find((n) => n.id === id);
    const found =
      def && showable(before, data, def).find((x) => x.itemId === itemId && x.quality === quality);
    if (!found) return ctx.reject('already-done');
    (draft.neighbors[id] ??= { ...NEW_NEIGHBOR, shown: [] }).shown.push(found.key);
    ctx.emit({ type: 'neighbor/shown', id, itemId });
  },
  'shelf/put': (draft, { itemId, age, quality }, ctx) => {
    const { data, before } = ctx;
    if (before.jobs.active) return ctx.reject('job-in-progress');
    if (before.shelf.length >= shelfRoom(before, data)) return ctx.reject('storage-full');
    if (shelfLuck(data, itemId, quality) <= 0 || isSpoiled(data, itemId, age))
      return ctx.reject('unknown-item');
    const same = (l: { age: number; quality: number }) => l.age === age && l.quality === quality;
    if (!removeFromInventory(draft.inventory, itemId, 1, same))
      return ctx.reject('not-enough-items');
    draft.shelf.push({ itemId, quality, age });
    ctx.emit({ type: 'shelf/changed', itemId, put: true });
  },
  'shelf/take': (draft, { index }, ctx) => {
    const { data, before } = ctx;
    if (before.jobs.active) return ctx.reject('job-in-progress');
    const item = before.shelf[index];
    if (!item) return ctx.reject('unknown-item');
    if (!canStore(before, data, item.itemId, 1)) return ctx.reject('storage-full');
    draft.shelf.splice(index, 1);
    addToInventory(draft.inventory, item.itemId, 1, item.age, item.quality);
    ctx.emit({ type: 'shelf/changed', itemId: item.itemId, put: false });
  },
  'cook/own': (draft, { picks, result }, ctx) => {
    const { data, before } = ctx;
    const { cooking } = data;
    const ids = potItems(draft, picks, ctx);
    const known = ownSlotOf(before, ids);
    if (result === null && known < 0) return ctx.reject('invalid-result');
    const slot = known >= 0 ? known : freeOwnSlot(before, data);
    if (slot < 0) return ctx.reject('own-full');
    const item = cooking.own.items[slot]!;
    const score =
      result === null
        ? cooking.fire.auto
        : replayFire(makeFirePlan(before, data, OWN_FIRE), result);
    if (score === null) return ctx.reject('invalid-result');
    const plain = tierFor(data, picksValue(data, picks), score);
    const tier = relished(before, data, feastTier(before, data, item, plain, score));
    const { kitchen } = draft;
    if (known < 0) {
      while (kitchen.own.length < slot) kitchen.own.push(null);
      kitchen.own[slot] = makeOwn(data, ids);
    }
    for (const id of ids) if (!kitchen.tasted.includes(id)) kitchen.tasted.push(id);
    noteBrew(draft, data, item, ids);
    const bowls = serve(draft, ctx, item, tier);
    draft.stats['cooked.meals'] = (draft.stats['cooked.meals'] ?? 0) + 1;
    ctx.emit({ type: 'cook/made', itemId: item, tier, score, bowls, fresh: known < 0 });
  },
  'cook/name': (draft, { slot, name, emoji }, ctx) => {
    const dish = ctx.before.kitchen.own[slot];
    if (!dish) return ctx.reject('unknown-item');
    draft.kitchen.own[slot] = renamed(ctx.data, dish, name, emoji);
  },
  'cook/forget': (draft, { slot }, ctx) => {
    const block = forgetBlock(ctx.before, ctx.data, slot);
    if (block) return ctx.reject(block);
    draft.kitchen.own[slot] = null;
  },
  'cook/make': (draft, { picks, result, swap }, ctx) => {
    const { data, before } = ctx;
    const { cooking } = data;
    const ids = potItems(draft, picks, ctx);
    if (swap && !canSwap(before, data)) return ctx.reject('locked');
    if (swap && !(picks[swap.at] && cooking.groups.some((g) => g.id === swap.group)))
      return ctx.reject('invalid-result');
    const { item, least, hints } = planCook(before, data, ids, swap);
    const known = before.kitchen.known[item];
    if (result === null && known === undefined) return ctx.reject('invalid-result');
    const score =
      result === null ? cooking.fire.auto : replayFire(makeFirePlan(before, data, item), result);
    if (score === null) return ctx.reject('invalid-result');
    // 비법과 하늘 상은 정해진 등급보다 낮아지지 않고, 비싼 재료로 끓이면 더 높아진다
    const plain = Math.max(least, tierFor(data, picksValue(data, picks), score));
    const tier = relished(before, data, feastTier(before, data, item, plain, score));
    for (const { secret: near, mask } of hints) {
      const key = secretRecord(near);
      draft.stats[key] = (draft.stats[key] ?? 0) | mask;
    }
    const bowls = serve(draft, ctx, item, tier);
    draft.kitchen.known[item] = Math.max(known ?? 0, tier);
    noteBrew(draft, data, item, ids);
    draft.stats['cooked.meals'] = (draft.stats['cooked.meals'] ?? 0) + 1;
    ctx.emit({
      type: 'cook/made',
      itemId: item,
      tier,
      score,
      bowls,
      fresh: known === undefined,
      ...(hints.length > 0 && {
        hints: hints.map((h) => ({ itemId: h.secret.item, mask: h.mask })),
      }),
    });
  },
  'meal/eat': (draft, { itemId, age, quality }, ctx) => {
    const { data, before } = ctx;
    if (!dishOf(data, itemId)) return ctx.reject('unknown-item');
    // 판 계획이 능력치를 본다
    if (before.jobs.active) return ctx.reject('job-in-progress');
    const full = eatBlock(before, data, itemId);
    if (full) return ctx.reject(full);
    if (isSpoiled(data, itemId, age)) return ctx.reject('spoiled');
    const same = (l: { age: number; quality: number }) => l.age === age && l.quality === quality;
    if (!removeFromInventory(draft.inventory, itemId, 1, same))
      return ctx.reject('not-enough-items');
    const bowl = { day: before.clock.day, itemId, tier: quality };
    if (todaysMeal(before)) draft.kitchen.second = bowl;
    else draft.kitchen.meal = bowl;
    // 몸이 없는 음식을 둘째로 먹으면 첫 그릇의 몸이 그대로 간다
    const body = brewOf(before, itemId);
    if (body) draft.kitchen.body = { day: before.clock.day, id: body };
    draft.stats['meals.eaten'] = (draft.stats['meals.eaten'] ?? 0) + 1;
    ctx.emit({ type: 'meal/eaten', itemId, tier: quality });
    const add = mealSlots(data, quality);
    if (add > 0) {
      const { days } = data.pets.extra.meal;
      widen(draft, 'meal', add, days);
      ctx.emit({ type: 'pet/widened', add, days });
    }
  },
  'meal/water': (draft, _, ctx) => {
    if (!bodyToday(ctx.before)) return ctx.reject('already-done');
    draft.kitchen.body = null;
  },
  'fair/enter': (draft, { who }, ctx) => {
    const { data, before } = ctx;
    const block = fairBlock(before, data, who);
    if (block) return ctx.reject(block);
    const { tries, won } = fairToday(before);
    spendHours(draft, data, data.fair.hours);
    Object.assign(draft.fair, { day: before.clock.day, tries: tries + 1, at: who, won: [...won] });
  },
  'fair/finish': (draft, { won }, ctx) => {
    const { data, before } = ctx;
    const { at: who, tries } = fairToday(before);
    const match = who && matchOf(data, before.clock.day, who);
    if (!match) return ctx.reject('nothing-here');
    const { contest, master } = match;
    const { fair } = draft;
    fair.at = null;
    const first = won && !fair.wins[who];
    if (won) {
      fair.won.push(who);
      fair.wins[who] = (fair.wins[who] ?? 0) + 1;
      if (master) draft.pets.essence.legend = (draft.pets.essence.legend ?? 0) + 1;
    }
    const { win, lose } = data.fair.fame;
    ctx.emit({
      type: 'fair/finished',
      who,
      won,
      first,
      opening: tries === 1,
      field: contest.field,
      // 졌을 때의 명성은 그 장날에 한 번만
      fame: won ? win[master ? 3 : fairLevel(before, data, contest)]! : tries === 1 ? lose : 0,
      host: contest.host,
    });
  },
  'lord/call': (draft, { zone, bait }, ctx) => {
    const { data, before } = ctx;
    const block = lordBlock(before, data, zone, bait);
    if (block) return ctx.reject(block);
    const lord = lordOf(data, zone)!;
    const sky = lordSkyToday(before, data, lord);
    const liked = bait === lord.bait;
    if (!baitDef(data, bait)?.keep) removeFromInventory(draft.inventory, bait, 1);
    const { lords } = draft;
    const known = (lords.known[zone] ?? 0) | (liked ? KNOWS_BAIT : 0) | (sky ? KNOWS_SKY : 0);
    if (known > 0) lords.known[zone] = known;
    const came = liked && sky;
    if (came) {
      lords.at = zone;
      draft.stats['lords.calls'] = (draft.stats['lords.calls'] ?? 0) + 1;
    } else lords.tried[zone] = before.clock.day;
    spendHours(draft, data, data.jobs.fishing.lordHours);
    ctx.emit({ type: 'lord/called', zone, came, bait: liked, sky });
  },
  'lord/finish': (draft, { won }, ctx) => {
    const { data, before } = ctx;
    const zone = before.lords.at;
    const lord = zone && lordOf(data, zone);
    if (!lord) return ctx.reject('nothing-here');
    const { lords } = draft;
    lords.at = null;
    const first = won && !lords.wins[zone];
    const size = lordSize(before, lord);
    const record = won && size > (lords.best[zone] ?? 0);
    if (won) {
      lords.wins[zone] = (lords.wins[zone] ?? 0) + 1;
      if (record) lords.best[zone] = size;
      // 이긴 날에는 쉬게 둔다. 놓친 날에는 다시 부를 수 있다
      lords.tried[zone] = before.clock.day;
      addToInventory(draft.inventory, lord.gift.item, lord.gift.qty);
    }
    const money = first ? lord.money : 0;
    earn(draft, money);
    ctx.emit({
      type: 'lord/finished',
      zone,
      won,
      first,
      money,
      size,
      record,
      gift: won ? lord.gift : null,
    });
  },
  'ring/enter': (draft, { who, team }, ctx) => {
    const { data, before } = ctx;
    const block = ringBlock(before, data, who, team);
    if (block) return ctx.reject(block);
    spendHours(draft, data, data.ring.hours);
    draft.ring.at = { who, team };
    draft.ring.team = team;
    draft.ring.bouts++;
  },
  'ring/finish': (draft, { won }, ctx) => {
    const { data, before } = ctx;
    const { at } = before.ring;
    const master = at && ringMaster(data, at.who);
    if (!master) return ctx.reject('nothing-here');
    const { ring } = draft;
    ring.at = null;
    const first = won && !ring.wins[at.who];
    const list = won ? ring.wins : ring.losses;
    list[at.who] = (list[at.who] ?? 0) + 1;
    earn(draft, first ? master.money : 0);
    const gift = (first && master.gift) || null;
    if (gift) addToInventory(draft.inventory, gift.item, gift.qty);
    const hearts = won ? data.ring.bond.won : data.ring.bond.lost;
    const team = at.team.flatMap((no) => petOf(draft, data, no) ?? []);
    const learned = team.flatMap((pet) => {
      const skill = cherish(data, pet, hearts);
      return skill ? [{ pet: pet.own.no, skill }] : [];
    });
    if (first && team[0]) learn(data, team[0], master.skill);
    const heard = won || ring.wins[at.who] ? -1 : data.ring.tipAfter.indexOf(ring.losses[at.who]!);
    ctx.emit({
      type: 'ring/finished',
      who: at.who,
      won,
      first,
      money: first ? master.money : 0,
      hearts,
      pet: at.team[0]!,
      gift,
      tip: master.tips[heard] ?? null,
      learned,
    });
  },
  'inn/enter': (draft, { who }, ctx) => {
    const { data, before } = ctx;
    const block = innBlock(before, data, who);
    if (block) return ctx.reject(block);
    spendHours(draft, data, data.inn.hours);
    draft.inn.at = who;
    draft.inn.bouts++;
  },
  'inn/finish': (draft, { won }, ctx) => {
    const { data, before } = ctx;
    const who = before.inn.at;
    const rival = who && innRival(data, who);
    if (!rival) return ctx.reject('nothing-here');
    const { inn } = draft;
    inn.at = null;
    const first = won && !inn.wins[who];
    const list = won ? inn.wins : inn.losses;
    list[who] = (list[who] ?? 0) + 1;
    const money = first ? rival.money : 0;
    earn(draft, money);
    // 이미 꺾은 상대의 버릇은 다 안다
    const heard = won || inn.wins[who] ? -1 : data.inn.tipAfter.indexOf(inn.losses[who]!);
    ctx.emit({
      type: 'inn/finished',
      who,
      won,
      first,
      money,
      field: data.inn.field,
      fame: first ? data.inn.fame.first : won ? data.inn.fame.again : 0,
      host: data.inn.host,
      tip: rival.tips[heard] ?? null,
    });
  },
  'wander/enter': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const block = wandererBlock(before, data);
    if (block) return ctx.reject(block);
    passMinutes(draft, data, data.wanderers.hours * 60);
    draft.wanderers.at = wandererNow(before, data)!.who.id;
    draft.wanderers.bouts++;
  },
  'wander/finish': (draft, { won, known }, ctx) => {
    const { data, before } = ctx;
    const who = before.wanderers.at;
    const def = who && wandererOf(data, who);
    if (!def) return ctx.reject('nothing-here');
    if (!Number.isInteger(known) || known < 0 || known >= 2 ** def.forms.length)
      return ctx.reject('invalid-result');
    const { wanderers } = draft;
    const { fame, field } = data.wanderers;
    const first = won && !wanderers.wins[who];
    const list = won ? wanderers.wins : wanderers.losses;
    list[who] = (list[who] ?? 0) + 1;
    wanderers.at = null;
    wanderers.seen[who] = (wanderers.seen[who] ?? 0) | known;
    if (won) wanderers.beaten = draft.clock.day;
    const money = first ? def.money : 0;
    earn(draft, money);
    ctx.emit({
      type: 'wander/finished',
      who,
      won,
      first,
      money,
      field,
      fame: first ? fame.first : won ? fame.again : 0,
      // 이미 꺾은 상대의 버릇은 다 안다
      tip: (!won && !wanderers.wins[who] && def.tips[wanderers.losses[who]! - 1]) || null,
    });
  },
  'card/enter': (draft, { who }, ctx) => {
    const { data, before } = ctx;
    const block = cardBlock(before, data, who);
    if (block) return ctx.reject(block);
    spendHours(draft, data, data.cards.hours);
    draft.cards.at = who;
    draft.cards.bouts++;
  },
  'card/finish': (draft, { won }, ctx) => {
    const { data, before } = ctx;
    const who = before.cards.at;
    const rival = who && cardRival(data, who);
    if (!rival) return ctx.reject('nothing-here');
    const { cards } = draft;
    cards.at = null;
    const first = won && !cards.wins[who];
    const list = won ? cards.wins : cards.losses;
    list[who] = (list[who] ?? 0) + 1;
    const { hearts, tipAfter } = data.cards;
    const heard = won || cards.wins[who] ? -1 : tipAfter.indexOf(cards.losses[who]!);
    ctx.emit({
      type: 'card/finished',
      who,
      neighbor: rival.who,
      won,
      first,
      hearts: first ? hearts.first : won ? hearts.again : 0,
      tip: rival.tips[heard] ?? null,
    });
  },
  'card/deck': (draft, { deck }, ctx) => {
    const { data, before } = ctx;
    if (before.cards.at) return ctx.reject('already-done');
    if (!isDeckReady(before, data, deck)) return ctx.reject('invalid-result');
    draft.cards.deck = { ...deck };
  },
  'grove/plant': (draft, { spot, kind }, ctx) => {
    const { data, before } = ctx;
    const { grove } = groveDraft(draft, ctx);
    const def = treeDef(data, kind);
    if (!def || !Number.isInteger(spot) || spot < 0 || spot >= data.grove.spots)
      return ctx.reject('unknown-spot');
    if (grove.trees[spot]) return ctx.reject('no-free-plot');
    if (before.player.money < def.price) return ctx.reject('not-enough-money');
    spend(draft, def.price);
    while (grove.trees.length <= spot) grove.trees.push(null);
    const grown = before.clock.day + data.grove.growDays;
    grove.trees[spot] = { kind, since: grown, grown, graft: null };
  },
  'grove/graft': (draft, { spot, kind }, ctx) => {
    const { data, before } = ctx;
    const { grove } = groveDraft(draft, ctx);
    if (!scionsFor(before, data, spot).some((t) => t.id === kind))
      return ctx.reject('nothing-to-tend');
    if (before.player.money < data.grove.graftPrice) return ctx.reject('not-enough-money');
    spend(draft, data.grove.graftPrice);
    grove.trees[spot]!.graft = { kind, since: before.clock.day };
  },
  'grove/fell': (draft, { spot }, ctx) => {
    const { grove } = groveDraft(draft, ctx);
    if (!grove.trees[spot]) return ctx.reject('nothing-here');
    grove.trees[spot] = null;
  },
  'grove/buy': (draft, { kind, name }, ctx) => {
    const { data, before } = ctx;
    const { grove } = groveDraft(draft, ctx);
    const def = animalDef(data, kind);
    if (!def) return ctx.reject('unknown-pet');
    if (grove.animals.length >= data.grove.pens) return ctx.reject('pets-full');
    if (before.player.money < def.price) return ctx.reject('not-enough-money');
    spend(draft, def.price);
    grove.animals.push({
      id: grove.nextId++,
      kind,
      name: cleanName(name) ?? def.name,
      love: 0,
      since: before.clock.day,
      made: 0,
      stroked: 0,
      fed: 0,
      known: false,
    });
  },
  'grove/name': (draft, { id, name }, ctx) => {
    const { grove } = groveDraft(draft, ctx);
    const a = grove.animals.find((x) => x.id === id);
    if (!a) return ctx.reject('unknown-pet');
    a.name = cleanName(name) ?? animalDef(ctx.data, a.kind)!.name;
  },
  // 이웃 농장으로 보낸다. 산 값의 반을 돌려받는다
  'affair/pick': (draft, { step, pick }, ctx) => {
    const { before, data } = ctx;
    if (before.jobs.active) return ctx.reject('job-in-progress');
    const here = affairHere(before, data);
    const chosen = here && before.affair.step === step ? here.step.picks[pick] : undefined;
    if (!here || !chosen) return ctx.reject('no-happening');
    const { def } = here;
    const block = affairBlock(before, data, def, chosen);
    if (block) return ctx.reject(block);
    const { give } = chosen;
    if (give) removeFromInventory(draft.inventory, give.item, give.qty, (l) => usableLot(data, l));
    if (chosen.pay) spend(draft, chosen.pay * affairShare(before, data));
    const { day } = before.clock;
    if (chosen.to) {
      const now = !!chosen.now;
      draft.affair = { ...before.affair, step: chosen.to, day: now ? day : day + 1 };
      ctx.emit({ type: 'affair/moved', id: def.id, step: chosen.to, now });
      return;
    }
    const end = def.ends[chosen.end!]!;
    const money = end.pay * affairShare(before, data);
    earn(draft, money);
    const items = end.item ? [{ itemId: end.item.item, qty: end.item.qty }] : [];
    for (const { itemId, qty } of items) {
      addToInventory(draft.inventory, itemId, qty);
      draft.stats[`found.${itemId}`] = (draft.stats[`found.${itemId}`] ?? 0) + qty;
    }
    const was = before.player.reputation;
    if (end.reputation) changeReputation(draft, data, end.reputation);
    draft.affair = {
      id: null,
      step: '',
      day: day + data.affairs.restDays + 1,
      ended: { ...before.affair.ended, [def.id]: chosen.end! },
    };
    ctx.emit({
      type: 'affair/ended',
      id: def.id,
      end: chosen.end!,
      money,
      items,
      reputation: draft.player.reputation - was,
    });
  },
  'talk/heard': (draft, { key, ouch, aside }) => {
    if (aside) return noteSaid(draft, key);
    const stat = ouch ? 'odd.ouch' : 'odd.chat';
    draft.stats[stat] = (draft.stats[stat] ?? 0) + 1;
    if (!ouch) noteSaid(draft, key);
  },
  'talk/count': (draft, _action, ctx) => {
    const ids = newNicknames(ctx.before, ctx.data);
    if (ids.length === 0) return;
    draft.talk.got.push(...ids);
    ctx.emit({ type: 'talk/named', ids });
  },
  'talk/name': (draft, { id }, ctx) => {
    if (id !== null && !ctx.before.talk.got.includes(id)) return ctx.reject('locked');
    draft.talk.name = id;
  },
  'note/drop': (draft, _action, ctx) => {
    if (!ctx.before.note.held) return ctx.reject('nothing-here');
    draft.note = { ...ctx.before.note, id: null, held: false, day: ctx.before.clock.day + 1 };
  },
  'folk/later': (draft, _action, ctx) => {
    const call = folkCall(ctx.before);
    if (!call) return ctx.reject('nothing-here');
    const step = ctx.before.folk.who[call.id]?.step ?? 0;
    draft.folk.who[call.id] = { step, day: ctx.before.clock.day, put: call.put + 1 };
  },
  'folk/wall': (draft, { strings }, ctx) => {
    const { before, data } = ctx;
    const { item, most } = folkData.wall;
    const call = folkCall(before);
    if (call?.id !== folkData.wall.id) return ctx.reject('nothing-here');
    if (!Number.isInteger(strings) || strings < 0 || strings > most)
      return ctx.reject('invalid-result');
    // 창고에 들어가는 만큼만 남고 나머지는 둘이 먹는다
    const room = Math.floor(storageFree(before, data) / data.itemById[item]!.volume);
    const got = Math.max(0, Math.min(strings, room));
    if (got > 0) {
      addToInventory(draft.inventory, item, got);
      draft.stats[`found.${item}`] = (draft.stats[`found.${item}`] ?? 0) + got;
    }
    const { day } = before.clock;
    draft.folk.who[call.id] = { step: 1, day, put: 0 };
    draft.folk.tree ??= day;
    draft.folk.tales[WALL_TALE] = { day, won: true, n: strings };
    ctx.emit({ type: 'folk/walled', got });
  },
  'folk/stall': (draft, { won }, ctx) => {
    const { before } = ctx;
    const { id, pay } = folkData.stall;
    if (!stallCalls(before) || before.folk.tales[STALL_TALE]) return ctx.reject('nothing-here');
    const { day } = before.clock;
    draft.folk.who[id] = { step: 1, day, put: 0 };
    draft.folk.tales[STALL_TALE] = { day, won };
    const paid = won ? pay : 0;
    draft.player.money += paid;
    ctx.emit({ type: 'folk/stalled', paid });
  },
  'folk/page': (draft, { mine, seen }, ctx) => {
    const { before } = ctx;
    const past = before.folk.pages[FIRST_PAGE];
    const first = stallCalls(before) && before.folk.tales[STALL_TALE] !== undefined;
    // 한 번 적은 장은 언제든 다시 우긴다. 내 말대로 적은 것은 져도 그대로다
    if (before.jobs.active || !(past || first)) return ctx.reject('nothing-here');
    const { day } = before.clock;
    if (first) draft.folk.who[folkData.stall.id] = { step: 2, day, put: 0 };
    const now = mine || (past?.mine ?? false);
    draft.folk.pages[FIRST_PAGE] = {
      day: past?.day ?? day,
      mine: now,
      seen: [...new Set([...(past?.seen ?? []), ...seen])].slice(0, 40),
    };
    ctx.emit({ type: 'folk/paged', mine: now });
  },
  'together/done': (draft, { id, sign }, ctx) => {
    const yard = id === 'laundry' && yardNow(ctx.before);
    const now = yard ? 'laundry' : eveNow(ctx.before, ctx.data);
    if (!now || now !== id) return ctx.reject('nothing-here');
    if (now === 'sign') {
      if (!sign || !Number.isInteger(sign) || sign < 1 || sign > togetherData.signs.length)
        return ctx.reject('invalid-result');
      draft.together.sign = sign;
    }
    giveFavor(draft, ctx.data, eveFavor(togetherData.eves.find((e) => e.id === now)!));
    draft.together.done[now] = ctx.before.clock.day;
    ctx.emit({ type: 'together/did', id: now });
    if (!yard) return;
    // 염소가 밥을 얻어먹고 따라온다
    const own = addPet(draft, ctx.data, togetherData.goat, { locked: true });
    ctx.emit({
      type: 'pet/joined',
      petId: own.kind,
      no: own.no,
      attr: own.attr,
      follows: draft.pets.with.slice(0, ctx.data.pets.company).includes(own.no),
    });
  },
  'together/soup': (draft, _action, ctx) => {
    if (!soupReady(ctx.before)) return ctx.reject('nothing-here');
    draft.together.soup = ctx.before.clock.day;
    ctx.emit({ type: 'together/fed', healed: soothe(draft) });
  },
  'rival/won': (draft, { id, made }, ctx) => {
    const { before, data } = ctx;
    const now = rivalNow(before, id);
    if (!now?.ready || before.jobs.active) return ctx.reject('locked');
    if (data.neighborById[id]!.region !== before.player.regionId) return ctx.reject('nothing-here');
    const { round, done, def } = now;
    const makes = def.at !== null && round === def.rounds;
    if (made !== null && !(makes && Number.isInteger(made) && made > 0 && made <= MADE_KINDS))
      return ctx.reject('invalid-result');
    // 다 이긴 뒤의 판은 재미로만 한다. 만든 것은 바꿔 놓을 수 있다
    if (!done) markWon(draft, now, made);
    else if (made !== null) draft.stats[`${def.record}.made`] = made;
    // 열린 공방과 숲을 바로 써 볼 수 있게, 빈 자리에만 채워 준다
    const gifts = (now.won === 0 ? (def.gifts ?? []) : []).filter(
      (g) => !before.tools.equipped[data.toolById[g]!.slot],
    );
    for (const g of gifts) {
      if (!draft.tools.owned.includes(g)) draft.tools.owned.push(g);
      draft.tools.equipped[data.toolById[g]!.slot] = g;
    }
    ctx.emit({ type: 'rival/beaten', id, round, first: !done, gifts });
  },
  'rival/lost': (draft, { id }, ctx) => {
    const now = rivalNow(ctx.before, id);
    if (!now?.ready || ctx.before.jobs.active) return ctx.reject('locked');
    markLost(draft, now);
  },
  'night/enter': (draft, _action, ctx) => {
    const block = nightBlock(ctx.before, ctx.data);
    if (block) return ctx.reject(block);
    draft.night.at = draft.night.gone = ctx.before.clock.day;
  },
  'night/finish': (draft, { deals, won }, ctx) => {
    const { before, data } = ctx;
    if (before.night.at !== before.clock.day) return ctx.reject('nothing-here');
    const put = ({ itemId, qty }: { itemId: string; qty: number }) => {
      addToInventory(draft.inventory, itemId, qty);
      draft.stats[`found.${itemId}`] = (draft.stats[`found.${itemId}`] ?? 0) + qty;
    };
    const done = fairDeals(before, data, deals);
    for (const { want, give } of done) {
      removeFromInventory(draft.inventory, want.itemId, want.qty, (l) => usableLot(data, l));
      put(give);
    }
    const first = won && before.night.wins < data.night.rivals.length;
    let gift = won && !first ? wrestleGift(before, data) : null;
    // 창고가 차면 도깨비가 도로 가져간다
    if (gift && gift.qty * data.itemById[gift.itemId]!.volume > storageFree(draft, data))
      gift = null;
    if (gift) put(gift);
    const prize = first ? nightRival(before, data).prize.id : null;
    draft.night.at = null;
    if (won) draft.night.wins++;
    ctx.emit({ type: 'night/finished', deals: done, won, prize, gift });
  },
  'grove/part': (draft, { id }, ctx) => {
    const { grove } = groveDraft(draft, ctx);
    const a = grove.animals.find((x) => x.id === id);
    if (!a) return ctx.reject('unknown-pet');
    grove.animals = grove.animals.filter((x) => x.id !== id);
    draft.player.money += Math.floor(animalDef(ctx.data, a.kind)!.price / 2);
  },
  'grove/stroke': (draft, { id }, ctx) => {
    const { grove } = groveDraft(draft, ctx);
    const a = grove.animals.find((x) => x.id === id);
    if (!a) return ctx.reject('unknown-pet');
    if (a.stroked === ctx.before.clock.day) return ctx.reject('already-done');
    a.stroked = ctx.before.clock.day;
    fonder(ctx, a, ctx.data.grove.love.stroke, false);
  },
  'grove/feed': (draft, { id, itemId }, ctx) => {
    const { data, before } = ctx;
    const { grove } = groveDraft(draft, ctx);
    const a = grove.animals.find((x) => x.id === id);
    if (!a) return ctx.reject('unknown-pet');
    if (a.fed === before.clock.day) return ctx.reject('already-done');
    if (!data.farm.crops.some((c) => c.item === itemId)) return ctx.reject('pet-dislikes');
    if (!removeFromInventory(draft.inventory, itemId, 1)) return ctx.reject('not-enough-items');
    const liked = likes(before, data, a) === itemId;
    a.fed = before.clock.day;
    if (liked) a.known = true;
    fonder(ctx, a, liked ? data.grove.love.liked : data.grove.love.feed, liked);
  },
  'grove/hive': (draft, { flower }, ctx) => {
    const { data, before } = ctx;
    const { grove } = groveDraft(draft, ctx);
    if (!flowerDef(data, flower)) return ctx.reject('unknown-spot');
    if (grove.hives.length >= data.grove.hives) return ctx.reject('yard-max');
    if (before.player.money < data.grove.hivePrice) return ctx.reject('not-enough-money');
    spend(draft, data.grove.hivePrice);
    grove.hives.push({ flower, since: before.clock.day });
  },
  // 옮기면 모으던 꿀은 두고 간다
  'grove/move': (draft, { hive, flower }, ctx) => {
    const { grove } = groveDraft(draft, ctx);
    const h = grove.hives[hive];
    if (!h || !flowerDef(ctx.data, flower) || h.flower === flower)
      return ctx.reject('unknown-spot');
    Object.assign(h, { flower, since: ctx.before.clock.day });
  },
  'grove/gather': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const { grove } = groveDraft(draft, ctx);
    const goods = groveGoods(before, data);
    if (goods.length === 0) return ctx.reject('nothing-to-harvest');
    if (!canSpendHours(before, data, data.grove.hours)) return ctx.reject('not-enough-time');
    if (!canStoreHarvest(before, data, goods)) return ctx.reject('storage-full');
    spendHours(draft, data, data.grove.hours);
    for (const { itemId, qty, quality } of goods) {
      addToInventory(draft.inventory, itemId, qty, 0, quality);
      draft.stats[`harvested.${itemId}`] = (draft.stats[`harvested.${itemId}`] ?? 0) + qty;
    }
    before.grove.trees.forEach((t, i) => {
      if (!t) return;
      const to = grove.trees[i]!;
      to.since = fruitOn(before, data, t).at;
      if (t.graft) to.graft!.since = fruitOn(before, data, t.graft).at;
    });
    before.grove.animals.forEach((a, i) => {
      const { n, at } = giftOf(before, data, a);
      grove.animals[i]!.since = at;
      if (heartsOf(data, a) === FULL_HEARTS) grove.animals[i]!.made += n;
    });
    before.grove.hives.forEach((h, i) => (grove.hives[i]!.since = honeyIn(before, data, h).at));
    ctx.emit({ type: 'grove/gathered', items: goods });
  },
  'feud/enter': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const block = feudBlock(before, data);
    if (block) return ctx.reject(block);
    const { feud } = draft;
    const { no } = warSeason(data, before.clock.day);
    // 철이 바뀌면 새로 센다
    if (feud.season !== no) Object.assign(feud, { season: no, wins: 0, losses: 0 });
    feud.at = before.clock.day;
    spendHours(draft, data, data.feud.war.hours);
  },
  'feud/finish': (draft, { mine, his }, ctx) => {
    const { data, before } = ctx;
    const { war, who } = data.feud;
    const { feud } = draft;
    if (!feud.at) return ctx.reject('nothing-here');
    for (const n of [mine, his])
      if (!Number.isInteger(n) || n < 0 || n > MAX_SCORE) return ctx.reject('invalid-result');
    const { id } = warSeason(data, before.feud.at);
    const won = mine > his;
    feud.done = feud.at;
    feud.at = 0;
    if (won) feud.wins++;
    else feud.losses++;
    const took = won && feud.wins === war.toWin;
    if (took) feud.won[id] = (feud.won[id] ?? 0) + 1;
    const money = mine * war.coin;
    earn(draft, money);
    ctx.emit({
      type: 'feud/finished',
      mine,
      his,
      won,
      money,
      who,
      season: took ? id : null,
      hearts: took ? war.hearts : 0,
    });
  },
  'auction/enter': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const block = auctionBlock(before, data);
    if (block) return ctx.reject(block);
    draft.feud.auction.at = before.clock.day;
    draft.feud.auction.lots = pickLots(before, data);
    spendHours(draft, data, data.feud.auction.hours);
  },
  'auction/finish': (draft, { bids }, ctx) => {
    const { data, before } = ctx;
    const { at, lots } = before.feud.auction;
    if (!at) return ctx.reject('nothing-here');
    if (
      bids.length !== LOT_COUNT ||
      bids.some((p) => p !== null && (!Number.isInteger(p) || p < 1))
    )
      return ctx.reject('invalid-result');
    const inside = lotsInside(auctionSeed(before, at));
    let cost = 0;
    let gain = 0;
    const out = lots.map((itemId, i) => {
      const price = bids[i]!;
      const unit = data.itemById[itemId]!.basePrice;
      if (price !== null) {
        cost += price * unit;
        gain += (inside[i]! - price) * unit;
        addToInventory(draft.inventory, itemId, inside[i]!);
      }
      return { itemId, inside: inside[i]!, price };
    });
    if (cost > before.player.money) return ctx.reject('not-enough-money');
    spend(draft, cost);
    const { auction } = draft.feud;
    Object.assign(auction, { at: 0, done: at, lots: [], best: Math.max(auction.best, gain) });
    ctx.emit({ type: 'auction/finished', lots: out, gain });
  },
  'tavern/enter': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const block = tavernBlock(before, data);
    if (block) return ctx.reject(block);
    spendHours(draft, data, data.tavern.hours);
    draft.tavern.at = before.clock.day;
  },
  'tavern/finish': (draft, { serves }, ctx) => {
    const { data, before } = ctx;
    const { tavern } = data;
    const { day } = before.clock;
    if (before.tavern.at !== day) return ctx.reject('nothing-here');
    const guests = tavernGuests(before, data, day);
    if (serves.length !== guests.length) return ctx.reject('invalid-result');
    let money = 0;
    let hits = 0;
    const out = guests.map(({ patron, need }, i) => {
      const s = serves[i];
      if (!s) return { id: patron.id, verdict: null, money: 0, regular: false };
      const verdict = judgeDish(need, dishTraits(before, data, s.itemId));
      const was = isPatron(before, data, patron.id);
      const paid = tavernPay(data, s.quality, verdict, was);
      const note = (draft.tavern.notes[patron.id] ??= { met: 0, hits: 0 });
      note.met++;
      if (verdict === 2) {
        note.hits++;
        hits++;
      }
      money += paid;
      return {
        id: patron.id,
        verdict,
        money: paid,
        regular: !was && isPatron(draft, data, patron.id),
      };
    });
    for (const s of serves) {
      if (!s) continue;
      const same = (l: { quality: number }) => l.quality === s.quality;
      if (
        data.itemById[s.itemId]?.category !== 'meal' ||
        !removeFromInventory(draft.inventory, s.itemId, 1, same)
      )
        return ctx.reject('not-enough-items');
    }
    draft.tavern.at = 0;
    draft.tavern.done = day;
    earn(draft, money);
    const rumor = hits >= tavern.rumorAt ? tavernRumor(before, data, day) : null;
    if (rumor) {
      const key = `recipe.${rumor.dish}`;
      draft.stats[key] = (draft.stats[key] ?? 0) | rumor.bit;
    }
    ctx.emit({
      type: 'tavern/finished',
      guests: out,
      hits,
      money,
      field: tavern.field,
      fame: hits,
      host: tavern.host,
      hearts: hits >= tavern.rumorAt ? tavern.hearts : 0,
      rumor: rumor && { dish: rumor.dish, item: rumor.item },
    });
  },
  'exam/enter': (draft, { id }, ctx) => {
    const { data, before } = ctx;
    const block = examBlock(before, data, id);
    if (block) return ctx.reject(block);
    spendHours(draft, data, data.exams.hours);
    draft.exams.at = id;
    draft.exams.tries++;
  },
  'exam/finish': (draft, { passed }, ctx) => {
    const id = ctx.before.exams.at;
    if (!id) return ctx.reject('nothing-here');
    draft.exams.at = null;
    if (passed) draft.exams.passed.push(id);
    ctx.emit({ type: 'exam/finished', id, passed });
  },
  'watch/give': (draft, _action, ctx) => {
    const { data, before } = ctx;
    const block = giveBlock(before, data);
    if (block) return ctx.reject(block);
    for (const g of data.watch.give) removeFromInventory(draft.inventory, g.item, g.qty);
    draft.watch.given = {
      night: nextNight(data, before.clock.day),
      times: givenNow(before, data) + 1,
    };
  },
  'watch/enter': (draft, { neighbors, pets }, ctx) => {
    const { data, before } = ctx;
    const block = watchBlock(before, data, { neighbors, pets });
    if (block) return ctx.reject(block);
    spendHours(draft, data, data.watch.hours);
    draft.watch.at = { neighbors, pets };
    draft.watch.team = { neighbors, pets };
    draft.watch.tries++;
  },
  'watch/finish': (draft, { lights }, ctx) => {
    const { data, before } = ctx;
    const { at } = before.watch;
    if (!at) return ctx.reject('nothing-here');
    if (!Number.isInteger(lights) || lights < 0 || lights > WATCH_LIGHTS)
      return ctx.reject('invalid-result');
    const { watch } = draft;
    const { levels, hearts } = data.watch;
    const level = watchLevel(before, data);
    const won = lights > 0;
    const first = won && before.watch.wins < levels.length;
    watch.at = null;
    if (won) {
      watch.wins++;
      watch.won = before.clock.day;
    }
    // 남은 등불만큼 받는다
    const money = first ? Math.round((levels[level]!.money * lights) / WATCH_LIGHTS) : 0;
    earn(draft, money);
    ctx.emit({
      type: 'watch/finished',
      won,
      first,
      level,
      lights,
      money,
      neighbors: at.neighbors,
      hearts: won ? hearts.won : hearts.lost,
    });
  },
  'room/buy': (draft, { piece }, ctx) => {
    const { data, before } = ctx;
    const def = data.fair.decor.find((d) => d.id === piece);
    if (!def) return ctx.reject('unknown-item');
    if (before.fair.own.includes(piece)) return ctx.reject('already-done');
    if (before.player.money < def.price) return ctx.reject('not-enough-money');
    spend(draft, def.price);
    draft.fair.own.push(piece);
  },
  'room/put': (draft, { piece, at }, ctx) => {
    const block = putBlock(ctx.before, ctx.data, piece, at);
    if (block) return ctx.reject(block);
    if (at) draft.home.put[piece] = [at[0], at[1]];
    else delete draft.home.put[piece];
  },
  'home/widen': (draft, _, ctx) => {
    const { data, before } = ctx;
    const next = nextWiden(before, data);
    if (!next) return ctx.reject('already-done');
    if (!isUnlocked(before, data, next.unlock)) return ctx.reject('locked');
    if (before.player.money < next.price) return ctx.reject('not-enough-money');
    for (const { item, qty } of next.items)
      if (!removeFromInventory(draft.inventory, item, qty)) return ctx.reject('not-enough-items');
    spend(draft, next.price);
    draft.home.wide += 1;
    // 새로 생긴 문 앞과 사다리 자리에 있던 것은 거둔다
    for (const [id, at] of Object.entries(before.home.put))
      if (cellBlock(draft, id, at)) delete draft.home.put[id];
  },
  'neighbor/help': (draft, { id }, ctx) => {
    const { data, before } = ctx;
    if (before.jobs.active) return ctx.reject('job-in-progress');
    const def = neighborsHere(before, data).find((n) => n.id === id);
    const favor = def && currentFavor(before, def);
    if (!favor) return ctx.reject('no-favor');
    const block = favorBlock(before, data, favor);
    if (block) return ctx.reject(block);
    const given = giveFavor(draft, data, favor);
    const record = neighborRecord(before, id);
    const step = record.step + 1;
    const { day } = before.clock;
    draft.neighbors[id] = { ...record, shown: [...record.shown], step, heard: step, day };
    draft.stats[`favors.${id}`] = step;
    ctx.emit({
      type: 'neighbor/helped',
      id,
      step,
      given,
      finished: step >= def.favors.length,
    });
  },
  'debug/grant': (draft, { money, items }, ctx) => {
    const amount = money ?? 0;
    if (!Number.isInteger(amount) || amount < 0) return ctx.reject('invalid-amount');
    for (const { itemId, qty } of items ?? []) {
      if (!ctx.data.itemById[itemId]) return ctx.reject('unknown-item');
      if (!Number.isInteger(qty) || qty <= 0) return ctx.reject('invalid-amount');
    }
    draft.player.money += amount;
    // '번 돈'으로 열리는 곳(산길)도 바로 가 볼 수 있게 함께 올린다. 오늘 수입에는 넣지 않는다
    if (amount > 0) draft.stats[RECORD.earned] = (draft.stats[RECORD.earned] ?? 0) + amount;
    for (const { itemId, qty } of items ?? []) addToInventory(draft.inventory, itemId, qty);
    draft.meta.debugUsed = true;
    ctx.emit({ type: 'debug/applied', action: 'debug/grant' });
  },
  'debug/market-freeze': (draft, { frozen }, ctx) => {
    if (frozen) draft.flags[MARKET_FROZEN_FLAG] = true;
    else delete draft.flags[MARKET_FROZEN_FLAG];
    draft.meta.debugUsed = true;
    ctx.emit({ type: 'debug/applied', action: 'debug/market-freeze' });
  },
  'debug/set-grade': (draft, { gradeId }, ctx) => {
    if (!ctx.data.gradeById[gradeId]) return ctx.reject('unknown-grade');
    draft.player.gradeId = gradeId;
    draft.meta.debugUsed = true;
    ctx.emit({ type: 'debug/applied', action: 'debug/set-grade' });
  },
  'debug/cheat': (draft, { id, on }, ctx) => {
    if (on) draft.flags[cheatFlag(id)] = true;
    else delete draft.flags[cheatFlag(id)];
    // 숲에 나와 있으면 그 자리에서 몸이 바뀐다
    if (id === 'strong' && draft.fields.out) draft.fields.out.hp = maxHpOf(draft, ctx.data);
    draft.meta.debugUsed = true;
    ctx.emit({ type: 'debug/applied', action: 'debug/cheat' });
  },
  'debug/level': (draft, { levels }, ctx) => {
    if (!Number.isInteger(levels) || levels <= 0) return ctx.reject('invalid-amount');
    const { level, got } = levelProgress(ctx.before, ctx.data);
    draft.self.xp = xpForLevel(ctx.data, level + levels) + got;
    if (draft.self.auto) autoSpend(draft, ctx.data);
    draft.meta.debugUsed = true;
    ctx.emit({ type: 'debug/applied', action: 'debug/level' });
  },
};
addHandlers(late);
setKeeper(keepDiary);
