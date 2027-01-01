/**
 * 저장된 GameState의 형식 검증(zod). 불러오기·백업 복구 때 마이그레이션 뒤에 쓴다.
 * `z.ZodMiniType<GameState>`로 선언해 GameState 타입과 어긋나면 타입 검사에서 걸린다.
 */
// 첫 화면에 실리므로 가벼운 zod/mini를 쓴다(M8-02c)
import * as z from 'zod/mini';
import type { GameEvent } from '../events';
import type { GameState } from '../state';

const int = z.int();
const nonNeg = z.int().check(z.nonnegative());
const pos = z.int().check(z.positive());
const finite = z.number().check(z.refine(Number.isFinite, '유한한 수여야 합니다'));

const bodyId = z.enum(['fire', 'dough', 'puff', 'ice', 'honey', 'toot']);

const lotSchema = z.strictObject({
  itemId: z.string(),
  qty: pos,
  age: nonNeg,
  quality: nonNeg,
});

const marketCellSchema = z.strictObject({
  x: finite,
  /** 판매 압력(사들이면 음수) */
  pressure: finite,
  history: z.array(finite),
});

const workerSchema = z.strictObject({
  id: pos,
  siteId: z.string(),
  days: nonNeg,
  who: z.string(),
  heard: nonNeg,
});
const shopSlotSchema = z.strictObject({
  itemId: z.string(),
  quality: nonNeg,
  price: pos,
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
      price: pos,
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

const itemQtys = z.array(z.strictObject({ itemId: z.string(), qty: pos }));
const workerDayReportSchema = z.strictObject({
  sites: z.array(
    z.strictObject({
      siteId: z.string(),
      workers: pos,
      made: itemQtys,
      used: itemQtys,
      stopped: z.nullable(z.enum(['storage', 'input', 'recipe'])),
    }),
  ),
  wage: nonNeg,
  left: nonNeg,
});

const dayReportSchema = z.strictObject({
  day: pos,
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
      qty: pos,
    }),
  ),
  cropsWithered: z.array(z.strictObject({ cropId: z.string(), plots: pos })),
  loanInterest: nonNeg,
  loanOverdue: z.boolean(),
  shop: z.nullable(shopDayReportSchema),
  workers: z.nullable(workerDayReportSchema),
  pets: z.nullable(
    z.strictObject({
      posts: z.array(
        z.strictObject({
          postId: z.string(),
          made: itemQtys,
          money: nonNeg,
          stopped: z.nullable(z.enum(['storage', 'recipe', 'input'])),
          field: z.nullable(z.string()),
        }),
      ),
    }),
  ),
  works: z.nullable(
    z.strictObject({
      upkeep: nonNeg,
      dividend: nonNeg,
      made: itemQtys,
      stopped: z.array(z.string()),
      built: z.array(z.string()),
    }),
  ),
  inn: z.optional(nonNeg),
  trade: z.optional(
    z.strictObject({
      rent: nonNeg,
      share: nonNeg,
      sold: z.array(z.strictObject({ to: z.string(), money: nonNeg, qty: nonNeg })),
      held: z.array(z.strictObject({ to: z.string(), field: z.string() })),
    }),
  ),
  money: int,
  deposit: nonNeg,
  next: z.strictObject({
    day: pos,
    seasonId: z.string(),
    isMarketDay: z.boolean(),
  }),
});

/** 로그 이벤트는 종류가 많고 화면 표시용이라 'type 문자열이 있는 객체'만 확인한다 */
const eventSchema = z.custom<GameEvent>(
  (v) => typeof v === 'object' && v !== null && typeof (v as { type?: unknown }).type === 'string',
  '이벤트 형식이 아닙니다',
);

const watchTeam = z.strictObject({
  neighbors: z.array(z.string()),
  pets: z.array(nonNeg),
});
export const gameStateSchema: z.ZodMiniType<GameState> = z.strictObject({
  meta: z.strictObject({
    saveVersion: pos,
    seed: z.string().check(z.minLength(1)),
    createdAt: finite,
    debugUsed: z.boolean(),
    called: z.nullable(z.strictObject({ day: pos, id: z.string() })),
  }),
  clock: z.strictObject({ day: pos, hour: nonNeg, minute: z.int().check(z.gte(0), z.lte(59)) }),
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
      day: pos,
      prices: z.record(z.string(), nonNeg),
    }),
  ),
  tools: z.strictObject({
    owned: z.array(z.string()),
    equipped: z.record(z.string(), z.string()),
  }),
  gear: z.strictObject({
    plus: z.record(z.string(), pos),
    quality: z.record(z.string(), pos),
    trait: z.record(z.string(), z.string()),
    wear: z.record(z.string(), pos.check(z.maximum(100))),
    keen: z.record(z.string(), pos),
    gems: z.record(z.string(), z.array(z.string()).check(z.minLength(1), z.maxLength(3))),
    alloy: z.record(z.string(), z.string()),
    awake: z.array(z.string()),
    awakeMiss: z.record(z.string(), pos),
    shape: z.record(z.string(), z.tuple([nonNeg, nonNeg, nonNeg])),
    path: z.record(z.string(), z.string()),
    skill: z.record(z.string(), nonNeg),
    fused: z.record(z.string(), z.string()),
    souls: z.record(z.string(), pos),
    soulOf: z.record(z.string(), z.string()),
  }),
  outfit: z.strictObject({
    guise: z.nullable(z.literal('bandit')),
    guises: z.array(z.literal('bandit')).check(z.maxLength(1)),
    owned: z.array(z.string()),
    worn: z.strictObject({
      hat: z.optional(z.string()),
      top: z.optional(z.string()),
      feet: z.optional(z.string()),
    }),
    auto: z.boolean(),
  }),
  explore: z.record(
    z.string(),
    z.strictObject({ trips: nonNeg, best: nonNeg, dry: nonNeg, wins: nonNeg, tired: nonNeg }),
  ),
  fields: z.strictObject({
    out: z.nullable(
      z.strictObject({
        at: z.string(),
        hp: pos,
        belt: z.array(z.string()),
        bombs: nonNeg,
        pack: z.strictObject({ foods: z.array(z.string()), bombs: nonNeg }),
        bag: z.record(z.string(), pos),
        used: z.record(z.string(), pos),
        met: z.array(z.strictObject({ petId: z.string(), friend: z.boolean() })),
        fights: nonNeg,
        minutes: nonNeg,
        won: z.nullable(z.strictObject({ site: z.string(), first: z.boolean() })),
        rare: z.boolean(),
        load: z.array(lotSchema),
        haul: z.array(lotSchema),
        wear: z.record(z.string(), pos),
        abyss: z.nullable(
          z.strictObject({
            floor: pos,
            day: pos,
            boons: z.array(z.string()),
            picks: nonNeg,
            beaten: z.array(nonNeg),
            trial: z.nullable(nonNeg),
          }),
        ),
      }),
    ),
    days: z.record(
      z.string(),
      z.strictObject({
        day: pos,
        foes: z.array(
          z.strictObject({
            at: nonNeg,
            room: z.string(),
            loot: itemQtys,
            scroll: z.optional(z.literal(true)),
            done: z.optional(z.literal(true)),
          }),
        ),
        nodes: z.array(
          z.strictObject({
            at: nonNeg,
            art: z.enum(['bush', 'rock', 'mud', 'mushroom', 'cache', 'log', 'spring', 'persimmon']),
            itemId: z.string(),
            qty: pos,
            rare: z.optional(z.string()),
            done: z.optional(z.literal(true)),
          }),
        ),
        rested: z.boolean(),
        fed: z.boolean(),
        road: z.optional(
          z.strictObject({
            id: z.enum(['bridge', 'raccoons', 'bandits', 'trader', 'rain', 'child', 'path']),
            done: z.optional(z.literal(true)),
          }),
        ),
      }),
    ),
    doors: z.record(z.string(), nonNeg),
    traces: z.record(z.string(), z.strictObject({ found: nonNeg, missed: nonNeg })),
    furies: z.record(z.string(), nonNeg),
    bridges: z.array(z.string()),
    secrets: z.record(z.string(), nonNeg),
    abyss: nonNeg,
    wild: z.record(
      z.string(),
      z.strictObject({
        seen: pos,
        hurt: z.number().check(z.minimum(0), z.maximum(1)),
        day: nonNeg,
        rank: nonNeg,
        roots: z.array(nonNeg),
      }),
    ),
    bundles: z.array(
      z.strictObject({
        no: pos,
        field: z.string(),
        at: z.tuple([z.number(), z.number()]),
        day: pos,
        bag: z.record(z.string(), pos),
        haul: z.array(lotSchema),
      }),
    ),
  }),
  pets: z.strictObject({
    owned: z.array(
      z.strictObject({
        no: pos,
        kind: z.string(),
        attr: z.enum(['water', 'wind', 'earth', 'light']),
        exp: nonNeg,
        cap: nonNeg,
        way: z.nullable(z.strictObject({ id: z.string(), rank: pos })),
        locked: z.boolean(),
        day: nonNeg,
        up: nonNeg,
        name: z.nullable(z.string()),
        coats: z.array(z.string()),
        coat: z.nullable(z.string()),
        bond: nonNeg,
        skills: z.strictObject({
          known: z.array(z.string()),
          on: z.array(z.string()),
          hearts: z.record(z.string(), nonNeg),
          goal: z.nullable(z.string()),
        }),
        kin: z.nullable(z.tuple([z.string(), z.string()])),
        hp: z.number().check(z.minimum(0), z.maximum(1)),
        form: nonNeg,
        branch: z.nullable(z.enum(['a', 'b'])),
        deeds: z.array(z.string()),
      }),
    ),
    nextNo: pos,
    gifts: z.record(z.string(), nonNeg),
    misses: z.record(z.string(), nonNeg),
    with: z.array(pos),
    extra: z.strictObject({
      tonic: z.optional(z.strictObject({ add: pos, until: pos })),
      meal: z.optional(z.strictObject({ add: pos, until: pos })),
    }),
    yard: nonNeg,
    essence: z.record(z.string(), nonNeg),
    posts: z.record(z.string(), z.array(pos)),
    orders: z.record(z.string(), z.string()),
    tip: z.nullable(z.strictObject({ day: pos, field: z.string() })),
    gear: z.array(
      z.strictObject({
        slot: z.enum(['collar', 'saddle', 'bell']),
        tier: pos,
        gem: z.nullable(z.string()),
        on: z.nullable(pos),
      }),
    ),
    nest: z.nullable(
      z.strictObject({
        day: pos,
        kin: z.tuple([z.string(), z.string()]),
        kind: z.string(),
        attr: z.enum(['water', 'wind', 'earth', 'light']),
        coat: z.nullable(z.string()),
        skill: z.nullable(z.string()),
      }),
    ),
    showed: nonNeg,
    spa: nonNeg,
    favor: z.strictObject({
      day: nonNeg,
      done: z.array(z.string()),
      flights: nonNeg,
      door: z.nullable(z.string()),
    }),
    sky: z.strictObject({
      day: nonNeg,
      got: z.array(z.string()),
      seen: z.array(z.string()),
    }),
  }),
  bank: z.strictObject({
    deposit: nonNeg,
    terms: z.array(
      z.strictObject({
        id: pos,
        productId: z.string(),
        amount: pos,
        dailyRate: z.number().check(z.gte(0), z.lte(0.1)),
        days: pos,
        startDay: pos,
      }),
    ),
    nextTermId: pos,
    loan: z.nullable(
      z.strictObject({
        principal: nonNeg,
        interest: nonNeg,
        startDay: pos,
        dueDay: pos,
        overdue: z.boolean(),
      }),
    ),
    credit: nonNeg,
  }),
  quests: z.strictObject({
    active: z.array(
      z.strictObject({
        id: pos,
        templateId: z.string(),
        clientId: z.string(),
        itemId: z.string(),
        qty: pos,
        reward: nonNeg,
        acceptedDay: pos,
        dueDay: pos,
        minTier: nonNeg,
      }),
    ),
    taken: z.array(z.string()),
    nextId: pos,
  }),
  farm: z.strictObject({
    plantings: z.array(
      z.strictObject({
        id: pos,
        cropId: z.string(),
        sownDay: pos,
        care: z.array(z.number().check(z.gte(0), z.lte(1))),
        find: z.nullable(z.string()),
        strain: nonNeg,
        moss: z.optional(z.literal(true)),
        mate: z.optional(z.string()),
        pollen: z.optional(z.literal(true)),
      }),
    ),
    nextId: pos,
    strains: z.record(z.string(), pos),
    graftMisses: nonNeg,
  }),
  shop: z.strictObject({
    spotId: z.nullable(z.string()),
    slots: z.array(z.nullable(shopSlotSchema)),
    clerk: z.boolean(),
  }),
  workers: z.strictObject({
    crew: z.array(workerSchema),
    nextId: pos,
    recipes: z.record(z.string(), z.string()),
  }),
  works: z.strictObject({
    assets: z.record(z.string(), z.strictObject({ day: pos, resting: z.boolean() })),
    projects: z.record(
      z.string(),
      z.strictObject({
        paid: nonNeg,
        items: z.record(z.string(), nonNeg),
        startedDay: z.nullable(pos),
      }),
    ),
  }),
  happening: z.strictObject({
    id: z.nullable(z.string()),
    gift: nonNeg,
    rank: pos,
    done: z.array(nonNeg),
    recent: z.array(z.string()),
  }),
  neighbors: z.record(
    z.string(),
    z.strictObject({
      step: nonNeg,
      heard: nonNeg,
      day: nonNeg,
      bond: nonNeg,
      told: nonNeg,
      shown: z.array(z.string()),
    }),
  ),
  shelf: z.array(z.strictObject({ itemId: z.string(), quality: nonNeg, age: nonNeg })),
  kitchen: z.strictObject({
    known: z.record(z.string(), int),
    meal: z.nullable(z.strictObject({ day: int, itemId: z.string(), tier: int })),
    second: z.nullable(z.strictObject({ day: int, itemId: z.string(), tier: int })),
    own: z.array(
      z.nullable(
        z.strictObject({
          name: z.string(),
          emoji: z.string(),
          items: z.array(z.string()).check(z.length(3)),
        }),
      ),
    ),
    tasted: z.array(z.string()),
    brews: z.record(z.string(), bodyId),
    body: z.nullable(z.strictObject({ day: int, id: bodyId })),
  }),
  finds: z.record(z.string(), nonNeg),
  self: z.strictObject({
    xp: nonNeg,
    points: z.strictObject({
      might: nonNeg,
      body: nonNeg,
      nimble: nonNeg,
      craft: nonNeg,
      eye: nonNeg,
    }),
    auto: z.boolean(),
  }),
  fame: z.strictObject({
    points: z.record(z.string(), nonNeg),
    seen: z.record(z.string(), z.literal(true)),
  }),
  legends: z.strictObject({
    clues: z.record(z.string(), z.array(nonNeg)),
    misses: z.record(z.string(), nonNeg),
    last: z.record(z.string(), pos),
  }),
  fair: z.strictObject({
    day: nonNeg,
    tries: nonNeg,
    at: z.nullable(z.string()),
    won: z.array(z.string()),
    wins: z.record(z.string(), nonNeg),
    own: z.array(z.string()),
    room: z.array(z.nullable(z.string())),
  }),
  inn: z.strictObject({
    bouts: nonNeg,
    at: z.nullable(z.string()),
    wins: z.record(z.string(), nonNeg),
    losses: z.record(z.string(), nonNeg),
  }),
  wanderers: z.strictObject({
    bouts: nonNeg,
    at: z.nullable(z.string()),
    beaten: z.nullable(nonNeg),
    wins: z.record(z.string(), nonNeg),
    losses: z.record(z.string(), nonNeg),
    seen: z.record(z.string(), nonNeg),
  }),
  watch: z.strictObject({
    tries: nonNeg,
    wins: nonNeg,
    won: z.nullable(pos),
    given: z.strictObject({ night: nonNeg, times: nonNeg }),
    at: z.nullable(watchTeam),
    team: watchTeam,
  }),
  exams: z.strictObject({
    tries: nonNeg,
    at: z.nullable(z.string()),
    passed: z.array(z.string()),
    doubled: nonNeg,
  }),
  cards: z.strictObject({
    bouts: nonNeg,
    at: z.nullable(z.string()),
    wins: z.record(z.string(), nonNeg),
    losses: z.record(z.string(), nonNeg),
    deck: z.nullable(z.record(z.string(), nonNeg)),
  }),
  guests: z.strictObject({
    day: nonNeg,
    met: z.array(z.string()),
    notes: z.record(
      z.string(),
      z.strictObject({ met: nonNeg, hits: nonNeg, seen: z.array(nonNeg) }),
    ),
  }),
  tavern: z.strictObject({
    at: nonNeg,
    done: nonNeg,
    notes: z.record(z.string(), z.strictObject({ met: nonNeg, hits: nonNeg })),
  }),
  feud: z.strictObject({
    season: nonNeg,
    at: nonNeg,
    done: nonNeg,
    wins: nonNeg,
    losses: nonNeg,
    won: z.record(z.string(), nonNeg),
    auction: z.strictObject({ at: nonNeg, done: nonNeg, lots: z.array(z.string()), best: nonNeg }),
  }),
  grove: z.strictObject({
    trees: z.array(
      z.nullable(
        z.strictObject({
          kind: z.string(),
          since: nonNeg,
          grown: nonNeg,
          graft: z.nullable(z.strictObject({ kind: z.string(), since: nonNeg })),
        }),
      ),
    ),
    animals: z.array(
      z.strictObject({
        id: nonNeg,
        kind: z.string(),
        name: z.string(),
        love: nonNeg,
        since: nonNeg,
        made: nonNeg,
        stroked: nonNeg,
        fed: nonNeg,
        known: z.boolean(),
      }),
    ),
    nextId: nonNeg,
    hives: z.array(z.strictObject({ flower: z.string(), since: nonNeg })),
  }),
  trade: z.strictObject({
    stalls: z.array(z.nullable(z.string())),
    found: z.array(z.string()),
    stars: nonNeg,
    backed: z.record(z.string(), nonNeg),
    branches: z.record(
      z.string(),
      z.strictObject({
        head: z.nullable(
          z.union([
            z.strictObject({ worker: workerSchema }),
            z.strictObject({ neighbor: z.string() }),
          ]),
        ),
        sold: nonNeg,
      }),
    ),
    runs: z.record(
      z.string(),
      z.strictObject({
        from: z.string(),
        load: z.array(lotSchema),
        held: z.nullable(z.string()),
        saved: z.boolean(),
      }),
    ),
  }),
  affair: z.strictObject({
    id: z.nullable(z.string()),
    step: z.string(),
    day: nonNeg,
    ended: z.record(z.string(), z.string()),
  }),
  note: z.strictObject({
    id: z.nullable(z.string()),
    held: z.boolean(),
    day: nonNeg,
    found: z.array(z.string()),
  }),
  night: z.strictObject({ at: z.nullable(nonNeg), gone: nonNeg, wins: nonNeg }),
  folk: z.strictObject({
    who: z.record(z.string(), z.strictObject({ step: nonNeg, day: pos, put: nonNeg })),
    tree: z.nullable(pos),
    tales: z.record(
      z.string(),
      z.strictObject({ day: pos, won: z.boolean(), n: z.optional(nonNeg) }),
    ),
    pages: z.record(
      z.string(),
      z.strictObject({ day: pos, mine: z.boolean(), seen: z.array(z.string()) }),
    ),
  }),
  together: z.strictObject({
    done: z.record(z.string(), pos),
    soup: nonNeg,
    box: nonNeg,
    carried: nonNeg,
    grown: nonNeg,
    sign: nonNeg,
  }),
  talk: z.strictObject({
    name: z.nullable(z.string()),
    got: z.array(z.string()),
    said: z.record(z.string(), nonNeg),
  }),
  fete: z.strictObject({
    went: z.record(z.string(), nonNeg),
    ate: nonNeg,
    greeted: z.record(z.string(), nonNeg),
  }),
  diary: z.strictObject({
    pages: z.record(
      z.string(),
      z.strictObject({
        day: pos,
        hour: nonNeg,
        weather: z.string(),
        region: z.string(),
        what: z.optional(z.string()),
        wear: z.array(z.nullable(z.string())),
        robe: z.optional(z.literal(true)),
        pets: z.array(
          z.strictObject({ kind: z.string(), form: nonNeg, coat: z.nullable(z.string()) }),
        ),
      }),
    ),
    ready: z.record(z.string(), nonNeg),
  }),
  cases: z.strictObject({ day: nonNeg, done: z.record(z.string(), pos) }),
  ways: z.strictObject({ went: z.record(z.string(), pos) }),
  court: z.strictObject({
    day: nonNeg,
    cases: z.record(z.string(), z.strictObject({ way: nonNeg, right: z.boolean() })),
    rules: z.record(z.string(), z.string()),
    picks: z.record(z.string(), z.strictObject({ to: nonNeg, day: nonNeg })),
  }),
  feast: z.strictObject({ last: nonNeg, came: z.array(z.string()) }),
  sail: z.strictObject({
    found: z.array(z.string()),
    won: z.array(z.string()),
    fog: z.array(nonNeg),
    day: nonNeg,
    cargo: nonNeg,
  }),
  palace: z.strictObject({ day: nonNeg, lit: nonNeg, helped: z.record(z.string(), pos) }),
  sand: z.strictObject({
    day: nonNeg,
    did: z.array(z.string()),
    water: nonNeg,
    dug: nonNeg,
    stars: nonNeg,
    best: nonNeg,
    got: z.array(z.string()),
  }),
  frost: z.strictObject({
    day: nonNeg,
    logs: nonNeg,
    fish: z.record(z.string(), pos),
    sled: nonNeg,
    song: nonNeg,
  }),
  home: z.strictObject({
    wide: nonNeg,
    put: z.record(z.string(), z.tuple([nonNeg, nonNeg])),
  }),
  ring: z.strictObject({
    bouts: nonNeg,
    at: z.nullable(z.strictObject({ who: z.string(), team: z.array(nonNeg) })),
    team: z.array(nonNeg),
    wins: z.record(z.string(), nonNeg),
    losses: z.record(z.string(), nonNeg),
  }),
  lords: z.strictObject({
    tried: z.record(z.string(), pos),
    known: z.record(z.string(), pos),
    best: z.record(z.string(), pos),
    wins: z.record(z.string(), pos),
    at: z.nullable(z.string()),
  }),
  resources: z.record(z.string(), z.number().check(z.nonnegative())),
  today: z.strictObject({
    earned: nonNeg,
    spent: nonNeg,
    jobs: z.record(z.string(), pos),
    fame: z.record(z.string(), nonNeg),
    nightBoat: z.boolean(),
    graft: z.boolean(),
    named: z.boolean(),
  }),
  lastReport: z.nullable(dayReportSchema),
  market: z.record(z.string(), z.record(z.string(), marketCellSchema)),
  jobs: z.strictObject({
    active: z.nullable(
      z.strictObject({
        jobId: z.string(),
        zoneId: z.string(),
        day: int,
        hour: int,
        night: z.optional(z.literal(true)),
        dark: z.optional(z.literal(true)),
        field: z.optional(z.literal(true)),
      }),
    ),
    mastery: z.record(z.string(), finite),
    recent: z.record(
      z.string(),
      z.array(
        z.strictObject({
          items: z.record(z.string(), nonNeg),
          money: nonNeg,
        }),
      ),
    ),
  }),
  pin: z.nullable(
    z.strictObject({ kind: z.enum(['tool', 'plus', 'awake', 'work', 'pet']), id: z.string() }),
  ),
  flags: z.record(z.string(), z.literal(true)),
  stats: z.record(z.string(), finite),
  log: z.array(eventSchema),
});
