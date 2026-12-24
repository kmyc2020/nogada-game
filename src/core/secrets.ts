/**
 * 숨은 곳 (M8-08c ②, LOOP §5). 여는 열쇠가 다른 일에서 온다: 화약, 함께 걷는 동료, 사냥꾼의 발자국 읽기.
 * 한 번 열면 계속 열려 있고(열쇠가 다시 필요 없다), 안의 것은 며칠 지나면 다시 생긴다.
 */
import { canReach, isWith, mountOf } from './pets';
import type { FieldDef, GameData } from '../data';
import { hasTrick } from './fame';
import {
  CLUES,
  cluesOf,
  hasSkill,
  isFullMatch,
  isRightSky,
  rollLegend,
  searchSight,
} from './legends';
import { deriveRng } from './rng';
import type { GameState } from './state';

export type SecretDef = FieldDef['secrets'][number];

/** 오늘 그 자리에 있는지. 초전설의 자리는 제 하늘이 뜬 날에만 생긴다(M8-06d) */
export const secretHere = (state: GameState, data: GameData, { only }: SecretDef): boolean =>
  !only || isRightSky(state, data, data.legendById[only]!, state.clock.day);

/** 마지막으로 꺼낸 날. 0 = 보기만 함, 없으면 아직 못 봄 */
const takenOn = (state: GameState, id: string): number | undefined => state.fields.secrets[id];

export const secretOpen = (state: GameState, secret: SecretDef): boolean =>
  (takenOn(state, secret.id) ?? 0) > 0;

/** 비어 있으면 다시 차는 날, 아니면 null */
export function secretFullOn(state: GameState, secret: SecretDef): number | null {
  const last = takenOn(state, secret.id) ?? 0;
  const next = last > 0 ? last + secret.again : 0;
  return next > state.clock.day ? next : null;
}

/** 지금 열 수 있는지. 이미 열어 둔 곳은 열쇠가 필요 없다 */
export function secretKey(state: GameState, data: GameData, secret: SecretDef): boolean {
  const { open } = secret;
  // 타고 가야 닿는 자리는 한 번 열었어도 다시 타고 가야 한다
  if (open.by === 'ride') {
    const ride = mountOf(state, data)?.def.ride;
    return !!ride && canReach(ride, open.way);
  }
  if (secretOpen(state, secret)) return true;
  if (open.by === 'bomb') return (state.fields.out?.bombs ?? 0) > 0;
  if (open.by === 'pet') return isWith(state, open.pet);
  if (open.by === 'clue') return cluesOf(state, open.legend).includes(CLUES.site);
  if (open.by === 'skill') return hasSkill(state, data, data.legendById[open.legend]!);
  return hasTrick(state, data, data.jobs.explore.id);
}

/** 안에 든 것. 같은 날 다시 봐도 같다. 전설의 조건이 맞은 날에는 그 전설이 함께 있을 수 있다 */
export function secretLoot(
  state: GameState,
  data: GameData,
  secret: SecretDef,
): { itemId: string; qty: number }[] {
  const rng = deriveRng(state.meta.seed, 'secret', state.clock.day, 0, secret.id);
  const pick = secret.loot[rng.weightedIndex(secret.loot.map((l) => l.weight))]!;
  const sight = searchSight(state, data, secret.id);
  const legend =
    sight && isFullMatch(sight.match)
      ? rollLegend(state, data, sight.def, state.clock.day, 0)
      : null;
  return [
    ...(legend ? [{ itemId: legend.itemId, qty: 1 }] : []),
    { itemId: pick.item, qty: rng.int(...pick.qty) },
  ];
}
