/**
 * 우두머리의 버릇 안내(combat.json의 tips). 싸우기 전 창에서만 보여 주므로 필드 묶음과 함께 받는다.
 * 배포판에서는 `vite.config.ts`가 combat.json을 안내만 추린 것으로 바꾸고, 콘텐츠 묶음에서는 안내를 뺀다.
 */
import type { FoeCard } from './schema';
import raw from './combat.json';

export type FoeTip = NonNullable<FoeCard['tips']>[number];

/** 섞인 보스(`몸&넋`)는 몸의 버릇 둘에 넋의 버릇 둘을 알려 준다 */
export function tipsOf(foeId: string): FoeTip[] {
  const own = (id: string): FoeTip[] => raw.enemies.find((e) => e.id === id)?.tips ?? [];
  const [body, soul] = foeId.split('&') as [string, string?];
  return soul ? [...own(body).slice(0, 2), ...own(soul).slice(0, 2)] : own(body);
}
