import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { DayReport } from '../../core/state';
import { DayReportDialog } from '../components/DayReportDialog';
import { DebugPanel, isDebugMode } from '../components/DebugPanel';
import { IntroDialog } from '../components/IntroDialog';
import { UiContext, type UiOverlays } from '../uiContext';
import { useRoute, type Route } from '../router';
import { ArenaScreen } from '../screens/ArenaScreen';
import { LabScreen } from '../screens/LabScreen';
import { MarketScreen } from '../screens/MarketScreen';
import { AssetsScreen } from '../screens/AssetsScreen';
import { MoreScreen } from '../screens/Screens';
import { TownScreen } from '../screens/TownScreen';
import { TradeScreen } from '../screens/TradeScreen';
import { WorkScreen } from '../screens/WorkScreen';
import { text } from '../text.ko';
import { NavMenu } from './NavMenu';
import { SidePanel } from './SidePanel';
import { StatusBar } from './StatusBar';

const SCREENS: Record<Route, () => preact.JSX.Element> = {
  work: WorkScreen,
  market: MarketScreen,
  assets: AssetsScreen,
  town: TownScreen,
  more: MoreScreen,
  trade: TradeScreen,
  arena: ArenaScreen,
  lab: LabScreen,
};

/**
 * 반응형 틀 (PLAN §7.6)
 *  - 768px 미만: 상태줄 + 본문 + 하단 탭
 *  - 768~1023px: 왼쪽 메뉴 + (상태줄·본문)
 *  - 1024px 이상: 왼쪽 메뉴 + (상태줄·본문) + 오른쪽 패널
 */
export function Shell({ storageOk, firstRun }: { storageOk: boolean; firstRun: boolean }) {
  const route = useRoute();
  const [report, setReport] = useState<DayReport | null>(null);
  const [intro, setIntro] = useState(firstRun);
  const overlays = useMemo<UiOverlays>(
    () => ({ openReport: setReport, openIntro: () => setIntro(true) }),
    [],
  );
  const [debug] = useState(isDebugMode);
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [route]);
  const Screen = SCREENS[route];
  return (
    <UiContext.Provider value={overlays}>
      <div class="shell">
        <StatusBar />
        <NavMenu route={route} />
        <main class="content" ref={mainRef} id="main">
          <div class="content__inner">
            {!storageOk && (
              <p class="notice notice--warn" role="alert">
                {text.boot.storageWarning}
              </p>
            )}
            <Screen />
          </div>
        </main>
        <SidePanel />
      </div>
      {report && <DayReportDialog report={report} onClose={() => setReport(null)} />}
      {intro && <IntroDialog onClose={() => setIntro(false)} />}
      {debug && <DebugPanel />}
    </UiContext.Provider>
  );
}
