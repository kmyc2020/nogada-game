/**
 * 콘텐츠 데이터(JSON)의 zod 스키마.
 * 형식 검사만 한다. ID 참조·중복·순환 같은 파일 사이의 검사는 `validate.ts`가 한다.
 * 필드 설명은 `docs/DATA.md`.
 */
import { z } from 'zod';

/** 콘텐츠 ID: `분류.이름` — 영문 소문자·숫자·밑줄, 점으로 구분, 두 마디 이상. 예) `fish.black_rockfish` */
export const CONTENT_ID_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
/** 능력치 ID: 코어 규칙 이름이라 마디 안에서 camelCase를 허용한다. 예) `fishing.tensionMax` */
export const STAT_ID_PATTERN = /^[a-z][a-z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/;

const contentId = z
  .string()
  .regex(CONTENT_ID_PATTERN, 'ID는 `분류.이름` 형식의 영문 소문자여야 합니다');
const statId = z.string().regex(STAT_ID_PATTERN, '능력치 ID 형식이 아닙니다');
/** 사전(record)의 키로 쓰는 짧은 이름. 예) 시장 분류 `fish`, 신선도 유형 `fresh` */
const key = z.string().regex(/^[a-z][a-z0-9_]*$/, '영문 소문자·숫자·밑줄만 쓸 수 있습니다');
const name = z.string().min(1).max(40);
const emoji = z.string().min(1).max(16);
const note = z.string().optional();
const money = z.number().int().nonnegative();
const positive = z.number().positive();
const ratio = z.number().min(0).max(1);
const share = ratio;
const count = z.number().int().positive();
/** [최소, 최대] 구간 */
const range = (item: z.ZodNumber) =>
  z.tuple([item, item]).refine(([lo, hi]) => lo <= hi, '구간의 앞 값이 뒤 값보다 클 수 없습니다');
const color = z.string().regex(/^#[0-9a-f]{6}$/i, '#rrggbb 색이어야 합니다');

/** 사람 생김새: 옷 색·모자·수염만 다르다 */
export const lookSchema = z.strictObject({
  shirt: color,
  hat: z.enum(['none', 'straw', 'gat', 'scarf', 'helmet']),
  beard: z.boolean().optional(),
});
export type Look = z.infer<typeof lookSchema>;

// ── 조건 DSL ───────────────────────────────────────────────
export type Condition =
  | { grade: string }
  | { netWorth: number }
  | { money: number }
  | { flag: string }
  | { stat: string; min: number }
  | { reputation: number }
  | { record: string; min: number }
  | { boss: string }
  | { project: string }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ grade: contentId }),
    z.strictObject({ netWorth: money }),
    z.strictObject({ money: money }),
    z.strictObject({ flag: contentId }),
    z.strictObject({ stat: statId, min: z.number() }),
    /** 평판이 이 값 이상(M4-07) */
    z.strictObject({ reputation: z.number().int() }),
    /** 누적 기록(완료한 의뢰 수 등, M3-09). 기록 ID는 core/statIds.ts RECORD */
    z.strictObject({ record: z.string().min(1), min: z.number() }),
    /** 이 탐험지의 우두머리를 쫓아낸 적이 있다(M5-06) */
    z.strictObject({ boss: contentId }),
    /** 이 마을 사업이 완공되었다(M6-02) */
    z.strictObject({ project: contentId }),
    z.strictObject({ all: z.array(conditionSchema).min(1) }),
    z.strictObject({ any: z.array(conditionSchema).min(1) }),
    z.strictObject({ not: conditionSchema }),
  ]),
);

// ── 효과 DSL ───────────────────────────────────────────────
export const effectSchema = z.union([
  z.strictObject({ stat: statId, add: z.number() }),
  z.strictObject({ stat: statId, mul: positive }),
]);
export type Effect = z.infer<typeof effectSchema>;

// ── game.json ──────────────────────────────────────────────
export const gameSchema = z.strictObject({
  calendar: z.strictObject({
    dayStartHour: z.number().int().min(0).max(23),
    dayEndHour: z.number().int().min(1).max(24),
    seasonLength: z.number().int().positive(),
    seasons: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          emoji,
          /** 플레이어에게 보이는 계절 설명(M3-01): 무엇이 잘 잡히고 무엇이 비싸지는지 */
          desc: z.string().min(1).max(200),
          /** 계절 시세 배율: 시장 분류 또는 물건 하나(겹치면 곱한다) */
          prices: z
            .array(
              z.union([
                z.strictObject({ category: z.string(), mul: z.number().positive() }),
                z.strictObject({ item: contentId, mul: z.number().positive() }),
              ]),
            )
            .default([]),
          /** 제철 어종: 낚시 가중치 배율 */
          catches: z
            .array(z.strictObject({ item: contentId, mul: z.number().positive() }))
            .default([]),
          note,
        }),
      )
      .min(1),
  }),
  start: z.strictObject({
    money,
    gradeId: contentId,
    regionId: contentId,
    tools: z.array(contentId),
  }),
  /** 순자산 계산 계수 (PLAN §4.6) */
  netWorth: z.strictObject({
    /** 재고 평가 = 시세 × 신선도 × 이 비율 */
    inventoryRatio: ratio,
    /** 도구 장부가 = 구입가 × 이 비율 */
    toolBookValueRatio: ratio,
  }),
});
export type GameConfig = z.infer<typeof gameSchema>;

// ── items.json ─────────────────────────────────────────────
/** 일반보다 높은 등급(M8-07a) */
const gradeKind = z.enum(['rare', 'epic', 'legend', 'mythic']);
export type Rarity = z.infer<typeof gradeKind>;

export const itemSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  /** 시장 분류(market.json `categories`의 키). ID의 첫 마디와 같아야 한다 */
  category: key,
  /** 기준가(냥) */
  basePrice: z.number().int().positive(),
  /** 신선도 유형(market.json `freshness`의 키). 없으면 상하지 않는다 */
  perish: key.optional(),
  /** 창고에서 차지하는 부피 */
  volume: z.number().int().positive(),
  tags: z.array(key),
  /** 특산물 분류라도 장터에서 팔지 않는다(직접 찾아야 한다) */
  wild: z.boolean().optional(),
  /** 남의 물건(이웃이 잃은 것). 팔 수 없고 도감·시세표에 오르지 않는다 */
  keep: z.boolean().optional(),
  /** 등급(rarity.json grades). 없으면 일반 */
  rarity: gradeKind.optional(),
  deprecated: z.boolean().optional(),
  note,
});
export const itemsSchema = z.array(itemSchema).min(1);
export type ItemDef = z.infer<typeof itemSchema>;

// ── regions.json ───────────────────────────────────────────
export const regionSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  description: z.string(),
  unlock: conditionSchema,
  /** 이 지역에서 할 수 있는 노가다 */
  jobs: z.array(contentId),
  /** 시장 분류별 지역 시세 배율(없으면 1) */
  priceMultipliers: z.record(key, positive),
  travel: z.array(
    z.strictObject({
      to: contentId,
      hours: z.number().int().positive(),
      /** 빈손으로 가도 내는 운임(냥) */
      fare: money,
      /** 실은 부피 1마다 더 내는 운임(냥, 소수 가능) */
      farePerVolume: z.number().nonnegative(),
    }),
  ),
  /** 이 지역 장터에서만 더 사들일 수 있는 시장 분류(특산물). 어디서나 사는 분류는 market.json buy.categories */
  specialties: z.array(key),
  /** 이 지역 창고 용량 = 창고 칸 능력치 × 이 비율 */
  storageRatio: positive,
  deprecated: z.boolean().optional(),
  note,
});
export const regionsSchema = z.array(regionSchema).min(1);
export type RegionDef = z.infer<typeof regionSchema>;

// ── grades.json ────────────────────────────────────────────
export const gradeSchema = z.strictObject({
  id: contentId,
  name,
  /** 1부터 1씩 커지는 순서 */
  order: z.number().int().positive(),
  /** 승급 심사비(냥) */
  fee: money,
  /** 승급 조건. 첫 등급에는 두지 않는다 */
  requires: conditionSchema.optional(),
  /** 이 등급에 오르면 생기는 효과. 이후 등급에서도 누적된다 */
  effects: z.array(effectSchema),
  note,
});
export const gradesSchema = z.array(gradeSchema).min(1);
export type GradeDef = z.infer<typeof gradeSchema>;

// ── tools.json ─────────────────────────────────────────────
export const toolSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  slot: contentId,
  /** 같은 슬롯 안에서의 단계(1부터) */
  tier: z.number().int().positive(),
  /** 무기 종류(combat.json weapons). 무기 칸에만 있다 — M5-03 */
  style: contentId.optional(),
  /** 재료를 가져와 벼려야 하는 장비: 벼리는 지역과 재료. 값(price)도 함께 낸다 — M5-03 */
  made: z
    .strictObject({
      region: contentId,
      items: z.array(z.strictObject({ item: contentId, qty: z.number().int().positive() })).min(1),
    })
    .optional(),
  /** 플레이어에게 보이는 설명: 이 도구가 무엇을 얼마나 좋게 하는지(M2-16) */
  desc: z.string().min(1).max(200),
  price: money,
  unlock: conditionSchema,
  /** 장착했을 때의 효과 */
  effects: z.array(effectSchema),
  deprecated: z.boolean().optional(),
  note,
});
/** 마을에서 파는 소모품(화약 등). 산 것은 재고에 들어가고, 노가다에서 쓰면 줄어든다 */
export const supplySchema = z.strictObject({
  item: contentId,
  price: z.number().int().positive(),
  /** 이 소모품을 쓰는 노가다 */
  job: contentId,
  /** 파는 곳. 없으면 도구점, smith면 대장장이, farm이면 밭 */
  at: z.enum(['smith', 'farm']).optional(),
  /** 재료를 가져가야 만들어 주는 것(M8-07f): price는 한 번 만드는 값, batch는 한 번에 나오는 수 */
  made: z
    .strictObject({
      batch: count,
      inputs: z.array(z.strictObject({ item: contentId, qty: count })).min(1),
    })
    .optional(),
  /** 플레이어에게 보이는 설명: 어떻게 쓰고 무엇이 좋은지(M2-16) */
  desc: z.string().min(1).max(200),
  unlock: conditionSchema,
  deprecated: z.boolean().optional(),
  note,
});
export const toolsFileSchema = z.strictObject({
  /** job: 그 노가다에 쓰는 도구 칸(창고처럼 노가다와 무관하면 비움) */
  /** desc: 플레이어에게 보이는 설명 — 어느 노가다에 쓰고 무엇이 좋아지는지(M2-16) */
  slots: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        job: contentId.optional(),
        /** 장비 칸(무기·갑옷): 도구점이 아니라 대장장이가 팔고 강화한다 — M5-03 */
        gear: z.boolean().optional(),
        desc: z.string().min(1).max(200),
        note,
      }),
    )
    .min(1),
  tools: z.array(toolSchema).min(1),
  supplies: z.array(supplySchema).default([]),
});
export type SupplyDef = z.infer<typeof supplySchema>;
export type ToolDef = z.infer<typeof toolSchema>;
export type ToolsFile = z.infer<typeof toolsFileSchema>;

// ── stats.json ─────────────────────────────────────────────
export const statSchema = z.strictObject({
  id: statId,
  name,
  default: z.number(),
  unit: z.string().optional(),
  note,
});
export const statsSchema = z.array(statSchema).min(1);
export type StatDef = z.infer<typeof statSchema>;

// ── market.json ────────────────────────────────────────────
export const marketSchema = z.strictObject({
  /** 판매 수수료(장세) 비율 */
  fee: ratio,
  /** 기본 시장 깊이 D (판매 포화 공식) */
  baseDepth: positive,
  /** 하루 정산 때 판매 압력이 줄어드는 비율 ρ */
  pressureRecovery: ratio,
  /** 시세 기록을 남기는 일수 */
  historyDays: z.number().int().positive(),
  /** 무작위 변동 배율 exp(X)의 [최소, 최대] */
  priceFactorRange: range(positive),
  marketDay: z.strictObject({
    interval: z.number().int().positive(),
    firstDay: z.number().int().positive(),
    priceMultiplier: positive,
    depthMultiplier: positive,
  }),
  /** 장터 사들이기(PLAN §5.3): 단가 = 시세 × (1 + spread) × exp(−압력 / 깊이), 사면 압력이 줄어 값이 오른다 */
  buy: z.strictObject({
    unlock: conditionSchema,
    /** 사는 값이 파는 값보다 비싼 비율(바로 되팔면 손해) */
    spread: z.number().min(0).max(2),
    /** 사들일 수 있는 시장 분류 */
    categories: z.array(key).min(1),
  }),
  /** 소식지(M4-03): interval일마다 다른 지역 물건 items가지의 그날 시세를 알려 준다. 간격은 시세 기록 날 수보다 짧아야 한다 */
  newsletter: z.strictObject({
    interval: z.number().int().positive(),
    items: z.number().int().positive(),
  }),
  categories: z.record(
    key,
    z.strictObject({
      name,
      /** 변동성 σ */
      volatility: z.number().min(0).max(1),
      /** 평균 회귀 속도 θ */
      meanReversion: ratio,
      /** 시장 깊이 배율(없으면 1) */
      depthMultiplier: positive.optional(),
      note,
    }),
  ),
  freshness: z.record(
    key,
    z.strictObject({
      name,
      /** 경과 일수별 가격 배율. 길이를 넘으면 상한다 */
      multipliers: z.array(z.number().gt(0).max(1)).min(1),
      note,
    }),
  ),
  /** 품질 단계(M3-02): 순번이 재고 묶음의 quality(0 = 보통). 시세에 mul을 곱한다 */
  quality: z.array(z.strictObject({ name, mul: positive, rarity: gradeKind.optional() })).min(1),
});
export type MarketConfig = z.infer<typeof marketSchema>;

// ── bank.json ──────────────────────────────────────────────
export const bankSchema = z.strictObject({
  deposit: z.strictObject({
    unlock: conditionSchema,
    /** 잔액 구간별 일 이율. upTo가 null인 마지막 구간은 위로 끝이 없다 */
    tiers: z
      .array(z.strictObject({ upTo: money.nullable(), dailyRate: z.number().min(0).max(0.1) }))
      .min(1),
  }),
  /** 정기예금(M2-07): 만기까지 묶는 대신 이율이 높다(단리, 만기에 현금으로). 중도 해지는 원금만 */
  term: z.strictObject({
    unlock: conditionSchema,
    /** 한 계좌의 최소 금액 */
    minAmount: money,
    /** 동시에 가질 수 있는 계좌 수 */
    maxAccounts: z.number().int().positive(),
    products: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          days: z.number().int().positive(),
          dailyRate: z.number().min(0).max(0.1),
          note,
        }),
      )
      .min(1),
  }),
  /**
   * 대출(M3-08): 한도 = 순자산 × 능력치 bank.loanRatio × 신용 배율. 하루 이자 = 원금 × (이율 + 신용 가산), 단리.
   * 쌓인 이자는 원금 × interestCap까지만(빚이 끝없이 불지 않음). 기한까지 다 갚지 못하면 신용이 한 단계 내려가고
   * 기한이 termDays만큼 미뤄진다(압류·게임 오버 없음). 기한 안에 다 갚으면 한 단계 오른다.
   */
  loan: z.strictObject({
    unlock: conditionSchema,
    dailyRate: z.number().min(0).max(0.1),
    termDays: z.number().int().positive(),
    interestCap: z.number().min(0).max(5),
    /** 한 번에 빌리는 최소 금액 */
    minAmount: money,
    credit: z.strictObject({
      /** 처음 신용 단계(tiers 번호) */
      start: z.number().int().min(0),
      /** 낮은 단계부터 */
      tiers: z
        .array(
          z.strictObject({
            id: contentId,
            name,
            /** 이율 가산(음수면 깎아 줌) */
            rateAdd: z.number().min(-0.1).max(0.1),
            /** 한도 배율 */
            capMul: z.number().min(0).max(10),
            note,
          }),
        )
        .min(1),
    }),
  }),
});
export type BankConfig = z.infer<typeof bankSchema>;
export type CreditTier = BankConfig['loan']['credit']['tiers'][number];
export type TermProduct = BankConfig['term']['products'][number];

// ── quests.json: 의뢰 게시판 (M2-08) ──────────────────────
export const questsSchema = z.strictObject({
  unlock: conditionSchema,
  /** 게시판이 있는 지역. 여기서만 맡고 납품한다. 보수는 이 지역 기준가로 정한다 */
  region: contentId,
  /** 하루에 게시판에 붙는 의뢰 수 [최소, 최대] */
  perDay: range(z.number().int().nonnegative()),
  /** 동시에 맡을 수 있는 의뢰 수 */
  maxActive: z.number().int().positive(),
  /** 보수를 이 단위(냥)로 반올림 */
  rewardRound: z.number().int().positive(),
  /** 평판 변화(범위는 reputation.json) */
  reputation: z.strictObject({
    complete: z.number().int().nonnegative(),
    fail: z.number().int().nonpositive(),
  }),
  clients: z.array(z.strictObject({ id: contentId, name, emoji, note })).min(1),
  /** 의뢰 틀. 하루 게시판은 해금된 틀에서 가중치로 겹치지 않게 뽑는다 */
  templates: z
    .array(
      z.strictObject({
        id: contentId,
        client: contentId,
        item: contentId,
        unlock: conditionSchema,
        weight: positive,
        qty: range(z.number().int().positive()),
        /** 기한(일). 맡은 날을 1일째로 센다 */
        days: range(z.number().int().positive()),
        /** 보수 = 수량 × 지역 기준가 × 이 배율 */
        rewardMul: range(positive),
        /** 납품하면 덤으로 받는 물건(장비 재료, M5-07) */
        gift: z.strictObject({ item: contentId, qty: z.number().int().positive() }).optional(),
        /** 이름을 보고서만 찾아온다(M8-07d) */
        named: z.literal(true).optional(),
        /** 음식 의뢰(M8-07d): 이 등급 이상이어야 하고, 보수는 그 등급의 재료 값으로 셈한다 */
        tier: count.optional(),
        note,
      }),
    )
    .min(1),
});
export type QuestsConfig = z.infer<typeof questsSchema>;
export type QuestTemplate = QuestsConfig['templates'][number];
export type QuestClient = QuestsConfig['clients'][number];

// ── reputation.json: 평판 범위와 단계 (M2-09) ─────────────
export const reputationSchema = z.strictObject({
  min: z.number().int(),
  max: z.number().int(),
  /** min 오름차순. 첫 단계의 min은 범위의 min과 같아야 한다. 단계 효과는 그 단계에 있을 때만 적용 */
  tiers: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        min: z.number().int(),
        effects: z.array(effectSchema),
        note,
      }),
    )
    .min(1),
});
export type ReputationConfig = z.infer<typeof reputationSchema>;
export type ReputationTier = ReputationConfig['tiers'][number];

// ── farm.json: 밭과 작물 (M3-02) ───────────────────────────
export const farmSchema = z.strictObject({
  unlock: conditionSchema,
  /** 밭이 있는 지역. 여기서만 심고 거둔다 */
  region: contentId,
  /** 밭 한 칸의 하루 밭세(냥). 심을 때 자라는 날 수만큼 한꺼번에 낸다 */
  rentPerPlotDay: money,
  /** 심기·거두기에 드는 게임 시간 */
  sowHours: z.number().int().min(0),
  harvestHours: z.number().int().min(0),
  /** 익은 뒤 밭에 둘 수 있는 날. 지나면 그날 밤 정산에서 시든다 */
  keepDays: z.number().int().min(0),
  /** 돌봄 평균 1일 때 수확량에 더하는 비율 */
  careYieldBonus: z.number().min(0).max(2),
  /** 돌봄 평균이 이 값 이상이면 품질 1, 2, … */
  qualityThresholds: z.array(ratio),
  /** 씨 받기(M8-07d): 돌봄 평균이 minCare는 되어야 받고, 단계마다 수확량과 반짝이는 싹이 는다 */
  seeds: z.strictObject({ minCare: ratio, max: count, yieldPer: positive, luckPer: positive }),
  /** 이끼 거름(M8-07f): 심을 때 한 칸에 하나. 수확량이 늘고 귀한 싹이 섞일 확률이 luckMul배 */
  moss: z.strictObject({ item: contentId, yield: positive, luckMul: positive }),
  /** 섞어 심기(M8-07f): 짝마다 서로 돕는 것. 수확량, 돌봄 평균, 귀한 싹 확률, 빨라지는 날 */
  pairs: z.array(
    z.strictObject({
      crops: z.tuple([contentId, contentId]),
      yield: positive.optional(),
      care: share.optional(),
      luckMul: positive.optional(),
      days: count.optional(),
    }),
  ),
  /** 접붙이기(M8-07f): 에픽 작물이 될 확률, 못 될 때마다 더하는 확률 */
  graft: z.strictObject({ base: share, perMiss: share }),
  crops: z
    .array(
      z.strictObject({
        id: contentId,
        /** 거두면 나오는 물건 */
        item: contentId,
        /** 심을 수 있는 계절 */
        seasons: z.array(contentId).min(1),
        /** 심은 뒤 익기까지 정산 횟수 */
        growthDays: z.number().int().positive(),
        /** 한 칸 씨앗값 */
        seedPrice: money,
        /** 한 칸 기본 수확량 [최소, 최대] */
        yield: range(z.number().int().min(0)),
        /** 플레이어에게 보이는 설명 */
        desc: z.string().min(1).max(200),
        deprecated: z.boolean().optional(),
        note,
      }),
    )
    .min(1),
});
export type FarmConfig = z.infer<typeof farmSchema>;
export type CropDef = FarmConfig['crops'][number];

// ── shop.json: 가게 (M3-06) ────────────────────────────────
export const shopSchema = z.strictObject({
  unlock: conditionSchema,
  /** 빌릴 수 있는 가게 자리 */
  spots: z
    .array(
      z.strictObject({
        id: contentId,
        name: z.string().min(1),
        region: contentId,
        /** 하루 임대료(냥, 정산 때 낸다) */
        rent: money,
        /** 유동 인구 배율(손님 수에 곱함) */
        traffic: z.number().positive().max(10),
        /** 진열 칸 수 */
        slots: z.number().int().min(1).max(8),
        desc: z.string().min(1).max(200),
        deprecated: z.boolean().optional(),
        note,
      }),
    )
    .min(1),
  /** 점원: 있으면 정산 때 자동으로 판다. 하루 일당(냥) */
  clerk: z.strictObject({ wage: money }),
  sales: z.strictObject({
    /** 유동 인구 1인 자리의 하루 평균 손님 수(포아송 평균) */
    customers: z.number().positive().max(100),
    /** 장날 손님 배율 */
    marketDay: z.number().positive().max(5),
    /** 손님 지불 의사 = 시세 × exp(mu + sigma × 표준정규) */
    wtpMu: z.number().min(-1).max(1),
    wtpSigma: z.number().positive().max(2),
    /** 손님 한 명이 사려는 개수 [최소, 최대] */
    qty: range(z.number().int().min(1)),
  }),
  /** 평판: 하루에 minSold개 이상 팔았을 때, 판 값 ÷ 시세 평균으로 */
  reputation: z.strictObject({
    minSold: z.number().int().min(1),
    /** 이 비율 이하면 적정 값 → fairGain */
    fairRatio: z.number().positive(),
    fairGain: z.number().int().min(0),
    /** 이 비율 이상이면 바가지 → gougeLoss */
    gougeRatio: z.number().positive(),
    gougeLoss: z.number().int().max(0),
  }),
  /** 가게 보기(M3-07, 흥정 판): 좌판보다 더 오는 손님 = extraCustomers × 유동 인구, 반올림 */
  tending: z.strictObject({ extraCustomers: z.number().min(0).max(20) }),
  /** 진열 값 상한 = 기준가 × 이 배율 */
  maxPriceRatio: z.number().min(1).max(20),
});
export type ShopConfig = z.infer<typeof shopSchema>;
export type ShopSpot = ShopConfig['spots'][number];

// ── workers.json: 일꾼과 자원량 (M4-04·M4-05) ──────────────
const workSiteBase = {
  id: contentId,
  name,
  /** 일꾼을 부르는 말(어부·광부…) */
  worker: z.string().min(1).max(10),
  emoji,
  region: contentId,
  unlock: conditionSchema.optional(),
  /** 고용할 때 한 번 내는 돈 */
  hireFee: money,
  /** 하루 일당(숙련 배율 전) */
  wage: money,
  /** 새내기 한 명의 하루 생산: gather는 자원이 가득할 때의 개수, craft는 레시피 묶음 수 */
  output: z.number().positive(),
  desc: z.string().min(1).max(200),
  deprecated: z.boolean().optional(),
  note,
};
export const workersSchema = z.strictObject({
  unlock: conditionSchema,
  /** 자원량이 줄 때 1인 생산이 떨어지는 세기 α: 생산 ∝ (R/K)^α */
  yieldPower: z.number().positive().max(3),
  /** 숙련 단계(일한 날 수 오름차순, 첫 단계는 0일) */
  levels: z
    .array(
      z.strictObject({
        days: z.number().int().nonnegative(),
        name,
        output: z.number().positive(),
        wage: z.number().positive(),
      }),
    )
    .min(1),
  sites: z
    .array(
      z.discriminatedUnion('kind', [
        z.strictObject({
          kind: z.literal('gather'),
          ...workSiteBase,
          resource: z.strictObject({
            name,
            /** 가득 찼을 때의 양 K(개) */
            capacity: z.number().positive(),
            /** 하루 회복률 g */
            growth: z.number().positive().max(1),
          }),
          products: z
            .array(z.strictObject({ item: contentId, weight: z.number().positive() }))
            .min(1),
        }),
        z.strictObject({ kind: z.literal('craft'), ...workSiteBase }),
      ]),
    )
    .min(1),
});
export type WorkersConfig = z.infer<typeof workersSchema>;
export type WorkSite = WorkersConfig['sites'][number];

// ── mastery.json: 숙련도와 빠른 작업 (M2-09) ──────────────
export const masterySchema = z.strictObject({
  /** 빠른 작업: 최근 직접 한 판(소모품을 쓰지 않은 판) 평균의 ratio배를 바로 받는다 */
  quick: z.strictObject({
    ratio: z.number().positive().max(1),
    /** 기억하는 최근 판 수(자리마다) */
    recentRounds: z.number().int().positive(),
    /** 빠른 작업에 필요한 최근 판 수 */
    minRecent: z.number().int().positive(),
    /** 이 태그가 붙은 물건(희귀품)은 빠른 작업으로 얻지 않는다 */
    excludeTags: z.array(key),
  }),
  /** 하루 첫 판 덤(M8-02a): 노가다 ID → 얻은 물건·품삯에 더하는 비율. excludeTags가 붙은 물건은 늘지 않는다 */
  firstRound: z.strictObject({
    rate: z.record(contentId, z.number().positive().max(1)),
    excludeTags: z.array(key),
  }),
  jobs: z
    .array(
      z.strictObject({
        job: contentId,
        /** 경험치 오름차순. 단계 효과는 쌓인다. quick이 true인 단계부터 빠른 작업 */
        levels: z
          .array(
            z.strictObject({
              xp: z.number().int().positive(),
              name,
              quick: z.boolean().optional(),
              effects: z.array(effectSchema),
              note,
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});
export type MasteryConfig = z.infer<typeof masterySchema>;
export type MasteryLevel = MasteryConfig['jobs'][number]['levels'][number];

// ── jobs/fishing.json ──────────────────────────────────────
export const fishingSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  toolSlot: contentId,
  round: z.strictObject({
    /** 한 판에 던질 수 있는 횟수(미끼 수). 실시간 제한은 없다 */
    casts: z.number().int().positive(),
    hours: z.number().int().positive(),
  }),
  params: z.strictObject({
    /** 던지기 힘 게이지가 한 번 오르내리는 시간(초) */
    castCycleSec: positive,
    /** 입질까지 기다리는 시간(초) 구간 — 가장 가까이 던졌을 때 */
    biteWaitSec: range(z.number().nonnegative()),
    /** 가장 멀리 던졌을 때 더해지는 기다림(초) */
    farWaitBonusSec: z.number().nonnegative(),
    /** 흐린 날 큰 그림자(M8-07c): lean이 클수록 힘센 고기, reach는 맞히는 너비 */
    bigShadow: z.array(z.strictObject({ lean: z.number().nonnegative(), reach: ratio })).length(1),
    /** 밑밥 뿌리기(M8-07d): 다음 던질 때 모이는 그림자 셋 */
    chum: z.array(z.strictObject({ lean: z.number().nonnegative(), reach: ratio })).length(3),
    /** 밤낚시(M8-07f): 이 시각부터, 귀한 고기 확률에 곱하는 값, 밤에는 어디서나 나오는 것 */
    dark: z.strictObject({
      fromHour: count,
      mul: z.strictObject({ rare: positive, epic: positive }),
      finds: z.array(z.strictObject({ item: contentId, power: count })),
    }),
    /** 줄 놓아주기(M8-07f): 고기가 도로 멀어지는 몫 */
    slackBack: ratio,
    /** 진짜 입질 전 '건드림'(곧 문다는 예고) 횟수 구간 */
    nibbleCount: range(z.number().int().nonnegative()),
    /** 진짜 입질 전에 당기면 입질이 늦어지는 시간(초). 미끼는 잃지 않는다 */
    earlyPressDelaySec: z.number().nonnegative(),
    tensionRisePerSec: positive,
    tensionFallPerSec: positive,
    /** 안전 장력 구간(장력 한계에 대한 비율) */
    safeTensionRatio: range(ratio),
    /** 안전 구간에서 진행 게이지가 차는 속도(1 = 가득) */
    reelProgressPerSec: positive,
    /** 장력이 안전 구간 아래로 이만큼 머물면 고기가 달아난다(초) */
    slackEscapeSec: positive,
    /** 고기가 세게 당길 때 초당 더해지는 장력(고기 힘 1당) */
    pullPerPowerPerSec: z.number().nonnegative(),
    /** 고기가 잠잠한 시간(초) 구간 */
    pullCalmSec: range(positive),
    /** 고기가 세게 당기는 시간(초) 구간 */
    pullSurgeSec: range(positive),
    /** 고기 힘이 1 늘 때마다 진행 속도가 느려지는 정도(진행 속도 ÷ (1 + 값 × (힘 − 1))) */
    progressSlowPerPower: z.number().nonnegative(),
  }),
  zones: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        region: contentId,
        unlock: conditionSchema,
        /** 잡히는 것. 던진 거리(0~1)에 따라 weightNear → weightFar로 가중치가 바뀐다 */
        catches: z
          .array(
            z.strictObject({
              item: contentId,
              weightNear: z.number().nonnegative(),
              weightFar: z.number().nonnegative(),
              /** 고기 힘(낚싯대의 '감당하는 고기 힘'과 비교) */
              power: z.number().int().positive(),
            }),
          )
          .min(1),
        note,
      }),
    )
    .min(1),
  /** 미끼(소모품): 한 판에 한 통을 쓰고, 그 판에 무는 것의 가중치를 바꾼다 */
  baits: z
    .array(
      z.strictObject({
        /** 소모품 물건 ID(tools.json supplies에 있어야 함) */
        item: contentId,
        /** 귀한 것 운(rarity.json) */
        luck: z.number().nonnegative().optional(),
        /** 전설을 낚았을 때만 닳는 미끼(M8-07f) */
        keep: z.literal(true).optional(),
        /** 가중치 배율. 물건·시장 분류·고기 힘(이상) 중 하나로 고른다. 겹치면 곱한다 */
        catches: z
          .array(
            z.union([
              z.strictObject({ item: contentId, mul: z.number().nonnegative() }),
              z.strictObject({ category: key, mul: z.number().nonnegative() }),
              z.strictObject({
                minPower: z.number().int().positive(),
                mul: z.number().nonnegative(),
              }),
            ]),
          )
          .min(1),
      }),
    )
    .default([]),
});
export type FishingConfig = z.infer<typeof fishingSchema>;
export type FishingBait = FishingConfig['baits'][number];
export type FishingZone = FishingConfig['zones'][number];

// ── jobs/mining.json ───────────────────────────────────────
export const miningSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  /** 도구 슬롯(곡괭이 등은 M2). 없으면 도구 없이 한다 */
  toolSlot: contentId.optional(),
  round: z.strictObject({
    hours: z.number().int().positive(),
  }),
  params: z.strictObject({
    /** 바위판 한 변의 칸 수 */
    size: z.number().int().min(3).max(10),
    /** 한 판의 곡괭이질 횟수(곡괭이 힘) */
    strokes: z.number().int().positive(),
    /** 단단한 바위를 깨는 데 드는 곡괭이질 수 */
    hardHits: z.number().int().min(2),
    /** 낙석이 나면 그 판에 캔 것 중 남기는 비율(내림) */
    rockfallKeepRatio: ratio,
    /** 시작할 때 미리 파 놓은 안전한 칸 수(첫 단서) */
    startRevealed: z.number().int().nonnegative(),
    /** 화약으로 쓰는 물건(재고에서 줄어든다) */
    blastItem: contentId,
    /** 화약이 무너뜨리는 반경(1 = 3×3) */
    blastRadius: z.number().int().min(1).max(2),
    /** 통째로 들어내기(M8-07f): 둘레 가운데 트여 있어야 하는 칸 수 */
    liftSides: count,
    /** 한 판에 쓸 수 있는 화약 수 */
    maxBlasts: z.number().int().nonnegative(),
  }),
  layers: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        region: contentId,
        unlock: conditionSchema,
        /** 이 층의 판 한 변 칸 수(없으면 params.size) */
        size: z.number().int().min(3).max(10).optional(),
        /** 이 층의 기본 곡괭이 힘(없으면 params.strokes) */
        strokes: z.number().int().positive().optional(),
        /** 광석 칸 수 구간 */
        oreCount: range(z.number().int().nonnegative()),
        /** 금 간 칸(건드리면 낙석) 수 구간 */
        crackCount: range(z.number().int().nonnegative()),
        /** 광석·빈 바위 칸이 단단할 확률 */
        hardRatio: ratio,
        /** 광석 칸에 들어갈 물건과 가중치 */
        ores: z.array(z.strictObject({ item: contentId, weight: positive })).min(1),
        note,
      }),
    )
    .min(1),
});
export type MiningConfig = z.infer<typeof miningSchema>;
export type MiningLayer = MiningConfig['layers'][number];

// ── jobs/dive.json: 섬 물질(M6-04) ─────────────────────────
const diveTable = z.array(z.strictObject({ item: contentId, weight: positive })).min(1);
export const diveSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  toolSlot: contentId,
  round: z.strictObject({ hours: z.number().int().positive() }),
  params: z.strictObject({
    cols: z.number().int().min(5).max(9),
    /** 물 위 줄(0)까지 센 줄 수 */
    rows: z.number().int().min(5).max(20),
    /** 한 판에 들어가는 횟수 */
    dives: z.number().int().positive(),
    /** 돌무더기를 캐는 데 드는 숨 */
    digCost: z.number().int().positive(),
    /** 해파리 칸에 들어가면 더 드는 숨 */
    jellyCost: z.number().int().positive(),
    /** 공기 방울이 채워 주는 숨 */
    bubbleGain: z.number().int().positive(),
    /** 물길 타기(M8-07f): 숨 하나로 가는 칸 수 */
    glide: count,
    /** 망사리에 이만큼 담으면 올라갈 때 숨이 한 칸에 1씩 더 든다 */
    heavyFrom: z.number().int().positive(),
  }),
  sites: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        region: contentId,
        unlock: conditionSchema,
        /** 깊이 구간(줄)마다 보이는 것·돌무더기에서 나오는 것·칸 종류의 확률. 남는 확률은 빈 물 */
        bands: z
          .array(
            z.strictObject({
              depth: range(z.number().int().positive()),
              items: diveTable,
              piles: diveTable,
              chance: z.strictObject({
                item: ratio,
                pile: ratio,
                jelly: ratio,
                bubble: ratio,
                rock: ratio,
              }),
            }),
          )
          .min(1),
        note,
      }),
    )
    .min(1),
});
export type DiveConfig = z.infer<typeof diveSchema>;
export type DiveSite = DiveConfig['sites'][number];

// ── jobs/carry.json ────────────────────────────────────────
export const carrySchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  /** 짐 나르기는 도구 없이도 한다(지게·신발은 능력치만 바꾼다) */
  toolSlot: contentId.optional(),
  round: z.strictObject({
    hours: z.number().int().positive(),
  }),
  /** 균형 물리(단위: 기울기 rad, 시간 초). 판정 폭은 실기기 확인 뒤 조정한다 */
  params: z.strictObject({
    /** 길을 다 걷는 시간(판 길이). 실시간 제한이 아니라 길의 길이다 */
    walkSec: positive,
    /** 받침에서 벗어난 기울기가 스스로 커지는 세기(1/s²) */
    gravity: positive,
    /** 상자 하나가 3개보다 많을 때마다 gravity에 더하는 비율 */
    gravityPerBox: z.number().nonnegative(),
    /** 기울어지는 속도가 줄어드는 비율(1/s) */
    damping: z.number().nonnegative(),
    /** 받침과 짐의 기울기 차이가 이보다 크면 맨 위 상자가 떨어진다(rad) */
    dropLean: positive,
    /** 포인터 1px(논리) 이동 = 받침 이동(rad) */
    pointerSensitivity: positive,
    /** ←·→ 키를 누르고 있을 때 받침 이동 속도(rad/s) */
    keySpeed: positive,
    /** 걸음 흔들림 세기(rad/s²) */
    swayAccel: z.number().nonnegative(),
    /** 길의 턱을 밟을 때 기울기 속도 변화(rad/s) */
    bumpImpulse: z.number().nonnegative(),
    /** 비탈에서 한쪽으로 미는 세기(rad/s²) */
    slopeAccel: z.number().nonnegative(),
    /** 턱·비탈을 미리 보여 주는 시간(초) */
    warnSec: z.number().nonnegative(),
    /** 상자가 떨어진 뒤 흔들림 없이 다시 추스르는 시간(초) */
    recoverSec: z.number().nonnegative(),
    /** 상자를 하나도 떨어뜨리지 않으면 보수에 더하는 비율 */
    fullBonusRatio: z.number().nonnegative(),
    /** 보물 짐(M8-07d): 맡을 확률 [평판 0, 평판 최대], 하나도 안 떨어뜨리면 품삯의 몇 배를 더 받는지 */
    treasure: z.strictObject({ chance: range(share), payMul: positive }),
  }),
  errands: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        region: contentId,
        unlock: conditionSchema,
        emoji: z.string().min(1).max(8),
        /** 지는 상자 수(능력치 carry.capacity 이하여야 맡을 수 있다) */
        boxes: z.number().int().min(1).max(20),
        /** 배달한 상자 하나당 보수(냥) */
        payPerBox: money,
        /** 흔들림 배율 */
        wobble: positive,
        /** 길의 턱 수 구간 */
        bumps: range(z.number().int().nonnegative()),
        /** 비탈 수 구간 */
        slopes: range(z.number().int().nonnegative()),
        note,
      }),
    )
    .min(1),
});
export type CarryConfig = z.infer<typeof carrySchema>;
export type CarryErrand = CarryConfig['errands'][number];

// ── jobs/haggle.json ───────────────────────────────────────
/** 흥정 손님 하나가 하는 짓 */
const customerShape = {
  id: contentId,
  name,
  emoji,
  /** 흥정 판에 서 있는 모습 */
  look: lookSchema,
  /** 손님이 와서 하는 말(유형의 힌트) */
  greeting: z.string().min(1).max(80),
  /** 도움말에 보이는 유형 설명 */
  hint: z.string().min(1).max(120),
  /** 숨은 최대 지불 의사 = 오늘 장터 값 × 이 구간의 고른 값 */
  wtp: range(positive),
  /** 사려는 개수 구간 */
  qty: range(z.number().int().min(1).max(20)),
  /** 비싸다고 버티는 횟수(0이 되면 떠난다) */
  patience: z.number().int().min(1).max(6),
  /** 첫 역제안 = 지불 의사 × counterStart, 한 번 더 버틸 때마다 counterStep씩 오른다(지불 의사를 넘지 않음) */
  counterStart: z.number().positive().max(1),
  counterStep: z.number().nonnegative().max(1),
  /** 부른 값 ÷ 지불 의사가 이보다 크면 인내심이 두 번 줄어든다 */
  walkAway: positive,
};

export const haggleSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  /** 흥정은 도구 없이도 한다(진열대는 능력치만 바꾼다) */
  toolSlot: contentId.optional(),
  round: z.strictObject({
    hours: z.number().int().positive(),
  }),
  params: z.strictObject({
    /** 한 판에 오는 손님 수 구간(능력치 haggle.customers를 더한다) */
    customers: range(z.number().int().min(1).max(12)),
    /** 장날에 더 오는 손님 수 */
    marketDayCustomers: z.number().int().nonnegative(),
    /** 값 고르기 범위(오늘 장터 값에 대한 배율) */
    priceMin: positive,
    priceMax: positive,
    /** 손님이 왔을 때 처음 놓이는 값(배율) */
    startPrice: positive,
    /** 손님 반응 구간: 부른 값 ÷ 지불 의사가 [0]까지 '조금 비싸다', [1]까지 '비싸다', 넘으면 '너무 비싸다' */
    bands: z.tuple([positive, positive]),
    /** 바가지(M2-09): 오늘 장터 값의 ratio배 이상에 팔면 손님 한 명마다 평판이 reputation만큼 바뀐다 */
    gouge: z.strictObject({ ratio: positive, reputation: z.number().int().nonpositive() }),
    /** 귀한 것 모으는 이(M8-07d): 레어 이상을 가졌을 때 올 확률 [평판 0, 평판 최대] */
    collector: z.strictObject({ chance: range(share), ...customerShape }),
  }),
  /** 좌판 자리 */
  stalls: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        region: contentId,
        unlock: conditionSchema,
        /** 가게 보기(M3-07): 이 가게 자리를 빌렸을 때만 연다. 진열 칸 = 가게 칸 수, 손님 추가 */
        shop: contentId.optional(),
        note,
      }),
    )
    .min(1),
  /** 손님 유형 */
  customers: z
    .array(
      z.strictObject({
        ...customerShape,
        /** 나타나는 비중 */
        weight: positive,
        /** 시장 분류 → 고르는 비중. 없는 분류는 1, 0이면 보지 않는다 */
        prefers: z.record(z.string(), z.number().nonnegative()),
      }),
    )
    .min(1),
});
export type HaggleConfig = z.infer<typeof haggleSchema>;
export type HaggleStall = HaggleConfig['stalls'][number];
export type CustomerType = HaggleConfig['customers'][number];

// ── jobs/farmcare.json: 밭 돌보기 (M3-03) ─────────────────
export const farmcareSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  toolSlot: contentId.optional(),
  round: z.strictObject({
    hours: z.number().int().positive(),
  }),
  params: z.strictObject({
    /** 밭 한 변의 칸 수(size × size) */
    size: z.number().int().min(3).max(7),
    /** 한 판에 쓰는 손(행동) 수 = 시간이 흐르는 차례 수 */
    actions: z.number().int().min(1).max(40),
    /** 처음 놓이는 마른 흙·잡초 싹·벌레 수 구간 */
    dry: range(z.number().int().nonnegative()),
    weeds: range(z.number().int().nonnegative()),
    bugs: range(z.number().int().nonnegative()),
    /** 잡초가 자라는 차례 수(싹 → 큰 잡초, 큰 잡초 → 옆 칸에 싹) */
    weedGrowTurns: z.number().int().min(1).max(10),
    /** 큰 잡초를 뽑는 데 드는 손 수 */
    bigWeedTaps: z.number().int().min(1).max(4),
    /** 끝난 밭에서 칸마다 매기는 피해(칸당 최대 1) */
    penalty: z.strictObject({
      dry: positive,
      sprout: positive,
      bigWeed: positive,
      bite: positive,
      bug: positive,
    }),
  }),
  /** 돌볼 밭(지역마다) */
  fields: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        region: contentId,
        unlock: conditionSchema,
        note,
      }),
    )
    .min(1),
});
export type FarmcareConfig = z.infer<typeof farmcareSchema>;

// ── jobs/workshop.json: 공방 (M3-04) ───────────────────────
export const workshopSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  round: z.strictObject({
    hours: z.number().int().positive(),
  }),
  /** 공방 작업 미니게임(M3-05, 턴제 공정 맞추기) */
  params: z.strictObject({
    /** 한 판의 차례 수 */
    turns: z.number().int().min(2).max(12),
    /** 눈금 최댓값(0 ~ gaugeMax) */
    gaugeMax: z.number().int().min(10).max(1000),
    /** 처음 눈금 구간 */
    start: range(z.number().int().nonnegative()),
    /** 목표 구간 = 차례 목표 ± bandHalf */
    bandHalf: z.number().positive(),
    /** 구간을 이만큼 벗어나면 그 차례 0점(사이는 비례) */
    falloff: z.number().positive(),
    /** 평균 점수가 이 값 이상이면 품질 1, 2, 3(상품·특상품·명품) */
    qualityThresholds: z.array(z.number().min(0).max(1)).min(1).max(3),
  }),
  /** 공방 설비: 도구 칸 하나와, 그 칸 도구가 정하는 묶음 수 능력치, 공정 눈금·손질 */
  facilities: z
    .array(
      z.strictObject({
        slot: contentId,
        batchStat: z.string().min(1),
        /** 묶음 수에 곱하는 능력치(날씨에 따라 빨리 마르는 건조대) */
        mulStat: z.string().min(1).optional(),
        /** 눈금 이름(마름·불기운) */
        gauge: z.string().min(1).max(10),
        /** 손질 뒤 차례마다 저절로 변하는 양 구간(판마다 시드로 정해 미리 보여 준다) */
        drift: z.tuple([z.number().int(), z.number().int()]),
        /** 차례마다 목표 눈금(길이 = turns) */
        bands: z.array(z.number().nonnegative()),
        /** 손질 3가지: 이번 차례 눈금 변화(delta)와 다음 차례에 이어지는 변화(later) */
        actions: z
          .array(
            z.strictObject({
              name: z.string().min(1).max(10),
              emoji,
              delta: z.number().int(),
              later: z.number().int(),
            }),
          )
          .length(3),
      }),
    )
    .min(1),
  /** 레시피: 재료 → 제품. 한 판에 (설비 묶음 수)만큼 되풀이한다 */
  recipes: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        /** 쓰는 설비(도구 칸 ID) */
        facility: contentId,
        region: contentId,
        unlock: conditionSchema,
        inputs: z
          .array(z.strictObject({ item: contentId, qty: z.number().int().positive() }))
          .min(1),
        output: z.strictObject({ item: contentId, qty: z.number().int().positive() }),
        /** 플레이어에게 보이는 설명 */
        desc: z.string().min(1).max(200),
        deprecated: z.boolean().optional(),
        note,
      }),
    )
    .min(1),
});
export type WorkshopConfig = z.infer<typeof workshopSchema>;
export type RecipeDef = WorkshopConfig['recipes'][number];

// ── world.json: 날씨·사건·소문 (M2-05) ────────────────────
/** 시세 배율: 시장 분류 또는 물건 하나 */
const priceMulSchema = z.union([
  z.strictObject({ category: z.string(), mul: positive }),
  z.strictObject({ item: contentId, mul: positive }),
]);
export type PriceMul = z.infer<typeof priceMulSchema>;

export const worldSchema = z.strictObject({
  /** 새 게임 처음 며칠: 정한 날씨로 고정하고 사건을 일으키지 않는다(처음 배우는 동안 흔들리지 않게) */
  calm: z.strictObject({ days: z.number().int().min(0), weather: contentId }),
  weather: z.strictObject({
    /** 내일 예보가 맞을 확률 */
    forecastAccuracy: ratio,
    kinds: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          emoji,
          /** 그날 적용되는 능력치 효과 */
          effects: z.array(effectSchema),
          /** 비가 오는 날. 이튿날 비가 안 오면 무지개가 뜬다(M8-07f) */
          wet: z.literal(true).optional(),
          /** 그날 할 수 없는 노가다 */
          closes: z.array(contentId).optional(),
          /** 그날만 달라지는 시세 */
          prices: z.array(priceMulSchema).optional(),
          /** 그날 밤 더 상하는 물건 분류와 더 묵는 날 수 */
          ages: z
            .array(z.strictObject({ category: z.string(), add: z.number().int().positive() }))
            .optional(),
          /** 플레이어에게 보이는 설명 */
          note: z.string().min(1).max(160),
        }),
      )
      .min(1),
    /** 계절 ID → 날씨 ID → 카드 장수. 한 철의 날 수만큼 섞어 하루에 한 장씩 쓴다 */
    cards: z.record(z.string(), z.record(z.string(), z.number().int().positive())),
  }),
  /** 달: period일에 한 바퀴. full·new는 그 안에서 며칠째인지(1부터) */
  moon: z.strictObject({
    period: z.number().int().min(2),
    full: z.number().int().positive(),
    new: z.number().int().positive(),
  }),
  /** 하늘의 날(M8-07c, LOOP §2.2): 정한 날짜에 오고 주기마다 다시 온다 */
  sky: z.strictObject({
    /** 며칠 전부터 이웃들이 이야기하는지 */
    hintDays: z.number().int().min(1).max(9),
    kinds: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          emoji,
          first: z.number().int().positive(),
          every: z.number().int().min(10),
          /** 마을 하늘 그림 */
          look: z.enum(['meteors', 'searoad', 'snowmoon', 'solar', 'lunar']),
          news: z.string().min(1).max(80),
          /** 다가올 때·그날 이웃이 하는 말 */
          hint: z.array(z.string().min(1).max(60)).min(1),
          today: z.array(z.string().min(1).max(60)).min(1),
        }),
      )
      .min(1),
  }),
  events: z.strictObject({
    /** 하루에 사건이 새로 시작될 확률 */
    startChance: ratio,
    kinds: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          emoji,
          weight: positive,
          /** 이어지는 일수 구간 */
          duration: range(z.number().int().min(1).max(10)),
          prices: z.array(priceMulSchema).min(1),
          /** 사건이 일어난 동안 장터 소식 */
          news: z.string().min(1).max(120),
          /** 미리 도는 소문 */
          rumor: z.string().min(1).max(120),
        }),
      )
      .min(1),
  }),
  rumors: z.strictObject({
    /** 사건 며칠 전에 소문이 도는지 구간 */
    leadDays: range(z.number().int().min(1).max(7)),
    /** 진짜 사건이 소문으로 미리 도는 확률 */
    chance: ratio,
    /** 하루에 헛소문이 생기는 확률 */
    falseChance: ratio,
    /** 소문 출처: 진짜·헛소문이 이 출처로 도는 비중(출처별 신뢰도는 이 값들로 계산된다) */
    sources: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          trueWeight: z.number().nonnegative(),
          falseWeight: z.number().nonnegative(),
        }),
      )
      .min(1),
  }),
});
export type WorldConfig = z.infer<typeof worldSchema>;
export type WeatherDef = WorldConfig['weather']['kinds'][number];
export type SkyDef = WorldConfig['sky']['kinds'][number];
export type EventDef = WorldConfig['events']['kinds'][number];
export type RumorSourceDef = WorldConfig['rumors']['sources'][number];

// ── 전투 (M5-01, 실시간 2D) ────────────────────────────────
/** 시간은 ms, 거리는 논리 px(판 너비 360), 빠르기는 px/초 */
const ms = z.number().int().nonnegative();
const damage = positive.int();
const moveBase = {
  id: contentId,
  /** 준비하는 동안 머리 위에 뜨는 이름 */
  name,
  /** 준비 시간. 이 동안 위험한 곳이 바닥에 보인다 */
  windup: ms,
  /** 끝난 뒤 멈춰 있는 시간 */
  recover: ms,
  /** 멈춰 있는 동안 빈틈인지(받는 피해가 커진다) */
  open: z.boolean().optional(),
};
const duelMoveSchema = z.discriminatedUnion('kind', [
  /** 제자리에서 둘레를 후려친다 */
  z.strictObject({ kind: z.literal('swipe'), ...moveBase, radius: positive, damage }),
  /** 던지기: count개를 spread(도) 너비로 펼쳐 던진다. 360이면 사방으로 */
  z.strictObject({
    kind: z.literal('throw'),
    ...moveBase,
    count: positive.int(),
    spread: z.number().min(0).max(360),
    speed: positive,
    damage,
    emoji,
  }),
  /** 덮치기: 준비를 시작할 때 플레이어가 있던 곳으로 뛴다 */
  z.strictObject({ kind: z.literal('leap'), ...moveBase, radius: positive, air: ms, damage }),
  /** 돌진: 곧장 달려 벽에 부딪힌다. bounces만큼 튕기고, 마지막 벽에서 stun 동안 비틀거린다 */
  z.strictObject({
    kind: z.literal('charge'),
    ...moveBase,
    speed: positive,
    bounces: z.number().int().min(0).max(6),
    stun: ms,
    damage,
  }),
  /** 쉬기: 먹거나 숨을 고른다. heal은 다 쉬었을 때 채우는 체력 */
  z.strictObject({ kind: z.literal('rest'), ...moveBase, heal: positive.int().optional() }),
  /** 몸 말기: hold 동안 피해가 거의 안 들어가고 때린 쪽이 thorns를 받는다 */
  z.strictObject({ kind: z.literal('curl'), ...moveBase, hold: ms, thorns: damage }),
]);
const duelPhrase = z.strictObject({
  weight: positive,
  moves: z.array(contentId).min(1).max(6),
});
const strikeSchema = z.strictObject({
  damage,
  /** 몸 가장자리에서 닿는 거리 */
  reach: positive,
  /** 휘두르는 너비(도) */
  arc: z.number().min(10).max(360),
  /** 누른 뒤 맞는 순간까지, 다음 동작까지 */
  hitAt: ms,
  duration: ms,
  /** 적을 밀어내는 거리 */
  push: z.number().nonnegative(),
  /** 앞으로 내딛는 거리 */
  lunge: z.number().nonnegative().optional(),
  /** 웅크린 적을 뚫는다 */
  pierce: z.boolean().optional(),
  /** 준비 중인 적을 멈춰 세운다(비틀거리는 시간) */
  interrupt: ms.optional(),
});
export const combatSchema = z.strictObject({
  note,
  player: z.strictObject({
    radius: positive,
    speed: positive,
    /** 힘을 모으는 동안·휘두르는 동안의 빠르기 배율 */
    slow: ratio,
    /** 꾹 누르고 있으면 모아치기가 되는 시간 */
    chargeMs: ms,
    dash: z.strictObject({ speed: positive, ms, safeMs: ms, cooldownMs: ms }),
    /** 돌 던지기: 멀리서 조금 아프게. 먹거나 쉬는 적을 맞히면 회복하지 못한다 */
    throw: z.strictObject({ damage: positive, speed: positive, cooldownMs: ms, emoji }),
    /** 화약: 겨눈 자리에서 터져 둘레를 다치게 하고 준비하던 적을 멈춰 세운다(M5-04) */
    bomb: z.strictObject({
      damage: positive,
      radius: positive,
      speed: positive,
      stunMs: ms,
      emoji,
    }),
    /** 맞은 뒤 다시 맞지 않는 시간 */
    safeMs: ms,
    /** 빈틈에 때릴 때 피해 배율, 웅크린 적을 때릴 때 배율 */
    openMul: z.number().min(1).max(3),
    guardMul: ratio,
  }),
  weapons: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        desc: z.string().min(1).max(120),
        light: strikeSchema,
        heavy: strikeSchema,
      }),
    )
    .min(1),
  /** 장비 수준: 시험장에서만 고르는 묶음(정식 장비는 M5-03) */
  gears: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        desc: z.string().min(1).max(120),
        hp: damage,
        attackMul: positive,
      }),
    )
    .min(1),
  /** 싸움 중에 먹는 것 */
  food: z.strictObject({ name, emoji, count: z.number().int().min(0), heal: damage }),
  enemies: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        level: z.string().min(1).max(10),
        desc: z.string().min(1).max(120),
        winText: z.string().min(1).max(80),
        loseText: z.string().min(1).max(80),
        hp: damage,
        radius: positive,
        speed: positive,
        /** 행동 사이에 걸어 다니는 시간 */
        gapMs: ms,
        moves: z.array(duelMoveSchema).min(1),
        /** 이어서 하는 행동 묶음. 순서가 늘 같아 버릇을 읽을 수 있다 */
        phrases: z.array(duelPhrase).min(1),
        /** 체력이 이 비율 이하이면 다음 묶음부터 rage를 쓴다 */
        rage: z.strictObject({ below: ratio, phrases: z.array(duelPhrase).min(1) }).optional(),
      }),
    )
    .min(1),
});
export type CombatConfig = z.infer<typeof combatSchema>;
export type CombatWeapon = CombatConfig['weapons'][number];
export type CombatStrike = CombatWeapon['light'];
export type CombatEnemy = CombatConfig['enemies'][number];
export type CombatMove = CombatEnemy['moves'][number];

// ── gear.json: 장비 강화와 대장장이 (M5-03, PLAN §4.9) ─────────
/** 강화 단계마다 드는 재료 수. 0이면 그 단계에는 안 든다 */
const upgradeMaterial = z.strictObject({
  item: contentId,
  qty: z.array(z.number().int().nonnegative()).min(1),
});
export const gearSchema = z.strictObject({
  note,
  upgrade: z.strictObject({
    /** 단계마다 드는 돈 ÷ 장비 값 */
    moneyRatio: z.array(positive).min(1),
    /** 장비 칸 → 한 단계에 오르는 비율 */
    rate: z.record(contentId, positive),
    /** 장비 칸 → 장비 단계(1부터) → 재료 */
    materials: z.record(contentId, z.array(z.array(upgradeMaterial).min(1)).min(1)),
  }),
  /** 벼린 장비의 품질 한 단계에 오르는 비율 */
  qualityRate: positive,
  /** 대장장이가 있는 지역과 다룰 수 있는 장비 단계 */
  smiths: z
    .array(z.strictObject({ region: contentId, maxTier: z.number().int().positive() }))
    .min(1),
  /** 무기에 새기는 버릇(M8-01). 하나만 새길 수 있고 다시 새기면 바뀐다 */
  engrave: z.strictObject({
    slot: contentId,
    /** 드는 돈 ÷ 무기 값, 재료 */
    moneyRatio: positive,
    items: z.array(z.strictObject({ item: contentId, qty: z.number().int().positive() })),
    traits: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          emoji,
          desc: z.string().min(1).max(60),
          /** 싸움에 곱하는 배율: 모으는 시간, 모아치기 피해, 돌 피해, 돌 쉬는 시간 */
          mods: z.strictObject({
            charge: positive.optional(),
            heavy: positive.optional(),
            throw: positive.optional(),
            throwCooldown: positive.optional(),
          }),
        }),
      )
      .min(2),
  }),
});
export type GearConfig = z.infer<typeof gearSchema>;
export type TraitDef = GearConfig['engrave']['traits'][number];

// ── jobs/explore.json: 탐험 (M5-04, PLAN §4.9) ───────────────
const lootRange = z.strictObject({ item: contentId, qty: range(z.number().int().nonnegative()) });
const exploreRoomSchema = z.discriminatedUnion('kind', [
  /** 싸움터: 적 하나를 쫓아내야 나갈 수 있다. hp·damage는 적의 체력·피해 배율 */
  z.strictObject({
    id: contentId,
    kind: z.literal('fight'),
    foe: contentId,
    hp: positive,
    damage: positive,
    loot: z.array(lootRange).min(1),
  }),
  /** 줍는 곳: 덤불·바위를 쳐서 물건을 꺼낸다. 자리마다 loot 하나(비중) */
  z.strictObject({
    id: contentId,
    kind: z.literal('gather'),
    art: z.enum(['bush', 'rock']),
    nodes: range(z.number().int().min(1).max(8)),
    loot: z
      .array(
        z.strictObject({
          item: contentId,
          weight: positive,
          qty: range(z.number().int().positive()),
        }),
      )
      .min(1),
  }),
  /** 모닥불: 한 번 쉬어 체력을 채운다 */
  z.strictObject({ id: contentId, kind: z.literal('rest') }),
]);
export const exploreSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  toolSlot: contentId,
  round: z.strictObject({ hours: z.number().int().positive() }),
  params: z.strictObject({
    /** 가방에 넣을 수 있는 먹을 것·화약 수 */
    packFood: z.number().int().positive(),
    packBombs: z.number().int().nonnegative(),
    bombItem: contentId,
    /** 모닥불에서 차는 체력(최대 체력의 비율) */
    restHeal: ratio,
    /** 마지막 갈림길에 희귀 재료가 있을 확률과, 늦어도 몇 번째에는 반드시 있는지 */
    rareChance: ratio,
    rareBy: z.number().int().positive(),
    /** 우두머리에게 질 때마다 다음 우두머리의 체력·피해가 주는 비율과 그 한도(이기면 처음으로) */
    tireStep: ratio,
    tireMax: ratio,
    /** 살피가 알려 준 숨은 자리(M8-01): 자리 수, 그 산길 물건이 나오는 개수 배율, 희귀 재료가 있을 확률 */
    secret: z.strictObject({
      nodes: range(z.number().int().min(1).max(8)),
      qtyMul: z.number().int().positive(),
      rareChance: ratio,
    }),
  }),
  /** 탐험에서 먹을 수 있는 것과 차는 체력 */
  foods: z.array(z.strictObject({ item: contentId, heal: z.number().int().positive() })).min(1),
  sites: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        theme: z.enum(['wood', 'mist', 'cave', 'night']),
        region: contentId,
        unlock: conditionSchema,
        desc: z.string().min(1).max(120),
        /** 희귀 재료 */
        rare: contentId,
        rooms: z.array(exploreRoomSchema).min(1),
        /** 갈림길: 길 수, 방 ID → 비중, 늘 있는 방 */
        stages: z
          .array(
            z.strictObject({
              count: range(z.number().int().min(1).max(3)),
              rooms: z.record(contentId, positive),
              always: contentId.optional(),
            }),
          )
          .min(1)
          .max(5),
        /** 맨 끝 우두머리. 이길 때마다 희귀 재료 하나와 loot */
        boss: z.strictObject({
          foe: contentId,
          hp: positive,
          damage: positive,
          loot: z.array(lootRange),
        }),
        /** 우두머리를 처음 쫓아내면 늘 얻는 효과 */
        reward: z.strictObject({ effects: z.array(effectSchema), text: z.string().min(1).max(80) }),
      }),
    )
    .min(1),
});
export type ExploreConfig = z.infer<typeof exploreSchema>;
export type ExploreSite = ExploreConfig['sites'][number];
export type ExploreRoom = ExploreSite['rooms'][number];

// ── pets.json: 동료 (M5-05, PLAN §4.9) ──────────────────────
/** 단계(1~5)마다의 값 */
const byLevel = z.array(z.number().nonnegative()).min(1);
export const petSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** 우는 소리 */
  sound: z.string().min(1).max(10),
  desc: z.string().min(1).max(100),
  /** 만나는 갈림길(0부터)과, 친해지기까지 먹이를 줄 횟수 */
  meet: z.strictObject({
    site: contentId,
    fork: z.number().int().nonnegative(),
    gifts: z.number().int().min(1).max(5),
  }),
  /** 좋아하는 것: 시장 분류 또는 물건 */
  likes: z.strictObject({ categories: z.array(key), items: z.array(contentId) }),
  /** 전투 재주. power의 뜻은 종류마다 다르다(core/duel) */
  trick: z.strictObject({
    kind: z.enum(['bark', 'splash', 'swirl', 'dig', 'ram']),
    name,
    desc: z.string().min(1).max(60),
    cooldownMs: byLevel,
    ms: byLevel,
    power: byLevel,
  }),
  /**
   * 마을 도움. pay = 보수 +비율, extra = 판이 끝나고 얻은 것 하나를 더 가져올 확률,
   * harvest = 거두는 양 +비율, news = 날마다 알려 주는 다른 지역 시세 가짓수
   */
  help: z.strictObject({
    kind: z.enum(['pay', 'extra', 'harvest', 'news']),
    jobs: z.array(contentId),
    rate: byLevel,
    desc: z.string().min(1).max(60),
  }),
});
export type PetDef = z.infer<typeof petSchema>;
export type PetWay = z.infer<typeof petsSchema>['ways']['kinds'][number];
export type PetTrickKind = PetDef['trick']['kind'];
/** 별식 등급 두 단계의 배율 */
const wayRanks = z.tuple([positive, positive]);
export const petsSchema = z.strictObject({
  note,
  /** 단계 2부터: 그 단계가 되는 데 먹일 밥값(기준가)의 누적 합 */
  grow: z.array(positive).min(1),
  /** 동료 마당. 첫 번째는 처음 모습 */
  yard: z
    .array(
      z.strictObject({ name, emoji, price: money, share: ratio, desc: z.string().min(1).max(60) }),
    )
    .min(1),
  /**
   * 별식(M8-02c): minTier 등급부터의 음식을 minLevel 단계부터 먹이면 자라는 방향이 정해진다.
   * power·ms·cooldown은 싸움 재주, help는 마을 도움에 곱하는 값([귀한 음식, 그보다 좋은 음식])
   */
  ways: z.strictObject({
    minTier: z.number().int().min(0),
    minLevel: z.number().int().positive(),
    kinds: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          emoji,
          desc: z.string().min(1).max(60),
          color,
          size: positive,
          power: wayRanks,
          ms: wayRanks,
          cooldown: wayRanks,
          help: wayRanks,
        }),
      )
      .min(1),
  }),
  pets: z.array(petSchema).min(1),
});
export type PetsConfig = z.infer<typeof petsSchema>;

// ── works.json: 설비와 마을 사업 (M6-01·M6-02, PLAN §4.4) ─────
export const worksSchema = z.strictObject({
  note,
  /** 사업소가 있는 지역. 설비를 사고 출자하는 곳 */
  region: contentId,
  unlock: conditionSchema,
  assets: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        desc: z.string().min(1).max(90),
        price: money,
        /** 밤마다 내는 유지비 */
        upkeep: money,
        unlock: conditionSchema,
        effects: z.array(effectSchema),
        /** 일터를 키운다: 한 사람 생산 배율과 자원량 배율 */
        site: z.strictObject({ id: contentId, output: positive, capacity: positive }).optional(),
        /** 밤마다 이 지역 창고로 들여온다(자리가 있는 만큼) */
        make: z
          .strictObject({
            region: contentId,
            items: z
              .array(z.strictObject({ item: contentId, qty: z.number().int().positive() }))
              .min(1),
          })
          .optional(),
        /** 밤마다 저절로 만든다: 앞의 레시피부터, 모두 합쳐 batches묶음까지 */
        auto: z
          .strictObject({
            recipes: z.array(contentId).min(1),
            batches: z.number().int().positive(),
          })
          .optional(),
      }),
    )
    .min(1),
  projects: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        desc: z.string().min(1).max(90),
        /** 완공되면 달라지는 것 */
        result: z.string().min(1).max(90),
        unlock: conditionSchema,
        money,
        /** 함께 내는 물건: 물건 하나 또는 분류의 아무 물건, quality 이상 */
        needs: z
          .array(
            z.strictObject({
              item: contentId.optional(),
              category: key.optional(),
              /** 분류로 받을 때 화면에 보일 이름과 그림 */
              name: name.optional(),
              emoji: emoji.optional(),
              quality: z.number().int().nonnegative(),
              qty: z.number().int().positive(),
            }),
          )
          .max(4),
        /** 공사 일수 */
        days: z.number().int().positive(),
        effects: z.array(effectSchema),
        /** 있으면 효과가 완공 뒤 이만큼만 이어진다(잔치) */
        lastDays: z.number().int().positive().optional(),
        /** 밤마다 들어오는 배당 */
        dividend: z.number().int().nonnegative(),
        /** 마지막 사업: 완공하면 엔딩 */
        finale: z.boolean().optional(),
      }),
    )
    .min(1),
});
export type WorksConfig = z.infer<typeof worksSchema>;
export type AssetDef = WorksConfig['assets'][number];
export type ProjectDef = WorksConfig['projects'][number];

// ── happenings.json: 오늘의 일 (M8-01, PLAN §4.12) ─────────────

const point = z.tuple([z.number(), z.number()]);
const gifts = z
  .array(
    z.strictObject({
      unlock: conditionSchema.optional(),
      items: z
        .array(z.strictObject({ item: contentId, qty: z.number().int().positive() }))
        .min(1)
        .max(3),
    }),
  )
  .min(1);
export const happeningSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** 아침에 들리는 말. 마을 사람들도 이 말을 한다 */
  news: z.string().min(1).max(60),
  weight: positive,
  unlock: conditionSchema.optional(),
  /** 어제 날씨가 이 가운데 하나여야 한다 */
  after: z.array(contentId).optional(),
  /** 오늘 날씨가 이러면 생기지 않는다 */
  not: z.array(contentId).optional(),
  /** 이 사건이 시작하는 날에는 이 일이 생긴다 */
  event: contentId.optional(),
  /** 지역 ID → 그림이 놓이는 자리. places는 까치가 옮겨 앉는 지붕 */
  spots: z.record(contentId, z.strictObject({ at: point, places: z.array(contentId).optional() })),
  play: z.discriminatedUnion('kind', [
    /** 고기 떼: 물속 그림자(작은 것부터). lean이 클수록 센 고기, reach는 그림자 반쪽 너비 */
    z.strictObject({
      kind: z.literal('school'),
      zones: z.array(contentId).min(1),
      shadows: z.array(z.strictObject({ lean: z.number().nonnegative(), reach: ratio })).min(1),
    }),
    /** 물 새는 굴: 아래 줄부터 잠긴다. floodRows는 끝까지 캤을 때 잠기는 줄의 비율 */
    z.strictObject({
      kind: z.literal('leak'),
      layers: z.array(contentId).min(1),
      floodRows: ratio,
      extraOre: count,
    }),
    /** 급한 이삿짐: extra개 더 쌓인 짐에서 골라 싣는다 */
    z.strictObject({
      kind: z.literal('moving'),
      errands: z.array(contentId).min(1),
      extra: count,
      kinds: z.record(
        z.enum(['plain', 'heavy', 'fragile']),
        z.strictObject({ weight: positive, share: positive, pay: positive }),
      ),
    }),
    /** 비 갠 뒤 버섯: 마을 어귀의 patch송이와, 탐험지 fork번째 갈림길의 새 길 */
    z.strictObject({
      kind: z.literal('mushroom'),
      item: contentId,
      patch: count,
      site: contentId,
      fork: z.number().int().nonnegative(),
      nodes: range(count),
    }),
    /** 떠돌이 장수: tiers[k] 물건을 받고 tiers[k+1] 물건을 준다. base는 등급별 첫 거래의 값어치 */
    z.strictObject({
      kind: z.literal('barter'),
      tiers: z.array(z.array(contentId).min(1)).min(2),
      gain: z.number().min(1),
      /** 한 번에 오가는 개수의 대략적인 위쪽 끝 */
      maxQty: z.number().int().positive(),
      base: z.array(positive).min(1),
    }),
    /** 까치 도둑: pet과 함께면 알아서 물어 온다 */
    z.strictObject({
      kind: z.literal('magpie'),
      pet: contentId,
      gifts,
      reputation: z.number().int().nonnegative(),
    }),
    /** 달아난 송아지: pen까지 몰면 된다 */
    z.strictObject({
      kind: z.literal('calf'),
      pen: point,
      gifts,
      reputation: z.number().int().nonnegative(),
    }),
    /** 떠내려온 궤짝: 막대로 hits번 쳐서 연다 */
    z.strictObject({ kind: z.literal('crate'), hits: count, gifts }),
  ]),
});
export const happeningsSchema = z.strictObject({
  note,
  /** 이날부터 생긴다 */
  fromDay: count,
  /** 며칠 안에는 같은 일이 다시 생기지 않는다 */
  noRepeat: z.number().int().nonnegative(),
  kinds: z.array(happeningSchema).min(1),
});
export type HappeningsConfig = z.infer<typeof happeningsSchema>;
export type HappeningDef = HappeningsConfig['kinds'][number];
export type HappeningPlay = HappeningDef['play'];

// ── neighbors.json: 이웃 (M8-01, PLAN §4.12) ─────────────────
const line = z.string().min(1).max(80);
export const neighborSchema = z.strictObject({
  id: contentId,
  name,
  /** 하는 일 */
  title: name,
  emoji,
  look: lookSchema,
  /** 다니는 마을과 길 */
  region: contentId,
  path: z.array(point).min(2),
  /** 마을에 나타나는 때 */
  unlock: conditionSchema,
  /** 명성이 오르면 함께 좋아하는 분야(M8-07e). null이면 장사 평판을 본다 */
  field: z.nullable(contentId),
  /** 보여 주면 좋아하는 귀한 것의 분류 */
  loves: z.array(key).min(1),
  /** 이 이웃과 이어진 게시판 의뢰인 */
  clients: z.array(contentId).min(1),
  /** 차례로 이어지는 부탁. 다음 부탁은 하루 지난 뒤에 말한다 */
  favors: z
    .array(
      z.strictObject({
        ask: line,
        /** 물건마다 items 가운데 아무거나 섞어 qty개 */
        needs: z
          .array(z.strictObject({ items: z.array(contentId).min(1), qty: count }))
          .min(1)
          .max(3),
        /** 동료를 데리고 와야 한다 */
        withPet: z.boolean().optional(),
        /** 이 부탁을 들은 뒤 그 산길에서 찾을 수 있는 잃은 물건 */
        lost: z.strictObject({ item: contentId, site: contentId }).optional(),
        thanks: line,
      }),
    )
    .min(1),
  /** 다 들어주면 늘 얻는 것 */
  reward: z.strictObject({
    name,
    emoji,
    text: line,
    effects: z.array(effectSchema).min(1),
  }),
  /** 하트마다 들려주는 것(M8-07e). gift가 있으면 그때부터 늘 도와준다 */
  hearts: z.array(
    z.strictObject({
      text: line,
      gift: z.strictObject({ name, effects: z.array(effectSchema).min(1) }).optional(),
      /** 함께 들려주는 전설 실마리: 전설마다 아직 모르는 것 하나(M8-07f) */
      clues: z.array(contentId).optional(),
    }),
  ),
  /** 부탁이 없는 날 하는 말 / 다 들어준 뒤에 하는 말 */
  later: z.array(line).min(1),
  friend: z.array(line).min(1),
});
export const neighborsSchema = z.strictObject({
  note,
  /** 호감(M8-07e). 오르기만 한다 */
  bond: z.strictObject({
    favor: count,
    quest: count,
    /** 그 분야 명성(없으면 장사 평판)이 한 단 오를 때 */
    fame: count,
    /** 귀한 것을 처음 보여 줄 때(종류마다 한 번) */
    show: count,
    /** 하트가 차는 호감 */
    hearts: z.array(count).min(1),
  }),
  people: z.array(neighborSchema).min(1),
});
export type NeighborsConfig = z.infer<typeof neighborsSchema>;
export type NeighborDef = NeighborsConfig['people'][number];
export type FavorDef = NeighborDef['favors'][number];

// ── cooking.json: 요리 (M8-02b, PLAN §4.15) ─────────────────
/** 등급마다의 값 */
const perTier = z.array(z.number().nonnegative()).min(1);
export const cookingSchema = z.strictObject({
  note,
  unlock: conditionSchema,
  /** 한 번에 넣는 재료 수 */
  slots: count,
  /** 불 보기(한 틱 = 1/60초). bonus = 만점일 때 더 쳐 주는 재료 값, auto = 맡겨 둘 때의 점수 */
  fire: z.strictObject({
    ticks: count,
    up: positive,
    down: positive,
    drag: z.number().positive().max(1),
    band: z.number().positive().max(0.5),
    need: z.number().positive().max(1),
    bonus: z.number().nonnegative(),
    auto: z.number().min(0).max(1),
  }),
  groups: z
    .array(
      z.strictObject({
        id: key,
        name,
        emoji,
        categories: z.array(key),
        items: z.array(contentId),
      }),
    )
    .min(1),
  /** 재료 값의 합이 min 이상이면 그 등급 */
  tiers: z
    .array(
      z.strictObject({
        name,
        min: z.number().int().min(0),
        /** 이 등급의 음식에 붙는 등급 빛깔(M8-07a) */
        rarity: gradeKind.optional(),
      }),
    )
    .min(1),
  dishes: z
    .array(
      z.strictObject({
        item: contentId,
        /** 동료에게 먹이면 자라는 방향(pets.json ways) */
        way: contentId,
        /** 종류 → 적어도 몇 개 */
        needs: z.record(key, count),
        desc: z.string().min(1).max(60),
        effects: z
          .array(
            z.union([
              z.strictObject({ stat: statId, add: perTier }),
              z.strictObject({ stat: statId, mul: perTier }),
            ]),
          )
          .min(1),
      }),
    )
    .min(1),
});
export type CookingConfig = z.infer<typeof cookingSchema>;
export type DishDef = CookingConfig['dishes'][number];
export type GroupDef = CookingConfig['groups'][number];

// ── rarity.json: 등급과 귀한 것 (M8-07a, LOOP §1) ──────────
export const raritySchema = z.strictObject({
  note,
  /** 낮은 등급부터. 테두리 점 수 = 순서 */
  grades: z
    .array(z.strictObject({ id: z.union([z.literal('common'), gradeKind]), name, color }))
    .length(5),
  rare: z.strictObject({ base: share, perLuck: share, max: share, firstBy: count }),
  epic: z.strictObject({
    base: share,
    perLuck: share,
    max: share,
    /** 못 만난 판마다 더하는 확률 */
    perMiss: share,
    unlock: conditionSchema,
  }),
  /** 노가다 → 운 능력치 */
  luck: z.record(contentId, statId),
  /** 빠른 작업의 레어 확률 = 직접 한 판의 몇 배 */
  quickShare: share,
  /** 밭: 한 칸의 확률 = 한 판의 몇 배, 돌봄 평균이 이만큼은 되어야 열린다 */
  farm: z.strictObject({ plotShare: share, minCare: share }),
  /** 공방: 이 품질부터 하나가 더 좋은 품질로 나온다(market.json quality의 순번) */
  workshop: z.strictObject({
    minQuality: count,
    quality: z.strictObject({ rare: count, epic: count }),
  }),
  /** 낚시: 빛나는 그림자의 크기, 에픽 고비(감은 정도가 at을 넘을 때마다) */
  fishing: z.strictObject({
    reach: positive,
    rush: z.strictObject({
      at: z.array(share).min(1),
      warnSec: positive,
      holdSec: positive,
      /** 고비 동안 1초에 오르는 장력, 풀려 나가는 감은 정도 */
      pull: positive,
      slip: positive,
      /** 전설은 고비가 더 많다(M8-07f) */
      legendAt: z.array(share).min(1),
    }),
  }),
  /** 광맥: 에픽 원석이 걸친 칸 수 */
  mining: z.strictObject({ epicCells: count }),
  /** 물질: 이 줄부터 아래에 있다 */
  dive: z.strictObject({ minRow: z.strictObject({ rare: count, epic: count }) }),
  /** 집 전시대(M8-07e): 올려 둔 것이 그 일의 귀한 것 운에 더하는 값 */
  shelf: z.strictObject({ rare: positive, epic: positive, legend: positive, mythic: positive }),
  /** 가진 귀한 것을 보고 찾아오는 의뢰인: 물건마다 하루에 오는 확률 */
  /** 이어짐 검사(LOOP §12): 귀한 물건마다 쓸 곳, 일마다 운을 올릴 길이 적어도 몇 가지인지 */
  links: z.strictObject({ itemUses: count, luckSources: count }),
  collector: z.strictObject({
    client: contentId,
    template: contentId,
    chance: share,
    days: count,
    rewardMul: z.tuple([positive, positive]),
  }),
  finds: z
    .array(
      z.strictObject({
        item: contentId,
        sites: z.array(contentId).min(1),
        /** 낚시: 고기의 힘 */
        power: count.optional(),
      }),
    )
    .min(1),
});
export type RarityConfig = z.infer<typeof raritySchema>;
export type FindDef = RarityConfig['finds'][number];

// ── level.json: 내 레벨과 스탯 (M8-07b, LOOP §4.1) ──────────
export const levelSchema = z.strictObject({
  note,
  /** 다음 레벨까지 = base + perLevel × 지금 레벨 */
  next: z.strictObject({ base: count, perLevel: count }),
  xp: z.strictObject({
    /** 못한 판 ~ 잘한 판 */
    round: z.tuple([count, count]),
    quick: count,
    quest: z.strictObject({ base: count, perGrade: count, max: count }),
    happening: count,
    fight: count,
    boss: count,
    /** 처음 해 본 것(새 물건·음식·동료) */
    first: count,
  }),
  stats: z
    .array(
      z.strictObject({
        id: z.enum(['might', 'body', 'nimble', 'craft', 'eye']),
        name,
        emoji,
        color,
        /** 한 점마다 좋아지는 것(화면 문구) */
        lines: z.array(z.string().min(1)).min(1),
        per: z
          .array(
            z.union([
              z.strictObject({ stat: statId, mul: positive, cap: positive.optional() }),
              z.strictObject({ stat: statId, add: positive, cap: positive.optional() }),
            ]),
          )
          .min(1),
        talents: z
          .array(
            z.strictObject({
              at: count,
              name,
              desc: z.string().min(1),
              effects: z.array(effectSchema).min(1),
            }),
          )
          .min(1),
      }),
    )
    .length(5),
});
export type LevelConfig = z.infer<typeof levelSchema>;
export type SelfStatDef = LevelConfig['stats'][number];
export type SelfStat = SelfStatDef['id'];
export type TalentDef = SelfStatDef['talents'][number];

// ── fame.json: 분야 명성과 비법 행위 (M8-07d, LOOP §4) ──────
const fameByGrade = z.strictObject({ rare: count, epic: count, legend: count, mythic: count });
export const fameSchema = z.strictObject({
  note,
  points: z.strictObject({
    /** 그 종류를 처음 손에 넣음 / 또 손에 넣음 */
    first: fameByGrade,
    again: fameByGrade,
    /** 품질 좋은 공방 판, 그 분야 의뢰, 우두머리를 이김 */
    fine: count,
    quest: count,
    boss: count,
  }),
  /** 공방 판이 자랑거리가 되는 품질(market.json quality의 순번) */
  fineQuality: count,
  /** 처음이 아닌 자랑이 분야마다 하루에 올리는 최대 */
  repeatPerDay: count,
  tiers: z
    .array(
      z.strictObject({
        /** {0} = 분야 이름 */
        title: name,
        min: count,
        /** 이름 보고 온 의뢰: 분야마다 하루에 붙을 확률, 보수 배율 */
        offer: z.strictObject({ chance: share, rewardMul: positive }),
      }),
    )
    .length(4),
  fields: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        color,
        jobs: z.array(contentId),
        /** 이 분류의 물건을 바라는 의뢰가 이 분야의 일이다 */
        categories: z.array(z.string().min(1)).min(1),
        /** 1단부터 차례로 배우는 비법 행위. 그 놀이가 생기는 단계에 늘어난다 */
        tricks: z
          .array(z.strictObject({ name, desc: z.string().min(1) }))
          .min(1)
          .max(3),
      }),
    )
    .length(6),
});
export type FameConfig = z.infer<typeof fameSchema>;
export type FameField = FameConfig['fields'][number];

// ── legends.json: 전설 찾기 (M8-07f, LOOP §2) ───────────────
const sentence = z.string().min(1);
export const legendsSchema = z.strictObject({
  note,
  /** 도감에서 전설을 얻는 곳으로 적히는 이름 */
  book: z.strictObject({ name: sentence }),
  /** 세 조건이 맞을 때 만날 확률, 못 만날 때마다 더하는 확률 */
  chance: z.strictObject({ base: share, perMiss: share }),
  /** 그 분야의 명성이 이 단에 오르면 전설마다 실마리 하나 */
  fame: z.array(count).min(1),
  /** 이 단에 오르면 그 분야 전설의 남은 실마리를 모두 안다. 명성만으로도 끝까지 모인다 */
  fameAll: count,
  legends: z
    .array(
      z.strictObject({
        id: contentId,
        item: contentId,
        job: contentId,
        /** 자리. 밭은 자리 대신 plots(같은 작물을 함께 거두는 칸 수) */
        site: contentId.optional(),
        plots: count.optional(),
        /** 낚시: 고기의 힘 */
        power: count.optional(),
        /** 나타나는 거리(없으면 아무 데나) */
        reach: z.tuple([share, share]).optional(),
        when: z.strictObject({
          moon: z.enum(['full', 'new']).optional(),
          weather: contentId.optional(),
          rainbow: z.literal(true).optional(),
          fromHour: count.optional(),
        }),
        how: z.union([
          z.strictObject({ bait: contentId }),
          z.strictObject({ trick: count }),
          z.strictObject({ moss: z.literal(true), care: share }),
          /** 숨을 이 비율보다 많이 남기고 row째 줄의 문에 들어간다 */
          z.strictObject({ breath: share, row: count }),
        ]),
        /** 소문·자리·때·방법 */
        clues: z.array(sentence).length(4),
        /** 다 모으면 그대로 적히는 자리·때·방법 */
        exact: z.array(sentence).length(3),
        omen: sentence,
        /** 자리·때·방법만 어긋났을 때 하는 말 */
        miss: z.array(sentence).length(3),
      }),
    )
    .min(1),
});
export type LegendsConfig = z.infer<typeof legendsSchema>;
export type LegendDef = LegendsConfig['legends'][number];

// ── maps.json: 걸어 다니는 마을 지도 (MV, PLAN §4.7) ──────────

const rect = { x: z.number(), y: z.number(), w: positive, h: positive };

/** 장소에서 여는 창. site는 노가다 자리·가게 자리 ID(travel은 가는 지역) */
export const placeWindowSchema = z.strictObject({
  type: z.enum([
    'home',
    'fishing',
    'mining',
    'dive',
    'carry',
    'stall',
    'market',
    'tools',
    'bank',
    'hall',
    'board',
    'workshop',
    'farm',
    'shop',
    'workers',
    'travel',
    'trail',
    'field',
    'smith',
    'yard',
    'works',
    'kitchen',
  ]),
  site: contentId.optional(),
});
export type PlaceWindow = z.infer<typeof placeWindowSchema>;

export const placeSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  window: placeWindowSchema,
  /** 서서 일을 하는 자리 */
  at: point,
  art: z.strictObject({
    kind: z.enum([
      'house',
      'hall',
      'shop',
      'bank',
      'stall',
      'cart',
      'board',
      'gate',
      'cave',
      'trail',
      'yard',
      'pile',
      'farm',
      'spot',
      'lighthouse',
      'ferry',
      'lot',
      'hearth',
    ]),
    ...rect,
    color: color.optional(),
  }),
  /** 장소 창 위쪽 그림 */
  scene: z.strictObject({
    back: z.enum(['room', 'home', 'market', 'road', 'cave', 'sea', 'field']),
    wall: color,
    shelf: z.array(emoji).max(6),
  }),
  /** 주인. pos가 있으면 마을에서도 그 자리에 서 있다 */
  keeper: z
    .strictObject({
      name,
      look: lookSchema,
      lines: z.array(z.string().min(1).max(60)).min(1),
      pos: point.optional(),
    })
    .optional(),
});
export type Place = z.infer<typeof placeSchema>;

/** 땅. 뒤에 적은 것이 앞의 것을 덮는다(바다 위의 부두) */
const areasSchema = z.array(
  z.strictObject({
    kind: z.enum(['hill', 'road', 'plaza', 'sand', 'sea', 'pier', 'stone', 'field']),
    ...rect,
  }),
);
const propsSchema = z.array(
  z.strictObject({
    kind: z.enum(['tree', 'pine', 'bamboo', 'bush', 'flower', 'rock', 'boat', 'well', 'lamp']),
    x: z.number(),
    y: z.number(),
  }),
);

export const mapsSchema = z.strictObject({
  note,
  walk: z.strictObject({
    speed: positive,
    radius: positive,
    /** 스틱을 끝까지 밀거나 글쇠로 걸을 때, 먼 곳을 눌러 저절로 갈 때의 빠르기 배율 */
    pushMul: positive,
    runMul: positive,
    roll: z.strictObject({ speed: positive, ms, cooldownMs: ms }),
  }),
  maps: z
    .array(
      z.strictObject({
        region: contentId,
        width: positive,
        height: positive,
        spawn: point,
        areas: areasSchema,
        props: propsSchema,
        places: z.array(placeSchema).min(1),
        /** 산 설비와 마을 사업이 보이는 자리(그림만, 막지 않는다) */
        works: z
          .array(
            z.strictObject({
              id: contentId,
              kind: z.enum([
                'ship',
                'cart',
                'greenhouse',
                'racks',
                'pier',
                'roof',
                'icehouse',
                'beacon',
                'lanterns',
              ]),
              ...rect,
            }),
          )
          .default([]),
        /** 바닷길이 열리는 날 드러나는 모랫길(M8-07c) */
        seaRoad: z.array(point).min(2).optional(),
        /** 고용한 일꾼이 서 있을 자리(일터 ID별) */
        crews: z.record(contentId, z.array(point).min(1)),
        /** 오가는 주민. marketDay면 장날에만 나온다 */
        walkers: z.array(
          z.strictObject({
            look: lookSchema,
            path: z.array(point).min(2),
            marketDay: z.boolean().optional(),
          }),
        ),
      }),
    )
    .min(1),
});
export type MapsConfig = z.infer<typeof mapsSchema>;
export type RegionMap = MapsConfig['maps'][number];

// ── fields.json: 마을 밖 필드 (M8-08, LOOP §5) ──────────────
/** 방 ID → 비중. 싸움과 줍는 곳의 내용(적 세기·전리품)은 explore.json 그 산길의 방에서 가져온다 */
const roomWeights = z.record(contentId, positive);
export const fieldsSchema = z.strictObject({
  note,
  params: z.strictObject({
    /** 드는 시간(분): 필드 한 칸 넘기, 보통 적과 싸우기, 우두머리 문 */
    crossMin: z.number().int().positive(),
    fightMin: z.number().int().positive(),
    doorMin: z.number().int().positive(),
    /** 저물어 걸어서 돌아오면 이튿날 늦게 시작하는 시간 */
    lateHours: z.number().int().positive(),
    /** 귀환 주문서와 보통 적이 떨어뜨릴 확률 */
    scroll: contentId,
    scrollChance: ratio,
  }),
  fields: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        theme: z.enum(['wood', 'mist', 'cave', 'night']),
        /** 이어지는 산길 기록(explore.json sites). 적·줍는 것·우두머리·희귀 재료가 거기 있다 */
        site: contentId,
        unlock: conditionSchema,
        width: positive,
        height: positive,
        spawn: point,
        areas: areasSchema,
        props: propsSchema,
        /** 이어진 곳(필드나 지역)과 그리로 나가는 자리 */
        exits: z.array(z.strictObject({ to: contentId, at: point })).min(1),
        fire: point,
        /** 날마다 나오는 적: 수, 방 비중, 어슬렁거리는 자리 */
        foes: z.strictObject({
          count: range(z.number().int().min(1).max(8)),
          rooms: roomWeights,
          spots: z.array(point).min(1),
        }),
        /** 날마다 나는 것: 수, 방 비중, 자리(남는 자리에 그날의 덤이 놓인다) */
        nodes: z.strictObject({
          count: range(z.number().int().min(1).max(12)),
          rooms: roomWeights,
          spots: z.array(point).min(1),
        }),
        /** 여기서 만나는 동료의 갈림길 번호(pets.json meet.fork)와 자리 */
        meets: z.strictObject({ forks: z.array(z.number().int().nonnegative()), at: point }),
        /** 희귀 재료가 있는 안쪽 필드 */
        deep: z.boolean().optional(),
        /** 우두머리가 있는 문. again = 이긴 뒤 다시 열리는 날수 */
        doors: z.array(
          z.strictObject({ id: contentId, at: point, again: z.number().int().positive() }),
        ),
      }),
    )
    .min(1),
});
export type FieldsConfig = z.infer<typeof fieldsSchema>;
export type FieldDef = FieldsConfig['fields'][number];

/** 검증 전 원본 파일 묶음. 키 = 파일 이름 */
export interface RawGameData {
  game: unknown;
  items: unknown;
  regions: unknown;
  grades: unknown;
  tools: unknown;
  stats: unknown;
  market: unknown;
  bank: unknown;
  world: unknown;
  quests: unknown;
  reputation: unknown;
  mastery: unknown;
  farm: unknown;
  shop: unknown;
  workers: unknown;
  combat: unknown;
  gear: unknown;
  pets: unknown;
  works: unknown;
  happenings: unknown;
  neighbors: unknown;
  cooking: unknown;
  rarity: unknown;
  level: unknown;
  fame: unknown;
  legends: unknown;
  maps: unknown;
  fields: unknown;
  jobs: {
    fishing: unknown;
    mining: unknown;
    carry: unknown;
    haggle: unknown;
    farmcare: unknown;
    workshop: unknown;
    explore: unknown;
    dive: unknown;
  };
}

export const FILE_SCHEMAS = {
  game: gameSchema,
  items: itemsSchema,
  regions: regionsSchema,
  grades: gradesSchema,
  tools: toolsFileSchema,
  stats: statsSchema,
  market: marketSchema,
  bank: bankSchema,
  world: worldSchema,
  quests: questsSchema,
  reputation: reputationSchema,
  mastery: masterySchema,
  farm: farmSchema,
  shop: shopSchema,
  workers: workersSchema,
  combat: combatSchema,
  gear: gearSchema,
  pets: petsSchema,
  works: worksSchema,
  happenings: happeningsSchema,
  neighbors: neighborsSchema,
  cooking: cookingSchema,
  rarity: raritySchema,
  level: levelSchema,
  fame: fameSchema,
  legends: legendsSchema,
  maps: mapsSchema,
  fields: fieldsSchema,
} as const;
