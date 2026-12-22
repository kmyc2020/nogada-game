import { describe, expect, it } from 'vitest';
import { REQUIRED_STAT_IDS } from '../core/statIds';
import { getGameData } from './index';
import { DataValidationError, loadGameData } from './load';
import { rawGameData } from './raw';
import type { RawGameData } from './schema';
import { validateGameData, type DataIssue } from './validate';

/** 원본을 깊은 복사해 일부만 망가뜨린 데이터(테스트 fixture)를 만든다. JSON 원본은 건드리지 않는다 */
type Loose = any;
function broken(mutate: (raw: Loose) => void): RawGameData {
  const copy = structuredClone(rawGameData) as Loose;
  mutate(copy);
  return copy as RawGameData;
}

function issuesOf(raw: RawGameData): DataIssue[] {
  const result = validateGameData(raw);
  return result.ok ? [] : result.issues;
}

describe('기본 콘텐츠 데이터', () => {
  it('검증을 통과한다', () => {
    const result = validateGameData(rawGameData);
    if (!result.ok) throw new Error(JSON.stringify(result.issues, null, 2));
    expect(result.data.items.length).toBeGreaterThan(0);
  });

  it('코어가 요구하는 능력치가 모두 있다', () => {
    const data = getGameData();
    for (const id of REQUIRED_STAT_IDS) expect(data.statById[id]).toBeDefined();
  });

  it('등급은 order 순으로 정렬되고 색인으로 찾을 수 있다', () => {
    const data = getGameData();
    expect(data.grades.map((g) => g.order)).toEqual(data.grades.map((_, i) => i + 1));
    expect(data.gradeById['grade.g2']?.name).toBe('좌판상');
    expect(data.zoneById['zone.dock']?.region).toBe('region.mulbitnaru');
    expect(data.jobById['job.fishing']?.toolSlot).toBe('slot.rod');
  });

  it('M1 초기 콘텐츠 표(PLAN §8 M1)와 기준가가 맞다', () => {
    const price = (id: string) => getGameData().itemById[id]?.basePrice;
    expect(price('fish.goby')).toBe(12);
    expect(price('fish.mackerel')).toBe(30);
    expect(price('fish.red_seabream')).toBe(320);
    expect(getGameData().toolById['tool.rod.carbon']?.price).toBe(6000);
  });

  it('검증은 원본 JSON 객체를 바꾸지 않는다', () => {
    const before = JSON.stringify(rawGameData);
    validateGameData(rawGameData);
    expect(JSON.stringify(rawGameData)).toBe(before);
  });
});

describe('일부러 틀린 데이터는 검증에서 걸린다', () => {
  const cases: {
    name: string;
    mutate: (raw: Loose) => void;
    file: string;
    message: RegExp;
  }[] = [
    {
      name: '필수 필드 누락',
      mutate: (r) => delete r.items[0].basePrice,
      file: 'items.json',
      message: /./,
    },
    {
      name: '갈림길이 없는 방을 가리킴',
      mutate: (r) => (r.jobs.explore.sites[0].stages[0].rooms['room.none'] = 1),
      file: 'jobs/explore.json',
      message: /없는 방/,
    },
    {
      name: '탐험지의 없는 적',
      mutate: (r) => (r.jobs.explore.sites[0].boss.foe = 'foe.none'),
      file: 'jobs/explore.json',
      message: /없는 적/,
    },
    {
      name: '강화 단계 수와 재료 수가 다름',
      mutate: (r) => r.gear.upgrade.materials['slot.weapon'][0][0].qty.pop(),
      file: 'gear.json',
      message: /강화 단계 수/,
    },
    {
      name: '모르는 필드(오타)',
      mutate: (r) => (r.items[0].basePirce = 10),
      file: 'items.json',
      message: /./,
    },
    {
      name: '잘못된 ID 형식',
      mutate: (r) => (r.items[0].id = 'Fish-Goby'),
      file: 'items.json',
      message: /분류\.이름/,
    },
    {
      name: '음수 기준가',
      mutate: (r) => (r.items[0].basePrice = -5),
      file: 'items.json',
      message: /./,
    },
    {
      name: '중복 ID',
      mutate: (r) => r.items.push({ ...r.items[0] }),
      file: 'items.json',
      message: /중복/,
    },
    {
      name: '분류와 ID 첫 마디 불일치',
      mutate: (r) => (r.items[0].category = 'junk'),
      file: 'items.json',
      message: /첫 마디/,
    },
    {
      name: '없는 시장 분류',
      mutate: (r) => {
        r.items[0].id = 'shell.clam';
        r.items[0].category = 'shell';
        r.jobs.fishing.zones[0].catches[0].item = 'shell.clam';
      },
      file: 'items.json',
      message: /시장 분류/,
    },
    {
      name: '없는 신선도 유형',
      mutate: (r) => (r.items[0].perish = 'frozen'),
      file: 'items.json',
      message: /신선도 유형/,
    },
    {
      name: '낚시 구역이 없는 물건을 참조',
      mutate: (r) => (r.jobs.fishing.zones[0].catches[0].item = 'fish.whale'),
      file: 'jobs/fishing.json',
      message: /없는 물건.*fish\.whale/,
    },
    {
      name: '낚시 구역이 deprecated 물건을 참조',
      mutate: (r) => (r.items[0].deprecated = true),
      file: 'jobs/fishing.json',
      message: /deprecated/,
    },
    {
      name: '도구 효과가 없는 능력치를 참조',
      mutate: (r) => r.tools.tools[1].effects.push({ stat: 'fishing.luck', add: 1 }),
      file: 'tools.json',
      message: /없는 능력치.*fishing\.luck/,
    },
    {
      name: '해금 조건이 없는 등급을 참조',
      mutate: (r) => (r.tools.tools[2].unlock = { grade: 'grade.g9' }),
      file: 'tools.json',
      message: /없는 등급.*grade\.g9/,
    },
    {
      name: '중첩 조건 안의 잘못된 참조',
      mutate: (r) =>
        (r.tools.tools[2].unlock = {
          all: [{ grade: 'grade.g1' }, { any: [{ not: { stat: 'fishing.nope', min: 1 } }] }],
        }),
      file: 'tools.json',
      message: /fishing\.nope/,
    },
    {
      name: '알 수 없는 조건 형식',
      mutate: (r) => (r.tools.tools[2].unlock = { level: 3 }),
      file: 'tools.json',
      message: /./,
    },
    {
      name: '같은 슬롯·같은 단계',
      mutate: (r) => (r.tools.tools[2].tier = 2),
      file: 'tools.json',
      message: /같은 단계/,
    },
    {
      name: '승급 조건 순환(자기보다 높은 등급 요구)',
      mutate: (r) => (r.grades[1].requires = { grade: 'grade.g2' }),
      file: 'grades.json',
      message: /순환/,
    },
    {
      name: '등급 순서에 빈틈',
      mutate: (r) => (r.grades[1].order = 3),
      file: 'grades.json',
      message: /빈틈/,
    },
    {
      name: '첫 등급에 승급 조건',
      mutate: (r) => (r.grades[0].requires = { money: 1 }),
      file: 'grades.json',
      message: /첫 등급/,
    },
    {
      name: '코어 필수 능력치 삭제',
      mutate: (r) => (r.stats = r.stats.filter((s: Loose) => s.id !== 'bank.depositCap')),
      file: 'stats.json',
      message: /bank\.depositCap/,
    },
    {
      name: '구역의 지역이 없음',
      mutate: (r) => (r.jobs.fishing.zones[1].region = 'region.nowhere'),
      file: 'jobs/fishing.json',
      message: /없는 지역/,
    },
    {
      name: '구역 가중치 합이 0',
      mutate: (r) => {
        for (const c of r.jobs.fishing.zones[0].catches) c.weightFar = 0;
      },
      file: 'jobs/fishing.json',
      message: /합/,
    },
    {
      name: '신선도 배율이 날이 갈수록 커짐',
      mutate: (r) => (r.market.freshness.fresh.multipliers = [1, 0.7, 0.9]),
      file: 'market.json',
      message: /커질 수 없/,
    },
    {
      name: '예금 이율 구간 순서 오류',
      mutate: (r) =>
        (r.bank.deposit.tiers = [
          { upTo: 10000, dailyRate: 0.005 },
          { upTo: 5000, dailyRate: 0.004 },
          { upTo: null, dailyRate: 0.003 },
        ]),
      file: 'bank.json',
      message: /앞 구간보다/,
    },
    {
      name: '시작 도구가 없는 ID',
      mutate: (r) => (r.game.start.tools = ['tool.rod.golden']),
      file: 'game.json',
      message: /없는 도구/,
    },
    {
      name: '시작 등급이 첫 등급이 아님',
      mutate: (r) => (r.game.start.gradeId = 'grade.g2'),
      file: 'game.json',
      message: /첫 등급/,
    },
    {
      name: '하루 끝 시각이 시작보다 이름',
      mutate: (r) => (r.game.calendar.dayEndHour = 6),
      file: 'game.json',
      message: /늦어야/,
    },
    {
      name: '구간 [최소, 최대]가 뒤집힘',
      mutate: (r) => (r.jobs.fishing.params.biteWaitSec = [6, 2]),
      file: 'jobs/fishing.json',
      message: /구간/,
    },
    {
      name: '광맥 층의 광석이 상하는 물건',
      mutate: (r) => (r.jobs.mining.layers[0].ores[0].item = 'fish.goby'),
      file: 'jobs/mining.json',
      message: /상하지 않아야/,
    },
    {
      name: '광맥 판에 광석·금 간 칸이 다 들어가지 않음',
      mutate: (r) => (r.jobs.mining.layers[0].oreCount = [30, 34]),
      file: 'jobs/mining.json',
      message: /다 들어가지 않습니다/,
    },
    {
      name: '광맥 층의 지역에 광맥 캐기가 없음',
      mutate: (r) =>
        (r.regions[0].jobs = r.regions[0].jobs.filter((j: string) => j !== 'job.mining')),
      file: 'jobs/mining.json',
      message: /jobs에 job\.mining가 없습니다/,
    },
    {
      name: '흥정 손님이 없는 시장 분류를 좋아함',
      mutate: (r) => (r.jobs.haggle.customers[0].prefers = { cloth: 2 }),
      file: 'jobs/haggle.json',
      message: /없는 시장 분류.*cloth/,
    },
    {
      name: '흥정 반응 구간 순서가 틀림',
      mutate: (r) => (r.jobs.haggle.params.bands = [1.3, 1.1]),
      file: 'jobs/haggle.json',
      message: /반응 구간/,
    },
    {
      name: '흥정 처음 값이 범위 밖',
      mutate: (r) => (r.jobs.haggle.params.startPrice = 3),
      file: 'jobs/haggle.json',
      message: /처음 값/,
    },
    {
      name: '좌판 자리의 지역에 흥정이 없음',
      mutate: (r) =>
        (r.regions[0].jobs = r.regions[0].jobs.filter((j: string) => j !== 'job.haggle')),
      file: 'jobs/haggle.json',
      message: /jobs에 job\.haggle가 없습니다/,
    },
    {
      name: '날씨가 없는 노가다를 닫음',
      mutate: (r) => (r.world.weather.kinds[3].closes = ['job.logging']),
      file: 'world.json',
      message: /없는 노가다.*job\.logging/,
    },
    {
      name: '계절의 날씨 비중이 빠짐',
      mutate: (r) => delete r.world.weather.seasons['season.winter'],
      file: 'world.json',
      message: /season\.winter.*날씨 비중이 없습니다/,
    },
    {
      name: '날씨 비중이 모두 0',
      mutate: (r) => {
        const w = r.world.weather.seasons['season.spring'];
        for (const k of Object.keys(w)) w[k] = 0;
      },
      file: 'world.json',
      message: /모두 0/,
    },
    {
      name: '사건이 없는 물건 시세를 바꿈',
      mutate: (r) => (r.world.events.kinds[0].prices = [{ item: 'fish.whale', mul: 2 }]),
      file: 'world.json',
      message: /없는 물건.*fish\.whale/,
    },
    {
      name: '날씨 효과가 없는 능력치를 씀',
      mutate: (r) => r.world.weather.kinds[2].effects.push({ stat: 'fishing.luck', add: 1 }),
      file: 'world.json',
      message: /fishing\.luck/,
    },
    {
      name: '미끼가 낚시 소모품이 아님',
      mutate: (r) => (r.jobs.fishing.baits[0].item = 'supply.dynamite'),
      file: 'jobs/fishing.json',
      message: /낚시용 소모품/,
    },
    {
      name: '낚시 소모품에 미끼 정의가 없음',
      mutate: (r) => r.jobs.fishing.baits.pop(),
      file: 'tools.json',
      message: /baits에 없습니다/,
    },
    {
      name: '미끼가 없는 시장 분류를 고름',
      mutate: (r) => r.jobs.fishing.baits[0].catches.push({ category: 'cloth', mul: 2 }),
      file: 'jobs/fishing.json',
      message: /없는 시장 분류.*cloth/,
    },
    {
      name: '사들이기 분류가 없음',
      mutate: (r) => r.market.buy.categories.push('cloth'),
      file: 'market.json',
      message: /없는 시장 분류.*cloth/,
    },
    {
      name: '정기예금 기간 순서가 뒤집힘',
      mutate: (r) => r.bank.term.products.reverse(),
      file: 'bank.json',
      message: /기간이 긴 순서/,
    },
    {
      name: '정기예금 이율이 자유예금보다 낮음',
      mutate: (r) => (r.bank.term.products[0].dailyRate = 0.001),
      file: 'bank.json',
      message: /자유예금의 가장 높은 이율/,
    },
    {
      name: '정기예금 상품 ID 접두어가 틀림',
      mutate: (r) => (r.bank.term.products[0].id = 'deposit.week'),
      file: 'bank.json',
      message: /term\./,
    },
    {
      name: '의뢰 틀이 없는 의뢰인을 참조',
      mutate: (r) => (r.quests.templates[0].client = 'client.nobody'),
      file: 'quests.json',
      message: /없는 의뢰인.*client\.nobody/,
    },
    {
      name: '의뢰 틀이 없는 물건을 참조',
      mutate: (r) => (r.quests.templates[0].item = 'fish.whale'),
      file: 'quests.json',
      message: /없는 물건.*fish\.whale/,
    },
    {
      name: '의뢰 보수가 기준가보다 낮음',
      mutate: (r) => (r.quests.templates[0].rewardMul = [0.9, 1.2]),
      file: 'quests.json',
      message: /1보다 커야/,
    },
    {
      name: '의뢰 틀 ID 접두어가 틀림',
      mutate: (r) => (r.quests.templates[0].id = 'job.goby'),
      file: 'quests.json',
      message: /quest\./,
    },
    {
      name: '평판 범위가 0을 포함하지 않음',
      mutate: (r) => (r.reputation.min = 5),
      file: 'reputation.json',
      message: /0을 포함/,
    },
    {
      name: '평판 단계 순서가 뒤집힘',
      mutate: (r) => r.reputation.tiers.splice(1, 0, r.reputation.tiers.pop()),
      file: 'reputation.json',
      message: /커지는 순서/,
    },
    {
      name: '숙련 단계 경험치 순서가 뒤집힘',
      mutate: (r) => r.mastery.jobs[0].levels.reverse(),
      file: 'mastery.json',
      message: /경험치가 커지는 순서/,
    },
    {
      name: '좌판 흥정에 빠른 작업을 엶',
      mutate: (r) => (r.mastery.jobs[3].levels[1].quick = true),
      file: 'mastery.json',
      message: /빠른 작업을 열 수 없습니다/,
    },
    {
      name: '숙련 단계가 없는 노가다를 참조',
      mutate: (r) => (r.mastery.jobs[0].job = 'job.logging'),
      file: 'mastery.json',
      message: /없는 노가다.*job\.logging/,
    },
    {
      name: '지역이 없는 노가다를 참조',
      mutate: (r) => r.regions[0].jobs.push('job.logging'),
      file: 'regions.json',
      message: /없는 노가다.*job\.logging/,
    },
  ];

  it.each(cases)('$name', ({ mutate, file, message }) => {
    const issues = issuesOf(broken(mutate));
    expect(issues.length).toBeGreaterThan(0);
    const match = issues.find((i) => i.file === file && message.test(i.message));
    expect(
      match,
      `기대한 문제가 없습니다. 실제:\n${JSON.stringify(issues, null, 2)}`,
    ).toBeDefined();
  });

  it.each([
    ['도구', (r: Loose): void => void delete r.tools.tools[2].desc, 'tools[2].desc'],
    ['소모품', (r: Loose): void => void delete r.tools.supplies[0].desc, 'supplies[0].desc'],
    ['도구 칸', (r: Loose): void => void delete r.tools.slots[4].desc, 'slots[4].desc'],
    ['빈 도구 설명', (r: Loose): void => void (r.tools.tools[0].desc = ''), 'tools[0].desc'],
  ] as const)('%s 설명(desc)이 없으면 검증에 실패한다(M2-16)', (_name, mutate, path) => {
    const issues = issuesOf(broken(mutate));
    expect(issues).toContainEqual(expect.objectContaining({ file: 'tools.json', path }));
  });

  it('문제 위치(path)를 알려 준다', () => {
    const issues = issuesOf(broken((r) => (r.jobs.fishing.zones[0].catches[2].item = 'fish.none')));
    expect(issues).toContainEqual(
      expect.objectContaining({ file: 'jobs/fishing.json', path: 'zones[0].catches[2].item' }),
    );
  });

  it('로더는 잘못된 데이터에서 예외를 던진다', () => {
    expect(() => loadGameData(broken((r) => (r.items[0].basePrice = 0)))).toThrow(
      DataValidationError,
    );
  });
});

describe('콘텐츠 추가는 코드 수정 없이 반영된다', () => {
  it('새 어종을 물건과 구역 확률표에 넣으면 검증을 통과하고 색인에 나타난다', () => {
    const data = loadGameData(
      broken((r) => {
        r.items.push({
          id: 'fish.flounder',
          name: '가자미',
          emoji: '🐟',
          category: 'fish',
          basePrice: 55,
          perish: 'fresh',
          volume: 1,
          tags: ['sea'],
        });
        r.jobs.fishing.zones[0].catches.push({
          item: 'fish.flounder',
          weightNear: 5,
          weightFar: 7,
          power: 2,
        });
      }),
    );
    expect(data.itemById['fish.flounder']?.basePrice).toBe(55);
    expect(data.zoneById['zone.dock']?.catches.some((c) => c.item === 'fish.flounder')).toBe(true);
  });
});
