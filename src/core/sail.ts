/**
 * 내 배로 바다(M9-60a, IDEAS 38): 배를 몰아 안개 속 작은 섬 열 곳을 찾는다.
 * 시간을 쓰지 않고, 잃는 것도 없다. 처음 닿은 섬에서만 작은 것을 받는다.
 * 맞바꾸기는 하루에 한 번, 값이 같거나 조금 밑진다(돈벌이가 아니라 구경 삼아).
 */
import type { GameData } from '../data';
import { SAIL, type Barter, type CargoKind, type IsleDef } from '../data/sail';
import type { RejectReason } from './events';
import { isSpoiled } from './market';
import { currentGrade, isUnlocked } from './progression';
import { createRng } from './rng';
import type { GameState } from './state';
import { storageFree } from './storage';
import { minutesLeftOf } from './time';

/** 바다의 칸 수(칸 하나는 100) */
export const SEA_COLS = 28;
export const SEA_ROWS = 26;

export const canSail = (state: GameState, data: GameData): boolean =>
  state.player.regionId === data.game.start.regionId &&
  isUnlocked(state, data, { grade: SAIL.grade });

/** 오늘 그 섬에서 귀한 것 */
export function dealToday(state: GameState, isle: string): { want: Barter; give: Barter } | null {
  const list = SAIL.deals[isle];
  return list ? list[state.clock.day % list.length]! : null;
}

export const freshHave = (state: GameState, data: GameData, itemId: string): number =>
  state.inventory
    .filter((l) => l.itemId === itemId && !isSpoiled(data, itemId, l.age))
    .reduce((n, l) => n + l.qty, 0);

export function dealBlock(state: GameState, data: GameData, isle: string): RejectReason | null {
  const deal = dealToday(state, isle);
  if (!deal) return 'nothing-here';
  if (state.sail.day === state.clock.day) return 'already-done';
  const { want, give } = deal;
  if (freshHave(state, data, want[0]) < want[1]) return 'not-enough-items';
  const size = ([id, qty]: Barter) => data.itemById[id]!.volume * qty;
  return size(give) - size(want) > storageFree(state, data) ? 'storage-full' : null;
}

// ── 뱃길 장사(IDEAS 38나) ─────────────────────────────

/** 배가 떠나는 물빛나루 */
export const HARBOR = { x: 1400, y: 120 };
/** 짝수 날은 밀물, 홀수 날은 썰물. 물살이 거꾸로 흐른다 */
export const isEbb = (day: number): boolean => day % 2 === 1;

export interface CargoOrder {
  isle: IsleDef;
  kind: CargoKind;
}
/** 오늘 맡을 수 있는 짐 셋. 가 본 섬에서만 부른다 */
export function cargoToday(state: GameState): CargoOrder[] {
  const { needs, kinds } = SAIL.cargo;
  const isles = SAIL.isles.filter((i) => state.sail.found.includes(i.id));
  if (isles.length < needs) return [];
  const rng = createRng(state.meta.seed, 'sail.cargo', state.clock.day);
  return kinds.map((kind) => ({ kind, isle: isles.splice(rng.int(0, isles.length - 1), 1)[0]! }));
}
export function cargoBlock(state: GameState, data: GameData): RejectReason | null {
  if (!canSail(state, data) || state.sail.found.length < SAIL.cargo.needs) return 'nothing-here';
  if (state.sail.cargo === state.clock.day) return 'already-done';
  return minutesLeftOf(state, data) < SAIL.cargo.minutes ? 'not-enough-time' : null;
}
const awayFrom = ({ at }: IsleDef): number => Math.hypot(at[0] - HARBOR.x, at[1] - HARBOR.y);
const FARTHEST = Math.max(...SAIL.isles.map(awayFrom));
/** 온전한 상자만큼, 멀수록 더 */
export function cargoPay(state: GameState, data: GameData, isleId: string, kept: number): number {
  const { boxes, far, pay } = SAIL.cargo;
  const isle = SAIL.isles.find((i) => i.id === isleId)!;
  const full = pay[Math.min(pay.length, currentGrade(state, data).order) - 1]!;
  const share = 1 - far + (far * awayFrom(isle)) / FARTHEST;
  return Math.round((full * share * kept) / boxes);
}

/** 걷은 안개를 더한다. 틀린 값은 버린다 */
export const clearFog = (old: readonly number[], add: readonly number[]): number[] =>
  Array.from(
    { length: SEA_ROWS },
    (_, r) => ((old[r] ?? 0) | (Math.max(0, Math.floor(add[r] ?? 0)) % 2 ** SEA_COLS)) >>> 0,
  );
