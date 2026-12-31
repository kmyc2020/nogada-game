/** 장소 창에서 쓰는 부품: 그림 칸·수량 고르기·탭·도움말. 글 목록 대신 그림을 누르게 한다 */
import { petOfEgg } from '../../core/eggs';
import { isOwnSky } from '../../core/hunts';
import { knewPet, petChances, type PetAttr } from '../../core/pets';
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useRef } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { fameTitle } from '../../core/fame';
import { isUnlocked } from '../../core/progression';
import type { GameState, Lot } from '../../core/state';
import { RECORD } from '../../core/statIds';
import type { Condition, Effect, GameData, PetDef, Place, Rarity } from '../../data';
import { rivalData } from '../../data/rivals';
import { findChance, gradeRank, isEpicOpen, lotRarity } from '../../core/rarity';
import {
  isLegendKnown,
  legendChance,
  legendSight,
  rodNeeded,
  type LegendNews,
} from '../../core/legends';
import { formatMoney, withJosa } from '../format';
import { text } from '../text.ko';

const tv = text.village;

/** 모든 장소 창이 받는 것 */
export interface WindowProps {
  state: GameState;
  data: GameData;
  place: Place;
}

// ── 주인이 하는 말 ──────────────────────────────────────────

export interface Say {
  message: string;
  /** 기쁜 소식(승급) */
  celebrate?: boolean;
  lines?: string[];
}
export interface SayApi {
  say(s: Say | string): void;
  /** 거부된 액션이면 까닭을 말하고 true */
  rejected(events: GameEvent[]): boolean;
}
export const SayContext = createContext<SayApi | null>(null);
export function useSay(): SayApi {
  const v = useContext(SayContext);
  if (!v) throw new Error('SayContext가 없습니다');
  return v;
}

// ── 그림 칸 ────────────────────────────────────────────────

/** 등급 빛깔과 점 수(레어 1 … 초전설 4). 일반이면 없다(M8-07a) */
export interface GradeLook {
  name: string;
  color: string;
  dots: number;
}

export function lotGrade(
  data: GameData,
  lot: { itemId: string; quality?: number },
): GradeLook | null {
  const grade = lotRarity(data, lot.itemId, lot.quality ?? 0);
  return grade ? gradeLook(data, grade) : null;
}
export function gradeLook(data: GameData, grade: Rarity): GradeLook {
  const g = data.rarity.grades.find((x) => x.id === grade)!;
  return { name: g.name, color: g.color, dots: gradeRank(data, grade) };
}

/** 색을 못 가려도 알 수 있게 찍는 점 */
export function GradeDots({ grade }: { grade: GradeLook }) {
  return (
    <span class="grade-dots" style={{ '--grade': grade.color }} role="img" aria-label={grade.name}>
      {Array.from({ length: grade.dots }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}
/** 등급 이름표 */
export function GradeTag({ grade }: { grade: GradeLook }) {
  return (
    <span class="grade-tag" style={{ '--grade': grade.color }}>
      {'●'.repeat(grade.dots)} {grade.name}
    </span>
  );
}

export interface TileProps {
  emoji: string;
  name: string;
  /** 등급이 있으면 테두리 빛깔과 점 */
  grade?: GradeLook | null | undefined;
  /** 오른쪽 위 숫자(가진 수) */
  count?: number | string;
  /** 이름 아래 한 줄(값) */
  sub?: ComponentChildren;
  tone?: 'up' | 'down' | 'muted' | undefined;
  badge?: string | undefined;
  selected?: boolean;
  /** 잠긴 까닭. 있으면 흐리게 보이고 눌러도 고를 수는 있다(까닭을 읽게) */
  locked?: string | null | undefined;
  disabled?: boolean;
  testId?: string;
  onPick(): void;
}

/** 누르는 그림 칸. 고른 상태는 aria-pressed로 알린다 */
export function Tile(p: TileProps) {
  return (
    <button
      type="button"
      class={`tile${p.selected ? ' is-on' : ''}${p.locked ? ' is-locked' : ''}${p.grade ? ' has-grade' : ''}`}
      {...(p.grade && { style: { '--grade': p.grade.color } })}
      aria-pressed={!!p.selected}
      disabled={!!p.disabled}
      onClick={p.onPick}
      data-testid={p.testId}
      {...(p.locked && { 'data-locked': p.locked })}
    >
      {p.badge && <span class="tile__badge">{p.badge}</span>}
      {p.grade && <GradeDots grade={p.grade} />}
      {p.count !== undefined && <span class="tile__count">{p.count}</span>}
      <span class="tile__emoji" aria-hidden="true">
        {p.emoji}
      </span>
      <span class="tile__name">{p.name}</span>
      {p.locked ? (
        <span class="tile__sub">🔒 {p.locked}</span>
      ) : (
        p.sub !== undefined && <span class={`tile__sub ${p.tone ?? ''}`}>{p.sub}</span>
      )}
    </button>
  );
}

export function Tiles(p: { children: ComponentChildren; testId?: string; label?: string }) {
  return (
    <div class="tiles" role="group" data-testid={p.testId} aria-label={p.label}>
      {p.children}
    </div>
  );
}

/** 고른 물건의 자세한 칸: 큰 그림과 단추 */
export function Detail(p: {
  emoji: string;
  title: ComponentChildren;
  grade?: GradeLook | null | undefined;
  testId?: string;
  /** 처음부터 떠 있는 칸이면 열릴 때 그리로 옮기지 않는다 */
  still?: boolean;
  children: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  // 물건을 고르면 자세한 칸과 단추가 화면에 들어오게 한다
  useEffect(() => {
    if (!(first.current && p.still)) ref.current?.scrollIntoView({ block: 'nearest' });
    first.current = false;
  }, [p.title]);
  return (
    <div class="detail" data-testid={p.testId} ref={ref}>
      <div class="detail__head">
        <span class="detail__emoji" aria-hidden="true">
          {p.emoji}
        </span>
        <h3 class="detail__title">{p.title}</h3>
        {p.grade && <GradeTag grade={p.grade} />}
      </div>
      <div class="detail__body">{p.children}</div>
    </div>
  );
}

// ── 수량 ───────────────────────────────────────────────────

/** 막대를 끌거나 +−로 고르는 수량. 숫자를 바로 쳐 넣을 수도 있다 */
export function Amount(p: {
  value: number;
  min?: number;
  max: number;
  onChange(n: number): void;
  label: string;
  testId: string;
  /** '전부' 단추 글 */
  allLabel?: string;
  allTestId?: string;
  /** 큰돈이면 막대 걸음을 크게 */
  wide?: boolean;
}) {
  const min = p.min ?? 1;
  const step = p.wide ? Math.max(1, Math.round((p.max - min) / 50)) : 1;
  const set = (n: number) => p.onChange(Math.floor(n) || 0);
  return (
    <div class="amount">
      <input
        class="amount__range"
        type="range"
        min={min}
        max={Math.max(min, p.max)}
        step={p.wide ? 'any' : 1}
        value={Math.min(p.value, p.max)}
        aria-label={p.label}
        disabled={p.max <= min}
        onInput={(e) => set(Number(e.currentTarget.value))}
      />
      <div class="stepper">
        <button
          type="button"
          class="button button--round"
          aria-label={text.market.less}
          disabled={p.value <= min}
          onClick={() => set(Math.max(min, p.value - step))}
        >
          −
        </button>
        <input
          class={`stepper__input${p.wide ? ' stepper__input--wide' : ''}`}
          type="number"
          inputMode="numeric"
          min={min}
          max={p.max}
          value={p.value}
          aria-label={p.label}
          onInput={(e) => set(Number(e.currentTarget.value))}
          data-testid={p.testId}
        />
        <button
          type="button"
          class="button button--round"
          aria-label={text.market.more}
          disabled={p.value >= p.max}
          onClick={() => set(Math.min(p.max, p.value + step))}
        >
          +
        </button>
        {p.allLabel && (
          <button type="button" class="button" onClick={() => set(p.max)} data-testid={p.allTestId}>
            {p.allLabel}
          </button>
        )}
      </div>
    </div>
  );
}

// ── 탭·도움말·막대 ─────────────────────────────────────────

export function Tabs<const K extends string>(p: {
  tabs: readonly { id: K; emoji: string; label: string; badge?: number }[];
  value: NoInfer<K>;
  onChange(id: NoInfer<K>): void;
}) {
  return (
    <div class="tabs" role="tablist">
      {p.tabs.map((x) => (
        <button
          key={x.id}
          type="button"
          role="tab"
          class="tabs__tab"
          aria-selected={x.id === p.value}
          onClick={() => p.onChange(x.id)}
          data-testid={`tab-${x.id}`}
        >
          <span aria-hidden="true">{x.emoji}</span> {x.label}
          {!!x.badge && <span class="tabs__badge">{x.badge}</span>}
        </button>
      ))}
    </div>
  );
}

/** 긴 설명은 여기에 접어 둔다 */
export function Help({ children, testId }: { children: ComponentChildren; testId?: string }) {
  return (
    <details class="help" data-testid={testId}>
      <summary aria-label={tv.help}>?</summary>
      <div class="help__body stack">{children}</div>
    </details>
  );
}

export function Meter(p: { value: number; max: number; label: string; tone?: 'good' | 'warn' }) {
  const k = p.max > 0 ? Math.max(0, Math.min(1, p.value / p.max)) : 0;
  return (
    <div
      class={`meter${p.tone ? ` meter--${p.tone}` : ''}`}
      role="img"
      aria-label={`${p.label} ${Math.round(k * 100)}%`}
    >
      <span style={{ width: `${k * 100}%` }} />
    </div>
  );
}

export function Chip(p: { children: ComponentChildren; testId?: string; tone?: 'good' | 'warn' }) {
  return (
    <span class={`chip${p.tone ? ` chip--${p.tone}` : ''}`} data-testid={p.testId}>
      {p.children}
    </span>
  );
}

// ── 물건 이름 ──────────────────────────────────────────────

export const lotKeyOf = (l: { itemId: string; age: number; quality: number }) =>
  `${l.itemId}|${l.age}|${l.quality}`;

/** 지금 이 일에서 귀한 것을 만날 확률. 준비를 갖추면 오르는 것이 보인다(M8-07a) */
export function FindOdds(p: {
  state: GameState;
  data: GameData;
  jobId: string;
  extra?: number;
  share?: number;
}) {
  const { state, data, jobId, extra = 0, share = 1 } = p;
  if (!data.rarity.luck[jobId]) return null;
  const grades = isEpicOpen(state, data) ? (['rare', 'epic'] as const) : (['rare'] as const);
  return (
    <p class="find-odds" data-testid="find-odds">
      ✨{' '}
      {grades.map((g) => {
        const look = gradeLook(data, g);
        const pct = Math.round(findChance(state, data, jobId, g, extra) * share * 1000) / 10;
        return (
          <span key={g} class="grade-tag" style={{ '--grade': look.color }} data-grade={g}>
            {'●'.repeat(look.dots)} {look.name} {pct}%
          </span>
        );
      })}
    </p>
  );
}

/** 조건을 다 아는 전설을 지금 여기서 만날 수 있으면 그 확률(M8-07f) */
export function LegendOdds(p: {
  state: GameState;
  data: GameData;
  jobId: string;
  siteId: string;
  bait?: string | null;
}) {
  const { state, data } = p;
  const { day, hour } = state.clock;
  const sight = legendSight(state, data, p.jobId, p.siteId, day, hour, p.bait ?? null);
  if (!sight || !isLegendKnown(state, sight.def)) return null;
  const { site, when, how } = sight.match;
  if (!site || !when) return null;
  const rod = rodNeeded(state, data, sight.def);
  if (rod)
    return (
      <p class="notice" data-testid="legend-odds">
        ⭐ {tv.legend.rod(`${rod.emoji} ${rod.name}`)}
      </p>
    );
  const name = withJosa(data.itemById[sight.def.item]!.name, '을', '를');
  return (
    <p class="notice notice--celebrate" data-testid="legend-odds">
      ⭐{' '}
      {how === false
        ? `${tv.legend.almost(name)} — ${sight.def.exact[2]}`
        : tv.legend.odds(name, Math.round(legendChance(state, data, sight.def) * 100))}
    </p>
  );
}

/** 효과 한 줄: '낚싯줄 힘 +10' */
export const effectText = (e: Effect, data: GameData) => {
  const { name = e.stat, unit } = data.statById[e.stat] ?? {};
  if ('mul' in e) return `${name} ×${e.mul}`;
  if (unit === 'ms') return `${name} +${e.add / 1000}초`;
  // 1보다 작은 더하기는 모두 비율이나 확률이다
  const add =
    Math.abs(e.add) < 1 || unit === '%' ? `${Math.round(e.add * 1000) / 10}%` : `${e.add}`;
  return `${name} ${e.add >= 0 ? '+' : ''}${add}`;
};

/** 품질이 있으면 이름 앞에 별을 붙인다 */
export function lotName(data: GameData, lot: Pick<Lot, 'itemId' | 'quality'>): string {
  const item = data.itemById[lot.itemId];
  // 음식은 품질 자리에 등급을 적는다
  if (data.dishByItem[lot.itemId])
    return `${data.cooking.tiers[lot.quality]?.name ?? ''} ${item?.name ?? ''}`;
  const q = lot.quality > 0 ? ` (${data.market.quality[lot.quality]?.name ?? ''})` : '';
  return `${item?.name ?? lot.itemId}${q}`;
}
export const itemEmoji = (data: GameData, itemId: string) => data.itemById[itemId]?.emoji ?? '📦';

/** 좋아하는 것 그림(겹치는 그림은 한 번만). 분류는 그 분류의 앞쪽 물건으로 보여 준다 */
export function likeEmojis(data: GameData, pet: PetDef, max = 4): string[] {
  const fromCategory = data.items.filter(
    (i) => !i.deprecated && pet.likes.categories.includes(i.category),
  );
  const list = [
    ...pet.likes.items.map((id) => itemEmoji(data, id)),
    ...fromCategory.map((i) => i.emoji),
  ];
  return [...new Set(list)].slice(0, max);
}

/** 같은 물건끼리, 먼저 상하는 것부터 늘어놓는다 */
export function sortLots(data: GameData, lots: readonly Lot[]): Lot[] {
  const order = new Map(data.items.map((x, i) => [x.id, i]));
  return [...lots].sort(
    (a, b) =>
      (order.get(a.itemId) ?? 0) - (order.get(b.itemId) ?? 0) ||
      b.age - a.age ||
      a.quality - b.quality,
  );
}

/** 탐험지 우두머리의 이름 */
export function bossName(d: GameData, siteId: string): string {
  const foe = d.trailById[siteId]?.boss.foe;
  return d.combat.enemies.find((e) => e.id === foe)?.name ?? siteId;
}

/** 기록 이름: 일마다의 판 수와 이웃마다의 부탁은 데이터의 이름으로 짓는다 */
function recordName(d: GameData, record: string): string | undefined {
  const job = Object.values(d.jobs).find((j) => record === `rounds.${j.id}`);
  if (job) return text.town.roundsOf(job.name);
  const friend = d.neighbors.people.find((n) => record === `favors.${n.id}`);
  return friend ? text.town.favorsOf(friend.name) : text.town.records[record];
}

/** 열리는 조건을 읽을 수 있는 말로(등급·능력치·기록). 모르는 조건은 '잠김' */
export function conditionText(d: GameData, unlock: Condition): string {
  const parts: string[] = [];
  const walk = (c: Condition) => {
    if ('all' in c) c.all.forEach(walk);
    else if ('any' in c) parts.push(c.any.map((x) => conditionText(d, x)).join(text.work.lockOr));
    else if ('grade' in c) {
      const grade = d.gradeById[c.grade];
      if (grade) parts.push(text.work.zoneLocked(grade.name));
    } else if ('stat' in c) {
      const stat = d.statById[c.stat];
      if (stat) parts.push(text.work.statLocked(stat.name, c.min, stat.unit ?? ''));
    } else if ('boss' in c) parts.push(text.town.boss(bossName(d, c.boss)));
    else if ('door' in c) parts.push(text.town.boss(foeOfDoor(d, c.door)));
    else if ('project' in c) parts.push(text.town.project(d.projectById[c.project]?.name ?? ''));
    else if ('record' in c) {
      const rival = rivalData.list.find((r) => r.record === c.record);
      if (rival) return void parts.push(text.work.rivalLocked(rival.name, c.min));
      const name = recordName(d, c.record);
      const amount = c.record === RECORD.earned ? formatMoney(c.min) : `${c.min}`;
      if (name) parts.push(text.work.recordLocked(name, amount));
    }
  };
  walk(unlock);
  return parts.length > 0 ? parts.join(text.work.lockJoin) : text.work.locked;
}

/** 조건 가운데 아직 못 채운 것만 읽을 수 있는 말로 */
export const leftText = (state: GameState, d: GameData, unlock: Condition): string =>
  conditionText(
    d,
    'all' in unlock ? { all: unlock.all.filter((c) => !isUnlocked(state, d, c)) } : unlock,
  );

/** 그 문을 지키는 적의 이름 */
export const foeOfDoor = (data: GameData, doorId: string): string => {
  const door = data.fields.fields.flatMap((f) => f.doors).find((d) => d.id === doorId)!;
  return data.enemyById[door.guard!.foe]!.name;
};

/** 큰 사냥 소식: 찾은 흔적과 처음 이겨 배운 버릇(M8-06a) */
function huntLines(data: GameData, events: readonly GameEvent[]): string[] {
  const th = text.field.hunt;
  return events.flatMap((e) => {
    if (e.type === 'hunt/trace') {
      const field = data.fieldById[e.field]!;
      const { name, emoji } = field.doors.find((d) => d.id === e.door)!.guard!.hunt!.trace;
      return [`${emoji} ${th.trace(name, field.name, e.found, e.need)}`];
    }
    if (e.type !== 'field/fought') return [];
    if (e.firstFury)
      return data.gear.engrave.traits
        .filter((x) => x.from?.door === e.door && x.from?.fury)
        .map((x) => `${x.emoji} ${th.trait(x.name)}`);
    if (!e.firstWin) return [];
    const door = data.fields.fields.flatMap((f) => f.doors).find((d) => d.id === e.door);
    const change = door?.guard?.hunt?.change;
    const makes = data.tools.filter((x) => !x.deprecated && x.made?.door === e.door);
    return [
      ...data.gear.souls
        .filter((x) => x.door === e.door)
        .map((x) => `${x.emoji} ${th.soul(x.name)}`),
      ...data.gear.engrave.traits
        .filter((x) => x.from?.door === e.door && !x.from?.fury)
        .map((x) => `${x.emoji} ${th.trait(x.name)}`),
      ...(change ? [`${change.emoji} ${th.change(change.name, change.desc)}`] : []),
      ...(makes.length > 0 ? [`🔨 ${th.legend(makes.map((x) => x.name).join(' · '))}`] : []),
    ];
  });
}

/** 전설 소식: 징조, 어긋난 것, 새로 적은 실마리(M8-07f) */
export function legendLines(
  data: GameData,
  events: readonly GameEvent[],
  omen: LegendNews | undefined,
): string[] {
  const tl = text.village.legend;
  const def = omen && data.legendById[omen.legendId]!;
  return [
    ...(def ? [`✨ ${def.omen} ${omen.missed === null ? tl.closer : def.miss[omen.missed]!}`] : []),
    ...events.flatMap((e) =>
      e.type === 'legend/clue' ? [`📜 ${tl.learned(data.legendById[e.id]!.clues[e.clue]!)}`] : [],
    ),
    ...huntLines(data, events),
  ];
}

/** 이름이 났을 때 알릴 말 */
export function raisedText(data: GameData, e: Extract<GameEvent, { type: 'fame/raised' }>): string {
  const field = data.fameById[e.field]!;
  const trick = field.tricks[e.tier - 1]?.name ?? null;
  return `🎉 ${text.village.plates.raised(fameTitle(data, field, e.tier)!, trick)}`;
}

/** 속성의 이름과 그림(M8-08e) */
export const attrLook = (data: GameData, id: PetAttr) => data.pets.attrs.find((a) => a.id === id)!;

/** 이긴 자리에서 펫이 따라나섰다 */
export function joinedText(data: GameData, e: Extract<GameEvent, { type: 'pet/joined' }>): string {
  const { emoji, name } = data.petById[e.petId]!;
  const attr = attrLook(data, e.attr);
  return `${emoji} ${text.field.joinedAs(`${attr.emoji} ${attr.name}빛 ${name}`, e.follows)}`;
}

/** 최종 보스가 알을 남겼다(M8-06c) */
export const eggText = (data: GameData, itemId: string): string =>
  text.field[petOfEgg(data, itemId)?.soar ? 'dragonEgg' : 'egg'](data.itemById[itemId]!.name);

/** 이 적을 이기면 따라올 수 있는 펫과 지금의 확률 */
export function petOddsText(state: GameState, data: GameData, foeId: string): string | null {
  const door = data.fields.fields
    .flatMap((f) => f.doors)
    .find(
      (x) =>
        x.guard?.foe === foeId ||
        x.guard?.hunt?.sky?.foe === foeId ||
        x.guard?.hunt?.sky?.fury === foeId,
    );
  const ownSky = !!door && isOwnSky(state, data, door);
  const lines = petChances(state, data, foeId, ownSky)
    .filter((x) => x.chance > 0)
    .map(({ def, chance }) => {
      const strange = def.rarity === 'mythic' ? text.field.strangest : text.field.strange;
      const name = knewPet(state, def.id) ? `${def.emoji} ${def.name}` : `❔ ${strange}`;
      return text.field[def.from!.egg ? 'eggOdds' : 'petOdds'](name, Math.round(chance * 100));
    });
  return lines.length > 0 ? lines.join(' · ') : null;
}
