/**
 * 하루 한 번 큰 부탁 (M9-05 ②): 전설 이상 아홉 종류가 저마다 하나씩 들어준다.
 *
 * 날이 바뀌면 `favorsOf`가 새것으로 보므로 정산에서 비우지 않는다. 같은 종류가 여럿이어도 하루에 한 번이다.
 */
import type { DoorDef, FieldDef, GameData } from '../data';
import type { PetFavor } from '../data/schema';
import { isUnlocked } from './progression';
import type { GameEvent, RejectReason } from './events';
import { growingPlantings, ripenNow } from './farm';
import { doorFoeId, doorOpensOn } from './field';
import { huntDoors, isSealed, traceNeed, traceOf } from './hunts';
import { addToInventory } from './inventory';
import { petOf } from './pets';
import type { GameState } from './state';
import { storageFree } from './storage';
import { resourceLeft } from './workers';

export interface FavorsState {
  /** 부탁한 날. 오늘이 아니면 아래는 모두 지난 것이다 */
  day: number;
  /** 오늘 부탁을 들어준 펫의 종류 */
  done: string[];
  /** 천마가 태워 줄 남은 횟수 */
  flights: number;
  /** 불새가 다시 불러낸 문. 이기면 지운다 */
  door: string | null;
}
export const NO_FAVORS: FavorsState = { day: 0, done: [], flights: 0, door: null };

export const favorsOf = (state: GameState): FavorsState =>
  state.pets.favor.day === state.clock.day ? state.pets.favor : NO_FAVORS;

/** 불새가 다시 불러낼 수 있는 문: 이겨서 쉬고 있는 우두머리와 그 위 */
export function recallDoors(
  state: GameState,
  data: GameData,
): { field: FieldDef; door: DoorDef; foeId: string }[] {
  return data.fields.fields.flatMap((field) =>
    field.doors
      .filter((d) => d.guard?.rank !== 'elite' && doorOpensOn(state, data, d) !== null)
      .map((door) => ({ field, door, foeId: doorFoeId(data, field, door) })),
  );
}

const nextTrace = (state: GameState, data: GameData) => {
  const open = huntDoors(data).filter(
    ({ door }) => isSealed(state, data, door) && isUnlocked(state, data, door.guard!.hunt!.unlock),
  );
  return open.find((x) => x.door.guard!.hunt!.region === state.player.regionId) ?? open[0];
};

/** 오늘 아직 안 가 본, 특이한 적이 살 수 있는 숲 */
const lairs = (state: GameState, data: GameData): FieldDef[] =>
  data.fields.fields.filter((f) => {
    const seen = state.fields.days[f.id];
    return (
      seen &&
      seen.day !== state.clock.day &&
      data.trailById[f.site]!.rooms.some(
        (r) => r.kind === 'fight' && r.odd && r.odd in f.foes.rooms,
      )
    );
  });

const dryOnes = (state: GameState, data: GameData) =>
  data.workers.sites.filter(
    (s) => s.kind === 'gather' && resourceLeft(state, s) < s.resource.capacity,
  );

const sunk = (state: GameState) =>
  Object.values(state.market[state.player.regionId] ?? {}).filter((c) => c.pressure > 0);

/** 지금 부탁하면 할 일이 있는지 */
function hasWork(state: GameState, data: GameData, favor: PetFavor, door: string | null): boolean {
  switch (favor.kind) {
    case 'mend':
      return Object.keys(state.gear.wear).length > 0;
    case 'haul':
      return (
        storageFree(state, data) > 0 && Object.values(state.depots).some((lots) => lots.length > 0)
      );
    case 'flow':
      return dryOnes(state, data).length > 0;
    case 'track':
      return !!nextTrace(state, data) || lairs(state, data).length > 0;
    case 'recall':
      return recallDoors(state, data).some((d) => d.door.id === door);
    case 'ripen':
      return growingPlantings(state, data, state.clock.day).length > 0;
    case 'market':
      return sunk(state).length > 0;
    case 'flight':
      return true;
    case 'sun':
      return state.clock.hour > data.game.calendar.dayStartHour;
  }
}

export function petFavorBlock(
  state: GameState,
  data: GameData,
  no: number,
  door: string | null = null,
): RejectReason | null {
  const pet = petOf(state, data, no);
  const favor = pet?.def.favor;
  if (!pet || !favor) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  if (favorsOf(state).done.includes(pet.def.id)) return 'favor-done';
  return hasWork(state, data, favor, door) ? null : 'favor-idle';
}

/** 부탁을 들어준다(초안을 바꾼다). petFavorBlock을 통과한 뒤에 부른다 */
export function doFavor(
  draft: GameState,
  data: GameData,
  no: number,
  door: string | null,
): GameEvent[] {
  const { def } = petOf(draft, data, no)!;
  const favor = def.favor!;
  const { day } = draft.clock;
  const today = favorsOf(draft);
  draft.pets.favor = { ...today, day, done: [...today.done, def.id] };
  const events: GameEvent[] = [];
  let n = 0;
  let field: string | null = null;
  switch (favor.kind) {
    case 'mend':
      n = Object.keys(draft.gear.wear).length;
      draft.gear.wear = {};
      break;
    case 'haul':
      n = haul(draft, data);
      break;
    case 'flow': {
      const dry = dryOnes(draft, data);
      n = dry.length;
      for (const s of dry) delete draft.resources[s.id];
      break;
    }
    case 'track': {
      const next = nextTrace(draft, data);
      if (next) {
        const { id } = next.door;
        const found = traceOf(draft, id).found + 1;
        draft.fields.traces[id] = { found, missed: 0 };
        const need = traceNeed(data, next.door);
        events.push({ type: 'hunt/trace', door: id, field: next.field.id, found, need });
      } else {
        const known = lairs(draft, data);
        field = known[day % known.length]!.id;
        draft.pets.tip = { day, field };
      }
      break;
    }
    case 'recall':
      draft.pets.favor.door = door;
      break;
    case 'ripen':
      n = ripenNow(draft, data, day);
      break;
    case 'market': {
      const low = sunk(draft);
      n = low.length;
      for (const cell of low) cell.pressure = 0;
      break;
    }
    case 'flight':
      n = favor.value!;
      draft.pets.favor.flights = n;
      break;
    case 'sun': {
      const was = draft.clock.hour;
      draft.clock.hour = Math.max(data.game.calendar.dayStartHour, was - favor.value!);
      n = was - draft.clock.hour;
      break;
    }
  }
  return [{ type: 'pet/favored', petId: def.id, kind: favor.kind, n, door, field }, ...events];
}

/** 다른 고장 창고의 짐을 빈자리만큼, 비싼 것부터 끌어온다. 옮긴 개수를 돌려준다 */
function haul(draft: GameState, data: GameData): number {
  const price = (id: string) => data.itemById[id]?.basePrice ?? 0;
  const volume = (id: string) => data.itemById[id]?.volume ?? 1;
  const lots = Object.values(draft.depots)
    .flat()
    .sort((a, b) => price(b.itemId) / volume(b.itemId) - price(a.itemId) / volume(a.itemId));
  let free = storageFree(draft, data);
  let moved = 0;
  for (const lot of lots) {
    const qty = Math.min(lot.qty, Math.floor(free / volume(lot.itemId)));
    if (qty <= 0) continue;
    addToInventory(draft.inventory, lot.itemId, qty, lot.age, lot.quality);
    lot.qty -= qty;
    free -= qty * volume(lot.itemId);
    moved += qty;
  }
  for (const [region, left] of Object.entries(draft.depots)) {
    const kept = left.filter((l) => l.qty > 0);
    if (kept.length > 0) draft.depots[region] = kept;
    else delete draft.depots[region];
  }
  return moved;
}
