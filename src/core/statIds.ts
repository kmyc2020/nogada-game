/**
 * 코어 규칙이 의미를 정의하는 능력치 ID.
 * 기본값과 변화량은 `src/data/stats.json`과 효과 데이터가 정한다.
 * 여기에 있는 ID는 데이터 검증에서 stats.json에 반드시 있어야 한다.
 */
export const STAT = {
  fishingTensionMax: 'fishing.tensionMax',
  fishingReelSpeed: 'fishing.reelSpeed',
  fishingMaxPower: 'fishing.maxPower',
  fishingHookWindowMs: 'fishing.hookWindowMs',
  bankDepositCap: 'bank.depositCap',
  carryCapacity: 'carry.capacity',
  carryStability: 'carry.stability',
  carryGrip: 'carry.grip',
  carryPayMul: 'carry.payMul',
  fishingExtraCasts: 'fishing.extraCasts',
  miningExtraStrokes: 'mining.extraStrokes',
  miningHardHitsCut: 'mining.hardHitsCut',
  miningLantern: 'mining.lantern',
  miningHelmets: 'mining.helmets',
  haggleSlots: 'haggle.slots',
  haggleCustomers: 'haggle.customers',
  storageCapacity: 'storage.capacity',
  hagglePriceMul: 'haggle.priceMul',
  questsRewardMul: 'quests.rewardMul',
  farmPlots: 'farm.plots',
  shopCustomersMul: 'shop.customersMul',
  bankLoanRatio: 'bank.loanRatio',
  workersMax: 'workers.max',
  cargoCapacity: 'cargo.capacity',
  travelHoursCut: 'travel.hoursCut',
  travelFareMul: 'travel.fareMul',
  combatAttack: 'combat.attack',
  combatHp: 'combat.hp',
  marketDepthMul: 'market.depthMul',
  storageAgePace: 'storage.agePace',
  farmAllSeason: 'farm.allSeason',
  diveBreath: 'dive.breath',
  gearEngrave: 'gear.engrave',
  exploreSecret: 'explore.secret',
  exploreTonic: 'explore.tonic',
  extraHours: 'clock.extraHours',
  firstRoundMul: 'variety.firstMul',
  luckAll: 'luck.all',
  luckEpicMul: 'luck.epicMul',
  fishingShadows: 'fishing.shadows',
  fishingHaze: 'fishing.haze',
  fishingSway: 'fishing.sway',
  workshopDryMul: 'workshop.dryMul',
  farmcareExtraDry: 'farmcare.extraDry',
  combatOpen: 'combat.open',
  combatQuick: 'combat.quick',
  combatStoneDelay: 'combat.stoneDelay',
  combatHeavyStop: 'combat.heavyStop',
  combatHeavyEcho: 'combat.heavyEcho',
  combatFlame: 'combat.flame',
  combatWard: 'combat.ward',
  combatArc: 'combat.arc',
  combatFang: 'combat.fang',
  combatFoodMul: 'combat.foodMul',
  combatSteady: 'combat.steady',
  combatEndure: 'combat.endure',
  combatDashes: 'combat.dashes',
  combatCounter: 'combat.counter',
  combatDashCut: 'combat.dashCut',
  walkSpeed: 'walk.speed',
  roundYield: 'round.yield',
  mealPower: 'meal.power',
  supplySave: 'supply.save',
  workshopExtraBatch: 'workshop.extraBatch',
  workshopFirstUp: 'workshop.firstUp',
  luckMul: 'luck.mul',
  luckFirstMul: 'luck.firstMul',
  haggleInsight: 'haggle.insight',
  priceTools: 'price.tools',
  priceGear: 'price.gear',
  priceSupplies: 'price.supplies',
  priceSeeds: 'price.seeds',
  priceYard: 'price.yard',
  priceWorks: 'price.works',
  priceRent: 'price.rent',
  fishingNightBoat: 'fishing.nightBoat',
  haggleAsk: 'haggle.ask',
  homeShelf: 'home.shelf',
  fishingRushCut: 'fishing.rushCut',
  miningCleave: 'mining.cleave',
  miningGlow: 'mining.glow',
  farmcareReach: 'farmcare.reach',
  diveStingproof: 'dive.stingproof',
} as const;

/** 조건 DSL `record`가 읽는 누적 기록 ID(state.stats 키, M3-09). 데이터 검증이 이 목록 밖의 ID를 막는다 */
export const RECORD = {
  questsCompleted: 'quests.completed',
  /** 판 제작품(공방에서 만든 물건) 수: 장터·흥정·가게·의뢰 (M4-07) */
  craftsSold: 'crafts.sold',
  /** 번 돈: 지금까지 들어온 수입의 합(줄지 않는다) — M5-04 */
  earned: 'money.earned',
  /** 지금 둔 일꾼 수. 쌓지 않고 상태에서 센다 — M5-06 */
  workers: 'workers.count',
  /** 완공한 마을 사업 수. 쌓지 않고 상태에서 센다 — M6-02 */
  projects: 'projects.done',
} as const;

export const RECORD_IDS: readonly string[] = Object.values(RECORD);

export type CoreStatId = (typeof STAT)[keyof typeof STAT];

export const REQUIRED_STAT_IDS: readonly string[] = Object.values(STAT);
