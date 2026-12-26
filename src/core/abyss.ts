/**
 * 끝없는 굴 (M8-11a, LOOP §9.1). 무너진 갱의 구멍으로 한 층씩 내려간다.
 *
 * 나들이(fields.out)는 그대로 무너진 갱에 있는 것으로 두고 `out.abyss`에 층과 고른 힘만 적는다.
 * 층의 모양·적·전리품·고를 힘은 시드와 들어간 날, 층에서 늘 똑같이 나오므로 저장하지 않는다.
 */
import type { AbyssConfig, BoonDef, FieldDef, GameData } from '../data';
import type { CombatBase, FoeCard } from '../data/schema';
import { DEN_STATS, type DenStat } from './denStats';
import type { DuelTalents } from './duel';
import { deriveRng } from './rng';
import type { GameState } from './state';

export interface AbyssRun {
  floor: number;
  /** 들어간 날. 야영해도 이 굴의 모습은 바뀌지 않는다 */
  day: number;
  /** 고른 힘(고른 차례대로, 같은 것도 여러 번) */
  boons: string[];
  /** 이정표에서 시작해 더 고를 힘의 수 */
  picks: number;
  /** 이 층에서 이긴 적의 번호 */
  beaten: number[];
  /** 다섯 문 이어 달리기(M8-11b)면 지금까지 맞은 수, 보통 굴이면 null */
  trial: number | null;
}

export type BoonStat = BoonDef['stat'];

export interface AbyssFoe {
  index: number;
  foeId: string;
  at: readonly [number, number];
  hp: number;
  damage: number;
  loot: { itemId: string; qty: number }[];
}

export const ABYSS_BOSS = 'abyss.boss';
/** 한 층의 땅(가운데 아래로 내려와 가운데 위로 나간다) */
const WIDTH = 760;
const HEIGHT = 960;
const START = [WIDTH / 2, HEIGHT - 110] as const;
export const ABYSS_HOLE = [WIDTH / 2, 170] as const;
/** 보스의 돌문 */
const BOSS_AT = [WIDTH / 2, 430] as const;
/** 없는 것(모닥불·동물)을 두는 지도 밖의 자리 */
const NOWHERE: [number, number] = [-2000, -2000];
/** 고른 힘이 이만큼이 될 때까지 눈에 보이는 힘을 하나 끼운다 */
const SHOWN = 5;
/** 섞인 보스의 이름표: `몸&넋` */
const MIX = '&';

export const abyssOf = (state: GameState): AbyssRun | null => state.fields.out?.abyss ?? null;

/** 최종 보스를 하나라도 이겼으면 구멍이 열려 있다 */
export const isAbyssOpen = (state: GameState, data: GameData): boolean =>
  data.fields.fields.some((f) =>
    f.doors.some((d) => d.guard?.rank === 'final' && (state.fields.doors[d.id] ?? 0) > 0),
  );

/** 백 층마다 초최종 보스 '해 먹는 어둠'이 있다 */
export const isLordFloor = ({ lord }: AbyssConfig, floor: number): boolean =>
  floor % lord.every === 0;

/** 해 먹는 어둠을 이긴 횟수 */
export const LORD_STAT = 'abyss.lord';
export const lordBeaten = (state: GameState): boolean => (state.stats[LORD_STAT] ?? 0) > 0;

export const isBossFloor = ({ every }: AbyssConfig, floor: number): boolean => floor % every === 0;

// ── 다섯 문 이어 달리기 (M8-11b) ─────────────────────────────

/** 다섯을 다 이긴 횟수, 그 가운데 가장 적게 맞은 수, 무지개 옷을 입고 있는지 */
export const TRIAL_STAT = { wins: 'trial.wins', best: 'trial.best', robe: 'trial.robe' } as const;
export const trialWins = (state: GameState): number => state.stats[TRIAL_STAT.wins] ?? 0;
export const wearsRobe = (state: GameState): boolean => state.stats[TRIAL_STAT.robe] === 1;

const trialDoor = (data: GameData, foeId: string) =>
  data.fields.fields
    .flatMap((f) => f.doors)
    .find((d) => d.guard?.rank === 'final' && d.guard.foe === foeId)!;

/** 아직 못 이긴 최종 보스들. 비어 있으면 이어 달릴 수 있다 */
export const trialLeft = (state: GameState, data: GameData): string[] =>
  data.abyss.trial.foes.filter((id) => !state.fields.doors[trialDoor(data, id).id]);

/** 다섯을 잇달아 싸우는 데 드는 시간(분). 이만큼 남아 있어야 시작한다 */
export const trialMinutes = ({ abyss }: GameData): number =>
  abyss.floorMin * (abyss.trial.foes.length + 1);

/** 보스 하나만 있는 층인지 */
export const isBossRoom = (data: GameData, run: AbyssRun): boolean =>
  run.trial !== null || isBossFloor(data.abyss, run.floor);

/** 졸개가 쏟아지는 층(M9-101). 열 층마다의 보스와 이어 달리기만 아니면 모두 */
export const isHordeFloor = (data: GameData, run: AbyssRun): boolean => !isBossRoom(data, run);

/** 시작할 수 있는 층: 1층과, 이긴 큰 놈(다섯 층마다) 바로 아래 층마다 */
export function abyssStarts(state: GameState, { abyss: { mark, lord } }: GameData): number[] {
  const best = state.fields.abyss;
  const n = Math.floor(best / mark);
  const marks = Array.from({ length: n }, (_, i) => (i + 1) * mark + 1);
  const gates = Array.from(
    { length: Math.floor((best + 1) / lord.every) },
    (_, i) => (i + 1) * lord.every,
  );
  return [1, ...marks, ...gates].sort((a, b) => a - b);
}

/** 그 층에서 시작하면 고르고 들어가는 힘의 수 */
export const startPicks = ({ abyss }: GameData, floor: number): number =>
  Math.min(
    Math.floor((floor - 1) / abyss.picksPer),
    // 끝까지 겹치면 더 고를 것이 없다
    abyss.boons.reduce((n, b) => n + b.max, 0),
  );

// ── 힘 ─────────────────────────────────────────────────────

/** 고른 힘 가운데 이 능력에 듣는 것의 합 */
export function boonSum(state: GameState, data: GameData, stat: BoonStat): number {
  let n = 0;
  for (const id of abyssOf(state)?.boons ?? []) {
    const boon = data.abyss.boons.find((b) => b.id === id);
    if (boon?.stat === stat) n += boon.per;
  }
  return n;
}

export const boonCount = (run: AbyssRun, id: string): number =>
  run.boons.filter((b) => b === id).length;

const rngOf = (state: GameState, run: AbyssRun, floor: number, what: string) =>
  deriveRng(state.meta.seed, 'field', run.day, floor, `abyss/${what}`);

/** 짝 힘의 두 짝을 다 지녔는지. 홑 힘은 늘 참 */
export const isPaired = (run: AbyssRun, b: BoonDef): boolean =>
  !b.pair || b.pair.every((id) => run.boons.includes(id));

/** 이 힘을 고르면 열리는 짝 힘들(이미 다른 짝을 지닌 것만) */
export const pairsWith = (data: GameData, run: AbyssRun, b: BoonDef): BoonDef[] =>
  run.boons.includes(b.id)
    ? []
    : data.abyss.boons.filter(
        (x) => x.pair?.includes(b.id) && x.pair.some((id) => id !== b.id && run.boons.includes(id)),
      );

/** 이번에 고를 수 있는 힘. 끝까지 겹친 것은 나오지 않고, 열린 짝 힘 하나는 늘 맨 앞이다 */
export function boonOffer(state: GameState, data: GameData): BoonDef[] {
  const run = abyssOf(state);
  if (!run) return [];
  const open = data.abyss.boons.filter((b) => boonCount(run, b.id) < b.max && isPaired(run, b));
  const [first] = open.filter((b) => b.pair);
  const left = open.filter((b) => !b.pair);
  const rng = rngOf(state, run, run.floor, `boon/${run.boons.length}`);
  const rest = Array.from(
    { length: Math.min(data.abyss.choices - (first ? 1 : 0), left.length) },
    () => left.splice(rng.int(0, left.length - 1), 1),
  ).flat();
  // 처음 다섯은 하나라도 무리에서 눈에 보이는 힘이다(M9-101)
  const { show } = data.abyss;
  if (!first && run.boons.length < SHOWN && !rest.some((b) => show.includes(b.id))) {
    const shown = rng.pick(left.filter((b) => show.includes(b.id)));
    if (shown) rest[rest.length - 1] = shown;
  }
  return first ? [first, ...rest] : rest;
}

/** 싸움 재주에 힘을 얹는다 */
export function boonTalents(state: GameState, data: GameData, t: DuelTalents): DuelTalents {
  if (!abyssOf(state)) return t;
  const more = (stat: BoonStat) => boonSum(state, data, stat);
  return {
    ...t,
    cooldown: t.cooldown * (1 - more('cooldown')),
    flame: t.flame + more('flame'),
    arc: t.arc + more('arc'),
    fang: t.fang + more('fang'),
    ward: t.ward + more('ward'),
    dashes: t.dashes + more('dashes'),
    counter: t.counter + more('counter'),
    open: t.open + more('open'),
    dashCut: t.dashCut + more('dashCut'),
    heavyEcho: (t.heavyEcho + more('heavyEcho')) * (1 + more('range')),
    stoneDelay: t.stoneDelay + more('stoneDelay'),
    heavyStop: t.heavyStop + more('heavyStop'),
    endure: t.endure + more('endure'),
    steady: t.steady || more('steady') > 0,
    den: Object.fromEntries(DEN_STATS.map((k) => [k, more(k)])) as Record<DenStat, number>,
  };
}

// ── 층 ─────────────────────────────────────────────────────

export const bandOf = ({ abyss }: GameData, floor: number, trial = false) =>
  trial
    ? { ...(abyss.bands[floor - 1] ?? { ...abyss.bands[0]!, theme: abyss.lord.den.theme }) }
    : isLordFloor(abyss, floor)
      ? { ...abyss.bands[0]!, ...abyss.lord.den }
      : landAt(abyss, Math.floor((floor - 1) / abyss.span));
type LandBand = AbyssConfig['bands'][number];
/** n번째 땅. 다 지나면 둘씩 섞인 땅이 돈다 */
function landAt({ bands, mixes }: AbyssConfig, n: number): LandBand {
  if (n < bands.length) return bands[n]!;
  const { name, of } = mixes[(n - bands.length) % mixes.length]!;
  const [a, b] = of.map((i) => bands[i]!) as [LandBand, LandBand];
  return {
    ...a,
    name,
    traits: [...a.traits, ...b.traits],
    rooms: [...a.rooms, ...b.rooms],
    elites: [...a.elites, ...b.elites],
  };
}

export const floorName = (data: GameData, floor: number): string => bandOf(data, floor).name;

type Kind = keyof AbyssConfig['power'] | 'lord';

/** 그 층의 적이 얼마나 센지(전투 데이터에 곱하는 값) */
export function floorPower(
  { abyss }: GameData,
  floor: number,
  kind: Kind,
): { hp: number; damage: number } {
  const { hp, damage } = kind === 'lord' ? abyss.lord.power : abyss.power[kind];
  const { grow } = abyss;
  return {
    hp: hp * grow.hp ** (floor - 1),
    damage: damage * grow.damage ** (floor - 1),
  };
}

/** 이 층의 보스: 두 최종 보스의 몸과 넋이 섞인다 */
function bossOf(state: GameState, data: GameData, run: AbyssRun): string {
  const { bosses, souls, every } = data.abyss;
  if (isLordFloor(data.abyss, run.floor)) return data.abyss.lord.foe;
  const n = run.floor / every - 1;
  if (bosses[n]) return bosses[n].join(MIX);
  const rng = rngOf(state, run, run.floor, 'boss');
  const pool = Object.keys(souls);
  const body = pool.splice(rng.int(0, pool.length - 1), 1)[0]!;
  return `${body}${MIX}${rng.pick(pool)!}`;
}

/** 이 층의 적 모두(이긴 것도). 보스 층에는 보스뿐이고, 무리 층은 무리 전체가 하나다 */
export function floorFoes(state: GameState, data: GameData): AbyssFoe[] {
  const run = abyssOf(state);
  if (!run) return [];
  const { abyss } = data;
  const { floor } = run;
  // 단단한 등딱지: 맞을 때마다 덜 아프다
  const guard = Math.max(0.3, 1 - boonSum(state, data, 'guard'));
  if (run.trial !== null) {
    const foeId = abyss.trial.foes[floor - 1]!;
    const { hp, damage } = trialDoor(data, foeId).guard!;
    const { power } = abyss.trial;
    return [
      {
        index: 0,
        foeId,
        at: BOSS_AT,
        hp: hp * power.hp,
        damage: damage * power.damage,
        loot: [],
      },
    ];
  }
  const power = (kind: Kind) => {
    const p = floorPower(data, floor, kind);
    return { hp: p.hp, damage: p.damage * guard };
  };
  if (isBossFloor(abyss, floor))
    return [
      {
        index: 0,
        foeId: bossOf(state, data, run),
        at: BOSS_AT,
        ...power(isLordFloor(abyss, floor) ? 'lord' : 'boss'),
        loot: [],
      },
    ];
  const rng = rngOf(state, run, floor, 'foes');
  const band = bandOf(data, floor);
  const spots = [...layoutOf(state, data, run).spots];
  const mul = (1 + (floor - 1) * abyss.loot) * (1 + boonSum(state, data, 'loot'));
  const elite = floor % abyss.mark === 0;
  const all = Array.from({ length: rng.int(...abyss.count) }, (_, index): AbyssFoe => {
    const at = spots.splice(rng.int(0, spots.length - 1), 1)[0]!;
    const id = rng.pick(band.rooms)!;
    const room = data.jobs.explore.sites.flatMap((s) => s.rooms).find((r) => r.id === id);
    if (room?.kind !== 'fight') throw new Error(`싸움터가 아닙니다: ${id}`);
    const loot = room.loot
      .filter((l) => l.chance === undefined || rng.chance(l.chance))
      .map((l) => ({ itemId: l.item, qty: Math.round(rng.int(...l.qty) * mul) }))
      .filter((l) => l.qty > 0);
    if (elite && index === 0)
      return { index, foeId: rng.pick(band.elites)!, at, ...power('elite'), loot };
    return { index, foeId: room.foe, at, ...power('foe'), loot };
  });
  // 무리는 한 번의 싸움이다. 떨어뜨리는 것은 예전 서넛의 몫을 모은 것
  const sum = new Map<string, number>();
  for (const l of all.flatMap((f) => f.loot)) sum.set(l.itemId, (sum.get(l.itemId) ?? 0) + l.qty);
  return [{ ...all[0]!, loot: [...sum].map(([itemId, qty]) => ({ itemId, qty })) }];
}

/** 이 층의 적을 모두 이겨 다음 계단이 열렸는지 */
export const isFloorClear = (state: GameState, data: GameData): boolean =>
  floorFoes(state, data).every((f) => abyssOf(state)!.beaten.includes(f.index));

/** 보스를 이기면 받는 정수 */
export const floorEssence = ({ abyss }: GameData, floor: number) =>
  abyss.essence.find((e) => e.upTo === null || floor <= e.upTo)!;

/** 한 층을 비우면 얻는 경험치 */
export const floorXp = (floor: number): number => 10 + Math.floor(floor / 5);

const layoutOf = (state: GameState, data: GameData, run: AbyssRun) =>
  isBossRoom(data, run)
    ? { blocks: [], spots: [] }
    : rngOf(state, run, run.floor, 'layout').pick(data.abyss.layouts)!;

/** 이 층의 땅. 필드와 같은 꼴이라 필드 장면이 그대로 그린다 */
export function abyssField(state: GameState, data: GameData): FieldDef | null {
  const run = abyssOf(state);
  if (!run) return null;
  const { abyss } = data;
  const base = data.fieldById[abyss.at]!;
  const band = bandOf(data, run.floor, run.trial !== null);
  const { blocks, spots } = layoutOf(state, data, run);
  const hill = (x: number, y: number, w: number, h: number) => ({
    kind: 'hill' as const,
    x,
    y,
    w,
    h,
  });
  const rng = rngOf(state, run, run.floor, 'props');
  const props: FieldDef['props'] = [];
  const keep = [START, ABYSS_HOLE, ...spots, BOSS_AT];
  // 벽 쪽에 많이, 안쪽에는 드문드문. 한가운데 길은 비워 둔다
  for (let i = 0; i < 44; i++) {
    const x = rng.chance(0.4)
      ? rng.int(180, WIDTH - 180)
      : rng.chance(0.5)
        ? rng.int(66, 150)
        : rng.int(WIDTH - 150, WIDTH - 66);
    const y = rng.int(140, HEIGHT - 60);
    const free =
      Math.abs(x - WIDTH / 2) > 54 &&
      keep.every(([kx, ky]) => Math.hypot(kx - x, ky - y) > 74) &&
      props.every((p) => Math.hypot(p.x - x, p.y - y) > 34) &&
      blocks.every(
        ([bx, by, w, h]) => x < bx - 16 || x > bx + w + 16 || y < by - 8 || y > by + h + 26,
      );
    if (free) props.push({ kind: rng.pick(band.props)!, x, y });
  }
  return {
    ...base,
    name: run.trial === null ? `${run.floor}층 ${band.name}` : abyss.trial.name,
    emoji: abyss.emoji,
    theme: band.theme,
    high: undefined,
    width: WIDTH,
    height: HEIGHT,
    spawn: [...START],
    areas: [
      hill(0, 0, WIDTH, 110),
      hill(0, 0, 46, HEIGHT),
      hill(WIDTH - 46, 0, 46, HEIGHT),
      hill(0, HEIGHT - 34, WIDTH, 34),
      ...blocks.map((b) => hill(...b)),
    ],
    props: props.sort((a, b) => a.y - b.y),
    exits: [],
    fire: NOWHERE,
    meets: { forks: [], at: NOWHERE },
    road: undefined,
    secrets: [],
    work: undefined,
    doors: [],
  };
}

// ── 섞인 보스 ──────────────────────────────────────────────

/** 섞인 보스의 이름표. 버릇 안내는 data/foeTips.ts */
export function mixedCard(data: GameData, id: string): FoeCard | null {
  const [body, soul] = id.split(MIX).map((x) => data.enemyById[x]);
  if (!body || !soul) return null;
  const { tint = '#c9bfe6' } = soul;
  return {
    ...body,
    id,
    name: `${data.abyss.souls[soul.id]!} ${body.name}`,
    tint,
  };
}

/** 이 층에서 쓰는 적의 이름표들 */
export function abyssCombat(state: GameState, data: GameData): CombatBase {
  const extra = floorFoes(state, data).flatMap((f) => mixedCard(data, f.foeId) ?? []);
  if (extra.length === 0) return data.combat;
  return { ...data.combat, enemies: [...data.combat.enemies, ...extra] };
}
