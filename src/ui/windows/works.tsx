/** 마을 사업소(M6-01·M6-02): 마을 사업에 돈과 물건을 대고, 큰 설비를 산다 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { isCalm } from '../../gfx/comfort';
import { isUnlocked } from '../../core/progression';
import {
  assetBlock,
  assetPrice,
  builtDay,
  deliverable,
  endingWaits,
  finaleDay,
  hasAsset,
  projectActive,
  projectItemLeft,
  projectMoneyLeft,
  projectRecord,
  projectStage,
  totalUpkeep,
} from '../../core/works';
import type { GameState } from '../../core/state';
import type { AssetDef, GameData, ProjectDef } from '../../data';
import { useGameContext } from '../../store/useGame';
import { workLook } from '../../world/view';
import { drawGrand, drawWork, type WorkLook } from '../../world/works';
import { formatMoney } from '../format';
import { lateText } from '../lateText';
import { windowText } from '../windowText';
import { useOverlays } from '../uiContext';
import {
  Amount,
  Chip,
  conditionText,
  Detail,
  Help,
  itemEmoji,
  Meter,
  Tabs,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';
import { isGrandOpen } from '../../core/trade';
import { GrandView } from './grand';
import { PinButton } from '../village/PinNote';
import { townText } from '../townText';

const tw = windowText.works;

type P = { state: GameState; data: GameData };

export function WorksWindow({ state, data, place }: WindowProps) {
  const [tab, setTab] = useState<'project' | 'asset' | 'sky'>(() =>
    finaleDay(state, data) === null ? 'project' : 'sky',
  );
  const site = place.window.site ? data.projectById[place.window.site] : undefined;
  if (site)
    return (
      <>
        {site.finale && isGrandOpen(state, data) && <GrandView state={state} data={data} />}
        {site.finale && <Finale state={state} data={data} />}
        <Project state={state} data={data} project={site} />
      </>
    );
  return (
    <div class="stack" data-testid="works">
      <Tabs
        tabs={[
          { id: 'project', emoji: '🏗️', label: tw.tabs.project },
          { id: 'asset', emoji: '🚢', label: tw.tabs.asset },
          { id: 'sky', emoji: '🌈', label: tw.tabs.sky },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'asset' ? (
        <Assets state={state} data={data} />
      ) : (
        <Projects key={tab} state={state} data={data} sky={tab === 'sky'} />
      )}
    </div>
  );
}

/** 큰장: 다 지으면 들어서자마자 잔치가 벌어진다. 본 뒤에는 다시 볼 수 있다 */
function Finale({ state, data }: P) {
  const { openEnding } = useOverlays();
  const waits = endingWaits(state, data);
  useEffect(() => {
    if (waits) openEnding();
  }, [waits]);
  if (finaleDay(state, data) === null) return null;
  return (
    <button
      type="button"
      class="button button--primary button--go"
      onClick={openEnding}
      data-testid="ending-again"
    >
      🎆 {lateText.ending.again}
    </button>
  );
}

/** 마을에 보일 모습을 그대로 크게 보여 준다 */
function Picture({ data, id, look }: { data: GameData; id: string; look: WorkLook }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const art = data.maps.maps.flatMap((m) => m.works).find((w) => w.id === id);
    const lot = data.maps.maps.flatMap((m) => m.places).find((p) => p.window.site === id)?.art;
    const box = art ?? lot;
    if (!box) return;
    const calm = isCalm();
    let raf = 0;
    const paint = (now: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sky = data.projectById[id]?.sky;
      const wet = art && ['ship', 'pier', 'beacon'].includes(art.kind);
      g.fillStyle = '#cfe8f2';
      g.fillRect(0, 0, w, h);
      g.fillStyle = wet ? '#4c9bbf' : sky ? '#f8fbff' : '#93c270';
      g.fillRect(0, h * (wet ? 0.45 : 0.62), w, h);
      const k = Math.min((w - 40) / box.w, (h - 34) / box.h, 2.2);
      g.translate(w / 2, h - 12);
      g.scale(k, k);
      g.translate(-(box.x + box.w / 2), -(box.y + box.h));
      if (art) drawWork(g, art, look, calm ? 0 : now);
      else drawGrand(g, box, look, calm ? 0 : now);
      if (!calm) raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [id, look]);
  return <canvas ref={ref} class="work-picture" aria-hidden="true" />;
}

// ── 마을 사업 ──────────────────────────────────────────────

function Projects({ state, data, sky }: P & { sky: boolean }) {
  const list = data.works.projects.filter((p) => !p.finale && !!p.sky === sky);
  const [picked, setPicked] = useState(
    () => (list.find((p) => projectStage(state, p) !== 'done') ?? list.at(sky ? -1 : 0)!).id,
  );
  const project = data.projectById[picked]!;
  return (
    <>
      <Tiles label={sky ? tw.tabs.sky : tw.tabs.project} testId="projects">
        {list.map((p) => {
          const stage = projectStage(state, p);
          return (
            <Tile
              key={p.id}
              emoji={p.emoji}
              name={p.name}
              sub={
                stage === 'none' || stage === 'funding'
                  ? `${Math.floor(progress(state, p) * 100)}%`
                  : tw.stage[stage]
              }
              tone={stage === 'done' ? 'up' : stage === 'none' ? 'muted' : undefined}
              badge={stage === 'done' ? '✅' : stage === 'building' ? '🔨' : undefined}
              selected={p.id === picked}
              onPick={() => setPicked(p.id)}
              testId={`project-${p.id}`}
            />
          );
        })}
      </Tiles>
      <Project key={project.id} state={state} data={data} project={project} />
      <Help>
        {(sky ? tw.skyHelp : tw.projectHelp).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
    </>
  );
}

/** 돈과 물건이 모인 정도(0~1) */
function progress(state: GameState, p: ProjectDef): number {
  const parts = [
    1 - projectMoneyLeft(state, p) / Math.max(1, p.money),
    ...p.needs.map((need, i) => 1 - projectItemLeft(state, p, i) / need.qty),
  ];
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}

function Project({ state, data, project }: P & { project: ProjectDef }) {
  const stage = projectStage(state, project);
  const day = builtDay(state, project);
  const locked = !isUnlocked(state, data, project.unlock);
  return (
    <Detail emoji={project.emoji} title={project.name} testId="project-panel" still>
      <Picture
        data={data}
        id={project.id}
        look={
          // 아직이면 다 된 모습을 미리 보여 준다
          stage === 'none' || stage === 'funding'
            ? project.lastDays === undefined
              ? 'done'
              : 'party'
            : workLook(state, data, project.id)
        }
      />
      <p>{project.desc}</p>
      <p class="accent">🎁 {project.result}</p>
      {project.dividend > 0 && (
        <p>
          <Chip tone="good">💰 {tw.dividend(formatMoney(project.dividend))}</Chip>
        </p>
      )}
      <PinButton pin={{ kind: 'work', id: project.id }} />
      {locked ? (
        <p class="center muted" data-testid="project-locked">
          🔒 {conditionText(data, project.unlock)}
        </p>
      ) : stage === 'done' ? (
        <p class="center accent" data-testid="project-done">
          ✅{' '}
          {project.lastDays !== undefined && projectActive(state, project)
            ? tw.partyLeft(day! + project.lastDays - state.clock.day)
            : tw.done}
        </p>
      ) : stage === 'building' ? (
        <p class="center accent" data-testid="project-building">
          🔨 {tw.building(day! - state.clock.day)}
        </p>
      ) : (
        <Funding state={state} data={data} project={project} />
      )}
    </Detail>
  );
}

function Funding({ state, data, project }: P & { project: ProjectDef }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const left = projectMoneyLeft(state, project);
  const max = Math.min(left, state.player.money);
  const [amount, setAmount] = useState<number | null>(null);
  const n = Math.max(1, Math.min(amount ?? max, max));
  const { paid, items } = projectRecord(state, project.id);
  const send = (action: Parameters<typeof game.dispatch>[0]) => {
    const events = game.dispatch(action);
    if (rejected(events)) return;
    setAmount(null);
    const started = events.some(
      (e) => (e.type === 'project/funded' || e.type === 'project/delivered') && e.started,
    );
    say(started ? { message: tw.started(project.days), celebrate: true } : tw.thanks);
  };
  return (
    <>
      <div class="need" data-testid="need-money">
        <span class="need__name">💰 {tw.money}</span>
        <Meter value={paid} max={project.money} label={tw.money} tone="good" />
        <strong>
          {formatMoney(paid)} / {formatMoney(project.money)}
        </strong>
      </div>
      {left > 0 && max > 0 && (
        <>
          <Amount
            value={n}
            max={max}
            onChange={setAmount}
            label={tw.money}
            testId="fund-amount"
            allLabel={townText.market.all}
            allTestId="fund-all"
            wide
          />
          <button
            type="button"
            class="button button--primary button--go"
            onClick={() => send({ type: 'project/fund', projectId: project.id, amount: n })}
            data-testid="fund"
          >
            💰 {tw.fund(formatMoney(n))}
          </button>
        </>
      )}
      {left > 0 && max <= 0 && <p class="center muted">{tw.noMoney}</p>}
      {project.needs.map((need, i) => {
        const can = deliverable(state, data, project, i);
        const done = items[i] ?? 0;
        const label = need.item ? data.itemById[need.item]!.name : need.name!;
        return (
          <div class="need" key={i} data-testid={`need-${i}`}>
            <span class="need__name">
              {need.item ? itemEmoji(data, need.item) : need.emoji} {label}
              {need.quality > 0 && (
                <small> ({tw.quality(data.market.quality[need.quality]!.name)})</small>
              )}
            </span>
            <Meter value={done} max={need.qty} label={label} tone="good" />
            <strong>
              {done} / {need.qty}
            </strong>
            {done < need.qty && (
              <button
                type="button"
                class="button"
                disabled={can <= 0}
                onClick={() =>
                  send({ type: 'project/deliver', projectId: project.id, need: i, qty: can })
                }
                data-testid={`deliver-${i}`}
              >
                {can > 0 ? tw.deliver(can) : tw.none}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}

// ── 설비 ───────────────────────────────────────────────────

function Assets({ state, data }: P) {
  const [picked, setPicked] = useState(data.works.assets[0]!.id);
  const asset = data.assetById[picked]!;
  return (
    <>
      <div class="chips">
        <Chip>
          🧾 {tw.upkeep}{' '}
          <span data-testid="works-upkeep">{formatMoney(totalUpkeep(state, data))}</span>
        </Chip>
      </div>
      <Tiles label={tw.tabs.asset} testId="assets">
        {data.works.assets.map((a) => {
          const own = state.works.assets[a.id];
          return (
            <Tile
              key={a.id}
              emoji={a.emoji}
              name={a.name}
              sub={
                own
                  ? own.resting
                    ? tw.resting
                    : tw.running
                  : formatMoney(assetPrice(state, data, a))
              }
              tone={own && !own.resting ? 'up' : 'muted'}
              badge={own ? '✅' : undefined}
              locked={isUnlocked(state, data, a.unlock) ? null : conditionText(data, a.unlock)}
              selected={a.id === picked}
              onPick={() => setPicked(a.id)}
              testId={`asset-${a.id}`}
            />
          );
        })}
      </Tiles>
      <Asset key={asset.id} state={state} data={data} asset={asset} />
      <Help>
        {tw.assetHelp.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
    </>
  );
}

/** 이 설비가 해 주는 일을 짧게 */
function perks(data: GameData, a: AssetDef): string[] {
  const pct = (k: number) => Math.round((k - 1) * 100);
  const out: string[] = [];
  if (a.site) {
    const site = data.workSiteById[a.site.id]!;
    out.push(`${site.emoji} ${tw.siteOutput(site.worker, pct(a.site.output))}`);
    if (site.kind === 'gather' && a.site.capacity > 1)
      out.push(`🌊 ${tw.siteResource(site.resource.name, pct(a.site.capacity))}`);
  }
  if (a.make)
    out.push(
      `🌙 ${a.make.items.map((i) => `${itemEmoji(data, i.item)}${i.qty}`).join(' ')} ${tw.brings(data.regionById[a.make.region]!.name)}`,
    );
  if (a.auto) {
    const names = a.auto.recipes.map((r) => itemEmoji(data, data.recipeById[r]!.output.item));
    out.push(`${names.join('')} ${tw.auto(a.auto.batches)}`);
  }
  for (const e of a.effects)
    if ('add' in e)
      out.push(
        `✨ ${data.statById[e.stat]!.name}${data.statById[e.stat]!.unit ? ` +${e.add}${data.statById[e.stat]!.unit}` : ''}`,
      );
  return out;
}

function Asset({ state, data, asset }: P & { asset: AssetDef }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const own = hasAsset(state, asset.id);
  const resting = state.works.assets[asset.id]?.resting ?? false;
  const block = assetBlock(state, data, asset.id);
  const buy = () => {
    if (rejected(game.dispatch({ type: 'works/buy', assetId: asset.id }))) return;
    say({ message: tw.bought(asset.name), celebrate: true });
  };
  const rest = () => {
    if (rejected(game.dispatch({ type: 'works/rest', assetId: asset.id, resting: !resting })))
      return;
    say(resting ? tw.woke(asset.name) : tw.slept(asset.name));
  };
  return (
    <Detail emoji={asset.emoji} title={asset.name} testId="asset-panel" still>
      <Picture data={data} id={asset.id} look={own ? workLook(state, data, asset.id) : 'done'} />
      <p>{asset.desc}</p>
      <div class="chips">
        {perks(data, asset).map((p) => (
          <Chip key={p} tone="good">
            {p}
          </Chip>
        ))}
        <Chip>🧾 {tw.nightly(formatMoney(asset.upkeep))}</Chip>
      </div>
      {own ? (
        <button type="button" class="button" onClick={rest} data-testid="asset-rest">
          {resting ? `▶️ ${tw.wake}` : `💤 ${tw.sleep}`}
        </button>
      ) : (
        <button
          type="button"
          class="button button--primary button--go"
          disabled={block !== null}
          onClick={buy}
          data-testid="asset-buy"
        >
          {tw.buy(formatMoney(assetPrice(state, data, asset)))}
        </button>
      )}
    </Detail>
  );
}
