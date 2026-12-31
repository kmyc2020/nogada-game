/** 보스의 넋(M9-105): 대장간에서 넋을 이겨 무기에 넣고, 이긴 넋은 공짜로 옮기고 뺀다 */
import { useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { soulBlock, soulGot, soulHand, soulHome, soulTamed } from '../../core/soulGear';
import type { GameState } from '../../core/state';
import type { GameData, SoulDef, ToolDef } from '../../data';
import type { SmithPlan } from '../../minigames/soul';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { withHow, withOne } from '../howText';
import { soulText } from '../soulText';
import { text } from '../text.ko';
import { foeOfDoor, useSay } from '../village/kit';
import { shapedName } from './forge';

const t = soulText.smith;

const restless = (state: GameState, data: GameData) =>
  data.gear.souls.filter((x) => soulGot(state, x) && !soulTamed(state, x));

/** 아직 못 이긴 넋이 있으면 창 맨 위에서 알린다 */
export function RestlessSouls({ state, data }: { state: GameState; data: GameData }) {
  const wild = restless(state, data);
  if (wild.length === 0) return null;
  return (
    <button
      type="button"
      class="button soul-call"
      onClick={() =>
        document.querySelector('[data-testid="souls"]')?.scrollIntoView({ block: 'center' })
      }
      data-testid="souls-restless"
    >
      <span class="soul-jar">🏺</span> {t.restless(wild.map((x) => x.name).join('·'))}
    </button>
  );
}

export function Souls(p: { tool: ToolDef; state: GameState; data: GameData; onDone(): void }) {
  const { tool, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [plan, setPlan] = useState<(SmithPlan & { def: SoulDef }) | null>(null);
  const souls = data.gear.souls;
  const got = souls.filter((x) => soulGot(state, x));
  const hand = soulHand(tool);
  const fresh = !souls.some((x) => soulTamed(state, x));
  if (got.length === 0) return null;

  const open = (def: SoulDef, yard: boolean) =>
    setPlan({
      seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      soul: def.kit,
      hand: hand!,
      yard,
      def,
    });
  const put = (def: SoulDef | null, line: () => string) => {
    const soulId = def?.id ?? null;
    if (rejected(game.dispatch({ type: 'gear/soul', toolId: tool.id, soulId }))) return;
    p.onDone();
    say(line());
  };
  const named = (def: SoulDef) => {
    const now = structuredClone(state);
    now.gear.soulOf[tool.id] = def.id;
    return shapedName(now, data, tool);
  };
  const end = (won: boolean) => {
    const { def, yard } = plan!;
    setPlan(null);
    if (yard) return;
    if (!won) return say(t.left);
    if (rejected(game.dispatch({ type: 'gear/soul-won', toolId: tool.id, soulId: def.id }))) return;
    p.onDone();
    say(t.forged(named(def)));
  };

  return (
    <section class="stack stack--tight" data-testid="souls">
      <h3 class="section-title">🏺 {t.title}</h3>
      {fresh ? (
        <ul class="plain-list soul-talk">
          {t.first.map(([who, line]) => (
            <li key={line}>
              <strong>{who}</strong> {line}
            </li>
          ))}
        </ul>
      ) : null}
      <p class="muted small center">{hand ? t.intro : t.bow}</p>
      <ul class="plain-list stack stack--tight">
        {souls.map((x) => {
          const tamed = soulTamed(state, x);
          const home = soulHome(state, x.id);
          const here = home === tool.id;
          const block = soulBlock(state, data, tool.id, here ? null : x.id, !tamed);
          const have = soulGot(state, x);
          return (
            <li key={x.id} class={`trait soul${here ? ' is-on' : ''}`} data-testid={`row-${x.id}`}>
              <span aria-hidden="true" class={`trait__emoji${have && !tamed ? ' soul-jar' : ''}`}>
                {have ? x.emoji : '🏺'}
              </span>
              <span>
                <strong>{x.name}</strong>{' '}
                {have && (
                  <small class={tamed ? 'accent' : 'muted'}>
                    {!tamed
                      ? t.wild
                      : here
                        ? t.here
                        : home
                          ? t.at(shapedName(state, data, data.toolById[home]!))
                          : t.mine}
                  </small>
                )}
                <br />
                <small class="muted">{have ? x.desc : t.locked(foeOfDoor(data, x.door))}</small>
              </span>
              {have && hand && (
                <button
                  type="button"
                  class={`button${tamed ? '' : ' button--primary'}`}
                  disabled={!!block}
                  onClick={() =>
                    !tamed
                      ? open(x, false)
                      : here
                        ? put(null, () => t.taken(x.name))
                        : put(x, () => t.forged(named(x)))
                  }
                  data-testid={`${tamed ? 'put' : 'fight'}-${x.id}`}
                >
                  {!tamed ? `⚒️ ${t.fight}` : here ? t.take : home ? t.move : t.put}
                </button>
              )}
              {here && (
                <button
                  type="button"
                  class="button soul__swing"
                  disabled={!!state.jobs.active}
                  onClick={() => open(x, true)}
                  data-testid="soul-swing"
                >
                  🌾 {t.swing}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {state.jobs.active && <p class="muted small center">{text.reject['job-in-progress']}</p>}
      {!fresh && <p class="muted small center">{t.free}</p>}
      {plan && (
        <ScenePlayer
          key={plan.seed}
          scene={(s) => s.smithMinigame}
          plan={plan}
          labels={{
            ...(plan.yard
              ? soulText.labels
              : fresh
                ? withHow(soulText.labels, 'soul', true)
                : withOne(soulText.labels, 'soul', [
                    plan.soul === 'tusk' ? 'hail' : `hail.${plan.soul}`,
                    `soul.0.${plan.soul}`,
                  ])),
            forged: named(plan.def),
          }}
          title={t.title}
          help={soulText.help}
          fluid
          onFinish={(r) => end(r.won)}
        />
      )}
    </section>
  );
}
