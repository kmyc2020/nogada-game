import { buildInfo, formatBuildInfo } from './buildInfo';
import { text } from './text.ko';

export function App() {
  return (
    <main class="splash">
      <h1 class="splash__title">{text.gameTitle}</h1>
      <p class="splash__subtitle">{text.gameSubtitle}</p>
      <p class="splash__notice">{text.buildingNotice}</p>
      <footer class="build-info" data-testid="build-info">
        {formatBuildInfo(buildInfo)}
      </footer>
    </main>
  );
}
