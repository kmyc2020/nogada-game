/**
 * 필드 한 곳을 걸어 다니는 데 필요한 것(M8-08a): 지금 상태에서 적·줍는 것·문·내 힘을 모아 준다.
 * 화면(`minigames/field`)과 시뮬 봇이 함께 쓴다. 저장하지 않는 파생값이다.
 */
import type { DoorDef, FieldDef, GameData, WeatherDef } from '../data';
import type { PetRide } from '../data/schema';
import {
  blizzardAt,
  doorBoss,
  doorOpensOn,
  fieldNow,
  fieldSky,
  petHere,
  type FieldNodeArt,
} from './field';
import {
  ABYSS_BOSS,
  abyssField,
  abyssOf,
  floorFoes,
  isAbyssOpen,
  isBossRoom,
  isFloorClear,
  isLordFloor,
  ABYSS_HOLE,
} from './abyss';
import { hasTrick } from './fame';
import { fighterOf, type Fighter } from './fighter';
import { huntLookOf, isOwnSky, traceNeed, traceOf } from './hunts';
import { companions, soarOf, duelPet, mountOf, type DuelPet } from './pets';
import {
  secretFullOn,
  secretHere,
  secretKey,
  secretLoot,
  secretOpen,
  type SecretDef,
} from './secrets';
import type { GameState } from './state';

export interface PlanFoe {
  /** 그날의 적 번호(`field/fight`의 foe) */
  index: number;
  foeId: string;
  at: readonly [number, number];
  /** 전투 데이터에 곱하는 체력과 피해 */
  hp: number;
  damage: number;
  loot: { itemId: string; qty: number }[];
  /** 부르면 달려올 부하들: 오늘 쓰러뜨리지 않은 적(M9-20c) */
  band?: string[];
  /** 절반 남으면 졸개를 부른다(M9-101 라) */
  crew?: boolean;
}
export interface PlanNode {
  index: number;
  art: FieldNodeArt;
  at: readonly [number, number];
  itemId: string;
  qty: number;
  rare?: string | undefined;
}
export interface PlanDoor extends Omit<PlanFoe, 'index'> {
  id: string;
  /** 닫혀 있으면 다시 열리는 날 */
  opensOn: number | null;
  lit: boolean;
  /** 정예의 문은 작고 푸르다 */
  elite: boolean;
  /** 큰 사냥의 문(M8-06a): 성질의 빛깔과 찾은 흔적. 모자라면 잠겨 있다 */
  hunt: { color: string; emoji: string; found: number; need: number } | null;
  /** 제 날씨를 맞은 최종 보스(M8-06b): 져도 모닥불에서 다시 일어난다 */
  again: boolean;
}
export interface PlanSecret {
  def: SecretDef;
  /** 열쇠를 갖췄거나 이미 열어 둔 곳 */
  can: boolean;
  open: boolean;
  /** 비어 있으면 다시 차는 날 */
  fullOn: number | null;
  /** 가까이서 본 적이 있다 */
  seen: boolean;
  /** 오늘 꺼내면 나오는 것 */
  loot: { itemId: string; qty: number }[];
}
export interface FieldTrip {
  field: FieldDef;
  seed: string;
  fighter: Fighter;
  /** 뒤따르는 둘째 펫. 싸우지는 않지만 숨은 곳은 연다 */
  buddy: DuelPet | null;
  /** 하늘에서 따라오는 새끼 용(M8-06e). 숨결로 보통 적을 쓸어 낸다 */
  dragon: DuelPet | null;
  /** 등에 태워 주는 펫(M8-06c) */
  mount: { id: string; ride: PetRide } | null;
  hp: number;
  belt: string[];
  bombs: number;
  foes: PlanFoe[];
  nodes: PlanNode[];
  doors: PlanDoor[];
  secrets: PlanSecret[];
  /** 두고 온 보따리(M9-76d). 같은 자리의 것은 옆으로 비켜 둔다 */
  bundles: { no: number; at: readonly [number, number]; items: PlanFoe['loot'] }[];
  fireLit: boolean;
  /** 오늘 만날 수 있는 동물 */
  petId: string | null;
  /** 발자국 읽기(사냥꾼 비법): 지도에 오늘의 적과 줍는 것이 보인다 */
  tracks: boolean;
  /** 마을과 다른 하늘(높은 산). 마을과 같은 곳은 null */
  sky: WeatherDef | null;
  /** 끝없는 굴의 구멍(M8-11a): 무너진 갱에서는 들어가는 곳, 굴에서는 다음 층으로 가는 곳 */
  hole: { at: readonly [number, number]; kind: 'enter' | 'down'; open: boolean } | null;
}

/** 필드에 나가 있지 않으면 null */
export function fieldTripFor(state: GameState, data: GameData): FieldTrip | null {
  const { out, days, doors } = state.fields;
  const field = fieldNow(state, data);
  const fighter = fighterOf(state, data);
  const today = field && days[field.id];
  if (!out || !field || !today || !fighter) return null;
  if (out.abyss) return abyssTrip(state, data, fighter);
  const { rooms } = data.trailById[field.site]!;
  const wild = blizzardAt(state, data, field);
  const buddy = companions(state, data)[1];
  const own = soarOf(state, data);
  const soar = own && own.own.hp > 0 ? own : null;
  const mount = mountOf(state, data);
  const mates = () =>
    today.foes.flatMap((f) => {
      const room = rooms.find((r) => r.id === f.room);
      return !f.done && room?.kind === 'fight' ? [room.foe] : [];
    });
  return {
    field,
    seed: `${state.meta.seed}/${field.id}/${today.day}`,
    fighter,
    buddy: buddy ? duelPet(data, buddy) : null,
    dragon: soar && duelPet(data, soar),
    mount: mount && { id: mount.def.id, ride: mount.def.ride! },
    hp: out.hp,
    belt: [...out.belt],
    bombs: out.bombs,
    foes: today.foes.flatMap((f, index) => {
      const room = rooms.find((r) => r.id === f.room);
      if (f.done || room?.kind !== 'fight') return [];
      const { foe: foeId } = room;
      const hp = room.hp * (wild?.hp ?? 1);
      const damage = room.damage * (wild?.damage ?? 1);
      const { scroll } = data.fields.params;
      const loot = [...f.loot, ...(f.scroll ? [{ itemId: scroll, qty: 1 }] : [])];
      return [{ index, foeId, at: field.foes.spots[f.at]!, hp, damage, loot }];
    }),
    nodes: today.nodes.flatMap(({ at, art, itemId, qty, rare, done }, index) =>
      done ? [] : [{ index, art, at: field.nodes.spots[at]!, itemId, qty, rare }],
    ),
    doors: field.doors.map((door) => ({
      id: door.id,
      at: door.at,
      opensOn: doorOpensOn(state, data, door),
      lit: door.id in doors,
      elite: door.guard?.rank === 'elite',
      hunt: huntLook(state, data, door),
      again: isOwnSky(state, data, door),
      ...doorBoss(state, data, field, door),
      ...(door.guard?.band && { band: mates() }),
    })),
    secrets: field.secrets
      .filter((s) => secretHere(state, data, s))
      .map((def) => ({
        def,
        can: secretKey(state, data, def),
        open: secretOpen(state, def),
        fullOn: secretFullOn(state, def),
        seen: def.id in state.fields.secrets,
        loot: secretLoot(state, data, def),
      })),
    bundles: bundlesIn(state, field.id),
    fireLit: !today.rested,
    petId: petHere(state, data, field)?.id ?? null,
    tracks: hasTrick(state, data, data.jobs.explore.id),
    sky: fieldSky(state, data, field),
    hole:
      field.id === data.abyss.at
        ? { at: data.abyss.hole, kind: 'enter', open: isAbyssOpen(state, data) }
        : null,
  };
}

/** 끝없는 굴의 한 층: 적과 다음 층으로 가는 구멍만 있다 */
function abyssTrip(state: GameState, data: GameData, fighter: Fighter): FieldTrip {
  const out = state.fields.out!;
  const run = abyssOf(state)!;
  const field = abyssField(state, data)!;
  const buddy = companions(state, data)[1];
  const left = floorFoes(state, data).filter((f) => !run.beaten.includes(f.index));
  const boss = isBossRoom(data, run);
  return {
    field,
    seed: `${state.meta.seed}/abyss/${run.day}/${run.floor}`,
    fighter,
    buddy: buddy ? duelPet(data, buddy) : null,
    // 새끼 용의 숨결은 깊은 굴까지 닿지 않는다
    dragon: null,
    mount: null,
    hp: out.hp,
    belt: [...out.belt],
    bombs: out.bombs,
    foes: boss ? [] : left,
    nodes: [],
    // 보스는 돌문 안에 있다. 들어가기 전에 버릇을 보여 준다
    doors: boss
      ? left.map((f) => ({
          ...f,
          id: ABYSS_BOSS,
          opensOn: null,
          lit: true,
          elite: false,
          hunt: null,
          again: false,
          crew: run.trial === null && !isLordFloor(data.abyss, run.floor),
        }))
      : [],
    secrets: [],
    bundles: [],
    fireLit: false,
    petId: null,
    tracks: false,
    sky: null,
    // 이어 달리기는 다섯째를 이기면 끝이라 구멍이 위로 데려다준다
    hole: { at: ABYSS_HOLE, kind: 'down', open: isFloorClear(state, data) },
  };
}

function bundlesIn(state: GameState, fieldId: string): FieldTrip['bundles'] {
  const here = state.fields.bundles.filter((b) => b.field === fieldId);
  return here.map((b, i) => {
    const before = here.slice(0, i).filter((o) => o.at[0] === b.at[0] && o.at[1] === b.at[1]);
    const n = before.length;
    const aside = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 30;
    return {
      no: b.no,
      at: [b.at[0] + aside, b.at[1]] as const,
      items: [
        ...Object.entries(b.bag).map(([itemId, qty]) => ({ itemId, qty })),
        ...b.haul.map(({ itemId, qty }) => ({ itemId, qty })),
      ],
    };
  });
}

function huntLook(state: GameState, data: GameData, door: DoorDef): PlanDoor['hunt'] {
  const look = huntLookOf(data, door);
  if (!look) return null;
  const need = traceNeed(data, door);
  const { emoji } = door.guard!.hunt!.trace;
  return { color: look.color, emoji, found: Math.min(need, traceOf(state, door.id).found), need };
}
