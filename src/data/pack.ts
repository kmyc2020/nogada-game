/**
 * 검증을 마친 GameData를 글자로 싸고 푼다(M7-06).
 * 사이트를 만들 때 한 번 검증해 싸 두면, 폰에서는 검증 코드 없이 풀기만 해서 첫 화면이 가벼워진다.
 * 목록과 '아이디로 찾기' 표는 같은 객체를 가리키므로, 두 번째부터는 처음 나온 자리만 적는다.
 */
import type { GameData } from './validate';

const REF = '$ref';
type Node = Record<string, unknown>;
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null;

export function packGameData(data: GameData): string {
  const seen = new Map<object, string[]>();
  const walk = (value: unknown, path: string[]): unknown => {
    if (!isNode(value)) return value;
    const first = seen.get(value);
    if (first) return { [REF]: first };
    seen.set(value, path);
    if (Array.isArray(value)) return value.map((v, i) => walk(v, [...path, String(i)]));
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, [...path, k])]));
  };
  return JSON.stringify(walk(data, []));
}

export function unpackGameData(packed: string): GameData {
  const root = JSON.parse(packed) as Node;
  const at = (path: string[]) => path.reduce<unknown>((o, k) => (o as Node)[k], root);
  const walk = (node: Node) => {
    for (const [k, v] of Object.entries(node)) {
      if (!isNode(v)) continue;
      const ref = v[REF];
      if (Array.isArray(ref)) node[k] = at(ref as string[]);
      else walk(v);
    }
  };
  walk(root);
  return root as unknown as GameData;
}
