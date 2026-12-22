import { useState } from 'preact/hooks';
import {
  careAverage,
  careToday,
  farmPlots,
  qualityFor,
  isCropInSeason,
  isFarmUnlocked,
  ripeDay,
  sowCost,
  witherDay,
} from '../../core/farm';
import type { GameEvent } from '../../core/events';
import { isUnlocked } from '../../core/progression';
import { jsonEqual, useGame, useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';

const t = text.farm;

/** 밭 카드(M3-02): 심은 작물·거두기·심기, 돌보기(M3-03) */
export function FarmCard({
  busy,
  onCare,
  onGuide,
}: {
  busy: boolean;
  onCare: (fieldId: string) => void;
  onGuide: () => void;
}) {
  const { game, data } = useGameContext();
  const v = useGame((s, d) => {
    const day = s.clock.day;
    const groups = new Map<
      string,
      { cropId: string; ripe: number; sown: number; plots: number; left: number; care: number }
    >();
    for (const p of s.farm.plantings) {
      const ripe = ripeDay(d, p);
      const key = `${p.cropId}/${ripe}`;
      const g = groups.get(key) ?? {
        cropId: p.cropId,
        ripe,
        sown: p.sownDay,
        plots: 0,
        left: witherDay(d, p) - day,
        care: careAverage(d, p),
      };
      g.plots += 1;
      groups.set(key, g);
    }
    return {
      open: isFarmUnlocked(s, d) && s.player.regionId === d.farm.region,
      day,
      total: farmPlots(s, d),
      used: s.farm.plantings.length,
      hoursLeft: d.game.calendar.dayEndHour - s.clock.hour,
      money: s.player.money,
      groups: [...groups.values()].sort((a, b) => a.ripe - b.ripe),
      ripeCount: s.farm.plantings.filter((p) => ripeDay(d, p) <= day).length,
      careToday: careToday(s, d, day),
      field:
        d.jobs.farmcare.fields.find(
          (f) =>
            f.region === s.player.regionId &&
            isUnlocked(s, d, f.unlock) &&
            isUnlocked(s, d, d.jobs.farmcare.unlock),
        )?.id ?? null,
    };
  }, jsonEqual);
  const crops = data.farm.crops.filter((c) => !c.deprecated);
  const inSeason = crops.filter((c) => isCropInSeason(data, c, v.day));
  const [cropId, setCropId] = useState<string | null>(null);
  const [plots, setPlots] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  if (!v.open) return null;

  const chosen = inSeason.find((c) => c.id === cropId) ?? inSeason[0] ?? null;
  const free = Math.max(0, v.total - v.used);
  const n = Math.max(1, Math.min(plots, free));
  const cost = chosen ? sowCost(data, chosen, n) : 0;
  const seedCost = chosen ? chosen.seedPrice * n : 0;
  const itemName = (cropId: string) => {
    const crop = data.cropById[cropId];
    const item = crop ? data.itemById[crop.item] : undefined;
    return `${item?.emoji ?? ''} ${item?.name ?? cropId}`.trim();
  };
  const rejected = (events: GameEvent[]) => {
    const r = events.find((e) => e.type === 'action/rejected');
    if (r) setNotice(text.reject[r.reason]);
    return !!r;
  };
  const sow = () => {
    if (!chosen) return;
    const events = game.dispatch({ type: 'farm/sow', cropId: chosen.id, plots: n });
    if (!rejected(events)) setNotice(t.sown(itemName(chosen.id), n));
  };
  const harvest = () => {
    const events = game.dispatch({ type: 'farm/harvest' });
    if (rejected(events)) return;
    const done = events.find((e) => e.type === 'farm/harvested');
    if (done?.type !== 'farm/harvested') return;
    setNotice(
      t.harvested(
        done.items
          .map((i) => {
            const item = data.itemById[i.itemId];
            const q = i.quality > 0 ? ` (${data.market.quality[i.quality]?.name ?? ''})` : '';
            return `${item?.emoji ?? ''}${item?.name ?? i.itemId} ${i.qty}개${q}`;
          })
          .join(', '),
      ),
    );
  };

  return (
    <section class="card stack" data-testid="farm">
      <h2 class="card__title">🌱 {t.title}</h2>
      <p class="muted">{t.help}</p>
      <p data-testid="farm-plots">{t.plots(v.used, v.total)}</p>
      {notice && (
        <p class="notice" role="status" data-testid="farm-notice">
          {notice}
        </p>
      )}

      <h3 class="section-title">{t.planted}</h3>
      {v.groups.length === 0 ? (
        <p class="muted">{t.nothingPlanted}</p>
      ) : (
        <ul class="plain-list" data-testid="farm-plantings">
          {v.groups.map((g) => (
            <li key={`${g.cropId}-${g.ripe}`} class="row row--wrap">
              <span>
                {itemName(g.cropId)} · {t.plotCount(g.plots)}
              </span>
              <span class={g.ripe <= v.day ? 'accent' : 'muted'}>
                {g.ripe <= v.day ? t.ripe(g.left) : t.growing(g.ripe - v.day)}
              </span>
              <span class="muted" data-testid="farm-care-avg">
                {t.careAverage(
                  Math.round(g.care * 100),
                  data.market.quality[qualityFor(data, g.care)]?.name ?? '',
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {v.ripeCount > 0 && (
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            disabled={busy || v.hoursLeft < data.farm.harvestHours}
            onClick={harvest}
            data-testid="farm-harvest"
          >
            {t.harvest(data.farm.harvestHours)}
          </button>
        </div>
      )}

      {v.careToday !== null && v.field && (
        <div class="stack stack--tight" data-testid="farm-care">
          <h3 class="section-title">{t.careTitle}</h3>
          <p class="muted">{t.careHelp}</p>
          <p data-testid="farm-care-today">
            {v.careToday > 0 ? t.caredToday(Math.round(v.careToday * 100)) : t.notCaredToday}
          </p>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              disabled={busy || v.hoursLeft < data.jobs.farmcare.round.hours}
              onClick={() => v.field && onCare(v.field)}
              data-testid="farmcare-start"
            >
              {t.careStart(data.jobs.farmcare.round.hours)}
            </button>
            <button
              type="button"
              class="button"
              onClick={() => onGuide()}
              data-testid="farmcare-guide"
            >
              {t.careGuide}
            </button>
          </div>
        </div>
      )}

      <h3 class="section-title">{t.sowTitle}</h3>
      <fieldset class="choice">
        <legend class="field__label">{t.crop}</legend>
        {crops.map((c) => {
          const ok = isCropInSeason(data, c, v.day);
          const seasons = c.seasons
            .map((id) => data.game.calendar.seasons.find((x) => x.id === id)?.name ?? id)
            .join('·');
          return (
            <label key={c.id} class={`choice__item${ok ? '' : ' is-locked'}`}>
              <input
                type="radio"
                name="farm-crop"
                value={c.id}
                checked={chosen?.id === c.id}
                disabled={!ok}
                onChange={() => setCropId(c.id)}
                data-testid={`crop-${c.id}`}
              />
              <span class="choice__text">
                <span>{itemName(c.id)}</span>
                <span class="choice__detail">
                  {t.cropInfo(c.growthDays, formatMoney(c.seedPrice), c.yield[0], c.yield[1])}
                </span>
                <span class="choice__detail">{ok ? c.desc : t.outOfSeason(seasons)}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {free === 0 ? (
        <p class="muted">{t.noFree}</p>
      ) : (
        chosen && (
          <>
            <div class="stepper">
              <span class="field__label">{t.plotsLabel}</span>
              <button
                type="button"
                class="button"
                disabled={n <= 1}
                onClick={() => setPlots(n - 1)}
                aria-label="−"
              >
                −
              </button>
              <strong data-testid="farm-sow-plots">{n}</strong>
              <button
                type="button"
                class="button"
                disabled={n >= free}
                onClick={() => setPlots(n + 1)}
                aria-label="+"
              >
                +
              </button>
            </div>
            <p data-testid="farm-cost">
              {t.cost(formatMoney(cost), formatMoney(seedCost), formatMoney(cost - seedCost))}
            </p>
            <div class="button-row">
              <button
                type="button"
                class="button button--primary"
                disabled={busy || v.money < cost || v.hoursLeft < data.farm.sowHours}
                onClick={sow}
                data-testid="farm-sow"
              >
                {t.sow(data.farm.sowHours)}
              </button>
            </div>
          </>
        )
      )}
    </section>
  );
}
