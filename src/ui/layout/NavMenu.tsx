import { promotionBlock } from '../../core/progression';
import { useGame } from '../../store/useGame';
import { hrefOf, NAV_ROUTES, type NavRoute, type Route } from '../router';
import { text } from '../text.ko';

const ICONS: Record<NavRoute, string> = {
  work: '🎣',
  market: '🏪',
  assets: '💰',
  town: '🏘️',
  more: '⚙️',
};

/** 주 메뉴: 모바일은 하단 탭, PC는 왼쪽 메뉴(같은 마크업, CSS로 배치만 바꾼다) */
export function NavMenu({ route }: { route: Route }) {
  // 승급 심사를 받을 수 있으면 마을 탭에 점을 찍는다(해금 알림)
  const promotable = useGame((s, d) => promotionBlock(s, d) === null);
  return (
    <nav class="nav" aria-label={text.nav.label}>
      <div class="nav__title">{text.gameTitle}</div>
      <ul class="nav__list">
        {NAV_ROUTES.map((r) => (
          <li key={r}>
            <a
              class="nav__link"
              href={hrefOf(r)}
              aria-current={r === route ? 'page' : undefined}
              data-testid={`nav-${r}`}
            >
              <span class="nav__icon" aria-hidden="true">
                {ICONS[r]}
              </span>
              <span class="nav__label">{text.nav[r]}</span>
              {r === 'town' && promotable && (
                <span class="nav__dot" data-testid="nav-town-badge" title={text.nav.promotable}>
                  <span class="visually-hidden">{text.nav.promotable}</span>
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
