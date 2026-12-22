/**
 * 해시 라우팅(#/market). GitHub Pages에 SPA 폴백이 없어도 새로고침이 되고,
 * 안드로이드 뒤로 가기 버튼이 화면 단위로 동작한다.
 */
import { useEffect, useState } from 'preact/hooks';

/** 주 메뉴에 보이는 화면 */
export const NAV_ROUTES = ['work', 'market', 'assets', 'town', 'more'] as const;
export type NavRoute = (typeof NAV_ROUTES)[number];
/** 메뉴에는 없고 주소로만 여는 화면(trade: 보따리 장사, arena: 전투 시험장, lab: 입력 연습) */
export const ROUTES = [...NAV_ROUTES, 'trade', 'arena', 'lab'] as const;
export type Route = (typeof ROUTES)[number];
export const DEFAULT_ROUTE: Route = 'work';

export function parseHash(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? '';
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : DEFAULT_ROUTE;
}

export const hrefOf = (route: Route) => `#/${route}`;

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
