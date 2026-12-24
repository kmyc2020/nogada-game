/**
 * 적의 몸과 버릇(foes.json). 첫 화면에는 필요 없어 싸움 판과 함께 받는다(M8-06a).
 * 이름·그림·안내는 combat.json에 있고, 여기서 합쳐 싸움 규칙을 만든다.
 */
import raw from './foes.json';
import type { z } from 'zod';
import type { CombatBase, CombatConfig, FoeBody, foesSchema } from './schema';

type Raging = z.infer<typeof foesSchema>['raging'][string];
const FOES = calmAndRaging(raw as unknown as z.infer<typeof foesSchema>);
const made = new WeakMap<CombatBase, CombatConfig>();

/** 성난 것은 본디 몸에 덮어 만든다(M9-20c) */
export function calmAndRaging(all: z.infer<typeof foesSchema>): Record<string, FoeBody> {
  const grow = ({ from, moves, power, rage, last, end, ...rest }: Raging): FoeBody => {
    const base = all.foes[from]!;
    const fierce = base.moves.map((m) =>
      'damage' in m ? { ...m, damage: Math.round(m.damage * power) } : m,
    );
    return {
      ...base,
      ...rest,
      moves: [...fierce, ...moves],
      rage: { ...base.rage!, ...(rage as Partial<Stage>) },
      last: { ...base.last!, ...(last as Partial<Stage>) },
      end: { ...base.end!, ...(end as Partial<Stage>) },
    };
  };
  return {
    ...all.foes,
    ...Object.fromEntries(Object.entries(all.raging).map(([id, r]) => [id, grow(r)])),
  };
}

type Stage = NonNullable<FoeBody['rage']>;

/**
 * 끝없는 굴의 섞인 보스 `몸&넋`(M8-11a). 몸으로 싸우다가, 첫 고비에서 넋이 드러나고, 마지막 고비에는 둘의 공격이 함께 나온다.
 * 넋의 행동은 이름이 겹치지 않게 앞에 표를 붙인다.
 */
function mixed(id: string): FoeBody {
  const [body, soul] = id.split('&').map((x) => FOES[x]!) as [FoeBody, FoeBody];
  const own = (s: Stage): Stage => {
    const tag = (moves: string[]) => moves.map((m) => `soul.${m}`);
    return {
      ...s,
      ...(s.enter && { enter: tag(s.enter) }),
      phrases: s.phrases.map((p) => ({ ...p, moves: tag(p.moves) })),
    };
  };
  const [rage, last] = [own(soul.rage!), own(soul.last!)];
  const fury = body.last!;
  const { end: _, ...rest } = body;
  return {
    ...rest,
    hp: Math.round((body.hp + soul.hp) / 2),
    moves: [...body.moves, ...soul.moves.map((m) => ({ ...m, id: `soul.${m.id}` }))],
    rage: { ...rage, below: 0.68 },
    last: { ...fury, below: 0.36, phrases: [...fury.phrases, ...last.phrases] },
  };
}

/** 적의 버릇까지 갖춘 싸움 규칙 */
export function combatOf(base: CombatBase): CombatConfig {
  let full = made.get(base);
  if (!full) {
    full = {
      ...base,
      enemies: base.enemies.map((e) => ({ ...e, ...(FOES[e.id] ?? mixed(e.id)) })),
    };
    made.set(base, full);
  }
  return full;
}
