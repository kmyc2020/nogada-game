import type { GameEvent } from '../../core/events';
import type { GameState } from '../../core/state';
import { isUnlocked } from '../../core/progression';
import {
  apprenticeRecipes,
  assignedRecipe,
  crewAt,
  isWorkersUnlocked,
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
import { text } from '../text.ko';

const t = text.workers;

interface Props {
  state: GameState;
  data: GameData;
  rejected(events: GameEvent[]): boolean;
  onNotice(notice: { message: string } | null): void;
}

/** 일꾼 카드(M4-04): 일터마다 고용·내보내기, 자원량과 생산 어림, 공방 일손에게 시킬 일 */
export function WorkersCard(props: Props) {
  const { state, data } = props;
  if (!isWorkersUnlocked(state, data)) {
    return (
      <section class="card stack" data-testid="workers-card">
        <h2 class="card__title">👷 {t.title}</h2>
        <p class="muted">{t.locked}</p>
      </section>
    );
  }
  const sites = data.workers.sites.filter(
    (s) =>
      (!s.deprecated && (!s.unlock || isUnlocked(state, data, s.unlock))) ||
      crewAt(state, s.id).length > 0,
  );
  return (
    <section class="card stack" data-testid="workers-card">
      <h2 class="card__title">👷 {t.title}</h2>
      <p class="muted">{t.help}</p>
      <dl class="kv">
        <dt>{t.count}</dt>
        <dd data-testid="workers-count">
          {t.countValue(state.workers.crew.length, maxWorkers(state, data))}
        </dd>
        <dt>{t.wage}</dt>
        <dd data-testid="workers-wage">{formatMoney(totalWage(state, data))}</dd>
      </dl>
      <p class="muted">{t.wageNote}</p>
      <ul class="plain-list stack">
        {sites.map((site) => (
          <Site key={site.id} {...props} site={site} />
        ))}
      </ul>
    </section>
  );
}

function Site({ state, data, rejected, onNotice, site }: Props & { site: WorkSite }) {
  const { game } = useGameContext();
  const crew = crewAt(state, site.id);
  const here = site.region === state.player.regionId;
  const region = data.regionById[site.region];
  const full = state.workers.crew.length >= maxWorkers(state, data);
  const act = (action: Parameters<typeof game.dispatch>[0], message: string) => {
    if (!rejected(game.dispatch(action))) onNotice({ message });
  };
  return (
    <li class="stack stack--tight site-block" data-testid={`worksite-${site.id}`}>
      <strong>
        {site.emoji} {site.name} <span class="muted">({region?.name})</span>
      </strong>
      <span class="muted">{site.desc}</span>
      {site.kind === 'gather' ? (
        <GatherFacts state={state} data={data} site={site} />
      ) : (
        <CraftFacts state={state} data={data} site={site} rejected={rejected} />
      )}
      {crew.length > 0 && (
        <ul class="plain-list">
          {crew.map((w) => (
            <li key={w.id} class="row">
              <span>
                {site.worker} ·{' '}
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
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={!here || full || state.player.money < site.hireFee}
          onClick={() => act({ type: 'worker/hire', siteId: site.id }, t.hired(site.worker))}
          data-testid={`worker-hire-${site.id}`}
        >
          {t.hire(site.worker, formatMoney(site.hireFee))}
        </button>
        <span class="muted">
          {here ? t.hireInfo(formatMoney(site.wage)) : t.otherRegion(region?.name ?? '')}
        </span>
      </div>
    </li>
  );
}

function GatherFacts({
  state,
  data,
  site,
}: {
  state: GameState;
  data: GameData;
  site: Extract<WorkSite, { kind: 'gather' }>;
}) {
  const crew = crewAt(state, site.id);
  const left = resourceLeft(state, site);
  const more = [...crew, { days: 0 }];
  const now = siteOutput(data, site, crew.length > 0 ? crew : more, left);
  const steady = steadyState(data, site, crew);
  const next = steadyState(data, site, more);
  const steadyText = (s: typeof steady) =>
    t.steadyValue(Math.round(s.ratio * 100), Math.round(s.output));
  return (
    <dl class="kv">
      <dt>{t.product}</dt>
      <dd>
        {productsInSeason(data, site, state.clock.day)
          .map((p) => data.itemById[p.item]?.name ?? p.item)
          .join('·')}
      </dd>
      <dt>{t.resource(site.resource.name)}</dt>
      <dd data-testid={`resource-${site.id}`}>
        {Math.round((left / site.resource.capacity) * 100)}%
      </dd>
      <dt>{t.output}</dt>
      <dd>
        {crew.length > 0
          ? t.outputValue(Math.round(now), Math.round(now / crew.length))
          : t.outputNone(Math.round(now))}
      </dd>
      {crew.length > 0 && (
        <>
          <dt>{t.steady}</dt>
          <dd>{steadyText(steady)}</dd>
        </>
      )}
      <dt>{t.oneMore}</dt>
      <dd>{steadyText(next)}</dd>
    </dl>
  );
}

function CraftFacts({
  state,
  data,
  site,
  rejected,
}: {
  state: GameState;
  data: GameData;
  site: WorkSite;
  rejected(events: GameEvent[]): boolean;
}) {
  const { game } = useGameContext();
  const recipes = apprenticeRecipes(state, data, site);
  const crew = crewAt(state, site.id);
  const qty = (item: string, n: number) => t.itemQty(data.itemById[item]?.name ?? item, n);
  if (recipes.length === 0) return <p class="muted">{t.noFacility}</p>;
  return (
    <>
      <dl class="kv">
        <dt>{t.output}</dt>
        <dd>
          {t.batches(Math.round(siteOutput(data, site, crew.length > 0 ? crew : [{ days: 0 }], 0)))}
        </dd>
      </dl>
      <label class="field">
        <span class="field__label">{t.recipe}</span>
        <select
          class="select"
          value={assignedRecipe(state, data, site)?.id ?? ''}
          onChange={(e) =>
            rejected(
              game.dispatch({
                type: 'worker/recipe',
                siteId: site.id,
                recipeId: e.currentTarget.value || null,
              }),
            )
          }
          data-testid={`worker-recipe-${site.id}`}
        >
          <option value="">{t.recipeNone}</option>
          {recipes.map((r) => (
            <option key={r.id} value={r.id}>
              {t.recipeOption(
                r.name,
                r.inputs.map((i) => qty(i.item, i.qty)).join('+'),
                qty(r.output.item, r.output.qty),
              )}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
