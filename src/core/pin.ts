/**
 * 갖고 싶은 것 하나 꽂기(M9-02): 꽂아 둔 것에 무엇이 모자라고 어디서 얻는지 센다.
 * 상태에는 무엇을 꽂았는지만 있고(`state.pin`), 화면이 나중에 받는 묶음에서만 부른다.
 */
import type { GameData } from '../data';
import { itemSources } from './collection';
import {
  awakenItems,
  bossBeaten,
  gearPlus,
  isAwake,
  madeItems,
  maxPlus,
  toolPrice,
  upgradeCost,
  type Ingredient,
} from './gear';
import { giftsOf, hasPet } from './pets';
import { isUnlocked } from './progression';
import { itemCount } from './selectors';
import type { GameState, Pin } from './state';
import { deliverable, projectMoneyLeft, projectRecord, projectStage } from './works';

export interface Source {
  emoji: string;
  name: string;
}
export interface PinNeed {
  kind: 'item' | 'money' | 'boss' | 'unlock' | 'gift' | 'win';
  emoji: string;
  name: string;
  have: number;
  need: number;
  from: Source[];
}
export interface PinView {
  emoji: string;
  name: string;
  /** 강화면 올라갈 단계 */
  plus?: number;
  /** 이미 이루었는지 */
  done: boolean;
  needs: PinNeed[];
}

export const lacks = (n: PinNeed) => n.have < n.need;

/** 도감의 실마리에 정예의 문·숨은 곳·가게까지 더한 것. 같은 이름은 한 번만 */
export function pinSources(data: GameData, itemId: string): Source[] {
  const { fields } = data.fields;
  const out = [
    ...itemSources(data, itemId),
    ...fields
      .flatMap((f) => f.doors)
      .filter((d) => d.guard && !d.guard.hunt && d.guard.loot.some((l) => l.item === itemId))
      .map((d) => ({ emoji: '⛩️', name: data.enemyById[d.guard!.foe]!.name })),
    ...fields
      .filter((f) => f.secrets.some((s) => JSON.stringify(s.loot).includes(`"${itemId}"`)))
      .map((f) => ({ emoji: '🗝️', name: f.name })),
    ...data.supplies
      .filter((s) => s.item === itemId && !s.deprecated)
      .flatMap((s) =>
        data.maps.maps
          .flatMap((m) => m.places)
          .filter(({ window: { type } }) => type === (s.at ?? 'tools'))
          .slice(0, 1)
          .map((p) => ({ emoji: '🛒', name: p.name })),
      ),
  ];
  return out.filter((x, i) => out.findIndex((y) => y.name === x.name) === i);
}

/** 분류로 받는 것(먹을거리·세간)은 그 분류의 것을 얻는 곳 몇 군데 */
const kindSources = (data: GameData, category: string | undefined): Source[] =>
  data.items
    .filter((i) => i.category === category && !i.deprecated)
    .flatMap((i) => pinSources(data, i.id))
    .filter((x, i, all) => all.findIndex((y) => y.name === x.name) === i)
    .slice(0, 3);

export function pinView(state: GameState, data: GameData, pin: Pin): PinView | null {
  // 마을 밖에서 주운 것은 돌아올 때까지 배낭에 있다
  const owned = (id: string) => itemCount(state, id) + (state.fields.out?.bag[id] ?? 0);
  const items = (list: readonly Ingredient[]) =>
    list.map(({ itemId, qty }): PinNeed => {
      const { emoji, name } = data.itemById[itemId]!;
      const from = pinSources(data, itemId);
      return { kind: 'item', emoji, name, have: owned(itemId), need: qty, from };
    });
  const money = (need: number, have = state.player.money): PinNeed[] =>
    need > 0 ? [{ kind: 'money', emoji: '💰', name: '', have, need, from: [] }] : [];

  if (pin.kind === 'work') {
    const project = data.projectById[pin.id];
    if (!project) return null;
    const { items: given } = projectRecord(state, project.id);
    const stage = projectStage(state, project);
    return {
      emoji: project.emoji,
      name: project.name,
      done: stage === 'building' || stage === 'done',
      needs: [
        ...unlocked(state, data, project.unlock),
        ...money(projectMoneyLeft(state, project)),
        ...project.needs.map((n, i): PinNeed => {
          const item = n.item ? data.itemById[n.item] : undefined;
          return {
            kind: 'item',
            emoji: item?.emoji ?? n.emoji ?? '📦',
            name: item?.name ?? n.name ?? '',
            have: (given[i] ?? 0) + deliverable(state, data, project, i),
            need: n.qty,
            from: item ? pinSources(data, item.id) : kindSources(data, n.category),
          };
        }),
      ],
    };
  }

  if (pin.kind === 'pet') {
    const pet = data.petById[pin.id];
    if (!pet) return null;
    const { emoji, name, meet, from, rescue, soar } = pet;
    const needs: PinNeed[] = meet
      ? [
          {
            kind: 'gift',
            emoji: '🍖',
            name: '',
            have: giftsOf(state, pet.id),
            need: meet.gifts,
            from: [data.trailById[meet.site]!],
          },
        ]
      : from?.egg
        ? [
            ...items([{ itemId: from.egg, qty: 1 }]).map((n) => ({
              ...n,
              from: from.foes.map((id) => data.enemyById[id]!),
            })),
            // 새끼 용은 알을 깨울 때 바칠 것까지
            ...items((soar?.offer ?? []).map((itemId) => ({ itemId, qty: 1 }))),
          ]
        : [
            {
              kind: 'win',
              emoji: '⚔️',
              name: '',
              have: 0,
              need: 1,
              from: rescue
                ? [{ emoji: '🐟', name: rescue.hint }]
                : (from?.foes ?? []).map((id) => data.enemyById[id]!),
            },
          ];
    return { emoji, name, done: hasPet(state, pet.id), needs };
  }

  const tool = data.toolById[pin.id];
  if (!tool) return null;
  const { emoji } = tool;
  if (pin.kind === 'awake') {
    if (!tool.awake) return null;
    const mine = awakenItems(data);
    return {
      emoji,
      name: tool.awake.name,
      done: isAwake(state, tool.id),
      // 다섯 가운데 아무거나 하나면 된다
      needs: [
        {
          kind: 'item',
          emoji: '🌠',
          name: mine.map((x) => x.name).join('·'),
          have: mine.reduce((n, x) => n + owned(x.id), 0),
          need: 1,
          from: [{ emoji: '📜', name: data.legends.book.name }],
        },
      ],
    };
  }
  if (pin.kind === 'plus') {
    const plus = gearPlus(state, tool.id);
    const done = plus >= maxPlus(data);
    const cost = upgradeCost(state, data, tool, plus);
    return {
      emoji,
      name: tool.name,
      ...(!done && { plus: plus + 1 }),
      done,
      needs: done ? [] : [...money(cost.money), ...items(cost.items)],
    };
  }
  const door = tool.made?.door;
  const guard = door && data.fields.fields.flatMap((f) => f.doors).find((d) => d.id === door);
  const foe = guard && data.enemyById[guard.guard!.foe];
  const field = data.fields.fields.find((f) => f.doors.some((d) => d.id === door));
  return {
    emoji,
    name: tool.name,
    done: state.tools.owned.includes(tool.id),
    needs: [
      ...unlocked(state, data, tool.unlock),
      ...(foe && field
        ? [
            {
              kind: 'boss' as const,
              emoji: foe.emoji,
              name: foe.name,
              have: bossBeaten(state, tool) ? 1 : 0,
              need: 1,
              from: [field],
            },
          ]
        : []),
      ...money(toolPrice(state, data, tool)),
      ...items(madeItems(tool)),
    ],
  };
}

const unlocked = (
  state: GameState,
  data: GameData,
  unlock: Parameters<typeof isUnlocked>[2],
): PinNeed[] =>
  isUnlocked(state, data, unlock)
    ? []
    : [{ kind: 'unlock', emoji: '🔒', name: '', have: 0, need: 1, from: [] }];
