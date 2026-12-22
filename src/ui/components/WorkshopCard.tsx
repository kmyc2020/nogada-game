import { useState } from 'preact/hooks';
import {
  craftBatches,
  craftBlock,
  facilityBatch,
  isWorkshopUnlocked,
  usableQty,
} from '../../core/workshop';
import { isUnlocked } from '../../core/progression';
import { jsonEqual, useGame, useGameContext } from '../../store/useGame';
import { text } from '../text.ko';

const t = text.work;

/** 일터의 공방 카드(M3-05): 레시피 고르기·재료·설비 확인·한 판 시작 */
export function WorkshopCard({
  busy,
  onStart,
  onGuide,
}: {
  busy: boolean;
  onStart: (recipeId: string) => void;
  onGuide: () => void;
}) {
  const { data } = useGameContext();
  const job = data.jobs.workshop;
  const v = useGame(
    (s, d) => ({
      open:
        isWorkshopUnlocked(s, d) &&
        !!d.regionById[s.player.regionId]?.jobs.includes(d.jobs.workshop.id),
      hoursLeft: d.game.calendar.dayEndHour - s.clock.hour,
      recipes: d.jobs.workshop.recipes
        .filter(
          (r) => !r.deprecated && r.region === s.player.regionId && isUnlocked(s, d, r.unlock),
        )
        .map((r) => ({
          id: r.id,
          block: craftBlock(s, d, r.id),
          batches: craftBatches(s, d, r),
          facility: facilityBatch(s, d, r.facility),
          have: r.inputs.map((i) => usableQty(s, d, i.item)),
        })),
    }),
    jsonEqual,
  );
  const [picked, setPicked] = useState<string | null>(null);
  if (!v.open) return null;
  const chosen = v.recipes.find((r) => r.id === picked) ?? v.recipes.find((r) => !r.block) ?? null;
  const itemLabel = (id: string) => {
    const item = data.itemById[id];
    return `${item?.emoji ?? ''}${item?.name ?? id}`;
  };

  return (
    <section class="card stack" data-testid="job-workshop">
      <h2 class="card__title">
        {job.emoji} {t.workshopTitle}
      </h2>
      <p class="muted">{t.workshopHelp}</p>
      <fieldset class="choice">
        <legend class="field__label">{t.recipe}</legend>
        {v.recipes.map((r) => {
          const recipe = data.recipeById[r.id]!;
          const slot = data.slotById[recipe.facility];
          const inputs = recipe.inputs
            .map((i, k) => `${itemLabel(i.item)} ${r.have[k]}/${i.qty}`)
            .join(', ');
          return (
            <label key={r.id} class={`choice__item${r.block ? ' is-locked' : ''}`}>
              <input
                type="radio"
                name="workshop-recipe"
                checked={chosen?.id === r.id}
                disabled={!!r.block}
                onChange={() => setPicked(r.id)}
                data-testid={`recipe-${r.id}`}
              />
              <span class="choice__text">
                <span>
                  {recipe.name} · {slot?.name ?? recipe.facility}
                </span>
                <span class="choice__detail">{t.recipeNeeds(inputs)}</span>
                <span class="choice__detail">
                  {t.recipeMakes(
                    `${itemLabel(recipe.output.item)} ${recipe.output.qty}개`,
                    r.batches,
                  )}
                </span>
                <span class="choice__detail">
                  {r.block === 'no-facility'
                    ? t.noFacility(slot?.name ?? '')
                    : r.block === 'not-enough-items'
                      ? t.noInputs
                      : recipe.desc}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {v.hoursLeft < job.round.hours && <p class="muted">{t.noTime}</p>}
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={busy || !chosen || v.hoursLeft < job.round.hours}
          onClick={() => chosen && onStart(chosen.id)}
          data-testid="workshop-start"
        >
          {t.start(job.round.hours)}
        </button>
        <button type="button" class="button" onClick={onGuide} data-testid="workshop-guide">
          {t.howTo}
        </button>
      </div>
    </section>
  );
}
