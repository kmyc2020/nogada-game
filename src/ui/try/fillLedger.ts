/** 맛보기와 시험이 함께 쓰는 전설 장부 채우기(M8-06e). full이 아니면 줄마다 몇 칸씩 비워 둔다 */
import { LORD_STAT } from '../../core/abyss';
import { FOUND_PREFIXES } from '../../core/collection';
import { pairRecord } from '../../core/gems';
import { xpForLevel } from '../../core/growth';
import { legendGrade } from '../../core/legends';
import { addPet } from '../../core/pets';
import { RECORD } from '../../core/statIds';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';

export function fillLedger(s: GameState, data: GameData, full: boolean): void {
  /** 다 채우지 않을 때는 뒤의 몇 개를 남긴다 */
  const most = <T>(list: readonly T[], leave: number): readonly T[] =>
    full ? list : list.slice(0, Math.max(0, list.length - leave));
  s.player.gradeId = data.grades.at(-1)!.id;
  s.stats[RECORD.earned] = 5_000_000;
  s.self.xp = xpForLevel(data, 90);
  const { legends } = data.legends;
  for (const [grade, leave] of [
    ['legend', 1],
    ['mythic', 3],
  ] as const)
    for (const l of most(
      legends.filter((x) => legendGrade(data, x) === grade),
      leave,
    )) {
      s.legends.clues[l.id] = l.clues.map((_, i) => i);
      s.stats[FOUND_PREFIXES[0] + l.item] = 1;
    }
  for (const { id } of most(
    data.tools.filter((x) => x.awake),
    7,
  )) {
    if (!s.tools.owned.includes(id)) s.tools.owned.push(id);
    s.gear.awake.push(id);
  }
  if (full) {
    s.stats[LORD_STAT] = 1;
    for (const p of data.works.projects)
      if (p.sky) s.works.projects[p.id] = { paid: p.money, items: {}, startedDay: 1 - p.days };
  }
  const { fields } = data.fields;
  for (const { id } of most(
    fields.flatMap((f) => f.doors),
    4,
  ))
    s.fields.doors[id] = 1;
  for (const { id } of most(
    fields.flatMap((f) => f.secrets),
    3,
  ))
    s.fields.secrets[id] = 1;
  for (const p of data.pets.pets) {
    if (p.soar) continue;
    s.stats[`pets.sent.${p.id}`] = 1;
    for (const { id } of most(data.pets.attrs, p.rarity ? 2 : 0))
      s.stats[`pets.sent.${p.id}.${id}`] = 1;
  }
  const soar = data.pets.pets.find((p) => p.soar)!;
  const dragon = addPet(s, data, soar.id, { exp: xpForLevel(data, full ? 1000 : 340) });
  const { raise } = data.pets.grades[soar.rarity!];
  s.pets.owned.find((p) => p.no === dragon.no)!.cap = full ? raise.cost.length : 3;
  for (const f of most(data.fame.fields, 2)) s.fame.points[f.id] = data.fame.tiers.at(-1)!.min;
  for (const d of most([...data.cooking.dishes, ...data.cooking.secrets], 9))
    s.kitchen.known[d.item] ??= 0;
  for (const use of ['gear', 'work'] as const)
    for (const pair of most(data.gear.gems.pairs, 3)) s.stats[pairRecord(use, pair)] = 1;
}
