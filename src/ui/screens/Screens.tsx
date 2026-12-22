import type { ComponentChildren } from 'preact';
import { buildInfo, formatBuildInfo } from '../buildInfo';
import { hrefOf, type Route } from '../router';
import { text } from '../text.ko';
import { useOverlays } from '../uiContext';
import { PlayLogSection } from './PlayLogSection';
import { SaveMenu } from './SaveMenu';

export function ScreenFrame({ route, children }: { route: Route; children?: ComponentChildren }) {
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

export function MoreScreen() {
  return (
    <ScreenFrame route="more">
      <section class="card stack">
        <h2 class="card__title">{text.arena.linkTitle}</h2>
        <p class="muted">{text.arena.linkHelp}</p>
        <div class="button-row">
          <a class="button button--primary" href={hrefOf('arena')} data-testid="arena-link">
            {text.arena.linkButton}
          </a>
        </div>
      </section>
      <SaveMenu now={() => Date.now()} />
      <IntroAgain />
      <PlayLogSection />
      <section class="card stack">
        <h2 class="card__title">{text.lab.linkTitle}</h2>
        <p class="muted">{text.lab.linkHelp}</p>
        <div class="button-row">
          <a class="button" href={hrefOf('lab')} data-testid="lab-link">
            {text.lab.linkButton}
          </a>
        </div>
      </section>
      <p class="build-info" data-testid="build-info" aria-label={text.buildInfoLabel}>
        {formatBuildInfo(buildInfo)}
      </p>
    </ScreenFrame>
  );
}

function IntroAgain() {
  const { openIntro } = useOverlays();
  return (
    <section class="card stack">
      <h2 class="card__title">{text.intro.againTitle}</h2>
      <p class="muted">{text.intro.againHelp}</p>
      <div class="button-row">
        <button type="button" class="button" onClick={openIntro} data-testid="intro-again">
          {text.intro.again}
        </button>
      </div>
    </section>
  );
}
