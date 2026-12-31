/** 대장간(M5-03): 무기·갑옷을 사거나 벼리고, 두드려 강화한다. 재료도 판다 */
import { useRef, useState } from 'preact/hooks';
import {
  alloyBlock,
  alloyCost,
  alloyFor,
  alloyOf,
  canAlloy,
  canEngrave,
  engraveBlock,
  engraveCost,
  gearMul,
  gearPlus,
  gearQuality,
  isAwake,
  isLent,
  knowsTrait,
  madeItems,
  bossBeaten,
  makeBlock,
  maxPlus,
  ownEffects,
  smithTier,
  traitOf,
  upgradeBlock,
  toolPrice,
  upgradeCost,
} from '../../core/gear';
import { itemCount } from '../../core/selectors';
import { gemsIn, pairOf } from '../../core/gems';
import { isUnlocked } from '../../core/progression';
import {
  durability,
  gearInUse,
  isBroken,
  mendBlock,
  mendSite,
  repairBlock,
  repairCost,
  wearBand,
  wears,
} from '../../core/repair';
import { hoursLeftOf } from '../../core/time';
import { facilityBatch } from '../../core/workshop';
import { soulIn } from '../../core/soulGear';
import type { GameState } from '../../core/state';
import type { AlloyDef, Effect, GameData, ToolDef } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatKoreanNumber, formatMoney } from '../format';
import { text } from '../text.ko';
import { useJobs } from '../village/jobs';
import {
  foeOfDoor,
  Chip,
  conditionText,
  Detail,
  Help,
  Meter,
  Tabs,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';
import { Awaken } from './awaken';
import { Fuse, Paths } from './paths';
import { Forge, shapedName } from './forge';
import { RestlessSouls, Souls } from './soul';
import { Gems, gemText, gemTools } from './gems';
import { isWorkMade, Needs, Shelves, Supplies } from './tools';

const t = townText.town;
import { PinButton } from '../village/PinNote';
import { takePrefill } from '../village/prefill';
import { townText } from '../townText';

const ts = townText.smith;

/** 장비의 능력치 한 줄(강화·품질 포함). 무기는 공격 배율, 갑옷은 더해지는 체력 */
export function gearPower(
  data: GameData,
  tool: ToolDef,
  plus: number,
  quality: number,
  effects: readonly Effect[] = tool.effects,
): { label: string; value: string } {
  const mul = gearMul(data, tool.slot, plus, quality);
  const e = effects[0]!;
  const stat = data.statById[e.stat]!;
  const base = (stat.default ?? 0) as number;
  // 갑옷의 비율은 체력 전체에 곱해진다(코어 toolEffects와 같은 계산)
  const value = 'add' in e ? (base + e.add) * mul : base * e.mul * mul;
  return { label: stat.name, value: String(Math.round(value * 10) / 10) };
}

export function plusName(state: GameState, data: GameData, tool: ToolDef): string {
  const plus = gearPlus(state, tool.id);
  const name = shapedName(state, data, tool);
  return plus > 0 ? `${name} +${plus}` : name;
}

export function SmithWindow({ state, data }: WindowProps) {
  const [tab, setTab] = useState<string>(() => takePrefill('smith') ?? 'slot.weapon');
  const steelHere = data.supplies.some(
    (s) =>
      s.at === 'smith' &&
      !s.deprecated &&
      (s.made ? isUnlocked(state, data, s.unlock) : smithTier(state, data) > 2),
  );
  const work = data.tools.some((x) => isWorkMade(data, x) && isUnlocked(state, data, x.unlock));
  return (
    <>
      <QuickRepair state={state} data={data} />
      {tab === 'slot.weapon' && <RestlessSouls state={state} data={data} />}
      <Tabs
        tabs={[
          { id: 'slot.weapon', emoji: '🗡️', label: ts.tabs.weapon },
          { id: 'slot.armor', emoji: '🦺', label: ts.tabs.armor },
          { id: 'slot.shield', emoji: '🛡️', label: ts.tabs.shield },
          ...(work ? [{ id: 'work', emoji: '⛏️', label: ts.tabs.work }] : []),
          ...(gemTools(state, data).length > 0
            ? [{ id: 'gems', emoji: '💎', label: ts.tabs.gems }]
            : []),
          ...(steelHere ? [{ id: 'supplies', emoji: '🔩', label: ts.tabs.supplies }] : []),
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'supplies' ? (
        <Supplies state={state} data={data} at="smith" />
      ) : tab === 'gems' ? (
        <Gems state={state} data={data} />
      ) : tab === 'slot.shield' ? (
        <Shelves state={state} data={data} slotId={tab} />
      ) : tab === 'work' ? (
        <Shelves state={state} data={data} only={(x) => isWorkMade(data, x)} />
      ) : (
        <Rack key={tab} state={state} data={data} slotId={tab} />
      )}
    </>
  );
}

/** 쓰고 있는 장비가 닳았으면 창 맨 위에서 바로 고친다(M8-09a) */
function QuickRepair({ state, data }: { state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const worn = Object.keys(data.gear.upgrade.rate)
    .map((slot) => data.toolById[state.tools.equipped[slot] ?? ''])
    .filter((x): x is ToolDef => !!x && durability(state, x.id) < data.gear.repair.bands[0]!.min);
  if (worn.length === 0) return null;
  return (
    <div class="stack stack--tight" data-testid="quick-repair">
      {worn.map((x) => {
        const block = repairBlock(state, data, x.id);
        return (
          <button
            key={x.id}
            type="button"
            class="button"
            disabled={!!block}
            onClick={() => {
              if (!rejected(game.dispatch({ type: 'gear/repair', toolId: x.id })))
                say(text.village.smith.repair.done(x.name));
            }}
            data-testid={`repair-${x.id}`}
          >
            🔧{' '}
            {text.village.smith.repair.quick(
              x.name,
              durability(state, x.id),
              formatMoney(repairCost(state, data, x)!.money),
            )}
            {block && <small> · {text.village.smith.repair.lacking}</small>}
          </button>
        );
      })}
    </div>
  );
}

/** 걸어 둔 장비들. 처음에는 쓰고 있는 것(없으면 가장 싼 것)을 보여 준다 */
function Rack({ state, data, slotId }: { state: GameState; data: GameData; slotId: string }) {
  const max = smithTier(state, data);
  const tools = data.tools
    .filter((x) => x.slot === slotId && (!x.deprecated || state.tools.owned.includes(x.id)))
    .filter((x) => x.tier <= max || state.tools.owned.includes(x.id))
    .sort((a, b) => a.tier - b.tier);
  const [picked, setPicked] = useState(() => state.tools.equipped[slotId] ?? tools[0]?.id ?? '');
  const tool = data.toolById[picked];
  return (
    <section class="stack" data-testid="smith-rack">
      <Tiles label={data.slotById[slotId]?.name ?? ''}>
        {tools.map((x) => {
          const owned = state.tools.owned.includes(x.id);
          const open = isUnlocked(state, data, x.unlock);
          return (
            <Tile
              key={x.id}
              emoji={x.emoji}
              name={plusName(state, data, x)}
              sub={
                !owned
                  ? formatKoreanNumber(toolPrice(state, data, x))
                  : wears(data, x)
                    ? text.village.smith.repair.left(durability(state, x.id))
                    : t.owned
              }
              tone={
                (owned && isBroken(state, x.id)) ||
                (!owned && state.player.money < toolPrice(state, data, x))
                  ? 'down'
                  : 'muted'
              }
              badge={state.tools.equipped[slotId] === x.id ? t.equipped : undefined}
              locked={
                owned
                  ? null
                  : !open
                    ? conditionText(data, x.unlock)
                    : bossBeaten(state, x)
                      ? null
                      : ts.bossFirst(foeOfDoor(data, x.made!.door!))
              }
              selected={picked === x.id}
              onPick={() => setPicked(x.id)}
              testId={`gear-${x.id}`}
            />
          );
        })}
      </Tiles>
      {tool && <GearPanel tool={tool} state={state} data={data} />}
    </section>
  );
}

/** 버릇 새기기(이웃 모루를 다 도우면 열린다, M8-01) */
function Engrave(p: { tool: ToolDef; state: GameState; data: GameData; onDone(): void }) {
  const { tool, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const now = traitOf(state, data, tool.id);
  const { traits } = data.gear.engrave;
  // 지금 새긴 것이 아닌 버릇으로 드는 것이 모자란지 본다
  const other = traits.find((x) => x.id !== now?.id && !x.from)!;
  const cost = engraveCost(state, data, tool, other.id);
  const block = engraveBlock(state, data, tool.id, other.id);
  return (
    <section class="stack stack--tight" data-testid="engrave">
      <h3 class="section-title">🔖 {ts.engrave.title}</h3>
      <Needs state={state} data={data} items={cost.items} testId="engrave-needs" />
      <ul class="plain-list stack stack--tight">
        {traits.map((x) => (
          <li key={x.id} class="trait">
            <span aria-hidden="true" class="trait__emoji">
              {x.emoji}
            </span>
            <span>
              <strong>{x.name}</strong>
              <br />
              <small class="muted">
                {knowsTrait(state, x)
                  ? x.desc
                  : ts.engrave[x.from!.fury ? 'unknownFury' : 'unknown'](
                      foeOfDoor(data, x.from!.door),
                    )}
              </small>
              {knowsTrait(state, x) && x.from && (
                <small class="muted">
                  {' '}
                  {x.from.items
                    .map((i) => {
                      const { emoji, name } = data.itemById[i.item]!;
                      return `${emoji} ${name} ${itemCount(state, i.item)}/${i.qty}`;
                    })
                    .join(' ')}
                </small>
              )}
            </span>
            <button
              type="button"
              class="button"
              disabled={engraveBlock(state, data, tool.id, x.id) !== null}
              onClick={() => {
                const events = game.dispatch({
                  type: 'gear/engrave',
                  toolId: tool.id,
                  traitId: x.id,
                });
                if (rejected(events)) return;
                p.onDone();
                say(ts.engrave.done(tool.name, x.name));
              }}
              data-testid={`engrave-${x.id}`}
            >
              {x.id === now?.id ? '✔' : knowsTrait(state, x) ? formatMoney(cost.money) : '🔒'}
            </button>
          </li>
        ))}
      </ul>
      {block && <p class="muted small center">{ts.blocks[block] ?? text.reject[block]}</p>}
    </section>
  );
}

/** 쇠 섞기(M8-09b, 장인 비법 2단): 쇠를 고르면 힘과 드는 것이 보인다 */
function Alloys(p: { tool: ToolDef; state: GameState; data: GameData; onDone(): void }) {
  const { tool, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const now = alloyOf(state, data, tool.id);
  const [picked, setPicked] = useState<string | null>(null);
  const alloy = data.gear.alloys.list.find((x) => x.id === picked);
  const cost = alloy && alloyCost(state, data, tool, alloy);
  const block = alloy && alloyBlock(state, data, tool.id, alloy.id);
  const power = (x: AlloyDef) =>
    alloyFor(data, tool, x)
      .map((e) => gemText(data, e))
      .join(' ');
  return (
    <section class="stack stack--tight" data-testid="alloys">
      <h3 class="section-title">⚗️ {ts.alloy.title}</h3>
      <Tiles label={ts.alloy.title}>
        {data.gear.alloys.list.map((x) => (
          <Tile
            key={x.id}
            emoji={x.emoji}
            name={x.name}
            sub={power(x)}
            badge={x.id === now?.id ? '✔' : undefined}
            selected={picked === x.id}
            onPick={() => setPicked(x.id)}
            testId={`alloy-${x.id}`}
          />
        ))}
      </Tiles>
      {alloy && cost && (
        <>
          <p class="muted center">{alloy.desc}</p>
          <Needs state={state} data={data} items={cost.items} testId="alloy-needs" />
          <button
            type="button"
            class="button button--go"
            disabled={!!block}
            onClick={() => {
              const events = game.dispatch({
                type: 'gear/alloy',
                toolId: tool.id,
                alloyId: alloy.id,
              });
              if (rejected(events)) return;
              p.onDone();
              say(ts.alloy.done(tool.name, alloy.name));
            }}
            data-testid="alloy-go"
          >
            ⚗️ {ts.alloy.go(alloy.name, formatMoney(cost.money))}
          </button>
          {block && block !== 'already-done' && (
            <p class="muted small center">{ts.blocks[block] ?? text.reject[block]}</p>
          )}
        </>
      )}
    </section>
  );
}

/** 내구도와 고치기(M8-09a): 맡기거나, 솔재에서는 제 화덕에서 직접 벼린다 */
function Repair(p: { tool: ToolDef; state: GameState; data: GameData; onDone(): void }) {
  const { tool, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const jobs = useJobs();
  const tr = text.village.smith.repair;
  const left = durability(state, tool.id);
  const band = wearBand(data, left);
  const cost = repairCost(state, data, tool);
  const block = repairBlock(state, data, tool.id);
  const byHand = repairCost(state, data, tool, true);
  const { hand, keen } = data.gear.repair;
  const { workshop } = data.jobs;
  const forge =
    state.player.regionId === hand.region &&
    isUnlocked(state, data, workshop.unlock) &&
    facilityBatch(state, data, hand.facility) > 0;
  const noTime = hoursLeftOf(state, data) < workshop.round.hours;
  const sharp = state.gear.keen[tool.id] ?? 0;
  const spare = state.tools.equipped[tool.slot] === tool.id && gearInUse(state, data, tool.slot);
  return (
    <section class="stack stack--tight" data-testid="repair">
      <div class="plus-row">
        <span>{tr.title}</span>
        <Meter value={left} max={100} label={tr.title} tone={left < 40 ? 'warn' : 'good'} />
        <strong data-testid="gear-durability">
          {left} · {band.name}
        </strong>
      </div>
      {sharp > 0 && (
        <p class="notice notice--good" data-testid="gear-keen">
          ✨ {tr.keen(sharp)}
        </p>
      )}
      {left === 0 ? (
        <p class="notice notice--warn">
          💔 {tr.broken}
          {spare && spare.id !== tool.id && ` ${tr.spare(spare.name)}`}
        </p>
      ) : (
        band.mul < 1 && <p class="notice notice--warn">⚠️ {tr.weak(band.mul)}</p>
      )}
      {cost && byHand && (
        <>
          <Needs state={state} data={data} items={cost.items} testId="repair-needs" />
          <div class="button-row">
            <button
              type="button"
              class={`button button--go${left < 40 ? ' button--primary' : ''}`}
              disabled={!!block}
              onClick={() => {
                if (rejected(game.dispatch({ type: 'gear/repair', toolId: tool.id }))) return;
                p.onDone();
                say(tr.done(tool.name));
              }}
              data-testid="gear-repair"
            >
              🔧 {tr.go(formatMoney(cost.money))}
            </button>
            {forge && (
              <button
                type="button"
                class="button button--go"
                disabled={jobs.busy || noTime || !!mendBlock(state, data, tool)}
                onClick={() => jobs.start(workshop.id, mendSite(tool.id))}
                data-testid="gear-mend"
              >
                🔥 {tr.mend(formatMoney(byHand.money), workshop.round.hours)}
              </button>
            )}
          </div>
          {forge && <p class="muted small center">{tr.mendHelp(keen.outings)}</p>}
          {block && block !== 'wrong-region' && (
            <p class="muted small center" data-testid="repair-block">
              {ts.blocks[block] ?? text.reject[block]}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function GearPanel({ tool, state, data }: { tool: ToolDef; state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const anvil = useRef<HTMLDivElement>(null);
  const owned = state.tools.owned.includes(tool.id);
  const equipped = state.tools.equipped[tool.slot] === tool.id;
  const plus = gearPlus(state, tool.id);
  const quality = gearQuality(state, tool.id);
  const own = ownEffects(state, data, tool);
  const awake = isAwake(state, tool.id);
  const power = gearPower(data, tool, plus, quality, own);
  const trait = traitOf(state, data, tool.id);
  const alloy = alloyOf(state, data, tool.id);
  const soul = soulIn(state, data, tool.id);
  const price = toolPrice(state, data, tool);
  const next = owned ? upgradeCost(state, data, tool, plus) : null;
  // 다 두드린 뒤에는 해 조각이 있을 때만
  const cost = next?.past && itemCount(state, next.items[0]!.itemId) === 0 ? null : next;
  const made = madeItems(tool);
  const unlocked = isUnlocked(state, data, tool.unlock);
  const busy = !!state.jobs.active;

  /** 모루를 두드리는 짧은 그림(효과만, 결과는 바로 정해진다) */
  const hammer = () => {
    const el = anvil.current;
    if (!el) return;
    el.classList.remove('is-hit');
    void el.offsetWidth;
    el.classList.add('is-hit');
  };
  const buy = () => {
    const events = game.dispatch({ type: 'tool/buy', toolId: tool.id, equip: true });
    if (rejected(events)) return;
    hammer();
    const bought = events.find((e) => e.type === 'tool/bought');
    const q = bought?.type === 'tool/bought' ? (bought.quality ?? 0) : 0;
    say(q > 0 ? ts.madeGood(tool.name, data.market.quality[q]?.name ?? '') : ts.made(tool.name));
  };
  const equip = () => {
    if (!rejected(game.dispatch({ type: 'tool/equip', toolId: tool.id })))
      say(ts.equipped(tool.name));
  };
  const upgrade = () => {
    if (rejected(game.dispatch({ type: 'gear/upgrade', toolId: tool.id }))) return;
    hammer();
    say(ts.upgraded(tool.name, plus + 1));
  };

  const buyBlock = makeBlock(state, data, tool);
  const upBlock = owned ? upgradeBlock(state, data, tool.id) : null;
  return (
    <Detail emoji={tool.emoji} title={plusName(state, data, tool)} testId="gear-panel" still>
      <div class="anvil" ref={anvil} aria-hidden="true">
        <span class="anvil__gear">{tool.emoji}</span>
        <span class="anvil__hammer">🔨</span>
        <span class="anvil__spark">✨</span>
      </div>
      <p class="muted center">{awake ? tool.awake!.desc : tool.desc}</p>
      <div class="chips chips--center">
        {awake && (
          <Chip tone="good" testId="gear-awake">
            🌠 {ts.awaken.now}
          </Chip>
        )}
        <Chip tone="good" testId="gear-power">
          {power.label} <strong>{power.value}</strong>
          {cost && ` → ${gearPower(data, tool, plus + 1, quality, own).value}`}
        </Chip>
        {quality > 0 && <Chip>⭐ {data.market.quality[quality]?.name}</Chip>}
        {gemsIn(state, tool.id).length > 0 && (
          <Chip testId="gear-gems">
            {gemsIn(state, tool.id)
              .map((id) => data.itemById[id]?.emoji)
              .join('')}{' '}
            {pairOf(data, gemsIn(state, tool.id))?.pair.name}
          </Chip>
        )}
        {soul && (
          <Chip tone="good" testId="gear-soul">
            {soul.emoji} {soul.name}
          </Chip>
        )}
        {alloy && (
          <Chip testId="gear-alloy">
            {alloy.emoji} {alloy.name}
          </Chip>
        )}
        {trait && (
          <Chip tone="good" testId="gear-trait">
            {trait.emoji} {trait.name}
          </Chip>
        )}
      </div>
      <PinButton pin={{ kind: owned ? 'plus' : 'tool', id: tool.id }} />
      {owned ? (
        <>
          <div class="plus-row">
            <span>{ts.plus}</span>
            <Meter
              value={Math.min(plus, maxPlus(data))}
              max={maxPlus(data)}
              label={ts.plus}
              tone="good"
            />
            <strong data-testid="gear-plus">
              {plus > maxPlus(data) ? `🌞 +${plus}` : `${plus}/${maxPlus(data)}`}
            </strong>
          </div>
          {wears(data, tool) && <Repair tool={tool} state={state} data={data} onDone={hammer} />}
          {cost && <Needs state={state} data={data} items={cost.items} />}
          <div class="button-row">
            {!equipped && (
              <button
                type="button"
                class="button"
                disabled={busy || isLent(state, tool.id)}
                onClick={equip}
                data-testid="gear-equip"
              >
                {t.equip}
              </button>
            )}
            {cost ? (
              <button
                type="button"
                class="button button--primary button--go"
                disabled={!!upBlock}
                onClick={upgrade}
                data-testid="gear-upgrade"
              >
                🔨 {cost.past ? ts.past(plus + 1) : ts.upgrade(plus + 1, formatMoney(cost.money))}
              </button>
            ) : (
              <p class="center accent">🌟 {ts.maxed}</p>
            )}
          </div>
          {!cost && state.fields.abyss > 0 && <p class="muted small center">{ts.pastHint}</p>}
          {upBlock && upBlock !== 'max-plus' && (
            <p class="muted small center" data-testid="gear-block">
              {ts.blocks[upBlock] ?? text.reject[upBlock]}
            </p>
          )}
          {tool.slot === data.gear.forge.slot && (
            <Souls key={`soul.${tool.id}`} tool={tool} state={state} data={data} onDone={hammer} />
          )}
          {tool.slot === data.gear.forge.slot && (
            <Paths tool={tool} state={state} data={data} onDone={hammer} />
          )}
          {tool.slot === data.gear.forge.slot && (
            <Forge key={tool.id} tool={tool} state={state} data={data} onDone={hammer} />
          )}
          <Awaken tool={tool} state={state} data={data} onDone={hammer} />
          <Fuse tool={tool} state={state} data={data} onDone={hammer} />
          {tool.slot === data.gear.engrave.slot && canEngrave(state, data) && (
            <Engrave tool={tool} state={state} data={data} onDone={hammer} />
          )}
          {canAlloy(state, data) && (
            <Alloys key={tool.id} tool={tool} state={state} data={data} onDone={hammer} />
          )}
        </>
      ) : !unlocked ? (
        <p class="notice">🔒 {conditionText(data, tool.unlock)}</p>
      ) : !bossBeaten(state, tool) ? (
        <>
          <Needs state={state} data={data} items={made} />
          <p class="notice" data-testid="boss-first">
            🔒 {ts.bossFirst(foeOfDoor(data, tool.made!.door!))}
          </p>
        </>
      ) : (
        <>
          <Needs state={state} data={data} items={made} />
          <button
            type="button"
            class="button button--primary button--go"
            disabled={busy || !!buyBlock || state.player.money < price}
            onClick={buy}
            data-testid="gear-buy"
          >
            {made.length > 0 ? '🔨' : '🛒'}{' '}
            {(made.length > 0 ? ts.make : ts.buy)(formatMoney(price))}
          </button>
          {(buyBlock || state.player.money < price) && (
            <p class="muted small center" data-testid="gear-block">
              {buyBlock ? (ts.blocks[buyBlock] ?? text.reject[buyBlock]) : t.noMoney}
            </p>
          )}
        </>
      )}
      <Help>
        {ts.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
    </Detail>
  );
}
