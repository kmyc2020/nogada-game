/**
 * 적의 몸과 버릇(foes.json). 첫 화면에는 필요 없어 싸움 판과 함께 받는다(M8-06a).
 * 이름·그림·안내는 combat.json에 있고, 여기서 합쳐 싸움 규칙을 만든다.
 */
import raw from './foes.json';
import type { CombatBase, CombatConfig, FoeBody } from './schema';

const FOES = raw.foes as unknown as Record<string, FoeBody>;
const made = new WeakMap<CombatBase, CombatConfig>();

/** 적의 버릇까지 갖춘 싸움 규칙 */
export function combatOf(base: CombatBase): CombatConfig {
  let full = made.get(base);
  if (!full) {
    full = { ...base, enemies: base.enemies.map((e) => ({ ...e, ...FOES[e.id]! })) };
    made.set(base, full);
  }
  return full;
}
