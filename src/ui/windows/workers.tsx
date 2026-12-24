/** 일꾼 모집(M4-04): 일터마다 몇 명이 일하는지 사람 그림으로 보여 준다 */
import type { GameState } from '../../core/state';
import { hasGreenhouse } from '../../core/farm';
import { isUnlocked } from '../../core/progression';
import { boostedSite } from '../../core/works';
import {
  apprenticeRecipes,
  assignedRecipe,
  crewAt,
  maxWorkers,
  productsInSeason,
  resourceLeft,
  siteOutput,
  steadyState,
  totalWage,
  workerLevel,
  workerWage,
} from '../../core/workers';
import type { GameData, WorkSite } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { lateText } from '../lateText';
import {
  Chip,
  Help,
  itemEmoji,
  lotGrade,
  Meter,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';

const t = lateText.workers;

type P = { state: GameState; data: GameData };

export function WorkersWindow({ state, data }: WindowProps) {
  const region = state.player.regionId;
  const sites = data.workers.sites
    .map((s) => boostedSite(state, data, s))
    .filter(
      (s) =>
        (!s.deprecated && (!s.unlock || isUnlocked(state, data, s.unlock))) ||
        crewAt(state, s.id).length > 0,
    )
    .sort((a, b) => Number(b.region === region) - Number(a.region === region));
  return (
    <div class="stack" data-testid="workers-card">
      <div class="chips">
        <Chip>
          👷{' '}
          <span data-testid="workers-count">
            {t.countValue(state.workers.crew.length, maxWorkers(state, data))}
          </span>
        </Chip>
        <Chip>
          💰 {t.wage} <span data-testid="workers-wage">{formatMoney(totalWage(state, data))}</span>
        </Chip>
      </div>
      <ul class="papers">
        {sites.map((site) => (
          <Site key={site.id} state={state} data={data} site={site} />
        ))}
      </ul>
      <Help>
        <p>{t.help}</p>
        <p>{t.wageNote}</p>
      </Help>
    </div>
  );
}

function Site({ state, data, site }: P & { site: WorkSite }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const crew = crewAt(state, site.id);
  const here = site.region === state.player.regionId;
  const region = data.regionById[site.region];
  const full = state.workers.crew.length >= maxWorkers(state, data);
  const act = (action: Parameters<typeof game.dispatch>[0], message: string) => {
    if (!rejected(game.dispatch(action))) say(message);
  };
  return (
    <li class="paper" data-testid={`worksite-${site.id}`}>
      <span class="paper__want">
        <span aria-hidden="true">{site.emoji}</span> {site.name}
        {!here && <small class="muted"> {region?.name}</small>}
      </span>
      {site.kind === 'gather' ? (
        <Gather state={state} data={data} site={site} />
      ) : (
        <Craft state={state} data={data} site={site} />
      )}
      {crew.length > 0 && (
        <ul class="crew">
          {crew.map((w) => (
            <li key={w.id} class="crew__one">
              <span aria-hidden="true">🧑‍🌾</span>
              <span class="small">
                {t.member(workerLevel(data, w).name, w.days + 1, formatMoney(workerWage(data, w)))}
              </span>
              <button
                type="button"
                class="button"
                onClick={() => act({ type: 'worker/fire', workerId: w.id }, t.fired(site.worker))}
                data-testid={`worker-fire-${w.id}`}
              >
                {t.fire}
              </button>
            </li>
          ))}
        </ul>
      )}
      {here ? (
        <button
          type="button"
          class="button button--primary"
          disabled={full || state.player.money < site.hireFee}
          onClick={() => act({ type: 'worker/hire', siteId: site.id }, t.hired(site.worker))}
          data-testid={`worker-hire-${site.id}`}
        >
          ➕ {t.hire(site.worker, formatMoney(site.hireFee))}
          <small>{t.hireInfo(formatMoney(site.wage))}</small>
        </button>
      ) : (
        <span class="muted small">{t.otherRegion(region?.name ?? '')}</span>
      )}
    </li>
  );
}

function Gather({ state, data, site }: P & { site: Extract<WorkSite, { kind: 'gather' }> }) {
  const crew = crewAt(state, site.id);
  const left = resourceLeft(state, site);
  const more = [...crew, { days: 0 }];
  const now = siteOutput(data, site, crew.length > 0 ? crew : more, left);
  const steady = steadyState(data, site, crew);
  const next = steadyState(data, site, more);
  const steadyText = (s: typeof steady) =>
    t.steadyValue(Math.round(s.ratio * 100), Math.round(s.output));
  const products = productsInSeason(data, site, state.clock.day, hasGreenhouse(state, data));
  return (
    <>
      <span class="paper__made">
        {products.map((p) => itemEmoji(data, p.item)).join(' ')}{' '}
        {crew.length > 0
          ? t.outputValue(Math.round(now), Math.round(now / crew.length))
          : t.outputNone(Math.round(now))}
      </span>
      <Meter
        value={left}
        max={site.resource.capacity}
        label={t.resource(site.resource.name)}
        tone={left < site.resource.capacity * 0.4 ? 'warn' : 'good'}
      />
      <span class="muted small">
        {t.resource(site.resource.name)}{' '}
        <span data-testid={`resource-${site.id}`}>
          {Math.round((left / site.resource.capacity) * 100)}%
        </span>
      </span>
      <Help>
        <p>{site.desc}</p>
        {crew.length > 0 && (
          <p>
            {t.steady}: {steadyText(steady)}
          </p>
        )}
        <p>
          {t.oneMore}: {steadyText(next)}
        </p>
      </Help>
    </>
  );
}

function Craft({ state, data, site }: P & { site: WorkSite }) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const recipes = apprenticeRecipes(state, data, site);
  const crew = crewAt(state, site.id);
  if (recipes.length === 0) return <span class="muted">{t.noFacility}</span>;
  const now = assignedRecipe(state, data, site)?.id ?? null;
  const set = (recipeId: string | null) =>
    rejected(game.dispatch({ type: 'worker/recipe', siteId: site.id, recipeId }));
  return (
    <>
      <span class="paper__made">
        {t.batches(Math.round(siteOutput(data, site, crew.length > 0 ? crew : [{ days: 0 }], 0)))}
      </span>
      <Tiles label={t.recipe} testId={`worker-recipe-${site.id}`}>
        <Tile
          emoji="💤"
          name={t.recipeNone}
          selected={now === null}
          onPick={() => set(null)}
          testId={`assign-none`}
        />
        {recipes.map((r) => (
          <Tile
            key={r.id}
            emoji={itemEmoji(data, r.output.item)}
            grade={lotGrade(data, { itemId: r.output.item })}
            name={r.name}
            sub={r.inputs.map((i) => `${itemEmoji(data, i.item)}${i.qty}`).join(' ')}
            selected={now === r.id}
            onPick={() => set(r.id)}
            testId={`assign-${r.id}`}
          />
        ))}
      </Tiles>
    </>
  );
}
