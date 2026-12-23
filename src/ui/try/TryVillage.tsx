/** 맛보기: 마을의 창 (M8-08f). 주소 `?try=bag`처럼 이름으로 연다.
 * 그 창을 해 볼 만한 저장을 메모리에만 만들고, 마을을 띄운 뒤 창을 열어 둔다. 하던 저장은 건드리지 않는다 */
import { useEffect, useMemo } from 'preact/hooks';
import { xpForLevel } from '../../core/growth';
import { addPet } from '../../core/pets';
import { deriveRng, seedToString } from '../../core/rng';
import { createInitialState, type GameState } from '../../core/state';
import type { GameData } from '../../data';
import { createGameStore } from '../../store/gameStore';
import { createMemoryStore } from '../../store/storage';
import { GameContext } from '../../store/useGame';
import { open } from '../router';
import { Village } from '../village/Village';

interface Preset {
  place: string;
  prepare(state: GameState, data: GameData): void;
}

const PRESETS: Record<string, Preset> = {
  // 여러 마리가 모인 펫 가방과 정수
  bag: {
    place: 'place.yard',
    prepare(s, data) {
      s.pets.yard = 2;
      const rng = deriveRng(s.meta.seed, 'try.bag', 1, 0);
      const { pets, attrs, grades } = data.pets;
      for (const def of pets) {
        const copies = def.rarity === 'epic' ? 1 : def.rarity ? 3 : 2;
        for (let i = 0; i < copies; i++) {
          const { cap } = grades[def.rarity ?? 'common'];
          addPet(s, data, def.id, {
            attr: attrs[rng.int(0, attrs.length - 1)]!.id,
            exp: xpForLevel(data, i === 0 ? cap : rng.int(1, 5)),
            locked: i === 0,
          });
        }
      }
      s.pets.essence = { common: 5, rare: 2, epic: 1 };
    },
  },
};

export function TryVillage({ data, fieldId }: { data: GameData; fieldId: string | null }) {
  const preset = PRESETS[fieldId ?? '']!;
  const context = useMemo(() => {
    const make = () => {
      const seed = seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
      const s = structuredClone(createInitialState(data, { seed, now: 0 }));
      s.player.gradeId = 'grade.g3';
      s.player.money = 30_000;
      s.clock.day = 30;
      preset.prepare(s, data);
      return s;
    };
    const store = createMemoryStore();
    return {
      game: createGameStore(data, make()),
      data,
      store,
      storageOk: true,
      createNewGame: make,
    };
  }, []);
  useEffect(() => open({ kind: 'at', placeId: preset.place }), []);
  return (
    <GameContext.Provider value={context}>
      <Village storageOk firstRun={false} />
    </GameContext.Provider>
  );
}
