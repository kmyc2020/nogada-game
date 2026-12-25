/** 밭: 칸마다 무엇이 자라는지 그림으로 보고, 심고 돌보고 거둔다 */
import { isGreat } from '../../core/rarity';
import { useState } from 'preact/hooks';
import {
  canMix,
  canTakeGraft,
  careAverage,
  careToday,
  farmPlots,
  graftBlock,
  graftChance,
  growDays,
  pairFor,
  canGrow,
  qualityFor,
  ripeDay,
  seedBlock,
  sowCost,
  strainOf,
  witherDay,
} from '../../core/farm';
import { hasTrick } from '../../core/fame';
import { groveGoods, isGroveOpen } from '../../core/grove';
import { harvestLater } from '../../core/legends';
import { isUnlocked } from '../../core/progression';
import { hoursLeft, itemCount } from '../../core/selectors';
import { useGameContext } from '../../store/useGame';
import { formatKoreanNumber, formatMoney } from '../format';
import { lateText } from '../lateText';
import { text } from '../text.ko';
import { windowText } from '../windowText';
import { pairEffects } from '../village/Combos';
import { useJobs } from '../village/jobs';
import { takePrefill } from '../village/prefill';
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
  legendLines,
} from '../village/kit';
import { groveText } from '../groveText';
import { GroveView } from './grove';
import { Supplies } from './tools';
import { townText } from '../townText';

const t = lateText.farm;
const tf = windowText.farm;

export function FarmWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const jobs = useJobs();
  const later = harvestLater(state, data);
  const [asked] = useState(() => takePrefill('mix'));
  const [tab, setTab] = useState<'field' | 'sow' | 'moss' | 'grove'>(() =>
    asked ? 'sow' : (takePrefill('farm') ?? 'field'),
  );
  const [cropId, setCropId] = useState<string | null>(asked?.cropId ?? null);
  const [mateId, setMateId] = useState<string | null>(asked?.mate ?? null);
  const [feed, setFeed] = useState(false);
  /** 접붙일 밑그루(칸 ID). 고르고 나면 가지를 자를 칸을 누른다 */
  const [stock, setStock] = useState<number | null>(null);
  const [plots, setPlots] = useState(asked ? 2 : 1);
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
  const mates =
    chosen && canMix(state, data)
      ? crops.filter((c) => pairFor(data, chosen.id, c.id) && canGrow(state, data, c))
      : [];
  const mate = n >= 2 ? mates.find((c) => c.id === mateId) : undefined;
  const half = mate ? Math.floor(n / 2) : 0;
  const cost = chosen
    ? sowCost(state, data, chosen, n - half) + (mate ? sowCost(state, data, mate, half) : 0)
    : 0;
  const seeds = chosen ? chosen.seedPrice * (n - half) + (mate ? mate.seedPrice * half : 0) : 0;
  const mossItem = data.farm.moss.item;
  const mossHave = itemCount(state, mossItem);
  const moss = feed && mossHave >= n;
  const mossOpen = data.supplies.some((s) => s.at === 'farm' && isUnlocked(state, data, s.unlock));
  const itemOf = (id: string) => data.cropById[id]?.item ?? '';
  const nameOf = (id: string) => data.itemById[itemOf(id)]?.name ?? id;

  const sow = () => {
    if (!chosen) return;
    const events = game.dispatch({
      type: 'farm/sow',
      cropId: chosen.id,
      plots: n,
      ...(mate && { mate: mate.id }),
      ...(moss && { moss }),
    });
    if (rejected(events)) return;
    say(
      mate
        ? tf.sownMix(nameOf(chosen.id), nameOf(mate.id), n)
        : t.sown(`${itemEmoji(data, chosen.item)} ${nameOf(chosen.id)}`, n),
    );
    setTab('field');
  };
  const harvest = () => {
    const events = game.dispatch({ type: 'farm/harvest' });
    if (rejected(events)) return;
    const done = events.find((e) => e.type === 'farm/harvested');
    if (done?.type !== 'farm/harvested') return;
    const helper = done.help && data.petById[done.help[0]!.petId];
    const legend = done.finds?.some((f) => isGreat(f.grade));
    say({
      ...(legend && { celebrate: true }),
      lines: legendLines(data, events, done.omen),
      message:
        t.harvested(
          done.items
            .map((i) => `${itemEmoji(data, i.itemId)}${lotName(data, i)} ${i.qty}개`)
            .join(', '),
        ) +
        (helper ? ` ${text.village.pets.reaped(helper.emoji, helper.name)}` : '') +
        (done.finds ? ` ${tf.found(done.finds.length)}` : '') +
        (done.faded ? ` ${tf.faded(done.faded)}` : ''),
    });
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

  const canGraft =
    picked &&
    canTakeGraft(state, data, picked) &&
    planted.some((p) => graftBlock(state, data, picked, p) === null);
  const graft = (scion: number) => {
    if (stock === null) return;
    const events = game.dispatch({ type: 'farm/graft', stock, scion });
    setStock(null);
    if (rejected(events)) return;
    const done = events.find((e) => e.type === 'farm/grafted');
    if (done?.type !== 'farm/grafted') return;
    const got = done.itemId && data.itemById[done.itemId]!;
    say(got ? { message: tf.grafted(`${got.emoji} ${got.name}`), celebrate: true } : tf.graftFail);
    setPlot(0);
  };
  const base = stock === null ? undefined : planted.find((p) => p.id === stock);
  const pickPlot = (i: number) => {
    const p = planted[i]!;
    if (base && graftBlock(state, data, base, p) === null) graft(p.id);
    else {
      setStock(null);
      setPlot(i);
    }
  };

  return (
    <div class="stack" data-testid="farm">
      <Tabs
        tabs={[
          { id: 'field', emoji: '🌾', label: tf.tabs.field, badge: ripe },
          { id: 'sow', emoji: '🌱', label: tf.tabs.sow },
          ...(mossOpen
            ? [{ id: 'moss' as const, emoji: '🧺', label: tf.tabs.moss, badge: mossHave }]
            : []),
          ...(isGroveOpen(state, data)
            ? [
                {
                  id: 'grove' as const,
                  emoji: '🌳',
                  label: groveText.tab,
                  badge: groveGoods(state, data).length,
                },
              ]
            : []),
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'grove' && <GroveView state={state} data={data} />}
      {tab === 'moss' && <Supplies state={state} data={data} at="farm" />}
      {tab === 'field' && (
        <>
          <p class="visually-hidden" data-testid="farm-plots">
            {t.plots(planted.length, total)}
          </p>
          <Tiles testId="farm-plantings" label={t.planted}>
            {planted.map((p, i) => {
              const inDays = ripeDay(data, p) - day;
              const grown = (day - p.sownDay) / growDays(data, p);
              return (
                <Tile
                  key={i}
                  grade={p.find ? lotGrade(data, { itemId: p.find }) : null}
                  badge={
                    base && graftBlock(state, data, base, p) === null
                      ? '✂️'
                      : p.find
                        ? '✨'
                        : p.moss
                          ? '🧺'
                          : undefined
                  }
                  emoji={
                    inDays <= 0 ? itemEmoji(data, itemOf(p.cropId)) : grown < 0.5 ? '🌱' : '🌿'
                  }
                  name={nameOf(p.cropId)}
                  sub={inDays <= 0 ? tf.ripe : tf.days(inDays)}
                  tone={inDays <= 0 ? 'up' : 'muted'}
                  selected={plot === i}
                  onPick={() => pickPlot(i)}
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
          {picked && (picked.moss || picked.mate) && (
            <p class="muted small center" data-testid="farm-extras">
              {[
                picked.moss && `🧺 ${tf.fed}`,
                picked.mate &&
                  `🤝 ${tf.mixed(
                    nameOf(picked.mate),
                    pairEffects(pairFor(data, picked.cropId, picked.mate)!).join(', '),
                  )}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          {base ? (
            <div class="notice stack stack--tight center" data-testid="graft-pick">
              ✂️ {tf.graftPick}
              <button type="button" class="button" onClick={() => setStock(null)}>
                {tf.graftStop}
              </button>
            </div>
          ) : (
            canGraft && (
              <div class="stack stack--tight center">
                <button
                  type="button"
                  class="button"
                  disabled={jobs.busy}
                  onClick={() => setStock(picked.id)}
                  data-testid="farm-graft"
                >
                  ✂️ {tf.graft(Math.round(graftChance(state, data) * 100))}
                </button>
                <span class="muted small">{tf.graftHelp}</span>
              </div>
            )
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
          {later && (
            <p class="notice" data-testid="farm-later">
              {data.itemById[later.item]!.emoji}{' '}
              {tf.later(data.itemById[later.item]!.name, later.when.fromHour!)}
            </p>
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
              {mates.length > 0 && free >= 2 && (
                <>
                  <h3 class="section-title">🤝 {tf.mate}</h3>
                  <Tiles label={tf.mate} testId="farm-mates">
                    <Tile
                      emoji="🌱"
                      name={tf.noMate}
                      selected={!mate}
                      onPick={() => setMateId(null)}
                      testId="mate-none"
                    />
                    {mates.map((c) => (
                      <Tile
                        key={c.id}
                        emoji={itemEmoji(data, c.item)}
                        name={nameOf(c.id)}
                        sub={pairEffects(pairFor(data, chosen.id, c.id)!)[0]}
                        tone="up"
                        selected={mate === c}
                        onPick={() => {
                          setMateId(c.id);
                          setPlots(Math.max(2, n));
                        }}
                        testId={`mate-${c.id}`}
                      />
                    ))}
                  </Tiles>
                </>
              )}
              {mossHave > 0 && (
                <button
                  type="button"
                  class="button switch"
                  aria-pressed={moss}
                  disabled={mossHave < n}
                  onClick={() => setFeed(!feed)}
                  data-testid="farm-moss"
                >
                  🧺 {tf.mossUse(n, mossHave)}
                  <small>{tf.mossHelp}</small>
                </button>
              )}
              <Amount
                value={n}
                max={free}
                onChange={setPlots}
                label={t.plotsLabel}
                testId="farm-sow-plots"
                allLabel={townText.market.all}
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
                {t.cost(formatMoney(cost), formatMoney(seeds), formatMoney(cost - seeds))}
              </p>
            </Detail>
          )}
        </>
      )}
    </div>
  );
}
