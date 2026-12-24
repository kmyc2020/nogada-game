/** 수첩의 조합 사전(M8-07f, LOOP §8): 이름·재료·효과로 찾고, 지금 되는 것은 바로 하러 간다 */
import { useMemo, useState } from 'preact/hooks';
import { combos, type Combo } from '../../core/combos';
import { dishEffects, groupOf, secretSkill, secretTitle } from '../../core/cooking';
import { hasGreenhouse } from '../../core/farm';
import { fameTitle } from '../../core/fame';
import { scaleGem } from '../../core/gems';
import { activeDuo, duoPets } from '../../core/petUp';
import type { GameState } from '../../core/state';
import type { Effect, FarmConfig, GameData } from '../../data';
import { readSettings, writeSettings } from '../../store/settings';
import { useGameContext } from '../../store/useGame';
import { matchesText } from '../hangul';
import { open } from '../router';
import { windowText } from '../windowText';
import { Chip, Detail, effectText, Help, itemEmoji, lotGrade, Tile, Tiles } from './kit';
import { putPrefill } from './prefill';

const t = windowText.combos;

/** 거르기에 쓰는 갈래: 능력치 이름의 앞머리로 가른다 */
const FIELDS = {
  fishing: /^fishing|^luck\.fishing/,
  mining: /^mining|^luck\.mining/,
  dive: /^dive|^luck\.dive/,
  farm: /^farm|^luck\.farm/,
  fight: /^combat|^explore|^luck\.explore/,
  trade: /^haggle|^quests|^carry|^cargo|^travel|^shop/,
  work: /^workshop|^luck\.workshop/,
  all: /^clock|^variety|^luck\.(all|\w*mul)|^round|^supply|^walk|^meal/i,
} as const;
type Field = keyof typeof FIELDS;
const KINDS = ['dish', 'gem', 'duo', 'alloy', 'mix'] as const;

export const pairEffects = (pair: FarmConfig['pairs'][number]): string[] => [
  ...(pair.yield ? [t.pair.yield(Math.round(pair.yield * 100))] : []),
  ...(pair.care ? [t.pair.care(Math.round(pair.care * 100))] : []),
  ...(pair.luckMul ? [t.pair.luck(pair.luckMul)] : []),
  ...(pair.days ? [t.pair.days(pair.days)] : []),
];

interface Entry {
  combo: Combo;
  emoji: string;
  name: string;
  /** 들어가는 것 */
  parts: { emoji: string; name: string }[];
  fields: Field[];
  effects: string[];
  ready: boolean;
  /** 찾는 말이 걸리는 글 */
  words: string[];
}

/** 두 작물을 함께 심을 수 있는 철이 있는지. 없으면 온실이 있어야 한다(M8-10a) */
const sharesSeason = (data: GameData, [a, ...rest]: readonly string[]) =>
  data.cropById[a!]!.seasons.some((s) =>
    rest.every((id) => data.cropById[id]!.seasons.includes(s)),
  );

/** 왜 지금은 할 수 없는지: 요리는 솜씨나 재료, 섞어 심기는 온실이나 밭 */
function whyNot(state: GameState, data: GameData, combo: Combo): string {
  if (combo.kind === 'mix')
    return sharesSeason(data, combo.pair.crops) || hasGreenhouse(state, data)
      ? t.needField
      : t.needHouse;
  if (combo.kind === 'gem') return t.needGems;
  if (combo.kind === 'duo') return activeDuo(state, data) === combo.duo ? t.paired : t.needPets;
  if (combo.kind === 'dish' && combo.secret && !secretSkill(state, data, combo.secret))
    return windowText.kitchen.secret.need(secretTitle(data, combo.secret));
  return t.needMore;
}

const fieldsOf = (stats: readonly string[]) =>
  (Object.keys(FIELDS) as Field[]).filter((f) => stats.some((s) => FIELDS[f].test(s)));

function plainEntry(
  data: GameData,
  combo: Extract<Combo, { ready: boolean }>,
  emoji: string,
  name: string,
  parts: Entry['parts'],
  list: readonly Effect[],
  more: string[],
): Entry {
  const effects = [...new Set(list.map((e) => effectText(e, data)))];
  return {
    combo,
    emoji,
    name,
    parts,
    fields: fieldsOf(list.map((e) => e.stat)),
    effects,
    ready: combo.ready,
    words: [name, ...parts.map((p) => p.name), ...effects, ...more],
  };
}

function entryOf(state: GameState, data: GameData, combo: Combo): Entry {
  if (combo.kind === 'mix') {
    const crops = combo.pair.crops.map((id) => data.itemById[data.cropById[id]!.item]!);
    const effects = pairEffects(combo.pair);
    const name = crops.map((c) => c.name).join(' + ');
    return {
      combo,
      emoji: crops.map((c) => c.emoji).join(''),
      name,
      parts: crops,
      fields: ['farm'],
      effects,
      ready: combo.ready,
      words: [name, t.mix, ...effects],
    };
  }
  if (combo.kind === 'gem') {
    const { natures } = data.gear.gems;
    const parts = combo.pair.natures.map((id) => natures.find((n) => n.id === id)!);
    // 거꾸로 찾기: 보석 이름을 쳐도 그 성질의 짝이 나온다
    const gems = parts.flatMap((n) => n.items.map((id) => data.itemById[id]!.name));
    const effects = combo.pair[combo.use].map((e) => scaleGem(e, 1));
    return plainEntry(
      data,
      combo,
      '💎',
      `${combo.pair.name} · ${t.gemUse[combo.use]}`,
      parts,
      effects,
      [t.kinds.gem, ...gems],
    );
  }
  if (combo.kind === 'alloy') {
    const { alloy } = combo;
    const parts = alloy.items.map((x) => {
      const { emoji, name } = data.itemById[x.item]!;
      return { emoji, name: `${name} ${x.qty}` };
    });
    const effects = [...alloy.weapon, ...alloy.armor];
    return plainEntry(data, combo, alloy.emoji, alloy.name, parts, effects, [t.kinds.alloy]);
  }
  if (combo.kind === 'duo') {
    const { duo } = combo;
    const parts = duo.pets.map((id) => data.petById[id]!);
    const emoji = parts.map((x) => x.emoji).join('');
    return plainEntry(data, combo, emoji, duo.name, parts, duo.effects, [t.kinds.duo]);
  }
  const { groups, tiers } = data.cooking;
  const item = data.itemById[combo.id]!;
  const { secret } = combo;
  const parts = secret
    ? secret.items.map((id) => data.itemById[id]!)
    : Object.entries(combo.dish.needs).flatMap(([id, n]) =>
        Array.from({ length: n }, () => groups.find((g) => g.id === id)!),
      );
  const top = dishEffects(combo.dish, secret?.tier ?? tiers.length - 1);
  // 거꾸로 찾기: 가진 물건 이름을 쳐도 그 종류가 들어가는 음식이 나온다
  const mine = state.inventory
    .filter((l) => parts.some((g) => g.id === groupOf(data, l.itemId)?.id))
    .map((l) => data.itemById[l.itemId]!.name);
  return {
    combo,
    emoji: item.emoji,
    name: item.name,
    parts,
    fields: fieldsOf(combo.stats),
    effects: top.map((e) => effectText(e, data)),
    ready: combo.picks !== null,
    words: [
      item.name,
      ...parts.map((p) => p.name),
      ...top.map((e) => effectText(e, data)),
      ...mine,
    ],
  };
}

const WINDOWS = { dish: 'kitchen', mix: 'farm', gem: 'smith', alloy: 'smith' } as const;

export function CombosView(p: { state: GameState; data: GameData; query?: string | undefined }) {
  const { state, data } = p;
  const { store, game } = useGameContext();
  const [query, setQuery] = useState(p.query ?? '');
  const [field, setField] = useState<Field | null>(null);
  const [kind, setKind] = useState<Combo['kind'] | null>(null);
  const [only, setOnly] = useState<'ready' | 'star' | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [stars, setStars] = useState<string[]>(() => readSettings(store).comboStars ?? []);
  const all = useMemo(() => combos(state, data).map((c) => entryOf(state, data, c)), [state, data]);
  const known = all.filter((e) => e.combo.known);
  const hidden = all.filter((e) => !e.combo.known && e.combo.kind === 'dish' && !e.combo.secret);
  const shown = known
    .filter(
      (e) =>
        e.words.some((w) => matchesText(w, query)) &&
        (!kind || e.combo.kind === kind) &&
        (!field || e.fields.includes(field)) &&
        (only !== 'ready' || e.ready) &&
        (only !== 'star' || stars.includes(e.combo.id)),
    )
    .sort((a, b) => Number(stars.includes(b.combo.id)) - Number(stars.includes(a.combo.id)));
  const now = known.find((e) => e.combo.id === picked && shown.includes(e));
  const toggleStar = (id: string) => {
    const next = stars.includes(id) ? stars.filter((s) => s !== id) : [...stars, id];
    setStars(next);
    writeSettings(store, { comboStars: next });
  };
  /** 하러 갈 곳. 이 마을에 없으면 undefined. 짝패는 어디서나 부른다 */
  const placeFor = (c: Combo) =>
    data.mapByRegion[state.player.regionId]!.places.find(
      (x) => x.window.type === (c.kind === 'duo' ? 'yard' : WINDOWS[c.kind]),
    );
  const go = ({ combo }: Entry) => {
    if (combo.kind === 'duo') {
      // 맨 앞은 짝패에 먼저 적힌 쪽이 되도록 뒤쪽부터 부른다
      for (const { own } of duoPets(state, data, combo.duo)!.reverse())
        game.dispatch({ type: 'pet/take', pet: own.no });
      return;
    }
    const place = placeFor(combo);
    if (!place) return;
    if (combo.kind === 'dish') putPrefill('pot', combo.picks!);
    else if (combo.kind === 'mix')
      putPrefill('mix', { cropId: combo.pair.crops[0]!, mate: combo.pair.crops[1]! });
    else putPrefill('smith', combo.kind === 'gem' ? 'gems' : 'slot.weapon');
    open({ kind: 'at', placeId: place.id });
  };
  const unknown = (kinds: Combo['kind']) =>
    all.filter(
      (e) =>
        !e.combo.known && e.combo.kind === kinds && (e.combo.kind !== 'dish' || e.combo.secret),
    ).length;
  const farmer = data.fameByJob[data.jobs.farmcare.id]!;
  const smith = data.fameByJob[data.jobs.workshop.id]!;
  const mixLocked = all.some((e) => e.combo.kind === 'mix' && !e.combo.known);
  return (
    <div class="stack" data-testid="combos">
      <input
        type="search"
        class="combo-search"
        value={query}
        placeholder={t.search}
        aria-label={t.search}
        onInput={(e) => setQuery(e.currentTarget.value)}
        data-testid="combo-search"
      />
      <div class="filters" role="group" aria-label={t.filter}>
        {KINDS.map((id) => (
          <button
            key={id}
            type="button"
            class="filter"
            aria-pressed={kind === id}
            onClick={() => setKind(kind === id ? null : id)}
            data-testid={`combo-kind-${id}`}
          >
            {t.kinds[id]}
          </button>
        ))}
      </div>
      <div class="filters" role="group" aria-label={t.filter}>
        {(['ready', 'star'] as const).map((id) => (
          <button
            key={id}
            type="button"
            class="filter"
            aria-pressed={only === id}
            onClick={() => setOnly(only === id ? null : id)}
            data-testid={`combo-only-${id}`}
          >
            {t.only[id]}
          </button>
        ))}
        {(Object.keys(FIELDS) as Field[]).map((id) => (
          <button
            key={id}
            type="button"
            class="filter"
            aria-pressed={field === id}
            onClick={() => setField(field === id ? null : id)}
            data-testid={`combo-field-${id}`}
          >
            {t.fields[id]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p class="empty" data-testid="combo-none">
          {known.length === 0 ? t.noneKnown : t.noneFound}
        </p>
      ) : (
        <Tiles label={t.title} testId="combo-list">
          {shown.map((e) => (
            <Tile
              key={e.combo.id}
              emoji={e.emoji}
              grade={
                e.combo.kind === 'dish' && e.combo.secret
                  ? lotGrade(data, { itemId: e.combo.id, quality: e.combo.secret.tier })
                  : undefined
              }
              name={e.name}
              sub={
                e.combo.kind === 'mix'
                  ? e.effects[0]
                  : e.parts.map((x) => x.emoji).join('') || t.anything
              }
              tone={e.ready ? 'up' : 'muted'}
              badge={stars.includes(e.combo.id) ? '★' : undefined}
              selected={now === e}
              onPick={() => setPicked(e.combo.id)}
              testId={`combo-${e.combo.id}`}
            />
          ))}
        </Tiles>
      )}
      {now && (
        <Detail emoji={now.emoji} title={now.name} testId="combo-panel">
          <p>{now.parts.map((x) => `${x.emoji} ${x.name}`).join(' + ') || t.anything}</p>
          <div class="chips">
            {now.effects.map((e) => (
              <Chip key={e} tone="good">
                {e}
              </Chip>
            ))}
          </div>
          {now.combo.kind === 'dish' && now.combo.picks && (
            <p class="muted small" data-testid="combo-picks">
              {t.with(
                now.combo.picks
                  .map((x) => `${itemEmoji(data, x.itemId)} ${data.itemById[x.itemId]!.name}`)
                  .join(', '),
              )}
            </p>
          )}
          <div class="button-row button-row--big">
            <button
              type="button"
              class="button button--primary"
              disabled={
                !now.ready ||
                (now.combo.kind !== 'duo' && !placeFor(now.combo)) ||
                !!state.jobs.active
              }
              onClick={() => go(now)}
              data-testid="combo-go"
            >
              {t.go[now.combo.kind]}
            </button>
            <button
              type="button"
              class="button"
              aria-pressed={stars.includes(now.combo.id)}
              onClick={() => toggleStar(now.combo.id)}
              data-testid="combo-star"
            >
              {stars.includes(now.combo.id) ? `★ ${t.unstar}` : `☆ ${t.star}`}
            </button>
          </div>
          {!now.ready && (
            <p class="muted small center" data-testid="combo-need">
              {whyNot(state, data, now.combo)}
            </p>
          )}
        </Detail>
      )}
      {hidden.length > 0 && (
        <section class="stack stack--tight" data-testid="combo-hidden">
          <h3 class="section-title">❔ {t.hidden(hidden.length)}</h3>
          <p class="combo-hints">
            {hidden.map((e) => (
              <span key={e.combo.id} class="chip">
                {e.parts[0]?.emoji ?? '❔'}
                {'❔'.repeat(data.cooking.slots - 1)}
              </span>
            ))}
          </p>
        </section>
      )}
      <p class="muted" data-testid="combo-unknown">
        ❔ {t.unknown(unknown('dish'), unknown('gem'), unknown('duo'))}
      </p>
      {unknown('alloy') > 0 && (
        <p class="muted" data-testid="combo-alloy-locked">
          🔒 {t.alloyLocked(data.gear.alloys.list.length, fameTitle(data, smith, 2)!)}
        </p>
      )}
      {mixLocked && (
        <p class="muted" data-testid="combo-mix-locked">
          🔒 {t.mixLocked(data.farm.pairs.length, fameTitle(data, farmer, 2)!)}
        </p>
      )}
      <Help>
        <p>{t.help}</p>
      </Help>
    </div>
  );
}
