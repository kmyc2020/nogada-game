/**
 * 콘텐츠 데이터(JSON)의 zod 스키마.
 * 형식 검사만 한다. ID 참조·중복·순환 같은 파일 사이의 검사는 `validate.ts`가 한다.
 * 필드 설명의 원본은 이 파일의 주석이다(다른 문서에 또 적지 않는다).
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
  hat: z.enum(['none', 'straw', 'gat', 'scarf', 'helmet', 'horn']),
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
  | { door: string }
  | { project: string }
  | { sky: string }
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
    /** 이 돌문의 적을 이긴 적이 있다(M8-06b) */
    z.strictObject({ door: contentId }),
    /** 이 마을 사업이 완공되었다(M6-02) */
    z.strictObject({ project: contentId }),
    /** 오늘이 이 하늘의 날이다(M8-06d) */
    z.strictObject({ sky: contentId }),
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
    /** calendar.dayStartHour·dayEndHour: 하루 활동 시간(08~20 → 12시간) */
    dayStartHour: z.number().int().min(0).max(23),
    dayEndHour: z.number().int().min(1).max(24),
    /** 계절 하나의 일수 */
    seasonLength: z.number().int().positive(),
    /** `{ id, name, emoji, desc, prices[], catches[] }` 순서대로 돈다(M3-01). `desc`는 플레이어에게 보이는 계절 설명(필수). `prices[]`는 계절 시세 배율 `{ category, mul }`·`{ item, mul }`(겹치면 곱함, 시세 공식의 S). `catches[]`는 제철 어종 `{ item, mul }` — 그 계절에 시작한 낚시 판의 어종 가중치에 곱한다 */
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
    /** 시작 등급(첫 등급이어야 함) */
    gradeId: contentId,
    /** 시작 지역 */
    regionId: contentId,
    /** 처음 가진(장착한) 도구. 슬롯마다 하나 */
    tools: z.array(contentId),
  }),
  /** 순자산 계산 계수 (PLAN §4.6) */
  netWorth: z.strictObject({
    /** 재고 평가 = 시세 × 신선도 × 이 비율 */
    inventoryRatio: ratio,
    /** 도구 장부가 = 구입가 × 이 비율 */
    toolBookValueRatio: ratio,
  }),
  /** 치트(M9-32)를 켰을 때의 배율: 버는 돈·경험치와 숙련·치는 힘·체력·걷는 빠르기 */
  cheats: z.strictObject({
    earnMul: positive,
    xpMul: z.number().int().positive(),
    attackMul: positive,
    hpMul: positive,
    walkMul: positive,
  }),
});
export type GameConfig = z.infer<typeof gameSchema>;

// ── items.json ─────────────────────────────────────────────
/** 일반보다 높은 등급(M8-07a) */
const gradeKind = z.enum(['rare', 'epic', 'legend', 'mythic']);
export type Rarity = z.infer<typeof gradeKind>;

export const itemSchema = z.strictObject({
  /** id·name·emoji: ID, 표시 이름, 그림 */
  id: contentId,
  name,
  emoji,
  /** (선택) `#rrggbb`. 같은 그림을 쓰는 물건을 구분할 때 */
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
  /** 분류 보조(의뢰·사건 조건용) */
  tags: z.array(key),
  /** 특산물 분류라도 장터에서 팔지 않는다(직접 찾아야 한다) */
  wild: z.boolean().optional(),
  /** 남의 물건(이웃이 잃은 것). 팔 수 없고 도감·시세표에 오르지 않는다 */
  keep: z.boolean().optional(),
  /** 등급(rarity.json grades). 없으면 일반 */
  rarity: gradeKind.optional(),
  /** (선택) 더 쓰지 않음 */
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
  /** 해금 조건 */
  unlock: conditionSchema,
  /** 이 지역에서 할 수 있는 노가다 */
  jobs: z.array(contentId),
  /** 시장 분류별 지역 시세 배율(없으면 1) */
  priceMultipliers: z.record(key, positive),
  /** `{ to, hours, fare, farePerVolume }` 다른 지역으로 이동하는 데 드는 시간·기본 운임·실은 부피 1마다 더 내는 운임. 돌아오는 길이 반드시 있어야 한다. 시간·운임·적재량은 능력치 `travel.hoursCut`·`travel.fareMul`·`cargo.capacity`가 바꾼다 */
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
/*
 * grades.json 메모
 * - 승급 안내('오르면 열리는 것')는 데이터에서 자동으로 계산한다: 지역·노가다·자리·도구, 능력치 변화, 기능(은행 `bank.deposit.unlock`·정기예금·대출·의뢰 게시판·밭 `farm.json unlock`·가게 `shop.json unlock`·일꾼 `workers.json unlock`).
 * - 지금 G3(가게 주인) 조건: 순자산 4만 냥 **그리고** 완료한 의뢰 8건.
 */
export const gradesSchema = z.array(gradeSchema).min(1);
export type GradeDef = z.infer<typeof gradeSchema>;

// ── tools.json ─────────────────────────────────────────────
export const toolSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** 장착 슬롯 */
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
      /** 이 문의 보스를 한 번 이겨야 만들 수 있다(전설, M8-06b) */
      door: contentId.optional(),
    })
    .optional(),
  /** 깨어난 모습(M8-06d). 힘은 gear.json awake를 따른다. 전설 장비와 전설 작업 도구에만 있다 */
  awake: z.strictObject({ name, desc: z.string().min(1).max(120) }).optional(),
  /** 플레이어에게 보이는 설명: 이 도구가 무엇을 얼마나 좋게 하는지(M2-16) */
  desc: z.string().min(1).max(200),
  /** 가격(냥). 시작 지급 도구는 0 */
  price: money,
  /** 구매 가능 조건 */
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
/** 일옷 한 가지(M9-20b, IDEAS 31나): 모자·저고리·신 세 벌이고, 다 갖춰 입으면 full이 더 듣는다. 규칙은 core/outfit.ts */
const outfitPart = z.strictObject({
  name,
  emoji,
  price: z.number().int().positive(),
  effects: z.array(effectSchema).min(1),
});
export const outfitSchema = z.strictObject({
  id: contentId,
  job: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  look: z.strictObject({
    hat: z.enum(['cone', 'bamboo', 'towel', 'helmet', 'gat', 'scarf', 'fur']),
    shirt: color,
    trim: color,
    shoes: color,
  }),
  parts: z.strictObject({ hat: outfitPart, top: outfitPart, feet: outfitPart }),
  full: z.strictObject({
    desc: z.string().min(1).max(60),
    effects: z.array(effectSchema).min(1),
  }),
});
export type OutfitDef = z.infer<typeof outfitSchema>;
export type OutfitPart = keyof OutfitDef['parts'];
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
        /** 벗어 둘 수 있는 칸(방패·옷, M9-20b). 강화와 수리가 없다 */
        optional: z.literal(true).optional(),
        desc: z.string().min(1).max(200),
        note,
      }),
    )
    .min(1),
  tools: z.array(toolSchema).min(1),
  /** 마을에서 파는 소모품 `{ item, price, job, desc, unlock }`(M2-03). `desc`(필수)는 소모품 가게에 보이는 설명(어떻게 쓰고 무엇이 좋은지). 산 것은 재고에 들어가고 노가다에서 쓰면 줄어든다. `price`는 물건의 `basePrice`(되파는 기준가)보다 비싸야 하고, 물건은 상하지 않아야 한다 */
  supplies: z.array(supplySchema).default([]),
  /** 일옷. 도구점에서 판다 */
  outfits: z.array(outfitSchema).min(1),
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
/*
 * stats.json 메모
 * `{ id, name, default, unit?, note? }`. `src/core/statIds.ts`의 `STAT`에 있는 ID는 반드시 있어야 한다.
 * `storage.capacity`(M2-06)는 창고 칸 수다. 쓰는 칸 = 가진 물건의 `volume` × 수량의 합. 칸이 다 차면 장터 사들이기·소모품 사기·물건이 나오는 노가다(낚시·광맥)를 시작할 수 없다(이미 가진 물건을 버리지는 않는다).
 */
export const statsSchema = z.array(statSchema).min(1);
export type StatDef = z.infer<typeof statSchema>;

// ── market.json ────────────────────────────────────────────
/*
 * market.json 메모
 * `categories.<분류>`: `name`, 변동성 `volatility`(σ), 평균 회귀 속도 `meanReversion`(θ)
 * `freshness.<유형>`: `multipliers[]`는 경과 일수별 가격 배율(커질 수 없음). 배열 길이를 넘기면 상한다
 */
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
  /** 장날: `interval`일마다, `firstDay`부터. 시세 배율 `priceMultiplier`, 깊이 배율 `depthMultiplier` */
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
/*
 * bank.json 메모
 * 예금 한도는 능력치 `bank.depositCap`(등급 효과로 늘어남)이 정한다. 자유예금과 정기예금 원금의 합이 이 한도를 넘을 수 없다.
 * 대출 한도 = 순자산(대출을 뺀 값) × 능력치 `bank.loanRatio`(등급 효과, G3 0.5) × 신용 `capMul` — 갚을 돈(원금 + 쌓인 이자)의 상한. 밤마다 `floor(원금 × (dailyRate + rateAdd))`가 이자로 쌓이고(정산 리포트에 비용으로 셈), 갚을 때는 이자부터 깎는다. 기한 밤까지 다 갚지 않으면 신용 한 단계 내림·기한을 `termDays` 미룸(압류·게임 오버 없음). 하룻밤 이상 빌린 대출을 연체 없이 다 갚으면 신용 한 단계 오름.
 * 정기예금 이자는 단리로 만기에 한 번: `floor(원금 × 하루 이율 × 기간)`. 가입한 날을 1일째로 세어 `기간`일째 밤 정산에서 원금과 이자를 현금으로 받는다. 이율·기간은 가입할 때 계좌에 적어 두므로(저장 v2의 `bank.terms[]`) 나중에 데이터를 바꿔도 이미 든 계좌는 그대로다. 중도 해지는 원금만 돌려준다. 저장 파일이 참조하는 상품 ID는 지우지 않는다.
 */
export const bankSchema = z.strictObject({
  deposit: z.strictObject({
    /** 자유예금 해금 조건 */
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
    /** `{ id, name, days, dailyRate }`. ID 접두어 `term.`. 기간이 짧은 순서로, 길수록 이율이 같거나 높아야 하고, 모든 이율이 자유예금의 가장 높은 이율보다 높아야 한다(검증) */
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
    /** `start`(처음 신용 단계 번호), `tiers[]`(낮은 단계부터 `{ id, name, rateAdd, capMul, note }` — 이율 가산·한도 배율). 모든 단계의 이율(dailyRate + rateAdd)이 예금·정기예금의 가장 높은 이율보다 높아야 한다(검증 — 빌려서 맡기기만 해도 돈이 붙지 않게) */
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
/*
 * quests.json 메모
 * 게시판은 저장 시드와 날짜로 정해지고 저장하지 않는다. 맡은 의뢰만 내용(수량·보수·기한)을 저장에 적어 둔다(저장 v3 `quests.active[]`) — 데이터를 바꿔도 이미 맡은 의뢰는 그대로다.
 * - `region`: 게시판이 있는 지역. 여기서만 맡고 납품하고, 보수도 이 지역 기준가로 정한다(M4-01). 밭도 `farm.json region`에서만 심고 거둔다.
 * - 보수 = 수량 × 지역 기준가(시세 변동·사건과 무관) × 배율(구간에서 시드로) × 능력치 `quests.rewardMul`(평판 단계, M2-09), `rewardRound` 단위 반올림.
 * - `gift`(선택, M5-07): 납품하면 덤으로 받는 물건과 수. 맡은 의뢰에 적어 두지 않고 틀에서 읽는다.
 * - 이름 보고 온 의뢰(M8-07d): 이름난 분야마다 그날 게시판에 없는 그 분야 틀 하나가 더 붙는다. `named: true`인 틀은 여느 날 게시판에는 나오지 않고 이때만 나온다(음식). `tier`는 받아 주는 음식의 가장 낮은 등급이고, 보수도 그 등급의 재료 값으로 정한다. 맡으면 저장의 `minTier`에 적는다(0 = 아무거나).
 * - G3 틀(마른 고등어·마른 망둑어·오이지·김치·무·감자)은 공방·밭에서 나는 물건을 찾는다(보수 배율 1.35~1.7).
 * - 같은 틀의 의뢰 내용은 그날 등급과 상관없이 같다(틀마다 따로 난수를 뽑는다). 등급이 오르면 새 틀이 게시판에 섞인다.
 * - 납품은 상하지 않은 재고에서 오래된 것부터 꺼낸다. 맡기·납품·포기에는 시간이 들지 않는다.
 * - 기한 = 맡은 날 + `days` − 1일. 그날 밤 정산(9단계 '의뢰')까지 납품하지 않으면 실패로 평판이 `fail`만큼 바뀐다(벌금 없음). 평판이 주는 효과는 `reputation.json`.
 * - 의뢰 틀을 더 쓰지 않으려면 지우지 말고 `weight`를 아주 작게 하거나 `unlock`을 닫는다(저장의 맡은 의뢰가 틀 ID를 참조).
 */
export const questsSchema = z.strictObject({
  /** 게시판 해금 조건 */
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
  /** 의뢰인: `id`(`client.` 접두어), `name`, `emoji` */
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
/*
 * reputation.json 메모
 * 평판이 오르는 길: 의뢰 납품. 내리는 길: 의뢰 실패·포기, 좌판 바가지(`jobs/haggle.json` `params.gouge`). 단계 효과에 쓰는 능력치: `haggle.customers`, `haggle.priceMul`(손님 지불 의사 배율), `quests.rewardMul`(새로 붙는 의뢰 보수 배율 — 이미 맡은 의뢰는 그대로).
 */
export const reputationSchema = z.strictObject({
  /** min·max: 평판 범위(0을 포함). 저장의 `player.reputation`은 이 안으로 잘린다 */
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
/*
 * farm.json 메모
 * 밭 칸 수는 능력치 `farm.plots`(기본 0, 등급·도구 효과로 늘림).
 */
export const farmSchema = z.strictObject({
  /** 농사를 열 조건(지금 G3) */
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
      /** `{ id, item, name, seasons[], growthDays, seedPrice, yield:[최소,최대] }` — `item`은 `crop` 분류 물건, `seasons`는 파종할 수 있는 계절 ID */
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
/*
 * shop.json 메모
 * `clerk.wage`: 점원 일당(냥). 점원이 있어야 밤 정산 때 판다
 * `tending.extraCustomers`: 가게 보기에서 좌판보다 더 오는 손님 = 이 값 × 자리 유동 인구(반올림)
 * 손님은 진열 칸 하나를 고르고(빈 칸이면 그냥 간다), 판 만큼 장터 판매 압력이 오른다. 임대료·일당은 현금 → 예금 순으로 내고, 둘 다 모자라면 가게를 비운다(빚을 만들지 않음).
 */
export const shopSchema = z.strictObject({
  /** 가게를 열 조건(지금 G3) */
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
/*
 * workers.json 메모
 * 직접 하는 노가다는 자원량과 상관없다. 일당은 현금 → 예금 순으로 내고, 모자라면 늦게 온 일꾼부터 그만둔다.
 */
export const workersSchema = z.strictObject({
  /** 일꾼을 고용할 수 있는 조건(지금 G4). 모두 합친 인원 한도는 능력치 `workers.max`(등급 효과) */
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
  /** 이름과 버릇(M9-30f). 하루에 일터마다 pick명이 일을 찾아온다 */
  pick: z.number().int().positive(),
  /** 잘하는 일터에서 더 하는 비율 */
  knack: z.number().positive().max(1),
  /** 이만큼 함께 일하면 사연을 하나씩 들려준다. 다 들으면 단짝이 되어 bond만큼 더 한다 */
  story: z.strictObject({
    days: z.array(z.number().int().positive()).min(1),
    bond: z.number().positive().max(1),
  }),
  /** 버릇: 저마다 하나. output 늘 / alone 혼자일 때 / pair 동료가 있을 때 / mates 같은 일터 모두 / wage 일당 / learn 솜씨가 느는 빠르기 */
  quirks: z.array(
    z.strictObject({
      id: key,
      emoji,
      name,
      desc: z.string().min(1),
      output: z.number().optional(),
      alone: z.number().optional(),
      pair: z.number().optional(),
      mates: z.number().optional(),
      wage: z.number().optional(),
      learn: z.number().optional(),
    }),
  ),
  people: z.array(
    z.strictObject({ id: contentId, name, knack: contentId, quirk: key, look: lookSchema }),
  ),
  /** `{ id(worksite.*), kind, name, worker, emoji, region, unlock?, hireFee, wage, output, desc }` — `region`에 가야 고용하고, 만든 것은 그 지역 창고에 쌓인다(차면 멈춤). `output`은 새내기 한 명의 하루 생산 */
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
export type CrewPerson = WorkersConfig['people'][number];
export type CrewQuirk = WorkersConfig['quirks'][number];
export type WorkersConfig = z.infer<typeof workersSchema>;
export type WorkSite = WorkersConfig['sites'][number];

// ── mastery.json: 숙련도와 빠른 작업 (M2-09) ──────────────
/*
 * mastery.json 메모
 * - 경험치 = 직접 끝낸 판 수(`jobs.mastery[노가다 ID]`). 빠른 작업은 경험치를 주지 않는다.
 * - `firstRound`(M8-02a): 하루 첫 판 덤. `rate` = 노가다 ID → 그날 처음 직접 한 판에서 더 얻는 비율(없으면 덤 없음), `excludeTags` = 늘지 않는 물건의 꼬리표. 오늘 직접 한 판 수는 저장의 `today.jobs`.
 * - 최근 판 기록(저장 v4 `jobs.recent["노가다/자리"]`)은 **소모품을 쓰지 않고 팔지도 않은** 직접 한 판만 남긴다(미끼·화약으로 불린 판이 빠른 작업 기준이 되지 않게).
 * - 빠른 작업 보상: 물건마다 평균 × `ratio`의 정수 부분 + 소수 부분은 (시드·날짜·시각·자리) 난수로 올림, 품삯은 내림. 판과 같은 게임 시간이 들고, 시작 조건(시간·창고·날씨·도구)은 판과 같다.
 * `items.json`의 `rare` 태그: 참돔·감성돔·자수정 원석·옥 원석(빠른 작업에서 빠짐).
 */
export const masterySchema = z.strictObject({
  /** 빠른 작업: 최근 직접 한 판(소모품을 쓰지 않은 판) 평균의 ratio배를 바로 받는다 */
  quick: z.strictObject({
    /** 빠른 작업이 주는 몫: 최근 판 평균 × 이 배율 */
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
  /** 노가다마다 `job`(노가다 ID, 겹치지 않음), `levels[]` */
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
/*
 * jobs/fishing.json 메모
 * #### 미끼 `baits[]` (M2-06)
 * `{ item, catches[] }`. `item`은 `tools.json supplies`의 낚시(`job.fishing`) 소모품이어야 하고, 낚시 소모품은 모두 미끼 정의가 있어야 한다. `catches[]`는 `{ item, mul }`·`{ category, mul }`·`{ minPower, mul }`(고기 힘이 이 이상) 중 하나로 고른 어종의 가중치 배율이며 겹치면 곱한다. 한 판에 미끼 한 통을 쓰고, 미끼는 판 성과(`bait`)로 돌려주면 코어가 그 미끼의 계획으로 검증한다.
 */
const lordSchema = z.strictObject({
  zone: contentId,
  name,
  /** 그림의 갈래와 등·배의 빛깔 */
  kind: z.enum(['whisker', 'barnacle', 'mossback', 'ribbon']),
  colors: z.tuple([z.string().regex(/^#[0-9a-f]{6}$/), z.string().regex(/^#[0-9a-f]{6}$/)]),
  desc: z.string().min(1).max(40),
  /** 좋아하는 미끼와 날씨, 그것을 넌지시 알려 주는 소문 */
  bait: contentId,
  skies: z.array(contentId).min(1),
  baitHint: z.string().min(1).max(40),
  skyHint: z.string().min(1).max(40),
  /** 크기(cm) */
  size: z.tuple([count, count]),
  rules: z.strictObject({
    /** 낚싯줄. 다 닳으면 놓친다 */
    line: count,
    /** 버티기: 되풀이하는 차례의 길이, 막아 낼 횟수, 몸을 뒤집는 때(0이면 안 뒤집음), 지켜볼 수 있는 횟수 */
    pattern: z.number().int().min(3).max(6),
    holds: count,
    turnAt: z.number().int().nonnegative(),
    watch: z.number().int().nonnegative(),
    /** 가두기: 처음부터 막힌 칸, 바위 틈에 숨으면 닳는 줄 */
    rocks: z.number().int().positive().max(24),
    hideHurt: count,
    /** 감아올리기: 거리, 솟구치면 닳는 줄, 이보다 오래 끌면 차례마다 줄이 닳는다 */
    dist: count,
    leapHurt: count,
    reels: count,
  }),
  /** 처음 이기면 주는 돈과, 그 뒤로 늘 듣는 힘 */
  money: count,
  power: z.array(effectSchema).min(1),
  /** 이길 때마다 놓아준 답례 */
  gift: z.strictObject({ item: contentId, qty: count }),
});

export const fishingSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** 노가다 해금 조건 */
  unlock: conditionSchema,
  /** 이 노가다가 쓰는 도구 슬롯(슬롯의 `job`과 서로 맞아야 함) */
  toolSlot: contentId,
  /** `casts` 한 판에 던질 수 있는 횟수(미끼 수, 실시간 제한 없음), `hours` 소모하는 게임 시간 */
  round: z.strictObject({
    /** 한 판에 던질 수 있는 횟수(미끼 수). 실시간 제한은 없다 */
    casts: z.number().int().positive(),
    hours: z.number().int().positive(),
  }),
  /** 끌려가는 배(M9-83, 손으로 정한 목표): `chance` 한 판에 터질 확률, `sure` 이만큼 그냥 지났으면 반드시, `who` 무는 놈마다 얻는 것과 구경값(하루 벌이의 `share`, 적어도 `least`냥) */
  mishap: z.strictObject({
    chance: ratio,
    sure: count,
    who: z.record(
      z.enum(['small', 'big', 'master', 'brother', 'friend']),
      z.strictObject({ item: contentId, share: ratio, least: z.number().int().nonnegative() }),
    ),
  }),
  /** 미니게임 판정 수치(던지기 주기, 입질 대기, 건드림 횟수, 이른 챔질 때 입질이 늦어지는 시간(`earlyPressDelaySec`), 장력 증감, 안전 구간, 진행 속도, 느슨함 허용 시간, 고기가 당기는 세기(`pullPerPowerPerSec`, 힘 1당)·잠잠한 시간(`pullCalmSec`)·당기는 시간(`pullSurgeSec`), 큰 고기 감속(`progressSlowPerPower`)). 구간 값은 `[최소, 최대]` */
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
  /** 낚시 구역: `region`, `unlock`, `catches[]` */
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
        /** 줄이 끊어진 판에서만 잃는 미끼(M8-09a) */
        lose: z.literal('broke').optional(),
        /** 찌(M8-09a): 가짜 입질을 없애고 챔질 여유를 늘리고 입질을 앞당긴다 */
        float: z
          .strictObject({
            hookWindowMs: z.number().int().nonnegative(),
            waitMul: z.number().positive(),
          })
          .optional(),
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
  /** 물의 주인(M9-20a): 부르는 데 드는 시간과, 낚시터마다 하나씩. 규칙은 core/lords.ts·lordFight.ts */
  lordHours: z.number().int().positive(),
  lords: z.array(lordSchema),
});
export type FishingConfig = z.infer<typeof fishingSchema>;
export type LordDef = FishingConfig['lords'][number];
export type LordRules = LordDef['rules'];
export type FishingBait = FishingConfig['baits'][number];
export type FishingZone = FishingConfig['zones'][number];

// ── jobs/mining.json ───────────────────────────────────────
/*
 * jobs/mining.json 메모
 * 도구 능력치(M2-03): `mining.extraStrokes`(곡괭이 힘에 더함), `mining.hardHitsCut`(단단한 돌을 덜 침, 최소 1번), `mining.lantern`(미리 판 칸), `mining.helmets`(한 판에 낙석을 막는 횟수 — 막은 금 간 돌은 무너진 빈 칸이 된다). 화약은 범위 안의 금 간 돌이 아닌 칸을 모두 깨고(단단한 돌 포함, 곡괭이질 없음) 그다음 범위 안의 금 간 돌을 건드린다(안전모가 없으면 낙석). 곡괭이 힘을 다 써도 화약이 남으면 판이 이어진다.
 * 판의 숫자 단서 = 이웃 8칸의 광석 수, 가는 금 무늬 = 그 칸이나 이웃 8칸에 금 간 칸(무늬 없는 칸은 안전). `oreCount`·`crackCount`의 최댓값과 `startRevealed`의 합은 판 칸 수를 넘을 수 없다.
 */
export const miningSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** 노가다 해금 조건 */
  unlock: conditionSchema,
  /** 도구 슬롯(곡괭이 등은 M2). 없으면 도구 없이 한다 */
  toolSlot: contentId.optional(),
  round: z.strictObject({
    /** 한 판에 소모하는 게임 시간(실시간 제한 없음) */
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
    /** 가지고 있으면 낙석을 막고, 막았을 때만 줄어드는 받침대(M8-09a) */
    propItem: contentId,
    maxProps: count,
    /** 화약이 무너뜨리는 반경(1 = 3×3) */
    blastRadius: z.number().int().min(1).max(2),
    /** 통째로 들어내기(M8-07f): 둘레 가운데 트여 있어야 하는 칸 수 */
    liftSides: count,
    /** 한 판에 쓸 수 있는 화약 수 */
    maxBlasts: z.number().int().nonnegative(),
  }),
  /** 광맥 층: `region`(지역의 `jobs`에 `job.mining`이 있어야 함), `unlock`, `size`·`strokes`(선택, 없으면 `params` 값), `oreCount`·`crackCount`(구간 `[최소, 최대]`), `hardRatio`(금 가지 않은 칸이 단단할 확률), `ores[]` */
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
/*
 * jobs/dive.json 메모
 * 규칙은 `core/jobs/dive.ts`, 장면은 `minigames/dive`, 봇은 `sim/diveBot.ts`. 물질 도구(`slot.dive`)는 없어도 할 수 있다.
 */
export const diveSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  toolSlot: contentId,
  round: z.strictObject({ hours: z.number().int().positive() }),
  params: z.strictObject({
    /** params.cols·rows: 바다의 칸 수. 0번 줄은 물 위 */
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
  /** 자리: `id`(`reef.` 접두어), `region`, `unlock`, `bands[]` — 깊이 구간 `depth`(모든 줄이 정확히 한 구간에 들어야 함), 보이는 것 `items`, 돌무더기 `piles`, 칸 종류의 확률 `chance`(합 1 이하, 나머지는 빈 물) */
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
/*
 * jobs/carry.json 메모
 * 능력치 `carry.stability`는 기우는 세기·흔들림·비탈을, `carry.grip`은 턱 충격을 나눈다. `carry.capacity`는 일감 해금에만 쓴다. 품삯은 돈으로 바로 받는다(장터 판매 포화 없음).
 */
export const carrySchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** 노가다 해금 조건 */
  unlock: conditionSchema,
  /** 짐 나르기는 도구 없이도 한다(지게·신발은 능력치만 바꾼다) */
  toolSlot: contentId.optional(),
  round: z.strictObject({
    /** 한 판에 소모하는 게임 시간 */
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
  /** 일감: `region`, `emoji`(그림 칸), `unlock`(보통 `carry.capacity` 능력치 조건), `boxes`, `payPerBox`(냥), `wobble`(흔들림 배율), `bumps`·`slopes`(턱·비탈 개수 구간 `[최소, 최대]`) */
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

/*
 * jobs/haggle.json 메모
 * 손님의 숨은 지불 의사(개당) = 손님이 왔을 때의 장터 값(오늘 시세 × 신선도 × 판매 포화) × `wtp` 구간에서 뽑은 배율(내림, 최소 1). 판 물건은 장터에 판 것처럼 판매 압력을 더하므로 같은 판의 다음 손님 장터 값도 내려간다. 장터 수수료는 없다. 능력치 `haggle.slots`는 진열 칸 수, `haggle.priceMul`(M2-09, 평판·숙련)은 지불 의사에 곱하는 배율이다.
 */
export const haggleSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** 노가다 해금 조건(G2) */
  unlock: conditionSchema,
  /** 흥정은 도구 없이도 한다(진열대는 능력치만 바꾼다) */
  toolSlot: contentId.optional(),
  round: z.strictObject({
    /** 한 판에 소모하는 게임 시간 */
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
    /** 까다로운 손님(M9-30a): 내 가게를 처음 보는 판에 하루 perDay명 */
    fussy: z.strictObject({
      perDay: z.number().int().min(1).max(5),
      /** 처음부터 찾아오는 사람 수. 단골 하나마다 한 사람씩 는다 */
      pool: z.number().int().min(1),
      /** 단골이 되는, 딱 맞게 부른 횟수 */
      regularAt: z.number().int().min(1),
      /** 버릇을 듣게 되는 만난 횟수 */
      habitAt: z.number().int().min(1),
      /** 단골 한 사람마다 느는 가게 손님(비율) */
      crowd: share,
      qty: range(z.number().int().min(1).max(20)),
      /** 마음 넷: 장터 값의 몇 배까지 내는지 */
      moods: z
        .array(z.strictObject({ id: z.string().min(1), mult: positive, weight: positive }))
        .length(4),
      guests: z.array(z.strictObject({ id: contentId, name, emoji, look: lookSchema })).min(1),
    }),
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
export type FussyGuest = HaggleConfig['params']['fussy']['guests'][number];
export type HaggleStall = HaggleConfig['stalls'][number];
export type CustomerType = HaggleConfig['customers'][number];

// ── jobs/farmcare.json: 밭 돌보기 (M3-03) ─────────────────
export const farmcareSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** unlock·round.hours: 열 조건, 한 판에 드는 게임 시간 */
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
/*
 * jobs/workshop.json 메모
 * 레시피는 데이터만 더하면 새 제품을 만들 수 있다(코드 수정 없음 — `core/workshop.test.ts`).
 * 공방 작업 미니게임(M3-05):
 */
export const workshopSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** unlock·round.hours: 열 조건, 한 판에 드는 게임 시간 */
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

/*
 * world.json 메모
 * `calm.days`·`calm.weather`: 새 게임 처음 며칠은 이 날씨로 고정하고 사건을 일으키지 않는다
 * 모두 저장 시드와 날짜만으로 정해지고 저장하지 않는다(같은 저장이면 같은 날 같은 날씨·사건·소문). 플레이어 행동은 영향을 주지 않는다.
 * 날씨 효과에 쓰는 능력치: `fishing.extraCasts`(낚시 미끼 추가), `carry.payMul`(짐 품삯 배율), `carry.stability`, `haggle.customers`(음수면 손님이 줄되 최소 1명), `fishing.shadows`(흐림: 큰 그림자), `fishing.haze`·`luck.epicMul`(안개), `fishing.sway`(바람: 멀리 던질수록 밀림), `workshop.dryMul`(바람·땡볕: 건조대 묶음), `farmcare.extraDry`(땡볕).
 */
export const worldSchema = z.strictObject({
  /** 새 게임 처음 며칠: 정한 날씨로 고정하고 사건을 일으키지 않는다(처음 배우는 동안 흔들리지 않게) */
  calm: z.strictObject({ days: z.number().int().min(0), weather: contentId }),
  weather: z.strictObject({
    /** 내일 예보가 맞을 확률 */
    forecastAccuracy: ratio,
    /** 날씨: `name`, `emoji`, `effects`(그날 적용되는 능력치 효과 — 효과 DSL), `closes`(그날 할 수 없는 노가다 ID), `prices`(그날만의 시세 배율), `ages`(그날 밤 더 상하는 분류와 더 묵는 날 수), `note`(화면 설명) */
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
    /** 높은 산의 하늘: 마을이 왼쪽 날씨면 산에는 오른쪽. 없는 것은 마을과 같다 */
    high: z.record(contentId, contentId),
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
    /** 사건: `name`, `emoji`, `weight`(고르는 비중), `duration`(이어지는 일수 구간), `prices`(`{item, mul}` 또는 `{category, mul}` — 그 기간 시세 배율, 겹치면 곱), `news`(일어났을 때 문구), `rumor`(소문 문구) */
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
  /** 큰 날씨(M9-50a, core/bigWeather): 정해진 날씨 카드에 이름만 얹는다. `lead`일 전부터 소문, 지나간 뒤 `after`일 동안 준비한 이에게 숲의 선물 */
  big: z.strictObject({
    region: contentId,
    lead: z.number().int().min(1).max(5),
    after: z.number().int().min(1).max(7),
    /** 함께 준비하면 오르는 평판 */
    reputation: z.number().int().min(1).max(5),
    kinds: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          emoji,
          season: contentId,
          chance: ratio,
          days: z.number().int().min(1).max(5),
          /** 이 날씨가 days일 이어지는 때에만 온다 */
          skies: z.array(contentId).min(1),
          /** 일손을 찾는 사람이 선 자리와 차림, 곁에 둔 것 */
          at: z.tuple([z.number(), z.number()]),
          look: lookSchema,
          things: emoji,
          board: z.enum(['fit', 'pipe', 'knot']),
          skin: z.string(),
          news: z.strictObject({
            soon: z.string().min(1).max(80),
            now: z.string().min(1).max(80),
            after: z.string().min(1).max(80),
          }),
          gift: z.strictObject({
            field: contentId,
            art: z.enum(['log', 'spring', 'persimmon']),
            item: contentId,
            qty: z.number().int().min(1).max(5),
          }),
        }),
      )
      .min(1),
  }),
});
export type WorldConfig = z.infer<typeof worldSchema>;
export type BigWeatherDef = WorldConfig['big']['kinds'][number];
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
  z.strictObject({
    kind: z.literal('leap'),
    ...moveBase,
    radius: positive,
    air: ms,
    damage,
    /**
     * 통째로 삼키기(M8-11a): 맞으면 배 속에 hold 동안 갇힌다. 한가운데의 해(반지름 radius)를 shell만큼 치면 뚫고 나오고 적이 stun 동안 주저앉는다.
     * every마다 내 자리(둘레 blast)에 strike만큼 아픈 것이 떨어지고, 못 나오면 spit만큼 다치며 뱉어진다
     */
    swallow: z
      .strictObject({
        hold: ms,
        radius: positive,
        shell: positive.int(),
        stun: ms,
        every: ms,
        delay: ms,
        blast: positive,
        strike: damage,
        spit: damage,
        emoji,
      })
      .optional(),
  }),
  /** 돌진: 곧장 달려 벽에 부딪힌다. bounces만큼 튕기고, 마지막 벽에서 stun 동안 비틀거린다 */
  z.strictObject({
    kind: z.literal('charge'),
    ...moveBase,
    speed: positive,
    bounces: z.number().int().min(0).max(6),
    stun: ms,
    damage,
    /** 달린 자리에 every(px)마다 남는 것. 밟으면 다치고 stay가 지나면 사라진다(M8-06a) */
    trail: z
      .strictObject({ every: positive, radius: positive, stay: ms, damage, emoji })
      .optional(),
  }),
  /** 쉬기: 먹거나 숨을 고른다. heal은 다 쉬었을 때 채우는 체력 */
  z.strictObject({ kind: z.literal('rest'), ...moveBase, heal: positive.int().optional() }),
  /** 몸 말기: hold 동안 피해가 거의 안 들어가고 때린 쪽이 thorns를 받는다 */
  z.strictObject({ kind: z.literal('curl'), ...moveBase, hold: ms, thorns: damage }),
  /**
   * 떨어뜨리기(M8-10d): every마다 하나씩 count번, 표시가 뜬 뒤 delay가 지나면 그 자리에 떨어진다. 적은 그동안 다음 행동을 한다.
   * shape은 chase(그때그때 내가 선 자리), line(적에서 내 쪽으로 줄지어), scatter(싸움터 여기저기). stay가 있으면 떨어진 자리가 그만큼 고여 밟으면 다친다
   */
  z.strictObject({
    kind: z.literal('rain'),
    ...moveBase,
    shape: z.enum(['chase', 'line', 'scatter']),
    count: positive.int().max(12),
    every: ms,
    delay: ms,
    radius: positive,
    stay: ms.optional(),
    damage,
    emoji,
  }),
  /** 고리(M8-10d): 적에게서 퍼져 나가는 고리 rings겹. 고리마다 gap도 너비의 틈이 gaps곳 있고, 겹마다 turn도씩 돌아간다. 틈에 서거나 구르기로 넘는다 */
  z.strictObject({
    kind: z.literal('ring'),
    ...moveBase,
    rings: positive.int().max(5),
    every: ms,
    speed: positive,
    gaps: positive.int().max(4),
    gap: z.number().min(30).max(180),
    turn: z.number().min(0).max(180),
    damage,
    emoji,
  }),
  /** 돌리기(M8-10d): 몸에서 뻗은 arms개의 줄기를 hold 동안 초마다 turn도씩 돌린다. flip이면 가운데에서 거꾸로 돈다. 붙어서 같이 돌거나 구르기로 넘는다 */
  z.strictObject({
    kind: z.literal('spin'),
    ...moveBase,
    arms: positive.int().max(5),
    length: positive,
    half: positive,
    turn: positive,
    hold: ms,
    flip: z.boolean().optional(),
    damage,
    emoji,
  }),
  /**
   * 둔갑(M8-06a): count마리로 나뉘어 hold 동안 힘을 모으고, 다 모으면 저마다 radius 둘레를 태운다. 그림자가 있는 하나만 진짜다.
   * 진짜를 치면 stun 동안 주저앉고, 가짜를 치면 사라지며 그 자리가 잠깐 뒤에 터진다
   */
  z.strictObject({
    kind: z.literal('split'),
    ...moveBase,
    count: z.number().int().min(2).max(5),
    hold: ms,
    radius: positive,
    stun: ms,
    damage,
    emoji,
  }),
  /** 온통 덮기(M8-06a): 싸움터가 every마다 waves번 통째로 덮인다. 그때마다 보이는 동그라미 safe곳(반지름 radius) 안만 멀쩡하다. 구르기로도 넘는다 */
  z.strictObject({
    kind: z.literal('flood'),
    ...moveBase,
    waves: positive.int().max(5),
    every: ms,
    safe: positive.int().max(3),
    radius: positive,
    damage,
    emoji,
  }),
  /**
   * 숨기(M8-06a): 짙은 안개로 사라졌다가 dives번 싸움터를 가로질러 덮친다. 덮칠 길은 tell 동안 보인다.
   * 스쳐 가는 순간에 치면 떨어져 stun 동안 주저앉는다
   */
  z.strictObject({
    kind: z.literal('veil'),
    ...moveBase,
    dives: positive.int().max(6),
    tell: ms,
    speed: positive,
    stun: ms,
    damage,
    /** 긴 몸(M8-06b): 안개 없이 지나가고, 지나간 길에 몸통(너비의 절반 half)이 stay 동안 남아 길을 막는다. 구르기로 넘는다 */
    body: z.strictObject({ half: positive, stay: ms, damage }).optional(),
  }),
  /** 맞바람(M8-06a): hold 동안 초마다 push만큼 나를 밀어내며, every마다 count개와 한 개 더를 번갈아 부채꼴로 날린다 */
  z.strictObject({
    kind: z.literal('gust'),
    ...moveBase,
    hold: ms,
    push: z.number(),
    every: positive,
    count: positive.int().max(8),
    spread: z.number().min(0).max(180),
    speed: positive,
    damage,
    emoji,
  }),
  /**
   * 번개 그물(M8-06a): 구슬 nodes개를 심고, 구슬을 잇는 줄(너비의 절반 half)에 every마다 strikes번 번개가 흐른다. 적은 그동안 다음 행동을 한다.
   * 돌진하던 적이 구슬(반지름 radius)에 부딪히면 제 번개에 감전되어 stun 동안 주저앉고 그물이 걷힌다
   */
  z.strictObject({
    kind: z.literal('web'),
    ...moveBase,
    nodes: z.number().int().min(3).max(5),
    radius: positive,
    half: positive,
    every: ms,
    strikes: positive.int().max(8),
    stun: ms,
    damage,
    emoji,
  }),
  /** 장막(M8-06a): 싸움터를 가로막은 줄이 every마다 waves번 한쪽 끝에서 밀려온다. 줄마다 너비 gap의 틈이 하나 있다. 구르기로도 넘는다 */
  z.strictObject({
    kind: z.literal('sweep'),
    ...moveBase,
    waves: positive.int().max(6),
    every: ms,
    speed: positive,
    gap: z.number().min(50).max(160),
    damage,
    emoji,
  }),
  /** 그림자 밟기(M8-06a): 내 그림자 count개가 lag씩 뒤늦게 내가 걸은 길을 hold 동안 그대로 따라온다. 닿으면(반지름 radius) 다친다 */
  z.strictObject({
    kind: z.literal('shade'),
    ...moveBase,
    count: positive.int().max(3),
    lag: positive,
    hold: ms,
    radius: positive,
    damage,
  }),
  /**
   * 굳기(M8-06b): 껍질 속에서 hold 동안 달아오르다 둘레 radius를 터뜨린다. 껍질을 shell만큼 치면(가벼운 치기 1, 모아치기 3) 깨져 stun 동안 주저앉는다
   */
  z.strictObject({
    kind: z.literal('crust'),
    ...moveBase,
    hold: positive,
    shell: positive.int().max(20),
    radius: positive,
    stun: ms,
    damage,
  }),
  /** 불씨 흩뿌리기(M8-06b): 작은 것 count개가 튀어나갔다가 speed로 기어 돌아온다. 돌아오면 저마다 heal만큼 되찾는다. 한 대면 꺼지고, 닿으면 다친다 */
  z.strictObject({
    kind: z.literal('brood'),
    ...moveBase,
    count: positive.int().max(8),
    speed: positive,
    heal: positive.int(),
    damage,
    emoji,
  }),
  /** 조이기(M8-06b): 싸움터 가장자리가 margin만큼 불길에 잠겨 hold 동안 간다 */
  z.strictObject({
    kind: z.literal('squeeze'),
    ...moveBase,
    margin: positive.max(80),
    hold: positive.int(),
    damage,
    emoji,
  }),
  /** 거미줄 깔기(M8-06b): 끈끈한 자리 count곳(반지름 radius)이 stay 동안 남는다. 밟으면 걸음이 느려지고, 치면 걷힌다. 첫째는 내 발밑 */
  z.strictObject({
    kind: z.literal('silk'),
    ...moveBase,
    count: positive.int().max(8),
    radius: positive,
    stay: positive,
  }),
  /**
   * 줄 튕기기(M8-06b): 싸움터를 가로지르는 줄이 tell 동안 보였다가 튕기며 둘레 half를 친다.
   * aim은 every마다 내가 선 자리를 지나는 줄 count개, grid는 every마다 바둑판으로 엮은 줄(사이 gap) count벌,
   * bands는 나란한 띠 count벌이 every마다 반 칸씩 어긋나며 장단을 맞춘다
   */
  z.strictObject({
    kind: z.literal('strand'),
    ...moveBase,
    shape: z.enum(['aim', 'grid', 'bands']),
    count: positive.int().max(8),
    every: positive,
    tell: positive,
    half: positive,
    gap: positive,
    damage,
  }),
  /** 실로 잡아당기기(M8-06b): 길 length, 너비의 절반 half로 실을 쏜다. 맞으면 hold 동안 초마다 pull만큼 끌려가고, 구르면 끊긴다 */
  z.strictObject({
    kind: z.literal('yank'),
    ...moveBase,
    length: positive,
    half: positive,
    pull: positive,
    hold: positive,
    damage,
  }),
  /**
   * 여의주 띄우기(M8-06b): 구슬(반지름 radius)이 떠서 every마다 strikes번 내 자리(둘레 blast)에 벼락을 부른다. delay 뒤에 떨어진다.
   * 약하게 치면 하나, 세게 치면 셋씩 shell을 다 깎으면 깨지고 적이 stun 동안 주저앉는다. 못 깨면 적이 체력의 heal만큼 되찾는다
   */
  z.strictObject({
    kind: z.literal('orb'),
    ...moveBase,
    radius: positive,
    shell: positive.int(),
    every: ms,
    strikes: positive.int().max(12),
    delay: ms,
    blast: positive,
    stun: ms,
    heal: ratio,
    damage,
    emoji,
  }),
  /**
   * 그림자 떼어 놓기(M8-06b): hold 동안, 후려치거나 덮치거나 달린 자리를 제 그림자가 lag 뒤에 한 번 더 친다. 피해는 본디의 mul배
   */
  z.strictObject({
    kind: z.literal('echo'),
    ...moveBase,
    lag: positive,
    hold: positive,
    mul: ratio,
  }),
  /** 달 이지러뜨리기(M8-06b): tell 뒤부터 hold 동안 떠도는 달빛(반지름 radius, 빠르기 speed) 밖에 있으면 다친다. 적은 그동안 다음 행동을 한다 */
  z.strictObject({
    kind: z.literal('moon'),
    ...moveBase,
    tell: positive,
    hold: positive,
    radius: positive,
    speed: positive,
    damage,
  }),
  /**
   * 숨결(M8-06b): 기둥 count개를 세우고 tell 뒤에 싸움터를 통째로 쓴다. 적 쪽에서 볼 때 기둥(반지름 radius) 뒤에 숨은 자리만 멀쩡하다. 구르기로도 넘는다
   */
  z.strictObject({
    kind: z.literal('breath'),
    ...moveBase,
    count: positive.int().max(4),
    radius: positive,
    tell: ms,
    damage,
  }),
  /**
   * 소용돌이(M8-06e): 싸움터 한가운데가 tell 동안 돌기 시작해 hold 동안 pull(px/초)로 끌어당긴다. 가까울수록 세고, 한가운데(반지름 radius)에 빨려들면
   * 다치며 튕겨 나온다. 적은 그동안 다음 행동을 한다
   */
  z.strictObject({
    kind: z.literal('whirl'),
    ...moveBase,
    tell: ms,
    hold: ms,
    radius: positive,
    pull: positive,
    damage,
  }),
  /**
   * 차례로 터지는 바닥(M9-20c): 싸움터를 cols×rows칸으로 나누고 칸마다 1..waves의 차례를 보인다. tell 뒤부터 every마다 그 차례의 칸이 터진다.
   * 한 번 터진 칸은 멀쩡하다. 늦은 칸에 섰다가 이미 터진 칸으로 옮긴다
   */
  z.strictObject({
    kind: z.literal('tiles'),
    ...moveBase,
    cols: z.number().int().min(2).max(4),
    rows: z.number().int().min(2).max(5),
    waves: z.number().int().min(2).max(5),
    tell: ms,
    every: ms,
    damage,
    emoji,
  }),
  /**
   * 올가미(M9-20c): every마다 count번, 내가 선 자리를 가운데로 큰 고리(반지름 radius)가 둘러서서 tell 뒤에 speed로 조여 온다.
   * gap도 너비로 트인 쪽으로 빠져나가거나 구르기로 넘는다
   */
  z.strictObject({
    kind: z.literal('noose'),
    ...moveBase,
    count: positive.int().max(4),
    every: ms,
    tell: ms,
    radius: positive.max(200),
    speed: positive,
    gap: z.number().min(30).max(180),
    damage,
    emoji,
  }),
  /**
   * 부하 부르기(M9-20c): 이 자리에 오기 전에 쓰러뜨리지 않은 부하가 하나씩, tell 뒤부터 every마다 가장자리에서 내 쪽으로 speed로 달려 지나간다(많아야 max).
   * 아무도 남지 않았으면 idle 동안 두리번거린다(빈틈)
   */
  z.strictObject({
    kind: z.literal('band'),
    ...moveBase,
    max: positive.int().max(6),
    tell: ms,
    every: ms,
    speed: positive,
    radius: positive,
    idle: ms,
    damage,
  }),
  /**
   * 하늘 꺼뜨리기(M8-11a): 꺼진 등불 count개가 놓이고 tell 뒤에 어둠이 싸움터를 덮는다. 등불은 한 대 치면 켜지고, 켜진 등불 둘레(radius)만 멀쩡하다.
   * 다 켜면 어둠이 걷히고 적이 stun 동안 주저앉는다
   */
  z.strictObject({
    kind: z.literal('lamps'),
    ...moveBase,
    count: positive.int().max(5),
    radius: positive,
    tell: ms,
    stun: ms,
    damage,
  }),
  /** 나를 닮은 그림자의 짓 셋(M9-87, `core/duelEvo.ts`): 돌아오는 초승달 count개를 every마다 */
  z.strictObject({
    kind: z.literal('moons'),
    ...moveBase,
    count: positive.int().max(6),
    every: ms,
    damage,
  }),
  /** 둥근 달: 고리가 from에서 radius까지 spread 동안 번진다. from 안에 붙어 있으면 안 맞는다 */
  z.strictObject({
    kind: z.literal('halo'),
    ...moveBase,
    from: positive,
    radius: positive,
    spread: ms,
    damage,
  }),
  /** 등 뒤에서: 물속으로 사라졌다가 내 등 뒤에 솟아 부채꼴 arc도로 벤다 */
  z.strictObject({
    kind: z.literal('behind'),
    ...moveBase,
    radius: positive,
    arc: z.number().min(10).max(360),
    damage,
  }),
]);
const duelPhrase = z.strictObject({
  weight: positive,
  /** `kind`별 행동: `swipe`(둘레 후려치기), `throw`(던지기), `leap`(뛰어 덮치기), `charge`(돌진, `bounces`번 튕김), `rest`(쉬기 = 빈틈), `curl`(몸 말기), `rain`(떨어뜨리기), `ring`(퍼지는 고리), `spin`(줄기 돌리기), `split`(둔갑), `flood`(온통 덮기), `veil`(숨어서 덮치기), `gust`(맞바람), `web`(번개 그물), `sweep`(장막), `shade`(그림자 밟기), `crust`(굳기), `brood`(불씨 흩뿌리기), `squeeze`(조이기), `silk`(거미줄 깔기), `strand`(줄 튕기기), `yank`(실로 잡아당기기), `orb`(여의주 띄우기), `echo`(그림자 떼어 놓기), `moon`(달 이지러뜨리기), `breath`(기둥을 세우고 온통 휩쓸기), `whirl`(소용돌이로 끌어당기기), `lamps`(등불을 켜서 어둠 버티기), `tiles`(차례로 터지는 바닥), `noose`(조여 오는 올가미), `band`(남은 부하 부르기), `moons`(돌아오는 초승달), `halo`(번지는 둥근 달), `behind`(등 뒤에서 솟기). `windup`은 맞을 자리를 보여 주는 준비 시간 */
  moves: z.array(contentId).min(1).max(6),
});
/** 고비: 체력이 below 이하이면 enter를 한 번 하고(고비를 여는 큰 공격) 그 뒤로 phrases를 쓴다 */
const duelStage = z.strictObject({
  below: ratio,
  /** 고비에 들어설 때 뜨는 말과 싸움터에 도는 빛깔(M8-06a). 없으면 '화났다!' */
  name: z.string().min(1).max(14).optional(),
  mood: color.optional(),
  /** 짙은 안개나 어둠: 가까운 데만 보인다(맞을 자리는 늘 보인다) */
  fog: z.enum(['mist', 'night']).optional(),
  /** 고비마다 바뀌는 하늘(M8-11a). 그림만 바뀐다 */
  sky: z.enum(['ember', 'rain', 'snow', 'star']).optional(),
  enter: z.array(contentId).min(1).max(4).optional(),
  phrases: z.array(duelPhrase).min(1),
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
/*
 * combat.json 메모
 * 탐험(`jobs/explore.json`)과 산길 창의 '연습'에서 쓴다. 규칙은 `core/duel.ts`, 장면은 `minigames/duel`, 봇 대결은 `npm run sim:combat`(적·무기·장비 조합별 승률·시간). 길이는 화면 픽셀(360×640 기준), 시간은 ms, 빠르기는 px/초, 각도는 도.
 */
export const combatSchema = z.strictObject({
  note,
  /** 몸 크기 `radius`, 이동 `speed`, 치는 동안 느려지는 배율 `slow`, 모으는 시간 `chargeMs`, 구르기 `dash`(빠르기·시간·안 맞는 시간 `safeMs`·다시 쓸 때까지 `cooldownMs`), 돌 던지기 `throw`(피해·빠르기·다시 쓸 때까지), 맞은 뒤 안 맞는 시간 `safeMs`, 빈틈 배율 `openMul`, 몸을 만 적에게 주는 배율 `guardMul` */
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
    /** 사냥꾼의 덫(M8-08d): 싸움이 시작된 자리에 하나. 밟은 적은 발이 묶인다 */
    trap: z.strictObject({ radius: positive, stunMs: ms, emoji }),
    /** 사냥꾼의 급소 보기(M8-08d): 체력이 이 비율로 떨어질 때마다 ms 동안 한쪽(arc도)에 급소가 보인다. 그쪽에서 치면 주저앉는다 */
    vital: z.strictObject({
      at: z.array(ratio).min(1),
      ms,
      arc: z.number().positive().max(360),
      stunMs: ms,
    }),
    /**
     * 방패(M9-20b): 든 지 parryMs 안에 맞으면 딱 맞춰 막은 것. ms = 들고 있는 시간, stunMs = 상대가 흔들리는 시간,
     * safeMs = 막은 뒤 안 맞는 시간
     */
    guard: z.strictObject({ parryMs: ms, ms, cooldownMs: ms, stunMs: ms, safeMs: ms }),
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
        /** weapons[].light·heavy: 치기·모아치기: 피해, 닿는 거리 `reach`, 넓이 `arc`, 맞는 순간 `hitAt`, 전체 시간 `duration`, 밀어내기 `push`, 파고들기 `lunge`, 가시 뚫기 `pierce`, 준비 끊기 `interrupt`(비틀거리는 시간) */
        light: strikeSchema,
        heavy: strikeSchema,
        /** weapons[].bow: 활. 화살의 빠르기 `speed`, 몸 가장자리에서 `near`보다 가까우면 `nearMul`만 들어간다. 두 손이 묶여 맞으면 `hurtMul`배 아프다(M9-03) */
        bow: z
          .strictObject({ speed: positive, near: positive, nearMul: positive, hurtMul: positive })
          .optional(),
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
        /** 특이한 적의 빛깔. 있으면 그림에 물이 들고 둘레가 빛난다 */
        tint: color.optional(),
        /** 큰 사냥의 적이 두르는 것(M8-06a): 불꼬리(고비마다 늘어남), 큰 날개, 번개 두른 긴 몸, 까마귀 떼, 불붙은 숯덩이, 안개 거미, 번개 이무기, 흰 그늘 범, 물빛 용(고비마다 빛깔이 바뀜), 성난 물빛 용(먹빛 몸), 해 먹는 어둠(배 속에 해가 비침) */
        aura: z
          .enum([
            'fire',
            'wing',
            'eel',
            'flock',
            'lump',
            'spider',
            'imugi',
            'tiger',
            'dragon',
            'rage',
            'dusk',
          ])
          .optional(),
        /** 사람(M9-20c): 그림 문자 대신 사람으로 그린다. arm = 손에 든 것 */
        look: lookSchema.optional(),
        arm: z.enum(['club', 'bow', 'net', 'axe']).optional(),
        /** 이긴 뒤 하늘이 달라지는 날에 더 사나워져 돌아온 것(M9-20c). 몸에 붉은 기운이 감돈다 */
        mad: z.literal(true).optional(),
        level: z.string().min(1).max(10),
        desc: z.string().min(1).max(120),
        /** 우두머리의 버릇: 이런 몸짓이 보이면(see) 이렇게(act). 처음 싸우기 전에 보여 준다 */
        tips: z
          .array(
            z.strictObject({
              emoji,
              see: z.string().min(1).max(40),
              act: z.string().min(1).max(60),
            }),
          )
          .length(3)
          .optional(),
      }),
    )
    .min(1),
});
/** 적의 이름과 안내까지만 있는 싸움 규칙. 첫 화면과 함께 받는다 */
export type CombatBase = z.infer<typeof combatSchema>;
export type FoeCard = CombatBase['enemies'][number];

/*
 * foes.json 메모
 * 적의 몸과 버릇. 첫 화면에 필요 없어 싸움 판과 함께 받는다(`data/foes.ts`가 combat.json의 적과 합친다)
 */
export const foesSchema = z.strictObject({
  note,
  foes: z.record(
    contentId,
    z.strictObject({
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
      /** 화났을 때의 고비 */
      rage: duelStage.optional(),
      /** 상위 우두머리의 마지막 고비(M8-10d). rage 다음에 온다 */
      last: duelStage.optional(),
      /** 최종 보스의 넷째 고비(M8-06b). last 다음에 온다 */
      end: duelStage.optional(),
      /** 초최종 보스의 다섯째 고비(M8-11a). end 다음에 온다 */
      peak: duelStage.optional(),
    }),
  ),
  /**
   * 성난 것(M9-20c): from의 몸과 버릇에 여기 적은 것을 덮는다. moves는 더하고, 고비는 적은 칸만 바꾼다
   */
  raging: z.record(
    contentId,
    z.strictObject({
      from: contentId,
      hp: damage,
      /** 본디 행동의 피해에 곱하는 배율. moves에 더한 것은 적은 그대로다 */
      power: positive,
      winText: z.string().min(1).max(80),
      loseText: z.string().min(1).max(80),
      moves: z.array(duelMoveSchema).min(1),
      rage: duelStage.partial(),
      last: duelStage.partial(),
      end: duelStage.partial(),
      peak: duelStage,
    }),
  ),
});
export type FoeBody = z.infer<typeof foesSchema>['foes'][string];

/** 싸울 때 쓰는 온전한 규칙 */
export type CombatEnemy = FoeCard & FoeBody;
export type CombatConfig = Omit<CombatBase, 'enemies'> & {
  enemies: CombatEnemy[];
  /** 모아치기가 남기는 불(무기에 새긴 버릇에서 온다) */
  burn?: number;
  spark?: number;
  /** 무기의 갈래와 지금 단의 힘(M9-20b) */
  path?: { kind: PathKind; power: number };
};
export type CombatWeapon = CombatConfig['weapons'][number];
export type CombatStrike = CombatWeapon['light'];
export type CombatMove = CombatEnemy['moves'][number];

/** 두드린 모양이 싸움에 곱하는 배율(M9-20a): 그냥 치기·모아치기의 피해, 닿는 거리 */
const shapeModsSchema = z.strictObject({
  light: positive.optional(),
  heavy: positive.optional(),
  reach: positive.optional(),
});
export type PathDef = z.infer<typeof gearSchema>['paths']['list'][number];
export type ShapeMods = z.infer<typeof shapeModsSchema>;

/** 무기의 갈래가 싸움에서 하는 일(M9-20b). 세기 `power`의 뜻도 저마다 다르다 */
const PATH_KINDS = [
  /** 네 번째마다 한 번 더 벤다(그 피해의 비율) */
  'flurry',
  /** 모아치기가 칼바람을 날린다(모아치기 피해의 비율) */
  'wave',
  /** 창끝으로 맞히면 더 아프다(더하는 비율) */
  'tip',
  /** 날아오는 것을 쳐서 되돌린다(모아치기 피해의 배) */
  'sweep',
  /** 모아치기가 둘레를 울린다(모아치기 피해의 비율) */
  'quake',
  /** 여섯 번째마다 휘청하게 한다(ms) */
  'daze',
  /** 양옆으로 한 대씩 더 쏜다(그 피해의 비율) */
  'volley',
  /** 끝까지 당긴 화살이 웅크린 적을 뚫고 준비를 끊는다(ms) */
  'skewer',
] as const;
export type PathKind = (typeof PATH_KINDS)[number];
/** 그냥 치기·모아치기에 곱하는 배율 */
const pathMods = z.strictObject({
  damage: positive.optional(),
  duration: positive.optional(),
  reach: positive.optional(),
  arc: positive.optional(),
});

// ── gear.json: 장비 강화와 대장장이 (M5-03, PLAN §4.9) ─────────
/** 강화 단계마다 드는 재료 수. 0이면 그 단계에는 안 든다 */
const upgradeMaterial = z.strictObject({
  item: contentId,
  qty: z.array(z.number().int().nonnegative()).min(1),
});
/*
 * gear.json 메모
 * `upgrade.materials[칸][단계]`: 드는 재료와 +1~+5별 수량. 강화는 늘 성공한다
 * 무기·갑옷은 `tools.json`의 도구다(칸에 `gear: true`: `slot.weapon`·`slot.armor`, ID는 `tool.weapon.*`·`tool.armor.*`). 도구점에는 나오지 않고 대장간 창에서 판다. 만드는 재료와 만드는 지역은 도구의 `made`, 무기 버릇은 `style`(`combat.json`의 무기).
 */
/** 보석 효과: add는 힘만큼 곱해 더하고, mul은 1 + mul × 힘을 곱한다. once는 힘과 상관없이 그대로 */
const gemEffect = z.union([
  z.strictObject({ stat: statId, add: z.number().positive(), once: z.literal(true).optional() }),
  z.strictObject({ stat: statId, mul: positive.max(1) }),
]);
export type GemEffect = z.infer<typeof gemEffect>;
export const gearSchema = z.strictObject({
  note,
  upgrade: z.strictObject({
    /** 단계마다 드는 돈 ÷ 장비 값 */
    moneyRatio: z.array(positive).min(1),
    /** 끝까지 두드린 뒤에도 이것이 있으면 한 단계씩 끝없이 오른다(M8-11a) */
    past: z.strictObject({ item: contentId, qty: count }),
    /** 장비 칸 → 한 단계에 오르는 비율 */
    rate: z.record(contentId, positive),
    /** 장비 칸 → 장비 단계(1부터) → 재료 */
    materials: z.record(contentId, z.array(z.array(upgradeMaterial).min(1)).min(1)),
  }),
  /** 벼린 장비의 품질 한 단계에 오르는 비율 */
  qualityRate: positive,
  /**
   * 깨어난 전설 장비(M8-06d): 더하는 힘에 add, 곱하는 힘에 mul을 곱한다.
   * drop = 최종 보스를 이겼을 때 깨어난 채로 얻을 확률(%). 제 하늘이면 sky. 못 얻을 때마다 그날 확률만큼 쌓인다
   */
  awake: z.strictObject({
    add: z.number().min(1),
    mul: z.number().min(1),
    drop: z.strictObject({ base: count, sky: count }),
  }),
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
            /** 모아치기가 남기는 불: 그 피해의 이만큼이 조금 뒤까지 더 들어간다 */
            burn: positive.optional(),
            /** 구를 때 안 맞는 시간 */
            safe: positive.optional(),
            /** 빈틈에 치는 피해 */
            open: positive.optional(),
            /** 네 번째 치기마다 피해의 이만큼이 번개로 더 들어간다 */
            spark: positive.optional(),
          }),
          /** 큰 사냥에서 처음 이겨야 배우는 에픽 버릇(M8-06a): 그 문과 따로 드는 재료 */
          from: z
            .strictObject({
              door: contentId,
              items: z.array(z.strictObject({ item: contentId, qty: z.number().int().positive() })),
              /** 그 문의 성난 것을 이겨야 배운다(M9-20c) */
              fury: z.literal(true).optional(),
            })
            .optional(),
        }),
      )
      .min(2),
  }),
  /** 내구도와 수리(M8-09a). 규칙은 core/repair.ts */
  repair: z.strictObject({
    /** 남은 내구도의 구간. 높은 것부터이고 마지막은 0(망가짐) */
    bands: z
      .array(
        z.strictObject({
          min: z.number().int().min(0).max(99),
          name,
          /** 이 구간에서 장비의 힘에 곱하는 배율 */
          mul: positive.max(1),
          /** 고치는 돈 ÷ 장비 값(구간의 위쪽 끝, 아래쪽 끝) */
          money: z.tuple([z.number().min(0).max(0.5), z.number().min(0).max(0.5)]),
          /** 물건 갈래 → 만들 때 든 재료의 비율(내림) */
          items: z.record(key, positive.max(0.5)),
        }),
      )
      .min(2),
    /** 한 번 싸울 때 닳는 만큼. 갑옷은 잃은 체력의 두 배 비율만큼만 */
    wear: z.strictObject({
      foe: z.number().int().positive(),
      odd: z.number().int().positive(),
      elite: z.number().int().positive(),
      boss: z.number().int().positive(),
      hunt: z.number().int().positive(),
      final: z.number().int().positive(),
    }),
    /** 지면 더 닳는 만큼 */
    lostExtra: z.number().int().positive(),
    /** 이만큼 이하로 남으면 마을 문에서 알려 준다 */
    warnAt: z.number().int().positive(),
    /** 직접 고치기: 이 설비의 공방 판. 돈의 배율과 '잘 든 날'이 되는 품질 */
    hand: z.strictObject({
      moneyMul: positive.max(1),
      facility: contentId,
      region: contentId,
      keenQuality: z.number().int().positive(),
    }),
    /** 잘 든 날: 힘의 배율과 이어지는 나들이 수 */
    keen: z.strictObject({ mul: positive, outings: z.number().int().positive() }),
  }),
  /** 달구고 두드리기(M9-20a). 규칙은 core/forge.ts. ways는 등·날·끝의 차례 */
  forge: z.strictObject({
    slot: contentId,
    /** 드는 돈 ÷ 무기 값 */
    moneyRatio: positive,
    items: z.array(z.strictObject({ item: contentId, qty: count })).min(1),
    /** 달구는 횟수와, 한 달굼에서 몇 타째에 늘어나는 만큼 */
    heats: count,
    gain: z.array(count).min(2),
    /** 같은 자리를 이만큼 잇달아 치면 금이 가고 줄어드는 만큼 */
    crackAt: z.number().int().min(2),
    crackLoss: count,
    /** 단계마다 드는 점수 */
    tiers: z.tuple([count, count, count]),
    /** 셋이 고를 때 이름 앞에 붙는 말 */
    even: name,
    ways: z
      .array(
        z.strictObject({
          name,
          part: name,
          emoji,
          word: name,
          desc: z.string().min(1).max(40),
          tiers: z.array(shapeModsSchema).length(3),
        }),
      )
      .length(3),
  }),
  /** 무기의 갈래(M9-20b): 무기마다 둘. 들고 이길수록 그 갈래의 익힘이 쌓여 3단까지 자란다 */
  paths: z.strictObject({
    /** 단계마다 드는 익힘. 처음부터 1단이다 */
    tiers: z.tuple([z.literal(0), count, count]),
    /** 이긴 싸움마다 쌓이는 익힘 */
    gain: z.strictObject({
      foe: count,
      odd: count,
      elite: count,
      boss: count,
      hunt: count,
      final: count,
    }),
    list: z
      .array(
        z.strictObject({
          id: contentId,
          style: contentId,
          name,
          emoji,
          desc: z.string().min(1).max(60),
          kind: z.enum(PATH_KINDS),
          power: z.tuple([positive, positive, positive]),
          light: pathMods,
          heavy: pathMods,
          /** 힘을 모으는 시간의 배율 */
          charge: positive.optional(),
        }),
      )
      .min(2),
  }),
  /** 전설 합치기(M9-20b): 이 단의 무기 하나가 다른 하나의 힘을 받는다. 드는 돈 ÷ 받는 무기 값 */
  fuse: z.strictObject({ slot: contentId, tier: count, moneyRatio: positive }),
  /** 쇠 섞기(M8-09b): 장인 비법 2단. 무기·갑옷마다 하나씩 입히고, 다시 입히면 바뀐다 */
  alloys: z.strictObject({
    /** 드는 돈 ÷ 장비 값 */
    moneyRatio: positive,
    list: z
      .array(
        z.strictObject({
          id: contentId,
          name,
          emoji,
          color: z.string().regex(/^#[0-9a-f]{6}$/),
          desc: z.string().min(1).max(40),
          items: z.array(z.strictObject({ item: contentId, qty: count })).min(1),
          weapon: z.array(effectSchema).min(1),
          armor: z.array(effectSchema).min(1),
        }),
      )
      .min(2),
  }),
  /** 무기에 넣는 보스의 넋(M9-105). kit은 core/souls.ts의 짓, word는 넋이 든 무기의 이름 앞에 붙는다 */
  souls: z
    .array(
      z.strictObject({
        id: contentId,
        kit: z.enum(['tusk', 'tongue', 'scale']),
        door: contentId,
        name,
        emoji,
        word: name,
        desc: z.string().min(1),
      }),
    )
    .min(1),
  /** 보석 박기(M8-09b). 규칙은 core/gems.ts */
  gems: z.strictObject({
    note,
    /** 이 단계부터 보석 자리가 있다. 재료로 만든 작업 도구는 단계와 상관없이 있다 */
    minTier: count,
    /** 보석 자리가 있는 작업 도구 칸. 판에서 물건을 얻는 일이어야 효과가 다 듣는다 */
    workSlots: z.array(contentId),
    sockets: z.literal(2),
    /** 이 일의 비법 단계에 오르면 자리가 하나 더 생긴다(짝은 앞의 두 자리로만 본다) */
    extra: z.strictObject({ job: contentId, tier: count }),
    /** 보석의 등급 → 힘 */
    power: z.record(key, count),
    natures: z
      .array(
        z.strictObject({
          id: key,
          name,
          emoji,
          color: z.string().regex(/^#[0-9a-f]{6}$/),
          items: z.array(contentId).min(1),
          /** 하나만 박아도 붙는 효과(힘 1마다): 무기·갑옷 / 작업 도구 */
          gear: z.array(gemEffect).min(1),
          work: z.array(gemEffect).min(1),
        }),
      )
      .min(2),
    pairs: z
      .array(
        z.strictObject({
          natures: z.tuple([key, key]),
          name,
          /** 짝의 효과. 두 보석 가운데 약한 쪽의 힘 1마다 */
          gear: z.array(gemEffect).min(1),
          work: z.array(gemEffect).min(1),
        }),
      )
      .min(1),
  }),
});
export type GearConfig = z.infer<typeof gearSchema>;
export type TraitDef = GearConfig['engrave']['traits'][number];
export type ForgeConfig = GearConfig['forge'];
export type SoulDef = GearConfig['souls'][number];
export type AlloyDef = GearConfig['alloys']['list'][number];
export type GemNature = GearConfig['gems']['natures'][number];
export type GemPair = GearConfig['gems']['pairs'][number];

// ── jobs/explore.json: 탐험 (M5-04, PLAN §4.9) ───────────────
const lootRange = z.strictObject({ item: contentId, qty: range(z.number().int().nonnegative()) });
/** 싸워 이겼을 때 얻는 것. chance = 나올 확률(없으면 꼭) */
const foughtLoot = lootRange.extend({ chance: ratio.optional() });
const exploreRoomSchema = z.discriminatedUnion('kind', [
  /** 싸움터: 적 하나를 쫓아내야 나갈 수 있다. hp·damage는 적의 체력·피해 배율 */
  z.strictObject({
    id: contentId,
    kind: z.literal('fight'),
    /** 특이한 적의 방(M8-08d): 이 방의 적이 나오는 필드에서 가끔 그 하나를 대신한다 */
    odd: contentId.optional(),
    foe: contentId,
    hp: positive,
    damage: positive,
    loot: z.array(foughtLoot).min(1),
  }),
  /** 줍는 곳: 덤불·바위를 쳐서 물건을 꺼낸다. 자리마다 loot 하나(비중) */
  z.strictObject({
    id: contentId,
    kind: z.literal('gather'),
    art: z.enum(['bush', 'rock', 'mud', 'cache']),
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
]);
/*
 * jobs/explore.json 메모
 * 규칙은 `core/explore.ts`(능력치·강화·잠금)와 `core/field.ts`(그날의 적과 줍는 것), 장면은 `minigames/field`. 승률·시간·전리품 값은 `npm run sim:explore`.
 */
export const exploreSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  unlock: conditionSchema,
  toolSlot: contentId,
  round: z.strictObject({ hours: z.number().int().positive() }),
  /** 가방 음식 칸 `packFood`, 화약 `packBombs`, 희귀 재료 확률 `rareChance`와 늦어도 나오는 횟수 `rareBy` */
  params: z.strictObject({
    /** 가방에 넣을 수 있는 먹을 것·화약 수 */
    packFood: z.number().int().positive(),
    packBombs: z.number().int().nonnegative(),
    bombItem: contentId,
    /** 안쪽 필드에 희귀 재료가 있을 확률과, 늦어도 몇 번째에는 반드시 있는지 */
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
  /** 산길: 지역, 여는 조건 `unlock`, 그림 분위기 `theme`(`wood`·`mist`·`cave`·`night`·`snow`, 색은 `minigames/duel/draw.ts` LAND), 희귀 재료 `rare` */
  sites: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        theme: z.enum(['wood', 'mist', 'cave', 'night', 'snow']),
        region: contentId,
        unlock: conditionSchema,
        desc: z.string().min(1).max(120),
        /** 희귀 재료 */
        rare: contentId,
        /** 방: `fight`(적, 체력·피해 배율, 전리품), `gather`(덤불·바위) */
        rooms: z.array(exploreRoomSchema).min(1),
        /** 맨 끝 우두머리. 이길 때마다 희귀 재료 하나와 loot */
        boss: z.strictObject({
          foe: contentId,
          hp: positive,
          damage: positive,
          loot: z.array(foughtLoot),
        }),
        /** 우두머리를 처음 쫓아내면 늘 얻는 효과 */
        reward: z.strictObject({
          effects: z.array(effectSchema),
          text: z.string().min(1).max(80),
          /** 그림 쪽지: 이 전설의 자리 실마리를 함께 얻는다 */
          legend: contentId.optional(),
        }),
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
/** 속성(LOOP §6.3): 물(불) · 바람(안개) · 땅(번개) · 빛(그림자)을 이긴다 */
const petAttr = z.enum(['water', 'wind', 'earth', 'light']);
/** 펫의 분야(M8-08f): 채굴 · 농사 · 낚시 · 장사와 숲 */
const petField = z.enum(['mine', 'farm', 'sea', 'road']);
/**
 * 자라며 재주에 붙는 새 힘(M9-04). 재주를 부릴 때마다: strike = 뒤이어 때림(내 모아치기의 몇 배), fury = 몇 초 동안 내 피해 +비율,
 * heal = 체력을 그 몫만큼 채움, stun = 적을 몇 초 멈춤, shield = 다음 공격 한 번을 막음. quick = 재주가 그 비율만큼 빨리 참
 */
const giftKind = z.enum(['strike', 'fury', 'heal', 'stun', 'shield', 'quick']);
const petGift = z.strictObject({
  name,
  kind: giftKind,
  value: positive,
});
export type PetGift = z.infer<typeof petGift>;
/** 큰 재주(M9-05): 기운이 가득 찼을 때 터뜨린다. hits번, 한 번에 모아치기의 power배 */
const petBurst = z.strictObject({
  /** 연출. 아홉 마리가 저마다 다르다 */
  look: z.enum([
    'quake',
    'cocoon',
    'flood',
    'claws',
    'sunset',
    'moon',
    'pillars',
    'gallop',
    'breath',
  ]),
  name,
  desc: z.string().min(1).max(70),
  hits: z.number().int().positive(),
  power: positive,
  /** 끝난 뒤 적이 처음 준비하는 공격을 멈추고 넘어뜨리는 시간(초) */
  stun: positive,
  /** 함께 붙는 힘(재주에 붙는 힘과 뜻이 같다) */
  heal: positive.optional(),
  shield: positive.optional(),
  fury: positive.optional(),
  /** 나를 태우고 적 곁에 내려선다 */
  carry: z.literal(true).optional(),
});
export type PetBurst = z.infer<typeof petBurst>;
/** 하루 한 번 큰 부탁(M9-05 ②). value: flight 횟수 / sun 시간 */
const petFavor = z.strictObject({
  kind: z.enum(['mend', 'haul', 'flow', 'track', 'recall', 'ripen', 'market', 'flight', 'sun']),
  emoji,
  name,
  desc: z.string().min(1).max(80),
  value: z.number().int().positive().optional(),
});
export type PetFavor = z.infer<typeof petFavor>;
/**
 * 등에 타는 맛(M9-05 ③). pass = 지나갈 수 있는 곳, speed = 걸음의 배수, power = 타고 싸울 때 더하는 피해,
 * feat = smash 부딪힌 바위가 부서짐 / swim 물에서 더 빠름 / leap 구르기가 뛰어넘기로(hop배 멀리) / scare 구르면 곁의 적이 달아남,
 * sky = 하늘 날기에 태워 줌
 */
const rideWay = z.enum(['water', 'cliff', 'rock']);
const petRide = z.strictObject({
  name,
  desc: z.string().min(1).max(60),
  pass: z.array(z.enum([...rideWay.options, 'tree'])),
  feat: z.enum(['smash', 'swim', 'leap', 'scare']).optional(),
  hop: positive.optional(),
  speed: positive,
  power: positive,
  sky: z.boolean().optional(),
});
export type PetRide = z.infer<typeof petRide>;
/** 하늘에 뜨는 섬(M9-05 ③). color = 빛깔, loot 가운데 하나가 든다 */
const skyIsle = z.strictObject({
  id: contentId,
  name,
  emoji,
  color: z.string(),
  loot: z
    .array(
      z.strictObject({
        item: contentId,
        qty: range(z.number().int().positive()),
        weight: positive,
      }),
    )
    .min(1),
});
export type SkyIsle = z.infer<typeof skyIsle>;
export type RideWay = z.infer<typeof rideWay>;
export const petSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** 우는 소리 */
  sound: z.string().min(1).max(10),
  /** 등급. 없으면 일반(M8-08e) */
  rarity: z.enum(['rare', 'epic', 'legend', 'mythic']).optional(),
  /** 정해진 속성. 없으면 마리마다 다르게 타고난다 */
  attr: petAttr.optional(),
  /** 일터에서 온 힘을 내는 분야 */
  field: petField,
  desc: z.string().min(1).max(100),
  /** 만나는 자리 번호(fields.json meets.forks)와, 친해지기까지 먹이를 줄 횟수 */
  meet: z
    .strictObject({
      site: contentId,
      fork: z.number().int().nonnegative(),
      gifts: z.number().int().min(1).max(5),
    })
    .optional(),
  /** 이기면 따라나서는 적: 정예(foes)와 특이한 적(odd). 만나서 사귀는 동물에게는 없다 */
  from: z
    .strictObject({
      foes: z.array(contentId).min(1),
      odd: z.array(contentId),
      /** 따라나서는 대신 알을 남긴다(전설, M8-06c). 부뚜막에서 음식을 주면 깨어난다 */
      egg: contentId.optional(),
    })
    .optional(),
  /** 이야기에서 구해 오는 펫(M9-62e): 사귀지도 이기지도 않는다. hint = 아직 모를 때의 실마리 */
  rescue: z.strictObject({ hint: z.string().min(1).max(40) }).optional(),
  /** 좋아하는 것: 시장 분류 또는 물건 */
  likes: z.strictObject({ categories: z.array(key), items: z.array(contentId) }),
  /** 전설부터: 자랄 때마다(등급의 grow 레벨) 하나씩 붙는 새 힘 */
  grow: z.array(petGift).max(4).optional(),
  /** 전설부터: 큰 재주(M9-05) */
  burst: petBurst.optional(),
  /** 전설부터: 하루 한 번 큰 부탁(M9-05 ②) */
  favor: petFavor.optional(),
  /** 전설부터: 타는 맛(M9-05 ③) */
  ride: petRide.optional(),
  /** 전투 재주. power의 뜻은 종류마다 다르다(core/duel) */
  trick: z.strictObject({
    kind: z.enum(['bark', 'splash', 'swirl', 'dig', 'ram']),
    name,
    desc: z.string().min(1).max(60),
    cooldownMs: byLevel,
    ms: byLevel,
    power: byLevel,
    /** 초전설이 맨 앞에 서면 늘 켜진 힘: revive 한 번 되살림 / regen 체력이 계속 참 / wash 큰 공격을 한 번 지움 */
    boon: z
      .strictObject({
        kind: z.enum(['revive', 'regen', 'wash']),
        /** 되살아나는 체력의 몫 / 1초에 차는 체력의 몫 / 막는 횟수 */
        value: positive,
        desc: z.string().min(1).max(60),
      })
      .optional(),
  }),
  /**
   * 판 재주(M8-08e): 데리고 있으면 그 노가다 판에서 uses번 부린다.
   * catch 떨어지는 상자 받기 / fetch 놓친 고기 물어 오기 / dig 단단한 칸 단번에 파기 / burrow 안전한 칸 미리 파기 /
   * graze 잡초 먹기 / gulp 벌레 먹기 / pollen 심은 것을 하루 빨리 키우기 / hint 손님의 마지막 값 귀띔 / hold 떠나는 손님 붙잡기 / crowd 손님 더 부르기 /
   * smelt 단단한 칸 여럿을 한꺼번에 녹이기 / ember 화덕이 식지 않음 / rack 말리는 묶음 더하기 / herd 귀한 그림자를 찌 앞으로 /
   * ride 필드에서 타고 달리기 / scent 특이한 적 찾기 /
   * gleam 값진 것이 묻힌 칸이 처음부터 빛남 / temper 벼린 것이 한 등급 위로 / moon 심은 것이 이튿날 다 자람 / relish 음식이 한 등급 위로 /
   * shoal 판마다 귀한 그림자 하나 / gill 숨이 닳지 않음 / fly 필드를 지나는 시간이 없음 / load 장삿짐을 (1 + uses)배로 /
   * melt 단단한 칸이 한 번에 깨짐 / lure 큰 그림자 부르기 / breath 물질하는 숨 더하기 / scout 지도에 숨은 곳 비추기
   */
  play: z
    .array(
      z.strictObject({
        job: contentId,
        trick: z.enum([
          'catch',
          'fetch',
          'dig',
          'burrow',
          'graze',
          'pollen',
          'hint',
          'hold',
          'gulp',
          'crowd',
          'smelt',
          'ember',
          'rack',
          'herd',
          'ride',
          'scent',
          'melt',
          'lure',
          'breath',
          'scout',
          'gleam',
          'temper',
          'moon',
          'relish',
          'shoal',
          'gill',
          'fly',
          'load',
        ]),
        uses: z.number().int().min(1).max(9),
        desc: z.string().min(1).max(60),
      }),
    )
    .min(1),
  /**
   * 마을 도움. pay = 보수 +비율, extra = 판이 끝나고 얻은 것 하나를 더 가져올 확률,
   * harvest = 거두는 양 +비율, news = 날마다 알려 주는 다른 지역 시세 가짓수,
   * boost = 그 일로 얻은 보통 물건과 보수 +비율(밭일이면 거둘 때). facilities가 있으면 공방은 그 작업대만
   */
  help: z.strictObject({
    kind: z.enum(['pay', 'extra', 'harvest', 'news', 'boost']),
    jobs: z.array(contentId),
    facilities: z.array(contentId).optional(),
    rate: byLevel,
    desc: z.string().min(1).max(60),
  }),
  /**
   * 하늘에서 늘 함께하는 펫(새끼 용, M8-06e). 한 마리뿐이고, 함께하는 자리도 일터 자리도 쓰지 않는다.
   * chance 알을 남길 확률이자 못 얻을 때마다 더하는 확률 / offer 알에 바치는 것(하나씩 모두) / tier 마지막에 먹일 음식 등급 /
   * work 모든 일터에 저마다 내는 힘 / luck 귀한 것이 나올 확률에 곱함 / cryDays 하늘을 다시 부르기까지의 날 / hours 짐을 싣고 옆 마을까지
   */
  soar: z
    .strictObject({
      chance: ratio,
      offer: z.array(contentId).min(1),
      tier: z.number().int().nonnegative(),
      work: positive,
      luck: positive,
      cryDays: z.number().int().positive(),
      hours: z.number().int().positive(),
      powers: z.array(z.strictObject({ emoji, desc: z.string().min(1).max(60) })).min(1),
    })
    .optional(),
});
export type PetDef = z.infer<typeof petSchema>;
export type PetWay = z.infer<typeof petsSchema>['ways']['kinds'][number];
export type PetTrickKind = PetDef['trick']['kind'];
export type PetPost = z.infer<typeof petPost>;
/** 별식 등급 두 단계의 배율 */
const wayRanks = z.tuple([positive, positive]);
/*
 * pets.json 메모
 * 규칙은 `core/pets.ts`, 싸움 재주는 `core/duel.ts`(stepPet). 재주·도움 배열은 그 등급 steps의 다섯 레벨 값이다.
 */
const petGrade = z.strictObject({
  cap: z.number().int().positive(),
  steps: z.array(z.number().int().positive()).length(5),
  /** chance = 정예를 이겼을 때, miss = 못 얻을 때마다 더함, odd = 특이한 적 */
  drop: z
    .strictObject({
      unlock: conditionSchema,
      chance: ratio,
      miss: ratio,
      odd: ratio,
      /** 초전설: 제 날씨의 확률. 못 얻으면 그 판의 확률만큼 쌓인다(miss 대신) */
      sky: ratio.optional(),
    })
    .optional(),
  /** 더 가져온 물건의 품질. 늘어난 몫을 양과 값에 나눈다(M8-06c) */
  fine: z.number().int().positive().optional(),
  /** 같은 등급의 정수로 상한 올리기(M8-08f). help = 끝까지 올린 펫의 도움이 커지는 몫(배열이 처음 상한에서 끝날 때) */
  raise: z.strictObject({
    step: z.number().int().positive(),
    cost: z.array(z.number().int().positive()).min(1),
    help: z.number().min(1).max(2).optional(),
    /** 끝 레벨 뒤에도 이 물건 하나로 한 단계씩 끝없이 오르고, 한 단계마다 힘과 도움이 power만큼 커진다(M8-11a) */
    past: z.strictObject({ item: contentId, power: positive }).optional(),
  }),
  /** 걸음과 재주 부리러 달려가는 빠르기(M9-04) */
  pace: positive,
  /** 모습이 달라지고 새 힘이 붙는 레벨(M9-04) */
  grow: z.array(z.number().int().positive()).max(4).optional(),
  /** 펫 장수에게 파는 값 */
  price: z.number().int().positive(),
  /** 일터에 두면 하는 일(일꾼 한 명 = 1). steps의 다섯 레벨 값 */
  work: byLevel,
});
/** 펫 일터(M8-08f). 밤 정산 때 일한다. 일꾼의 자원량은 쓰지 않는다 */
const petPost = z.strictObject({
  id: contentId,
  name,
  emoji,
  field: petField,
  /**
   * gather = 물건을 가져옴, craft = 정해 준 레시피를 만듦, kitchen = 정해 준 음식을 만듦, farm = 밭을 돌보고 시들기 전에 거둠,
   * shop = 가게 손님을 더 부름, cart = 정해 준 물건을 다른 마을에 팖, patrol = 숲의 귀한 재료와 특이한 적을 찾음
   */
  kind: z.enum(['gather', 'craft', 'kitchen', 'farm', 'shop', 'cart', 'patrol']),
  region: contentId,
  /** 물건 목록(gather)이나 레시피(craft)를 빌려 오는 일꾼의 일터 */
  worksite: contentId.optional(),
  products: z.array(z.strictObject({ item: contentId, weight: positive })).optional(),
  /** 마을에서 일하는 모습이 보이는 자리의 가운데(가게는 빌린 가게 앞) */
  spot: z.tuple([z.number(), z.number()]),
  /** 지역이 열린 것에 더해 필요한 조건 */
  unlock: conditionSchema.optional(),
  /** 힘 1(일꾼 한 명)이 하룻밤에 하는 양: 개수 / 묶음 / 그릇 / 돌봄 점수 / 손님 배수에 더할 값 / 나르는 부피 / 찾을 확률 */
  output: positive,
  desc: z.string().min(1).max(70),
});
export const petGearSlot = z.enum(['collar', 'saddle', 'bell']);
export type PetGearSlot = z.infer<typeof petGearSlot>;
/** 재주 하나. need = 익히는 데 드는 하트, duel = 싸움 재주에 더하는 비율, gift = 재주에 붙는 힘 */
const petSkill = z.strictObject({
  id: contentId,
  name,
  emoji,
  group: z.enum(['fight', 'field', 'work', 'master']),
  need: z.number().int().positive(),
  min: z.enum(['rare', 'epic', 'legend', 'mythic']).optional(),
  duel: z
    .strictObject({
      power: ratio.optional(),
      ms: ratio.optional(),
      pace: ratio.optional(),
      quick: ratio.optional(),
    })
    .optional(),
  gift: z.strictObject({ kind: giftKind, value: positive }).optional(),
  effects: z.array(effectSchema),
});
export type PetSkill = z.infer<typeof petSkill>;
export const petsSchema = z.strictObject({
  note,
  /** 먹이 밥값 food냥에 경험치 1, 마당에서 쉬는 펫이 받는 내 경험치의 몫 */
  xp: z.strictObject({ food: positive, rest: ratio }),
  /** 등급마다: 레벨 상한과, 다섯 칸 배열(재주·도움)이 가리키는 레벨. drop = 싸워 이겨 얻는 확률 */
  grades: z.strictObject({
    common: petGrade,
    rare: petGrade,
    epic: petGrade,
    legend: petGrade,
    mythic: petGrade,
  }),
  /**
   * 승급(M8-10b): 윗등급 정수 essence개. tricks = 그 등급에 같은 재주를 가진 펫이 없을 때의 값.
   * bowls = 알을 깨우는 음식 그릇 수(M8-06c)
   */
  promote: z.strictObject({
    essence: z.number().int().positive(),
    bowls: z.number().int().positive(),
    tricks: z.record(
      z.enum(['rare', 'epic', 'legend']),
      z.record(key, z.strictObject({ cooldownMs: byLevel, ms: byLevel, power: byLevel })),
    ),
  }),
  /** 승급해서 전설이 된 펫이 자라며 얻는 힘. 싸움 재주의 종류마다 */
  grown: z.record(z.enum(['bark', 'splash', 'swirl', 'dig', 'ram']), z.array(petGift)),
  /** 승급해서 전설이 된 펫의 큰 재주. 싸움 재주의 종류마다(M9-05) */
  bursts: z.record(z.enum(['bark', 'splash', 'swirl', 'dig', 'ram']), petBurst),
  /** 숨은 빛깔(M9-04 ③). when에 적힌 것이 모두 맞을 때 놀아 주면 찾는다 */
  coats: z.array(
    z.strictObject({
      id: contentId,
      name,
      color,
      hint: z.string().min(1).max(60),
      when: z.strictObject({
        weather: z.array(contentId).optional(),
        season: contentId.optional(),
        fromHour: z.number().int().optional(),
        sky: z.array(contentId).optional(),
        market: z.literal(true).optional(),
        /** 이만큼 친하고, 재주를 이만큼 익히고, 보석 박은 장비를 이만큼 걸었을 때 */
        bond: z.number().int().positive().optional(),
        known: z.number().int().positive().optional(),
        jewels: z.number().int().positive().optional(),
      }),
    }),
  ),
  /** 둥지: 이만큼 친한 둘이 며칠 품는다 */
  nest: z.strictObject({ bond: z.number().int().positive(), days: z.number().int().positive() }),
  /** 하늘 날기(M9-05 ③): 드는 시간, 하루에 뜨는 섬의 수 */
  sky: z.strictObject({
    hours: z.number().int().positive(),
    count: z.number().int().positive(),
    isles: z.array(skyIsle),
  }),
  /** 가르쳐 끼우는 재주 서른(M9-04 ②) */
  skills: z.strictObject({
    /** 등급마다 끼우는 자리 */
    slots: z.strictObject({
      common: z.number().int().positive(),
      rare: z.number().int().positive(),
      epic: z.number().int().positive(),
      legend: z.number().int().positive(),
      mythic: z.number().int().positive(),
    }),
    /** 한 번 놀아 주는 데 드는 시간 */
    hours: z.number().int().positive(),
    /** 장날 뽐내기: 익힌 재주 하나마다 pay × (등급 차례 + 1)냥, 친함 bond */
    show: z.strictObject({ pay: z.number().int().positive(), bond: z.number().int().positive() }),
    list: z.array(petSkill).min(1),
  }),
  /** 펫 장비 셋(M9-04 ②). max = 한 가지를 몇 개까지 만드는지 */
  gear: z.strictObject({
    max: z.number().int().positive(),
    slots: z.array(
      z.strictObject({
        id: petGearSlot,
        name,
        emoji,
        desc: z.string().min(1).max(40),
        by: z.enum(['power', 'pace', 'quick']),
        value: z.array(ratio).min(1),
      }),
    ),
    /** 단계마다: 첫 칸이 새로 만드는 값 */
    cost: z.array(
      z.strictObject({
        money: z.number().int().positive(),
        items: z.record(
          petGearSlot,
          z.array(z.strictObject({ item: contentId, qty: z.number().int().positive() })),
        ),
      }),
    ),
    /** 보석의 성질마다 재주에 붙는 힘(보석의 힘 1마다) */
    gems: z.array(z.strictObject({ nature: key, kind: giftKind, value: positive })),
  }),
  /** 짝패(M8-10b): 둘을 함께 데리고 다니면 붙는 효과. 승급해도 종류는 그대로라 짝도 그대로다 */
  duos: z.array(
    z.strictObject({
      pets: z.tuple([contentId, contentId]),
      name,
      desc: z.string().min(1).max(60),
      effects: z.array(effectSchema).min(1),
    }),
  ),
  /** 같은 정수 몇 개가 윗등급 하나가 되는지 */
  fuse: z.number().int().min(2).max(9),
  /** 이미 사귄 동물을 숲에서 또 만나는 날의 확률 */
  again: ratio,
  /** 곁에서 걷는 수. 맨 앞의 하나가 싸움에 나선다 */
  company: z.number().int().min(1).max(4),
  /** 효과가 듣는 자리(M8-10e): n번째 자리가 열리는 내 레벨 */
  slots: z.array(z.number().int().positive()).min(1).max(10),
  /** 며칠 동안 자리를 늘리는 것. 물약과 음식은 함께 듣는다. meal.add는 minTier 등급부터 차례로 */
  extra: z.strictObject({
    tonic: z.strictObject({ item: contentId, add: count, days: count }),
    meal: z.strictObject({ minTier: count, add: z.array(count).min(1), days: count }),
  }),
  attrs: z.array(z.strictObject({ id: petAttr, name, emoji, color })).length(4),
  fields: z.array(z.strictObject({ id: petField, name, emoji })).length(4),
  /** 분야가 안 맞는 펫이 일터에서 내는 힘의 몫 */
  off: ratio,
  /** 펫 일터. 앞에 적힌 것일수록 '알아서 배치'가 먼저 채운다 */
  posts: z.array(petPost).min(1),
  /** 동료 마당. 첫 번째는 처음 모습. posts = 펫을 둘 수 있는 일터 수와 한 곳에 두는 마리 수 */
  yard: z
    .array(
      z.strictObject({
        name,
        emoji,
        price: money,
        posts: z.strictObject({
          sites: z.number().int().positive(),
          each: z.number().int().positive(),
        }),
        desc: z.string().min(1).max(60),
      }),
    )
    .min(1),
  /**
   * 별식(M8-02c): minTier 등급부터의 음식을 minLevel 단계부터 먹이면 자라는 방향이 정해진다.
   * power·ms·cooldown은 싸움 재주, help는 마을 도움에 곱하는 값([귀한 음식, 그보다 좋은 음식])
   */
  ways: z.strictObject({
    /** ways.minTier·minLevel: 별식으로 쳐 주는 음식 등급, 별식을 먹는 동료 단계 (M8-02c, PLAN §4.16) */
    minTier: z.number().int().min(0),
    minLevel: z.number().int().positive(),
    /** 자라는 방향. `color` 목도리 색, `size` 몸 크기 배율. `power`·`ms`·`cooldown`(싸움 재주)과 `help`(마을 도움)는 [1단, 2단] 배율 */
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
export type PetDuo = PetsConfig['duos'][number];

// ── works.json: 설비와 마을 사업 (M6-01·M6-02, PLAN §4.4) ─────
/*
 * works.json 메모
 * 마을에 보일 자리는 `maps.json` `works[]`(`{ id, kind, x, y, w, h }`)나 `window.site`가 그 사업인 장소에 있어야 한다(없으면 검증 실패). 조건 DSL `{ "project": id }`(완공), 기록 `projects.done`(완공 수).
 */
export const worksSchema = z.strictObject({
  note,
  /** 사업소가 있는 지역. 설비를 사고 출자하는 곳 */
  region: contentId,
  unlock: conditionSchema,
  /** `{ id(asset.*), name, emoji, desc, price, upkeep, unlock, effects[], site?, make?, auto? }` — `site`: 일터 한 사람 생산·자원량 배율, `make`: 밤마다 그 지역 창고로 들여오는 물건(자리가 있는 만큼), `auto`: 앞 레시피부터 밤마다 `batches`묶음까지 저절로 만듦. 넷 중 하나는 있어야 한다 */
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
  /** `{ id(project.*), name, emoji, desc, result, unlock, money, needs[], days, dividend, effects[], lastDays?, finale? }` — `needs`는 `item` 하나이거나 `category`+`name`+`emoji`(그 분류 아무거나), `quality` 이상. 다 모인 날부터 `days`일 공사, 완공 뒤 밤마다 `dividend`. `lastDays`가 있으면 효과가 그 날수만 이어진다. `finale`은 엔딩을 여는 마지막 사업(하나)이며, 사업소 목록이 아니라 `maps.json`의 자기 장소(`window: { type: 'works', site: <사업 ID> }`, `art.kind: 'lot'`)에서 짓는다 */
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
        /** 하늘 나루의 한 단계(M8-11b). 차례대로 짓고, 다 지은 만큼 마을 남쪽 하늘에 구름섬이 이어진다 */
        sky: z.literal(true).optional(),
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
/** 생각해서 푸는 짧은 놀이판(M9-30g) */
export const CHORE_BOARDS = [
  'fit',
  'hook',
  'rope',
  'pair',
  'pipe',
  'beat',
  'weigh',
  'cut',
  'knot',
  'jug',
  'truth',
] as const;
export type ChoreBoard = (typeof CHORE_BOARDS)[number];
/** 거든 값: 선물 묶음 이름과 평판 */
const help = { pool: z.string().min(1), reputation: z.number().int().nonnegative() };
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
  /** 이 철에만 생긴다(M9-30g) */
  season: contentId.optional(),
  /** 지역 ID → 그림이 놓이는 자리. places는 까치가 옮겨 앉는 지붕. 없으면 어느 지역에서나 `corners` 가운데 하나 */
  spots: z
    .record(contentId, z.strictObject({ at: point, places: z.array(contentId).optional() }))
    .optional(),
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
    /** 짧은 놀이판(M9-30g): 규칙은 core/chorePlay. skin은 그 판의 그림과 말 */
    z.strictObject({
      kind: z.literal('board'),
      board: z.enum(CHORE_BOARDS),
      skin: z.string().min(1),
      ...help,
    }),
    /** 흩어진 것 patch개를 hits번씩 건드려 거둔다. wide면 마을 곳곳에 흩어진다 */
    z.strictObject({
      kind: z.literal('gather'),
      patch: count,
      hits: count,
      wide: z.boolean(),
      thing: z.string().min(1),
      ...help,
    }),
    /** 깃발 있는 울타리로 몬다(송아지와 같은 놀이) */
    z.strictObject({
      kind: z.literal('herd'),
      /** 가두지 않고 쫓아 보낸다 */
      away: z.literal(true).optional(),
      ...help,
    }),
    /** 숨은 patch명을 웃음소리로 찾는다 */
    z.strictObject({ kind: z.literal('hide'), patch: count, thing: z.string().min(1), ...help }),
    /** 뒤따라오는 이를 깃발까지 데려간다 */
    z.strictObject({ kind: z.literal('lead'), ...help }),
  ]),
});
/*
 * happenings.json 메모
 * - `fromDay`: 첫 일이 생기는 날. `noRepeat`: 같은 일이 되풀이되지 않는 날 수.
 * - `kinds[]`: `id`(`happening.*`), `news`(아침 소식이자 마을 사람의 말), `weight`, `unlock`, `after`(어제 날씨가 이 가운데 하나), `not`(오늘 날씨가 이러면 없음), `event`(이 사건이 시작하는 날에는 반드시).
 * - `spots`: 지역 ID → `at`(마을 지도 자리), `places`(까치가 앉는 건물). 적힌 지역에서만 생긴다.
 * - `season`: 그 철에만. `spots`가 없으면 `corners`(지역마다 빈자리)에서 그날 하나를 고른다. `pools`: 거든 값으로 받는 선물 묶음.
 * - 짧은 일(M9-30g): `board`(놀이판 이름과 그림 `skin`), `gather`(흩어진 것 줍기·치우기), `herd`(몰기), `hide`(숨바꼭질), `lead`(데려다주기).
 * - `play.kind`마다 다르다: `school`(낚시 구역과 그림자 수), `leak`(광맥 층·잠기는 줄 비율·더 묻는 광석), `moving`(일감·남는 짐 수·짐 종류의 무게와 품삯), `mushroom`(물건·마을 포기 수·산길과 갈림길), `barter`(`tiers` 차례로 바꾸는 물건, `gain` 거래마다 늘어나는 값어치, `base` 등급별 첫 값어치, `maxQty` 되도록 넘지 않을 개수), `magpie`(되찾아 주는 동료), `calf`(울타리 자리), `crate`(두드리는 횟수). 선물은 `gifts[]` 가운데 열린 것 하나.
 */
export const happeningsSchema = z.strictObject({
  note,
  /** 이날부터 생긴다 */
  fromDay: count,
  /** 며칠 안에는 같은 일이 다시 생기지 않는다 */
  noRepeat: z.number().int().nonnegative(),
  /** 거들고 받는 선물 묶음 */
  pools: z.record(z.string(), gifts),
  /** 지역 ID → 일이 놓이는 빈자리들 */
  corners: z.record(contentId, z.array(point).min(6)),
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
  /** 사는 마을과 일터(함께 있을 자리가 꽉 찼을 때도 여기에 있다) */
  region: contentId,
  work: contentId,
  /** 아침·낮·저녁에 가는 곳(M9-40g). 여럿이면 날마다 그 가운데 하나 */
  day: z.array(z.array(contentId).min(1)).length(3),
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
/*
 * neighbors.json 메모
 * - `bond`: 한 일마다 오르는 호감 — `favor`(부탁 하나), `quest`(그 이웃네 의뢰 하나), `fame`(분야 명성이 한 단 오름. 넉살은 장사 평판이 처음으로 한 단 오름), `show`(귀한 것을 처음 보여 줌). `hearts`: 하트 다섯이 차는 호감. 내려가는 일은 없다.
 * - `people[]`: `id`(`neighbor.*`), `name`·`role`·`emoji`, `look`(옷·모자), `region`, `work`·`day`(아침·낮·저녁에 있는 자리. 고르는 규칙은 `core/whereabouts.ts`), `unlock`(만나는 조건), `later`(다음 부탁까지 하는 말), `friend`(다 들어준 뒤 하는 말).
 * - `favors[]`: `ask`(부탁), `thanks`, `needs[]`(`items` 가운데 아무거나 섞어 `qty`개. 품질은 따지지 않고 적힌 차례·오래된 것부터 낸다), `withPet`(동료와 함께), `lost`(`item`이 `site` 산길의 `❗` 길에 나온다. 그 물건은 `keep`이어야 함).
 * - `field`(분야 명성 `fame.*`, 없으면 null = 장사 평판), `loves`(보여 주면 좋아하는 물건 갈래), `clients`(이 이웃네 의뢰인. 모든 의뢰인은 이웃 꼭 하나와 이어져야 한다), `hearts[5]`(하트마다 들려주는 `text`, 셋째에는 `gift` 단골 값).
 * - `reward`: 마지막 부탁 뒤의 능력. `effects`는 능력치 효과 DSL.
 * - 능력치: `gear.engrave`(버릇 새기기), `explore.secret`(숨은 자리), `explore.tonic`(쓰러지면 `job.hours`만 잃음), `workshop.kitchenBatch`, `fishing.nightBoat`(해 진 뒤 하루 한 번 0시간 낚시), `haggle.ask`(한 판에 마지막 값을 묻는 횟수), `home.shelf`(전시대 칸), `price.*`(단골 값 배율: 도구·장비·준비물·씨앗·마당·설비·임대료).
 * - 해금 조건의 기록 이름으로 `rounds.<노가다>`(직접 한 판)와 `favors.<이웃>`(들어준 부탁)을 쓸 수 있다.
 * - `gear.json engrave`: `slot`(새길 수 있는 자리), `moneyRatio`(무기 값의 비율), `items`(재료), `traits[]`(`charge`·`heavy`·`throw`·`throwCooldown` 배율). `jobs/explore.json params.secret`: `nodes`(궤짝 수), `qtyMul`, `rareChance`.
 */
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
  /** 이웃의 하루(M9-40g): 때가 바뀌는 시각과, 날씨·철에 따라 자리를 옮기는 법 */
  whereabouts: z.strictObject({
    noon: count,
    evening: count,
    /** rain 날씨면 하늘이 트인 자리(open) 대신 처마(eaves) 밑으로 간다 */
    rain: z.array(contentId),
    eaves: contentId,
    open: z.array(contentId),
    /** 겨울(cold)과 heat 날씨(cool)에 바꿔 가는 자리: 원래 자리 → 새 자리 */
    cold: z.record(contentId, contentId),
    heat: z.array(contentId),
    cool: z.record(contentId, contentId),
  }),
  /** 이웃이 있는 자리. `at`은 한 사람에 하나씩 */
  spots: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        /** 겨울에 부르는 이름 */
        winter: name.optional(),
        region: contentId,
        at: z.array(point).min(1),
      }),
    )
    .min(1),
  people: z.array(neighborSchema).min(1),
});
export type NeighborsConfig = z.infer<typeof neighborsSchema>;
export type NeighborDef = NeighborsConfig['people'][number];
export type FavorDef = NeighborDef['favors'][number];

// ── cooking.json: 요리 (M8-02b, PLAN §4.15) ─────────────────
/** 등급마다의 값 */
const perTier = z.array(z.number().nonnegative()).min(1);
/*
 * cooking.json 메모
 * - `unlock` 부뚜막이 열리는 조건, `slots` 한 번에 넣는 재료 수.
 * - `groups`: 재료의 종류. `items`에 적힌 물건이 먼저고, 없으면 `categories`로 정한다. 어디에도 없으면 재료가 아니다. `keep` 물건은 재료가 될 수 없다.
 * - `tiers`: 등급 이름과 재료 값 기준(`min`, 냥). 0부터 커지는 차례.
 * - `dishes`: 위에서부터 `needs`(종류 → 적어도 몇 개)가 모두 맞는 첫 음식이 나온다. 좁은 조건을 위에 두고, 맨 마지막에만 `needs`가 빈 음식을 둔다. `item`은 `keep: true`인 `meal.*` 물건.
 * - `dishes[].way`: 동료에게 별식으로 줄 때의 방향(`pets.json ways.kinds`의 id).
 * - `effects`: 능력치마다 `add` 또는 `mul`을 **등급 수만큼** 적는다. 0(더하기)·1(곱하기)은 그 등급에 효과가 없다는 뜻.
 * - `fire`: 불 보기의 물리와 점수(한 틱 = 1/60초). `need` = 만점에 필요한 시간 비율, `bonus` = 만점일 때 더 쳐 주는 재료 값, `auto` = 알아서 끓일 때의 점수.
 */
const tierEffect = z.union([
  z.strictObject({ stat: statId, add: perTier }),
  z.strictObject({ stat: statId, mul: perTier }),
]);
const dishSchema = z.strictObject({
  item: contentId,
  /** 동료에게 먹이면 자라는 방향(pets.json ways) */
  way: contentId,
  /** 종류 → 적어도 몇 개 */
  needs: z.record(key, count),
  desc: z.string().min(1).max(60),
  effects: z.array(tierEffect).min(1),
});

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
  dishes: z.array(dishSchema).min(1),
  /** 하늘 상(M8-11a): grade 등급 재료를 하나라도 넣으면 무엇과 끓여도 이것이 된다. tier보다 낮아지지 않는다 */
  sky: z.strictObject({ grade: gradeKind, tier: count, dish: dishSchema }),
  /** 천하일미(요리사 비법 3단): from 등급부터 가장 높은 등급이 될 확률 = base + perFire × 불 점수 */
  feast: z.strictObject({ from: count, base: share, perFire: share }),
  /** 비법 음식의 등급 빛깔 → 있어야 할 요리사 비법 단 */
  fame: z.record(key, count),
  /**
   * 내 요리(M9-20a): 재료마다 맛이 하나 있고, 솥에 든 맛이 섞여 힘이 정해진다.
   * `items` = 이름 붙여 남기는 자리(음식 물건), `tastes[].effect` = 그 맛 재료 **하나**의 몫,
   * `pure` = 셋이 모두 같은 맛일 때 곱하는 값, `pairs` = 두 맛이 함께 있으면 붙는 힘
   */
  own: z.strictObject({
    items: z.array(contentId).min(1),
    pure: positive,
    tastes: z.array(
      z.strictObject({
        id: key,
        name,
        emoji,
        way: contentId,
        effect: tierEffect,
        /** 이 맛이 가장 진하면 바뀌는 몸(core/body.ts). 없으면 여느 몸 */
        body: z.enum(['fire', 'dough', 'puff', 'ice', 'honey', 'toot']).optional(),
        items: z.array(contentId).min(1),
      }),
    ),
    pairs: z.array(z.strictObject({ tastes: z.tuple([key, key]), name, effect: tierEffect })),
    emojis: z.array(emoji).min(1),
  }),
  /** 비법 음식(M8-10a): 재료 셋이 꼭 맞으면 나온다. 효과 = 재료 종류로 정해지는 음식의 것 + effects */
  secrets: z.array(
    z.strictObject({
      item: contentId,
      tier: count,
      items: z.array(contentId),
      desc: z.string().min(1).max(60),
      effects: z.array(effectSchema).min(1),
      /** 비법 쪽지를 주는 곳. 없으면 끓여 보며 찾는다 */
      note: z
        .union([
          z.strictObject({ door: contentId }),
          z.strictObject({ neighbor: contentId }),
          z.strictObject({ fame: contentId, tier: count }),
        ])
        .optional(),
    }),
  ),
});
export type SecretDish = CookingConfig['secrets'][number];
export type CookingConfig = z.infer<typeof cookingSchema>;
export type DishDef = CookingConfig['dishes'][number] & {
  /** 내 요리에 든 재료(M9-20a). 콘텐츠에는 없고 `withOwn`이 채운다 */
  items?: readonly string[];
};
export type TasteDef = CookingConfig['own']['tastes'][number];
export type GroupDef = CookingConfig['groups'][number];

// ── rarity.json: 등급과 귀한 것 (M8-07a, LOOP §1) ──────────
/*
 * rarity.json 메모
 * - `grades`: 다섯 등급의 `id`·이름·색. 물건의 등급은 `items.json`의 `rarity`(`rare`·`epic`…), 없으면 일반.
 * - `rare`: `base`(운 0일 때 확률)·`perLuck`(운 1마다)·`max`·`firstBy`(처음 레어는 늦어도 이 판째). `epic`: 같은 뜻에 `perMiss`(못 만난 판마다 더함)·`unlock`(열리는 조건).
 * - `luck`: 일 → 운 능력치. `luck.all`은 모든 일에 더해진다. 도구·숙련·음식·이웃·사업·동료의 `effects`에 넣는다. 미끼는 `baits[].luck`.
 * - `finds[]`: `item`이 `sites`(광맥 층·낚시 자리·작물·탐험지·물질 자리)에서 나온다. 낚시는 `power`(감당할 힘)도 적는다.
 * - 일마다의 규칙: `farm`(`plotShare` 칸마다 확률의 몫, `minCare` 함께 열리는 돌봄 평균), `workshop`(걸작이 나오는 품질과 그때의 등급), `fishing`(`reach` 닿는 거리, `rush` 에픽 고비), `mining.epicCells`, `dive.minRow`(등급별 가장 얕은 줄).
 * - `shelf`: 집 전시대에 올려 둔 물건의 등급마다 그 분야 일의 운에 더하는 값(M8-07e).
 * - `quickShare`: 빠른 작업의 확률 몫. `collector`: 모으는 이의 의뢰(`chance` 하루에 붙을 확률, `rewardMul` 기준가 배율).
 * - `links`: 이어짐 검사 기준. `itemUses` 귀한 것마다 팔기 말고 쓸 곳, `luckSources` 일마다 운을 올리는 길. 새 귀한 것을 넣으면 공방·장비·음식 재료·동료 먹이·부탁·사업 가운데 쓸 곳을 함께 넣어야 `validate:data`가 통과한다.
 */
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
    quality: z.strictObject({ rare: count, epic: count, legend: count }),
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
/*
 * level.json 메모
 * - `next`: 다음 레벨까지 = `base + perLevel × 지금 레벨`. 레벨은 저장하지 않고 경험치에서 센다(식을 바꾸면 옛 저장의 레벨도 따라 바뀐다).
 * - `xp`: 한 일마다 얻는 경험치. `round`는 [못한 판, 잘한 판], `quest`는 등급 순서마다 `perGrade`씩 올라 `max`까지, `first`는 제 손으로 처음 얻은 물건·처음 만든 음식·새 동료(산 물건은 치지 않는다).
 * - `stats[]`: `id`(`might`·`body`·`nimble`·`craft`·`eye`, 저장에 남으므로 바꾸지 않는다), `lines`(화면 문구 — 수치를 바꾸면 함께 고친다), `per`(한 점마다: `mul`은 배율에, `add`는 값에 더하고 `cap`에서 멈춘다), `talents`(`at` 점수에 닿으면 켜지는 `effects`).
 * - 재주는 모두 능력치다(`combat.stoneDelay`·`combat.heavyStop`·`combat.heavyEcho`·`combat.steady`·`combat.endure`·`combat.dashes`·`combat.counter`·`combat.dashCut`·`supply.save`·`workshop.extraBatch`·`workshop.firstUp`·`luck.firstMul`·`haggle.insight`…). 장비·펫·음식에 같은 능력치를 붙이면 같은 재주가 생긴다.
 */
export const levelSchema = z.strictObject({
  note,
  /** 다음 레벨까지 = base + perLevel × 지금 레벨 */
  next: z.strictObject({ base: count, perLevel: count }),
  /** 거울이 빛나는 레벨과, 그 앞에서 힘이 새는 때: [이 레벨부터, 가볍게 몇 번에 한 번] */
  evolve: z.strictObject({ level: count, leak: z.array(z.tuple([count, count])) }),
  xp: z.strictObject({
    /** 못한 판 ~ 잘한 판 */
    round: z.tuple([count, count]),
    quick: count,
    quest: z.strictObject({ base: count, perGrade: count, max: count }),
    happening: count,
    fight: count,
    /** 특이한 적과 정예. 싸움 한 번 몫(fight)까지 더한 값 */
    odd: count,
    elite: count,
    boss: count,
    hunt: count,
    final: count,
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
/*
 * fame.json 메모
 * - `points`: 자랑거리마다 오르는 명성. `first`는 그 종류를 처음 얻었을 때, `again`은 다시 얻었을 때(등급별). `fine`은 품질 `fineQuality` 이상인 것을 만들거나 거두었을 때, `quest`는 그 분야 물건 의뢰를 마쳤을 때, `odd`·`elite`·`boss`는 특이한 적·정예·우두머리를 이겼을 때. 처음이 아닌 자랑은 하루에 `repeatPerDay`까지만 오른다.
 * - `tiers[]`: 낮은 단부터. `title`의 `{0}`은 분야 이름, `min`은 필요한 명성, `offer`는 이름 보고 온 의뢰가 하루에 붙을 확률과 보수 배율.
 * - `fields[]`: `id`(`fame.*`, 저장에 남으므로 바꾸지 않는다), `jobs`(이 노가다에서 얻은 귀한 것), `categories`(이 분류 물건의 의뢰), `tricks[]`(1단부터 차례로 배우는 비법 행위의 이름과 설명. 규칙은 코드에 있다).
 * - 다른 파일에 있는 값: 낚시 `params.chum`(밑밥에 모이는 그림자), 농사 `seeds`(`minCare` 넘게 돌본 칸만 씨로, `max` 단계, 단계마다 `yieldPer`·`luckPer`), 짐 `params.treasure`(보물 짐이 올 확률 [평판 0, 평판 최대]과 덤으로 더 받는 품삯 배율), 흥정 `params.collector`(귀한 것 모으는 이. `chance`는 레어 이상을 가졌을 때 올 확률 [평판 0, 평판 최대]).
 */
export const fameSchema = z.strictObject({
  note,
  points: z.strictObject({
    /** 그 종류를 처음 손에 넣음 / 또 손에 넣음 */
    first: fameByGrade,
    again: fameByGrade,
    /** 품질 좋은 공방 판, 그 분야 의뢰, 우두머리를 이김 */
    fine: count,
    quest: count,
    odd: count,
    elite: count,
    boss: count,
    hunt: count,
    final: count,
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
/*
 * legends.json 메모
 * - `chance`: 세 조건이 맞은 판에서 만날 확률 `base`와 못 만날 때마다 더하는 `perMiss`. `book`: 도감에 적히는 수첩 이름.
 * - `fame[]`: 그 분야가 이 단에 오를 때마다 실마리 하나. `fameAll`: 이 단에 오르면 남은 실마리 모두.
 * - `legends[]`: `id`(`legend.*`, 저장에 남으므로 바꾸지 않는다), `item`(전설 등급 물건), `job`, `site`(자리. 밭은 `plots` 칸 수), `power`(낚시: 낚싯대가 버텨야 하는 힘), `when`(`moon`·`weather`·`rainbow`·`fromHour` 가운데 하나 이상), `how`(`bait` 미끼 / `trick` 배워야 하는 단 / `moss`+`care` 거름과 돌봄 / `breath`+`row` 남길 숨과 문의 깊이 / `pet` 함께 갈 동료. 탐험의 `site`는 숨은 곳 ID).
 * - 글: `clues[4]`(소문·자리·때·방법 실마리), `exact[3]`(다 모으면 적히는 자리·때·방법), `omen`(징조), `miss[3]`(그 조건만 어긋났을 때).
 * - `farm.json`의 `moss`(거름 물건, `yield` 수확량, `luckMul` 귀한 싹), `pairs[]`(섞어 심기 짝. `yield`·`care`·`luckMul`·`days` 가운데 돕는 것 하나), `graft`(접붙이기 확률 `base`와 못 될 때마다 `perMiss`).
 */
export const legendsSchema = z.strictObject({
  note,
  /** 도감에서 전설을 얻는 곳으로 적히는 이름 */
  book: z.strictObject({ name: sentence }),
  /** 세 조건이 맞을 때 만날 확률, 못 만날 때마다 더하는 확률 */
  chance: z.strictObject({ base: share, perMiss: share }),
  /** 초전설(M8-06d)의 확률 */
  mythic: z.strictObject({ base: share, perMiss: share }),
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
        /** 밭: 이 작물이어야 한다 */
        crop: contentId.optional(),
        /** 조건이 맞으면 반드시 만난다(하루에 한 번만 살펴보는 곳) */
        sure: z.literal(true).optional(),
        /** 나타나는 거리(없으면 아무 데나) */
        reach: z.tuple([share, share]).optional(),
        when: z.strictObject({
          moon: z.enum(['full', 'new']).optional(),
          weather: contentId.optional(),
          /** 마을이 아니라 높은 산의 날씨로 본다 */
          high: z.literal(true).optional(),
          rainbow: z.literal(true).optional(),
          /** 하늘의 날. next = 그 이튿날까지 */
          sky: contentId.optional(),
          next: z.literal(true).optional(),
          fromHour: count.optional(),
        }),
        how: z.union([
          z.strictObject({ bait: contentId }),
          z.strictObject({ trick: count }),
          z.strictObject({ moss: z.literal(true), care: share }),
          /** 숨을 이 비율보다 많이 남기고 row째 줄의 문에 들어간다. trick = 그 분야 명성이 이 단이어야 */
          z.strictObject({ breath: share, row: count, trick: count.optional() }),
          /** 이 동료와 함께 간다 */
          z.strictObject({ pet: contentId }),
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
    'field',
    'smith',
    'yard',
    'works',
    'kitchen',
    'waystone',
    'fair',
    'inn',
    'spa',
    'river',
    'icecave',
    'ridge',
    'sled',
    'rod',
    'ring',
    'watch',
    'exams',
    'museum',
    'cart',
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
      // 끌고 나가는 수레(M9-84)
      'wagon',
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
      'waystone',
      'stage',
      'spa',
      // 언 강: 얼음판과 낚시 구멍
      'ice',
      // 얼음 동굴의 입
      'icecave',
      // 눈보라 능선: 뾰족한 눈 봉우리
      'ridge',
      // 눈 고개 썰매 터: 눈 더미와 세워 둔 썰매
      'sled',
      // 막둥이의 배: 모래에 걸친 배와 줄을 맨 두 기둥
      'skiff',
      'ring',
      'tower',
      'masters',
      // 그림은 works가 그리고 자리만 막는다(하늘 나루)
      'sky',
    ]),
    ...rect,
    color: color.optional(),
  }),
  /** 장소 창 위쪽 그림 */
  scene: z.strictObject({
    back: z.enum(['room', 'home', 'market', 'road', 'cave', 'sea', 'field', 'sky']),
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
    kind: z.enum([
      'hill',
      'road',
      'plaza',
      'sand',
      'sea',
      'pier',
      'stone',
      'field',
      'sky',
      'cloud',
      'rainbow',
    ]),
    ...rect,
  }),
);
const propsSchema = z.array(
  z.strictObject({
    kind: z.enum([
      'tree',
      'pine',
      'bamboo',
      'bush',
      'flower',
      'rock',
      'boat',
      'well',
      'lamp',
      // 필드(M8-08b): 갈대·조개껍데기·돌탑·돌순·갱목·빛나는 돌
      'reed',
      'shell',
      'pagoda',
      'spike',
      'beam',
      'crystal',
      // 달그늘(M8-08c): 은빛 억새·달맞이꽃·물에 비친 달
      'silver',
      'moonbell',
      'moon',
      // 눈마루: 얼어붙은 폭포
      'icefall',
      // 도적 소굴(M9-20c): 거적 천막·목책·쌓아 둔 짐
      'tent',
      'stake',
      'crate',
    ]),
    x: z.number(),
    y: z.number(),
  }),
);

/*
 * maps.json 메모
 * 게임 규칙과 무관한 그림·자리 데이터다. 좌표 단위는 px(주인공 키 약 40).
 * 검증: 자리·지역·일터 ID가 있는지, 모든 노가다·가게 자리가 지도에 있는지. 모든 문 앞까지 걸어갈 수 있는지는 `src/world/walk.test.ts`가 본다. 사람 생김새(`look`)는 옷 색 `shirt`, 모자 `hat`(`none`·`straw`·`gat`·`scarf`·`helmet`), 수염 `beard`.
 */
export const mapsSchema = z.strictObject({
  note,
  /** 걷는 `speed`(px/초)와 몸 `radius`, 스틱을 끝까지 밀 때 `pushMul`·달리거나 먼 곳을 눌러 갈 때 `runMul` 배율, 구르기 `roll` */
  walk: z.strictObject({
    speed: positive,
    radius: positive,
    /** 스틱을 끝까지 밀거나 글쇠로 걸을 때, 먼 곳을 눌러 저절로 갈 때의 빠르기 배율 */
    pushMul: positive,
    runMul: positive,
    roll: z.strictObject({ speed: positive, ms, cooldownMs: ms }),
  }),
  /** 지역마다 한 장: `region`, `width`·`height`, `spawn`(처음 서는 자리) */
  maps: z
    .array(
      z.strictObject({
        region: contentId,
        width: positive,
        height: positive,
        spawn: point,
        areas: areasSchema,
        /** 나무·바위 같은 꾸밈 */
        props: propsSchema,
        /** 들어가는 곳: `window`(여는 창 종류와 노가다·가게 자리 `site`), `at`(문 앞), `art`(건물 그림과 네모 = 벽), `scene`(창 위쪽 그림), `keeper`(주인 생김새·대사·서 있는 자리) */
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
                // 하늘 나루(M8-11b)
                'skygate',
                'airship',
                'nest',
                'cloudfarm',
                'skymarket',
              ]),
              ...rect,
            }),
          )
          .default([]),
        /** 바닷길이 열리는 날 드러나는 모랫길(M8-07c) */
        seaRoad: z.array(point).min(2).optional(),
        /** 바닷길이 열린 날에만 걸어갈 수 있는 땅과 그 끝의 자리(M8-06d) */
        seaIsle: z
          .strictObject({ areas: z.array(z.strictObject(rect)).min(1), place: placeSchema })
          .optional(),
        /** 하늘 나루(M8-11b): 지은 단계까지 지도가 height로 길어지고 그 땅과 자리가 더해진다. 그림은 works에 둔다 */
        skyIsle: z
          .strictObject({
            height: positive,
            parts: z
              .array(
                z.strictObject({
                  project: contentId,
                  areas: areasSchema,
                  places: z.array(placeSchema),
                }),
              )
              .min(1),
          })
          .optional(),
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
/** 짐을 지고 걷다 만나는 일(M8-08b ②, core/road) */
export const ROAD_EVENTS = [
  'bridge',
  'raccoons',
  'bandits',
  'trader',
  'rain',
  'child',
  'path',
] as const;
/** 숲마다 뽑는 일과, 붙들린 내 상단의 짐 행렬(M9-30f. 짐이 없어도 만난다) */
export type RoadRoll = (typeof ROAD_EVENTS)[number];
export type RoadEventId = RoadRoll | 'caravan';
const minutes = z.number().int().nonnegative();
export const fieldsSchema = z.strictObject({
  note,
  params: z.strictObject({
    /** 드는 시간(분): 필드 한 칸 넘기, 보통 적과 싸우기, 우두머리 문 */
    crossMin: z.number().int().positive(),
    /** 흰 범 새끼를 타고 지날 때(M8-06c) */
    rideMin: z.number().int().positive(),
    /** 특이한 적(M8-08d): 필드마다 하루에 나올 확률 */
    odd: z.strictObject({ chance: ratio, /** 흰 범 새끼와 함께일 때(M8-06c) */ scent: ratio }),
    /** 숲의 노가다 자리에서 귀한 것이 나올 확률의 배율 */
    workLuck: z.number().min(1),
    fightMin: z.number().int().positive(),
    doorMin: z.number().int().positive(),
    /** 저물어 걸어서 돌아오면 이튿날 늦게 시작하는 시간 */
    lateHours: z.number().int().positive(),
    /** 귀환 주문서와 보통 적이 떨어뜨릴 확률 */
    scroll: contentId,
    scrollChance: ratio,
    /** 필드 하나에서 귀한 것이 나올 확률의 몫(하루에 여러 필드를 돌아도 예전 한 판만큼) */
    findShare: ratio,
    /** 눈보라 치는 산(high)의 보통 적: 체력·피해·전리품 배율 */
    blizzard: z.strictObject({
      weather: contentId,
      hp: positive,
      damage: positive,
      loot: z.number().int().positive(),
    }),
    /** 하루 한 번 모닥불에서 차는 체력(최대 체력의 몫) */
    fireHeal: ratio,
    /** 걷는 빠르기(px/초): 나(`walk`, 달리면 `run`), 적이 어슬렁거릴 때·쫓을 때·돌아갈 때 */
    speed: z.strictObject({
      walk: positive,
      run: positive,
      roam: positive,
      chase: positive,
      back: positive,
    }),
    /** 적의 눈치(px): 알아보는 거리 `notice`와 놀라 멈춘 시간 `noticeMs`, 놓치는 거리 `lose`, 집에서 가장 멀리 `leash` */
    sight: z.strictObject({ notice: positive, noticeMs: ms, lose: positive, leash: positive }),
  }),
  /** 큰 사냥(M8-06a, core/hunts): 흔적으로 여는 문과 성질마다의 준비 넷 */
  hunts: z.strictObject({
    /** 직접 한 판에 흔적을 찾을 확률, 늦어도 이 판 안에, 문을 여는 데 드는 흔적 */
    chance: ratio,
    within: z.number().int().positive(),
    need: z.number().int().positive(),
    /** 준비 하나마다 적의 체력과 피해에 곱하는 값 */
    prep: z.strictObject({ hp: positive.max(1), damage: positive.max(1) }),
    /** 최종 보스가 제 날씨에 세지는 배율과, 졌을 때 다시 일어나는 데 걸리는 분 */
    sky: z.strictObject({ hp: positive, damage: positive, againMin: count }),
    /** 네 성질을 모두 지닌 적의 이름과 빛깔(M8-06b). 준비는 성질마다 하나씩만 맞추면 된다 */
    whole: z.strictObject({ id: key, name, emoji, color }),
    /** 성질: 맞는 펫의 속성, 음식(재료 종류나 비법의 재료), 보석의 성질, 쇠 */
    natures: z
      .array(
        z.strictObject({
          id: key,
          name,
          emoji,
          color: z.string(),
          pet: z.enum(['water', 'wind', 'earth', 'light']),
          food: z.strictObject({
            name,
            emoji,
            groups: z.array(key),
            items: z.array(contentId),
          }),
          gem: key,
          alloy: contentId,
        }),
      )
      .min(1),
  }),
  /** 장삿길: 짐을 지고 걷기와 길에서 만나는 일 */
  road: z.strictObject({
    /** 짐을 지고 한 칸 넘어가는 시간(분)과, 이동 시간 줄이기(travel.hoursCut) 1마다 덜 드는 시간 */
    loadMin: z.number().int().positive(),
    cutMin: minutes,
    /** 필드 한 곳에서 일이 생길 확률 */
    chance: ratio,
    /** 끊어진 다리: 고치는 목재 수, 멀리 도는 시간, 고친 뒤 그 필드로 넘어갈 때 덜 드는 시간 */
    bridge: z.strictObject({
      wood: z.number().int().positive(),
      roundMin: minutes,
      cutMin: minutes,
    }),
    /** 너구리 떼: 적과 세기, 이겼을 때 전리품, 동료가 쫓는 시간, 던져 주는 짐의 몫 */
    raccoons: z.strictObject({
      foe: contentId,
      hp: positive,
      damage: positive,
      loot: z.array(
        z.strictObject({ item: contentId, qty: range(z.number().int().nonnegative()) }),
      ),
      petMin: minutes,
      lose: ratio,
    }),
    /**
     * 도적(M9-20c): 길을 막는 부하와 세기, 전리품, 빼앗기는 짐의 몫, 숨어서 돌아가는 시간.
     * door = 소굴의 두목. 이기고 나서 그 문이 다시 열릴 때까지는 길에 나오지 않고, 한 번이라도 이겼으면 짐을 지고 걷는 시간이 cutMin만큼 준다
     */
    bandits: z.strictObject({
      foe: contentId,
      hp: positive,
      damage: positive,
      loot: z.array(
        z.strictObject({ item: contentId, qty: range(z.number().int().nonnegative()) }),
      ),
      lose: ratio,
      roundMin: minutes,
      door: contentId,
      cutMin: minutes,
    }),
    /** 마주친 장수: 바꾸는 몫, 쳐 주는 값의 배수, 부피가 늘 수 있는 배수, 장수가 가진 물건의 분류 */
    trader: z.strictObject({
      share: ratio,
      bonus: positive,
      bulk: positive,
      categories: z.array(z.string()).min(1),
    }),
    /** 소나기: 기다리는 시간, 서두르면 상하는 물건이 묵는 날수 */
    rain: z.strictObject({ waitMin: minutes, age: z.number().int().positive() }),
    /** 길 잃은 아이: 데려다주는 시간과 고맙다고 받는 것 */
    child: z.strictObject({
      minutes,
      gifts: z.array(z.strictObject({ item: contentId, qty: z.number().int().positive() })).min(1),
    }),
    /** 낯선 샛길: 들여다보는 시간과 줍는 횟수 */
    path: z.strictObject({ minutes, finds: z.number().int().positive() }),
  }),
  fields: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        theme: z.enum(['wood', 'shore', 'mist', 'cave', 'night', 'snow']),
        /** 높은 산: 하늘이 마을과 다르다(world.json weather.high) */
        high: z.literal(true).optional(),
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
        /** 짐을 지고 지날 때 일이 생기는 자리와 생길 수 있는 일. 옆 마을로 가는 길에만 */
        road: z.strictObject({ at: point, events: z.array(z.enum(ROAD_EVENTS)).min(1) }).optional(),
        /** 희귀 재료가 있는 안쪽 필드 */
        deep: z.boolean().optional(),
        /**
         * 숨은 곳(core/secrets). at = 다가서는 자리, look = 그림이 놓이는 자리(없으면 at).
         * open = 여는 법, again = 꺼낸 뒤 다시 차는 날수, loot 가운데 하나가 든다
         */
        secrets: z
          .array(
            z.strictObject({
              id: contentId,
              name,
              art: z.enum([
                'wall',
                'burrow',
                'nest',
                'islet',
                'ledge',
                'store',
                'crack',
                'meteor',
                'bloom',
              ]),
              /** 이 전설의 때에만 생긴다(M8-06d) */
              only: contentId.optional(),
              at: point,
              look: point.optional(),
              open: z.discriminatedUnion('by', [
                z.strictObject({ by: z.literal('bomb') }),
                z.strictObject({ by: z.literal('pet'), pet: contentId }),
                // 그 길을 지날 수 있는 펫을 타고 가면(M9-05 ③). 걸어서는 닿지 않는 자리다
                z.strictObject({ by: z.literal('ride'), way: rideWay }),
                z.strictObject({ by: z.literal('trick') }),
                // 수첩에 그 전설의 자리가 적혀 있으면
                z.strictObject({ by: z.literal('clue'), legend: contentId }),
                // 그 전설을 캘 솜씨(명성 단)가 있으면
                z.strictObject({ by: z.literal('skill'), legend: contentId }),
              ]),
              again: z.number().int().positive(),
              loot: z
                .array(
                  z.strictObject({
                    item: contentId,
                    qty: range(z.number().int().positive()),
                    weight: positive,
                  }),
                )
                .min(1),
            }),
          )
          .default([]),
        /**
         * 노가다 자리(M8-08c ③): 마을의 낚시 구역·광맥 층(site)을 여기서 한다. 귀한 것이 params.workLuck배 잘 나온다.
         * at = 다가서는 자리, look = 그림이 놓이는 자리(없으면 at)
         */
        work: z
          .strictObject({
            id: contentId,
            name,
            job: contentId,
            site: contentId,
            at: point,
            look: point.optional(),
          })
          .optional(),
        /**
         * 돌아다니는 숲의 주인(M9-98). door = 그 주인이 지키는 돌문, roots = 산삼 자리, again = 뽑은 뒤 다시 나는 날수,
         * hands·pack = 맨몸과 지게로 지는 수, price × many[진 수-1] = 넉살이 주는 돈, brew = 하나로 달이는 약,
         * gore = 받혔을 때 잃는 최대 체력의 몫, start = 둥지의 결전을 시작하는 가장 낮은 체력,
         * ranks = 이 초보다 오래 걸려야 이기는 상대면 사냥감·맞수·사냥꾼·형님, 더 빠르면 전설. 모두 손으로 정한 목표다
         */
        owner: z
          .strictObject({
            door: contentId,
            roots: z.array(point).min(1),
            again: count,
            hands: count,
            pack: count,
            price: count,
            many: z.array(positive).min(1),
            brew: z.strictObject({ item: contentId, qty: count }),
            gore: ratio,
            start: ratio,
            ranks: z.tuple([positive, positive, positive, positive]),
          })
          .optional(),
        /** 적이 지키는 돌문. again = 이긴 뒤 다시 열리는 날수, fee = 이정표 돌에서 바로 가는 삯 */
        doors: z.array(
          z.strictObject({
            id: contentId,
            at: point,
            again: z.number().int().positive(),
            fee: z.number().int().positive(),
            /**
             * 이 문만의 적(M8-08d). 없으면 그 산길의 우두머리(`explore.json` site.boss)가 지킨다.
             * rank = 정예(elite)·우두머리(boss)·준최종(hunt)·최종(final), hp·damage = 배율, loot의 chance = 나올 확률(없으면 꼭)
             */
            guard: z
              .strictObject({
                rank: z.enum(['elite', 'boss', 'hunt', 'final']),
                foe: contentId,
                hp: positive,
                damage: positive,
                loot: z.array(foughtLoot).min(1),
                /** 오늘 이 필드에서 쓰러뜨리지 않은 적이 부하로 달려온다(M9-20c, foes.json `band`) */
                band: z.literal(true).optional(),
                /** 큰 사냥(M8-06a): 성질(hunts.natures의 하나, 또는 넷을 모두 지닌 hunts.whole)과, 흔적이 나오는 고장·때·이름 */
                hunt: z
                  .strictObject({
                    nature: key,
                    region: contentId,
                    unlock: conditionSchema,
                    trace: z.strictObject({ name, emoji }),
                    /** 문을 여는 흔적의 수. 없으면 hunts.need */
                    need: count.optional(),
                    /** 제 날씨(M8-06b): 이런 날에는 hunts.sky만큼 세지고 주는 것 가운데 이것이 하나 는다 */
                    sky: z
                      .strictObject({
                        weather: z.array(contentId).min(1).optional(),
                        /** 날씨 대신 달: 보름이나 그믐 */
                        moon: z.enum(['full', 'new']).optional(),
                        /** 또는 하늘의 날(M8-06e) */
                        days: z.array(contentId).min(1).optional(),
                        /** 한 번 이긴 뒤의 제 날에는 이 적이 대신 나온다. 문이 닫힌 날이어도 열린다 */
                        foe: contentId.optional(),
                        /** 성난 것(M9-20c): 한 번 이긴 뒤, 어느 것이든 하늘의 날이 오면 이 적이 대신 나온다 */
                        fury: contentId.optional(),
                        /** 그 이튿날까지 */
                        next: z.boolean().optional(),
                        more: contentId,
                      })
                      .optional(),
                    /** 처음 이기면 마을에 남는 변화와 집에 놓이는 기념물(M8-06b). calm = 궂은 날씨에도 줄지 않는 능력치 */
                    change: z
                      .strictObject({
                        name,
                        emoji,
                        desc: z.string().min(1).max(80),
                        calm: z.array(contentId),
                        /** 두 고장 사이의 길이 hours만큼 짧아진다. site는 짐을 지고 걸을 때 지나는 산길 */
                        short: z
                          .strictObject({
                            between: z.tuple([contentId, contentId]),
                            site: contentId,
                            hours: count,
                          })
                          .optional(),
                        /** 그 일터의 일꾼마다 날마다 chance로 귀한 것 하나를 더 캔다 */
                        dig: z
                          .strictObject({
                            site: contentId,
                            chance: ratio,
                            items: z.array(contentId).min(1),
                          })
                          .optional(),
                        /** 가게가 밤에도 팔아 손님이 이만큼 곱해진다 */
                        shop: positive.optional(),
                        /** 귀한 것 운이 어디서나 이만큼 오른다 */
                        luck: positive.optional(),
                        /** 마을에 그려지는 그림과 자리 */
                        art: z.enum(['bonfire', 'lamps', 'beacon', 'guard', 'rainbow']),
                        region: contentId,
                        at: point,
                        trophy: z.strictObject({ name, emoji }),
                      })
                      .optional(),
                  })
                  .optional(),
              })
              .optional(),
          }),
        ),
      }),
    )
    .min(1),
});
export type FieldsConfig = z.infer<typeof fieldsSchema>;

// ── abyss.json: 끝없는 굴 (M8-11a, LOOP §9.1) ──────────────

/** 굴의 땅마다 졸개에게 생기는 짓 */
const landTrait = z.enum(['mist', 'split', 'ice', 'blank']);
export type LandTrait = z.infer<typeof landTrait>;
/**
 * abyss.json 메모
 *
 * - `at`·`hole`: 굴 입구가 있는 필드와 자리. 최종 보스를 하나라도 이기면 열린다.
 * - `floorMin` 한 층의 시간(분), `every` 섞인 보스가 있는 층 간격, `mark` 큰 놈과 이정표가 있는 층 간격, `picksPer` 이정표에서 시작할 때 이만큼의 층마다 힘 하나를 고르고 들어간다, `choices` 한 번에 보여 주는 힘.
 * - `horde`(M9-101): 1층의 졸개 `count`에서 한 층마다 `per`씩 `most`까지, 끝자리 9는 `big`배. `bite` 졸개가 숲의 적보다 덜 아픈 몫, `pet` 펫 재주의 가장 작은 세기, `trick` 재주가 차는 시간. `show`는 처음 다섯 번 고를 때 하나는 꼭 나오는 힘.
 * - `rest.down` 한 층 내려갈 때, `rest.boss` 보스를 이겼을 때 낫는 몫. `loot` 한 층마다 전리품이 느는 몫.
 * - 적의 체력과 피해는 `power`에서 시작해 한 층마다 `grow`배가 된다.
 * - `bands[]`: `span`층마다 바뀌는 땅. `traits`는 무리 층의 졸개에게 생기는 짓(minigames/horde/lands.ts). 다 지나면 `mixes`(땅 둘을 섞은 것)가 돈다. `rooms`는 explore.json의 싸움터(적과 전리품), `elites`는 정예.
 * - `layouts[]`: 760×960 층의 바위(`blocks` x·y·w·h)와 적 자리. 내려오는 곳은 아래, 다음 계단은 위 한가운데.
 * - `bosses[]`: [몸, 넋]. 몸의 움직임에 넋의 고비가 섞인다. 다 쓰면 그때그때 고른다. `souls` 넋이 이름 앞에 붙이는 말.
 * - `boons[]`: 층마다 고르는 힘. `per`씩 `max`번까지 겹친다. `stat`의 뜻은 core/abyss.ts.
 */
export const abyssSchema = z.strictObject({
  note,
  name,
  emoji,
  at: contentId,
  hole: point,
  floorMin: z.number().int().positive(),
  every: z.number().int().positive(),
  mark: z.number().int().positive(),
  horde: z.strictObject({
    count: positive,
    per: positive,
    most: z.number().int().positive(),
    big: positive,
    bite: positive,
    pet: positive,
    trick: positive,
  }),
  show: z.array(contentId).min(1),
  picksPer: z.number().int().positive(),
  choices: z.number().int().positive(),
  count: range(z.number().int().positive()),
  rest: z.strictObject({ down: ratio, boss: ratio }),
  loot: positive,
  power: z.record(
    z.enum(['foe', 'elite', 'boss']),
    z.strictObject({ hp: positive, damage: positive }),
  ),
  grow: z.strictObject({ hp: positive, damage: positive }),
  /** 백 층마다 있는 초최종 보스와 그 세기 */
  lord: z.strictObject({
    foe: contentId,
    every: positive.int(),
    power: z.strictObject({ hp: positive, damage: positive }),
    /** 이 보스가 사는 층의 이름과 땅 */
    den: z.strictObject({ name, theme: z.enum(['cave', 'night']) }),
    /** 이길 때마다 받는 것(100층마다 하나씩 더) */
    prize: contentId,
  }),
  /** 다섯 문 이어 달리기(M8-11b): 최종 보스를 차례로. 세기는 제 문에 있을 때에 곱하고, 하나 이길 때마다 rest만큼 낫는다 */
  trial: z.strictObject({
    name,
    emoji,
    foes: z.array(contentId).min(1),
    power: z.strictObject({ hp: positive, damage: positive }),
    rest: ratio,
  }),
  essence: z
    .array(
      z.strictObject({
        upTo: z.number().int().positive().nullable(),
        grade: key,
        qty: z.number().int().positive(),
      }),
    )
    .min(1),
  span: positive.int(),
  bands: z
    .array(
      z.strictObject({
        name,
        traits: z.array(landTrait),
        theme: z.enum(['wood', 'shore', 'mist', 'cave', 'night', 'snow']),
        props: z.array(z.enum(['rock', 'spike', 'crystal', 'bush', 'flower'])).min(1),
        rooms: z.array(contentId).min(1),
        elites: z.array(contentId).min(1),
      }),
    )
    .min(1),
  mixes: z.array(z.strictObject({ name, of: z.array(z.number().int().min(0)).length(2) })).min(1),
  layouts: z
    .array(
      z.strictObject({
        blocks: z.array(z.tuple([positive, positive, positive, positive])),
        spots: z.array(point).min(4),
      }),
    )
    .min(1),
  souls: z.record(contentId, z.string().min(1).max(10)),
  bosses: z.array(z.tuple([contentId, contentId])).min(1),
  boons: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        stat: z.enum([
          'attack',
          'hp',
          'guard',
          'cooldown',
          'flame',
          'arc',
          'fang',
          'ward',
          'dashes',
          'counter',
          'open',
          'spring',
          'pal',
          'food',
          'loot',
          'dashCut',
          'heavyEcho',
          'stoneDelay',
          'heavyStop',
          'endure',
          'steady',
          'heavy',
          'light',
          'charge',
          'leech',
          'opener',
          'finish',
          'fury',
          'calm',
          'stone',
          'pace',
          'burst',
          'favor',
          'twin',
          'mist',
          'well',
          'volley',
          'range',
          'turtle',
          'buddy',
          'blaze',
        ]),
        per: positive,
        max: z.number().int().positive(),
        /** 짝 힘: 이 둘을 다 지녀야 고를 수 있고, 그때는 맨 앞에 나온다 */
        pair: z.tuple([contentId, contentId]).optional(),
        desc: z.string().min(1).max(40),
      }),
    )
    .min(3),
});
export type AbyssConfig = z.infer<typeof abyssSchema>;

// ── fair.json: 큰 장날 (M8-04, FUN §5.5) ───────────────────
/** 집에 놓는 것 하나 */
const pieceSchema = z.strictObject({ id: contentId, emoji, name });
const contestKind = z.enum(['cook', 'race', 'wrestle', 'trade']);
/**
 * fair.json 메모
 * - `region`의 무대에서 철의 마지막 날에 열린다. 한 번 나가는 데 `hours`시간, `lanterns`일 전부터 등이 걸린다.
 * - `fame.win[맞수의 단]`·`fame.lose`: 그 분야에 오르는 명성.
 * - `contests[].prep`: 준비 셋. 갖춘 만큼 판이 넉넉해진다. `field`의 명성이 맞수를 정한다.
 * - `masters[]`: 초전설 동료가 있으면 겨루는 먼 고장의 명인. `kind`가 null이면 그 철의 겨루기로, 나머지를 다 이긴 뒤에.
 * - `decor[]`: 돈으로 사는 집 꾸미개.
 * - `home[]`: 집 넓히기(M9-40b). 마루 → 마당 → 다락 차례이고, 칸의 생김새는 core/homeRoom.ts에 있다.
 */
export const fairSchema = z.strictObject({
  note,
  region: contentId,
  hours: z.number().int().positive(),
  lanterns: z.number().int().positive(),
  fame: z.strictObject({
    win: z.array(z.number().int().positive()).length(4),
    lose: z.number().int().positive(),
  }),
  contests: z
    .array(
      z.strictObject({
        id: contentId,
        season: contentId,
        kind: contestKind,
        name,
        emoji,
        field: contentId,
        /** 함께 준비해 주는 이웃. 나가면 조금 더 친해진다 */
        host: contentId,
        prep: z
          .array(
            z.union([
              z.strictObject({
                kind: z.literal('tool'),
                slot: contentId,
                tier: z.number().int().positive(),
              }),
              z.strictObject({
                kind: z.literal('items'),
                categories: z.array(z.string()).min(1),
                quality: z.number().int().min(0),
                qty: z.number().int().positive(),
              }),
              z.strictObject({ kind: z.literal('meal') }),
              z.strictObject({ kind: z.literal('pets'), count: z.number().int().positive() }),
              z.strictObject({ kind: z.literal('level'), min: z.number().int().positive() }),
            ]),
          )
          .length(3),
        prize: pieceSchema,
      }),
    )
    .min(1),
  masters: z.array(
    z.strictObject({
      id: contentId,
      kind: z.nullable(contestKind),
      name,
      look: lookSchema,
      prize: pieceSchema,
    }),
  ),
  decor: z.array(z.strictObject({ ...pieceSchema.shape, price: money })),
  home: z
    .array(
      z.strictObject({
        ...pieceSchema.shape,
        desc: z.string().min(1),
        unlock: conditionSchema,
        price: money,
        items: z.array(z.strictObject({ item: contentId, qty: z.number().int().positive() })),
        effects: z.array(effectSchema),
      }),
    )
    .length(3),
});
export type FairConfig = z.infer<typeof fairSchema>;
export type ContestDef = FairConfig['contests'][number];
export type FairMaster = FairConfig['masters'][number];

// ── inn.json: 주막 씨름판 (M9-03, IDEAS 5가) ─────────────────
/**
 * inn.json 메모
 * - `fromHour`시부터 한 판에 `hours`시간. `tipAfter[i]`번 지면 그 상대의 `tips[i]`를 알려 준다.
 * - `fame.first`·`again`: 처음 꺾었을 때와 다시 이겼을 때 `field`에 오르는 명성. `host`는 처음 꺾을 때 더 친해지는 이웃.
 * - `rivals[]`: 꺾어 올라가는 차례. `style`은 버릇(core/innWrestle.ts), `hold`는 아끼는 기술(0 밀기·1 들기·2 당기기),
 *   `turn`은 차례나 속임수가 도는 쪽, `hurt`는 틀렸을 때 밀리는 칸, `rest`는 몇 차례마다 숨을 고르는지.
 */
const innStyle = z.enum([
  'plain',
  'cycle',
  'fixed',
  'twice',
  'yawn',
  'heavy',
  'reverse',
  'mirror',
  'bounce',
  'flip',
  'dark',
  'mix',
]);
export type InnStyle = z.infer<typeof innStyle>;
const holdSchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);
export const innSchema = z.strictObject({
  note,
  region: contentId,
  host: contentId,
  field: contentId,
  fromHour: count,
  hours: z.number().int().positive(),
  tipAfter: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  fame: z.strictObject({
    first: z.number().int().positive(),
    again: z.number().int().positive(),
  }),
  rivals: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        look: lookSchema,
        style: innStyle,
        hold: holdSchema,
        turn: z.union([z.literal(1), z.literal(-1)]),
        hurt: z.number().int().positive(),
        rest: count,
        money,
        prize: pieceSchema.optional(),
        tips: z.tuple([sentence, sentence]),
      }),
    )
    .min(1),
});
export type InnConfig = z.infer<typeof innSchema>;

// ── wanderers.json: 떠돌이 고수 여섯 (M9-20c, IDEAS 16가) ────
/**
 * wanderers.json 메모
 * - 한 번에 한 명이 숲 하나에 `stayDays`일 머문다. 꺾지 못한 사람이 차례로 나오고, 다 꺾으면 돌아가며 나온다.
 * - `style`은 자세를 속이는 법(core/blade.ts): `plain` 그대로 / `hide` 첫 칼만 보임 / `feint` 들썩이면 딴 데 /
 *   `early` 다음 칼이 보임 / `flip` 칼을 바꿔 쥐면 초식을 거꾸로 / `all` 다칠 때마다 바꿈.
 * - `forms[]`: 초식. `lines`는 칼이 오는 차례(0 머리·1 허리·2 찌르기), `trap`이면 그 뒤의 빈틈은 늘 함정.
 * - `art`: 처음 이겼을 때 배우는 한 수. 늘 붙는 능력치다.
 */
const bladeStyle = z.enum(['plain', 'hide', 'feint', 'early', 'flip', 'all']);
export type BladeStyle = z.infer<typeof bladeStyle>;
export const wanderersSchema = z.strictObject({
  note,
  field: contentId,
  stayDays: z.number().int().positive(),
  hours: z.number().int().positive(),
  fame: z.strictObject({
    first: z.number().int().positive(),
    again: z.number().int().positive(),
  }),
  /** 머무는 자리: 숲의 모닥불 곁 */
  spots: z
    .array(z.strictObject({ field: z.string(), at: z.tuple([z.number(), z.number()]) }))
    .min(1),
  people: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        look: lookSchema,
        arm: z.enum(['sword', 'staff', 'twin', 'fan', 'spear']),
        says: sentence,
        style: bladeStyle,
        hp: z.number().int().positive(),
        hurt: z.number().int().positive(),
        forms: z
          .array(
            z.strictObject({
              name,
              lines: z.array(holdSchema).min(2).max(5),
              trap: z.literal(true).optional(),
            }),
          )
          .min(3)
          .max(6),
        money,
        art: z.strictObject({
          name,
          emoji,
          desc: sentence,
          effects: z.array(effectSchema).min(1),
        }),
        tips: z.tuple([sentence, sentence]),
      }),
    )
    .min(1),
});
export type WanderersConfig = z.infer<typeof wanderersSchema>;

// ── watch.json: 달 없는 밤 마을 지키기 (M9-20c, IDEAS 18가) ────
const watchFoe = z.strictObject({
  name,
  emoji,
  hp: z.number().int().positive(),
  /** 한 차례에 내려오는 줄 */
  steps: z.number().int().positive(),
  /** 막아선 것에 주는 피해. 3이면 울타리를 한 번에 부순다 */
  bite: z.number().int().positive(),
  /** climb 울타리를 넘는다 / fly 날아 넘고 불빛을 피한다 / douse 등불을 끈다 */
  trait: z.enum(['none', 'climb', 'fly', 'douse']),
  desc: sentence,
});
const WATCH_FOES = ['rat', 'raccoon', 'boar', 'bat', 'goblin', 'chief'] as const;
export const watchSchema = z.strictObject({
  note: z.string().optional(),
  region: contentId,
  grade: contentId,
  fromHour: z.number().int().positive(),
  hours: z.number().int().positive(),
  /** 며칠 전부터 알리고 준비를 받는지 */
  warnDays: z.number().int().positive(),
  /** 세울 수 있는 이웃과 펫의 수 */
  neighbors: z.number().int().positive(),
  pets: z.number().int().positive(),
  /** 밤이 오기 전에 세워 둘 수 있는 것. 재료를 보태면 giveMax까지 는다 */
  prep: z.number().int().positive(),
  give: z.array(z.strictObject({ item: contentId, qty: z.number().int().positive() })).min(1),
  giveMax: z.number().int().positive(),
  /** 함께 선 이웃과 친해지는 만큼 */
  hearts: z.strictObject({ won: z.number().positive(), lost: z.number().positive() }),
  foes: z.strictObject({
    rat: watchFoe,
    raccoon: watchFoe,
    boar: watchFoe,
    bat: watchFoe,
    goblin: watchFoe,
    chief: watchFoe,
  }),
  helpers: z
    .array(
      z.strictObject({
        who: contentId,
        help: z.enum(['shoot', 'smash', 'food', 'mend', 'light', 'smoke', 'net', 'talk']),
        desc: sentence,
      }),
    )
    .min(1),
  /** 지킬 때마다 다음 밤이 거세진다. 다 지킨 뒤에는 마지막 밤이 되풀이된다 */
  levels: z
    .array(
      z.strictObject({
        turns: z.number().int().positive(),
        come: z
          .array(z.strictObject({ foe: z.enum(WATCH_FOES), count: z.number().int().positive() }))
          .min(1),
        boss: z.nullable(z.enum(WATCH_FOES)),
        money: z.number().int().positive(),
        prize: pieceSchema,
      }),
    )
    .min(1),
});
export type WatchConfig = z.infer<typeof watchSchema>;

// ── museum.json: 걸어 들어가는 전시관 (M9-40e, IDEAS 23가) ────
export const museumSchema = z.strictObject({
  note: z.string().optional(),
  /** 전시품이 이만큼 찰 때마다 평판이 add만큼 오른다 */
  fame: z.strictObject({ every: z.number().int().positive(), add: z.number().int().positive() }),
  /** 전시품이 이만큼 찰 때마다 구경꾼이 한 사람 는다 */
  guests: z.strictObject({ every: z.number().int().positive(), max: z.number().int().positive() }),
  /** 들어가는 문에서 가까운 방부터 */
  rooms: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        wall: color,
        floor: color,
        /** 전시관 전체에 전시품이 이만큼 차면 열린다 */
        opens: z.number().int().nonnegative(),
        /** 이 분류의 물건을 모두 놓는다 */
        all: z.array(z.string()),
        /** 이 분류에서는 등급이 있는 귀한 것만 */
        fine: z.array(z.string()).default([]),
        /** 물건 말고 놓는 것: 물의 주인, 우두머리, 펫 */
        more: z.array(z.enum(['lord', 'boss', 'pet'])).default([]),
      }),
    )
    .min(1),
});
export type MuseumConfig = z.infer<typeof museumSchema>;

// ── exams.json: 명장 시험 여덟 가지 (M9-20d, IDEAS 12나) ────
const some = z.number().int().positive();
const part = z.number().positive().max(1);
const range2 = z.tuple([z.number(), z.number()]);
const examTest = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('fishing'),
    site: contentId,
    /** 낚아야 하는 고기와 마릿수 */
    target: contentId,
    casts: some,
    catch: some,
    gust: part,
    reach: part,
    tension: z.number().positive(),
    power: z.number().positive(),
    hookMs: z.number().positive(),
  }),
  z.strictObject({
    kind: z.literal('mining'),
    site: contentId,
    ores: range2,
    cracks: range2,
    hardRatio: part,
    strokes: some,
    revealed: some,
    get: some,
  }),
  z.strictObject({
    kind: z.literal('carry'),
    site: contentId,
    /** 쌓인 짐과 그 가운데 싣는 수 */
    pile: some,
    boxes: some,
    heavy: some,
    fragile: some,
    wobble: z.number().positive(),
    get: some,
  }),
  z.strictObject({
    kind: z.literal('haggle'),
    site: contentId,
    customers: z.array(contentId).min(1),
    goods: z.array(contentId).min(1),
    slots: some,
    /** 이만큼 팔고, 판 값이 장터 값의 ratio배가 넘어야 한다 */
    sold: some,
    ratio: z.number().positive(),
  }),
  z.strictObject({
    kind: z.literal('farmcare'),
    site: contentId,
    actions: some,
    dry: some,
    weeds: some,
    bugs: some,
    get: part,
  }),
  z.strictObject({
    kind: z.literal('workshop'),
    slot: contentId,
    bands: z.array(z.number()).min(2),
    half: z.number().positive(),
    drift: range2,
    get: part,
  }),
  z.strictObject({
    kind: z.literal('dive'),
    site: contentId,
    dives: some,
    breath: some,
    /** 바다에 있는 그 물건의 수 */
    rich: range2,
    items: z.array(contentId).min(1),
    get: some,
  }),
  z.strictObject({
    kind: z.literal('kitchen'),
    ticks: some,
    marks: some,
    swing: range2,
    band: part,
    get: part,
    emojis: z.array(emoji).length(3),
  }),
]);
export const examsSchema = z.strictObject({
  note: z.string().optional(),
  region: contentId,
  grade: contentId,
  hours: some,
  exams: z
    .array(
      z.strictObject({
        id: contentId,
        /** 노가다 ID. 부엌일은 'kitchen' */
        job: z.string(),
        /** 그 일을 직접 이만큼 해 봐야 볼 수 있다 */
        need: some,
        title: name,
        master: z.strictObject({
          name,
          emoji,
          look: lookSchema,
          line: sentence,
          won: sentence,
          lost: sentence,
        }),
        goal: sentence,
        skill: z.strictObject({
          name,
          emoji,
          desc: sentence,
          effects: z.array(effectSchema).min(1),
        }),
        test: examTest,
      }),
    )
    .length(8),
});
export type ExamsConfig = z.infer<typeof examsSchema>;
export type ExamDef = ExamsConfig['exams'][number];
export type ExamTest = ExamDef['test'];
export type WandererDef = WanderersConfig['people'][number];

// ── cards.json: 그림패 (M9-20d, IDEAS 5나) ─────────────────
/**
 * cards.json 메모
 * - 그림 `risk` = 거짓이 들켰을 때(또는 참말을 뒤집었을 때) 잃는 콩. `hit` 상대가 잃음 / `gain` 내가 얻음 / `peek` 상대의 다음 패를 봄 /
 *   `guard` 다음 hit를 막음 / `hush` 내 다음 말은 안 뒤집힘 / `wild` 무엇이라 말해도 참(말할 수는 없다)
 * - 거짓말하는 때 `lie`: often 반반 / poor 콩이 6 아래일 때만 / third 세 번째마다 / believed 바로 앞의 말이 통했으면
 * - 몸짓 `tell`: none 뜻 없음 / away 거짓이면 눈을 피함 / laugh 참이면 웃음 / coughBig 센 그림에서만 헛기침이 거짓 /
 *   turned 참이면 눈을 피함 / shift 거짓이 들킬 때마다 뜻이 뒤집힘
 * - 뒤집는 때 `call`: seldom 드물게 / big 세기 2 이상 / turns 한 번 걸러 / same 바로 앞과 같은 그림 / rich 콩이 6 이상일 때 /
 *   count 내 묶음에 3장이 안 되는 그림 / caught 바로 앞에 내 거짓을 잡았을 때
 */
const cardId = z.string().regex(/^card\./);
const cardCounts = z.record(cardId, z.number().int().positive());
export const cardsSchema = z.strictObject({
  note,
  region: contentId,
  fromHour: count,
  hours: z.number().int().positive(),
  beans: z.number().int().positive(),
  rounds: z.number().int().positive(),
  /** 묶음의 장수와 그림 종류의 상한 */
  deck: z.number().int().positive(),
  kinds: z.number().int().positive(),
  tipAfter: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  hearts: z.strictObject({ first: count, again: count }),
  starter: cardCounts,
  cards: z
    .array(
      z.strictObject({
        id: cardId,
        name,
        emoji,
        /** 내가 말할 때와 상대가 말할 때의 설명 */
        say: sentence,
        his: sentence,
        risk: z.number().int().positive(),
        hit: z.number().int().positive().optional(),
        gain: z.number().int().positive().optional(),
        peek: z.literal(true).optional(),
        guard: z.literal(true).optional(),
        hush: z.literal(true).optional(),
        wild: z.literal(true).optional(),
      }),
    )
    .min(2),
  rivals: z
    .array(
      z.strictObject({
        id: contentId,
        /** 이웃 ID */
        who: contentId,
        deck: cardCounts,
        beans: z.number().int().positive(),
        lie: z.enum(['often', 'poor', 'third', 'believed']),
        tell: z.enum(['none', 'away', 'laugh', 'coughBig', 'turned', 'shift']),
        call: z.enum(['seldom', 'big', 'turns', 'same', 'rich', 'count', 'caught']),
        /** 처음 이기면 받는 패 */
        prize: cardCounts,
        piece: pieceSchema.optional(),
        tips: z.tuple([sentence, sentence]),
      }),
    )
    .min(1),
});
export type CardsConfig = z.infer<typeof cardsSchema>;
export type CardDef = CardsConfig['cards'][number];
export type CardRival = CardsConfig['rivals'][number];

// ── tavern.json: 저녁 주막 (M9-30b, IDEAS 9가) ─────────────
const dishTag = z.string().regex(/^[a-z]+$/);
export const tavernSchema = z.strictObject({
  note,
  region: contentId,
  host: contentId,
  field: contentId,
  fromHour: count,
  hours: z.number().int().positive(),
  perDay: z.number().int().positive(),
  /** 한 저녁에 더 물어볼 수 있는 횟수 */
  asks: count,
  regularAt: z.number().int().positive(),
  /** 음식 등급마다 받는 값 */
  pay: z.array(z.number().int().positive()).length(5),
  half: z.number().positive().max(1),
  regularPay: z.number().min(1),
  /** 이만큼 딱 맞히면 소문을 듣는다 */
  rumorAt: z.number().int().positive(),
  hearts: count,
  tags: z.array(z.strictObject({ id: dishTag, name, emoji })).min(2),
  /** 음식마다의 결 */
  traits: z.record(contentId, z.array(dishTag).min(1)),
  patrons: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        emoji,
        look: lookSchema,
        needs: z
          .array(
            z.strictObject({
              id: z.string().min(1),
              want: z.array(dishTag).min(1).max(2),
              no: dishTag.optional(),
            }),
          )
          .min(1),
      }),
    )
    .min(4),
});
// ── feud.json: 넉살과 장사 겨루기·경매 (M9-30c·d, IDEAS 10) ─────────────
const dayNo = z.number().int().positive();
export const feudSchema = z.strictObject({
  note,
  region: contentId,
  who: contentId,
  war: z.strictObject({
    firstDay: dayNo,
    days: dayNo,
    /** 이만큼 이기면 그 철을 이긴다 */
    toWin: dayNo,
    hours: dayNo,
    /** 남긴 한 냥을 이만큼으로 쳐 준다 */
    coin: money,
    hearts: count,
    seasons: z.array(
      z.strictObject({ season: contentId, goods: z.array(emoji).length(3), prize: pieceSchema }),
    ),
  }),
  auction: z.strictObject({
    days: z.array(dayNo).min(1),
    hours: dayNo,
    /** 하루에 속을 들여다볼 수 있는 횟수 */
    peeks: count,
    /** 가진 돈으로 이만큼은 살 수 있는 물건만 나온다 */
    afford: dayNo,
    /** 그 가운데 비싼 것부터 이만큼에서 셋을 고른다 */
    spread: dayNo,
    pool: z.array(contentId).min(3),
  }),
});
export type FeudConfig = z.infer<typeof feudSchema>;

// ── grove.json: 과수원·목장·벌치기 (M9-30e, IDEAS 13) ─────────────
export const groveSchema = z.strictObject({
  note,
  unlock: conditionSchema,
  /** 모두 거두는 데 드는 시간 */
  hours: dayNo,
  /** 안 거두면 이만큼(번)까지만 쌓인다 */
  cap: dayNo,
  /** 나무 자리 */
  spots: dayNo,
  /** 묘목이 다 자라는 날 수 */
  growDays: dayNo,
  trees: z.array(
    z.strictObject({
      id: contentId,
      item: contentId,
      name,
      season: contentId,
      price: money,
      /** 제철에 하루에 열리는 개수 */
      qty: count,
    }),
  ),
  graftPrice: money,
  /** 기를 수 있는 짐승 수 */
  pens: dayNo,
  animals: z.array(
    z.strictObject({
      id: contentId,
      emoji,
      name,
      item: contentId,
      price: money,
      every: dayNo,
      qty: count,
      /** 하트가 가득하면 가끔 주는 것 */
      treasure: contentId.optional(),
    }),
  ),
  love: z.strictObject({
    /** 쓰다듬기·먹이기·좋아하는 것 먹이기로 하루에 오르는 정 */
    stroke: count,
    feed: count,
    liked: count,
    perHeart: dayNo,
    /** 하트가 이만큼이면 품질이 한 단계씩 오른다 */
    quality: z.array(dayNo),
    /** 하트가 가득한 뒤 이만큼(번)마다 하나 */
    treasureEvery: dayNo,
  }),
  hives: dayNo,
  hivePrice: money,
  honeyEvery: dayNo,
  honeyQty: count,
  /** 과수원 옆 벌통 하나가 나무마다 더 맺게 하는 개수 */
  beeFruit: count,
  flowers: z.array(
    z.strictObject({
      id: contentId,
      emoji,
      name,
      item: contentId,
      /** 없으면 다 자란 나무가 있는 동안 늘 핀다 */
      season: contentId.optional(),
    }),
  ),
});
export type GroveConfig = z.infer<typeof groveSchema>;

// ── trade.json: 큰장 자리·이웃 밑천·내 상단 (M9-30f, IDEAS 15) ─────────────
const duo = z.tuple([key, key]);
export const tradeSchema = z.strictObject({
  /** 큰장: 두 줄로 cols칸씩 여덟 자리. draw = 혼자 부르는 손님, star = 이 별부터 온다 */
  grand: z.strictObject({
    cols: z.number().int().positive(),
    pair: z.number().positive(),
    clash: z.number().positive(),
    /** 손님 한 명에 밤마다 받는 자릿세 */
    rent: money,
    stars: z.array(z.strictObject({ guests: z.number().positive(), gift: money })).min(1),
    merchants: z.array(
      z.strictObject({
        id: key,
        name,
        emoji,
        draw: z.number().int().positive(),
        star: z.number().int().nonnegative(),
        look: lookSchema,
      }),
    ),
    pairs: z.array(duo),
    clashes: z.array(duo),
  }),
  backing: z.array(z.strictObject({ neighbor: contentId, place: contentId })),
  stages: z.array(z.strictObject({ hearts: z.number().int().positive(), money, share: money })),
  house: z.strictObject({
    unlock: conditionSchema,
    branches: z.array(z.strictObject({ region: contentId, money })),
    /** 한 행렬의 부피 */
    volume: z.number().positive(),
    /** 도적이 나와 있는 날 붙들릴 확률 */
    attack: z.number().min(0).max(1),
    /** 이웃이 지점을 맡아 줄 하트 */
    hearts: z.number().int().positive(),
    crew: z.strictObject({ base: z.number(), level: z.number(), bond: z.number() }),
    neighbor: z.strictObject({ base: z.number(), heart: z.number() }),
    ransom: z.number().positive().max(1),
    /** 구해 준 짐은 이만큼 더 받는다 */
    thanks: z.number().nonnegative(),
  }),
});
export type TradeConfig = z.infer<typeof tradeSchema>;

// ── affairs.json: 며칠 이어지는 사건 (M9-30h, IDEAS 11나) ─────────────
const affairGood = z.strictObject({ item: contentId, qty: count });
const affairPick = z.strictObject({
  /** 다음 단계. now면 그날 바로, 아니면 다음 날 */
  to: key.optional(),
  now: z.literal(true).optional(),
  /** 이렇게 끝난다 */
  end: key.optional(),
  give: affairGood.optional(),
  /** 내는 돈(몫의 배) */
  pay: count.optional(),
  /** 짧은 놀이판을 풀어야 한다. skin은 그 판의 그림 */
  board: z.enum(CHORE_BOARDS).optional(),
  skin: key.optional(),
});
export type AffairPick = z.infer<typeof affairPick>;
const affairStep = z.strictObject({ at: point, emoji, picks: z.array(affairPick).min(1).max(3) });
export type AffairStep = z.infer<typeof affairStep>;
const affairSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  look: lookSchema,
  start: key,
  steps: z.record(key, affairStep),
  /** 끝: 돈(몫의 배)·평판·물건, 마을에 남는 것 */
  ends: z.record(
    key,
    z.strictObject({
      pay: count,
      reputation: z.number().int().nonnegative(),
      item: affairGood.optional(),
      keep: z.strictObject({ emoji, at: point }).optional(),
    }),
  ),
});
export type AffairDef = z.infer<typeof affairSchema>;
/** fromDay: 첫 사건이 생기는 날. restDays: 끝난 뒤 쉬는 날. pay: 등급마다의 돈 한 몫 */
export const affairsSchema = z.strictObject({
  region: contentId,
  fromDay: count,
  restDays: count,
  pay: z.array(money).min(1),
  list: z.array(affairSchema).min(1),
});
export type AffairsConfig = z.infer<typeof affairsSchema>;

// ── notes.json: 떠내려온 쪽지 (M9-30i, IDEAS 24가·24나) ───────────────
/** 답은 마을의 장소(places)나 상자(box) 곁이다 */
const riddleSchema = z.strictObject({
  id: contentId,
  region: contentId,
  places: z.array(contentId).min(1).optional(),
  box: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
});
export type RiddleDef = z.infer<typeof riddleSchema>;
const pictureSchema = z.strictObject({
  id: contentId,
  /** 마을이나 필드 */
  where: contentId,
  at: point,
  mark: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
});
export type PictureDef = z.infer<typeof pictureSchema>;
/** easy: 처음 이만큼은 region의 수수께끼만. reach·near: 묻힌 자리로 치는 거리와 가깝다고 알려 주는 거리 */
export const notesSchema = z.strictObject({
  note,
  name,
  /** 병이 떠내려온 날 주민이 하는 말 */
  news: z.string().min(1),
  region: contentId,
  fromDay: count,
  restDays: count,
  easy: count,
  shore: z.array(point).min(1),
  reach: count,
  near: count,
  pay: z.strictObject({ riddle: count, picture: count }),
  riddles: z.array(riddleSchema).min(1),
  pictures: z.array(pictureSchema).min(1),
  /** 등급마다 나올 수 있는 것 */
  gifts: z.array(z.array(z.tuple([contentId, count])).min(1)).min(1),
  prizes: z.array(pieceSchema.extend({ after: count })),
});
export type NotesConfig = z.infer<typeof notesSchema>;

// ── night.json: 도깨비 야시장 (M9-30i, IDEAS 33가) ───────────────────
const nightRivalSchema = innSchema.shape.rivals.element
  .omit({ money: true, prize: true })
  .extend({ prize: pieceSchema });
export type NightRival = z.infer<typeof nightRivalSchema>;
export const nightSchema = z.strictObject({
  note,
  /** 야시장이 서는 날 주민이 하는 말 */
  news: z.string().min(1),
  every: z.number().int().min(3),
  fromDay: count,
  stalls: z.number().int().min(1).max(4),
  /** 도깨비가 탐내는 갈래 */
  takes: z.array(key).min(1),
  /** 바꾸는 것의 값어치(돈 한 몫의 배) */
  share: z.number().positive(),
  /** 값을 치는 배 */
  mul: z.array(z.number().positive()).min(1),
  /** '조금만 더'가 통하면 더 얹는 몫 */
  more: z.number().positive(),
  names: z.array(name).min(4),
  shirts: z.array(color).min(4),
  /** 가진 것이 없을 때 탐내는 것 */
  wants: z.array(contentId).min(4),
  goods: z.array(contentId).min(1),
  /** 다 꺾은 뒤에 이기면 받는 것의 값어치(돈 한 몫의 배) */
  again: z.number().positive(),
  rivals: z.array(nightRivalSchema).min(1),
});
export type NightConfig = z.infer<typeof nightSchema>;

// ── fete.json: 명절 넷과 이웃 생일 (M9-40c, IDEAS 29) ───────────────────
const feteDefSchema = z.strictObject({
  id: contentId,
  /** 그날의 놀이와 마을 꾸밈 */
  kind: z.enum(['blossom', 'river', 'moon', 'fire']),
  season: contentId,
  /** 그 철의 몇째 날(1부터) */
  day: count,
  name,
  emoji,
  /** 그날 주민과 이웃이 하는 말 */
  news: z.string().min(1),
  /** 그날만의 음식. 먹은 날에만 힘이 난다 */
  food: z.strictObject({ emoji, name, effects: z.array(effectSchema).min(1) }),
  /** 처음 함께 놀면 받는 집 장식 */
  prize: pieceSchema,
});
export type FeteDef = z.infer<typeof feteDefSchema>;
export const feteSchema = z.strictObject({
  note,
  region: contentId,
  list: z.array(feteDefSchema).min(1),
  /** 내가 여는 잔치(core/feast)에 다녀간 이웃이 이만큼이면 받는 집 장식 */
  guestbook: pieceSchema.extend({ after: count }),
  /** 바다의 섬(data/sail)에 처음 닿으면 받는 집 장식. isle이 null이면 섬 열 곳을 다 찾았을 때 */
  isles: z.array(pieceSchema.extend({ isle: contentId.nullable() })),
  /** 바닷속 용궁(core/palace)에서 부탁을 이만큼 들어 산호 마을을 다 밝히면 받는 집 장식 */
  palace: pieceSchema.extend({ after: count }),
  /** 이웃 ID와 생일 */
  birthdays: z.array(z.strictObject({ id: contentId, season: contentId, day: count })),
});
export type FeteConfig = z.infer<typeof feteSchema>;

// ── cases.json: 수상한 사건 여섯 편 (M9-40f, IDEAS 28가) ────────────────
const caseSchema = z.strictObject({
  id: contentId,
  name,
  emoji,
  /** 부탁하는 사람이 서 있는 자리와 차림 */
  at: point,
  look: lookSchema,
  /** 이 이웃들을 만난 뒤에 벌어진다 */
  folk: z.array(contentId),
  /** 풀면 가까워지는 이웃 */
  friend: contentId.optional(),
  /** 처음 풀면 받는 집 장식 */
  prize: pieceSchema,
});
export type CaseDef = z.infer<typeof caseSchema>;
/** unlock: 이만큼 알려진 뒤부터. restDays: 하나를 풀고 쉬는 날 */
export const casesSchema = z.strictObject({
  note,
  region: contentId,
  unlock: conditionSchema,
  restDays: count,
  reputation: count,
  bond: count,
  list: z.array(caseSchema).min(1),
});
export type CasesConfig = z.infer<typeof casesSchema>;

// ── ways.json: 철에만 열리는 길 (M9-50b, IDEAS 34가) ────────────────
const waySchema = z.strictObject({
  id: z.enum(['way.raft', 'way.ice', 'way.leaf']),
  name,
  emoji,
  /** 이 철에만 필드에 들머리가 보인다 */
  season: contentId,
  field: contentId,
  /** 들머리 앞에 서는 자리와 그림이 놓이는 자리 */
  at: point,
  look: point,
  /** 처음 끝까지 가면 받는 집 장식 */
  prize: pieceSchema,
});
export type WayDef = z.infer<typeof waySchema>;
/** minutes: 끝까지 가면 흐르는 시간. newsDays: 철이 바뀌고 며칠 동안 소식이 들리는지 */
export const waysSchema = z.strictObject({
  note,
  minutes: count,
  newsDays: count,
  list: z.array(waySchema).min(1),
});
export type WaysConfig = z.infer<typeof waysSchema>;
// ── court.json: 고을 원님과 철마다 하나 고르기 (M9-40h, IDEAS 40) ─────────
export const courtSchema = z.strictObject({
  note,
  region: contentId,
  unlock: conditionSchema,
  /** 판결하고 이만큼 지나면 원님 자리가 또 빈다 */
  every: count,
  /** 다툼의 수(courtCases.json) */
  cases: count,
  /** 이만큼 판결하면 받는 집 장식 */
  prizes: z.array(pieceSchema.extend({ after: count })),
  /** 원님이 정하는 마을의 작은 일. after건을 판결하면 열린다 */
  rules: z.array(z.strictObject({ id: contentId, after: count, options: z.array(key).min(2) })),
  /** 철이 바뀔 때마다 차례로 묻는 둘 가운데 하나. wish = 그쪽을 바라는 이웃 */
  picks: z.array(
    z.strictObject({
      id: contentId,
      options: z.tuple([key, key]),
      wish: z.tuple([contentId, contentId]),
    }),
  ),
});
export type CourtConfig = z.infer<typeof courtSchema>;

export type TavernConfig = z.infer<typeof tavernSchema>;
export type Patron = TavernConfig['patrons'][number];
export type PatronNeed = Patron['needs'][number];

// ── ring.json: 펫 겨루기와 고수 열둘 (M9-06, IDEAS 17가·7가) ──
const ringHabit = z.strictObject({
  /** 무엇을 할지: 섞어서 / 정한 차례 / 나를 따라 / 내가 한 것을 이기게 / 밀리면 바꿔 세움 */
  way: z.enum(['any', 'loop', 'copy', 'counter', 'dance']),
  /** 덤비기·모으기·막기의 무게 */
  mix: z.tuple([count, count, count]),
  /** way가 loop일 때의 차례. h 덤비기, g 모으기, d 막기 */
  loop: z
    .string()
    .regex(/^[hgd]+$/)
    .optional(),
  /** 몸짓이 거짓인 때: 신호를 낼 때 / 안 낼 때 / 체력이 반 아래 / 재주를 부릴 기운이 있을 때 */
  lie: z.enum(['none', 'sign', 'calm', 'hurt', 'full']),
  /** 신호를 내는 확률 */
  sign: ratio,
  /** 등을 돌려 몸짓을 숨기는 때 */
  hide: z.enum(['never', 'odd', 'always']),
  /** 기운이 가득 찰 때까지 재주를 아낀다 */
  patient: z.boolean().optional(),
});
export type RingHabit = z.infer<typeof ringHabit>;
const mightRange = z.tuple([positive, positive]);
export const ringSchema = z.strictObject({
  note,
  hours: z.number().int().positive(),
  team: z.number().int().positive(),
  /** 몇 번 지면 귀띔을 하나씩 듣는지 */
  tipAfter: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  /** 나선 펫마다 얻는 하트 */
  bond: z.strictObject({ won: count, lost: count }),
  rules: z.strictObject({
    /** 앞엣것이 뒤엣것을 누르고, 끝은 처음을 누른다 */
    cycle: z.array(petAttr).length(4),
    /** 등급마다 1레벨의 힘과 다 자랐을 때의 힘 */
    might: z.strictObject({
      common: mightRange,
      rare: mightRange,
      epic: mightRange,
      legend: mightRange,
      mythic: mightRange,
    }),
    /** 체력 = 힘 × hp */
    hp: positive,
    /** 재주와 큰 재주에 드는 기운. 재주는 모은 기운을 다 쓰고 그만큼 세다 */
    trick: count,
    burst: count,
    trickPower: positive,
    burstPower: positive,
    /** 막혔을 때 들어가는 몫 */
    trickGuarded: ratio,
    burstGuarded: ratio,
    guarded: ratio,
    /** 모으다 맞음 / 막고 되치기 */
    caught: positive,
    counter: positive,
    strong: positive,
    weak: positive,
    fury: ratio,
    ram: positive,
    splash: ratio,
  }),
  masters: z
    .array(
      z.strictObject({
        id: contentId,
        name,
        look: lookSchema,
        hello: sentence,
        money,
        /** 처음 이기면 앞장선 펫이 배우고, 그 뒤로는 누구에게나 가르칠 수 있다 */
        skill: contentId,
        gift: z.strictObject({ item: contentId, qty: z.number().int().positive() }).optional(),
        /** 신호의 모습 */
        cue: z.string().min(1).max(12).optional(),
        /** 고수의 기량: 데리고 나온 펫의 힘에 곱한다 */
        craft: positive,
        habits: z.array(ringHabit).min(1),
        pets: z
          .array(
            z.strictObject({ pet: contentId, attr: petAttr, level: z.number().int().positive() }),
          )
          .length(3),
        tips: z.tuple([sentence, sentence]),
      }),
    )
    .min(1),
});
export type RingConfig = z.infer<typeof ringSchema>;
export type RingMaster = RingConfig['masters'][number];
export type InnRival = InnConfig['rivals'][number];
export type FairPrep = ContestDef['prep'][number];
export type BoonDef = AbyssConfig['boons'][number];
export type FieldDef = FieldsConfig['fields'][number];
export type DoorDef = FieldDef['doors'][number];
export type HuntNature = FieldsConfig['hunts']['natures'][number];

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
  abyss: unknown;
  fair: unknown;
  inn: unknown;
  wanderers: unknown;
  watch: unknown;
  museum: unknown;
  exams: unknown;
  cards: unknown;
  tavern: unknown;
  feud: unknown;
  grove: unknown;
  trade: unknown;
  affairs: unknown;
  notes: unknown;
  night: unknown;
  fete: unknown;
  cases: unknown;
  ways: unknown;
  court: unknown;
  ring: unknown;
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
  abyss: abyssSchema,
  fair: fairSchema,
  inn: innSchema,
  wanderers: wanderersSchema,
  watch: watchSchema,
  museum: museumSchema,
  exams: examsSchema,
  cards: cardsSchema,
  tavern: tavernSchema,
  feud: feudSchema,
  grove: groveSchema,
  trade: tradeSchema,
  affairs: affairsSchema,
  notes: notesSchema,
  night: nightSchema,
  fete: feteSchema,
  cases: casesSchema,
  ways: waysSchema,
  court: courtSchema,
  ring: ringSchema,
} as const;
