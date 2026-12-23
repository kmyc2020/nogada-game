/** 산길 앞(M5-04): 준비물을 챙겨 탐험을 떠난다. 옆 탭에서는 싸움 연습을 할 수 있다 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { bossTired, foodHeal, foodStock, trailRecord, tripsToRare } from '../../core/explore';
import { gearPlus } from '../../core/gear';
import { friends, petFoods, petLevel, petRecord, petToMeet } from '../../core/pets';
import { isUnlocked, statValue } from '../../core/progression';
import { hoursLeft, itemCount } from '../../core/selectors';
import type { GameState } from '../../core/state';
import { RECORD, STAT } from '../../core/statIds';
import type { Condition, ExploreSite, GameData, PetDef } from '../../data';
import { readSettings, type ExplorePack } from '../../store/settings';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { autoPack, fitPack, useJobs } from '../village/jobs';
import {
  Chip,
  conditionText,
  Help,
  FindOdds,
  itemEmoji,
  likeEmojis,
  Meter,
  Tabs,
  Tile,
  Tiles,
  type WindowProps,
} from '../village/kit';
import { BossTips } from '../field/BossTips';
import { PracticeTab } from './arena';
import { plusName } from './smith';

const tr = text.village.trail;

export function TrailWindow({ state, data, place }: WindowProps) {
  const site = data.trailById[place.window.site!]!;
  const open = isUnlocked(state, data, site.unlock);
  return (
    <TrailTabs data={data} label={tr.tabs.trip}>
      {open ? (
        <Prepare state={state} data={data} site={site} />
      ) : (
        <Closed state={state} data={data} unlock={site.unlock} />
      )}
    </TrailTabs>
  );
}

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

/** 동물을 만나는 자리: 필드가 된 산길은 필드 이름, 아니면 몇 번째 갈림길 */
export const meetSpot = (data: GameData, { meet }: PetDef): string =>
  data.fieldsBySite[meet.site]?.find((f) => f.meets.forks.includes(meet.fork))?.name ??
  tr.meet(meet.fork + 1);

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

function Prepare({ state, data, site }: { state: GameState; data: GameData; site: ExploreSite }) {
  const { store } = useGameContext();
  const jobs = useJobs();
  const config = data.jobs.explore;
  const record = trailRecord(state, site.id);
  const [pack, setPack] = useState(() =>
    fitPack(state, data, readSettings(store).explorePack ?? null, site.id),
  );
  const [deep, setDeep] = useState(false);
  // 산 뒤에 물건이 줄었을 수 있어 볼 때마다 맞춘다
  const now = fitPack(state, data, pack, site.id);
  const start = deep ? Math.min(record.best, site.stages.length) : 0;
  const weapon = data.toolById[state.tools.equipped[config.toolSlot] ?? ''];
  const boss = data.combat.enemies.find((e) => e.id === site.boss.foe)!;
  const tired = bossTired(state, data, site.id);
  const noTime = hoursLeft(state, data) < config.round.hours;
  const block = !weapon ? tr.noWeapon : noTime ? text.work.noTime : null;
  return (
    <div class="stack" data-testid="trail">
      <div class="trail-road" aria-label={tr.road}>
        {site.stages.map((_, i) => (
          <span key={i} class={`trail-road__dot${i < record.best ? ' is-on' : ''}`}>
            {i < record.best ? '👣' : '·'}
          </span>
        ))}
        <span class={`trail-road__boss${record.wins > 0 ? ' is-on' : ''}`} data-testid="trail-boss">
          {boss.emoji}
          <small>{record.wins > 0 ? tr.beaten(record.wins) : boss.name}</small>
        </span>
      </div>
      {record.wins === 0 && (
        <details class="help" data-testid="trail-tips">
          <summary>
            {boss.emoji} {tr.tips(boss.name)}
          </summary>
          <BossTips boss={boss} />
        </details>
      )}
      {tired > 0 && (
        <p class="trail-tired" data-testid="trail-tired">
          {tr.tired(boss.name, tired)}
        </p>
      )}
      <GearChips state={state} data={data} site={site} />
      <Friends state={state} data={data} site={site} />
      <PackPicker state={state} data={data} pack={now} onChange={setPack} />
      {record.best > 0 && (
        <div class="chips chips--center" role="group" aria-label={tr.from}>
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              class={`button${deep === v ? ' button--primary' : ''}`}
              aria-pressed={deep === v}
              onClick={() => setDeep(v)}
              data-testid={v ? 'start-deep' : 'start-first'}
            >
              {v
                ? record.best >= site.stages.length
                  ? tr.fromBoss
                  : tr.fromDeep(record.best + 1)
                : tr.fromStart}
            </button>
          ))}
        </div>
      )}
      {block && (
        <p class="notice notice--warn" data-testid="trail-block">
          {block}
        </p>
      )}
      <FindOdds state={state} data={data} jobId={config.id} />
      <div class="start-bar">
        <button
          type="button"
          class="button button--primary button--go"
          disabled={jobs.busy || !!block}
          onClick={() => jobs.start(config.id, site.id, { pack: { ...now, start } })}
          data-testid="trail-start"
        >
          🧭 {tr.go}
          <small>{text.village.job.hours(config.round.hours)}</small>
        </button>
        <button
          type="button"
          class="button button--round"
          onClick={() => jobs.openGuide(config.id)}
          aria-label={text.work.howTo}
          data-testid={`guide-${config.id}`}
        >
          ?
        </button>
      </div>
      <Help>
        <p>{site.desc}</p>
        {tr.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {record.wins === 0 && <p>👑 {tr.reward(boss.name)}</p>}
      </Help>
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
  const weapon = data.toolById[state.tools.equipped[data.jobs.explore.toolSlot] ?? ''];
  const armor = data.toolById[state.tools.equipped['slot.armor'] ?? ''];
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
  const mine = friends(state, data);
  const meets = site.stages.flatMap((_, i) => petToMeet(state, data, site.id, i) ?? []);
  const take = (petId: string | null) => game.dispatch({ type: 'pet/take', petId });
  return (
    <>
      {mine.length > 0 && (
        <div class="pet-pick" role="group" aria-label={tr.pet} data-testid="trail-pets">
          {[null, ...mine].map((p) => (
            <button
              key={p?.id ?? 'none'}
              type="button"
              class={`button${(p?.id ?? null) === state.pets.with ? ' button--primary' : ''}`}
              aria-pressed={(p?.id ?? null) === state.pets.with}
              aria-label={p?.name ?? tr.noPet}
              disabled={!!state.jobs.active}
              onClick={() => take(p?.id ?? null)}
              data-testid={`take-${p?.id ?? 'none'}`}
            >
              {p ? (
                <>
                  <span class="pet-pick__emoji">{p.emoji}</span> {petLevel(state, data, p)}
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
                  {petRecord(state, p.id).bond > 0 ? p.emoji : '❔'}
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
