/**
 * 진화한 칼의 기운(M9-87, docs/design/jobs/self.md §2.1). 휘두르면 초승달이 나갔다가 임자에게 돌아온다.
 * 대숲과 싸움이 함께 쓴다. 누가 맞았는지만 알려 주고, 얼마나 아픈지는 부르는 쪽이 정한다.
 */
interface Point {
  x: number;
  y: number;
}
export interface Body extends Point {
  id: number;
  r: number;
}
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface Moon extends Point {
  r: number;
  dx: number;
  dy: number;
  /** 나간 거리와, 거기까지 나가면 돌아서는 거리 */
  gone: number;
  out: number;
  turn: number;
  back: boolean;
  bounced: boolean;
  /** 누구에게 돌아가나. 없으면 멎은 데서 사라진다 */
  home: 'me' | 'foe' | null;
  /** 이번 지나감에 이미 맞은 것 */
  hit: Set<number>;
}
export const MOON = {
  r: 22,
  out: 160,
  speed: 560,
  slow: 0.8,
  least: 0.25,
  /** 진화한 내가 던지는 것은 더 크고 멀리 간다 */
  mine: { r: 34, out: 200 },
  /** 손에 드는 거리 */
  grab: 14,
  /** 벽에 튕기고 나서 더 가는 거리 */
  rebound: 40,
} as const;

export const throwMoon = (
  from: Point,
  dir: number,
  home: Moon['home'],
  out: number = home === 'me' ? MOON.mine.out : MOON.out,
): Moon => ({
  r: home === 'me' ? MOON.mine.r : MOON.r,
  x: from.x,
  y: from.y,
  dx: Math.cos(dir),
  dy: Math.sin(dir),
  gone: 0,
  out,
  turn: out,
  back: false,
  bounced: false,
  home,
  hit: new Set(),
});

/** 한 간격. 지나가며 닿은 것의 번호, 끝났는지, 튕겼는지 */
export function stepMoon(
  m: Moon,
  w: { home: Point | null; bodies: readonly Body[]; box: Box },
  dt: number,
): { hits: number[]; done: boolean; bounced: boolean } {
  let bounced = false;
  let done = false;
  if (!m.back) {
    const pace = MOON.speed * Math.max(MOON.least, 1 - (MOON.slow * m.gone) / m.out);
    const step = Math.min((pace * dt) / 1000, m.turn - m.gone);
    m.x += m.dx * step;
    m.y += m.dy * step;
    m.gone += step;
    const { box } = w;
    const side = m.x < box.left || m.x > box.right;
    const flat = m.y < box.top || m.y > box.bottom;
    if (side || flat) {
      m.x = Math.min(box.right, Math.max(box.left, m.x));
      m.y = Math.min(box.bottom, Math.max(box.top, m.y));
      if (m.bounced) m.turn = m.gone;
      else {
        if (side) m.dx = -m.dx;
        if (flat) m.dy = -m.dy;
        m.bounced = bounced = true;
        m.turn = Math.min(m.turn, m.gone + MOON.rebound);
        // 튕긴 뒤에는 또 맞는다
        m.hit.clear();
      }
    }
    if (m.gone >= m.turn - 0.01) {
      if (w.home) {
        m.back = true;
        m.hit.clear();
      } else done = true;
    }
  } else if (!w.home) done = true;
  else {
    const [ox, oy] = [w.home.x - m.x, w.home.y - m.y];
    const far = Math.hypot(ox, oy);
    const step = (MOON.speed * dt) / 1000;
    if (far <= Math.max(MOON.grab, step)) done = true;
    else {
      m.dx = ox / far;
      m.dy = oy / far;
      m.x += m.dx * step;
      m.y += m.dy * step;
    }
  }
  const hits: number[] = [];
  for (const b of w.bodies) {
    if (m.hit.has(b.id) || Math.hypot(b.x - m.x, b.y - m.y) > b.r + m.r) continue;
    m.hit.add(b.id);
    hits.push(b.id);
  }
  return { hits, done, bounced };
}

/** 둥글게 번지는 달. hollow면 처음 고리 안은 비어 있어 붙어 있으면 안 맞는다 */
export interface Halo extends Point {
  from: number;
  to: number;
  ms: number;
  t: number;
  hollow: boolean;
  hit: Set<number>;
}
export const HALO = { from: 30, to: 160, ms: 350 } as const;
export const throwHalo = (
  at: Point,
  o: { from: number; to: number; ms: number; hollow?: boolean } = HALO,
): Halo => ({
  x: at.x,
  y: at.y,
  from: o.from,
  to: o.to,
  ms: o.ms,
  t: 0,
  hollow: o.hollow ?? false,
  hit: new Set(),
});
export const haloR = (h: Halo) => h.from + (h.to - h.from) * Math.min(1, h.t / h.ms);
export function stepHalo(
  h: Halo,
  bodies: readonly Body[],
  dt: number,
): { hits: number[]; done: boolean } {
  h.t += dt;
  const r = haloR(h);
  const hits: number[] = [];
  for (const b of bodies) {
    const d = Math.hypot(b.x - h.x, b.y - h.y);
    const touch = h.hollow ? d >= h.from && Math.abs(d - r) <= b.r + 8 : d <= r + b.r;
    if (h.hit.has(b.id) || !touch) continue;
    h.hit.add(b.id);
    hits.push(b.id);
  }
  return { hits, done: h.t >= h.ms };
}
