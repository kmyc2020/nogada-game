/**
 * 건배의 규칙(M9-76e, jobs/tusk.md §3): 내미는 잔에 때맞춰 짠. 장부는 누르지 않는다.
 * 숫자는 손으로 정한 목표
 */
export const TOAST = {
  /** 이보다 더 어긋나면 이르거나 늦은 것 */
  good: 150,
  ok: 300,
  /** 장부가 나와 있는 시간 */
  book: 1500,
  /** 이만큼 쏟으면 그 잔 돌리기를 다시 */
  spills: 4,
  rest: 1500,
} as const;
export type Kind = 'cup' | 'bowl' | 'book' | 'all';
/** 자리 0~5는 손님, 6은 달래, 7은 강아지 */
export interface Call {
  seat: number;
  kind: Kind;
  /** 테가 잔에 닿는 때 */
  due: number;
  lead: number;
  state: 'on' | 'hit' | 'early' | 'late' | 'gone' | 'billed';
  doneAt: number;
}
/** [앞의 것과의 사이, 테가 오므라드는 시간, 자리, 무엇] */
type Beat = readonly [number, number, number, Kind];
export const ROUNDS: readonly (readonly Beat[])[] = [
  [
    [1500, 1300, 0, 'cup'],
    [1250, 1250, 5, 'cup'],
    [1150, 1200, 2, 'cup'],
    [1100, 1150, 3, 'cup'],
    [1050, 1100, 1, 'cup'],
    [1000, 1100, 4, 'cup'],
  ],
  [
    [1500, 1200, 3, 'cup'],
    [900, 1100, 0, 'cup'],
    [1300, 1300, 6, 'book'],
    [1300, 1100, 7, 'bowl'],
    [850, 1050, 5, 'cup'],
    [850, 1050, 2, 'cup'],
    [1200, 1300, 6, 'book'],
    [1000, 1050, 1, 'cup'],
  ],
  [
    [1500, 1100, 1, 'cup'],
    [620, 1050, 4, 'cup'],
    [1000, 1050, 0, 'cup'],
    [620, 1050, 5, 'cup'],
    [1150, 1300, 6, 'book'],
    [620, 1100, 7, 'bowl'],
    [900, 1000, 2, 'cup'],
    [520, 1000, 3, 'cup'],
    [2000, 1700, 6, 'all'],
  ],
];
export interface Toast {
  t: number;
  round: number;
  calls: Call[];
  phase: 'play' | 'rest' | 'end';
  at: number;
  spills: number;
  clinks: number;
  great: number;
  row: number;
  best: number;
  bills: number;
  again: number;
}
export type ToastEvent =
  | { type: 'call'; call: Call }
  | { type: 'clink'; call: Call; great: boolean; row: number }
  | { type: 'early' | 'late' | 'billed'; call: Call }
  | { type: 'round'; n: number; ok: boolean }
  | { type: 'end' };

function deal(s: Toast): void {
  let at = s.t;
  s.calls = ROUNDS[s.round]!.map(([gap, lead, seat, kind]) => {
    at += gap;
    return { seat, kind, due: at, lead, state: 'on', doneAt: 0 };
  });
  s.spills = 0;
  s.row = 0;
  s.phase = 'play';
}
export function startToast(round = 0): Toast {
  const s: Toast = {
    t: 0,
    round,
    calls: [],
    phase: 'play',
    at: 0,
    spills: 0,
    clinks: 0,
    great: 0,
    row: 0,
    best: 0,
    bills: 0,
    again: 0,
  };
  deal(s);
  return s;
}
export const shown = (s: Toast, c: Call): boolean => c.state === 'on' && s.t >= c.due - c.lead;

/** seat: 누른 자리. 글쇠면 null이고 가장 먼저 닿을 것을 친다 */
export function stepToast(s: Toast, tap: { seat: number | null } | null, dt: number): ToastEvent[] {
  const out: ToastEvent[] = [];
  const before = s.t;
  s.t += dt;
  if (s.phase === 'end') return out;
  if (s.phase === 'rest') {
    if (s.t - s.at < TOAST.rest) return out;
    deal(s);
    return out;
  }
  for (const c of s.calls)
    if (before < c.due - c.lead && s.t >= c.due - c.lead) out.push({ type: 'call', call: c });
  const close = (c: Call, state: Call['state']) => {
    c.state = state;
    c.doneAt = s.t;
  };
  const spill = () => {
    s.spills++;
    s.row = 0;
  };
  if (tap) {
    const c = s.calls
      .filter((x) => shown(s, x) && (tap.seat === null || x.seat === tap.seat || x.kind === 'all'))
      .sort((a, b) => a.due - b.due)[0];
    if (c?.kind === 'book') {
      close(c, 'billed');
      s.bills++;
      spill();
      out.push({ type: 'billed', call: c });
    } else if (c) {
      const off = Math.abs(s.t - c.due);
      if (off > TOAST.ok) {
        close(c, 'early');
        spill();
        out.push({ type: 'early', call: c });
      } else {
        close(c, 'hit');
        const great = off <= TOAST.good;
        s.clinks++;
        s.row++;
        if (great) s.great++;
        s.best = Math.max(s.best, s.row);
        out.push({ type: 'clink', call: c, great, row: s.row });
      }
    }
  }
  for (const c of s.calls) {
    if (c.state !== 'on') continue;
    if (c.kind === 'book') {
      if (s.t > c.due - c.lead + TOAST.book) close(c, 'gone');
    } else if (s.t > c.due + TOAST.ok) {
      close(c, 'late');
      spill();
      out.push({ type: 'late', call: c });
    }
  }
  const last = s.calls[s.calls.length - 1]!;
  const fail = s.spills >= TOAST.spills || (last.kind === 'all' && last.state === 'late');
  if (!fail && s.calls.some((c) => c.state === 'on')) return out;
  if (fail) s.again++;
  else if (s.round === ROUNDS.length - 1) {
    s.phase = 'end';
    out.push({ type: 'end' });
    return out;
  } else s.round++;
  s.phase = 'rest';
  s.at = s.t;
  out.push({ type: 'round', n: s.round, ok: !fail });
  return out;
}
