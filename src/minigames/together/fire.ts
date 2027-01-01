/** 불 지피기의 규칙(M9-76b, jobs/fire.md). 꾹 누르면 커지고 떼면 작아진다. 숫자는 손으로 정한 목표 */
export const FIRE = {
  meats: 4,
  /** 국이 끓는 불의 높이 */
  band: [0.42, 0.76],
  up: 0.5,
  down: 0.32,
  low: 0.06,
  /** 이만큼 끓이면 다 된다 */
  boil: 15_000,
  /** 이보다 크면 넘친다 */
  over: 0.94,
  overMs: 350,
  spill: 0.06,
  warn: 1000,
  gust: 1500,
  wind: 0.5,
  log: 0.3,
  logMs: 350,
  /** 마지막에 힘껏 누르는 시간 */
  blast: 2600,
} as const;

/** 국이 이만큼 끓었을 때 찾아오는 일. 바람에는 누르고, 장작에는 뗀다 */
export const GUESTS = [
  { at: 0.22, kind: 'gust' },
  { at: 0.42, kind: 'log' },
  { at: 0.62, kind: 'gust' },
  { at: 0.8, kind: 'log' },
] as const;
type Kind = (typeof GUESTS)[number]['kind'];

export interface Fire {
  t: number;
  phase: 'meat' | 'boil' | 'blast' | 'end';
  meat: number;
  /** 불꽃 끝의 높이. 1이 아궁이 천장 */
  flame: number;
  /** 국이 끓은 정도(0~1) */
  soup: number;
  hot: number;
  spills: number;
  /** 지금까지 찾아온 일의 수 */
  came: number;
  visit: { kind: Kind; at: number } | null;
  blast: number;
}
export type FireEvent =
  | { type: 'meat'; n: number }
  | { type: 'warn' | 'start'; kind: Kind }
  | { type: 'spill' | 'ready' | 'pop' };

export const startFire = (): Fire => ({
  t: 0,
  phase: 'meat',
  meat: 0,
  flame: FIRE.low,
  soup: 0,
  hot: 0,
  spills: 0,
  came: 0,
  visit: null,
  blast: 0,
});
export const boiling = (s: Fire): boolean =>
  s.phase === 'boil' && s.flame >= FIRE.band[0] && s.flame <= FIRE.band[1];
/** 찾아온 일이 벌어지는 중인가(예고가 끝났나) */
export const acting = (s: Fire, kind: Kind): boolean =>
  s.visit?.kind === kind && s.t - s.visit.at >= FIRE.warn;

export function stepFire(
  s: Fire,
  input: { hold: boolean; pressed: boolean },
  dt: number,
): FireEvent[] {
  const out: FireEvent[] = [];
  s.t += dt;
  const sec = dt / 1000;
  if (s.phase === 'meat') {
    if (!input.pressed) return out;
    s.meat++;
    out.push({ type: 'meat', n: s.meat });
    if (s.meat >= FIRE.meats) s.phase = 'boil';
    return out;
  }
  if (s.phase === 'end') return out;
  if (s.phase === 'blast') {
    if (input.hold) s.blast += dt / FIRE.blast;
    s.flame = input.hold ? Math.min(1.7, s.flame + 0.6 * sec) : Math.max(0.6, s.flame - 0.4 * sec);
    if (s.blast >= 1) {
      s.phase = 'end';
      out.push({ type: 'pop' });
    }
    return out;
  }
  let speed = input.hold ? FIRE.up : -FIRE.down;
  if (s.visit) {
    const age = s.t - s.visit.at;
    if (age >= FIRE.warn && age - dt < FIRE.warn) out.push({ type: 'start', kind: s.visit.kind });
    const long = s.visit.kind === 'gust' ? FIRE.gust : FIRE.logMs;
    if (acting(s, 'gust')) speed -= FIRE.wind;
    if (acting(s, 'log')) speed += FIRE.log / (FIRE.logMs / 1000);
    if (age >= FIRE.warn + long) s.visit = null;
  }
  s.flame = Math.max(FIRE.low, Math.min(1.05, s.flame + speed * sec));
  s.hot = s.flame > FIRE.over ? s.hot + dt : 0;
  if (s.hot > FIRE.overMs) {
    // 국이 넘쳐 불이 작아진다. 조금 줄 뿐 지지 않는다
    s.hot = 0;
    s.flame = 0.3;
    s.soup = Math.max(0, s.soup - FIRE.spill);
    s.spills++;
    out.push({ type: 'spill' });
  }
  if (boiling(s)) s.soup = Math.min(1, s.soup + dt / FIRE.boil);
  const next = GUESTS[s.came];
  if (next && !s.visit && s.soup >= next.at) {
    s.visit = { kind: next.kind, at: s.t };
    s.came++;
    out.push({ type: 'warn', kind: next.kind });
  }
  if (s.soup >= 1) {
    s.phase = 'blast';
    s.visit = null;
    out.push({ type: 'ready' });
  }
  return out;
}
