/** 일옷(M9-20b, IDEAS 31나): 입으면 그 일이 잘되고, 한 벌을 맞추면 더 좋다 */
import type { Effect, GameData, OutfitDef, OutfitPart } from '../data';
import { isUnlocked, priced } from './progression';
import { STAT } from './statIds';
import type { GameState } from './state';

export const OUTFIT_PARTS: readonly OutfitPart[] = ['hat', 'top', 'feet'];

const keyOf = (setId: string, part: OutfitPart): string => `${setId}/${part}`;
export const outfitOf = (data: GameData, id: string | undefined): OutfitDef | undefined =>
  data.outfits.find((x) => x.id === id);
export const ownsPart = (state: GameState, setId: string, part: OutfitPart): boolean =>
  state.outfit.owned.includes(keyOf(setId, part));
export const ownedParts = (state: GameState, setId: string): OutfitPart[] =>
  OUTFIT_PARTS.filter((part) => ownsPart(state, setId, part));
export const wearsAll = (state: GameState, setId: string): boolean =>
  OUTFIT_PARTS.every((part) => state.outfit.worn[part] === setId);
/** 가진 것을 이미 다 입었는지 */
export const dressedIn = (state: GameState, setId: string): boolean =>
  ownedParts(state, setId).every((part) => state.outfit.worn[part] === setId);

export const partPrice = (
  state: GameState,
  data: GameData,
  set: OutfitDef,
  part: OutfitPart,
): number => priced(state, data, STAT.priceTools, set.parts[part].price);

export const outfitOpen = (state: GameState, data: GameData, set: OutfitDef): boolean =>
  isUnlocked(state, data, set.unlock) && isUnlocked(state, data, data.jobById[set.job]!.unlock);

/** 일하러 들어갈 때 갈아입을 옷. 갈아입을 것이 없으면 null */
export function outfitForJob(state: GameState, data: GameData, jobId: string): OutfitDef | null {
  if (!state.outfit.auto || state.jobs.active || state.fields.out) return null;
  const set = data.outfits.find((x) => x.job === jobId);
  if (!set || ownedParts(state, set.id).length === 0 || dressedIn(state, set.id)) return null;
  return set;
}

export const buyPart = (draft: GameState, setId: string, part: OutfitPart): void => {
  draft.outfit.owned.push(keyOf(setId, part));
  draft.outfit.worn[part] = setId;
};

export function outfitEffects(state: GameState, data: GameData): Effect[] {
  const { worn } = state.outfit;
  const effects = OUTFIT_PARTS.flatMap(
    (part) => outfitOf(data, worn[part])?.parts[part].effects ?? [],
  );
  const set = outfitOf(data, worn.top);
  return set && wearsAll(state, set.id) ? [...effects, ...set.full.effects] : effects;
}

/** 마을·필드·창의 주인공이 입은 모습 */
export interface HeroWear {
  robe?: boolean | undefined;
  hat?: OutfitDef['look']['hat'] | undefined;
  shirt?: string | undefined;
  trim?: string | undefined;
  shoes?: string | undefined;
}
export function heroWear(state: GameState, data: GameData, robe: boolean): HeroWear {
  const { hat, top, feet } = state.outfit.worn;
  if (state.outfit.guise === 'bandit') return { shirt: '#4a4038', trim: '#302824' };
  const body = outfitOf(data, top)?.look;
  return {
    robe,
    hat: outfitOf(data, hat)?.look.hat,
    shirt: body?.shirt,
    trim: body?.trim,
    shoes: outfitOf(data, feet)?.look.shoes,
  };
}
