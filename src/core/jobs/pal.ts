/**
 * 판 재주(M8-08e, LOOP §6.3): 데리고 다니는 펫이 제 분야의 노가다 판에서 부리는 재주.
 * 언제 부릴지는 규칙이 정하므로 성과에 따로 적지 않는다. 판은 `Pal`을 보고 그리기만 한다.
 */
import type { GameData, PetDef } from '../../data';
import { companions, petGlow } from '../pets';
import type { GameState } from '../state';

export type PalTrick = PetDef['play'][number]['trick'];

export interface Pal {
  petId: string;
  name: string;
  emoji: string;
  /** 레어부터 몸을 감싸는 빛 */
  glow: string | null;
  trick: PalTrick;
  /** 한 판에 부릴 수 있는 횟수 */
  uses: number;
}

/** 이 노가다를 함께 할 펫. 여럿이면 많이 부리는 쪽 */
export function palFor(state: GameState, data: GameData, jobId: string): Pal | undefined {
  return companions(state, data)
    .flatMap((p) =>
      p.def.play
        .filter((x) => x.job === jobId)
        .map(({ trick, uses }) => ({
          petId: p.def.id,
          name: p.def.name,
          emoji: p.def.emoji,
          glow: petGlow(data, p),
          trick,
          uses,
        })),
    )
    .sort((a, b) => b.uses - a.uses)[0];
}

/** 판에 띄우는 이름 */
export const palName = (pal?: Pal): string => (pal ? `${pal.emoji} ${pal.name}` : '');

/** 이 재주를 부릴 수 있는 횟수(그 재주가 아니면 0) */
export const palUses = (plan: { pal?: Pal | undefined }, trick: PalTrick): number =>
  plan.pal?.trick === trick ? plan.pal.uses : 0;
