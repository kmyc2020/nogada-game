/**
 * 해시 라우팅. `#/`는 마을, `#/at/<장소 ID>`는 그 장소의 창, 나머지는 덮어 여는 창.
 * GitHub Pages에 SPA 폴백이 없어도 새로고침이 되고, 안드로이드 뒤로 가기 버튼으로 창이 닫힌다.
 */
import { useEffect, useState } from 'preact/hooks';

/** 장소가 아닌, 마을 위에 여는 창 */
export const PANELS = ['map', 'bag', 'book', 'menu', 'lab', 'cheat'] as const;
export type Panel = (typeof PANELS)[number];
export type Route =
  { kind: 'world' } | { kind: 'at'; placeId: string } | { kind: 'panel'; panel: Panel };

export function parseHash(hash: string): Route {
  const [name = '', arg = ''] = hash.replace(/^#\/?/, '').split('?')[0]!.split('/');
  if (name === 'at' && arg) return { kind: 'at', placeId: arg };
  if ((PANELS as readonly string[]).includes(name)) return { kind: 'panel', panel: name as Panel };
  return { kind: 'world' };
}

export function hashOf(route: Route): string {
  if (route.kind === 'at') return `#/at/${route.placeId}`;
  return route.kind === 'panel' ? `#/${route.panel}` : '#/';
}

const listeners = new Set<() => void>();
const inApp = () => !!(history.state as { inApp?: boolean } | null)?.inApp;

/** 창 열기. 이미 창이 열려 있으면 갈아 끼워, 뒤로 가기 한 번에 마을로 돌아온다 */
export function open(route: Route): void {
  const here = parseHash(location.hash);
  if (here.kind === 'world') history.pushState({ inApp: true }, '', hashOf(route));
  else history.replaceState(history.state, '', hashOf(route));
  listeners.forEach((f) => f());
}

/** 창 닫기: 마을에서 열었으면 뒤로 가기, 주소로 바로 들어왔으면 마을로 바꿔 끼운다 */
export function close(): void {
  if (parseHash(location.hash).kind === 'world') return;
  if (inApp()) history.back();
  else {
    history.replaceState(null, '', '#/');
    listeners.forEach((f) => f());
  }
}

export function useRoute(): Route {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    listeners.add(onChange);
    window.addEventListener('hashchange', onChange);
    window.addEventListener('popstate', onChange);
    // 첫 그리기와 듣기 시작 사이에 바뀐 주소를 놓치지 않는다
    onChange();
    return () => {
      listeners.delete(onChange);
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener('popstate', onChange);
    };
  }, []);
  return parseHash(hash);
}
