/** foes.json 검사: 형식, combat.json의 적과 짝이 맞는지, 묶음이 가리키는 행동이 있는지 */
import { calmAndRaging } from './foes';
import raw from './foes.json';
import { foesSchema, type CombatBase } from './schema';

export function foeIssues(combat: CombatBase, foes: unknown = raw): string[] {
  const parsed = foesSchema.safeParse(foes);
  if (!parsed.success)
    return parsed.error.issues.map((i) => `foes.json ${i.path.join('.')}: ${i.message}`);
  const out: string[] = [];
  for (const [id, { from }] of Object.entries(parsed.data.raging))
    if (!parsed.data.foes[from]?.end) return [`${id}: 본디 적이 없거나 고비가 모자랍니다: ${from}`];
  const all = calmAndRaging(parsed.data);
  for (const { id } of combat.enemies) if (!all[id]) out.push(`foes.json에 없는 적입니다: ${id}`);
  for (const [id, foe] of Object.entries(all)) {
    if (!combat.enemies.some((e) => e.id === id)) out.push(`combat.json에 없는 적입니다: ${id}`);
    const ids = foe.moves.map((m) => m.id);
    const known = new Set(ids);
    if (known.size !== ids.length) out.push(`${id}: 행동 ID가 중복되었습니다`);
    const used = [foe, foe.rage, foe.last, foe.end, foe.peak].flatMap((s) =>
      s ? [...s.phrases.flatMap((p) => p.moves), ...(('enter' in s && s.enter) || [])] : [],
    );
    for (const m of new Set(used)) if (!known.has(m)) out.push(`${id}: 없는 행동입니다: ${m}`);
  }
  return out;
}
