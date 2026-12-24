/** 보석 박기(M8-09b): 도구를 고르고, 자리를 고르고, 보석을 누르면 박힌다. 빼면 그대로 돌아온다 */
import { useState } from 'preact/hooks';
import {
  gemBlock,
  gemEffects,
  gemOf,
  gemsIn,
  gemUse,
  pairOf,
  pairRecord,
  scaleGem,
  socketsOf,
} from '../../core/gems';
import { gearPlus } from '../../core/gear';
import { itemCount } from '../../core/selectors';
import type { GameState } from '../../core/state';
import type { Effect, GameData, ToolDef } from '../../data';
import { useGameContext } from '../../store/useGame';
import { text } from '../text.ko';
import { Chip, Detail, Help, Tile, Tiles, useSay } from '../village/kit';
import { plusName } from './smith';

const tg = text.village.smith.gems;

/** 비율이 아니라 그대로 보여 줄 능력치 */
const PLAIN = new Set(['combat.hp', 'luck.all', 'luck.explore', 'combat.dashes']);
/** 켜고 끄는 재주는 수 대신 말로 적는다 */
const SWITCH: Record<string, string> = { 'combat.steady': tg.steady };

/** 보석 효과 한 줄: "공격 +4%" */
export function gemText(data: GameData, e: Effect): string {
  const stat = data.statById[e.stat];
  const name = stat?.name ?? e.stat;
  if (SWITCH[e.stat]) return SWITCH[e.stat]!;
  const pct = (x: number) => `${name} +${Math.round(x * 1000) / 10}%`;
  if ('mul' in e) return pct(e.mul - 1);
  if (stat?.unit === 'ms') return `${name} +${e.add / 1000}초`;
  return PLAIN.has(e.stat) ? `${name} +${e.add}` : pct(e.add);
}

/** 보석 자리가 있는 가진 도구들. 쓰고 있는 것부터 */
export const gemTools = (state: GameState, data: GameData): ToolDef[] => {
  const on = (x: ToolDef) => state.tools.equipped[x.slot] === x.id;
  return data.tools
    .filter((x) => state.tools.owned.includes(x.id))
    .filter((x) => socketsOf(state, data, x) > 0 || gemsIn(state, x.id).length > 0)
    .sort((a, b) => Number(on(b)) - Number(on(a)));
};

export function Gems({ state, data }: { state: GameState; data: GameData }) {
  const tools = gemTools(state, data);
  const [picked, setPicked] = useState(tools[0]?.id ?? '');
  const tool = data.toolById[picked];
  return (
    <section class="stack" data-testid="gems">
      <Tiles label={tg.tools}>
        {tools.map((x) => (
          <Tile
            key={x.id}
            emoji={x.emoji}
            name={plusName(x, gearPlus(state, x.id))}
            sub={
              gemsIn(state, x.id)
                .map((id) => data.itemById[id]?.emoji)
                .join('') || tg.none
            }
            badge={state.tools.equipped[x.slot] === x.id ? text.town.equipped : undefined}
            selected={picked === x.id}
            onPick={() => setPicked(x.id)}
            testId={`gem-tool-${x.id}`}
          />
        ))}
      </Tiles>
      {tool && <Sockets key={tool.id} tool={tool} state={state} data={data} />}
    </section>
  );
}

function Sockets({ tool, state, data }: { tool: ToolDef; state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const gems = gemsIn(state, tool.id);
  const count = Math.max(socketsOf(state, data, tool), gems.length);
  const [seat, setSeat] = useState<number | null>(null);
  // 자리를 고르지 않았으면 첫 빈자리, 다 찼으면 마지막 자리
  const at = Math.min(seat ?? gems.length, gems.length, count - 1);
  const use = gemUse(data, tool);
  const pair = pairOf(data, gems);
  const { natures, pairs } = data.gear.gems;
  const mine = natures.flatMap((n) => n.items).filter((id) => itemCount(state, id) > 0);
  const put = (itemId: string | null) => {
    const events = game.dispatch({ type: 'gear/gem', toolId: tool.id, at, itemId });
    if (rejected(events)) return;
    setSeat(null);
    const done = events.find((e) => e.type === 'gear/gemmed');
    if (done?.type === 'gear/gemmed' && done.pair && itemId)
      say(done.fresh ? tg.found(done.pair) : tg.paired(done.pair));
  };
  const known = pairs.filter((p) => (state.stats[pairRecord(use, p)] ?? 0) > 0);
  const nature = (id: string) => natures.find((n) => n.id === id)!;
  return (
    <Detail emoji={tool.emoji} title={tool.name} testId="gem-panel" still>
      <div class="sockets" role="group" aria-label={tg.sockets}>
        {Array.from({ length: count }, (_, i) => {
          const id = gems[i];
          const gem = id ? gemOf(data, id) : null;
          return (
            <button
              key={i}
              type="button"
              class={`socket${at === i ? ' is-on' : ''}${i > 1 ? ' is-extra' : ''}`}
              {...(gem && { style: { '--gem': gem.nature.color } })}
              aria-pressed={at === i}
              aria-label={id ? data.itemById[id]?.name : tg.empty}
              onClick={() => setSeat(i)}
              data-testid={`socket-${i}`}
            >
              {id ? data.itemById[id]?.emoji : ''}
            </button>
          );
        })}
      </div>
      {pair && (
        <p class="center" data-testid="gem-pair">
          {pair.pair.natures.map((n) => nature(n).emoji).join('')} <strong>{pair.pair.name}</strong>
        </p>
      )}
      {gems.length > 0 && (
        <div class="chips chips--center" data-testid="gem-effects">
          {gemEffects(data, tool, gems).map((e, i) => (
            <Chip key={i} tone="good">
              {gemText(data, e)}
            </Chip>
          ))}
        </div>
      )}
      {gems[at] && (
        <button
          type="button"
          class="button"
          disabled={!!gemBlock(state, data, tool.id, at, null)}
          onClick={() => put(null)}
          data-testid="gem-out"
        >
          {tg.out(data.itemById[gems[at]!]!.name)}
        </button>
      )}
      {mine.length > 0 ? (
        <Tiles label={tg.mine}>
          {mine.map((id) => {
            const { nature: n, power } = gemOf(data, id)!;
            return (
              <Tile
                key={id}
                emoji={data.itemById[id]!.emoji}
                name={data.itemById[id]!.name}
                count={itemCount(state, id)}
                sub={`${n.emoji} ${n[use].map((e) => gemText(data, scaleGem(e, power))).join(' ')}`}
                disabled={!!gemBlock(state, data, tool.id, at, id)}
                onPick={() => put(id)}
                testId={`gem-${id}`}
              />
            );
          })}
        </Tiles>
      ) : (
        <p class="muted center">{tg.noGems}</p>
      )}
      <div class="chips chips--center" data-testid="gem-book">
        <strong>{tg.book(known.length, pairs.length)}</strong>
        {known.map((p) => (
          <Chip key={p.name}>
            {p.natures.map((n) => nature(n).emoji).join('')} {p.name}
          </Chip>
        ))}
      </div>
      <Help>
        {tg.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {gemUse(data, tool) === 'work' && <p>{tg.workHelp}</p>}
      </Help>
    </Detail>
  );
}
