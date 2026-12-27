/**
 * 좌판 흥정 규칙(PLAN §4.3 ④, M2-04): 판 계획, 흥정 진행(장면·시뮬·테스트·검증이 같이 쓴다), 보상.
 *
 * - 한 판에 손님이 차례로 온다. 판 안에 실시간 제한은 없다: 손님은 플레이어가 값을 부를 때까지 기다린다.
 * - 손님마다 숨은 최대 지불 의사 W = 지금 장터 값 × 유형별 배율. 부른 값 ≤ W면 산다.
 *   비싸면 반응(조금 비싸다·비싸다·너무 비싸다)으로 얼마나 넘었는지 알려 주고, 인내심이 줄고, 역제안을 한다.
 *   역제안은 W보다 낮게 시작해서 버틸수록 W 쪽으로 오른다. 인내심이 0이 되면 떠난다.
 * - 진열(어떤 묶음을 늘어놓을지)은 판을 시작할 때 고르고 성과와 함께 돌려준다. 판 도중에는 재고가 바뀌지 않으므로
 *   마감 때 검증해도 같다.
 * - 판 물건은 장터에 판 것처럼 판매 압력을 더한다. 그래서 장터에 많이 풀린 물건은 손님도 덜 쳐준다(포화를 피하는 통로가 아니다).
 */
import type { GameData, Look, ShopSpot } from '../../data';
import { rivalOf } from '../../data/rivals';
import { isMarketDay } from '../calendar';
import {
  freshnessMultiplier,
  isSpoiled,
  marketCell,
  marketDepth,
  qualityMultiplier,
  referencePrice,
} from '../market';
import { statValue } from '../progression';
import { lotRarity } from '../rarity';
import { guestChance } from '../reputation';
import { deriveRng } from '../rng';
import { knowsHabit, todaysGuests, type GuestMeeting } from '../guests';
import type { GameState } from '../state';
import { palsFor, palUses, type Pal } from './pal';
import { STAT } from '../statIds';

/** 재고 묶음을 가리키는 열쇠 */
export interface HaggleLotKey {
  itemId: string;
  age: number;
  quality: number;
}

/** 판을 시작할 때 가진 묶음(상한 것 제외)과 그 값 */
export interface HaggleLot extends HaggleLotKey {
  qty: number;
  /** 시장 분류(손님 취향) */
  category: string;
  /** 오늘 장터 값 × 신선도(판매 압력 반영 전, 실수) */
  unitPrice: number;
  /** 레어 이상(M8-07d): 귀한 것 모으는 이가 본다 */
  rare?: true;
}

export interface HaggleCustomer {
  typeId: string;
  name: string;
  emoji: string;
  look: Look;
  greeting: string;
  /** 숨은 지불 의사 배율 */
  mult: number;
  /** 사려는 개수 */
  want: number;
  patience: number;
  counterStart: number;
  counterStep: number;
  walkAway: number;
  prefers: Readonly<Record<string, number>>;
  /** 진열에서 물건을 고르는 난수 [0, 1) */
  pick: number;
  /** 귀한 것 모으는 이(M8-07d): 레어 이상만 산다 */
  rareOnly?: true;
  /** 까다로운 손님(M9-30a): 마음(moods의 자리), 말의 자리, 버릇을 아는지 */
  fussy?: { id: string; mood: number; line: number; known: boolean };
}

export interface HagglePlan {
  jobId: string;
  stallId: string;
  stallName: string;
  /** 진열 칸 수 */
  slots: number;
  customers: HaggleCustomer[];
  lots: HaggleLot[];
  /** 물건별 판을 시작할 때의 판매 압력과 시장 깊이 */
  markets: Record<string, { pressure: number; depth: number }>;
  priceMin: number;
  priceMax: number;
  startPrice: number;
  bands: readonly [number, number];
  /** 바가지 기준(M2-09): 장터 값의 ratio배 이상에 팔면 손님마다 평판이 reputation만큼 */
  gouge: { ratio: number; reputation: number };
  /** 손님이 얼마나 낼 마음인지 얼굴에 보인다(M8-07b 사람 보는 눈) */
  insight: boolean;
  /** 손님의 마지막 값을 물을 수 있는 횟수(M8-07e 이웃 넉살) */
  asks: number;
  /** "안 팔아!" 할 수 있는 횟수(M9-82): 넉살을 이기면 배운다 */
  refuses: number;
  /** 귀띔하거나 손님을 붙잡아 주는 펫(M8-08e) */
  pals: Pal[];
  /** 내 가게에서 보는 판(M9-30a): 가게 안 장면으로 그린다 */
  shop: boolean;
  /** 까다로운 손님에게 부를 수 있는 네 값(장터 값의 배율) */
  tiers: number[];
}

export type HaggleMove =
  | { kind: 'offer'; price: number }
  | { kind: 'accept' }
  | { kind: 'pass' }
  /** 마지막 값 묻기: 손님이 낼 수 있는 가장 높은 값을 역제안으로 말한다 */
  | { kind: 'ask' }
  /** "안 팔아!"(M9-82 넉살의 재주): 돌아서던 손님이 되돌아와 더 비싸게 산다 */
  | { kind: 'refuse' };

/** 미니게임 성과: 늘어놓은 묶음과 흥정 기록(차례대로) */
export interface HaggleResult {
  display: HaggleLotKey[];
  moves: HaggleMove[];
}

/** 손님 반응: 산다 / 조금 비싸다 / 비싸다 / 너무 비싸다 */
export type HaggleReaction = 'deal' | 'slightly' | 'high' | 'outrageous';

export type HaggleVisitStatus = 'bargain' | 'sold' | 'left' | 'passed' | 'nothing';

export interface HaggleVisit {
  customer: number;
  /** 고른 진열 칸(살 게 없으면 -1) */
  slot: number;
  qty: number;
  /** 숨은 지불 의사(개당 냥) */
  wtp: number;
  /** 손님이 온 때의 장터 값(개당, 실수) — 화면 안내용 */
  marketPrice: number;
  /** 비싸다고 한 횟수 */
  offers: number;
  patienceLeft: number;
  /** 지금 손님이 내놓은 값(개당) */
  counter: number | null;
  lastOffer: number | null;
  lastReaction: HaggleReaction | null;
  status: HaggleVisitStatus;
  /** 판 값(개당) */
  price: number;
  /** 마지막 값을 물어 들었다. 읽고 부른 값으로 치지 않는다 */
  told?: true;
  /** "안 팔아!"에 되돌아와 제 입으로 더 내겠다고 했다. 비싸게 팔아도 바가지가 아니다 */
  begged?: true;
}

export interface HaggleSession {
  plan: HagglePlan;
  /** 진열 칸 → plan.lots 인덱스 */
  display: number[];
  /** 진열 칸별 남은 수량 */
  left: number[];
  /** 이 판에서 판 수량(물건별) */
  sold: Record<string, number>;
  visits: HaggleVisit[];
  /** 지금 손님(visits 인덱스). 다 끝났으면 visits.length와 같다 */
  current: number;
  /** 남은 마지막 값 묻기 */
  asksLeft: number;
  refusesLeft: number;
  /** 펫이 떠나려는 손님을 붙잡은 횟수 */
  held: number;
  money: number;
  done: boolean;
}

export const lotKey = (l: HaggleLotKey) => `${l.itemId}@${l.age}@${l.quality}`;

/** 진행 중인 판(state.jobs.active)의 계획. 진행 중인 흥정 판이 없으면 null */
export function hagglePlanFor(state: GameState, data: GameData): HagglePlan | null {
  const active = state.jobs.active;
  if (!active || active.jobId !== data.jobs.haggle.id) return null;
  return makeHagglePlan(state, data, active.zoneId, active.day, active.hour);
}

/** 가게 보기 자리의 가게(없으면 null) */
export function stallShopSpot(data: GameData, stallId: string): ShopSpot | null {
  const shopId = data.stallById[stallId]?.shop;
  return shopId ? (data.spotById[shopId] ?? null) : null;
}

/** 가게 보기에서 좌판보다 더 오는 손님 수 */
export function shopExtraCustomers(data: GameData, stallId: string): number {
  const spot = stallShopSpot(data, stallId);
  return spot ? Math.round(data.shop.tending.extraCustomers * spot.traffic) : 0;
}

/** 이 자리의 진열 칸 수: 좌판은 능력치(진열대), 가게 보기는 가게 칸 수 */
export function haggleSlotsAt(state: GameState, data: GameData, stallId: string): number {
  const spot = stallShopSpot(data, stallId);
  if (spot) return spot.slots;
  return Math.max(1, Math.floor(statValue(state, data, STAT.haggleSlots)));
}

/** 가게 보기 자리인데 그 가게를 빌리지 않았으면 'no-shop' */
export function stallBlock(state: GameState, data: GameData, stallId: string): 'no-shop' | null {
  const shopId = data.stallById[stallId]?.shop;
  return shopId && state.shop.spotId !== shopId ? 'no-shop' : null;
}

export function makeHagglePlan(
  state: GameState,
  data: GameData,
  stallId: string,
  day: number,
  hour: number,
): HagglePlan {
  const config = data.jobs.haggle;
  const stall = data.stallById[stallId];
  if (!stall) throw new Error(`알 수 없는 좌판: ${stallId}`);
  const p = config.params;
  const rng = deriveRng(state.meta.seed, config.id, day, hour, stallId);

  const pals = palsFor(state, data, config.id);
  // 진열대는 손님을 늘리고, 궂은 날씨는 줄인다(최소 1명). 가게 보기는 손님이 더 온다(M3-07)
  const count = Math.max(
    1,
    rng.int(p.customers[0], p.customers[1]) +
      Math.round(statValue(state, data, STAT.haggleCustomers)) +
      (isMarketDay(data, day) ? p.marketDayCustomers : 0) +
      shopExtraCustomers(data, stallId) +
      palUses({ pals }, 'crowd'),
  );
  // 평판·숙련이 손님이 쳐 주는 값을 바꾼다
  const priceMul = statValue(state, data, STAT.hagglePriceMul);
  const types = config.customers;
  const weights = types.map((t) => t.weight);
  const customers: HaggleCustomer[] = [];
  for (let i = 0; i < count; i++) {
    const t = types[Math.max(0, rng.weightedIndex(weights))]!;
    customers.push({
      typeId: t.id,
      name: t.name,
      emoji: t.emoji,
      look: t.look,
      greeting: t.greeting,
      mult: rng.range(t.wtp[0], t.wtp[1]) * priceMul,
      want: rng.int(t.qty[0], t.qty[1]),
      patience: t.patience,
      counterStart: t.counterStart,
      counterStep: t.counterStep,
      walkAway: t.walkAway,
      prefers: t.prefers,
      pick: rng.next(),
    });
  }

  const region = stall.region;
  const lots: HaggleLot[] = [];
  const markets: HagglePlan['markets'] = {};
  for (const lot of state.inventory) {
    const item = data.itemById[lot.itemId];
    if (!item || lot.qty <= 0 || isSpoiled(data, lot.itemId, lot.age)) continue;
    lots.push({
      itemId: lot.itemId,
      age: lot.age,
      quality: lot.quality,
      qty: lot.qty,
      category: item.category,
      unitPrice:
        referencePrice(state, data, region, lot.itemId) *
        freshnessMultiplier(data, lot.itemId, lot.age) *
        qualityMultiplier(data, lot.quality),
      ...(lotRarity(data, lot.itemId, lot.quality) && { rare: true }),
    });
    markets[lot.itemId] ??= {
      pressure: marketCell(state, region, lot.itemId)?.pressure ?? 0,
      depth: marketDepth(state, data, lot.itemId),
    };
  }

  // 귀한 것을 가졌다는 소문을 듣고 온다. 그것 말고는 보지 않는다
  const guest = deriveRng(state.meta.seed, 'guest.haggle', day, hour, stallId);
  if (guest.chance(guestChance(state, data, p.collector.chance)) && lots.some((l) => l.rare)) {
    const c = p.collector;
    customers.push({
      typeId: c.id,
      name: c.name,
      emoji: c.emoji,
      look: c.look,
      greeting: c.greeting,
      mult: guest.range(c.wtp[0], c.wtp[1]) * priceMul,
      want: guest.int(c.qty[0], c.qty[1]),
      patience: c.patience,
      counterStart: c.counterStart,
      counterStep: c.counterStep,
      walkAway: c.walkAway,
      prefers: {},
      pick: guest.next(),
      rareOnly: true,
    });
  }

  // 까다로운 손님은 하루의 첫 판에, 여느 손님 사이사이에 온다
  const { fussy } = p;
  const inShop = stallShopSpot(data, stallId) !== null;
  if (inShop) {
    const visits = todaysGuests(state, data, day);
    visits.forEach((v, i) => {
      const g = fussy.guests.find((x) => x.id === v.id)!;
      const at = Math.min(customers.length, 1 + i * 2);
      customers.splice(at, 0, {
        typeId: g.id,
        name: g.name,
        emoji: g.emoji,
        look: g.look,
        greeting: '',
        mult: fussy.moods[v.mood]!.mult * priceMul,
        want: v.want,
        patience: 1,
        counterStart: 0.9,
        counterStep: 0,
        walkAway: 99,
        prefers: {},
        pick: deriveRng(state.meta.seed, 'guests.pick', day, 0, v.id).next(),
        fussy: { id: v.id, mood: v.mood, line: v.line, known: knowsHabit(state, data, v.id) },
      });
    });
  }

  return {
    jobId: config.id,
    stallId,
    stallName: stall.name,
    slots: haggleSlotsAt(state, data, stallId),
    customers,
    lots,
    markets,
    priceMin: p.priceMin,
    priceMax: p.priceMax,
    startPrice: p.startPrice,
    bands: p.bands,
    gouge: p.gouge,
    insight: statValue(state, data, STAT.haggleInsight) > 0,
    asks: statValue(state, data, STAT.haggleAsk) + palUses({ pals }, 'hint'),
    refuses: (state.stats[rivalOf('neighbor.neoksal')!.record] ?? 0) > 0 ? 1 : 0,
    pals,
    shop: inShop,
    tiers: fussy.moods.map((m) => m.mult * priceMul),
  };
}

/** 부르려는 값을 본 손님의 얼굴(사람 보는 눈): 반김 / 살 만함 / 비싸함 */
export function customerFace(
  visit: Pick<HaggleVisit, 'wtp'>,
  price: number,
): 'glad' | 'fine' | 'pricey' {
  if (price <= visit.wtp * 0.85) return 'glad';
  return price <= visit.wtp * 1.05 ? 'fine' : 'pricey';
}

/** 까다로운 손님에게 부를 네 값(개당) */
export const tierPrices = (plan: Pick<HagglePlan, 'tiers'>, marketPrice: number): number[] =>
  plan.tiers.map((m) => Math.max(1, Math.floor(marketPrice * m)));

/** 까다로운 손님의 마음을 읽고 딱 맞게 부른 값인지 */
export const isGuestHit = (v: HaggleVisit): boolean =>
  v.status === 'sold' && v.price === v.wtp && !v.told;

/** 까다로운 손님들과 있었던 일. 그냥 보냈거나 살 것이 없었으면 마음은 모른다 */
export function guestMeetings(session: HaggleSession): GuestMeeting[] {
  return session.visits.flatMap((v) => {
    const f = session.plan.customers[v.customer]!.fussy;
    if (!f || v.status === 'bargain') return [];
    const told = v.status === 'sold' || v.status === 'left';
    return [
      {
        id: f.id,
        mood: told ? f.mood : null,
        hit: isGuestHit(v),
      },
    ];
  });
}

/** 이 값(개당)이 바가지인지: 손님이 온 때의 장터 값의 gouge.ratio배 이상. 귀한 것을 찾아온 이에게는 없다 */
export function isGouge(
  plan: HagglePlan,
  visit: Pick<HaggleVisit, 'customer' | 'marketPrice' | 'price' | 'begged'>,
) {
  const c = plan.customers[visit.customer];
  if (c?.rareOnly || c?.fussy || visit.begged) return false;
  return visit.marketPrice > 0 && visit.price >= visit.marketPrice * plan.gouge.ratio;
}

// ── 흥정 진행 ─────────────────────────────────────────────

export type HaggleStart = { ok: true; session: HaggleSession } | { ok: false; problem: string };

/** 진열을 확인하고 첫 손님을 맞는다 */
export function startHaggle(plan: HagglePlan, display: readonly HaggleLotKey[]): HaggleStart {
  const bad = (problem: string): HaggleStart => ({ ok: false, problem });
  if (!Array.isArray(display)) return bad('진열이 배열이 아님');
  if (display.length < 1) return bad('진열이 비었음');
  if (display.length > plan.slots) return bad('진열 칸보다 많이 늘어놓음');
  const index = new Map(plan.lots.map((l, i) => [lotKey(l), i]));
  const slots: number[] = [];
  for (const d of display) {
    if (
      typeof d !== 'object' ||
      d === null ||
      typeof d.itemId !== 'string' ||
      typeof d.age !== 'number' ||
      typeof d.quality !== 'number'
    )
      return bad('진열 묶음이 올바르지 않음');
    const i = index.get(lotKey(d));
    if (i === undefined) return bad('가지지 않은 묶음을 늘어놓음');
    if (slots.includes(i)) return bad('같은 묶음을 두 번 늘어놓음');
    slots.push(i);
  }
  const session: HaggleSession = {
    plan,
    display: slots,
    left: slots.map((i) => plan.lots[i]!.qty),
    sold: {},
    visits: [],
    current: 0,
    asksLeft: plan.asks,
    refusesLeft: plan.refuses,
    held: 0,
    money: 0,
    done: false,
  };
  arrive(session);
  return { ok: true, session };
}

/** 진열 칸의 지금 장터 값(개당, 이 판에서 판 만큼 판매 압력 반영) */
export function slotMarketPrice(session: HaggleSession, slot: number): number {
  const lot = session.plan.lots[session.display[slot] ?? -1];
  if (!lot) return 0;
  const m = session.plan.markets[lot.itemId] ?? { pressure: 0, depth: 1 };
  const sold = session.sold[lot.itemId] ?? 0;
  return lot.unitPrice * Math.exp(-(m.pressure + sold) / m.depth);
}

export function slotLot(session: HaggleSession, slot: number): HaggleLot | undefined {
  return session.plan.lots[session.display[slot] ?? -1];
}

/** 지금 흥정 중인 손님(없으면 null) */
export function currentVisit(session: HaggleSession): HaggleVisit | null {
  const v = session.visits[session.current];
  return v && v.status === 'bargain' ? v : null;
}

/** 다음 손님을 맞는다. 살 게 없는 손님은 지나간다 */
function arrive(session: HaggleSession): void {
  const { plan } = session;
  while (session.visits.length < plan.customers.length) {
    const ci = session.visits.length;
    const c = plan.customers[ci]!;
    const weights = session.display.map((lotIndex, slot) => {
      if ((session.left[slot] ?? 0) <= 0) return 0;
      const lot = plan.lots[lotIndex]!;
      if (c.rareOnly) return lot.rare ? 1 : 0;
      // 네 값이 서로 다르지 않은 헐한 물건은 보지 않는다(아무 값이나 딱 맞게 된다)
      if (c.fussy)
        return new Set(tierPrices(plan, slotMarketPrice(session, slot))).size === 4 ? 1 : 0;
      return c.prefers[lot.category] ?? 1;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let slot = -1;
    if (total > 0) {
      let acc = 0;
      const target = c.pick * total;
      for (let s = 0; s < weights.length; s++) {
        acc += weights[s]!;
        if (weights[s]! > 0 && target < acc) {
          slot = s;
          break;
        }
      }
      for (let s = weights.length - 1; slot < 0 && s >= 0; s--) if (weights[s]! > 0) slot = s;
    }
    const marketPrice = slot >= 0 ? slotMarketPrice(session, slot) : 0;
    const visit: HaggleVisit = {
      customer: ci,
      slot,
      qty: slot >= 0 ? Math.min(c.want, session.left[slot]!) : 0,
      wtp: slot >= 0 ? Math.max(1, Math.floor(marketPrice * c.mult)) : 0,
      marketPrice,
      offers: 0,
      patienceLeft: c.patience,
      counter: null,
      lastOffer: null,
      lastReaction: null,
      status: slot >= 0 ? 'bargain' : 'nothing',
      price: 0,
    };
    session.visits.push(visit);
    session.current = ci;
    if (visit.status === 'bargain') return;
  }
  session.current = session.visits.length;
  session.done = true;
}

function settle(session: HaggleSession, visit: HaggleVisit, price: number): void {
  const lot = slotLot(session, visit.slot)!;
  visit.status = 'sold';
  visit.price = price;
  session.money += price * visit.qty;
  session.left[visit.slot] = (session.left[visit.slot] ?? 0) - visit.qty;
  session.sold[lot.itemId] = (session.sold[lot.itemId] ?? 0) + visit.qty;
}

export type HaggleStep =
  | { ok: true; visit: HaggleVisit; reaction: HaggleReaction | null }
  | { ok: false; problem: string };

/** "안 팔아!" 하면 낼 마음이 up배로 뛰고, 그 back만큼을 바로 부른다(손으로 정한 목표) */
const REFUSE = { up: 1.4, back: 0.92 };

/** 비싸다고 한 손님에게만 한다. 까다로운 손님은 마음을 읽어야 하니 안 된다 */
export function canRefuse(session: HaggleSession): boolean {
  const v = currentVisit(session);
  return (
    !!v && session.refusesLeft > 0 && v.offers > 0 && !session.plan.customers[v.customer]!.fussy
  );
}

/** 값 부르기·역제안 받기·보내기 한 번. session을 고친다(거부하면 그대로) */
export function applyHaggleMove(session: HaggleSession, move: HaggleMove): HaggleStep {
  const bad = (problem: string): HaggleStep => ({ ok: false, problem });
  const visit = currentVisit(session);
  if (!visit) return bad('흥정할 손님이 없음');
  if (typeof move !== 'object' || move === null) return bad('흥정 기록이 올바르지 않음');
  const c = session.plan.customers[visit.customer]!;
  let reaction: HaggleReaction | null = null;
  if (move.kind === 'offer') {
    const price = move.price;
    if (!Number.isInteger(price) || price < 1 || price > 10_000_000)
      return bad('부른 값이 올바르지 않음');
    visit.lastOffer = price;
    if (price <= visit.wtp) {
      reaction = 'deal';
      visit.lastReaction = reaction;
      settle(session, visit, price);
    } else {
      const ratio = price / visit.wtp;
      const [b0, b1] = session.plan.bands;
      reaction = ratio <= b0 ? 'slightly' : ratio <= b1 ? 'high' : 'outrageous';
      visit.lastReaction = reaction;
      visit.offers += 1;
      visit.patienceLeft -= ratio > c.walkAway ? 2 : 1;
      // 고양이가 다리에 몸을 비비면 한 번 더 들어 본다
      if (visit.patienceLeft <= 0 && session.held < palUses(session.plan, 'hold')) {
        session.held += 1;
        visit.patienceLeft = 1;
      }
      if (visit.patienceLeft <= 0) {
        visit.status = 'left';
        visit.counter = null;
      } else {
        const share = Math.min(1, c.counterStart + c.counterStep * (visit.offers - 1));
        const next = Math.max(1, Math.floor(visit.wtp * share));
        visit.counter = Math.max(visit.counter ?? 0, next);
      }
    }
  } else if (move.kind === 'accept') {
    if (visit.counter === null) return bad('받을 역제안이 없음');
    reaction = 'deal';
    visit.lastReaction = reaction;
    settle(session, visit, visit.counter);
  } else if (move.kind === 'ask') {
    if (session.asksLeft <= 0) return bad('마지막 값을 물을 수 없음');
    session.asksLeft -= 1;
    visit.counter = visit.wtp;
    visit.told = true;
  } else if (move.kind === 'refuse') {
    if (!canRefuse(session)) return bad('안 판다고 할 때가 아님');
    session.refusesLeft -= 1;
    visit.wtp = Math.floor(visit.wtp * REFUSE.up);
    visit.patienceLeft = c.patience;
    visit.counter = Math.max(1, Math.floor(visit.wtp * REFUSE.back));
    visit.begged = true;
    delete visit.told;
  } else if (move.kind === 'pass') {
    visit.status = 'passed';
  } else {
    return bad('알 수 없는 흥정 기록');
  }
  if (visit.status !== 'bargain') arrive(session);
  return { ok: true, visit, reaction };
}

export type HaggleReplay = { ok: true; session: HaggleSession } | { ok: false; problem: string };

/** 성과를 처음부터 다시 진행해 본다(검증·보상 계산) */
export function replayHaggle(plan: HagglePlan, result: unknown): HaggleReplay {
  if (typeof result !== 'object' || result === null)
    return { ok: false, problem: '성과가 객체가 아님' };
  const r = result as Partial<Record<keyof HaggleResult, unknown>>;
  if (!Array.isArray(r.moves)) return { ok: false, problem: 'moves가 배열이 아님' };
  const start = startHaggle(plan, r.display as HaggleLotKey[]);
  if (!start.ok) return start;
  for (const move of r.moves as HaggleMove[]) {
    const step = applyHaggleMove(start.session, move);
    if (!step.ok) return step;
  }
  return { ok: true, session: start.session };
}

export function checkHaggleResult(
  plan: HagglePlan,
  result: unknown,
): { ok: true } | { ok: false; problem: string } {
  const replay = replayHaggle(plan, result);
  return replay.ok ? { ok: true } : replay;
}

export interface HaggleSale extends HaggleLotKey {
  qty: number;
  /** 받은 돈(냥) */
  money: number;
}

/** 판 묶음별 수량과 받은 돈 */
export function haggleSales(session: HaggleSession): HaggleSale[] {
  const out = new Map<string, HaggleSale>();
  for (const v of session.visits) {
    if (v.status !== 'sold') continue;
    const lot = slotLot(session, v.slot)!;
    const key = lotKey(lot);
    const sale = out.get(key) ?? {
      itemId: lot.itemId,
      age: lot.age,
      quality: lot.quality,
      qty: 0,
      money: 0,
    };
    sale.qty += v.qty;
    sale.money += v.qty * v.price;
    out.set(key, sale);
  }
  return [...out.values()];
}

/** 화면이 처음 늘어놓을 진열: 지금 장터 값 × 수량이 큰 묶음부터 */
export function defaultDisplay(plan: HagglePlan): HaggleLotKey[] {
  return plan.lots
    .map((l) => {
      const m = plan.markets[l.itemId] ?? { pressure: 0, depth: 1 };
      return { l, v: l.unitPrice * Math.exp(-m.pressure / m.depth) * Math.min(l.qty, 4) };
    })
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v)
    .slice(0, plan.slots)
    .map(({ l }) => ({ itemId: l.itemId, age: l.age, quality: l.quality }));
}
