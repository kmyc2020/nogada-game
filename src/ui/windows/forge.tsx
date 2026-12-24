/** 달구고 두드리기(M9-20a): 무기 하나를 직접 두드려 모양을 잡고, 있던 모양과 견줘 고른다 */
import { useState } from 'preact/hooks';
import {
  forgeBlock,
  forgeCost,
  forgedShape,
  forgeSeed,
  shapeMods,
  shapeWord,
  toolShape,
  type Shape,
  type Strike,
} from '../../core/forge';
import { toolName } from '../../core/gear';
import type { GameState } from '../../core/state';
import type { GameData, ToolDef } from '../../data';
import type { ForgePlan } from '../../minigames/forge';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { forgeText as t } from '../forgeText';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { townText } from '../townText';
import { Chip, useSay } from '../village/kit';
import { Needs } from './tools';

/** 모양 말을 붙인 무기 이름 */
export function shapedName(state: GameState, data: GameData, tool: ToolDef, shape?: Shape): string {
  const word = shapeWord(data, shape ?? toolShape(state, tool.id));
  return word ? `${word} ${toolName(state, tool)}` : toolName(state, tool);
}

/** 모양이 붙인 힘 */
export function ShapeChips({ data, shape }: { data: GameData; shape: Shape | null }) {
  const mods = shapeMods(data, shape);
  if (!mods) return <Chip>{t.noPower}</Chip>;
  return (
    <>
      {(['heavy', 'light', 'reach'] as const)
        .filter((k) => mods[k] > 1)
        .map((k) => (
          <Chip key={k} tone="good">
            {t.power[k]} +{Math.round((mods[k] - 1) * 100)}%
          </Chip>
        ))}
    </>
  );
}

function ShapeCard(p: { data: GameData; title: string; name: string; shape: Shape | null }) {
  return (
    <div class="forge-card">
      <small class="muted">{p.title}</small>
      <strong>{p.name}</strong>
      <span>
        {p.data.gear.forge.ways
          .map((w, i) => `${w.emoji}${'★'.repeat(p.shape?.[i] ?? 0) || '–'}`)
          .join('  ')}
      </span>
      <div class="chips chips--center">
        <ShapeChips data={p.data} shape={p.shape} />
      </div>
    </div>
  );
}

export function Forge(p: { tool: ToolDef; state: GameState; data: GameData; onDone(): void }) {
  const { tool, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [plan, setPlan] = useState<ForgePlan | null>(null);
  const [made, setMade] = useState<{ strikes: Strike[]; shape: Shape } | null>(null);
  const { forge } = data.gear;
  const cost = forgeCost(state, data, tool);
  const block = forgeBlock(state, data, tool.id);
  const now = toolShape(state, tool.id);

  const finish = (strikes: Strike[]) => {
    const seed = plan!.seed;
    setPlan(null);
    // 한 번도 치지 않고 나왔으면 값을 치르지 않는다
    if (strikes.length > 0) setMade({ strikes, shape: forgedShape(forge, seed, strikes) });
  };
  const settle = (keep: boolean) => {
    if (!made) return;
    setMade(null);
    const events = game.dispatch({
      type: 'gear/forge',
      toolId: tool.id,
      strikes: made.strikes,
      keep,
    });
    if (rejected(events)) return;
    p.onDone();
    say(keep ? t.taken(shapedName(state, data, tool, made.shape)) : t.stayed);
  };

  return (
    <section class="stack stack--tight" data-testid="forge">
      <h3 class="section-title">🔨 {t.heading}</h3>
      {now ? (
        <div class="chips chips--center" data-testid="forge-now">
          <ShapeChips data={data} shape={now} />
        </div>
      ) : (
        <p class="muted center">{t.intro}</p>
      )}
      <Needs state={state} data={data} items={cost.items} testId="forge-needs" />
      <button
        type="button"
        class="button button--go"
        disabled={!!block}
        onClick={() =>
          setPlan({
            seed: forgeSeed(state, tool.id),
            rules: forge,
            weapon: { name: toolName(state, tool), style: tool.style ?? '' },
            ways: forge.ways,
          })
        }
        data-testid="forge-go"
      >
        {(now ? t.again : t.go)(formatMoney(cost.money))}
      </button>
      {block && (
        <p class="muted small center">{townText.smith.blocks[block] ?? text.reject[block]}</p>
      )}
      {plan && (
        <ScenePlayer
          key={plan.seed}
          scene={(s) => s.forgeMinigame}
          plan={plan}
          labels={t.labels}
          title={t.heading}
          help={t.help}
          onFinish={(r) => finish(r.strikes)}
        />
      )}
      {made && (
        <Dialog label={t.result} testId="forge-result" onClose={() => settle(!now)}>
          <h2 class="dialog__title center">{t.result}</h2>
          <div class="forge-cards">
            <ShapeCard
              data={data}
              title={t.fresh}
              name={shapedName(state, data, tool, made.shape)}
              shape={made.shape}
            />
            <ShapeCard
              data={data}
              title={now ? t.now : t.plain}
              name={shapedName(state, data, tool)}
              shape={now}
            />
          </div>
          <div class="button-row">
            <button
              type="button"
              class="button"
              onClick={() => settle(false)}
              data-testid="forge-stay"
            >
              {t.stay}
            </button>
            <button
              type="button"
              class="button button--primary"
              onClick={() => settle(true)}
              data-testid="forge-take"
            >
              {t.take}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
