/** 두목의 코골이와 살금살금(M9-109, jobs/mask.md §2.4). 드르렁 → 컥(예고) → 조용 → 푸우 */
import type { Rng } from '../../core/rng';

export const SNORE = {
  loud: [1800, 3000],
  catch: 500,
  quiet: [1200, 2000],
  /** 조용할 때 이만큼 넘게 움직이면 꿈틀 */
  far: 6,
  brows: 3,
  hold: 800,
  /** 굴러가는 술병이 소리를 내는 동안 */
  roll: 900,
} as const;

export interface Snore {
  phase: 'loud' | 'catch' | 'quiet';
  at: number;
  until: number;
  /** 꿈틀한 눈썹 0~3. 셋이면 깬다 */
  brows: number;
  moved: number;
  /** 이번 조용한 때에 이미 꿈틀했나 */
  told: boolean;
  /** 솥뚜껑을 쥐고 있은 시간 */
  hold: number;
  /** 이때까지 술병이 구른다 */
  rollUntil: number;
}
export type SnoreEvent = { type: 'loud' | 'catch' | 'quiet' | 'brow' | 'wake' | 'lift' };

export const openSnore = (t: number): Snore => ({
  phase: 'loud',
  at: t,
  until: t + 2400,
  brows: 0,
  moved: 0,
  told: false,
  hold: 0,
  rollUntil: 0,
});

/** moved: 이번에 움직인 거리, holding: 솥뚜껑을 쥐고 있나 */
export function stepSnore(
  s: Snore,
  moved: number,
  holding: boolean,
  rng: Rng,
  t: number,
  dt: number,
): SnoreEvent[] {
  const out: SnoreEvent[] = [];
  if (t >= s.until) {
    s.at = t;
    if (s.phase === 'loud') {
      s.phase = 'catch';
      s.until = t + SNORE.catch;
    } else if (s.phase === 'catch') {
      Object.assign(s, { phase: 'quiet', until: t + rng.range(...SNORE.quiet) });
      s.moved = 0;
      s.told = false;
    } else {
      s.phase = 'loud';
      s.until = t + rng.range(...SNORE.loud);
    }
    out.push({ type: s.phase });
  } else if (s.phase === 'quiet') s.moved += moved;
  if (s.phase === 'quiet' && !s.told && (s.moved > SNORE.far || t < s.rollUntil)) {
    s.told = true;
    s.brows++;
    out.push({ type: s.brows >= SNORE.brows ? 'wake' : 'brow' });
  }
  if (!holding) s.hold = Math.max(0, s.hold - dt * 2);
  else if (s.hold < SNORE.hold) {
    s.hold += dt;
    if (s.hold >= SNORE.hold) out.push({ type: 'lift' });
  }
  return out;
}
