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

/** 이 노가다를 함께 할 펫들(데리고 다니는 차례) */
export function palsFor(state: GameState, data: GameData, jobId: string): Pal[] {
  return companions(state, data).flatMap((p) =>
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
  );
}

/** 판에 띄우는 이름 */
export const palName = (pals: readonly Pal[]): string =>
  pals.map((p) => `${p.emoji} ${p.name}`).join(' · ');

/** 펫마다 남은 횟수. 같은 재주를 가진 둘이면 앞의 펫부터 쓴다 */
export function palLeft(pals: readonly Pal[], trick: PalTrick, spent: number): number[] {
  let used = Math.max(0, spent);
  return pals.map((p) => {
    if (p.trick !== trick) return 0;
    const own = Math.min(p.uses, used);
    used -= own;
    return p.uses - own;
  });
}

/** 이 재주를 부릴 수 있는 횟수. 같은 재주를 가진 둘이면 더한다 */
export const palUses = ({ pals }: { pals: readonly Pal[] }, trick: PalTrick): number =>
  pals.reduce((n, p) => n + (p.trick === trick ? p.uses : 0), 0);
