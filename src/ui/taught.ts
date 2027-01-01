/** 저장에 적히지 않는 놀이의 설명을 폈는지 이 기기가 기억한다. 못 적으면 켜 둔 동안만 */
import type { Taught } from '../minigames/engine/lesson';

const KEY = 'nogada-game/how';
const now = new Set<string>();
const read = (): string[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((k) => typeof k === 'string') : [];
  } catch {
    return [];
  }
};

export const taughtOf = (id: string): Taught => ({
  has: (key) => now.has(`${id}.${key}`) || read().includes(`${id}.${key}`),
  add(key) {
    const name = `${id}.${key}`;
    now.add(name);
    const list = read();
    if (list.includes(name)) return;
    try {
      localStorage.setItem(KEY, JSON.stringify([...list, name]));
    } catch {
      // 사생활 보호 창이면 이번만
    }
  },
});
