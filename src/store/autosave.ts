/**
 * 자동 저장 시점 (PLAN §7.7): 행동 뒤 1초 묶음, 정산 직후(즉시), 화면 숨김(visibilitychange), pagehide.
 * iOS는 beforeunload를 믿을 수 없으므로 쓰지 않는다. 타이머·이벤트 대상은 주입받는다(테스트용).
 */
export interface AutosaveEnv {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  /** 화면 숨김·페이지 떠남 알림을 등록하고, 해제 함수를 돌려준다 */
  onLeave(listener: () => void): () => void;
}

export interface Autosaver {
  /** 행동 뒤: delayMs 안의 변경을 묶어 한 번 저장 */
  schedule(): void;
  /** 지금 바로 저장(대기 중인 저장이 없어도) */
  flush(): void;
  /** 대기 중인 저장이 있을 때만 저장 */
  flushPending(): void;
  dispose(): void;
}

export function createAutosaver(save: () => void, env: AutosaveEnv, delayMs = 1000): Autosaver {
  let handle: unknown = null;
  const clear = () => {
    if (handle !== null) env.clearTimeout(handle);
    handle = null;
  };
  const flush = () => {
    clear();
    save();
  };
  const flushPending = () => {
    if (handle !== null) flush();
  };
  const off = env.onLeave(flushPending);
  return {
    schedule() {
      clear();
      handle = env.setTimeout(() => {
        handle = null;
        save();
      }, delayMs);
    },
    flush,
    flushPending,
    dispose() {
      flushPending();
      off();
    },
  };
}
