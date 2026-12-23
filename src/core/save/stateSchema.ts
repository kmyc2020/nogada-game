/**
 * 저장된 GameState의 형식 검증(zod). 불러오기·백업 복구 때 마이그레이션 뒤에 쓴다.
 * `z.ZodType<GameState>`로 선언해 GameState 타입과 어긋나면 타입 검사에서 걸린다.
 */
import { z } from 'zod';
import type { GameEvent } from '../events';
import type { GameState } from '../state';

const int = z.number().int();
const nonNeg = z.number().int().nonnegative();
const finite = z.number().refine(Number.isFinite, '유한한 수여야 합니다');

const lotSchema = z.strictObject({
  itemId: z.string(),
  qty: z.number().int().positive(),
  age: nonNeg,
  quality: nonNeg,
});

const marketCellSchema = z.strictObject({
  x: finite,
  /** 판매 압력(사들이면 음수) */
  pressure: finite,
  history: z.array(finite),
});

const shopSlotSchema = z.strictObject({
  itemId: z.string(),
  quality: nonNeg,
  price: z.number().int().positive(),
});

const shopDayReportSchema = z.strictObject({
  spotId: z.string(),
  open: z.boolean(),
  customers: nonNeg,
  browsed: nonNeg,
  slots: z.array(
    z.strictObject({
      itemId: z.string(),
      quality: nonNeg,
      price: z.number().int().positive(),
      visitors: nonNeg,
      sold: nonNeg,
      revenue: nonNeg,
      missedPrice: nonNeg,
      missedStock: nonNeg,
    }),
  ),
  revenue: nonNeg,
  rent: nonNeg,
  wage: nonNeg,
  reputation: int,
  evicted: z.boolean(),
});

const itemQtys = z.array(z.strictObject({ itemId: z.string(), qty: z.number().int().positive() }));
const workerDayReportSchema = z.strictObject({
  sites: z.array(
    z.strictObject({
      siteId: z.string(),
      workers: z.number().int().positive(),
      made: itemQtys,
      used: itemQtys,
      stopped: z.enum(['storage', 'input', 'recipe']).nullable(),
    }),
  ),
  wage: nonNeg,
  left: nonNeg,
});

const dayReportSchema = z.strictObject({
  day: z.number().int().positive(),
  earned: nonNeg,
  spent: nonNeg,
  spoiled: z.array(z.strictObject({ itemId: z.string(), qty: nonNeg })),
  interest: nonNeg,
  termsMatured: z.array(
    z.strictObject({ productId: z.string(), amount: nonNeg, interest: nonNeg }),
  ),
  questsFailed: z.array(
    z.strictObject({
      templateId: z.string(),
      itemId: z.string(),
      qty: z.number().int().positive(),
    }),
  ),
  cropsWithered: z.array(
    z.strictObject({ cropId: z.string(), plots: z.number().int().positive() }),
  ),
  loanInterest: nonNeg,
  loanOverdue: z.boolean(),
  shop: shopDayReportSchema.nullable(),
  workers: workerDayReportSchema.nullable(),
  works: z
    .strictObject({
      upkeep: nonNeg,
      dividend: nonNeg,
      made: itemQtys,
      stopped: z.array(z.string()),
      built: z.array(z.string()),
    })
    .nullable(),
  money: int,
  deposit: nonNeg,
  next: z.strictObject({
    day: z.number().int().positive(),
    seasonId: z.string(),
    isMarketDay: z.boolean(),
  }),
});

/** 로그 이벤트는 종류가 많고 화면 표시용이라 'type 문자열이 있는 객체'만 확인한다 */
const eventSchema = z.custom<GameEvent>(
  (v) => typeof v === 'object' && v !== null && typeof (v as { type?: unknown }).type === 'string',
  '이벤트 형식이 아닙니다',
);

export const gameStateSchema: z.ZodType<GameState> = z.strictObject({
  meta: z.strictObject({
    saveVersion: z.number().int().positive(),
    seed: z.string().min(1),
    createdAt: finite,
    debugUsed: z.boolean(),
  }),
  clock: z.strictObject({ day: z.number().int().positive(), hour: nonNeg }),
  player: z.strictObject({
    gradeId: z.string(),
    /** 파산(음수 현금)도 허용한다 */
    money: int,
    regionId: z.string(),
    reputation: finite,
  }),
  inventory: z.array(lotSchema),
  depots: z.record(z.string(), z.array(lotSchema)),
  visits: z.record(
    z.string(),
    z.strictObject({
      day: z.number().int().positive(),
      prices: z.record(z.string(), nonNeg),
    }),
  ),
  tools: z.strictObject({
    owned: z.array(z.string()),
    equipped: z.record(z.string(), z.string()),
  }),
  gear: z.strictObject({
    plus: z.record(z.string(), z.number().int().positive()),
    quality: z.record(z.string(), z.number().int().positive()),
    trait: z.record(z.string(), z.string()),
  }),
  explore: z.record(
    z.string(),
    z.strictObject({ trips: nonNeg, best: nonNeg, dry: nonNeg, wins: nonNeg, tired: nonNeg }),
  ),
  pets: z.strictObject({
    friends: z.record(z.string(), z.strictObject({ bond: nonNeg, exp: nonNeg })),
    with: z.string().nullable(),
    yard: nonNeg,
  }),
  bank: z.strictObject({
    deposit: nonNeg,
    terms: z.array(
      z.strictObject({
        id: z.number().int().positive(),
        productId: z.string(),
        amount: z.number().int().positive(),
        dailyRate: z.number().min(0).max(0.1),
        days: z.number().int().positive(),
        startDay: z.number().int().positive(),
      }),
    ),
    nextTermId: z.number().int().positive(),
    loan: z
      .strictObject({
        principal: nonNeg,
        interest: nonNeg,
        startDay: z.number().int().positive(),
        dueDay: z.number().int().positive(),
        overdue: z.boolean(),
      })
      .nullable(),
    credit: nonNeg,
  }),
  quests: z.strictObject({
    active: z.array(
      z.strictObject({
        id: z.number().int().positive(),
        templateId: z.string(),
        clientId: z.string(),
        itemId: z.string(),
        qty: z.number().int().positive(),
        reward: nonNeg,
        acceptedDay: z.number().int().positive(),
        dueDay: z.number().int().positive(),
      }),
    ),
    taken: z.array(z.string()),
    nextId: z.number().int().positive(),
  }),
  farm: z.strictObject({
    plantings: z.array(
      z.strictObject({
        id: z.number().int().positive(),
        cropId: z.string(),
        sownDay: z.number().int().positive(),
        care: z.array(z.number().min(0).max(1)),
      }),
    ),
    nextId: z.number().int().positive(),
  }),
  shop: z.strictObject({
    spotId: z.string().nullable(),
    slots: z.array(shopSlotSchema.nullable()),
    clerk: z.boolean(),
  }),
  workers: z.strictObject({
    crew: z.array(
      z.strictObject({ id: z.number().int().positive(), siteId: z.string(), days: nonNeg }),
    ),
    nextId: z.number().int().positive(),
    recipes: z.record(z.string(), z.string()),
  }),
  works: z.strictObject({
    assets: z.record(
      z.string(),
      z.strictObject({ day: z.number().int().positive(), resting: z.boolean() }),
    ),
    projects: z.record(
      z.string(),
      z.strictObject({
        paid: nonNeg,
        items: z.record(z.string(), nonNeg),
        startedDay: z.number().int().positive().nullable(),
      }),
    ),
  }),
  happening: z.strictObject({
    id: z.string().nullable(),
    gift: nonNeg,
    rank: z.number().int().positive(),
    done: z.array(nonNeg),
    recent: z.array(z.string()),
  }),
  neighbors: z.record(z.string(), z.strictObject({ step: nonNeg, heard: nonNeg, day: nonNeg })),
  kitchen: z.strictObject({
    known: z.record(z.string(), int),
    meal: z.strictObject({ day: int, itemId: z.string(), tier: int }).nullable(),
  }),
  resources: z.record(z.string(), z.number().nonnegative()),
  today: z.strictObject({
    earned: nonNeg,
    spent: nonNeg,
    jobs: z.record(z.string(), z.number().int().positive()),
  }),
  lastReport: dayReportSchema.nullable(),
  market: z.record(z.string(), z.record(z.string(), marketCellSchema)),
  jobs: z.strictObject({
    active: z
      .strictObject({ jobId: z.string(), zoneId: z.string(), day: int, hour: int })
      .nullable(),
    mastery: z.record(z.string(), finite),
    recent: z.record(
      z.string(),
      z.array(
        z.strictObject({
          items: z.record(z.string(), z.number().int().nonnegative()),
          money: nonNeg,
        }),
      ),
    ),
  }),
  flags: z.record(z.string(), z.literal(true)),
  stats: z.record(z.string(), finite),
  log: z.array(eventSchema),
});
