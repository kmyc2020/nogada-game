/** 강아지가 자라는 길(M9-75, design/PET §5): 레벨, 함께 이긴 적, 달래의 국. 두 갈래를 다 이루면 언제든 오간다 */
import type { GameData } from '../data';
import raw from '../data/mates.json';
import type { Pup } from './duelMate';
import type { RejectReason } from './events';
import { petLevel, petOf, PUPPY, pupOf, type OwnedPet, type Pet } from './pets';
import type { GameState } from './state';

export type Grown = Exclude<Pup, 'pup'>;
const NEED = raw.pup as Readonly<Record<Grown, { level: number; foe: string }>>;

export interface PupStep {
  to: Grown;
  level: number;
  /** 함께 이겨야 하는 적 */
  foe: string;
  leveled: boolean;
  met: boolean;
  /** 지금 그 모습이다 */
  now: boolean;
  /** 이미 이뤄서 거저 오간다 */
  free: boolean;
  open: boolean;
}

/** 예전부터 다 키운 강아지는 갈래만 아직 안 골랐다. 처음 한 번은 바로 고른다 */
const unpicked = (own: OwnedPet) => own.form >= 2 && !own.branch;

/** 앞에 놓인 모습들. 어릴 때는 하나, 그 뒤로는 늘 두 갈래 */
export function pupSteps(data: GameData, pet: Pet): PupStep[] {
  const { own } = pet;
  if (own.kind !== PUPPY) return [];
  const list: Grown[] = own.form <= 0 ? ['friend'] : ['guard', 'sled'];
  return list.map((to) => {
    const { level, foe } = NEED[to];
    const leveled = petLevel(data, pet) >= level;
    const met = own.deeds.includes(foe);
    const now = pupOf(pet) === to;
    const free = own.form >= 2 && !now && (met || unpicked(own));
    return { to, level, foe, leveled, met, now, free, open: !now && (free || (leveled && met)) };
  });
}

export function pupBlock(
  state: GameState,
  data: GameData,
  no: number,
  to: Grown,
): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet || pet.own.kind !== PUPPY) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  return pupSteps(data, pet).find((s) => s.to === to)?.open ? null : 'locked';
}

/** 새 모습이 된다. 처음 이룬 모습이면 true */
export function growPup(own: OwnedPet, to: Grown): boolean {
  if (to === 'friend') {
    own.form = 1;
    return true;
  }
  const { foe } = NEED[to];
  const first = own.form < 2 || !own.branch || !own.deeds.includes(foe);
  own.form = 2;
  own.branch = to === 'guard' ? 'a' : 'b';
  if (!own.deeds.includes(foe)) own.deeds.push(foe);
  return first;
}

/** 데리고 다니는 강아지가 아직 못 이겨 본, 자라는 데 필요한 적. 새끼 용도 이 싸움은 넘겨준다 */
export const wantedFoes = (state: GameState): string[] => {
  const pups = state.pets.owned.filter(
    (p) => p.kind === PUPPY && p.hp > 0 && state.pets.with.includes(p.no),
  );
  return Object.values(NEED)
    .map((n) => n.foe)
    .filter((foe) => pups.some((p) => !p.deeds.includes(foe)));
};

/** 함께 이긴 적을 기억한다. 이번에 새로 기억한 강아지들 */
export function rememberWin(draft: GameState, foes: readonly string[], nos: readonly number[]) {
  return Object.values(NEED).flatMap(({ foe }) =>
    !foes.includes(foe)
      ? []
      : draft.pets.owned
          .filter((p) => p.kind === PUPPY && nos.includes(p.no) && !p.deeds.includes(foe))
          .map((p) => {
            p.deeds.push(foe);
            return { no: p.no, foe };
          }),
  );
}
