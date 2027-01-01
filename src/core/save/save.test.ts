import { NO_SKY } from '../petSky';
import { NO_FAVORS } from '../petFavor';
import { freshPet } from '../pets';
import { describe, expect, it } from 'vitest';
import { xpForLevel } from '../growth';
import { getGameData } from '../../data';
import type { Action } from '../actions';
import { NEW_FAIR } from '../fair';
import { NEW_INN } from '../inn';
import { NEW_WANDERERS } from '../wanderers';
import { NEW_GUESTS } from '../guests';
import { NEW_CARDS } from '../cards';
import { NEW_TAVERN } from '../tavern';
import { NEW_FEUD } from '../feud';
import { NEW_GROVE } from '../grove';
import { NEW_TRADE } from '../trade';
import { NEW_EXAMS } from '../exams';
import { NEW_WATCH } from '../watchNight';
import { reduce } from '../reducer';
import { createInitialState, SAVE_VERSION, type GameState } from '../state';
import { crc32Hex, fromBase64Url, toBase64Url } from './bytes';
import {
  encodeSaveCode,
  exportFileName,
  makeSaveFile,
  previewOf,
  readSaveText,
  saveFileToJson,
  type LoadErrorCode,
  type SaveFile,
} from './index';
import { migrateState, MigrationError } from './migrations';
import { gameStateSchema } from './stateSchema';

const data = getGameData();

/** 여러 행동을 거친 상태(재고·예금·시세·로그·리포트가 채워짐) */
function playedState(): GameState {
  let s = structuredClone(createInitialState(data, { seed: 'save-test', now: 123 }));
  s.inventory.push({ itemId: 'fish.goby', qty: 10, age: 0, quality: 0 });
  s.player.money = 3000;
  const actions: Action[] = [
    { type: 'market/sell', itemId: 'fish.goby', age: 0, qty: 4 },
    { type: 'bank/deposit', amount: 2000 },
    { type: 'day/sleep' },
    { type: 'day/sleep' },
  ];
  for (const a of actions) s = reduce(s, a, data).state;
  return s;
}

const file = (): SaveFile => makeSaveFile(playedState(), '0.1.0', 1_800_000_000_000);

/** 칸의 차례까지 적은 글자. 내보냈다 불러온 저장은 이 글자가 같아야 한다(E2E save-menu) */
it('저장 틀을 거쳐도 칸의 차례가 그대로다', () => {
  for (const s of [createInitialState(data, { seed: 'order', now: 0 }), playedState()])
    expect(JSON.stringify(gameStateSchema.parse(s))).toBe(JSON.stringify(s));
});

describe('바이트 도구', () => {
  it('base64url 왕복(모든 길이 나머지)', () => {
    for (let n = 0; n < 40; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + n * 13) & 255);
      const text = toBase64Url(bytes);
      expect(text).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(fromBase64Url(text)).toEqual(bytes);
    }
    expect(fromBase64Url('ab+c')).toBeNull();
    expect(fromBase64Url('abcde')).toBeNull();
  });

  it('CRC32 표준 검사값', () => {
    expect(crc32Hex(new TextEncoder().encode('123456789'))).toBe('cbf43926');
  });
});

describe('저장 왕복', () => {
  it('코드로 내보내고 불러오면 상태가 완전히 같다', () => {
    const f = file();
    const code = encodeSaveCode(f);
    expect(code).toMatch(/^NG1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/);
    const result = readSaveText(code, data);
    expect(result).toMatchObject({ ok: true, migratedFrom: SAVE_VERSION });
    if (!result.ok) return;
    expect(result.file).toEqual(f);
  });

  it('JSON 파일로 내보내고 불러와도 같다', () => {
    const f = file();
    const result = readSaveText(saveFileToJson(f), data);
    expect(result.ok && result.file).toEqual(f);
  });

  it('진행 중인 판(낚시·광맥)이 있는 저장도 읽고, 자리와 노가다가 어긋나면 거부한다', () => {
    for (const [jobId, zoneId] of [
      ['job.fishing', 'zone.dock'],
      ['job.mining', 'mine.backhill'],
    ] as const) {
      const s = reduce(playedState(), { type: 'job/start', jobId, zoneId }, data).state;
      expect(s.jobs.active?.jobId).toBe(jobId);
      const f = makeSaveFile(s, '0.1.0', 1);
      expect(readSaveText(encodeSaveCode(f), data).ok).toBe(true);
      const wrong = structuredClone(f);
      wrong.state.jobs.active!.zoneId = jobId === 'job.mining' ? 'zone.dock' : 'mine.backhill';
      expect(readSaveText(saveFileToJson(wrong), data).ok).toBe(false);
    }
  });

  it('메신저가 넣은 줄바꿈·공백이 섞여도 읽는다', () => {
    const code = encodeSaveCode(file());
    const wrapped = `  ${code.match(/.{1,40}/g)!.join('\n')}  \n`;
    expect(readSaveText(wrapped, data).ok).toBe(true);
  });

  // 한도는 늘어난 까닭이 저장할 것이 는 것이면 올린다. 값을 깎아 맞추지 않는다(사용자, 2026-12-26)
  it('코드는 메신저로 옮길 만한 길이(수 KB)다', () => {
    expect(encodeSaveCode(file()).length).toBeLessThan(20_000);
  });

  it('미리보기와 파일 이름', () => {
    const f = file();
    expect(previewOf(f)).toEqual({
      day: 3,
      money: f.state.player.money,
      deposit: f.state.bank.deposit,
      gradeId: 'grade.g1',
      savedAt: 1_800_000_000_000,
      appVersion: '0.1.0',
    });
    expect(exportFileName(f, { y: 2026, m: 3, d: 7 })).toBe('nogada-save-day3-20260307.json');
  });
});

describe('손상·잘못된 입력은 거부한다', () => {
  const makeCode = (): string => encodeSaveCode(file());
  const makeJson = (): Record<string, unknown> & { state: GameState } =>
    JSON.parse(saveFileToJson(file())) as Record<string, unknown> & { state: GameState };

  const cases: [string, () => string, LoadErrorCode][] = [
    ['빈 입력', () => '   ', 'empty'],
    ['모르는 형식', () => 'hello', 'unknown-format'],
    ['다른 코드 버전', () => makeCode().replace(/^NG1/, 'NG9'), 'unknown-format'],
    ['조각 수가 틀림', () => `${makeCode()}.x`, 'unknown-format'],
    [
      '내용 한 글자 바뀜',
      () => {
        const c = makeCode();
        const i = 20;
        return c.slice(0, i) + (c[i] === 'A' ? 'B' : 'A') + c.slice(i + 1);
      },
      'checksum',
    ],
    ['체크섬 바뀜', () => makeCode().replace(/\.[0-9a-f]{8}$/, '.00000000'), 'checksum'],
    [
      '중간이 잘림',
      () => {
        const [p, payload, sum] = makeCode().split('.') as [string, string, string];
        return `${p}.${payload.slice(0, payload.length - 12)}.${sum}`;
      },
      'checksum',
    ],
    ['깨진 JSON', () => '{"format": "nogada-save", ', 'corrupt'],
    ['저장 파일이 아닌 JSON', () => '{"hello": 1}', 'not-a-save'],
    [
      '더 새로운 저장 버전',
      () => JSON.stringify({ ...makeJson(), saveVersion: SAVE_VERSION + 1 }),
      'newer-version',
    ],
    [
      '상태 형식 오류(현금이 문자열)',
      () => {
        const j = makeJson();
        (j.state.player as { money: unknown }).money = '100';
        return JSON.stringify(j);
      },
      'invalid-state',
    ],
    [
      '모르는 필드',
      () => {
        const j = makeJson();
        (j.state as unknown as Record<string, unknown>).cheat = true;
        return JSON.stringify(j);
      },
      'invalid-state',
    ],
    [
      '없는 물건 ID',
      () => {
        const j = makeJson();
        j.state.inventory.push({ itemId: 'fish.whale', qty: 1, age: 0, quality: 0 });
        return JSON.stringify(j);
      },
      'invalid-state',
    ],
    [
      '가지지 않은 도구를 장착',
      () => {
        const j = makeJson();
        j.state.tools.equipped['slot.rod'] = 'tool.rod.carbon';
        return JSON.stringify(j);
      },
      'invalid-state',
    ],
  ];
  it.each(cases)('%s → %s', (_, make, expected) => {
    expect(readSaveText(make(), data)).toMatchObject({ ok: false, code: expected });
  });
});

describe('마이그레이션', () => {
  const v1 = { meta: { saveVersion: 1 }, a: 1 };
  const chain = {
    1: (s: Record<string, unknown>) => ({ ...s, b: 2 }),
    2: (s: Record<string, unknown>) => ({ ...s, a: (s.a as number) + 10 }),
  };

  it('버전 순서대로 차례로 적용한다', () => {
    expect(migrateState(v1, 1, chain, 3)).toEqual({ meta: { saveVersion: 1 }, a: 11, b: 2 });
    expect(migrateState(v1, 2, chain, 3)).toEqual({ meta: { saveVersion: 1 }, a: 11 });
    expect(migrateState(v1, 3, chain, 3)).toBe(v1);
  });

  it('변환이 빠졌거나 더 새로운 버전이면 오류', () => {
    expect(() => migrateState(v1, 1, { 1: chain[1] }, 3)).toThrow(MigrationError);
    expect(() => migrateState(v1, 4, chain, 3)).toThrow(/더 새로운/);
    expect(() => migrateState(v1, 0, chain, 3)).toThrow(MigrationError);
  });

  const fixtures = import.meta.glob('../../../tests/fixtures/saves/*.json', {
    eager: true,
    query: '?raw',
    import: 'default',
  }) as Record<string, string>;
  const fixtureOf = (version: number) => {
    const entry = Object.entries(fixtures).find(([path]) => path.endsWith(`/v${version}.json`));
    if (!entry) throw new Error(`fixture v${version}.json이 없습니다`);
    const result = readSaveText(entry[1], data);
    if (!result.ok) throw new Error(`fixture v${version}: ${JSON.stringify(result)}`);
    return { raw: JSON.parse(entry[1]) as SaveFile, state: result.file.state };
  };

  /** fixture가 있는 지난 버전 전부(M3-10: v1~v3만 보던 것을 넓힘) */
  const pastVersions = () =>
    Object.keys(fixtures)
      .map((path) => Number(/\/v(\d+)\.json$/.exec(path)?.[1]))
      .filter((v) => v < SAVE_VERSION)
      .sort((a, b) => a - b);

  it('지난 모든 저장 버전의 fixture가 있고, 최신보다 새 fixture는 없다', () => {
    const versions = Object.keys(fixtures)
      .map((path) => Number(/\/v(\d+)\.json$/.exec(path)?.[1]))
      .sort((a, b) => a - b);
    const expected = Array.from({ length: SAVE_VERSION - 1 }, (_, i) => i + 1);
    // 최신 버전 fixture는 다음 구조 변경 직전에 만든다(있어도 됨)
    expect(versions.filter((v) => v < SAVE_VERSION)).toEqual(expected);
    expect(versions.every((v) => v <= SAVE_VERSION)).toBe(true);
    for (const v of versions) expect(fixtureOf(v).raw.saveVersion).toBe(v);
  });

  it('마이그레이션한 상태는 새 게임 상태와 같은 모양(빠진 필드 없음)이다', () => {
    const fresh = reduce(
      createInitialState(data, { seed: 'shape', now: 0 }),
      { type: 'day/sleep' },
      data,
    ).state;
    const shape = (o: object) => Object.keys(o).sort();
    for (const v of pastVersions()) {
      const { state } = fixtureOf(v);
      expect(shape(state), `v${v}`).toEqual(shape(fresh));
      for (const key of [
        'meta',
        'player',
        'bank',
        'quests',
        'jobs',
        'today',
        'farm',
        'shop',
        'workers',
      ] as const) {
        expect(shape(state[key]), `v${v}.${key}`).toEqual(shape(fresh[key]));
      }
      expect(shape(state.lastReport!), `v${v}.lastReport`).toEqual(shape(fresh.lastReport!));
    }
  });

  it('옛 저장의 내용(돈·재고·정기예금·맡은 의뢰)은 그대로 남고 계속 쓸 수 있다', () => {
    for (const v of pastVersions()) {
      const { raw, state } = fixtureOf(v);
      expect(state.player.money, `v${v}`).toBe(raw.state.player.money);
      expect(state.inventory, `v${v}`).toEqual(raw.state.inventory);
      expect(state.clock, `v${v}`).toMatchObject(raw.state.clock);
      if (v < 4) expect(state.jobs.recent).toEqual({});
    }
    // v2: 정기예금 계좌가 남고 만기에 원금 + 이자를 받는다
    const v2 = fixtureOf(2).state;
    expect(v2.bank.terms).toHaveLength(1);
    const term = v2.bank.terms[0]!;
    let s = v2;
    let paid = 0;
    while (s.clock.day < term.startDay + term.days) {
      const r = reduce(s, { type: 'day/sleep' }, data);
      s = r.state;
      for (const e of r.events) {
        if (e.type === 'day/settled') {
          paid += e.report.termsMatured.reduce((n, t) => n + t.amount + t.interest, 0);
        }
      }
    }
    expect(s.bank.terms).toHaveLength(0);
    expect(paid).toBeGreaterThan(term.amount);
    // v3: 맡은 의뢰가 남고 물건을 채우면 납품된다
    const v3 = structuredClone(fixtureOf(3).state);
    expect(v3.quests.active).toHaveLength(1);
    const quest = v3.quests.active[0]!;
    v3.inventory.push({ itemId: quest.itemId, qty: quest.qty, age: 0, quality: 0 });
    const delivered = reduce(v3, { type: 'quest/deliver', questId: quest.id }, data);
    expect(delivered.events.map((e) => e.type)).toContain('quest/delivered');
  });

  it('v9 저장에는 그때까지 번 돈이 기록으로 채워지고, 장비·탐험은 비어 있다', () => {
    const { raw, state } = fixtureOf(9);
    expect(raw.state.stats['money.earned']).toBeUndefined();
    expect(state.stats['money.earned']).toBeGreaterThan(0);
    expect(state.gear).toEqual({
      plus: {},
      quality: {},
      trait: {},
      wear: {},
      keen: {},
      gems: {},
      alloy: {},
      awake: [],
      awakeMiss: {},
      shape: {},
      path: {},
      skill: {},
      fused: {},
      souls: {},
      soulOf: {},
    });
    expect(state.explore).toEqual({});
  });

  it('v10 저장은 동료 없이 이어진다', () => {
    const { raw, state } = fixtureOf(10);
    expect((raw.state as { pets?: unknown }).pets).toBeUndefined();
    expect(state.pets).toEqual({
      owned: [],
      nextNo: 1,
      gifts: {},
      misses: {},
      with: [],
      extra: {},
      yard: 0,
      essence: {},
      posts: {},
      orders: {},
      tip: null,
      gear: [],
      nest: null,
      showed: 0,
      spa: 0,
      favor: NO_FAVORS,
      sky: NO_SKY,
    });
  });

  it('v11 저장은 설비·마을 사업 없이 이어진다', () => {
    const { raw, state } = fixtureOf(11);
    expect((raw.state as { works?: unknown }).works).toBeUndefined();
    expect(state.works).toEqual({ assets: {}, projects: {} });
  });

  it('v12 저장은 탐험 기록에 지치지 않은 우두머리로 이어진다', () => {
    const v12 = structuredClone(fixtureOf(12).raw);
    (v12.state as { explore: unknown }).explore = {
      'trail.backhill': { trips: 4, best: 4, dry: 1, wins: 0 },
    };
    const up = migrateState(v12.state, 12) as GameState;
    expect(up.explore['trail.backhill']).toEqual({ trips: 4, best: 4, dry: 1, wins: 0, tired: 0 });
    expect(up.meta.saveVersion).toBe(SAVE_VERSION);
  });

  it('v28 저장의 펫은 정수 없이 그대로 이어진다(M8-08f)', () => {
    const { raw, state } = fixtureOf(28);
    expect(state.pets).toEqual({
      ...(raw.state as unknown as GameState).pets,
      extra: {},
      essence: {},
      posts: {},
      orders: {},
      tip: null,
      gear: [],
      nest: null,
      showed: 0,
      spa: 0,
      favor: NO_FAVORS,
      sky: NO_SKY,
    });
  });

  it('v27 저장의 친해진 동물은 한 마리씩 되고, 자란 만큼·방향·데리고 다니던 것이 남는다(M8-08e)', () => {
    const v27 = structuredClone(fixtureOf(27).raw);
    (v27.state as { pets: unknown }).pets = {
      friends: {
        'pet.otter': { bond: 3, exp: 700 },
        'pet.puppy': { bond: 2, exp: 0 },
        'pet.cat': { bond: 1, exp: 0 },
      },
      with: 'pet.puppy',
      yard: 2,
      ways: { 'pet.otter': { id: 'way.busy', rank: 2 } },
    };
    const read = readSaveText(JSON.stringify(v27), data);
    if (!read.ok) throw new Error(JSON.stringify(read));
    const { pets } = read.file.state;
    expect(pets.owned).toMatchObject([
      { no: 1, kind: 'pet.otter', attr: 'water', exp: 258, way: { id: 'way.busy', rank: 2 } },
      { no: 2, kind: 'pet.puppy', attr: 'light', exp: 0, way: null },
    ]);
    // 데리고 다니던 펫이 앞이고, 빈자리는 쉬던 펫이 채운다(M8-10e)
    expect(pets.with).toEqual([2, 1]);
    expect(pets.nextNo).toBe(3);
    expect(pets.yard).toBe(2);
    // 덜 친해진 동물은 준 먹이만 남아 이어서 친해진다
    expect(pets.gifts['pet.cat']).toBe(1);
  });

  it('v19 저장은 들어준 부탁만큼 호감이 쌓여 있다(M8-07e)', () => {
    const v19 = structuredClone(fixtureOf(19).raw);
    (v19.state as { neighbors: unknown }).neighbors = {
      'neighbor.dallae': { step: 3, heard: 3, day: 9 },
    };
    const up = migrateState(v19.state, 19) as GameState;
    expect(up.neighbors['neighbor.dallae']).toEqual({
      step: 3,
      heard: 3,
      day: 9,
      bond: 3 * data.neighbors.bond.favor,
      told: 0,
      shown: [],
    });
    expect(up.stats['favors.neighbor.dallae']).toBe(3);
    expect(up.shelf).toEqual([]);
    expect(up.today.nightBoat).toBe(false);
  });

  it('v21 저장의 뒷산 산길은 가 본 만큼 필드로 옮겨진다(M8-08a)', () => {
    const at = (best: number, wins: number) => {
      const old = structuredClone(fixtureOf(21).raw).state as unknown as {
        explore: object;
        jobs: { active: unknown };
      };
      old.explore = { 'trail.backhill': { trips: 3, best, dry: 1, wins, tired: 0 } };
      old.jobs.active = { jobId: 'job.explore', zoneId: 'trail.backhill', day: 5, hour: 9 };
      return migrateState(old, 21) as GameState;
    };
    expect(Object.keys(at(0, 0).fields.days)).toEqual([]);
    expect(Object.keys(at(2, 0).fields.days)).toEqual(['field.bamboo', 'field.flatrock']);
    expect(at(2, 0).fields.doors).toEqual({});
    expect(at(3, 1).fields).toMatchObject({ out: null, doors: { 'door.boar': 0 } });
    // 이긴 기록은 그대로, 하던 판은 없던 일로
    expect(at(3, 1).explore['trail.backhill']!.wins).toBe(1);
    expect(at(3, 1).jobs.active).toBeNull();
    for (const s of [at(0, 0), at(3, 1)]) expect(s.clock.minute).toBe(0);
  });

  it('v44의 저장은 펫이 재주·이름·빛깔 없이 그대로 올라온다(M9-04)', () => {
    const old = structuredClone(fixtureOf(44).raw.state) as unknown as GameState;
    const pet = { no: 1, kind: 'pet.goat', attr: 'earth', exp: 70, cap: 1, way: null } as const;
    const was = { ...pet, locked: true, day: 3, up: 0 };
    old.pets.owned = [was as unknown as GameState['pets']['owned'][number]];
    old.pets.with = [1];
    const { pets } = migrateState(old, 44) as GameState;
    expect(pets.owned).toEqual([{ ...freshPet(1, 'pet.goat', 'earth', 3), ...was }]);
    expect(pets).toMatchObject({ with: [1], gear: [], nest: null, showed: 0, spa: 0 });
  });

  it('v45의 저장은 아직 큰 부탁을 하지 않은 채로 올라온다(M9-05)', () => {
    expect(fixtureOf(45).state.pets.favor).toEqual(NO_FAVORS);
    expect(fixtureOf(45).state.pets.sky).toEqual(NO_SKY);
  });

  it('v43의 저장은 아무와도 씨름하지 않은 채로 올라온다(M9-03)', () => {
    expect(fixtureOf(43).state.inn).toEqual(NEW_INN);
  });

  it('v50 저장은 떠돌이 고수를 아직 못 만난 채 이어진다(M9-20c)', () => {
    expect(fixtureOf(50).state.wanderers).toEqual(NEW_WANDERERS);
  });

  it('v51 저장은 달 없는 밤을 아직 안 겪은 채 이어진다(M9-20c)', () => {
    expect(fixtureOf(51).state.watch).toEqual(NEW_WATCH);
  });

  it('v52 저장은 명장 시험을 아직 안 본 채 이어진다(M9-20d)', () => {
    expect(fixtureOf(52).state.exams).toEqual(NEW_EXAMS);
  });

  it('v53 저장은 처음 받은 그림패 묶음으로 이어진다(M9-20d)', () => {
    expect(fixtureOf(53).state.cards).toEqual(NEW_CARDS);
    expect(fixtureOf(55).state.tavern).toEqual(NEW_TAVERN);
    expect(fixtureOf(56).state.feud).toEqual(NEW_FEUD);
    expect(fixtureOf(57).state.grove).toEqual(NEW_GROVE);
    expect(fixtureOf(58).state.trade).toEqual(NEW_TRADE);
    const { crew } = fixtureOf(58).state.workers;
    expect(new Set(crew.map((w) => w.who)).size).toBe(crew.length);
  });

  it('v54 저장은 까다로운 손님을 아직 못 만난 채 이어진다(M9-30a)', () => {
    expect(fixtureOf(54).state.guests).toEqual(NEW_GUESTS);
  });

  it('v41의 저장은 빈 방과 빈 장날 기록으로 올라온다(M8-04)', () => {
    expect(fixtureOf(41).state.fair).toEqual(NEW_FAIR);
  });

  it('v40에서 끝없는 굴에 들어가 있던 사람은 그 층에 그대로 있다(M8-11b)', () => {
    const old = structuredClone(fixtureOf(40).raw).state as unknown as {
      fields: { out: unknown };
    };
    old.fields.out = { at: 'field.gallery', abyss: { floor: 7, day: 3 } };
    const { fields } = migrateState(old, 40) as GameState;
    expect(fields.out!.abyss).toEqual({ floor: 7, day: 3, trial: null });
  });

  it('v22 저장의 안개골·바위굴은 필드로 옮겨지고, 필드에 나가 있던 사람은 그대로 서 있다(M8-08b)', () => {
    const trail = (best: number, wins: number) => ({ trips: 3, best, dry: 1, wins, tired: 0 });
    const at = (explore: object, zoneId: string | null, out: object | null = null) => {
      const old = structuredClone(fixtureOf(22).raw).state as unknown as {
        explore: object;
        jobs: { active: unknown };
        fields: { out: unknown };
      };
      old.explore = explore;
      old.jobs.active = zoneId && { jobId: 'job.explore', zoneId, day: 5, hour: 9 };
      old.fields.out = out;
      return migrateState(old, 22) as GameState;
    };
    expect(at({}, null).fields).toEqual({
      abyss: 0,
      wild: {},
      out: null,
      days: {},
      doors: {},
      traces: {},
      furies: {},
      bridges: [],
      secrets: {},
      bundles: [],
    });
    const some = at({ 'trail.foggy': trail(1, 0) }, 'trail.foggy');
    expect(Object.keys(some.fields.days)).toEqual(['field.mossbog']);
    expect(some.fields.doors).toEqual({});
    expect(some.jobs.active).toBeNull();
    const all = at({ 'trail.foggy': trail(4, 1), 'trail.grotto': trail(4, 2) }, 'trail.moonshade');
    expect(Object.keys(all.fields.days)).toEqual([
      'field.mossbog',
      'field.temple',
      'field.mudflat',
      'field.pools',
      'field.gallery',
    ]);
    expect(all.fields.doors).toEqual({ 'door.toad': 0, 'door.imugi': 0 });
    expect(all.explore['trail.grotto']!.wins).toBe(2);
    // 달그늘 숲에서 하던 판도 그 숲이 필드가 되며 접힌다(v25)
    expect(all.jobs.active).toBeNull();
    const out = at({}, null, { at: 'field.bamboo', won: { first: true } }).fields.out;
    expect(out).toMatchObject({ at: 'field.bamboo', won: { site: 'trail.backhill', first: true } });
  });

  it('v24 저장의 달그늘 숲은 가 본 만큼 필드가 채워지고, 다른 판은 남는다(M8-08c)', () => {
    const at = (best: number, wins: number, jobId: string) => {
      const old = structuredClone(fixtureOf(24).raw).state as unknown as {
        explore: Record<string, object>;
        jobs: { active: unknown };
      };
      old.explore['trail.moonshade'] = { trips: 1, best, dry: 0, wins, tired: 0 };
      old.jobs.active = { jobId, zoneId: 'x', day: 5, hour: 9 };
      return migrateState(old, 24) as GameState;
    };
    const isle = (s: GameState) =>
      ['field.deerpass', 'field.well', 'field.cliff'].filter((id) => s.fields.days[id]);
    const some = at(1, 0, 'job.fishing');
    expect(isle(some)).toEqual(['field.deerpass']);
    expect(some.fields.doors).not.toHaveProperty('door.tiger');
    expect(some.jobs.active).not.toBeNull();
    const all = at(4, 1, 'job.explore');
    expect(isle(all)).toHaveLength(3);
    expect(all.fields.doors['door.tiger']).toBe(0);
    expect(all.jobs.active).toBeNull();
  });

  it('v20 저장은 이미 오른 이름의 단만큼 실마리를 안다(M8-07f)', () => {
    const v20 = structuredClone(fixtureOf(20).raw);
    (v20.state as { fame: { points: object } }).fame.points = {
      'fame.fisher': 30,
      'fame.miner': 60,
      'fame.farmer': 100,
    };
    const up = migrateState(v20.state, 20) as GameState;
    expect(up.legends).toEqual({
      clues: {
        'legend.moon_bream': [0],
        'legend.old_ferryman': [0],
        'legend.dragon_pearl': [0],
        'legend.night_sky': [0, 1],
        'legend.rainbow_melon': [0, 1, 2, 3],
      },
      misses: {},
      last: {},
    });
    expect(up.farm.graftMisses).toBe(0);
    expect(up.today.graft).toBe(false);
  });

  it('v13 저장은 오늘의 일 없이 이어지고, 자고 나면 생긴다', () => {
    const { raw, state } = fixtureOf(13);
    expect((raw.state as { happening?: unknown }).happening).toBeUndefined();
    expect(state.happening).toMatchObject({ id: null, done: [], recent: [] });
    expect(state.neighbors).toEqual({});
    expect(state.gear.trait).toEqual({});
  });

  it('v35 저장은 레벨로 열린 자리를 마당에서 쉬던 좋은 펫으로 채운다(M8-10e)', () => {
    const at = (level: number, posts: Record<string, number[]> = {}) => {
      const old = structuredClone(fixtureOf(35).raw.state) as unknown as {
        self: { xp: number };
        pets: Record<string, unknown>;
      };
      old.self.xp = xpForLevel(data, level);
      const kinds = ['pet.puppy', 'pet.goat', 'pet.magpie', 'pet.mole', 'pet.crow', 'pet.magpie'];
      old.pets.owned = kinds.map((kind, i) => ({
        no: i + 1,
        kind,
        attr: 'wind',
        exp: i,
        cap: 0,
        way: null,
        locked: false,
        day: 1,
        up: 0,
      }));
      old.pets.nextNo = 7;
      old.pets.with = [1, 2];
      old.pets.posts = posts;
      return (migrateState(old, 35) as GameState).pets;
    };
    expect(at(1).with).toEqual([1, 2]);
    expect(at(1).extra).toEqual({});
    // 등급이 높은 차례, 같은 종류는 더 자란 하나만
    expect(at(20).with).toEqual([1, 2, 5, 4]);
    expect(at(99).with).toEqual([1, 2, 5, 4, 6]);
    expect(at(99, { 'post.fishery': [5] }).with).toEqual([1, 2, 4, 6]);
  });

  it('v73 저장의 펫은 성한 몸으로, 키운 강아지는 레벨이 넘은 모습으로 이어진다(M9-73·75)', () => {
    const old = structuredClone(fixtureOf(73).raw).state as unknown as {
      pets: { owned: object[] };
    };
    const base = {
      attr: 'wind', cap: 0, way: null, locked: false, day: 1, up: 0, name: null, coats: [],
      coat: null, bond: 0, skills: { known: [], on: [], hearts: {}, goal: null }, kin: null,
    }; // prettier-ignore
    old.pets.owned = [
      { ...base, no: 1, kind: 'pet.puppy', exp: 339 },
      { ...base, no: 2, kind: 'pet.puppy', exp: 340 },
      { ...base, no: 3, kind: 'pet.puppy', exp: 990 },
      { ...base, no: 4, kind: 'pet.goat', exp: 990 },
    ];
    const { owned } = (migrateState(old as never, 73) as GameState).pets;
    expect(owned.map((p) => p.form)).toEqual([0, 1, 2, 0]);
    expect(owned.every((p) => p.hp === 1 && p.branch === null && p.deeds.length === 0)).toBe(true);
  });

  it('보관한 모든 버전의 fixture 저장을 최신 버전으로 불러올 수 있다', () => {
    const entries = Object.entries(fixtures);
    expect(entries.length).toBeGreaterThanOrEqual(1);
    for (const [path, text] of entries) {
      const result = readSaveText(text, data);
      expect(result.ok, `${path}: ${JSON.stringify(result)}`).toBe(true);
      if (result.ok) {
        expect(result.file.saveVersion).toBe(SAVE_VERSION);
        expect(result.file.state.meta.saveVersion).toBe(SAVE_VERSION);
        // 불러온 저장으로 계속 플레이할 수 있다
        const next = reduce(result.file.state, { type: 'day/sleep' }, data);
        expect(next.events[0]?.type).toBe('day/settled');
      }
    }
  });
});
