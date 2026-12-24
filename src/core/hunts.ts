/**
 * 큰 사냥(M8-06a, LOOP §6): 그 고장의 노가다에서 흔적을 모아 여는 문과, 보스의 성질에 맞춘 준비 넷.
 * 준비 하나마다 문 안의 적이 `fields.json hunts.prep`만큼 약해진다.
 */
import type { DoorDef, FieldDef, GameData, HuntNature } from '../data';
import { dishOf, todaysMeals } from './cooking';
import type { GameEvent } from './events';
import { gemOf, gemsIn } from './gems';
import { companion } from './pets';
import { isUnlocked } from './progression';
import { gearInUse } from './repair';
import { deriveRng } from './rng';
import type { GameState } from './state';

export interface HuntTrace {
  found: number;
  /** 흔적을 못 만난 판 수. 만나면 0 */
  missed: number;
}
const NO_TRACE: HuntTrace = { found: 0, missed: 0 };

export const traceOf = (state: GameState, doorId: string): HuntTrace =>
  state.fields.traces[doorId] ?? NO_TRACE;

/** 아직 흔적이 모자라 잠긴 문인지. 한 번 열리면 영영 열려 있다 */
export const isSealed = (state: GameState, data: GameData, door: DoorDef): boolean =>
  !!door.guard?.hunt && traceOf(state, door.id).found < data.fields.hunts.need;

/** 큰 사냥의 문들 */
export const huntDoors = (data: GameData): { field: FieldDef; door: DoorDef }[] =>
  data.fields.fields.flatMap((field) =>
    field.doors.filter((d) => d.guard?.hunt).map((door) => ({ field, door })),
  );

/** 직접 한 판을 끝냈다: 이 고장에 잠긴 큰 사냥의 문이 있으면 가끔 흔적을 찾는다(초안을 바꾼다) */
export function sniffTrace(draft: GameState, data: GameData, emit: (e: GameEvent) => void): void {
  const { chance, within, need } = data.fields.hunts;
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
  const { found, missed } = traceOf(draft, id);
  const rng = deriveRng(draft.meta.seed, 'trace', found, missed, id);
  const hit = missed + 1 >= within || rng.chance(chance);
  draft.fields.traces[id] = hit ? { found: found + 1, missed: 0 } : { found, missed: missed + 1 };
  if (hit) emit({ type: 'hunt/trace', door: id, field: next.field.id, found: found + 1, need });
}

export type PrepKind = 'pet' | 'food' | 'gem' | 'alloy';

export const natureOf = (data: GameData, door: DoorDef): HuntNature | null =>
  data.fields.hunts.natures.find((n) => n.id === door.guard?.hunt?.nature) ?? null;

/** 이 성질에 맞는 준비 넷을 갖췄는지 */
export function prepsFor(
  state: GameState,
  data: GameData,
  nature: HuntNature,
): { kind: PrepKind; ok: boolean }[] {
  const worn = data.slots
    .filter((slot) => slot.gear)
    .flatMap((slot) => gearInUse(state, data, slot.id)?.id ?? []);
  const { food } = nature;
  const ate = todaysMeals(state).some(({ itemId }) => {
    const parts = data.cooking.secrets.find((s) => s.item === itemId)?.items ?? [];
    return (
      food.items.some((id) => parts.includes(id)) ||
      food.groups.some((g) => (dishOf(data, itemId)?.needs[g] ?? 0) > 0)
    );
  });
  return [
    { kind: 'pet', ok: companion(state, data)?.own.attr === nature.pet },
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

/** 준비한 만큼 약해지는 체력과 피해의 배율. 큰 사냥이 아니면 1 */
export function prepMul(
  state: GameState,
  data: GameData,
  door: DoorDef,
): { hp: number; damage: number } {
  const nature = natureOf(data, door);
  if (!nature) return { hp: 1, damage: 1 };
  const n = prepsFor(state, data, nature).filter((p) => p.ok).length;
  const { hp, damage } = data.fields.hunts.prep;
  return { hp: hp ** n, damage: damage ** n };
}
