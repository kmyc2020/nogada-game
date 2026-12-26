/** 무리에서 쓰는 무기 넷(M9-101, jobs/abyss.md §2.3). 칼은 첫 판의 숫자 그대로다 */
import type { Point } from '../../world/walk';

export type ArmId = 'sword' | 'spear' | 'club' | 'bow';
export interface Arm {
  id: ArmId;
  reach: number;
  /** 부채꼴의 호(도). 0이면 곧은 줄이고 폭은 wide */
  arc: number;
  wide: number;
  /** 잇달아 치는 차례. 3이 날리는 한 대 */
  combo: readonly (1 | 2 | 3)[];
  gap: number;
  rest: number;
  fly: number;
  push: number;
  /** 꾹: 둘레를 돌거나(round) 앞으로 곧게(line) */
  heavy: { round: number } | { line: number; wide: number };
  flyHeavy: number;
}
export const ARMS: Record<ArmId, Arm> = {
  sword: {
    id: 'sword',
    reach: 46,
    arc: 110,
    wide: 0,
    combo: [1, 2, 3],
    gap: 280,
    rest: 400,
    fly: 520,
    push: 24,
    heavy: { round: 60 },
    flyHeavy: 620,
  },
  spear: {
    id: 'spear',
    reach: 78,
    arc: 0,
    wide: 17,
    combo: [1, 2, 3],
    gap: 330,
    rest: 440,
    fly: 620,
    push: 18,
    heavy: { line: 150, wide: 22 },
    flyHeavy: 760,
  },
  club: {
    id: 'club',
    reach: 46,
    arc: 130,
    wide: 0,
    combo: [1, 3],
    gap: 430,
    rest: 540,
    fly: 700,
    push: 40,
    heavy: { round: 84 },
    flyHeavy: 780,
  },
  bow: {
    id: 'bow',
    reach: 330,
    arc: 0,
    wide: 9,
    combo: [1, 2, 3],
    gap: 300,
    rest: 420,
    fly: 460,
    push: 14,
    heavy: { line: 560, wide: 26 },
    flyHeavy: 640,
  },
};
/** 전투 데이터의 무기 ID에서 */
export const armOf = (style: string): Arm =>
  ARMS[style.replace('style.', '') as ArmId] ?? ARMS.sword;

const RAD = Math.PI / 180;
/** 그쪽으로 휘두르면 이 점에 닿나(거리는 따로 본다) */
export function covers(
  arm: Arm,
  at: Point,
  dir: number,
  p: Point,
  heavy: boolean,
  fat = 0,
): boolean {
  if (heavy && 'round' in arm.heavy) return true;
  const [dx, dy] = [p.x - at.x, p.y - at.y];
  if (Math.hypot(dx, dy) < 20) return true;
  const wide = heavy && 'line' in arm.heavy ? arm.heavy.wide : arm.wide;
  if (wide === 0) {
    const off = Math.abs(Math.atan2(dy, dx) - dir) % (Math.PI * 2);
    return Math.min(off, Math.PI * 2 - off) <= (arm.arc / 2) * RAD;
  }
  const along = dx * Math.cos(dir) + dy * Math.sin(dir);
  return along > 0 && Math.abs(dy * Math.cos(dir) - dx * Math.sin(dir)) < wide + fat;
}
