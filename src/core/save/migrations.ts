/**
 * 저장 마이그레이션. `MIGRATIONS[n]`은 저장 버전 n의 상태를 n+1로 바꾼다.
 * GameState 구조를 바꿀 때마다: SAVE_VERSION을 올리고, 여기에 변환을 추가하고,
 * 이전 버전 fixture(`tests/fixtures/saves/v<n>.json`)를 남겨 테스트가 최신까지 올라오는지 확인한다.
 */
import { SAVE_VERSION } from '../state';

export type Migration = (state: Record<string, unknown>) => Record<string, unknown>;

/** v17까지의 기록으로 셈한 경험치(그때의 규칙: 판 13, 빠른 작업 4, 의뢰 25, 싸움 6, 우두머리 70, 처음 30) */
function pastXp(s: Record<string, unknown>): number {
  const stats = s.stats as Record<string, number>;
  const sum = (prefix: string) =>
    Object.entries(stats).reduce((n, [k, v]) => n + (k.startsWith(prefix) ? v : 0), 0);
  const items = new Set(
    Object.keys(stats).flatMap(
      (k) => /^(?:caught|mined|harvested|crafted|looted|gathered|found)\.(.+)$/.exec(k)?.[1] ?? [],
    ),
  );
  const wins = Object.values(s.explore as Record<string, { wins: number }>).reduce(
    (n, t) => n + t.wins,
    0,
  );
  const dishes = Object.keys((s.kitchen as { known: object }).known).length;
  const total =
    sum('rounds.') * 13 +
    sum('quick.') * 4 +
    (stats['quests.completed'] ?? 0) * 25 +
    (stats['explore.fights'] ?? 0) * 6 +
    wins * 64 +
    (items.size + dishes) * 30;
  return Math.max(0, Math.round(total));
}

export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // 1 → 2 (M2-07 정기예금): bank에 정기예금 계좌 목록과 다음 계좌 번호
  1: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 2 },
    bank: { ...(s.bank as object), terms: [], nextTermId: 1 },
    lastReport:
      s.lastReport && typeof s.lastReport === 'object'
        ? { ...(s.lastReport as object), termsMatured: [] }
        : s.lastReport,
  }),
  // 2 → 3 (M2-08 의뢰 게시판): 맡은 의뢰 목록, 정산 리포트의 실패한 의뢰
  2: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 3 },
    quests: { active: [], taken: [], nextId: 1 },
    lastReport:
      s.lastReport && typeof s.lastReport === 'object'
        ? { ...(s.lastReport as object), questsFailed: [] }
        : s.lastReport,
  }),
  // 3 → 4 (M2-09 숙련도·빠른 작업): 자리별 최근 판 기록
  3: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 4 },
    jobs: { ...(s.jobs as object), recent: {} },
  }),
  // 4 → 5 (M3-02 농사): 밭, 정산 리포트의 시든 작물
  4: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 5 },
    farm: { plantings: [], nextId: 1 },
    lastReport:
      s.lastReport && typeof s.lastReport === 'object'
        ? { ...(s.lastReport as object), cropsWithered: [] }
        : s.lastReport,
  }),
  // 5 → 6 (M3-06 가게): 가게, 정산 리포트의 가게 판매
  5: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 6 },
    shop: { spotId: null, slots: [], clerk: false },
    lastReport:
      s.lastReport && typeof s.lastReport === 'object'
        ? { ...(s.lastReport as object), shop: null }
        : s.lastReport,
  }),
  // 6 → 7 (M3-08 대출): 대출 없음, 신용은 처음 단계(보통 = 1), 정산 리포트의 대출 이자·연체
  6: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 7 },
    bank: { ...(s.bank as object), loan: null, credit: 1 },
    lastReport:
      s.lastReport && typeof s.lastReport === 'object'
        ? { ...(s.lastReport as object), loanInterest: 0, loanOverdue: false }
        : s.lastReport,
  }),
  // 7 → 8 (M4-01 지역): 다른 지역 창고와 마지막 방문 시세
  7: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 8 },
    depots: {},
    visits: {},
  }),
  // 8 → 9 (M4-04·M4-05 일꾼과 자원량)
  8: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 9 },
    workers: { crew: [], nextId: 1, recipes: {} },
    resources: {},
    lastReport:
      s.lastReport && typeof s.lastReport === 'object'
        ? { ...(s.lastReport as object), workers: null }
        : s.lastReport,
  }),
  // 9 → 10 (M5-03·M5-04 장비와 탐험): 강화·탐험 기록. '번 돈'은 그때까지의 수입 기록을 더해 채운다
  9: (s) => {
    const stats = (s.stats ?? {}) as Record<string, number>;
    const earned = Object.entries(stats).reduce(
      (n, [k, v]) => n + (/^(earned|income)\./.test(k) ? v : 0),
      0,
    );
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 10 },
      gear: { plus: {}, quality: {} },
      explore: {},
      stats: earned > 0 ? { ...stats, 'money.earned': earned } : stats,
    };
  },
  // v10 → v11 (M5-05): 동료
  10: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 11 },
    pets: { friends: {}, with: null, yard: 0 },
  }),
  // v11 → v12 (M6-01): 설비와 마을 사업, 정산 리포트의 설비 몫
  11: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 12 },
    works: { assets: {}, projects: {} },
    lastReport: s.lastReport ? { ...(s.lastReport as object), works: null } : null,
  }),
  // v12 → v13 (M6-07): 질수록 우두머리가 지친다. 지난 저장은 지치지 않은 상태에서 시작한다
  12: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 13 },
    explore: Object.fromEntries(
      Object.entries((s.explore ?? {}) as Record<string, object>).map(([id, r]) => [
        id,
        { ...r, tired: 0 },
      ]),
    ),
  }),
  // v13 → v14 (M8-01): 오늘의 일(다음 날 아침부터 생긴다), 이웃, 무기에 새긴 버릇
  13: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 14 },
    happening: { id: null, gift: 0, rank: 1, done: [], recent: [] },
    neighbors: {},
    gear: { ...(s.gear as object), trait: {} },
  }),
  14: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 15 },
    today: { ...(s.today as object), jobs: {} },
  }),
  /** v15 → v16 (M8-02b·c): 요리, 동료가 자란 방향 */
  15: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 16 },
    kitchen: { known: {}, meal: null },
    pets: { ...(s.pets as object), ways: {} },
  }),
  /** v16 → v17 (M8-07a): 에픽을 못 만난 판 수, 심은 칸의 반짝이는 싹 */
  16: (s) => {
    const farm = s.farm as { plantings: object[] };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 17 },
      finds: {},
      farm: { ...farm, plantings: farm.plantings.map((p) => ({ ...p, find: null })) },
    };
  },
  /** v17 → v18 (M8-07b): 내 레벨과 스탯. 지금까지 한 일을 세어 그만큼 경험치를 준다 */
  17: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 18 },
    self: {
      xp: pastXp(s),
      points: { might: 0, body: 0, nimble: 0, craft: 0, eye: 0 },
      auto: false,
    },
  }),
  /** v18 → v19 (M8-07d): 분야 명성, 받아 둔 씨. 이름은 이제부터 알려진다 */
  18: (s) => {
    const farm = s.farm as { plantings: object[] };
    const quests = s.quests as { active: object[] };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 19 },
      quests: { ...quests, active: quests.active.map((q) => ({ ...q, minTier: 0 })) },
      fame: { points: {}, seen: {} },
      farm: { ...farm, strains: {}, plantings: farm.plantings.map((p) => ({ ...p, strain: 0 })) },
      today: { ...(s.today as object), fame: {} },
    };
  },
  /** v19 → v20 (M8-07e): 이웃의 호감, 집 전시대, 밤배. 들어준 부탁만큼 호감을 준다 */
  19: (s) => {
    const met = s.neighbors as Record<string, { step: number; heard: number; day: number }>;
    const stats = { ...(s.stats as Record<string, number>) };
    for (const [id, r] of Object.entries(met)) if (r.step > 0) stats[`favors.${id}`] = r.step;
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 20 },
      neighbors: Object.fromEntries(
        Object.entries(met).map(([id, r]) => [id, { ...r, bond: 3 * r.step, told: 0, shown: [] }]),
      ),
      shelf: [],
      stats,
      today: { ...(s.today as object), nightBoat: false },
    };
  },
  /**
   * v20 → v21 (M8-07f): 전설의 실마리, 접붙이기. 이미 2단·3단에 오른 분야는 그만큼, 4단이면 모두 준다.
   * 그때의 단(25·55·100점)과 분야의 전설을 적어 둔다(데이터가 바뀌어도 이 변환은 그대로다)
   */
  20: (s) => {
    const { points } = s.fame as { points: Record<string, number> };
    const fields: Record<string, string[]> = {
      'fame.fisher': ['legend.moon_bream', 'legend.old_ferryman', 'legend.dragon_pearl'],
      'fame.miner': ['legend.night_sky'],
      'fame.farmer': ['legend.rainbow_melon'],
    };
    const clues = Object.entries(fields).flatMap(([field, ids]) => {
      const have = points[field] ?? 0;
      const known = have >= 100 ? [0, 1, 2, 3] : have >= 55 ? [0, 1] : have >= 25 ? [0] : [];
      return known.length > 0 ? ids.map((id) => [id, known] as const) : [];
    });
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 21 },
      legends: { clues: Object.fromEntries(clues), misses: {} },
      farm: { ...(s.farm as object), graftMisses: 0 },
      today: { ...(s.today as object), graft: false },
    };
  },
  // M8-08a: 뒷산이 걸어 다니는 필드가 되었다. 가 본 갈림길만큼 필드를 가 본 것으로 치고(내용은 새날에 다시 정해진다),
  // 우두머리 앞까지 갔거나 이겼으면 그 문의 불을 켠다
  21: (s) => {
    const trails = s.explore as Record<string, { best: number; wins: number }>;
    const { best = 0, wins = 0 } = trails['trail.backhill'] ?? {};
    const { active } = s.jobs as { active: { zoneId: string } | null };
    const seen = [
      ...(best >= 1 || wins > 0 ? ['field.bamboo'] : []),
      ...(best >= 2 ? ['field.flatrock'] : []),
    ];
    const day = { day: 1, foes: [], nodes: [], rested: true, fed: true };
    const { day: today } = s.clock as { day: number };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 22 },
      clock: { ...(s.clock as object), minute: 0 },
      fields: {
        out: null,
        days: Object.fromEntries(seen.map((id) => [id, { ...day, day: Math.max(1, today - 1) }])),
        doors: best >= 3 || wins > 0 ? { 'door.boar': 0 } : {},
      },
      // 하던 산길 판은 없던 일로 한다(시간을 쓰지 않았다)
      jobs: {
        ...(s.jobs as object),
        active: active?.zoneId === 'trail.backhill' ? null : active,
      },
    };
  },
  // M8-08b: 안개골과 바위굴도 필드가 되었다. 옮기는 방법은 뒷산과 같다. 나들이는 이긴 우두머리의 산길을 함께 적는다
  22: (s) => {
    const trails = s.explore as Record<string, { best: number; wins: number }>;
    const { active } = s.jobs as { active: { zoneId: string } | null };
    const { day: today } = s.clock as { day: number };
    const fields = s.fields as {
      out: { won: { first: boolean } | null } | null;
      days: Record<string, unknown>;
      doors: Record<string, number>;
    };
    const day = {
      day: Math.max(1, today - 1),
      foes: [],
      nodes: [],
      rested: true,
      fed: true,
    };
    const seen = (site: string, stages: number) => {
      const { best = 0, wins = 0 } = trails[site] ?? {};
      return wins > 0 || best >= stages;
    };
    const known = [
      ...(seen('trail.foggy', 1) ? ['field.mossbog'] : []),
      ...(seen('trail.foggy', 3) ? ['field.temple'] : []),
      ...(seen('trail.grotto', 1) ? ['field.mudflat', 'field.pools'] : []),
      ...(seen('trail.grotto', 3) ? ['field.gallery'] : []),
    ];
    const { out } = fields;
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 23 },
      fields: {
        out: out && { ...out, won: out.won && { site: 'trail.backhill', ...out.won } },
        days: { ...fields.days, ...Object.fromEntries(known.map((id) => [id, { ...day }])) },
        doors: {
          ...fields.doors,
          ...(seen('trail.foggy', 4) && { 'door.toad': 0 }),
          ...(seen('trail.grotto', 4) && { 'door.imugi': 0 }),
        },
      },
      jobs: {
        ...(s.jobs as object),
        active: ['trail.foggy', 'trail.grotto'].includes(active?.zoneId ?? '') ? null : active,
      },
    };
  },
  // v23 → v24: 짐을 지고 걷는 장삿길(M8-08b ②)
  23: (s) => {
    const fields = s.fields as { out: object | null };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 24 },
      fields: { ...fields, out: fields.out && { ...fields.out, load: [] }, bridges: [] },
    };
  },
  // v24 → v25: 달그늘 숲이 필드가 됨(M8-08c). 가 본 만큼 지도가 채워지고, 하던 산길 판은 접는다
  24: (s) => {
    const today = (s.clock as { day: number }).day;
    const { best = 0, wins = 0 } =
      (s.explore as Record<string, { best?: number; wins?: number }>)['trail.moonshade'] ?? {};
    const fields = s.fields as { days: object; doors: object };
    const jobs = s.jobs as { active: { jobId?: string } | null };
    const seen = (stages: number) => wins > 0 || best >= stages;
    const day = {
      day: Math.max(1, today - 1),
      foes: [],
      nodes: [],
      rested: true,
      fed: true,
    };
    const known = [
      ...(seen(1) ? ['field.deerpass'] : []),
      ...(seen(2) ? ['field.well'] : []),
      ...(seen(3) ? ['field.cliff'] : []),
    ];
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 25 },
      fields: {
        ...fields,
        days: { ...fields.days, ...Object.fromEntries(known.map((id) => [id, { ...day }])) },
        doors: { ...fields.doors, ...(seen(4) && { 'door.tiger': 0 }) },
      },
      jobs: { ...jobs, active: jobs.active?.jobId === 'job.explore' ? null : jobs.active },
    };
  },
  // v25 → v26: 필드의 숨은 곳(M8-08c ②). 아직 아무 데도 못 봤다
  25: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 26 },
    fields: { ...(s.fields as object), secrets: {} },
  }),
  // v26 → v27: 숲의 노가다 자리에서 얻은 것(M8-08c ③)
  26: (s) => {
    const fields = s.fields as { out: object | null };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 27 },
      fields: { ...fields, out: fields.out && { ...fields.out, haul: [] } },
    };
  },
  // v27 → v28: 펫을 마리마다(M8-08e). 친해진 동물이 한 마리씩 되고, 덜 친해진 것은 먹이 횟수만 남는다
  27: (s) => {
    const old = s.pets as {
      friends: Record<string, { bond: number; exp: number }>;
      with: string | null;
      yard: number;
      ways: Record<string, { id: string; rank: number }>;
    };
    // 그때의 여섯: [친해지는 데 든 먹이, 속성]
    const six: Record<string, [number, string]> = {
      'pet.puppy': [2, 'light'],
      'pet.otter': [3, 'water'],
      'pet.magpie': [3, 'wind'],
      'pet.badger': [3, 'earth'],
      'pet.goat': [3, 'earth'],
      'pet.cat': [3, 'wind'],
    };
    // 다섯 단계(먹은 밥값)를 열 레벨(경험치)로: 1·2·3·4·5단계가 1·3·5·7·10레벨. 돕는 정도는 줄지 않는다
    const fed = [0, 300, 1000, 2400, 5000];
    const xp = [0, 150, 340, 570, 990];
    const levelUp = (exp: number) => {
      const i = fed.filter((n) => exp >= n).length - 1;
      if (i >= 4) return 990;
      return (
        xp[i]! + Math.floor(((exp - fed[i]!) / (fed[i + 1]! - fed[i]!)) * (xp[i + 1]! - xp[i]!))
      );
    };
    const owned = Object.entries(old.friends)
      .filter(([kind, f]) => f.bond >= (six[kind]?.[0] ?? Infinity))
      .map(([kind, f], i) => ({
        no: i + 1,
        kind,
        attr: six[kind]![1],
        exp: levelUp(f.exp),
        cap: 0,
        way: old.ways[kind] ?? null,
        locked: true,
        day: 0,
      }));
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 28 },
      pets: {
        owned,
        nextNo: owned.length + 1,
        gifts: Object.fromEntries(Object.entries(old.friends).map(([k, f]) => [k, f.bond])),
        misses: {},
        with: owned.filter((p) => p.kind === old.with).map((p) => p.no),
        yard: old.yard,
      },
    };
  },
  // v29 (M8-08f): 펫을 보내고 남는 정수
  28: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 29 },
    pets: { ...(s.pets as object), essence: {} },
  }),
  // v30 (M8-08f): 펫 일터
  29: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 30 },
    pets: { ...(s.pets as object), posts: {}, orders: {}, tip: null },
    lastReport: s.lastReport ? { ...(s.lastReport as object), pets: null } : null,
  }),
  // v31 (M8-09a): 장비 내구도와 잘 든 날. 가진 장비는 새것으로 시작한다
  30: (s) => {
    const fields = s.fields as { out: object | null };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 31 },
      gear: { ...(s.gear as object), wear: {}, keen: {} },
      fields: { ...fields, out: fields.out && { ...fields.out, wear: {} } },
    };
  },
  // v32 (M8-09b): 박은 보석
  31: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 32 },
    gear: { ...(s.gear as object), gems: {} },
  }),
  // v33 (M8-09b): 입힌 쇠와 오늘 새긴 이름
  32: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 33 },
    gear: { ...(s.gear as object), alloy: {} },
    today: { ...(s.today as object), named: false },
  }),
  // v34 (M8-10a): 하루에 두 그릇
  33: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 34 },
    kitchen: { ...(s.kitchen as object), second: null },
  }),
  // v35 (M8-10b): 펫이 승급한 횟수
  34: (s) => {
    const pets = s.pets as { owned: object[] };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 35 },
      pets: { ...pets, owned: pets.owned.map((p) => ({ ...p, up: 0 })) },
    };
  },
  // 효과가 듣는 펫의 자리(M8-10e): 예전에는 마당의 모두가 도왔으니, 열린 자리를 좋은 펫으로 채워 준다
  35: (s) => {
    const pets = s.pets as {
      owned: { no: number; kind: string; exp: number; up: number }[];
      with: number[];
      posts: Record<string, number[]>;
    };
    const { xp } = s.self as { xp: number };
    const slots = [1, 1, 12, 20, 30, 40, 55, 70, 85, 100].filter(
      (level) => 60 * (level - 1) + 5 * (level - 1) * level <= xp,
    ).length;
    const epic = ['pet.ember_fox', 'pet.gold_toad', 'pet.seal_pup', 'pet.crow'];
    const rare = ['pet.mole', 'pet.bee', 'pet.cormorant', 'pet.pony'];
    const rank = ({ kind, up }: { kind: string; up: number }) =>
      (epic.includes(kind) ? 2 : rare.includes(kind) ? 1 : 0) + up;
    const busy = [...pets.with, ...Object.values(pets.posts).flat()];
    const seen = new Set(pets.owned.filter((p) => pets.with.includes(p.no)).map((p) => p.kind));
    const more = pets.owned
      .filter((p) => !busy.includes(p.no))
      .sort((a, b) => rank(b) - rank(a) || b.exp - a.exp || a.no - b.no)
      .filter((p) => !seen.has(p.kind) && seen.add(p.kind))
      .map((p) => p.no);
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 36 },
      pets: { ...pets, with: [...pets.with, ...more].slice(0, slots), extra: {} },
    };
  },
  // v36 → v37: 큰 사냥의 흔적(M8-06a)
  36: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 37 },
    fields: { ...(s.fields as object), traces: {} },
  }),
  // v37 → v38: 깨어난 전설 장비와, 초전설을 마지막으로 만난 날(M8-06d)
  37: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 38 },
    gear: { ...(s.gear as object), awake: [], awakeMiss: {} },
    legends: { ...(s.legends as object), last: {} },
  }),
  // v38 → v39: 용이 부른 하늘(M8-06e)
  38: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 39, called: null },
  }),
  // v39 → v40: 끝없는 굴(M8-11a)
  39: (s) => {
    const fields = s.fields as { out: object | null };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 40 },
      fields: { ...fields, out: fields.out && { ...fields.out, abyss: null }, abyss: 0 },
    };
  },
  // v40 → v41: 다섯 문 이어 달리기(M8-11b)
  40: (s) => {
    const fields = s.fields as { out: { abyss: object | null } | null };
    const { out } = fields;
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 41 },
      fields: {
        ...fields,
        out: out && { ...out, abyss: out.abyss && { ...out.abyss, trial: null } },
      },
    };
  },
  // v41 → v42: 큰 장날과 집 꾸미기(M8-04)
  41: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 42 },
    fair: {
      day: 0,
      tries: 0,
      at: null,
      won: [],
      wins: {},
      own: [],
      room: Array.from({ length: 9 }, () => null),
    },
  }),
  // v42 → v43: 갖고 싶은 것 하나 꽂기(M9-02)
  42: (s) => ({ ...s, meta: { ...(s.meta as object), saveVersion: 43 }, pin: null }),
  // v43 → v44: 주막 씨름판(M9-03)
  43: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 44 },
    inn: { bouts: 0, at: null, wins: {}, losses: {} },
  }),
  // v44 → v45: 펫의 재주·장비·이름·빛깔·새끼·온천(M9-04)
  44: (s) => {
    const pets = s.pets as { owned: object[] };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 45 },
      pets: {
        ...pets,
        owned: pets.owned.map((p) => ({
          ...p,
          name: null,
          coats: [],
          coat: null,
          bond: 0,
          skills: { known: [], on: [], hearts: {}, goal: null },
          kin: null,
        })),
        gear: [],
        nest: null,
        showed: 0,
        spa: 0,
      },
    };
  },
  // v45 → v46: 펫의 큰 부탁과 하늘 날기(M9-05)
  45: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 46 },
    pets: {
      ...(s.pets as object),
      favor: { day: 0, done: [], flights: 0, door: null },
      sky: { day: 0, got: [], seen: [] },
    },
  }),
  // v46 → v47: 펫 겨루기(M9-06)
  46: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 47 },
    ring: { bouts: 0, at: null, team: [], wins: {}, losses: {} },
  }),
  // v47 → v48: 내 요리, 두드린 모양, 물의 주인(M9-20a)
  47: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 48 },
    kitchen: { ...(s.kitchen as object), own: [], tasted: [] },
    gear: { ...(s.gear as object), shape: {} },
    lords: { tried: {}, known: {}, best: {}, wins: {}, at: null },
  }),
  // v48 → v49: 무기의 갈래와 합친 전설, 일옷(M9-20b)
  48: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 49 },
    gear: { ...(s.gear as object), path: {}, skill: {}, fused: {} },
    outfit: { owned: [], worn: {}, auto: true },
  }),
  // v49 → v50: 성난 보스를 이긴 횟수(M9-20c)
  49: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 50 },
    fields: { ...(s.fields as object), furies: {} },
  }),
  // v50 → v51: 떠돌이 고수(M9-20c)
  50: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 51 },
    wanderers: { bouts: 0, at: null, beaten: null, wins: {}, losses: {}, seen: {} },
  }),
  // v51 → v52: 달 없는 밤(M9-20c)
  51: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 52 },
    watch: {
      tries: 0,
      wins: 0,
      won: null,
      given: { night: 0, times: 0 },
      at: null,
      team: { neighbors: [], pets: [] },
    },
  }),
  // v52 → v53: 명장 시험(M9-20d)
  52: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 53 },
    exams: { tries: 0, at: null, passed: [], doubled: 0 },
  }),
  // v53 → v54: 그림패(M9-20d)
  53: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 54 },
    cards: { bouts: 0, at: null, wins: {}, losses: {}, deck: null },
  }),
  // v54 → v55: 내 가게의 까다로운 손님(M9-30a)
  54: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 55 },
    guests: { day: 0, met: [], notes: {} },
  }),
  // v55 → v56: 저녁 주막(M9-30b)
  55: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 56 },
    tavern: { at: 0, done: 0, notes: {} },
  }),
  // v56 → v57: 넉살과 장사 겨루기, 경매(M9-30c·d)
  56: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 57 },
    feud: {
      season: 0,
      at: 0,
      done: 0,
      wins: 0,
      losses: 0,
      won: {},
      auction: { at: 0, done: 0, lots: [], best: 0 },
    },
  }),
  // v57 → v58: 뒤뜰(M9-30e)
  57: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 58 },
    grove: { trees: [], animals: [], nextId: 1, hives: [] },
  }),
  // v58 → v59: 일꾼의 이름(M9-30f). 이미 일하던 이들도 차례로 이름을 얻는다
  58: (s) => {
    const workers = s.workers as { crew: Record<string, unknown>[] };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 59 },
      workers: {
        ...workers,
        crew: workers.crew.map((w, i) => ({
          ...w,
          // 사람마다 다르게: 24명을 5칸씩 건너뛰면 겹치지 않는다
          who: `crew.p${String(((i * 5) % 24) + 1).padStart(2, '0')}`,
          heard: 0,
        })),
      },
      // 큰장 자리·이웃 밑천·내 상단(M9-30f)
      trade: {
        stalls: [null, null, null, null, null, null, null, null],
        found: [],
        stars: 0,
        backed: {},
        branches: {},
        runs: {},
      },
    };
  },
  // v59 → v60: 며칠 이어지는 사건(M9-30h). 다음 날 아침부터 하나씩 생긴다
  59: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 60 },
    affair: { id: null, step: '', day: 0, ended: {} },
  }),
  // v60 → v61: 떠내려온 쪽지와 도깨비 야시장(M9-30i)
  60: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 61 },
    note: { id: null, held: false, day: 0, found: [] },
    night: { at: null, gone: 0, wins: 0 },
  }),
  // v61 → v62: 마을 사람과 나눈 말과 별명(M9-40d). 별명은 지금까지의 기록에서 곧바로 센다
  61: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 62 },
    talk: { name: null, got: [], said: {} },
  }),
  // v62 → v63: 걸어 다니는 우리 집(M9-40b). 아홉 자리에 놓았던 것은 비슷한 칸에 그대로 놓는다
  62: (s) => {
    const { room } = s.fair as { room: (string | null)[] };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 63 },
      home: {
        wide: 0,
        put: Object.fromEntries(
          room.flatMap((id, i) => (id && HOME_SPOTS[i] ? [[id, HOME_SPOTS[i]]] : [])),
        ),
      },
    };
  },
  // v63 → v64: 명절과 이웃 생일(M9-40c)
  63: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 64 },
    fete: { went: {}, ate: 0, greeted: {} },
  }),
  // v64 → v65: 그림일기와 큰 날씨(M9-50a). 이미 해낸 일은 기록에서 날짜 없이 보인다
  64: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 65 },
    diary: { pages: {}, ready: {} },
  }),
  // v65 → v66: 수상한 사건(M9-40f)
  65: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 66 },
    cases: { day: 0, done: {} },
  }),
  // v66 → v67: 고을 원님과 철마다 하나 고르기(M9-40h)
  66: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 67 },
    court: { day: 0, cases: {}, rules: {}, picks: {} },
  }),
  // v67 → v68: 내가 여는 잔치(M9-40g)
  67: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 68 },
    feast: { last: 0, came: [] },
  }),
  // v68 → v69: 철에만 열리는 길(M9-50b)
  68: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 69 },
    ways: { went: {} },
  }),
  // v69 → v70: 내 배로 바다(M9-60a)
  69: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 70 },
    sail: { found: [], won: [], fog: [], day: 0, cargo: 0 },
  }),
  // v70 → v71: 바닷속 용궁(M9-60b)
  70: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 71 },
    palace: { day: 0, lit: 0, helped: {} },
  }),
  // v71 → v72: 모래 고장(M9-60c)
  71: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 72 },
    sand: { day: 0, did: [], water: 0, dug: 0, stars: 0, best: 0, got: [] },
  }),
  // v72 → v73: 북쪽 얼음 고장(M9-60d)
  72: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 73 },
    frost: { day: 0, logs: 0, fish: {}, sled: 0, song: 0 },
  }),
  // v73 → v74: 펫이 저마다 싸우고 다친다(M9-73). 이미 키운 강아지는 레벨이 넘은 모습까지 이룬 것으로 치고, 갈래는 재료 없이 고른다(M9-75)
  73: (s) => {
    const pets = s.pets as { owned: { kind: string; exp: number }[] };
    // 그때의 경험치 표에서 레벨 5와 10
    const formOf = (p: { kind: string; exp: number }) =>
      p.kind === 'pet.puppy' ? [340, 990].filter((n) => p.exp >= n).length : 0;
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 74 },
      pets: {
        ...pets,
        owned: pets.owned.map((p) => ({
          ...p,
          hp: 1,
          form: formOf(p),
          branch: null,
          deeds: [],
        })),
      },
    };
  },
  // v74 → v75: 돌아다니는 숲의 주인(M9-98)
  74: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 75 },
    fields: { ...(s.fields as object), wild: {} },
  }),
  // v75 → v76: 마을 사람의 사건(M9-91). 하던 저장도 첫 사건부터 만난다
  75: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 76 },
    folk: { who: {}, tree: null },
  }),
  // v76 → v77: 두목을 이미 이겼다면 옷장에 넣되 저절로 입히지 않는다.
  76: (s) => {
    const { doors } = s.fields as { doors: Record<string, number> };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 77 },
      outfit: {
        ...(s.outfit as object),
        guise: null,
        guises: (doors['door.bandit_chief'] ?? 0) > 0 ? ['bandit'] : [],
      },
    };
  },
  // v77 → v78: 넋 무기(M9-105). 얻은 넋은 이긴 보스에서 알아내므로 빈 채로 둔다. 모아치기는 그대로다
  77: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 78 },
    gear: { ...(s.gear as object), souls: {}, soulOf: {} },
  }),
  // v78 → v79: 먹으면 바뀌는 몸(M9-107). 끓여 둔 그릇은 여느 몸 그대로다
  78: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 79 },
    kitchen: { ...(s.kitchen as object), brews: {}, body: null },
  }),
  // v79 → v80: 겪은 일의 기록과 할머니 장부(M9-111). 곶감 서리를 다녀온 날은 적어 둔다
  79: (s) => {
    const folk = s.folk as { who: Record<string, { step: number; day: number }> };
    const wall = folk.who['folk.dolsoe'];
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 80 },
      folk: {
        ...folk,
        tales: wall && wall.step > 0 ? { wall: { day: wall.day, won: true } } : {},
        pages: {},
      },
    };
  },
  // v80 → v81: 달래와 함께하는 저녁의 일(M9-76). 부탁 셋을 다 들어준 저장은 앞의 셋을 한 것으로 친다(START §5.2)
  80: (s) => {
    const past = (s.neighbors as Record<string, { step: number; day: number }>)['neighbor.dallae'];
    const day = Math.max(1, past?.day ?? 1);
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 81 },
      together: {
        done: past && past.step >= 3 ? { fire: day, salt: day, chair: day } : {},
        soup: 0,
        box: 0,
      },
    };
  },
  // v81 → v82: 쓰러진 자리에 남는 보따리(M9-76d)
  81: (s) => ({
    ...s,
    meta: { ...(s.meta as object), saveVersion: 82 },
    fields: { ...(s.fields as object), bundles: [] },
    together: { ...(s.together as object), carried: 0 },
  }),
  // v82 → v83: 빨래를 문 염소와 간판(M9-76f·g). 이미 자란 강아지가 있으면 어제까지 자란 것으로 친다
  82: (s) => {
    const { owned } = s.pets as { owned: { kind: string; form: number }[] };
    return {
      ...s,
      meta: { ...(s.meta as object), saveVersion: 83 },
      together: {
        ...(s.together as object),
        grown: owned.some((p) => p.kind === 'pet.puppy' && p.form > 0) ? 1 : 0,
        sign: 0,
      },
    };
  },
};

/** 창에서 고르던 아홉 자리(벽 넷, 바닥 다섯)가 옮겨 갈 [칸, 줄] */
const HOME_SPOTS = [
  [1, 0],
  [3, 0],
  [4, 0],
  [6, 0],
  [1, 4],
  [3, 3],
  [5, 3],
  [6, 4],
  [5, 5],
];

export class MigrationError extends Error {
  constructor(
    readonly code: 'newer-version' | 'missing-migration' | 'bad-version',
    message: string,
  ) {
    super(message);
    this.name = 'MigrationError';
  }
}

/** fromVersion의 상태를 최신 버전(SAVE_VERSION)까지 차례로 올린다 */
export function migrateState(
  state: unknown,
  fromVersion: number,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  latest: number = SAVE_VERSION,
): unknown {
  if (!Number.isInteger(fromVersion) || fromVersion < 1) {
    throw new MigrationError('bad-version', `잘못된 저장 버전: ${fromVersion}`);
  }
  if (fromVersion > latest) {
    throw new MigrationError(
      'newer-version',
      `더 새로운 버전(${fromVersion})의 저장입니다. 게임을 새로고침해 최신 버전으로 열어 주세요`,
    );
  }
  let current = state;
  for (let v = fromVersion; v < latest; v++) {
    const step = migrations[v];
    if (!step)
      throw new MigrationError('missing-migration', `버전 ${v} → ${v + 1} 변환이 없습니다`);
    if (typeof current !== 'object' || current === null) {
      throw new MigrationError('bad-version', '저장 상태가 객체가 아닙니다');
    }
    current = step(current as Record<string, unknown>);
  }
  return current;
}
