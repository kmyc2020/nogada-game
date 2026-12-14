/**
 * 시드 기반 파생 난수.
 *
 * 상태에는 시드 문자열만 저장하고, 용도마다 `(시드, 용도, 날짜, 시각, 키)`에서 독립된 난수열을 만든다.
 * → 시세는 플레이어 행동과 무관하게 정해지고, 판 계획은 새로고침해도 같다(리롤 불가).
 *
 * 결정론: 정수 연산(Math.imul, 비트 연산)과 덧셈·곱셈만 쓴다. 정규분포도 log·cos 대신
 * 균등 난수 12개의 합(Irwin–Hall)으로 만들어, 브라우저 엔진이 달라도 같은 수열이 나온다.
 */

/** cyrb128: 문자열 → 128비트(32비트 × 4) 해시 */
function cyrb128(str: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** sfc32: 128비트 상태의 빠르고 품질 좋은 32비트 생성기 */
function sfc32(a: number, b: number, c: number, d: number): () => number {
  return () => {
    a |= 0;
    b |= 0;
    c |= 0;
    d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
}

export interface Rng {
  /** [0, 1) 균등 */
  next(): number;
  /** [min, max] 정수 균등 */
  int(min: number, max: number): number;
  /** [min, max) 실수 균등 */
  range(min: number, max: number): number;
  /** 확률 p로 true */
  chance(p: number): boolean;
  /** 표준정규분포 근사(평균 0, 표준편차 1, 범위 ±6) */
  normal(): number;
  /** 가중치 비례로 인덱스 선택. 가중치 합이 0 이하면 -1 */
  weightedIndex(weights: readonly number[]): number;
  /** 배열에서 하나 고르기(빈 배열이면 undefined) */
  pick<T>(list: readonly T[]): T | undefined;
}

export type RngKeyPart = string | number;

/** 키 조각들로 독립 난수열을 만든다. 같은 조각 → 같은 수열 */
export function createRng(...parts: readonly RngKeyPart[]): Rng {
  const [a, b, c, d] = cyrb128(parts.map(String).join('␟'));
  const raw = sfc32(a, b, c, d);
  // 해시 상태를 고르게 섞기 위해 처음 몇 개를 버린다
  for (let i = 0; i < 12; i++) raw();
  const next = () => raw() / 4294967296;
  const rng: Rng = {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    range(min, max) {
      return min + next() * (max - min);
    },
    chance(p) {
      return next() < p;
    },
    normal() {
      let sum = 0;
      for (let i = 0; i < 12; i++) sum += next();
      return sum - 6;
    },
    weightedIndex(weights) {
      let total = 0;
      for (const w of weights) total += Math.max(0, w);
      if (total <= 0) return -1;
      let r = next() * total;
      for (let i = 0; i < weights.length; i++) {
        r -= Math.max(0, weights[i] ?? 0);
        if (r < 0) return i;
      }
      // 부동소수점 오차로 끝까지 온 경우: 마지막 양수 가중치
      for (let i = weights.length - 1; i >= 0; i--) if ((weights[i] ?? 0) > 0) return i;
      return -1;
    },
    pick(list) {
      return list.length === 0 ? undefined : list[Math.floor(next() * list.length)];
    },
  };
  return rng;
}

/**
 * 게임 상태의 시드에서 용도별 난수열을 파생한다.
 * @param purpose 용도 이름. 예) 'market', 'fishing.plan'
 * @param key 같은 용도·시각 안에서 구분할 값. 예) 품목 ID
 */
export function deriveRng(
  seed: string,
  purpose: string,
  day: number,
  hour: number,
  key: RngKeyPart = '',
): Rng {
  return createRng(seed, purpose, day, hour, key);
}

/** 정수(예: UI가 만든 난수)를 시드 문자열로 바꾼다. 시드 생성 자체는 core 밖(store)에서 한다 */
export function seedToString(value: number): string {
  return (value >>> 0).toString(36).padStart(7, '0');
}
