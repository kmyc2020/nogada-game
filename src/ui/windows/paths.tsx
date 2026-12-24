/** 대장간의 갈래와 전설 합치기(M9-20b) */
import { canFuse, isLent, meldBlock, meldCost, specialEffects, toolName } from '../../core/gear';
import { pathSkill, pathsOf, pathTier } from '../../core/paths';
import type { GameState } from '../../core/state';
import type { GameData, ToolDef } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { townText } from '../townText';
import { Chip, effectText, Meter, useSay } from '../village/kit';

interface Props {
  tool: ToolDef;
  state: GameState;
  data: GameData;
  onDone(): void;
}

/** 그 무기 종류의 두 갈래를 나란히 놓고 고른다 */
export function Paths({ tool, state, data, onDone }: Props) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const t = townText.smith.path;
  const { tiers } = data.gear.paths;
  const style = tool.style ?? '';
  return (
    <section class="stack stack--tight" data-testid="paths">
      <h3 class="section-title">🌿 {t.title}</h3>
      <div class="path-pair">
        {pathsOf(data, style).map((x) => {
          const on = state.gear.path[style] === x.id;
          const tier = pathTier(state, data, x.id);
          const skill = pathSkill(state, x.id);
          const next = tiers[tier];
          return (
            <div key={x.id} class={`path-card${on ? ' is-on' : ''}`}>
              <span class="path-card__emoji" aria-hidden="true">
                {x.emoji}
              </span>
              <strong>{x.name}</strong>
              <span class="accent">{'★'.repeat(tier) + '☆'.repeat(tiers.length - tier)}</span>
              <small class="muted">{x.desc}</small>
              <Meter value={skill} max={next ?? skill} label={t.title} tone="good" />
              <small>{next ? t.skill(skill, next) : t.full}</small>
              <button
                type="button"
                class="button"
                disabled={on || !!state.jobs.active}
                onClick={() => {
                  if (rejected(game.dispatch({ type: 'gear/path', pathId: x.id }))) return;
                  onDone();
                  say(t.picked(x.name));
                }}
                data-testid={`pick-${x.id}`}
              >
                {on ? `✔ ${t.now}` : t.pick}
              </button>
            </div>
          );
        })}
      </div>
      <p class="muted small center">{t.help}</p>
    </section>
  );
}

/** 전설 무기의 특별한 힘을 다른 전설로 옮긴다 */
export function Fuse({ tool, state, data, onDone }: Props) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  if (!canFuse(data, tool)) return null;
  const t = townText.smith.fuse;
  const others = state.tools.owned
    .map((id) => data.toolById[id]!)
    .filter((x) => x.id !== tool.id && canFuse(data, x));
  const guest = data.toolById[state.gear.fused[tool.id] ?? ''];
  const powers = (x: ToolDef) =>
    specialEffects(state, data, x).map((e) => <Chip key={e.stat}>{effectText(e, data)}</Chip>);
  const fuse = (guestId: string | null, done: string) => {
    if (rejected(game.dispatch({ type: 'gear/fuse', toolId: tool.id, guestId }))) return;
    onDone();
    say(done);
  };
  return (
    <section class="stack stack--tight" data-testid="fuse">
      <h3 class="section-title">🌗 {t.title}</h3>
      {isLent(state, tool.id) ? (
        <p class="notice">{t.lent}</p>
      ) : guest ? (
        <>
          <p class="notice notice--good" data-testid="fused">
            {guest.emoji} {t.now(toolName(state, guest))}
          </p>
          <div class="chips chips--center">{powers(guest)}</div>
          <button
            type="button"
            class="button button--go"
            disabled={!!meldBlock(state, data, tool.id, null)}
            onClick={() => fuse(null, t.splitDone)}
            data-testid="fuse-split"
          >
            {t.split}
          </button>
        </>
      ) : others.length === 0 ? (
        <p class="muted center">{t.none}</p>
      ) : (
        others.map((x) => {
          const block = meldBlock(state, data, tool.id, x.id);
          return (
            <div key={x.id} class="stack stack--tight">
              <button
                type="button"
                class="button button--go"
                disabled={!!block}
                onClick={() => fuse(x.id, t.done(toolName(state, x)))}
                data-testid={`fuse-${x.id}`}
              >
                {x.emoji} {t.go(toolName(state, x), formatMoney(meldCost(state, data, tool)))}
                {block && <small> · {townText.smith.blocks[block] ?? text.reject[block]}</small>}
              </button>
              <div class="chips chips--center">{powers(x)}</div>
            </div>
          );
        })
      )}
      <p class="muted small center">{t.help}</p>
    </section>
  );
}
