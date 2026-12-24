/** 설명 글을 떼고 채우는 자리(M9-20). 콘텐츠 묶음과 섞이지 않게 따로 둔다 */
import type { GameData } from './validate';

type Node = Record<string, unknown>;
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null;

/** 물건·도구·적의 설명 글(desc)이 있는 자리를 늘 같은 차례로 짚는다. 첫 화면에 나오는 날씨와 철의 설명은 뺀다 */
function eachWord(data: GameData, visit: (node: Node) => void): void {
  const seen = new Set<object>();
  const walk = (value: unknown) => {
    if (!isNode(value) || seen.has(value)) return;
    seen.add(value);
    if (typeof value.desc === 'string') visit(value);
    for (const v of Object.values(value)) walk(v);
  };
  const { world, ...rest } = data;
  seen.add(world);
  for (const list of Object.values(world)) if (isNode(list)) markAll(list, seen);
  walk(rest);
}
function markAll(value: Node, seen: Set<object>): void {
  if (seen.has(value)) return;
  seen.add(value);
  for (const v of Object.values(value)) if (isNode(v)) markAll(v, seen);
}

/** 설명 글을 비우고 따로 모은다. 창을 열 때 받아 `giveWords`로 채운다(data/words.ts) */
export function takeWords(data: GameData): string[] {
  const words: string[] = [];
  eachWord(data, (node) => {
    words.push(node.desc as string);
    node.desc = '';
  });
  return words;
}

export function giveWords(data: GameData, words: readonly string[]): void {
  let i = 0;
  eachWord(data, (node) => (node.desc = words[i++] ?? ''));
}
