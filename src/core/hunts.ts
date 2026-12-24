/**
 * 큰 사냥(M8-06a, LOOP §6): 그 고장의 노가다에서 흔적을 모아 여는 문과, 보스의 성질에 맞춘 준비 넷.
 * 준비 하나마다 문 안의 적이 `fields.json hunts.prep`만큼 약해진다.
 */
import type { DoorDef, FieldDef, GameData, HuntNature } from '../data';
import { moonOn, skyOn } from './calendar';
import { dishOf, todaysMeals } from './cooking';
import type { GameEvent } from './events';
import { gemOf, gemsIn } from './gems';
import { companion, petAttrs, soarOf } from './pets';
import { isUnlocked, statValue } from './progression';
import { gearInUse } from './repair';
import { deriveRng } from './rng';
import type { GameState } from './state';
import { STAT } from './statIds';
import { isRainbowDay, weatherOn } from './world';

export interface HuntTrace {
  found: number;
  /** 흔적을 못 만난 판 수. 만나면 0 */
  missed: number;
}
const NO_TRACE: HuntTrace = { found: 0, missed: 0 };

export const traceOf = (state: GameState, doorId: string): HuntTrace =>
  state.fields.traces[doorId] ?? NO_TRACE;

/** 문을 여는 데 드는 흔적의 수(최종 보스는 셋) */
export const traceNeed = (data: GameData, door: DoorDef): number =>
  door.guard?.hunt?.need ?? data.fields.hunts.need;

/** 아직 흔적이 모자라 잠긴 문인지. 한 번 열리면 영영 열려 있다 */
export const isSealed = (state: GameState, data: GameData, door: DoorDef): boolean =>
  !!door.guard?.hunt && traceOf(state, door.id).found < traceNeed(data, door);

/** 큰 사냥의 문들 */
export const huntDoors = (data: GameData): { field: FieldDef; door: DoorDef }[] =>
  data.fields.fields.flatMap((field) =>
    field.doors.filter((d) => d.guard?.hunt).map((door) => ({ field, door })),
  );

/** 직접 한 판을 끝냈다: 이 고장에 잠긴 큰 사냥의 문이 있으면 가끔 흔적을 찾는다(초안을 바꾼다) */
export function sniffTrace(draft: GameState, data: GameData, emit: (e: GameEvent) => void): void {
  const { chance, within } = data.fields.hunts;
  const next = huntDoors(data).find(({ door }) => {
    const hunt = door.guard!.hunt!;
    return (
      hunt.region === draft.player.regionId &&
      isSealed(draft, data, door) &&
      isUnlocked(draft, data, hunt.unlock)
    );
  });
  if (!next) return;
  const { id } = next.door;
  const need = traceNeed(data, next.door);
  const { found, missed } = traceOf(draft, id);
  const rng = deriveRng(draft.meta.seed, 'trace', found, missed, id);
  const hit = missed + 1 >= within || rng.chance(chance);
  draft.fields.traces[id] = hit ? { found: found + 1, missed: 0 } : { found, missed: missed + 1 };
  if (hit) emit({ type: 'hunt/trace', door: id, field: next.field.id, found: found + 1, need });
}

export type PrepKind = 'pet' | 'food' | 'gem' | 'alloy';

export const natureOf = (data: GameData, door: DoorDef): HuntNature | null =>
  data.fields.hunts.natures.find((n) => n.id === door.guard?.hunt?.nature) ?? null;

/** 네 성질을 모두 지닌 적의 문인지(M8-06b) */
export const isWhole = (data: GameData, door: DoorDef): boolean =>
  door.guard?.hunt?.nature === data.fields.hunts.whole.id;

/** 큰 사냥이면 그 성질의 이름과 빛깔 */
export const huntLookOf = (
  data: GameData,
  door: DoorDef,
): { name: string; emoji: string; color: string } | null =>
  isWhole(data, door) ? data.fields.hunts.whole : natureOf(data, door);

/** 갖춘 준비 넷: 성질이 하나면 펫·음식·보석·쇠, 넷을 모두 지녔으면 성질마다 아무것이나 하나 */
export const prepCount = (state: GameState, data: GameData, door: DoorDef): number => {
  if (isWhole(data, door))
    return data.fields.hunts.natures.filter((n) => prepsFor(state, data, n).some((p) => p.ok))
      .length;
  const nature = natureOf(data, door);
  return nature ? prepsFor(state, data, nature).filter((p) => p.ok).length : 0;
};

/** 이 음식이 그 성질을 이기는 음식인지 */
function fitsNature(data: GameData, { food }: HuntNature, itemId: string): boolean {
  const parts =
    data.cooking.secrets.find((s) => s.item === itemId)?.items ?? dishOf(data, itemId)?.items ?? [];
  return (
    food.items.some((id) => parts.includes(id)) ||
    food.groups.some((g) => (dishOf(data, itemId)?.needs[g] ?? 0) > 0)
  );
}

/** 이 음식이 이기는 첫 성질(드문 짝인 산삼부터 본다) */
export const natureOfMeal = (data: GameData, itemId: string): HuntNature | null =>
  [...data.fields.hunts.natures].reverse().find((n) => fitsNature(data, n, itemId)) ?? null;

/** 이 성질에 맞는 준비 넷을 갖췄는지 */
export function prepsFor(
  state: GameState,
  data: GameData,
  nature: HuntNature,
): { kind: PrepKind; ok: boolean }[] {
  const worn = data.slots
    .filter((slot) => slot.gear)
    .flatMap((slot) => gearInUse(state, data, slot.id)?.id ?? []);
  const ate = todaysMeals(state).some(
    ({ itemId }) => itemId === data.cooking.sky.dish.item || fitsNature(data, nature, itemId),
  );
  const pet = companion(state, data);
  return [
    {
      kind: 'pet',
      // 새끼 용은 네 속성을 모두 지니고 늘 하늘에 있다(M8-06e)
      ok: !!soarOf(state, data) || (!!pet && petAttrs(data, pet).some((a) => a === nature.pet)),
    },
    { kind: 'food', ok: ate },
    {
      kind: 'gem',
      ok: worn.some((id) =>
        gemsIn(state, id).some((g) => gemOf(data, g)?.nature.id === nature.gem),
      ),
    },
    { kind: 'alloy', ok: worn.some((id) => state.gear.alloy[id] === nature.alloy) },
  ];
}

/** 오늘이 이 최종 보스의 제 날씨인지(M8-06b): 더 세고, 더 주고, 져도 그날이 끝나지 않는다 */
export const isOwnSky = (state: GameState, data: GameData, door: DoorDef): boolean => {
  const sky = door.guard?.hunt?.sky;
  const { day } = state.clock;
  const on = (d: number) =>
    d > 0 &&
    (sky?.moon
      ? moonOn(data, d) === sky.moon
      : sky?.days
        ? skyOn(data, state.meta, d).some((k) => sky.days!.includes(k.id))
        : !!sky?.weather?.includes(weatherOn(data, state.meta, d).id));
  return !!sky && (on(day) || (!!sky.next && on(day - 1)) || isFury(state, data, door));
};

/** 오늘 이 문의 보스가 성나 있는지(M9-20c): 한 번 이긴 뒤, 하늘이 달라지는 날마다 */
export const isFury = (state: GameState, data: GameData, door: DoorDef): boolean =>
  !!door.guard?.hunt?.sky?.fury &&
  (state.fields.doors[door.id] ?? 0) > 0 &&
  skyOn(data, state.meta, state.clock.day).length > 0;

/** 오늘 이 문에 대신 나와 있는 성난 적(M8-06e): 한 번 이긴 뒤의 일식·월식에, 나머지 넷은 하늘의 날마다(M9-20c) */
export const ragingFoe = (state: GameState, data: GameData, door: DoorDef): string | null => {
  const { foe, fury } = door.guard?.hunt?.sky ?? {};
  if (fury && isFury(state, data, door)) return fury;
  return foe && (state.fields.doors[door.id] ?? 0) > 0 && isOwnSky(state, data, door) ? foe : null;
};

/** 최종 보스를 이겨 마을에 남은 변화들 */
export const villageChanges = (state: GameState, data: GameData): VillageChange[] =>
  huntDoors(data).flatMap(({ door }) => {
    const { change } = door.guard!.hunt!;
    return change && (state.fields.doors[door.id] ?? 0) > 0 ? [{ ...change, door: door.id }] : [];
  });
/** 그날 무지개가 서는지: 비 갠 이튿날, 또는 물빛 용이 푼 무지개가 있으면 날마다 */
export const isRainbowUp = (state: GameState, data: GameData, day: number): boolean =>
  isRainbowDay(data, state.meta, day) ||
  villageChanges(state, data).some((c) => c.art === 'rainbow');
/** 그 두 고장 사이의 길이 짧아진 시간(M8-06b) */
export const routeCut = (state: GameState, data: GameData, a: string, b: string): number =>
  villageChanges(state, data).reduce(
    (n, { short }) =>
      n + (short && a !== b && [a, b].every((x) => short.between.includes(x)) ? short.hours : 0),
    0,
  );
/** 그 산길을 짐 지고 걸을 때 짧아진 시간 */
export const trailCut = (state: GameState, data: GameData, siteId: string | undefined): number =>
  villageChanges(state, data).reduce(
    (n, { short }) => n + (short && short.site === siteId ? short.hours : 0),
    0,
  );
/** 가게가 밤에도 물건을 팔아 늘어난 손님의 배율 */
export const nightShop = (state: GameState, data: GameData): number =>
  villageChanges(state, data).reduce((n, { shop }) => n * (shop ?? 1), 1);

export type VillageChange = NonNullable<
  NonNullable<NonNullable<DoorDef['guard']>['hunt']>['change']
> & { door: string };

/** 준비한 만큼 약해지는 체력과 피해의 배율. 제 날씨에는 세진다. 큰 사냥이 아니면 1 */
export function prepMul(
  state: GameState,
  data: GameData,
  door: DoorDef,
): { hp: number; damage: number } {
  if (!door.guard?.hunt) return { hp: 1, damage: 1 };
  const n = prepCount(state, data, door);
  const { hp, damage } = data.fields.hunts.prep;
  const sky = isOwnSky(state, data, door) ? data.fields.hunts.sky : { hp: 1, damage: 1 };
  // 용 비늘 갑옷은 어느 성질이든 조금씩 막는다
  const scale = Math.max(0, 1 - statValue(state, data, STAT.huntGuard));
  return { hp: hp ** n * sky.hp, damage: damage ** n * sky.damage * scale };
}
