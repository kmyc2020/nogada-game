/**
 * 폰이 버벅이면 그림의 촘촘함(해상도)을 한 단계씩 낮춘다(M7-06).
 * 낮춰도 빨라지지 않으면(절전 모드처럼 원래 느리게 도는 화면) 되돌리고 더 건드리지 않는다.
 */
const WINDOW = 45;
const SLOW_MS = 25;
const STEP = 0.75;
const MIN = 0.55;

export interface Quality {
  /** 촘촘함 배율(1 = 그대로) */
  readonly scale: number;
  /** 프레임 사이 시간을 넣는다. 배율이 바뀌었으면 true */
  frame(ms: number): boolean;
}

export function createQuality(): Quality {
  let scale = 1;
  let sum = 0;
  let count = 0;
  let before: number | null = null;
  let settled = false;
  return {
    get scale() {
      return scale;
    },
    frame(ms) {
      // 창을 옮기거나 잠깐 멈춘 것은 세지 않는다
      if (settled || ms <= 0 || ms > 250) return false;
      sum += ms;
      count += 1;
      if (count < WINDOW) return false;
      const avg = sum / count;
      sum = 0;
      count = 0;
      if (before !== null && avg > before * 0.88) {
        scale = Math.min(1, scale / STEP);
        settled = true;
        return true;
      }
      before = null;
      if (avg <= SLOW_MS || scale * STEP < MIN) return false;
      before = avg;
      scale *= STEP;
      return true;
    },
  };
}

/** 마을과 판이 함께 쓰는 배율 */
export const quality = createQuality();
