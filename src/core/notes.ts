/**
 * 바닷가에 떠내려오는 쪽지 (M9-30i): 두 줄 수수께끼(IDEAS 24나)나 찢어진 풍경 그림(24가).
 *
 * - 며칠에 한 번 바닷가에 병이 떠내려온다. 줍기 전에는 사라지지 않는다.
 * - 쪽지를 지니면 마을과 숲 어디서나 땅을 파 볼 수 있다. 틀려도 잃는 것이 없고 시간도 쓰지 않는다.
 * - 저마다 한 번씩만 나온다. 모르겠으면 도로 띄워 보내고 다른 것을 기다린다.
 */
import type { GameData } from '../data';
import type { PictureDef, RiddleDef } from '../data/schema';
import { affairShare } from './affairs';
import { currentGrade, isUnlocked } from './progression';
import { createRng } from './rng';
import type { GameState } from './state';

export interface NoteState {
  /** 떠내려왔거나 지닌 쪽지 */
  id: string | null;
  held: boolean;
  /** 다음 병이 떠내려오는 날 */
  day: number;
  found: string[];
}
export const NO_NOTE: NoteState = { id: null, held: false, day: 0, found: [] };

export const riddleOf = (data: GameData, id: string | null): RiddleDef | null =>
  data.notes.riddles.find((r) => r.id === id) ?? null;
export const pictureOf = (data: GameData, id: string | null): PictureDef | null =>
  data.notes.pictures.find((p) => p.id === id) ?? null;

/** 지금 갈 수 있는 곳의, 아직 찾지 않은 쪽지 */
function fresh(state: GameState, data: GameData): string[] {
  const { riddles, pictures, region, easy } = data.notes;
  const { found } = state.note;
  const reach = (where: string) => {
    const def = data.fieldById[where] ?? data.regionById[where]!;
    return isUnlocked(state, data, def.unlock);
  };
  const left = (list: readonly { id: string }[]) =>
    list.map((n) => n.id).filter((id) => !found.includes(id));
  // 처음 몇은 사는 마을의 수수께끼다
  if (found.length < easy) return left(riddles.filter((r) => r.region === region));
  return [
    ...left(riddles.filter((r) => reach(r.region))),
    ...left(pictures.filter((p) => reach(p.where))),
  ];
}

/** 새날: 쉴 만큼 쉬었으면 병 하나가 떠내려온다 */
export function rollNote(state: GameState, data: GameData): NoteState {
  const { note } = state;
  const { day } = state.clock;
  if (note.id || day < Math.max(data.notes.fromDay, note.day)) return note;
  const id = createRng(state.meta.seed, 'note', day).pick(fresh(state, data));
  return id ? { ...note, id, held: false } : note;
}

/** 아직 줍지 않은 병이 놓인 자리 */
export function bottleAt(state: GameState, data: GameData): readonly [number, number] | null {
  const { id, held } = state.note;
  const { shore, region } = data.notes;
  if (!id || held || state.player.regionId !== region) return null;
  return createRng(state.meta.seed, 'bottle', id).pick([...shore]) ?? null;
}

/** 지금 서 있는 곳: 필드에 나와 있으면 그 필드, 아니면 마을 */
export const digPlace = (state: GameState): string => state.fields.out?.at ?? state.player.regionId;

export type DigResult = 'found' | 'near' | 'none';

/** 상자에서 그 점까지의 거리(안이면 0) */
const toBox = (x: number, y: number, [bx, by, w, h]: readonly number[]) =>
  Math.hypot(Math.max(bx! - x, 0, x - bx! - w!), Math.max(by! - y, 0, y - by! - h!));

/** 여기를 파면 어떤지 */
export function digAt(state: GameState, data: GameData, x: number, y: number): DigResult {
  const { id, held } = state.note;
  if (!id || !held) return 'none';
  const { reach, near } = data.notes;
  const here = digPlace(state);
  const riddle = riddleOf(data, id);
  const picture = pictureOf(data, id);
  let d = Infinity;
  if (picture?.where === here) d = Math.hypot(picture.at[0] - x, picture.at[1] - y);
  if (riddle?.region === here) {
    const boxes = [
      ...(riddle.box ? [riddle.box] : []),
      ...data.mapByRegion[here]!.places.filter((p) => riddle.places?.includes(p.id)).map(
        ({ art }) => [art.x, art.y, art.w, art.h] as const,
      ),
    ];
    d = Math.min(...boxes.map((b) => toBox(x, y, b)));
  }
  return d <= reach ? 'found' : d <= near ? 'near' : 'none';
}

/** 파냈을 때 나오는 것 */
export function noteGift(state: GameState, data: GameData, id: string) {
  const { gifts, pay } = data.notes;
  const tier = gifts[Math.min(gifts.length, currentGrade(state, data).order) - 1]!;
  const [itemId, qty] = createRng(state.meta.seed, 'note-gift', id).pick([...tier])!;
  const kind = riddleOf(data, id) ? 'riddle' : 'picture';
  return { money: pay[kind] * affairShare(state, data), items: [{ itemId, qty }] };
}

export const noteCount = (data: GameData): number =>
  data.notes.riddles.length + data.notes.pictures.length;
