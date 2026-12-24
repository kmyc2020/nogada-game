import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { loadGameData } from '../data/load';
import { rawGameData } from '../data/raw';
import type { RawGameData } from '../data/schema';
import { referencePrice } from './market';
import {
  activeEffects,
  computeStats,
  currentGrade,
  isUnlocked,
  nextGrade,
  statValue,
} from './progression';
import { inventoryValue, itemCount, hoursLeft, netWorth, toolBookValue } from './selectors';
import { createInitialState, SAVE_VERSION, type GameState } from './state';
import { STAT } from './statIds';

const data = getGameData();
const fresh = () => createInitialState(data, { seed: 'test-seed', now: 1_700_000_000_000 });

/** 테스트용 상태 변경(불변 복사) */
function withState(mutate: (s: GameState) => void): GameState {
  const s = structuredClone(fresh());
  mutate(s);
  return s;
}

describe('초기 상태', () => {
  it('데이터의 시작 설정을 따른다', () => {
    const s = fresh();
    expect(s.meta).toEqual({
      saveVersion: SAVE_VERSION,
      seed: 'test-seed',
      createdAt: 1_700_000_000_000,
      debugUsed: false,
      called: null,
    });
    expect(s.clock).toEqual({ day: 1, hour: data.game.calendar.dayStartHour, minute: 0 });
    expect(s.player.money).toBe(data.game.start.money);
    expect(s.player.gradeId).toBe('grade.g1');
    expect(s.tools.owned).toEqual(['tool.rod.bamboo']);
    expect(s.tools.equipped).toEqual({ 'slot.rod': 'tool.rod.bamboo' });
  });

  it('JSON 왕복 후에도 같다(직렬화 가능한 데이터만)', () => {
    const s = fresh();
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('등급·능력치', () => {
  it('G1 대나무 낚싯대: 기본값 + G1 효과', () => {
    const stats = computeStats(fresh(), data);
    expect(stats[STAT.fishingMaxPower]).toBe(3);
    expect(stats[STAT.fishingTensionMax]).toBe(100);
    expect(stats[STAT.bankDepositCap]).toBe(5000);
    expect(currentGrade(fresh(), data).id).toBe('grade.g1');
    expect(nextGrade(fresh(), data)?.id).toBe('grade.g2');
  });

  it('G2 + 카본 낚싯대: 등급 효과 누적과 도구 효과', () => {
    const s = withState((s) => {
      s.player.gradeId = 'grade.g2';
      s.tools.owned.push('tool.rod.carbon');
      s.tools.equipped['slot.rod'] = 'tool.rod.carbon';
    });
    expect(statValue(s, data, STAT.bankDepositCap)).toBe(30000);
    expect(statValue(s, data, STAT.fishingMaxPower)).toBe(6);
    expect(statValue(s, data, STAT.fishingTensionMax)).toBeCloseTo(145);
    expect(nextGrade(s, data)?.id).toBe('grade.g3');
    expect(activeEffects(s, data).length).toBe(3 + 5);
  });

  it('없는 능력치를 물으면 예외', () => {
    expect(() => statValue(fresh(), data, 'fishing.nope')).toThrow();
  });
});

describe('해금(조건으로 계산, 저장하지 않음)', () => {
  it('방파제 끝은 G2부터', () => {
    const zone = data.zoneById['zone.breakwater']!;
    expect(isUnlocked(fresh(), data, zone.unlock)).toBe(false);
    const g2 = withState((s) => (s.player.gradeId = 'grade.g2'));
    expect(isUnlocked(g2, data, zone.unlock)).toBe(true);
  });

  it('G2 승급 조건(순자산 4천)', () => {
    const req = data.gradeById['grade.g2']!.requires!;
    expect(
      isUnlocked(
        withState((s) => (s.player.money = 3999)),
        data,
        req,
      ),
    ).toBe(false);
    expect(
      isUnlocked(
        withState((s) => (s.player.money = 4000)),
        data,
        req,
      ),
    ).toBe(true);
    // 예금도 순자산에 들어간다
    expect(
      isUnlocked(
        withState((s) => {
          s.player.money = 1000;
          s.bank.deposit = 3000;
        }),
        data,
        req,
      ),
    ).toBe(true);
  });
});

describe('순자산', () => {
  it('현금 + 예금 + 재고 평가 + 도구 장부가', () => {
    const s = withState((s) => {
      s.player.money = 1000;
      s.bank.deposit = 500;
      s.tools.owned.push('tool.rod.fiberglass');
      s.inventory.push({ itemId: 'fish.mackerel', qty: 10, age: 0, quality: 0 });
      s.inventory.push({ itemId: 'fish.mackerel', qty: 10, age: 2, quality: 0 });
      s.inventory.push({ itemId: 'fish.goby', qty: 5, age: 9, quality: 0 }); // 상함
    });
    const ratio = data.game.netWorth.inventoryRatio;
    const p = referencePrice(s, data, s.player.regionId, 'fish.mackerel');
    expect(inventoryValue(s, data)).toBe(Math.floor(p * ratio * 10 + p * 0.7 * ratio * 10));
    expect(toolBookValue(s, data)).toBe(
      Math.floor(
        data.toolById['tool.rod.fiberglass']!.price * data.game.netWorth.toolBookValueRatio,
      ),
    );
    expect(netWorth(s, data)).toBe(1000 + 500 + inventoryValue(s, data) + toolBookValue(s, data));
    expect(itemCount(s, 'fish.mackerel')).toBe(20);
  });

  it('남은 활동 시간', () => {
    expect(hoursLeft(fresh(), data)).toBe(12);
    expect(
      hoursLeft(
        withState((s) => (s.clock.hour = 19)),
        data,
      ),
    ).toBe(1);
  });
});

describe('콘텐츠 추가가 코드 수정 없이 규칙에 반영된다', () => {
  it('새 도구의 효과가 능력치 계산에 반영된다', () => {
    const raw = structuredClone(rawGameData) as RawGameData & { tools: { tools: unknown[] } };
    raw.tools.tools.push({
      id: 'tool.rod.test',
      name: '시험 낚싯대',
      emoji: '🎣',
      slot: 'slot.rod',
      tier: 9,
      desc: '시험용 도구',
      price: 10,
      unlock: { grade: 'grade.g1' },
      effects: [{ stat: 'fishing.maxPower', add: 10 }],
    });
    const custom = loadGameData(raw);
    const s = createInitialState(custom, { seed: 'x', now: 0 });
    s.tools.owned.push('tool.rod.test');
    s.tools.equipped['slot.rod'] = 'tool.rod.test';
    expect(statValue(s, custom, STAT.fishingMaxPower)).toBe(13);
  });
});
