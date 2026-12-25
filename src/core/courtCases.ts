/** 고을 원님의 다툼(M9-40h): 어느 다툼을 맡길지, 누구 말이 사실과 어긋나는지. 창·판과 함께 뒤에서 받는다 */
import type { GameData } from '../data';
import type { Look } from '../data/schema';
import raw from '../data/courtCases.json';
import { courtLeft, judged } from './court';
import { createRng } from './rng';
import type { GameState } from './state';

export interface Tagged {
  text: string;
  /** '무엇:어떻다' */
  tag?: string;
}
export interface CourtCase {
  id: string;
  name: string;
  emoji: string;
  tale: string;
  sides: { name: string; look: Look; says: Tagged[] }[];
  proofs: (Tagged & { emoji: string; name: string })[];
  /** to = 묻는 사람(0·1은 두 사람, 2는 구경꾼) */
  asks: { to: number; q: string; a: string; mood: string; tag?: string }[];
  liar: number | null;
  truth: string;
  ways: { label: string; say: string }[];
}
export const CASES = raw.list as unknown as CourtCase[];
export const caseById = (id: string): CourtCase | undefined => CASES.find((c) => c.id === id);

/** 물어볼 수 있는 수 */
export const ASKS = 3;

/** 오늘 맡길 다툼. 판결할 때까지 바뀌지 않는다 */
export function caseNow(state: GameState, data: GameData): CourtCase | null {
  if (state.player.regionId !== data.court.region || courtLeft(state, data) !== 0) return null;
  const left = CASES.filter((c) => !state.court.cases[c.id]);
  // 처음은 늘 쉬운 닭 다툼
  if (judged(state) === 0) return left[0] ?? null;
  return createRng(state.meta.seed, 'court', judged(state)).pick(left) ?? null;
}

/** 물음 asked까지 들었을 때 보이는 단서: 사실과 어긋난 말을 한 쪽들, 오해가 풀리는 말의 수 */
export function clues(c: CourtCase, asked: readonly number[]): { liars: number[]; both: number } {
  const cut = (tag: string) => tag.split(':') as [string, string];
  const heard = asked.map((i) => c.asks[i]!);
  const facts = new Map<string, string>();
  for (const { tag } of [...c.proofs, ...heard.filter((a) => a.to === 2)])
    if (tag) facts.set(...cut(tag));
  const claims = [
    ...c.sides.flatMap((s, who) => s.says.map((x) => ({ who, tag: x.tag }))),
    ...heard.filter((a) => a.to < 2).map((a) => ({ who: a.to, tag: a.tag })),
  ];
  const liars = new Set<number>();
  for (const { who, tag } of claims) {
    if (!tag) continue;
    const [k, v] = cut(tag);
    if (k !== 'both' && facts.has(k) && facts.get(k) !== v) liars.add(who);
  }
  return { liars: [...liars], both: heard.filter((a) => a.tag?.startsWith('both:')).length };
}
