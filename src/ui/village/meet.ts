import { giftsOf, hasPet, strangerPet } from '../../core/pets';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { MeetInfo } from '../../minigames/field';
import { likeEmojis } from './kit';

/** 만난 동물 하나를 장면에 그릴 모습. treat = 건넬 먹이(없으면 null) */
export function meetInfo(
  state: GameState,
  data: GameData,
  petId: string,
  treat: string | null,
): MeetInfo {
  const pet = data.petById[petId]!;
  return {
    duel: strangerPet(data, pet),
    name: pet.name,
    // 이미 사귄 종류를 또 만나면 먹이 한 번에 따라나선다(M8-08f)
    bond: hasPet(state, petId) ? pet.meet!.gifts - 1 : giftsOf(state, petId),
    need: pet.meet!.gifts,
    likes: likeEmojis(data, pet),
    treat,
  };
}
