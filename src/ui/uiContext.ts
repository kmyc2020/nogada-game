/** 화면 위에 띄우는 창(정산 리포트·처음 안내)을 여는 통로. Village가 제공한다 */
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { DayReport } from '../core/state';

export interface UiOverlays {
  openReport(report: DayReport): void;
  /** 놀이 방법(글 안내) */
  openIntro(): void;
  /** 큰장 잔치(엔딩) */
  openEnding(): void;
  /** 새 게임의 첫 5분(M9-72) */
  openFirst(): void;
}

export const UiContext = createContext<UiOverlays | null>(null);

export function useOverlays(): UiOverlays {
  const value = useContext(UiContext);
  if (!value) throw new Error('UiContext가 없습니다');
  return value;
}
