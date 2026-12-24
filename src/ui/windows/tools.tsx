/** 도구점: 진열대에서 도구를 골라 산다. 소모품은 옆 탭 */
import { useState } from 'preact/hooks';
import {
  bossBeaten,
  madeItems,
  makeBlock,
  smithTier,
  toolPrice,
  type Ingredient,
  isAwake,
  ownEffects,
  toolName,
} from '../../core/gear';
import { isUnlocked, priced } from '../../core/progression';
import { STAT } from '../../core/statIds';
import { itemCount } from '../../core/selectors';
import type { GameState } from '../../core/state';
import type { GameData, ToolDef } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatKoreanNumber, formatMoney } from '../format';
import { text } from '../text.ko';
import {
  foeOfDoor,
  Amount,
  Chip,
  conditionText,
  Detail,
  effectText,
  Help,
  itemEmoji,
  Tabs,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';

import { PinButton } from '../village/PinNote';
import { Awaken } from './awaken';
import { Wardrobe } from './wardrobe';
import { townText } from '../townText';

const t = townText.town;
const tt = text.village.tools;

/** 도구 칸·소모품을 쓰는 노가다: 데이터의 노가다 이름(없으면 모든 노가다) */
function usedFor(jobId: string | undefined, data: GameData): string {
  const job = jobId ? data.jobById[jobId] : undefined;
  return job ? t.usedFor(`${job.emoji} ${job.name}`) : t.usedForAll;
}

/** 진열대에 놓일 도구(더 안 파는 것은 가진 사람에게만) */
const shelf = (state: GameState, data: GameData, slotId: string) =>
  data.tools
    .filter((x) => x.slot === slotId && (!x.deprecated || state.tools.owned.includes(x.id)))
    .sort((a, b) => a.tier - b.tier);

export function ToolsWindow({ state, data }: WindowProps) {
  const [tab, setTab] = useState<'tools' | 'wear' | 'supplies'>('tools');
  return (
    <>
      <Tabs
        tabs={[
          { id: 'tools', emoji: '🔨', label: tt.tabs.tools },
          { id: 'wear', emoji: '👕', label: tt.tabs.wear },
          { id: 'supplies', emoji: '🧨', label: tt.tabs.supplies },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'tools' ? (
        <Shelves state={state} data={data} />
      ) : tab === 'wear' ? (
        <Wardrobe state={state} data={data} />
      ) : (
        <Supplies state={state} data={data} />
      )}
    </>
  );
}

/** 재료를 가져가면 만들어 주는 작업 도구인지(대장간의 '작업 도구' 탭, M8-09a) */
export const isWorkMade = (data: GameData, x: ToolDef) =>
  !!x.made && !data.slotById[x.slot]?.gear && !data.slotById[x.slot]?.optional;

/** 드는 재료와 가진 수 */
export function Needs(p: {
  state: GameState;
  data: GameData;
  items: Ingredient[];
  testId?: string;
}) {
  const { state, data, items } = p;
  if (items.length === 0) return null;
  return (
    <div class="chips" data-testid={p.testId ?? 'gear-needs'}>
      {items.map((i) => {
        const have = itemCount(state, i.itemId);
        return (
          <Chip key={i.itemId} tone={have >= i.qty ? 'good' : 'warn'}>
            {itemEmoji(data, i.itemId)} {data.itemById[i.itemId]?.name} {have}/{i.qty}
          </Chip>
        );
      })}
    </div>
  );
}

export function Shelves(p: {
  state: GameState;
  data: GameData;
  /** 대장간에서는 재료로 만드는 것만 보인다 */
  only?: (tool: ToolDef) => boolean;
  /** 벗어 둘 수 있는 칸 하나만(방패) */
  slotId?: string;
}) {
  const { state, data, only = () => true, slotId } = p;
  const [picked, setPicked] = useState<string | null>(
    (slotId && state.tools.equipped[slotId]) || null,
  );
  const tool = picked ? data.toolById[picked] : undefined;
  return (
    <section class="stack" data-testid="tool-shop">
      {data.slots
        .filter((slot) => (slotId ? slot.id === slotId : !slot.gear && !slot.optional))
        .map((slot) => {
          const tools = shelf(state, data, slot.id).filter(only);
          if (tools.length === 0) return null;
          return (
            <div key={slot.id} class="shelf" data-testid={`tool-slot-${slot.id}`}>
              <h3 class="shelf__title">
                {slot.name} <span class="muted">{usedFor(slot.job, data)}</span>
              </h3>
              <Tiles label={slot.name}>
                {tools.map((x) => {
                  const owned = state.tools.owned.includes(x.id);
                  const equipped = state.tools.equipped[x.slot] === x.id;
                  const open = isUnlocked(state, data, x.unlock);
                  return (
                    <Tile
                      key={x.id}
                      emoji={x.emoji}
                      name={toolName(state, x)}
                      sub={owned ? t.owned : formatKoreanNumber(toolPrice(state, data, x))}
                      tone={
                        !owned && state.player.money < toolPrice(state, data, x) ? 'down' : 'muted'
                      }
                      badge={equipped ? t.equipped : undefined}
                      locked={!owned && !open ? conditionText(data, x.unlock) : null}
                      selected={picked === x.id}
                      onPick={() => setPicked(x.id)}
                      testId={`tool-${x.id}`}
                    />
                  );
                })}
              </Tiles>
              {tool?.slot === slot.id && (
                <ToolPanel tool={tool} state={state} data={data} slotDesc={slot.desc} />
              )}
            </div>
          );
        })}
    </section>
  );
}

function ToolPanel({
  tool,
  state,
  data,
  slotDesc,
}: {
  tool: ToolDef;
  state: GameState;
  data: GameData;
  slotDesc: string;
}) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const owned = state.tools.owned.includes(tool.id);
  const equipped = state.tools.equipped[tool.slot] === tool.id;
  const unlocked = isUnlocked(state, data, tool.unlock);
  const price = toolPrice(state, data, tool);
  const short = price - state.player.money;
  const busy = !!state.jobs.active;
  const block = makeBlock(state, data, tool);
  const buy = () => {
    if (!rejected(game.dispatch({ type: 'tool/buy', toolId: tool.id, equip: true })))
      say(t.bought(tool.name));
  };
  const equip = () => {
    if (!rejected(game.dispatch({ type: 'tool/equip', toolId: tool.id })))
      say(t.equippedNotice(tool.name));
  };
  return (
    <Detail emoji={tool.emoji} title={toolName(state, tool)} testId="tool-panel">
      <p data-testid="tool-desc">{isAwake(state, tool.id) ? tool.awake!.desc : tool.desc}</p>
      <div class="chips" data-testid="tool-effects">
        {ownEffects(state, data, tool).map((e) => (
          <Chip key={e.stat} tone="good">
            {effectText(e, data)}
          </Chip>
        ))}
      </div>
      <PinButton pin={{ kind: 'tool', id: tool.id }} />
      {owned && <Awaken tool={tool} state={state} data={data} />}
      {equipped && data.slotById[tool.slot]?.optional ? (
        <button
          type="button"
          class="button button--go"
          disabled={busy}
          onClick={() => {
            if (!rejected(game.dispatch({ type: 'tool/unequip', slotId: tool.slot })))
              say(t.unequipped(tool.name));
          }}
          data-testid="tool-unequip"
        >
          ✅ {t.unequip}
        </button>
      ) : equipped ? (
        <p class="center accent" data-testid="tool-equipped">
          ✅ {t.equipped}
        </p>
      ) : owned ? (
        <button
          type="button"
          class="button button--primary button--go"
          disabled={busy}
          onClick={equip}
          data-testid="tool-equip"
        >
          {t.equip}
        </button>
      ) : !unlocked ? (
        <p class="notice" data-testid="tool-locked">
          🔒 {conditionText(data, tool.unlock)}
        </p>
      ) : (
        <>
          <Needs state={state} data={data} items={madeItems(tool)} testId="tool-needs" />
          {!bossBeaten(state, tool) ? (
            <p class="notice" data-testid="boss-first">
              🔒 {townText.smith.bossFirst(foeOfDoor(data, tool.made!.door!))}
            </p>
          ) : block === 'wrong-region' ? (
            <p class="notice" data-testid="tool-made-at">
              🔨 {townText.smith.madeAt(data.regionById[tool.made!.region]!.name)}
            </p>
          ) : (
            <button
              type="button"
              class="button button--primary button--go"
              disabled={short > 0 || busy || !!block}
              onClick={buy}
              data-testid="tool-buy"
            >
              {block
                ? text.reject[block]
                : short > 0
                  ? `${t.noMoney} (−${formatMoney(short)})`
                  : tool.made
                    ? `🔨 ${townText.smith.make(formatMoney(price))}`
                    : t.buy(formatMoney(price))}
            </button>
          )}
        </>
      )}
      <Help>
        <p data-testid="slot-desc">{slotDesc}</p>
        <p>{t.shopHelp}</p>
      </Help>
    </Detail>
  );
}

/** 소모품(화약·미끼 등) */
export function Supplies({
  state,
  data,
  at,
}: {
  state: GameState;
  data: GameData;
  /** 대장간·밭에서만 다루는 것 */
  at?: 'smith' | 'farm';
}) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  // 만들어 파는 쇠는 큰 대장간(솔재)에만 있다
  const supplies = data.supplies.filter(
    (s) => !s.deprecated && s.at === at && (at !== 'smith' || s.made || smithTier(state, data) > 2),
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const sp = supplies.find((s) => s.item === picked);
  const item = sp && data.itemById[sp.item];
  const costOf = (price: number) => priced(state, data, STAT.priceSupplies, price);
  const each = sp ? costOf(sp.price) : 1;
  const made = sp?.made;
  const makeable = made
    ? Math.min(...made.inputs.map((i) => Math.floor(itemCount(state, i.item) / i.qty)))
    : 99;
  const max = Math.max(1, Math.min(99, Math.floor(state.player.money / each), makeable));
  const n = Math.min(max, Math.max(1, qty));
  const buy = () => {
    if (!sp || !item) return;
    if (!rejected(game.dispatch({ type: 'supply/buy', itemId: sp.item, qty: n })))
      say((made ? t.madeSupply : t.boughtSupply)(item.name, n * (made?.batch ?? 1)));
  };
  return (
    <section class="stack" data-testid="supply-shop">
      <Tiles label={t.suppliesTitle}>
        {supplies.map((s) => {
          const it = data.itemById[s.item]!;
          const have = itemCount(state, s.item);
          return (
            <Tile
              key={s.item}
              emoji={it.emoji}
              name={it.name}
              {...(have > 0 && { count: have })}
              sub={formatKoreanNumber(costOf(s.price))}
              tone="muted"
              locked={isUnlocked(state, data, s.unlock) ? null : conditionText(data, s.unlock)}
              selected={picked === s.item}
              onPick={() => {
                setPicked(s.item);
                setQty(1);
              }}
              testId={`supply-${s.item}`}
            />
          );
        })}
      </Tiles>
      {sp && item && (
        <Detail emoji={item.emoji} title={item.name} testId="supply-panel">
          <p data-testid="supply-desc">{sp.desc}</p>
          <p class="muted">
            {usedFor(sp.job, data)} ·{' '}
            <span data-testid="supply-have">{t.haveQty(itemCount(state, sp.item))}</span>
          </p>
          {isUnlocked(state, data, sp.unlock) ? (
            <>
              {made && (
                <div class="chips" data-testid="supply-inputs">
                  {made.inputs.map((i) => {
                    const have = itemCount(state, i.item);
                    return (
                      <Chip key={i.item} tone={have >= i.qty * n ? 'good' : 'warn'}>
                        {data.itemById[i.item]!.emoji} {data.itemById[i.item]!.name} {have}/
                        {i.qty * n}
                      </Chip>
                    );
                  })}
                </div>
              )}
              <Amount
                value={n}
                max={max}
                onChange={setQty}
                label={townText.market.buyQtyLabel}
                testId="supply-qty"
              />
              <button
                type="button"
                class="button button--primary button--go"
                disabled={!!state.jobs.active || state.player.money < each * n || makeable < 1}
                onClick={buy}
                data-testid="supply-buy"
              >
                {made
                  ? t.makeSupply(n * made.batch, formatMoney(each * n))
                  : t.buySupply(n, formatMoney(each * n))}
              </button>
            </>
          ) : (
            <p class="notice">🔒 {conditionText(data, sp.unlock)}</p>
          )}
        </Detail>
      )}
    </section>
  );
}
