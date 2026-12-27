import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { depositCap } from './bank';
import {
  conditionProgress,
  currentGrade,
  isUnlocked,
  nextGrade,
  promotionBlock,
  unlocksBetween,
} from './progression';
import { reduce } from './reducer';
import { netWorth } from './selectors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const fresh = () => createInitialState(data, { seed: 'p', now: 0 });
const withMoney = (money: number): GameState => {
  const s = fresh();
  s.player.money = money;
  return s;
};

describe('도구 구매', () => {
  it('열린 도구를 사면 돈이 빠지고(오늘 쓴 돈에 들어감) 가진 도구에 더해진다', () => {
    const s0 = withMoney(2000);
    const price = data.toolById['tool.rod.fiberglass']!.price;
    const { state, events } = reduce(s0, { type: 'tool/buy', toolId: 'tool.rod.fiberglass' }, data);
    expect(events).toEqual([{ type: 'tool/bought', toolId: 'tool.rod.fiberglass', price }]);
    expect(state.player.money).toBe(2000 - price);
    expect(state.today.spent).toBe(s0.today.spent + price);
    expect(state.tools.owned).toContain('tool.rod.fiberglass');
    expect(state.tools.equipped['slot.rod']).toBe('tool.rod.bamboo');
    expect(state.stats['spent.tools']).toBe(price);
  });

  it('equip이면 사자마자 장착한다', () => {
    const s0 = withMoney(2000);
    const { state, events } = reduce(
      s0,
      { type: 'tool/buy', toolId: 'tool.rod.fiberglass', equip: true },
      data,
    );
    expect(state.tools.equipped['slot.rod']).toBe('tool.rod.fiberglass');
    expect(events.map((e) => e.type)).toEqual(['tool/bought', 'tool/equipped']);
  });

  it('도구를 사도 순자산은 구입가의 장부가 비율만큼만 준다', () => {
    const s0 = withMoney(2000);
    const { state } = reduce(s0, { type: 'tool/buy', toolId: 'tool.rod.fiberglass' }, data);
    const ratio = data.game.netWorth.toolBookValueRatio;
    const price = data.toolById['tool.rod.fiberglass']!.price;
    expect(netWorth(state, data)).toBe(netWorth(s0, data) - price + Math.floor(price * ratio));
  });

  it.each([
    ['없는 도구', 'tool.rod.nope', 10_000, 'unknown-tool'],
    ['이미 가진 도구', 'tool.rod.bamboo', 10_000, 'already-owned'],
    ['등급이 모자란 도구', 'tool.rod.carbon', 10_000, 'locked'],
    [
      '돈이 모자람',
      'tool.rod.fiberglass',
      data.toolById['tool.rod.fiberglass']!.price - 1,
      'not-enough-money',
    ],
  ] as const)('%s → 거부', (_name, toolId, money, reason) => {
    const s0 = withMoney(money);
    const r = reduce(s0, { type: 'tool/buy', toolId }, data);
    expect(r.state).toBe(s0);
    expect(r.events).toEqual([{ type: 'action/rejected', action: 'tool/buy', reason }]);
  });

  it('판 도중에는 사서 장착할 수 없지만, 사기만 하는 것은 된다', () => {
    const s0 = withMoney(2000);
    s0.jobs.active = { jobId: 'job.fishing', zoneId: 'zone.dock', day: 1, hour: s0.clock.hour };
    const r1 = reduce(s0, { type: 'tool/buy', toolId: 'tool.rod.fiberglass', equip: true }, data);
    expect(r1.events[0]).toMatchObject({ reason: 'job-in-progress' });
    const r2 = reduce(s0, { type: 'tool/buy', toolId: 'tool.rod.fiberglass' }, data);
    expect(r2.state.tools.owned).toContain('tool.rod.fiberglass');
  });

  it('폐기(deprecated)된 도구는 살 수 없다', () => {
    const tool = data.toolById['tool.rod.fiberglass']!;
    const patched = {
      ...data,
      toolById: { ...data.toolById, [tool.id]: { ...tool, deprecated: true } },
    };
    const r = reduce(withMoney(5000), { type: 'tool/buy', toolId: tool.id }, patched);
    expect(r.events[0]).toMatchObject({ reason: 'locked' });
  });
});

describe('승급 심사', () => {
  it('조건 진행도를 줄 단위로 보여 준다', () => {
    const s = withMoney(1500);
    const g2 = nextGrade(s, data)!;
    expect(conditionProgress(s, data, g2.requires)).toEqual([
      { kind: 'netWorth', current: netWorth(s, data), target: 4000, met: false },
    ]);
    expect(conditionProgress(s, data, undefined)).toEqual([]);
  });

  it('any·not은 한 줄로, all은 풀어서 보여 준다', () => {
    const s = withMoney(100);
    const lines = conditionProgress(s, data, {
      all: [
        { money: 50 },
        { grade: 'grade.g2' },
        { any: [{ flag: 'flag.x' }, { money: 10 }] },
        { stat: 'fishing.maxPower', min: 3 },
      ],
    });
    expect(lines).toEqual([
      { kind: 'money', current: 100, target: 50, met: true },
      { kind: 'grade', gradeId: 'grade.g2', met: false },
      { kind: 'other', met: true },
      { kind: 'stat', statId: 'fishing.maxPower', current: 3, target: 3, met: true },
    ]);
  });

  it('조건 → 심사비 순서로 막는다', () => {
    expect(promotionBlock(withMoney(1000), data)).toBe('requirements-not-met');
    // 순자산은 넘지만 심사비가 현금보다 많다: 예금으로 순자산을 채운 경우
    const s = withMoney(100);
    s.bank.deposit = 5000;
    expect(promotionBlock(s, data)).toBe('not-enough-money');
    expect(promotionBlock(withMoney(5000), data)).toBeNull();
  });

  it('승급하면 심사비를 내고, 새로 열린 것을 이벤트로 알린다', () => {
    const s0 = withMoney(5000);
    expect(depositCap(s0, data)).toBe(5000);
    const { state, events } = reduce(s0, { type: 'grade/promote' }, data);
    expect(currentGrade(state, data).id).toBe('grade.g2');
    expect(state.player.money).toBe(4500);
    expect(state.today.spent).toBe(s0.today.spent + 500);
    expect(state.stats['spent.fees']).toBe(500);
    expect(depositCap(state, data)).toBe(30_000);
    expect(isUnlocked(state, data, data.zoneById['zone.breakwater']!.unlock)).toBe(true);
    expect(events).toEqual([
      {
        type: 'grade/promoted',
        fromGradeId: 'grade.g1',
        gradeId: 'grade.g2',
        fee: 500,
        unlocks: {
          regions: [],
          jobs: ['job.haggle', 'job.workshop', 'job.explore'],
          zones: ['zone.breakwater', 'mine.pinepass', 'stall.ferry_market', 'trail.backhill'],
          // G2에서 열리는 도구는 데이터가 정한다
          tools: data.tools
            // 등급이 아니라 맞수를 이겨도 열리는 도구(M9-82)는 any 안에 등급이 있다
            .filter(({ unlock }) =>
              ('any' in unlock ? unlock.any : [unlock]).some(
                (u) => 'grade' in u && u.grade === 'grade.g2',
              ),
            )
            .map((t) => t.id),
          features: ['term'],
          stats: [{ statId: 'bank.depositCap', from: 5000, to: 30_000 }],
        },
      },
    ]);
  });

  it('조건을 못 채웠거나 최고 등급이면 거부한다', () => {
    const r1 = reduce(withMoney(1000), { type: 'grade/promote' }, data);
    expect(r1.events[0]).toMatchObject({ reason: 'requirements-not-met' });
    const top = withMoney(1_000_000);
    top.player.gradeId = data.grades[data.grades.length - 1]!.id;
    const r2 = reduce(top, { type: 'grade/promote' }, data);
    expect(r2.events[0]).toMatchObject({ reason: 'max-grade' });
  });

  it('승급 직후 카본 낚싯대를 살 수 있다', () => {
    let s = withMoney(10_000);
    s = reduce(s, { type: 'grade/promote' }, data).state;
    const r = reduce(s, { type: 'tool/buy', toolId: 'tool.rod.carbon', equip: true }, data);
    expect(r.state.tools.equipped['slot.rod']).toBe('tool.rod.carbon');
    expect(r.state.player.money).toBe(10_000 - 500 - 6000);
  });

  it('같은 상태끼리는 새로 열린 것이 없다', () => {
    const s = fresh();
    expect(unlocksBetween(s, s, data)).toEqual({
      regions: [],
      jobs: [],
      zones: [],
      tools: [],
      features: [],
      stats: [],
    });
  });

  it('G3 심사는 순자산과 함께 완료한 의뢰 수를 본다', () => {
    const s = withMoney(100_000);
    s.player.gradeId = 'grade.g2';
    const line = conditionProgress(s, data, data.gradeById['grade.g3']!.requires!).find(
      (l) => l.kind === 'record',
    );
    expect(line).toMatchObject({ recordId: 'quests.completed', current: 0, met: false });
    expect(promotionBlock(s, data)).toBe('requirements-not-met');
    s.stats['quests.completed'] = 8;
    expect(promotionBlock(s, data)).toBeNull();
    const r = reduce(s, { type: 'grade/promote' }, data);
    expect(r.state.player.gradeId).toBe('grade.g3');
    expect(r.events[0]).toMatchObject({
      type: 'grade/promoted',
      unlocks: { features: ['loan', 'shop'] },
    });
  });

  it('G4 심사는 번 돈·평판·판 제작품 수를 함께 본다', () => {
    const s = withMoney(100_000);
    s.player.gradeId = 'grade.g3';
    s.stats['money.earned'] = conditionProgress(
      s,
      data,
      data.gradeById['grade.g4']!.requires!,
    ).flatMap((l) => (l.kind === 'record' && l.recordId === 'money.earned' ? [l.target] : []))[0]!;
    const lines = conditionProgress(s, data, data.gradeById['grade.g4']!.requires!);
    expect(lines.map((l) => l.kind)).toEqual(['record', 'reputation', 'record']);
    expect(promotionBlock(s, data)).toBe('requirements-not-met');
    s.player.reputation = 20;
    s.stats['crafts.sold'] = 49;
    expect(promotionBlock(s, data)).toBe('requirements-not-met');
    // 제작품을 장터에 하나 팔면 기록이 오른다. 재료(광석)는 세지 않는다
    s.inventory = [
      { itemId: 'craft.dried_mackerel', age: 0, quality: 0, qty: 1 },
      { itemId: 'ore.iron', age: 0, quality: 0, qty: 1 },
    ];
    const ore = reduce(s, { type: 'market/sell', itemId: 'ore.iron', age: 0, qty: 1 }, data);
    expect(ore.state.stats['crafts.sold']).toBe(49);
    const sold = reduce(
      ore.state,
      { type: 'market/sell', itemId: 'craft.dried_mackerel', age: 0, qty: 1 },
      data,
    );
    expect(sold.state.stats['crafts.sold']).toBe(50);
    const r = reduce(sold.state, { type: 'grade/promote' }, data);
    expect(r.events[0]).toMatchObject({
      type: 'grade/promoted',
      gradeId: 'grade.g4',
      unlocks: { regions: ['region.soljae'], features: ['workers'] },
    });
  });
});
