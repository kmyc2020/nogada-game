/** 솥(M9-107, jobs/eat.md §2.3): 셋을 던지면 저절로 끓고, 꿀꺽 하고, 펑. 무엇이 됐는지는 `done`이 알려 준다 */
import { bodyOf, type BodyId } from '../../core/body';

export const FOODS: readonly { body: BodyId; icon: string }[] = [
  { body: 'fire', icon: '🌶️' },
  { body: 'dough', icon: '🍚' },
  { body: 'puff', icon: '🫘' },
  { body: 'ice', icon: '🌿' },
  { body: 'honey', icon: '🍯' },
  { body: 'toot', icon: '🌾' },
];
export const POT_MS = {
  fly: 350,
  boil: 1200,
  bowl: 450,
  gulp: 650,
  stare: 1000,
  water: 500,
} as const;
export type PotStage = 'pick' | 'boil' | 'bowl' | 'gulp' | 'stare';
const NEXT: Record<Exclude<PotStage, 'pick'>, { ms: number; to: PotStage | null }> = {
  boil: { ms: POT_MS.boil, to: 'bowl' },
  bowl: { ms: POT_MS.bowl, to: 'gulp' },
  gulp: { ms: POT_MS.gulp, to: 'stare' },
  stare: { ms: POT_MS.stare, to: null },
};
export interface Pot {
  put: BodyId[];
  /** 날아가는 것. i는 재료의 차례 */
  flying: { i: number; at: number; fell: boolean }[];
  stage: PotStage;
  at: number;
}
export const openPot = (t: number): Pot => ({ put: [], flying: [], stage: 'pick', at: t });

/** 재료를 던진다. 셋을 넘으면 안 들어간다 */
export function throwIn(p: Pot, i: number, t: number): boolean {
  if (p.stage !== 'pick' || p.put.length + p.flying.filter((f) => !f.fell).length >= 3)
    return false;
  if (!FOODS[i]) return false;
  p.flying.push({ i, at: t, fell: false });
  return true;
}
export type PotEvent =
  { type: 'plop'; n: number; body: BodyId } | { type: 'done'; body: BodyId } | { type: PotStage };
export function stepPot(p: Pot, t: number): PotEvent[] {
  const out: PotEvent[] = [];
  for (const f of p.flying)
    if (!f.fell && t - f.at >= POT_MS.fly) {
      f.fell = true;
      const { body } = FOODS[f.i]!;
      p.put.push(body);
      out.push({ type: 'plop', n: p.put.length, body });
    }
  p.flying = p.flying.filter((f) => !f.fell);
  if (p.stage === 'pick') {
    if (p.put.length < 3) return out;
    [p.stage, p.at] = ['boil', t];
    out.push({ type: 'boil' });
    return out;
  }
  const { ms, to } = NEXT[p.stage];
  if (t - p.at < ms) return out;
  if (to) {
    [p.stage, p.at] = [to, t];
    out.push({ type: to });
  } else out.push({ type: 'done', body: bodyOf(p.put)! });
  return out;
}
/** 지금대로면 될 몸 */
export const willBe = (p: Pot): BodyId | null => bodyOf(p.put);

/** 재료 단추의 자리: 아래에 두 줄, 64px에 사이 12px */
export const foodSpot = (i: number, view: { width: number; height: number }) => ({
  x: view.width / 2 + ((i % 3) - 1) * 76,
  y: view.height - 122 + Math.floor(i / 3) * 76,
  half: 32,
});
