/** 다친 펫과 쓰러진 펫(M9-73): 남은 체력과 약 한 병 */
import { cureOf, healBlock, isDown } from '../../core/petHeal';
import { petName, type Pet } from '../../core/pets';
import { itemCount } from '../../core/selectors';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { Meter, useSay } from '../village/kit';
import { windowText } from '../windowText';

const t = windowText.yard.heal;

export function Heal(p: { pet: Pet; state: GameState; data: GameData; onHealed(): void }) {
  const { pet, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { own } = pet;
  if (own.hp >= 1) return null;
  const down = isDown(own);
  const cure = data.itemById[cureOf(pet)]!;
  const n = itemCount(state, cure.id);
  const give = () => {
    if (rejected(game.dispatch({ type: 'pet/heal', pet: own.no }))) return;
    p.onHealed();
    say({ message: down ? t.up(petName(pet)) : t.mended(petName(pet)), celebrate: down });
  };
  return (
    <div class="notice" data-testid="pet-heal">
      <strong>🩹 {down ? t.down : t.hurt}</strong>
      <div class="plus-row">
        <Meter value={own.hp} max={1} label={t.hp} tone="warn" />
        <strong>{Math.round(own.hp * 100)}%</strong>
      </div>
      <p class="muted small">{down ? t.downHow(cure.name) : t.hurtHow}</p>
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={healBlock(state, data, own.no) !== null}
          onClick={give}
          data-testid="pet-heal-go"
        >
          {cure.emoji} {t.give(cure.name, n)}
        </button>
      </div>
    </div>
  );
}
