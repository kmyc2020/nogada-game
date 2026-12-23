/** 밭: 칸마다 무엇이 자라는지 그림으로 보고, 심고 돌보고 거둔다 */
import { useState } from 'preact/hooks';
import {
  careAverage,
  careToday,
  farmPlots,
  canGrow,
  qualityFor,
  ripeDay,
  seedBlock,
  sowCost,
  strainOf,
  witherDay,
} from '../../core/farm';
import { hasTrick } from '../../core/fame';
import { isUnlocked } from '../../core/progression';
import { hoursLeft } from '../../core/selectors';
import { useGameContext } from '../../store/useGame';
import { formatKoreanNumber, formatMoney } from '../format';
import { text } from '../text.ko';
import { useJobs } from '../village/jobs';
import {
  Amount,
  Detail,
  Help,
  FindOdds,
  itemEmoji,
  lotGrade,
  lotName,
  Meter,
  Tabs,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';

const t = text.farm;
const tf = text.village.farm;

export function FarmWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const jobs = useJobs();
  const [tab, setTab] = useState<'field' | 'sow'>('field');
  const [cropId, setCropId] = useState<string | null>(null);
  const [plots, setPlots] = useState(1);
  const [plot, setPlot] = useState(0);
  const day = state.clock.day;
  const left = hoursLeft(state, data);
  const total = farmPlots(state, data);
  // 먼저 거둘 것부터 앞 칸에 보인다
  const planted = [...state.farm.plantings].sort((a, b) => ripeDay(data, a) - ripeDay(data, b));
  const free = Math.max(0, total - planted.length);
  const ripe = planted.filter((p) => ripeDay(data, p) <= day).length;
  const care = data.jobs.farmcare;
  const field = isUnlocked(state, data, care.unlock)
    ? care.fields.find(
        (f) => f.region === state.player.regionId && isUnlocked(state, data, f.unlock),
      )
    : undefined;
  const cared = careToday(state, data, day);
  const crops = data.farm.crops.filter((c) => !c.deprecated);
  const chosen =
    crops.find((c) => c.id === cropId && canGrow(state, data, c)) ??
    crops.find((c) => canGrow(state, data, c));
  const n = Math.max(1, Math.min(plots, free));
  const cost = chosen ? sowCost(state, data, chosen, n) : 0;
  const itemOf = (id: string) => data.cropById[id]?.item ?? '';
  const nameOf = (id: string) => data.itemById[itemOf(id)]?.name ?? id;

  const sow = () => {
    if (!chosen) return;
    if (rejected(game.dispatch({ type: 'farm/sow', cropId: chosen.id, plots: n }))) return;
    say(t.sown(`${itemEmoji(data, chosen.item)} ${nameOf(chosen.id)}`, n));
    setTab('field');
  };
  const harvest = () => {
    const events = game.dispatch({ type: 'farm/harvest' });
    if (rejected(events)) return;
    const done = events.find((e) => e.type === 'farm/harvested');
    if (done?.type !== 'farm/harvested') return;
    const helper = done.help && data.petById[done.help[0]!.petId];
    say(
      t.harvested(
        done.items
          .map((i) => `${itemEmoji(data, i.itemId)}${lotName(data, i)} ${i.qty}개`)
          .join(', '),
      ) +
        (helper ? ` ${text.village.pets.reaped(helper.emoji, helper.name)}` : '') +
        (done.finds ? ` ${tf.found(done.finds.length)}` : '') +
        (done.faded ? ` ${tf.faded(done.faded)}` : ''),
    );
  };
  const picked = planted[plot];
  const canSeed = hasTrick(state, data, care.id);
  const block = picked && canSeed ? seedBlock(state, data, picked) : null;
  const seed = () => {
    if (!picked) return;
    if (rejected(game.dispatch({ type: 'farm/seed', plantingId: picked.id }))) return;
    say(tf.seeded(nameOf(picked.cropId), picked.strain + 1));
    setPlot(0);
  };

  return (
    <div class="stack" data-testid="farm">
      <Tabs
        tabs={[
          { id: 'field', emoji: '🌾', label: tf.tabs.field, badge: ripe },
          { id: 'sow', emoji: '🌱', label: tf.tabs.sow },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'field' && (
        <>
          <p class="visually-hidden" data-testid="farm-plots">
            {t.plots(planted.length, total)}
          </p>
          <Tiles testId="farm-plantings" label={t.planted}>
            {planted.map((p, i) => {
              const inDays = ripeDay(data, p) - day;
              const grown = (day - p.sownDay) / Math.max(1, ripeDay(data, p) - p.sownDay);
              return (
                <Tile
                  key={i}
                  grade={p.find ? lotGrade(data, { itemId: p.find }) : null}
                  badge={p.find ? '✨' : undefined}
                  emoji={
                    inDays <= 0 ? itemEmoji(data, itemOf(p.cropId)) : grown < 0.5 ? '🌱' : '🌿'
                  }
                  name={nameOf(p.cropId)}
                  sub={inDays <= 0 ? tf.ripe : tf.days(inDays)}
                  tone={inDays <= 0 ? 'up' : 'muted'}
                  selected={plot === i}
                  onPick={() => setPlot(i)}
                  testId={`plot-${i}`}
                />
              );
            })}
            {Array.from({ length: free }, (_, i) => (
              <Tile
                key={`free-${i}`}
                emoji="🟫"
                name={tf.empty}
                sub="+ 🌱"
                tone="muted"
                onPick={() => setTab('sow')}
                testId="plot-free"
              />
            ))}
          </Tiles>
          {picked && (
            <p class="muted center">
              {nameOf(picked.cropId)} ·{' '}
              {ripeDay(data, picked) <= day
                ? t.ripe(witherDay(data, picked) - day)
                : t.growing(ripeDay(data, picked) - day)}{' '}
              ·{' '}
              <span data-testid="farm-care-avg">
                {t.careAverage(
                  Math.round(careAverage(data, picked) * 100),
                  data.market.quality[qualityFor(data, careAverage(data, picked))]?.name ?? '',
                )}
              </span>
            </p>
          )}
          {picked?.find && (
            <p class="notice" data-testid="farm-sprout">
              ✨{' '}
              {tf.sprout(
                `${itemEmoji(data, picked.find)} ${data.itemById[picked.find]!.name}`,
                Math.round(data.rarity.farm.minCare * 100),
              )}
            </p>
          )}
          {picked && canSeed && ripeDay(data, picked) <= day && (
            <div class="stack stack--tight center">
              <button
                type="button"
                class="button"
                disabled={jobs.busy || block !== null}
                onClick={seed}
                data-testid="farm-seed"
              >
                📜{' '}
                {tf.seed(nameOf(picked.cropId), Math.min(picked.strain + 1, data.farm.seeds.max))}
              </button>
              <span class="muted small" data-testid="farm-seed-note">
                {block ? text.reject[block] : tf.seedHelp}
              </span>
            </div>
          )}
          {ripe > 0 && (
            <button
              type="button"
              class="button button--primary button--go"
              disabled={jobs.busy || left < data.farm.harvestHours}
              onClick={harvest}
              data-testid="farm-harvest"
            >
              🧺 {t.harvest(data.farm.harvestHours)}
            </button>
          )}
          {cared !== null && field && (
            <div class="stack stack--tight" data-testid="farm-care">
              <div class="start-bar">
                <button
                  type="button"
                  class="button button--primary button--go"
                  disabled={jobs.busy || left < care.round.hours}
                  onClick={() => jobs.start(care.id, field.id)}
                  data-testid="farmcare-start"
                >
                  💧 {t.careStart(care.round.hours)}
                </button>
                <button
                  type="button"
                  class="button button--round"
                  onClick={() => jobs.openGuide(care.id)}
                  aria-label={t.careGuide}
                  data-testid="farmcare-guide"
                >
                  ?
                </button>
              </div>
              <Meter value={cared} max={1} label={t.careTitle} tone="good" />
              <p class="muted small center" data-testid="farm-care-today">
                {cared > 0 ? t.caredToday(Math.round(cared * 100)) : t.notCaredToday}
              </p>
            </div>
          )}
          <Help>
            <p>{t.help}</p>
            <p>{t.careHelp}</p>
          </Help>
        </>
      )}
      {tab === 'sow' && (
        <>
          <Tiles label={t.crop}>
            {crops.map((c) => {
              const ok = canGrow(state, data, c);
              const seasons = c.seasons
                .map((id) => data.game.calendar.seasons.find((x) => x.id === id)?.name ?? id)
                .join('·');
              return (
                <Tile
                  key={c.id}
                  emoji={itemEmoji(data, c.item)}
                  grade={lotGrade(data, { itemId: c.item })}
                  name={nameOf(c.id)}
                  badge={strainOf(state, c.id) > 0 ? `🌱${strainOf(state, c.id)}` : undefined}
                  sub={`${tf.days(c.growthDays)} · ${formatKoreanNumber(c.seedPrice)}`}
                  tone="muted"
                  locked={ok ? null : t.outOfSeason(seasons)}
                  disabled={!ok}
                  selected={chosen?.id === c.id}
                  onPick={() => setCropId(c.id)}
                  testId={`crop-${c.id}`}
                />
              );
            })}
          </Tiles>
          {free === 0 && <p class="notice">{t.noFree}</p>}
          {chosen && free > 0 && (
            <Detail
              emoji={itemEmoji(data, chosen.item)}
              grade={lotGrade(data, { itemId: chosen.item })}
              title={nameOf(chosen.id)}
              still
            >
              <p>{chosen.desc}</p>
              {strainOf(state, chosen.id) > 0 && (
                <p class="up" data-testid="farm-strain">
                  🌱{' '}
                  {tf.strain(
                    strainOf(state, chosen.id),
                    Math.round(strainOf(state, chosen.id) * data.farm.seeds.yieldPer * 100),
                  )}
                </p>
              )}
              <FindOdds
                state={state}
                data={data}
                jobId={data.jobs.farmcare.id}
                share={data.rarity.farm.plotShare}
              />
              <p class="muted small">
                {t.cropInfo(
                  chosen.growthDays,
                  formatMoney(chosen.seedPrice),
                  chosen.yield[0],
                  chosen.yield[1],
                )}
              </p>
              <Amount
                value={n}
                max={free}
                onChange={setPlots}
                label={t.plotsLabel}
                testId="farm-sow-plots"
                allLabel={text.market.all}
              />
              <button
                type="button"
                class="button button--primary button--go"
                disabled={jobs.busy || state.player.money < cost || left < data.farm.sowHours}
                onClick={sow}
                data-testid="farm-sow"
              >
                🌱 {t.sow(data.farm.sowHours)}
              </button>
              <p class="muted small center" data-testid="farm-cost">
                {t.cost(
                  formatMoney(cost),
                  formatMoney(chosen.seedPrice * n),
                  formatMoney(cost - chosen.seedPrice * n),
                )}
              </p>
            </Detail>
          )}
        </>
      )}
    </div>
  );
}
