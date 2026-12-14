/**
 * E2E 테스트 훅: 주소에 `?test=1`이 있을 때만 window.__nogadaTest를 연다.
 * E2E가 시간·실력에 흔들리지 않게 상태를 직접 조작한다(미니게임 성과 주입은 M1-11).
 */
import type { GameStore } from '../store/gameStore';

export interface NogadaTestApi {
  dispatch: GameStore['dispatch'];
  getState: GameStore['getState'];
  /** 대기 중인 자동 저장을 바로 쓴다 */
  flush: GameStore['flush'];
}

declare global {
  interface Window {
    __nogadaTest?: NogadaTestApi;
  }
}

export function isTestMode(): boolean {
  return new URLSearchParams(location.search).has('test');
}

export function installTestHooks(game: GameStore): () => void {
  if (!isTestMode()) return () => {};
  window.__nogadaTest = { dispatch: game.dispatch, getState: game.getState, flush: game.flush };
  return () => {
    delete window.__nogadaTest;
  };
}
