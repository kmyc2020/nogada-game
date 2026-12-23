import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { addToInventory } from '../inventory';
import { quoteSale } from '../market';
import { reduce } from '../reducer';
import { createInitialState, type GameState } from '../state';
import {
  applyHaggleMove,
  checkHaggleResult,
  currentVisit,
  defaultDisplay,
  haggleSales,
  hagglePlanFor,
  makeHagglePlan,
  replayHaggle,
  startHaggle,
  type HaggleLotKey,
  type HaggleMove,
  type HagglePlan,
  type HaggleSession,
} from './haggle';

const data = getGameData();
const STALL = 'stall.ferry_market';
const HAGGLE = 'job.haggle';

function g2(seed = 'haggle'): GameState {
  const s = createInitialState(data, { seed, now: 0 });
  s.today.jobs[HAGGLE] = 1; // 하루 첫 판 덤은 variety.test.ts에서 따로 본다
  s.player.gradeId = 'grade.g2';
  addToInventory(s.inventory, 'fish.rockfish', 6);
  addToInventory(s.inventory, 'ore.iron', 8);
  addToInventory(s.inventory, 'gem.amethyst', 2);
  return s;
}

function started(state = g2()) {
  const r = reduce(state, { type: 'job/start', jobId: HAGGLE, zoneId: STALL }, data);
  expect(r.events[0]?.type).toBe('job/started');
  return r.state;
}

const key = (itemId: string, age = 0, quality = 0): HaggleLotKey => ({ itemId, age, quality });
const ALL = [key('fish.rockfish'), key('ore.iron'), key('gem.amethyst')];

/** 손님마다 지불 의사를 아는 봇: 딱 그 값에 판다 */
function perfectMoves(plan: HagglePlan, display = ALL): { moves: HaggleMove[]; s: HaggleSession } {
  const start = startHaggle(plan, display);
  if (!start.ok) throw new Error(start.problem);
  const s = start.session;
  const moves: HaggleMove[] = [];
  for (let v = currentVisit(s); v; v = currentVisit(s)) {
    const move: HaggleMove = { kind: 'offer', price: v.wtp };
    moves.push(move);
    expect(applyHaggleMove(s, move).ok).toBe(true);
  }
  return { moves, s };
}

describe('흥정 판 계획', () => {
  it('같은 시드·날짜·시각이면 같고, 손님 수는 데이터 구간 + 능력치(+ 장날)', () => {
    const s = g2();
    const a = makeHagglePlan(s, data, STALL, 2, 8);
    expect(makeHagglePlan(s, data, STALL, 2, 8)).toEqual(a);
    const [lo, hi] = data.jobs.haggle.params.customers;
    for (let hour = 6; hour < 20; hour++) {
      const n = makeHagglePlan(s, data, STALL, 2, hour).customers.length;
      expect(n).toBeGreaterThanOrEqual(lo);
      expect(n).toBeLessThanOrEqual(hi);
    }
    // 장날(5일)에는 손님이 더 온다
    const extra = data.jobs.haggle.params.marketDayCustomers;
    for (let hour = 6; hour < 20; hour++) {
      const n = makeHagglePlan(s, data, STALL, 5, hour).customers.length;
      expect(n).toBeGreaterThanOrEqual(lo + extra);
    }
    expect(a.slots).toBe(3);
  });

  it('상한 묶음은 늘어놓을 수 없고, 진열대가 칸·손님을 늘린다', () => {
    const s = g2();
    addToInventory(s.inventory, 'fish.goby', 3, 99);
    const plan = makeHagglePlan(s, data, STALL, 2, 8);
    expect(plan.lots.some((l) => l.itemId === 'fish.goby')).toBe(false);
    s.tools.owned.push('tool.stall.awning');
    s.tools.equipped['slot.stall'] = 'tool.stall.awning';
    const better = makeHagglePlan(s, data, STALL, 2, 8);
    expect(better.slots).toBe(5);
    expect(better.customers.length).toBe(plan.customers.length + 1);
  });

  it('기본 진열은 값나가는 묶음부터 칸 수만큼', () => {
    const plan = makeHagglePlan(g2(), data, STALL, 2, 8);
    const d = defaultDisplay(plan);
    expect(d).toHaveLength(3);
    expect(d[0]?.itemId).toBe('gem.amethyst');
  });
});

describe('흥정 진행', () => {
  it('지불 의사 이하로 부르면 바로 사고, 넘으면 반응·역제안·인내심이 줄어든다', () => {
    const plan = makeHagglePlan(g2(), data, STALL, 2, 8);
    const start = startHaggle(plan, ALL);
    expect(start.ok).toBe(true);
    if (!start.ok) return;
    const s = start.session;
    const v = currentVisit(s)!;
    const c = plan.customers[v.customer]!;
    const [b0] = plan.bands;
    // 조금 비싸게
    const r1 = applyHaggleMove(s, { kind: 'offer', price: Math.floor(v.wtp * b0) });
    expect(r1.ok && r1.reaction).toBe(v.wtp * b0 >= v.wtp + 1 ? 'slightly' : 'deal');
    if (v.status === 'bargain') {
      expect(v.patienceLeft).toBe(c.patience - 1);
      expect(v.counter).toBe(Math.floor(v.wtp * c.counterStart));
      expect(v.counter!).toBeLessThanOrEqual(v.wtp);
      // 역제안을 받으면 그 값에 판다
      const counter = v.counter!;
      expect(applyHaggleMove(s, { kind: 'accept' }).ok).toBe(true);
      expect(v.status).toBe('sold');
      expect(v.price).toBe(counter);
      expect(s.money).toBe(counter * v.qty);
    }
  });

  it('너무 비싸게 부르면 인내심이 두 번 줄고, 다 떨어지면 떠난다', () => {
    const plan = makeHagglePlan(g2(), data, STALL, 2, 8);
    const start = startHaggle(plan, ALL);
    if (!start.ok) throw new Error(start.problem);
    const s = start.session;
    const v = currentVisit(s)!;
    const c = plan.customers[v.customer]!;
    let guard = 0;
    while (v.status === 'bargain' && guard++ < 10) {
      const r = applyHaggleMove(s, { kind: 'offer', price: v.wtp * 3 });
      expect(r.ok && r.reaction).toBe('outrageous');
    }
    expect(v.status).toBe('left');
    expect(guard).toBe(Math.ceil(c.patience / 2));
    expect(s.money).toBe(0);
    // 다음 손님이 왔다
    expect(s.current).toBe(v.customer + 1);
  });

  it('역제안은 버틸수록 오르지만 지불 의사를 넘지 않는다', () => {
    for (let hour = 6; hour < 20; hour++) {
      const plan = makeHagglePlan(g2(), data, STALL, 3, hour);
      const start = startHaggle(plan, ALL);
      if (!start.ok) throw new Error(start.problem);
      const s = start.session;
      const v = currentVisit(s)!;
      let last = 0;
      while (v.status === 'bargain') {
        applyHaggleMove(s, { kind: 'offer', price: v.wtp + 1 });
        if (v.status !== 'bargain') break;
        expect(v.counter!).toBeGreaterThanOrEqual(last);
        expect(v.counter!).toBeLessThanOrEqual(v.wtp);
        last = v.counter!;
      }
    }
  });

  it('국밥집 주인은 생선만 보고, 살 게 없는 손님은 지나간다', () => {
    const s0 = g2();
    for (let hour = 6; hour < 20; hour++) {
      const plan = makeHagglePlan(s0, data, STALL, 4, hour);
      const start = startHaggle(plan, [key('ore.iron')]);
      if (!start.ok) throw new Error(start.problem);
      const s = start.session;
      for (const v of s.visits) {
        const type = plan.customers[v.customer]!.typeId;
        if (type === 'customer.cook') expect(v.status).toBe('nothing');
      }
    }
  });

  it('판 수량은 진열 묶음을 넘지 않는다', () => {
    const s0 = g2();
    s0.inventory = [];
    addToInventory(s0.inventory, 'fish.rockfish', 1);
    const plan = makeHagglePlan(s0, data, STALL, 2, 9);
    const { s } = perfectMoves(plan, [key('fish.rockfish')]);
    const sales = haggleSales(s);
    expect(sales.reduce((n, x) => n + x.qty, 0)).toBe(1);
    expect(s.visits.filter((v) => v.status === 'sold')).toHaveLength(1);
    expect(s.visits.slice(1).every((v) => v.status === 'nothing')).toBe(true);
  });

  it('판 만큼 같은 물건의 다음 손님 장터 값이 내려간다(판매 압력)', () => {
    const s0 = g2();
    s0.inventory = [];
    addToInventory(s0.inventory, 'fish.rockfish', 20);
    const plan = makeHagglePlan(s0, data, STALL, 2, 10);
    const { s } = perfectMoves(plan, [key('fish.rockfish')]);
    const sold = s.visits.filter((v) => v.status === 'sold');
    for (let i = 1; i < sold.length; i++) {
      expect(sold[i]!.marketPrice).toBeLessThan(sold[i - 1]!.marketPrice);
    }
  });
});

describe('흥정 성과 검증', () => {
  it('잘못된 진열·기록은 거부한다', () => {
    const plan = makeHagglePlan(g2(), data, STALL, 2, 8);
    expect(checkHaggleResult(plan, null).ok).toBe(false);
    expect(checkHaggleResult(plan, { display: [], moves: [] }).ok).toBe(false);
    expect(checkHaggleResult(plan, { display: [key('fish.sea_bass')], moves: [] }).ok).toBe(false);
    expect(
      checkHaggleResult(plan, { display: [key('ore.iron'), key('ore.iron')], moves: [] }).ok,
    ).toBe(false);
    expect(
      checkHaggleResult(plan, {
        display: [...ALL, key('fish.rockfish', 1)],
        moves: [],
      }).ok,
    ).toBe(false);
    // 역제안 없이 받기, 소수 값
    expect(checkHaggleResult(plan, { display: ALL, moves: [{ kind: 'accept' }] }).ok).toBe(false);
    expect(
      checkHaggleResult(plan, { display: ALL, moves: [{ kind: 'offer', price: 10.5 }] }).ok,
    ).toBe(false);
    // 손님이 다 간 뒤의 기록
    const { moves } = perfectMoves(plan);
    expect(checkHaggleResult(plan, { display: ALL, moves }).ok).toBe(true);
    expect(checkHaggleResult(plan, { display: ALL, moves: [...moves, { kind: 'pass' }] }).ok).toBe(
      false,
    );
    // 중간에 끝내도 된다
    expect(checkHaggleResult(plan, { display: ALL, moves: moves.slice(0, 1) }).ok).toBe(true);
  });
});

describe('흥정 판 마감(reducer)', () => {
  it('G2 전에는 시작할 수 없다', () => {
    const s = createInitialState(data, { seed: 'h', now: 0 });
    const r = reduce(s, { type: 'job/start', jobId: HAGGLE, zoneId: STALL }, data);
    expect(r.events[0]).toMatchObject({ type: 'action/rejected', reason: 'locked' });
  });

  it('판 돈을 받고, 판 묶음을 재고에서 빼고, 판매 압력을 더한다', () => {
    const s = started();
    const plan = hagglePlanFor(s, data)!;
    const { moves, s: session } = perfectMoves(plan);
    const r = reduce(s, { type: 'job/complete', result: { display: ALL, moves } }, data);
    const done = r.events.find((e) => e.type === 'job/completed');
    expect(done).toBeDefined();
    if (done?.type !== 'job/completed') return;
    expect(done.money ?? 0).toBe(session.money);
    expect(r.state.player.money - s.player.money).toBe(session.money);
    const sales = haggleSales(session);
    expect(done.sold).toEqual(
      sales.map(({ itemId, age, quality, qty }) => ({ itemId, age, quality, qty })),
    );
    for (const sale of sales) {
      const before = s.inventory.find((l) => l.itemId === sale.itemId)?.qty ?? 0;
      const after = r.state.inventory.find((l) => l.itemId === sale.itemId)?.qty ?? 0;
      expect(before - after).toBe(sale.qty);
      const p0 = s.market[s.player.regionId]?.[sale.itemId]?.pressure ?? 0;
      expect(r.state.market[s.player.regionId]![sale.itemId]!.pressure).toBeCloseTo(p0 + sale.qty);
    }
    expect(r.state.stats['rounds.job.haggle']).toBe(1);
    expect(r.state.stats['haggle.customers']).toBe(plan.customers.length);
    expect(r.state.jobs.active).toBeNull();
    expect(r.state.clock.hour).toBe(s.clock.hour + 1);
  });

  it('손님 지불 의사대로 팔면 같은 수량을 장터에 파는 것보다 많이 받는다(평균)', () => {
    let haggled = 0;
    let market = 0;
    for (let k = 0; k < 30; k++) {
      const s = started(g2(`cmp${k}`));
      const plan = hagglePlanFor(s, data)!;
      const { s: session } = perfectMoves(plan);
      for (const sale of haggleSales(session)) {
        haggled += sale.money;
        market += quoteSale(s, data, sale.itemId, sale.age, sale.qty).net;
      }
    }
    expect(haggled).toBeGreaterThan(market * 1.08);
  });

  it('흥정 기록이 계획과 맞지 않으면 받지 않는다', () => {
    const s = started();
    const r = reduce(
      s,
      { type: 'job/complete', result: { display: [key('fish.red_seabream')], moves: [] } },
      data,
    );
    expect(r.events[0]).toMatchObject({ type: 'action/rejected', reason: 'invalid-result' });
  });

  it('재생 결과와 장면 진행이 같다', () => {
    const plan = makeHagglePlan(g2(), data, STALL, 2, 8);
    const { moves, s } = perfectMoves(plan);
    const replay = replayHaggle(plan, { display: ALL, moves });
    expect(replay.ok && replay.session.money).toBe(s.money);
  });
});
