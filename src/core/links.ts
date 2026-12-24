/**
 * 쓰임새와 도움 세기(M8-07a, LOOP §12). 물건이 어디에 쓰이는지, 일마다 무엇이 귀한 것 운을 올려 주는지를
 * 데이터에서 저절로 센다. 화면의 "쓰임새"와 `validate:data`의 이어짐 검사가 같은 셈을 쓴다.
 */
import type { Effect, GameData } from '../data';

export type UseKind = 'craft' | 'dish' | 'pet' | 'quest' | 'gear' | 'neighbor' | 'works' | 'job';

export interface ItemUse {
  kind: UseKind;
  /** 만드는 물건·좋아하는 동료의 이름 */
  names: string[];
}

const has = (part: unknown, itemId: string) => JSON.stringify(part).includes(`"${itemId}"`);

/** 파는 것 말고 이 물건을 쓰는 곳. 종류마다 하나씩 */
export function itemUses(data: GameData, itemId: string): ItemUse[] {
  const item = data.itemById[itemId];
  if (!item) return [];
  const nameOf = (id: string) => data.itemById[id]?.name ?? id;
  const { fishing, mining, workshop, explore } = data.jobs;
  const group = data.cooking.groups.find(
    (k) => k.categories.includes(item.category) || k.items.includes(itemId),
  );
  const all: [UseKind, string[]][] = [
    [
      'craft',
      workshop.recipes
        .filter((r) => !r.deprecated && r.inputs.some((i) => i.item === itemId))
        .map((r) => nameOf(r.output.item)),
    ],
    [
      'gear',
      [
        ...data.tools.filter((x) => has(x.made ?? null, itemId)).map((x) => x.name),
        // 전설 장비를 깨우는 재료(M8-06d)
        ...(item.rarity === 'mythic' && item.wild
          ? data.tools.flatMap((x) => (x.awake ? [x.awake.name] : []))
          : []),
        ...(has(data.gear.upgrade.materials, itemId) || has(data.gear.gems.natures, itemId)
          ? ['']
          : []),
      ],
    ],
    ['dish', group ? [group.name] : []],
    [
      'pet',
      data.pets.pets
        .filter((p) => p.likes.items.includes(itemId) || p.likes.categories.includes(item.category))
        .map((p) => p.name),
    ],
    ['quest', item.rarity ? [data.questClientById[data.rarity.collector.client]!.name] : []],
    ['neighbor', data.neighbors.people.filter((p) => has(p.favors, itemId)).map((p) => p.name)],
    ['works', has([data.works.projects, data.works.assets], itemId) ? [''] : []],
    [
      'job',
      data.supplies.some((s) => has(s.made ?? null, itemId)) ||
      fishing.baits.some((b) => b.item === itemId) ||
      mining.params.blastItem === itemId ||
      mining.params.propItem === itemId ||
      explore.params.bombItem === itemId
        ? ['']
        : [],
    ],
  ];
  return all
    .filter(([, names]) => names.length > 0)
    .map(([kind, names]) => ({ kind, names: [...new Set(names.filter(Boolean))] }));
}

export type LuckSource = 'tool' | 'mastery' | 'dish' | 'bait' | 'works' | 'neighbor' | 'pet';

/** 이 일의 귀한 것 운을 올려 주는 것들의 종류 */
export function luckSources(data: GameData, jobId: string): LuckSource[] {
  const stat = data.rarity.luck[jobId];
  if (!stat) return [];
  const all = [stat, 'luck.all'];
  const lifts = (effects: readonly Effect[] | undefined) =>
    !!effects?.some((e) => all.includes(e.stat));
  const text = (part: unknown) => all.some((s) => has(part, s));
  const out: [LuckSource, boolean][] = [
    ['tool', data.tools.some((x) => !x.deprecated && lifts(x.effects))],
    ['mastery', (data.masteryLevelsByJob[jobId] ?? []).some((l) => lifts(l.effects))],
    ['dish', text(data.cooking.dishes)],
    [
      'bait',
      jobId === data.jobs.fishing.id && data.jobs.fishing.baits.some((b) => (b.luck ?? 0) > 0),
    ],
    ['works', text(data.works)],
    ['neighbor', text(data.neighbors)],
    ['pet', text(data.pets)],
  ];
  return out.filter(([, on]) => on).map(([kind]) => kind);
}

/** 이어지지 않은 것: 귀한 물건은 쓸 곳이, 일마다 운을 올릴 길이 정한 수만큼 있어야 한다 */
export function linkProblems(data: GameData): string[] {
  const { itemUses: minUses, luckSources: minLuck } = data.rarity.links;
  const out: string[] = [];
  for (const { item } of [...data.rarity.finds, ...data.legends.legends]) {
    const uses = itemUses(data, item);
    if (uses.length < minUses)
      out.push(
        `${item}: 쓸 곳이 ${uses.length}가지뿐입니다(${minUses}가지 이상): ${uses.map((u) => u.kind).join(', ')}`,
      );
  }
  for (const jobId of Object.keys(data.rarity.luck)) {
    const found = luckSources(data, jobId);
    if (found.length < minLuck)
      out.push(
        `${jobId}: 운을 올리는 길이 ${found.length}가지뿐입니다(${minLuck}가지 이상): ${found.join(', ')}`,
      );
  }
  return out;
}
