import { dishEffects, dishOf } from '../../core/cooking';
import { mealSlots } from '../../core/pets';
import type { GameData } from '../../data';
import { Chip, effectText } from '../village/kit';
import { windowText } from '../windowText';

/** 그 등급의 음식이 주는 힘 */
export function Effects({ data, itemId, tier }: { data: GameData; itemId: string; tier: number }) {
  return (
    <div class="chips" data-testid="meal-effects">
      {dishEffects(dishOf(data, itemId)!, tier).map((e, i) => (
        <Chip key={i} tone="good">
          {effectText(e, data)}
        </Chip>
      ))}
      {mealSlots(data, tier) > 0 && (
        <Chip tone="good" testId="meal-slots">
          🐾 {windowText.kitchen.petSlots(mealSlots(data, tier), data.pets.extra.meal.days)}
        </Chip>
      )}
    </div>
  );
}
