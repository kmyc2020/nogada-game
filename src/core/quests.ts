/**
 * 의뢰 게시판 (PLAN §4.4 의뢰, M2-08).
 *   게시판: 날마다 perDay 범위의 의뢰가 붙는다. 저장 시드 + 날짜로 정해지고(상태에 쌓지 않음),
 *     해금된 의뢰 틀에서 가중치로 겹치지 않게 뽑는다. 수량·기한·보수는 틀마다 따로 정해져
 *     등급이 바뀌어 다른 틀이 섞여도 같은 틀의 의뢰는 그날 같은 내용이다.
 *   보수 = 수량 × 지역 기준가 × 배율(틀의 구간) × 능력치 quests.rewardMul(평판), rewardRound 단위 반올림.
 *   맡으면 내용을 상태에 적어 두고, 기한(맡은 날을 1일째로 센 days일째) 정산까지 납품해야 한다.
 *   납품: 상하지 않은 재고에서 오래된 것부터 꺼내고 보수를 현금으로, 평판 +complete.
 *   실패(기한 지남·포기): 평판 +fail(음수). 벌금은 없다.
 */
import type { GameData, QuestTemplate } from '../data';
import { fameTier, fieldOfItem } from './fame';
import { regionalBasePrice, isSpoiled } from './market';
import { isUnlocked, statValue } from './progression';
import { stockAt } from './region';
import { changeReputation } from './reputation';
import { STAT } from './statIds';
import { deriveRng } from './rng';
import type { GameState, Quest } from './state';
import type { SettleStep } from './time';

/** 게시판에 붙은 의뢰 하나 */
export interface QuestOffer {
  /** 그날 게시판 안에서의 키(`날:틀 ID`) */
  key: string;
  templateId: string;
  clientId: string;
  itemId: string;
  qty: number;
  /** 기한(일), 맡은 날이 1일째 */
  days: number;
  reward: number;
  /** 음식 의뢰(M8-07d): 이 등급 이상. 다른 의뢰는 0 */
  minTier: number;
  /** 이름 보고 온 의뢰(M8-07d): 그 분야 */
  field?: string;
}

export function isQuestBoardUnlocked(state: GameState, data: GameData): boolean {
  return isUnlocked(state, data, data.quests.unlock);
}

const roundTo = (value: number, unit: number) => Math.max(unit, Math.round(value / unit) * unit);

function offerFrom(
  state: GameState,
  data: GameData,
  tpl: QuestTemplate,
  day: number,
  rewardMul: number,
): QuestOffer {
  const rng = deriveRng(state.meta.seed, 'quests.offer', day, 0, tpl.id);
  const qty = rng.int(tpl.qty[0], tpl.qty[1]);
  const days = rng.int(tpl.days[0], tpl.days[1]);
  const mul = rng.range(tpl.rewardMul[0], tpl.rewardMul[1]);
  const unit =
    tpl.tier !== undefined
      ? data.cooking.tiers[tpl.tier]!.min
      : regionalBasePrice(data, data.quests.region, tpl.item);
  return {
    key: `${day}:${tpl.id}`,
    templateId: tpl.id,
    clientId: tpl.client,
    itemId: tpl.item,
    qty,
    days,
    reward: roundTo(qty * unit * mul * rewardMul, data.quests.rewardRound),
    minTier: tpl.tier ?? 0,
  };
}

/**
 * 귀한 것 모으는 이(M8-07a): 창고에 있는 레어 이상의 물건을 보고 찾아와 장터보다 훨씬 후하게 산다.
 * 물건마다 그날 오는지는 시드로 정해지고, 하루에 한 명만 온다.
 */
function collectorOffer(state: GameState, data: GameData): QuestOffer | null {
  const { client, template, chance, days, rewardMul } = data.rarity.collector;
  const { day } = state.clock;
  const { region, rewardRound } = data.quests;
  const visits = data.items
    .filter((i) => i.rarity && !i.deprecated && deliverableQty(state, data, i.id) > 0)
    .map((item) => {
      const rng = deriveRng(state.meta.seed, 'quests.collector', day, 0, item.id);
      return { item, roll: rng.next(), mul: rng.range(...rewardMul) };
    })
    .filter((v) => v.roll < chance)
    .sort((a, b) => a.roll - b.roll);
  const best = visits[0];
  if (!best) return null;
  const unit = regionalBasePrice(data, region, best.item.id);
  const reward = unit * best.mul * statValue(state, data, STAT.questsRewardMul);
  return {
    key: `${day}:${template}:${best.item.id}`,
    templateId: template,
    clientId: client,
    itemId: best.item.id,
    qty: 1,
    days,
    reward: roundTo(reward, rewardRound),
    minTier: 0,
  };
}

/** 오늘 게시판에 붙은 의뢰 전체(이미 맡은 것 포함). 게시판이 잠겨 있으면 빈 목록 */
export function questBoard(state: GameState, data: GameData): QuestOffer[] {
  if (!isQuestBoardUnlocked(state, data)) return [];
  const visitor = collectorOffer(state, data);
  const daily = dailyOffers(state, data);
  return [...daily, ...namedOffers(state, data, daily), ...(visitor ? [visitor] : [])];
}

const openTemplates = (state: GameState, data: GameData) =>
  data.quests.templates.filter(
    (tpl) => !data.itemById[tpl.item]?.deprecated && isUnlocked(state, data, tpl.unlock),
  );

/** 이름 보고 온 의뢰(M8-07d): 이름난 분야마다 그 분야의 일이 하나 더 붙고 보수가 후하다 */
function namedOffers(state: GameState, data: GameData, daily: readonly QuestOffer[]): QuestOffer[] {
  const { day } = state.clock;
  const base = statValue(state, data, STAT.questsRewardMul);
  const out: QuestOffer[] = [];
  for (const field of data.fame.fields) {
    const tier = data.fame.tiers[fameTier(state, data, field.id) - 1];
    if (!tier) continue;
    const rng = deriveRng(state.meta.seed, 'quests.named', day, 0, field.id);
    const come = rng.chance(tier.offer.chance);
    const pool = openTemplates(state, data).filter(
      (tpl) =>
        fieldOfItem(data, tpl.item)?.id === field.id && !daily.some((o) => o.templateId === tpl.id),
    );
    const at = rng.weightedIndex(pool.map((tpl) => tpl.weight));
    if (!come || at < 0) continue;
    const offer = offerFrom(state, data, pool[at]!, day, base * tier.offer.rewardMul);
    out.push({ ...offer, key: `${day}:${field.id}:${offer.templateId}`, field: field.id });
  }
  return out;
}

function dailyOffers(state: GameState, data: GameData): QuestOffer[] {
  const day = state.clock.day;
  const pool = openTemplates(state, data).filter((tpl) => !tpl.named);
  const rng = deriveRng(state.meta.seed, 'quests.board', day, 0);
  const count = rng.int(data.quests.perDay[0], data.quests.perDay[1]);
  const offers: QuestOffer[] = [];
  const rewardMul = statValue(state, data, STAT.questsRewardMul);
  while (offers.length < count && pool.length > 0) {
    const index = rng.weightedIndex(pool.map((tpl) => tpl.weight));
    if (index < 0) break;
    const [tpl] = pool.splice(index, 1);
    offers.push(offerFrom(state, data, tpl!, day, rewardMul));
  }
  return offers;
}

/** 오늘 게시판에서 아직 맡지 않은 의뢰 */
export function openOffers(state: GameState, data: GameData): QuestOffer[] {
  return questBoard(state, data).filter((o) => !state.quests.taken.includes(o.key));
}

/** 납품에 쓸 수 있는(상하지 않은) 재고 수: 게시판이 있는 지역의 창고 */
export function deliverableQty(
  state: GameState,
  data: GameData,
  itemId: string,
  minTier = 0,
): number {
  return stockAt(state, data.quests.region)
    .filter((l) => l.itemId === itemId && l.quality >= minTier && !isSpoiled(data, itemId, l.age))
    .reduce((n, l) => n + l.qty, 0);
}

export function canDeliver(state: GameState, data: GameData, quest: Quest): boolean {
  return (
    state.player.regionId === data.quests.region &&
    deliverableQty(state, data, quest.itemId, quest.minTier) >= quest.qty
  );
}

/** 오늘 납품할 수 있는 맡은 의뢰 수(화면 힌트) */
export function deliverableQuests(state: GameState, data: GameData): Quest[] {
  return state.quests.active.filter((q) => canDeliver(state, data, q));
}

/** 의뢰 실패를 기록한다(기한 지남·포기 공통) */
export function failQuest(draft: GameState, data: GameData, quest: Quest): void {
  draft.quests.active = draft.quests.active.filter((q) => q.id !== quest.id);
  changeReputation(draft, data, data.quests.reputation.fail);
  draft.stats['quests.failed'] = (draft.stats['quests.failed'] ?? 0) + 1;
}

/** 9. 의뢰: 기한이 지난 의뢰를 실패로 처리하고, 오늘 게시판에서 맡은 기록을 비운다 */
export const questStep: SettleStep = {
  order: 9,
  name: '의뢰',
  run(draft, { data, report }) {
    const due = draft.quests.active.filter((q) => q.dueDay <= report.day);
    for (const quest of due) {
      failQuest(draft, data, quest);
      report.questsFailed.push({
        templateId: quest.templateId,
        itemId: quest.itemId,
        qty: quest.qty,
      });
    }
    draft.quests.taken = [];
  },
};
