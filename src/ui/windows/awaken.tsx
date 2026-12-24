/** 전설 장비 깨우기(M8-06d): 초전설 재료 하나를 골라 바로 깨운다 */
import { awakenBlock, awakenItems, isAwake, isGear } from '../../core/gear';
import { itemCount } from '../../core/selectors';
import type { GameState } from '../../core/state';
import type { GameData, ToolDef } from '../../data';
import { useGameContext } from '../../store/useGame';
import { text } from '../text.ko';
import { foeOfDoor, useSay } from '../village/kit';
import { PinButton } from '../village/PinNote';
import { townText } from '../townText';

const t = townText.smith.awaken;

export function Awaken(p: { tool: ToolDef; state: GameState; data: GameData; onDone?(): void }) {
  const { tool, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  if (!tool.awake || isAwake(state, tool.id)) return null;
  const { name, desc } = tool.awake;
  const mine = awakenItems(data).filter((x) => itemCount(state, x.id) > 0);
  const door = tool.made?.door;
  const { base, sky } = data.gear.awake.drop;
  const missed = state.gear.awakeMiss[tool.id] ?? 0;
  const pct = (n: number) => Math.min(100, n + missed);
  return (
    <section class="stack stack--tight" data-testid="awaken">
      <h3 class="section-title">🌠 {t.title}</h3>
      <p>
        <strong>{t.next(name)}</strong>
        <br />
        <small class="muted">{desc}</small>
      </p>
      <PinButton pin={{ kind: 'awake', id: tool.id }} />
      {mine.length === 0 ? (
        <p class="notice" data-testid="awaken-none">
          {t.none} {t.clues}
        </p>
      ) : (
        <>
          <p class="muted small">{t.help}</p>
          {mine.map((x) => {
            const block = awakenBlock(state, data, tool.id, x.id);
            return (
              <button
                key={x.id}
                type="button"
                class="button button--go"
                disabled={!!block}
                onClick={() => {
                  const events = game.dispatch({
                    type: 'gear/awaken',
                    toolId: tool.id,
                    itemId: x.id,
                  });
                  if (rejected(events)) return;
                  p.onDone?.();
                  say(t.done(name));
                }}
                data-testid={`awaken-${x.id}`}
              >
                {x.emoji} {t.go(x.name)} <small>×{itemCount(state, x.id)}</small>
                {block && <small> · {townText.smith.blocks[block] ?? text.reject[block]}</small>}
              </button>
            );
          })}
        </>
      )}
      {door && isGear(data, tool) && (
        <p class="muted small">{t.byBoss(foeOfDoor(data, door), pct(base), pct(sky))}</p>
      )}
    </section>
  );
}
