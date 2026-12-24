/**
 * 검증을 마친 GameData를 글자로 싸고 푼다(M7-06).
 * 사이트를 만들 때 한 번 검증해 싸 두면, 폰에서는 검증 코드 없이 풀기만 해서 첫 화면이 가벼워진다.
 * 목록과 '아이디로 찾기' 표는 같은 객체를 가리키므로, 두 번째부터는 처음 나온 자리만 적는다.
 */
import type { GameData } from './validate';

const REF = '$ref';
type Node = Record<string, unknown>;
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null;

/** 개발하는 사람만 보는 메모(note)와, 따로 받는 보스 안내(foeTips.ts)·필드의 나무와 바위(fieldProps.ts)를 뺀다. 화면에 나오는 메모가 있는 파일은 그대로 둔다 */
const SHOWN_NOTES = new Set(['bank', 'reputation', 'world']);
export function dropNotes(data: GameData): GameData {
  const seen = new Set<object>();
  const walk = (value: unknown, drop: boolean) => {
    if (!isNode(value) || seen.has(value)) return;
    seen.add(value);
    if (drop && typeof value.note === 'string') delete value.note;
    for (const v of Object.values(value)) walk(v, drop);
  };
  const root = structuredClone(data) as unknown as Node;
  // 남길 것을 먼저 훑어 표시한다. 색인(weatherById 등)에서 같은 것을 다시 만나도 그대로 둔다
  for (const k of SHOWN_NOTES) walk(root[k], false);
  walk(root, true);
  for (const e of (root as unknown as GameData).combat.enemies) delete e.tips;
  for (const f of (root as unknown as GameData).fields.fields) f.props.length = 0;
  return root as unknown as GameData;
}

/**
 * 같은 꼴의 작은 것이 줄지은 목록(필드의 나무·돌 천사백 개 같은 것)은 칸 이름을 한 번만 적고
 * 값을 칸마다 모아 적는다. 비슷한 값이 붙어 있어 훨씬 작게 눌린다(M8-10b)
 */
const COLS = '$cols';
function columnKeys(list: readonly unknown[], seen: ReadonlyMap<object, unknown>): string[] | null {
  const [head] = list;
  if (list.length < 3 || !isNode(head) || Array.isArray(head)) return null;
  const keys = Object.keys(head);
  const same = (v: unknown) =>
    isNode(v) &&
    !Array.isArray(v) &&
    !seen.has(v) &&
    Object.keys(v).join() === keys.join() &&
    Object.values(v).every((x) => !isNode(x));
  return keys.length > 0 && new Set(list).size === list.length && list.every(same) ? keys : null;
}

/**
 * '아이디로 찾기' 표가 이미 적은 목록을 그대로 되짚은 것이면 어느 목록을 무슨 칸으로 찾는지만 적는다.
 * 아이디를 두 번 적지 않아 콘텐츠 묶음이 크게 준다(M8-06d)
 */
const INDEX = '$index';
function indexOf(
  root: unknown,
  value: Node,
  seen: ReadonlyMap<object, string[]>,
): { list: string[]; key: string } | null {
  const rows = Object.entries(value);
  const [head] = rows;
  const at = head && isNode(head[1]) ? seen.get(head[1]) : undefined;
  if (!at || Array.isArray(value)) return null;
  const list = at.slice(0, -1);
  const from = list.reduce<unknown>((o, k) => (o as Node)[k], root);
  if (!Array.isArray(from) || from.length !== rows.length) return null;
  if (!rows.every(([, v], i) => v === from[i])) return null;
  const key = Object.keys(head![1] as Node).find((k) =>
    rows.every(([id, v]) => (v as Node)[k] === id),
  );
  return key ? { list, key } : null;
}

export function packGameData(data: GameData): string {
  const seen = new Map<object, string[]>();
  const walk = (value: unknown, path: string[]): unknown => {
    if (!isNode(value)) return value;
    const first = seen.get(value);
    if (first) return { [REF]: first };
    seen.set(value, path);
    const index = indexOf(data, value, seen);
    if (index) return { [INDEX]: index };
    const keys = Array.isArray(value) && columnKeys(value, seen);
    if (keys) {
      const rows = value as Node[];
      rows.forEach((v, i) => seen.set(v, [...path, String(i)]));
      return { [COLS]: Object.fromEntries(keys.map((k) => [k, rows.map((v) => v[k])])) };
    }
    if (Array.isArray(value)) return value.map((v, i) => walk(v, [...path, String(i)]));
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, [...path, k])]));
  };
  return JSON.stringify(walk(data, []));
}

export function unpackGameData(packed: string): GameData {
  const root = JSON.parse(packed) as Node;
  // 모아 적은 목록을 먼저 편다. 다른 곳에서 그 안의 것을 가리킬 수 있다
  const spread = (node: Node) => {
    for (const [k, v] of Object.entries(node)) {
      if (!isNode(v)) continue;
      const cols = v[COLS] as Record<string, unknown[]> | undefined;
      if (!cols) {
        spread(v);
        continue;
      }
      const keys = Object.keys(cols);
      node[k] = cols[keys[0]!]!.map((_, i) =>
        Object.fromEntries(keys.map((key) => [key, cols[key]![i]])),
      );
    }
  };
  spread(root);
  const at = (path: string[]) => path.reduce<unknown>((o, k) => (o as Node)[k], root);
  const walk = (node: Node) => {
    for (const [k, v] of Object.entries(node)) {
      if (!isNode(v)) continue;
      const index = v[INDEX] as { list: string[]; key: string } | undefined;
      if (index) {
        const rows = at(index.list) as Node[];
        node[k] = Object.fromEntries(rows.map((row) => [row[index.key] as string, row]));
        continue;
      }
      const ref = v[REF];
      if (Array.isArray(ref)) node[k] = at(ref as string[]);
      else walk(v);
    }
  };
  walk(root);
  return root as unknown as GameData;
}
