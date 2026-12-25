/** 일꾼 모집(M4-04): 일터마다 몇 명이 일하는지 사람 그림으로 보여 준다 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameState, Worker } from '../../core/state';
import { hasGreenhouse } from '../../core/farm';
import { isUnlocked } from '../../core/progression';
import { boostedSite } from '../../core/works';
import {
  apprenticeRecipes,
  assignedRecipe,
  candidates,
  crewAt,
  handPower,
  hasStory,
  isBonded,
  maxWorkers,
  personOf,
  productsInSeason,
  quirkOfHand,
  resourceLeft,
  siteOutput,
  steadyState,
  totalWage,
  workerLevel,
  workerWage,
} from '../../core/workers';
import type { GameData, Look, WorkSite } from '../../data';
import { drawFigure } from '../../gfx/figure';
import { useGameContext } from '../../store/useGame';
import { crewText as tc, CREW_STORIES } from '../crewText';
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
  const [open, setOpen] = useState<number | null>(null);
  const [calling, setCalling] = useState(false);
  const picked = crew.find((w) => w.id === open);
  const hire = (who: string, name: string) => {
    if (rejected(game.dispatch({ type: 'worker/hire', siteId: site.id, who }))) return;
    say(tc.hired(name));
    setCalling(false);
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
        <Tiles label={site.worker}>
          {crew.map((w) => {
            const person = personOf(data, w.who);
            return (
              <button
                key={w.id}
                type="button"
                class={`crew-card${open === w.id ? ' is-on' : ''}`}
                aria-pressed={open === w.id}
                onClick={() => setOpen(open === w.id ? null : w.id)}
                data-testid={`worker-${w.id}`}
              >
                {hasStory(data, w) && <span class="crew-card__talk">💬</span>}
                {person && <Face look={person.look} />}
                <strong>{person?.name ?? site.worker}</strong>
                <span class="muted small">{workerLevel(data, w).name}</span>
              </button>
            );
          })}
        </Tiles>
      )}
      {picked && (
        <Member
          key={picked.id}
          state={state}
          data={data}
          site={site}
          worker={picked}
          onGone={() => setOpen(null)}
        />
      )}
      {here ? (
        <button
          type="button"
          class="button button--primary"
          aria-expanded={calling && !full}
          disabled={full || state.player.money < site.hireFee}
          onClick={() => setCalling(!calling)}
          data-testid={`worker-hire-${site.id}`}
        >
          ➕ {t.hire(site.worker, formatMoney(site.hireFee))}
          <small>{t.hireInfo(formatMoney(site.wage))}</small>
        </button>
      ) : (
        <span class="muted small">{t.otherRegion(region?.name ?? '')}</span>
      )}
      {here && calling && !full && (
        <div class="stack stack--tight" data-testid="worker-calls">
          <span class="muted small">
            {tc.call}. {tc.callHelp}
          </span>
          {candidates(state, data, site.id).map((p, i) => {
            const quirk = data.workers.quirks.find((q) => q.id === p.quirk)!;
            const job = data.workSiteById[p.knack]!;
            return (
              <button
                key={p.id}
                type="button"
                class="button crew-call"
                disabled={state.player.money < site.hireFee}
                onClick={() => hire(p.id, p.name)}
                data-testid={`worker-call-${i}`}
              >
                <Face look={p.look} />
                <span>
                  <strong>{p.name}</strong>{' '}
                  <span class={`small ${p.knack === site.id ? 'up' : 'muted'}`}>
                    {p.knack === site.id ? `👍 ${tc.good}` : tc.knack(`${job.emoji} ${job.worker}`)}
                  </span>
                  <small>
                    {quirk.emoji} {quirk.name}: {quirk.desc}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </li>
  );
}

/** 얼굴 그림 */
function Face({ look }: { look: Look }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = 56 * dpr;
    g.setTransform(dpr * 1.35, 0, 0, dpr * 1.35, 28 * dpr, 37 * dpr);
    drawFigure(g, look, { look: 0.3 });
  }, [look]);
  return <canvas ref={ref} class="crew-face" aria-hidden="true" />;
}

function Member(p: P & { site: WorkSite; worker: Worker; onGone: () => void }) {
  const { state, data, site, worker: w } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [sure, setSure] = useState(false);
  const person = personOf(data, w.who);
  const name = person?.name ?? site.worker;
  const quirk = quirkOfHand(data, w);
  const { story, knack } = data.workers;
  const next = story.days[w.heard];
  const job = person && data.workSiteById[person.knack];
  const listen = () => {
    const events = game.dispatch({ type: 'worker/listen', workerId: w.id });
    if (rejected(events)) return;
    if (events.some((e) => e.type === 'worker/heard' && e.last))
      say({ message: tc.bond(name), celebrate: true });
  };
  const fire = () => {
    if (!sure) return setSure(true);
    if (rejected(game.dispatch({ type: 'worker/fire', workerId: w.id }))) return;
    say(tc.fired(name));
    p.onGone();
  };
  return (
    <div class="detail" data-testid="worker-detail">
      <strong>{name}</strong>
      <span class="small">
        {t.member(workerLevel(data, w).name, w.days + 1, formatMoney(workerWage(data, w)))} ·{' '}
        <span data-testid="worker-power">
          {tc.power(Math.round(handPower(data, site.id, crewAt(state, site.id), w) * 100))}
        </span>
      </span>
      {job && (
        <span class={`small ${job.id === site.id ? 'up' : 'muted'}`}>
          {job.id === site.id
            ? `👍 ${tc.knackHere(Math.round(knack * 100))}`
            : tc.knack(`${job.emoji} ${job.worker}`)}
        </span>
      )}
      {quirk && (
        <span class="small">
          {quirk.emoji} {quirk.name}: {quirk.desc}
        </span>
      )}
      {(CREW_STORIES[w.who] ?? []).slice(0, w.heard).map((line) => (
        <p key={line} class="crew-story">
          {line}
        </p>
      ))}
      {isBonded(data, w) ? (
        <span class="small up">{tc.bonded(Math.round(story.bond * 100))}</span>
      ) : hasStory(data, w) ? (
        <button
          type="button"
          class="button button--primary"
          onClick={listen}
          data-testid="worker-listen"
        >
          💬 {tc.listen}
        </button>
      ) : (
        <span class="muted small">{tc.waiting(next! - w.days)}</span>
      )}
      <button
        type="button"
        class={`button${sure ? ' button--danger' : ''}`}
        onClick={fire}
        data-testid={`worker-fire-${w.id}`}
      >
        {sure ? tc.fireSure : tc.fire}
      </button>
    </div>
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
