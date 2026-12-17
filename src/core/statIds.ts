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
} as const;

export type CoreStatId = (typeof STAT)[keyof typeof STAT];

export const REQUIRED_STAT_IDS: readonly string[] = Object.values(STAT);
