/** 숲으로 나가는 창의 조각들: 차림·가방·동료·싸움 연습 탭 (M5-04) */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { foodHeal, foodStock, tripsToRare } from '../../core/explore';
import { gearPlus } from '../../core/gear';
import { petsOf, petFoods, petLevel, giftsOf, hasPet, petsToMeet } from '../../core/pets';
import { statValue } from '../../core/progression';
import { gearInUse, isBroken, shakyGear } from '../../core/repair';
import { itemCount } from '../../core/selectors';
import type { GameState } from '../../core/state';
import { RECORD, STAT } from '../../core/statIds';
import type { Condition, ExploreSite, GameData, PetDef } from '../../data';
import type { ExplorePack } from '../../store/settings';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { autoPack } from '../village/jobs';
import {
  Chip,
  conditionText,
  itemEmoji,
  likeEmojis,
  Meter,
  Tabs,
  Tile,
  Tiles,
} from '../village/kit';
import { PracticeTab } from './arena';
import { plusName } from './smith';

const tr = text.village.trail;

/** 떠나기와 싸움 연습 */
export function TrailTabs(props: { data: GameData; label: string; children: ComponentChildren }) {
  const [tab, setTab] = useState<'trip' | 'practice'>('trip');
  return (
    <>
      <Tabs
        tabs={[
          { id: 'trip', emoji: '🧭', label: props.label },
          { id: 'practice', emoji: '⚔️', label: tr.tabs.practice },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'practice' ? <PracticeTab data={props.data} /> : props.children}
    </>
  );
}

/** 동물을 만나는 자리: 필드 이름 */
export const meetSpot = (data: GameData, { meet }: PetDef): string =>
  (meet && data.fieldsBySite[meet.site]?.find((f) => f.meets.forks.includes(meet.fork))?.name) ??
  '';

/** 번 돈 조건이 얼마인지(없으면 null) */
const earnedNeed = (c: Condition): number | null => {
  if ('all' in c) return c.all.map(earnedNeed).find((v) => v !== null) ?? null;
  return 'record' in c && c.record === RECORD.earned ? c.min : null;
};

export function Closed({
  state,
  data,
  unlock,
}: {
  state: GameState;
  data: GameData;
  unlock: Condition;
}) {
  const need = earnedNeed(unlock);
  const earned = Math.floor(state.stats[RECORD.earned] ?? 0);
  return (
    <div class="locked" data-testid="trail-locked">
      <span class="locked__icon" aria-hidden="true">
        🔒
      </span>
      <strong>{text.village.locked}</strong>
      <span>{conditionText(data, unlock)}</span>
      {need !== null && (
        <>
          <Meter value={earned} max={need} label={tr.earned} tone="good" />
          <span class="muted small">
            {tr.earned} {formatMoney(Math.min(earned, need))} / {formatMoney(need)}
          </span>
        </>
      )}
    </div>
  );
}

/** 지금 차림: 무기·갑옷·힘과 희귀 재료 */
export function GearChips({
  state,
  data,
  site,
}: {
  state: GameState;
  data: GameData;
  site: ExploreSite;
}) {
  const weapon = gearInUse(state, data, data.jobs.explore.toolSlot);
  const armor = gearInUse(state, data, 'slot.armor');
  const rare = data.itemById[site.rare]!;
  return (
    <div class="chips chips--center">
      <Chip testId="trail-weapon">
        {weapon
          ? `${weapon.emoji} ${plusName(weapon, gearPlus(state, weapon.id))}`
          : `🗡️ ${tr.none}`}
      </Chip>
      <Chip testId="trail-armor">
        {armor ? `${armor.emoji} ${plusName(armor, gearPlus(state, armor.id))}` : `🦺 ${tr.none}`}
      </Chip>
      <Chip tone="good">❤️ {Math.round(statValue(state, data, STAT.combatHp))}</Chip>
      <Chip tone="good">💪 {Math.round(statValue(state, data, STAT.combatAttack) * 10) / 10}</Chip>
      <Chip testId="trail-rare">
        {rare.emoji} {rare.name} · {tr.rareIn(tripsToRare(state, data, site))}
      </Chip>
    </div>
  );
}

/** 많이 닳거나 망가진 장비를 알려 준다(M8-09a) */
export function WornNotice({ state, data }: { state: GameState; data: GameData }) {
  const worn = shakyGear(state, data);
  if (worn.length === 0) return null;
  const names = (broken: boolean) =>
    worn
      .filter((x) => isBroken(state, x.id) === broken)
      .map((x) => `${x.emoji} ${x.name}`)
      .join(', ');
  const tw = text.village.smith.repair;
  return (
    <p class="notice notice--warn" data-testid="gear-worn">
      {names(true) && <>💔 {tw.gateBroken(names(true))} </>}
      {names(false) && <>⚠️ {tw.gate(names(false))}</>}
    </p>
  );
}

/** 가방 채우기: 먹을 것과 화약 */
export function PackPicker({
  state,
  data,
  pack,
  onChange,
}: {
  state: GameState;
  data: GameData;
  pack: ExplorePack;
  onChange(pack: ExplorePack): void;
}) {
  const { packFood, packBombs, bombItem } = data.jobs.explore.params;
  const stock = foodStock(state, data);
  const bombStock = itemCount(state, bombItem);
  const packed = (id: string) => pack.foods.filter((f) => f === id).length;
  const add = (id: string) => onChange({ ...pack, foods: [...pack.foods, id] });
  const drop = (i: number) => onChange({ ...pack, foods: pack.foods.filter((_, n) => n !== i) });
  return (
    <>
      <h3 class="section-title">
        🎒 {tr.pack} {pack.foods.length}/{packFood}
      </h3>
      <div class="pack" data-testid="trail-pack">
        {Array.from({ length: packFood }, (_, i) => {
          const id = pack.foods[i];
          return (
            <button
              key={i}
              type="button"
              class={`pack__slot${id ? ' is-on' : ''}`}
              disabled={!id}
              onClick={() => drop(i)}
              aria-label={id ? tr.takeOut(data.itemById[id]!.name) : tr.empty}
              data-testid={`pack-${i}`}
            >
              {id ? itemEmoji(data, id) : ''}
              {id && <small>+{foodHeal(data, id)}</small>}
            </button>
          );
        })}
        {(bombStock > 0 || pack.bombs > 0) && (
          <button
            type="button"
            class={`pack__slot pack__slot--bomb${pack.bombs > 0 ? ' is-on' : ''}`}
            onClick={() =>
              onChange({
                ...pack,
                bombs: pack.bombs >= Math.min(packBombs, bombStock) ? 0 : pack.bombs + 1,
              })
            }
            aria-label={tr.bombs(pack.bombs)}
            data-testid="pack-bomb"
          >
            {itemEmoji(data, bombItem)}
            <small>
              {pack.bombs}/{Math.min(packBombs, bombStock)}
            </small>
          </button>
        )}
      </div>
      {stock.length > 0 ? (
        <Tiles label={tr.pack} testId="trail-foods">
          {stock.map((f) => (
            <Tile
              key={f.itemId}
              emoji={itemEmoji(data, f.itemId)}
              name={data.itemById[f.itemId]!.name}
              count={f.qty - packed(f.itemId)}
              sub={`❤️ +${f.heal}`}
              tone="up"
              disabled={pack.foods.length >= packFood || packed(f.itemId) >= f.qty}
              onPick={() => add(f.itemId)}
              testId={`food-${f.itemId}`}
            />
          ))}
        </Tiles>
      ) : (
        <p class="muted small center" data-testid="trail-nofood">
          {tr.noFood}
        </p>
      )}
      {pack.foods.length < packFood && stock.some((f) => packed(f.itemId) < f.qty) && (
        <button
          type="button"
          class="button"
          onClick={() => onChange({ ...autoPack(state, data), start: pack.start })}
          data-testid="trail-autopack"
        >
          {tr.auto}
        </button>
      )}
    </>
  );
}

/** 함께 갈 동료 고르기와, 이 길에서 만날 수 있는 동물 */
export function Friends({
  state,
  data,
  site,
}: {
  state: GameState;
  data: GameData;
  site: ExploreSite;
}) {
  const { game } = useGameContext();
  const mine = petsOf(state, data);
  const meets = (data.fieldsBySite[site.id] ?? []).flatMap((f) =>
    petsToMeet(state, data, site.id, f.meets.forks),
  );
  // 누르면 맨 앞에 서고, 맨 앞을 다시 누르면 마당에서 쉰다
  const lead = state.pets.with[0] ?? null;
  const goes = (no: number | null) => (no === null ? lead === null : state.pets.with.includes(no));
  const pick = (no: number | null) =>
    game.dispatch(
      no !== null && no === lead ? { type: 'pet/leave', pet: no } : { type: 'pet/take', pet: no },
    );
  return (
    <>
      {mine.length > 0 && (
        <div class="pet-pick" role="group" aria-label={tr.pet} data-testid="trail-pets">
          {[null, ...mine].map((p) => (
            <button
              key={p?.own.no ?? 'none'}
              type="button"
              class={`button${(p?.own.no ?? null) === lead ? ' button--primary' : ''}`}
              aria-pressed={goes(p?.own.no ?? null)}
              aria-label={p?.def.name ?? tr.noPet}
              disabled={!!state.jobs.active}
              onClick={() => pick(p?.own.no ?? null)}
              data-testid={`take-${p?.def.id ?? 'none'}`}
            >
              {p ? (
                <>
                  <span class="pet-pick__emoji">{p.def.emoji}</span> {petLevel(data, p)}
                </>
              ) : (
                tr.noPet
              )}
            </button>
          ))}
        </div>
      )}
      {meets.length > 0 && (
        <ul class="pet-meets" data-testid="trail-meets">
          {meets.map((p) => {
            const ready = petFoods(state, data, p).length > 0;
            return (
              <li key={p.id} data-ready={ready}>
                <span class="pet-pick__emoji" aria-hidden="true">
                  {giftsOf(state, p.id) > 0 || hasPet(state, p.id) ? p.emoji : '❔'}
                </span>
                <span>
                  <strong>{meetSpot(data, p)}</strong>
                  <br />
                  {likeEmojis(data, p, 3).join('')} {ready ? `✅ ${tr.treatReady}` : tr.treatNone}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
