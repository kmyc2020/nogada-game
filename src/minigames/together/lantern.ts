/**
 * 업혀 내려오는 밤의 규칙(M9-76d, jobs/lantern.md). 달래 등에서 등불을 돌려 앞길의 돌과 다가오는 눈빛을 비춘다.
 * 각은 화면 기준(오른쪽 0, 아래 π/2), y는 내려온 거리. 숫자는 손으로 정한 목표
 */
export const LANTERN = {
  hearts: 3,
  /** 불빛의 반쪽 너비(라디안)와 길이 */
  half: 0.42,
  long: 265,
  turn: 9,
  /** 앞이 밝으면 성큼성큼, 어두우면 더듬더듬 */
  fast: 84,
  slow: 52,
  /** 돌은 잠깐만 비춰도 달래가 기억한다 */
  seen: 180,
  /** 휘청인 뒤 서 있는 시간과 안 다치는 시간 */
  stop: 750,
  safe: 1500,
  from: 250,
  near: 46,
  /** 큰 것은 이만큼에서 들이받는다 */
  push: 96,
  warn: 600,
  down: 1700,
  /** 굽이가 끝나는 곳 */
  ends: [720, 1660, 2640],
} as const;

export type Kind = 'coon' | 'fox' | 'owl' | 'pup' | 'boar';
/** 놀라 달아나기까지 비추는 시간(ms)과 다가오는 빠르기 */
const KINDS: Record<Kind, { fear: number; speed: number }> = {
  coon: { fear: 520, speed: 66 },
  fox: { fear: 640, speed: 74 },
  owl: { fear: 260, speed: 0 },
  pup: { fear: 520, speed: 34 },
  boar: { fear: Infinity, speed: 62 },
};
const DOWN = Math.PI / 2;
const [L, R, UP] = [Math.PI, 0, -DOWN];
/** 여기까지 내려오면 나타난다 */
const COMES: readonly { at: number; kind: Kind; dir: number }[] = [
  { at: 170, kind: 'coon', dir: L - 0.2 },
  { at: 400, kind: 'coon', dir: R - 0.5 },
  { at: 560, kind: 'owl', dir: L + 0.5 },
  { at: 800, kind: 'fox', dir: R - 0.2 },
  { at: 980, kind: 'coon', dir: UP - 0.3 },
  { at: 1010, kind: 'coon', dir: R - 0.3 },
  { at: 1060, kind: 'owl', dir: L + 0.6 },
  { at: 1170, kind: 'fox', dir: L + 0.4 },
  { at: 1300, kind: 'coon', dir: R - 0.1 },
  { at: 1345, kind: 'coon', dir: L + 0.1 },
  { at: 1490, kind: 'pup', dir: UP + 0.4 },
  { at: 1760, kind: 'boar', dir: UP },
  { at: 1990, kind: 'coon', dir: R },
  { at: 2180, kind: 'owl', dir: L + 0.3 },
  { at: 2300, kind: 'fox', dir: L },
  { at: 2390, kind: 'coon', dir: R - 0.3 },
  { at: 2480, kind: 'coon', dir: L + 0.2 },
];
export const STONES: readonly number[] = [
  300, 500, 660, 900, 1110, 1240, 1430, 1600, 1900, 2080, 2230, 2380, 2540,
];
export const pathX = (y: number): number => Math.sin(y / 170) * 38;

export interface Eyes {
  id: number;
  kind: Kind;
  dir: number;
  far: number;
  at: number;
  fear: number;
  lit: boolean;
  /** 여우가 한 번 몸을 뺐나: 아직 / 어느 쪽으로 얼마나 남았나 */
  dodge: number | null;
  /** 달아나기 시작한 때 */
  gone: number | null;
}
export interface Lantern {
  t: number;
  phase: 'walk' | 'down' | 'end';
  y: number;
  speed: number;
  beam: number;
  hearts: number;
  hurtAt: number;
  downAt: number;
  leg: number;
  eyes: Eyes[];
  came: number;
  /** 돌마다 비춘 시간. LANTERN.seen이 차면 안다 */
  stones: number[];
  passed: number;
  scared: number;
  falls: number;
  pup: boolean;
}
export type LanternEvent =
  | { type: 'eyes' | 'flee' | 'bite'; kind: Kind; dir: number }
  | { type: 'dodge' | 'freeze'; dir: number }
  | { type: 'spot' | 'hop' | 'trip'; i: number }
  | { type: 'leg'; n: number }
  | { type: 'down' | 'again' | 'end' };

export const startLantern = (): Lantern => ({
  t: 0,
  phase: 'walk',
  y: 0,
  speed: 0,
  beam: DOWN,
  hearts: LANTERN.hearts,
  hurtAt: -1e9,
  downAt: 0,
  leg: 0,
  eyes: [],
  came: 0,
  stones: STONES.map(() => 0),
  passed: 0,
  scared: 0,
  falls: 0,
  pup: false,
});
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** (내게서 본) 그 자리가 불빛 안인가 */
export const litAt = (s: Lantern, dir: number, far: number, r = 14): boolean =>
  far < LANTERN.long && Math.abs(wrap(dir - s.beam)) < LANTERN.half + r / Math.max(40, far);
export const stoneAt = (s: Lantern, i: number): { dir: number; far: number } => {
  const [x, y] = [pathX(STONES[i]!) - pathX(s.y), STONES[i]! - s.y];
  return { dir: Math.atan2(y, x), far: Math.hypot(x, y) };
};
export const known = (s: Lantern, i: number): boolean => s.stones[i]! >= LANTERN.seen;

function hurt(s: Lantern, out: LanternEvent[]): void {
  s.hearts--;
  s.hurtAt = s.t;
  s.speed = 0;
  if (s.hearts > 0) return;
  s.phase = 'down';
  s.downAt = s.t;
  s.falls++;
  out.push({ type: 'down' });
}
/** 이 굽이의 처음부터 */
function again(s: Lantern): void {
  const from = s.leg ? LANTERN.ends[s.leg - 1]! : 0;
  Object.assign(s, { phase: 'walk', y: from, speed: 0, hearts: LANTERN.hearts, eyes: [] });
  s.hurtAt = -1e9;
  s.came = COMES.filter((c) => c.at < from).length;
  s.passed = STONES.filter((y) => y < from).length;
  s.stones = STONES.map(() => 0);
}

/** aim: 등불을 돌릴 쪽. null이면 그대로 */
export function stepLantern(s: Lantern, aim: number | null, dt: number): LanternEvent[] {
  const out: LanternEvent[] = [];
  s.t += dt;
  const sec = dt / 1000;
  if (aim !== null) {
    const d = wrap(aim - s.beam);
    s.beam = wrap(s.beam + Math.sign(d) * Math.min(Math.abs(d), LANTERN.turn * sec));
  }
  if (s.phase === 'end') return out;
  if (s.phase === 'down') {
    if (s.t - s.downAt < LANTERN.down) return out;
    again(s);
    out.push({ type: 'again' });
    return out;
  }
  const still = s.t - s.hurtAt < LANTERN.stop;
  const want = still ? 0 : litAt(s, DOWN, 90) ? LANTERN.fast : LANTERN.slow;
  s.speed += (want - s.speed) * Math.min(1, dt / 160);
  s.y += s.speed * sec;
  const safe = () => s.t - s.hurtAt < LANTERN.safe;

  for (let i = s.passed; i < STONES.length; i++) {
    const p = stoneAt(s, i);
    if (p.far > LANTERN.long) break;
    const was = known(s, i);
    if (litAt(s, p.dir, p.far)) s.stones[i]! += dt;
    if (!was && known(s, i)) out.push({ type: 'spot', i });
  }
  if (s.passed < STONES.length && s.y >= STONES[s.passed]! - 12) {
    const i = s.passed++;
    if (known(s, i)) out.push({ type: 'hop', i });
    else if (!safe()) {
      out.push({ type: 'trip', i });
      hurt(s, out);
    }
  }

  const next = COMES[s.came];
  if (next && s.y >= next.at) {
    s.came++;
    const { kind, dir } = next;
    s.eyes.push({
      id: s.came,
      kind,
      dir,
      far: kind === 'owl' ? 185 : LANTERN.from,
      at: s.t,
      fear: 0,
      lit: false,
      dodge: null,
      gone: null,
    });
    out.push({ type: 'eyes', kind, dir });
  }
  for (const e of s.eyes) {
    if (e.gone !== null || s.phase !== 'walk') continue;
    const def = KINDS[e.kind];
    const was = e.lit;
    e.lit = litAt(s, e.dir, e.far);
    if (e.kind === 'fox' && e.dodge) {
      const turn = Math.sign(e.dodge) * Math.min(Math.abs(e.dodge), 4.6 * sec);
      e.dir = wrap(e.dir + turn);
      e.dodge -= turn;
      continue;
    }
    if (e.lit) {
      e.fear += dt;
      if (e.kind === 'boar') {
        if (!was) out.push({ type: 'freeze', dir: e.dir });
        // 눈이 부셔 조금씩 물러난다
        if (e.fear > 350) e.far = Math.min(240, e.far + 26 * sec);
        continue;
      }
      if (e.kind === 'fox' && e.dodge === null && e.fear > def.fear * 0.45) {
        // 길 쪽이 아닌 곳으로 몸을 뺀다
        e.dodge = Math.cos(e.dir) > 0 ? -1.15 : 1.15;
        out.push({ type: 'dodge', dir: e.dir });
      }
      if (e.fear < def.fear) continue;
      e.gone = s.t;
      if (e.kind === 'pup') s.pup = true;
      else s.scared++;
      out.push({ type: 'flee', kind: e.kind, dir: e.dir });
      continue;
    }
    if (e.kind === 'boar') e.fear = 0;
    if (s.t - e.at < LANTERN.warn) continue;
    if (e.kind === 'owl') {
      if (s.t - e.at > 5000) e.gone = s.t;
      continue;
    }
    if (!still) e.far -= def.speed * sec;
    if (e.far > (e.kind === 'boar' ? LANTERN.push : LANTERN.near)) continue;
    if (e.kind === 'pup') {
      e.gone = s.t;
      s.pup = true;
      out.push({ type: 'flee', kind: 'pup', dir: e.dir });
    } else if (safe()) e.far += 30;
    else {
      out.push({ type: 'bite', kind: e.kind, dir: e.dir });
      if (e.kind === 'boar') e.far = 225;
      else e.gone = s.t;
      hurt(s, out);
    }
  }
  s.eyes = s.eyes.filter((e) => e.gone === null || s.t - e.gone < 900);
  if (s.phase !== 'walk') return out;
  if (s.y >= LANTERN.ends[s.leg]!) {
    s.leg++;
    s.hearts = LANTERN.hearts;
    if (s.leg < LANTERN.ends.length) out.push({ type: 'leg', n: s.leg });
    else {
      s.phase = 'end';
      out.push({ type: 'end' });
    }
  }
  return out;
}
