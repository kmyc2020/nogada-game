/**
 * 고정 간격 시계 (순수). requestAnimationFrame의 실제 시각을 받아
 * 1/60초 간격 갱신을 몇 번 돌릴지 정한다 → 60·120·144Hz 화면에서 같은 결과.
 *
 * 각 간격은 실제 시각 구간 (end − step, end]을 맡는다. 그 구간에 들어온 입력의
 * 판 시간은 간격 시작 판 시간 + (입력 시각 − 구간 시작)으로 바꾼다.
 */
export const DEFAULT_STEP_MS = 1000 / 60;

export interface StepInfo {
  /** 이 간격이 끝나는 실제 시각(입력 큐를 여기까지 꺼낸다) */
  readonly realEnd: number;
  /** 실제 시각 → 판 시간(이 간격 안으로 자른다) */
  toSim(realTime: number): number;
}

export class FixedStepper {
  /** 판 시간(ms) */
  simTime = 0;
  /** simTime에 해당하는 실제 시각 */
  private clock = 0;
  private started = false;

  constructor(
    readonly stepMs: number = DEFAULT_STEP_MS,
    /** 한 프레임에 돌릴 최대 간격 수. 넘으면 밀린 시간은 버린다(멈칫 후 폭주 방지) */
    readonly maxSteps: number = 8,
    /** 판의 빠르기(1 = 그대로). 0.8이면 실제 1초에 판 시간이 0.8초 흐른다(M7-04) */
    readonly speed: number = 1,
  ) {}

  /** 시계를 now에 맞춘다(시작·일시정지 해제 때). 그 사이 시간은 판 시간에 넣지 않는다 */
  syncTo(now: number): void {
    this.clock = now;
    this.started = true;
  }

  /**
   * now까지 밀린 간격을 돌린다. step이 false를 돌려주면 즉시 멈춘다(판 종료).
   * 돌린 간격 수를 돌려준다.
   */
  advance(now: number, step: (info: StepInfo) => boolean | void): number {
    if (!this.started) this.syncTo(now);
    let count = 0;
    const { stepMs, speed } = this;
    const realStep = stepMs / speed;
    while (now - this.clock >= realStep) {
      if (count >= this.maxSteps) {
        this.clock = now;
        break;
      }
      const realStart = this.clock;
      const simStart = this.simTime;
      const realEnd = realStart + realStep;
      this.clock = realEnd;
      this.simTime = simStart + stepMs;
      count += 1;
      const keepGoing = step({
        realEnd,
        toSim: (t) => simStart + Math.min(stepMs, Math.max(0, (t - realStart) * speed)),
      });
      if (keepGoing === false) break;
    }
    return count;
  }
}
