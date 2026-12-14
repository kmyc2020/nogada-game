import type { ComponentChildren } from 'preact';
import { buildInfo, formatBuildInfo } from '../buildInfo';
import type { Route } from '../router';
import { text } from '../text.ko';
import { SaveMenu } from './SaveMenu';

function ScreenFrame({ route, children }: { route: Route; children?: ComponentChildren }) {
  const t = text.screens[route];
  return (
    <section
      class="screen"
      aria-labelledby={`screen-${route}-title`}
      data-testid={`screen-${route}`}
    >
      <h1 id={`screen-${route}-title`} class="screen__title">
        {t.title}
      </h1>
      <p class="muted">{t.intro}</p>
      {children}
    </section>
  );
}

const ComingSoon = () => <p class="card muted">{text.screens.comingSoon}</p>;

export function WorkScreen() {
  return (
    <ScreenFrame route="work">
      <ComingSoon />
    </ScreenFrame>
  );
}

export function MarketScreen() {
  return (
    <ScreenFrame route="market">
      <ComingSoon />
    </ScreenFrame>
  );
}

export function AssetsScreen() {
  return (
    <ScreenFrame route="assets">
      <ComingSoon />
    </ScreenFrame>
  );
}

export function TownScreen() {
  return (
    <ScreenFrame route="town">
      <ComingSoon />
    </ScreenFrame>
  );
}

export function MoreScreen() {
  return (
    <ScreenFrame route="more">
      <SaveMenu now={() => Date.now()} />
      <p class="build-info" data-testid="build-info" aria-label={text.buildInfoLabel}>
        {formatBuildInfo(buildInfo)}
      </p>
    </ScreenFrame>
  );
}
