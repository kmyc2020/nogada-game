/** 맛보기: 대숲 (M8-08a ①). 주소 `?try=field`로만 열리고 저장을 건드리지 않는다 */
import { useMemo, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import rawMap from '../../data/tryField.json';
import { fieldMinigame, type FieldPlan, type FieldResult } from '../../minigames/field';
import type { FieldMap } from '../../minigames/field/map';
import { Dialog } from '../components/Dialog';
import { MinigamePlayer } from '../components/MinigamePlayer';
import { text } from '../text.ko';

const t = text.tryField;
/** 먹을 것 수 */
const FOODS = 3;

export function TryField({ data }: { data: GameData }) {
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<FieldResult | null>(null);
  const plan = useMemo((): FieldPlan => {
    const { combat } = data;
    const gear = combat.gears.at(-1)!;
    return {
      map: rawMap as unknown as FieldMap,
      combat,
      // 저장과 무관한 맛보기라 시드는 화면에서 새로 만든다
      seed: seedToString(Math.floor(Math.random() * 2 ** 32)),
      weaponId: combat.weapons[0]!.id,
      maxHp: gear.hp,
      attackMul: gear.attackMul,
      foods: Array.from({ length: FOODS }, () => ({ ...combat.food })),
      items: data.itemById,
    };
  }, [round]);
  const itemOf = (id: string) => data.itemById[id]!;
  const goHome = () => location.assign(location.pathname);
  return (
    <>
      {!result && (
        <MinigamePlayer
          key={round}
          module={fieldMinigame}
          plan={plan}
          title={t.title}
          help={t.help}
          labels={t.labels}
          fluid
          onFinish={setResult}
        />
      )}
      {result && (
        <Dialog label={t.outcome[result.outcome]} testId="try-result" onClose={goHome}>
          <h2 class="dialog__title" data-outcome={result.outcome}>
            {result.outcome === 'lost' ? '😵' : '🎋'} {t.outcome[result.outcome]}
          </h2>
          <dl class="kv">
            <dt>{t.beaten}</dt>
            <dd>{t.beatenValue(result.beaten, result.foes)}</dd>
            <dt>{t.found}</dt>
            <dd>
              {result.bag.length === 0
                ? t.none
                : result.bag.map((b) => `${itemOf(b.itemId).emoji} ${b.qty}`).join('  ')}
            </dd>
          </dl>
          <p class="muted small">{t.note}</p>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={() => {
                setResult(null);
                setRound(round + 1);
              }}
              data-testid="try-again"
            >
              {t.again}
            </button>
            <button type="button" class="button" onClick={goHome} data-testid="try-back">
              {t.back}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
