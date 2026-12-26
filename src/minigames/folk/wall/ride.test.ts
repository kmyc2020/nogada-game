import { describe, expect, it } from 'vitest';
import {
  EYES,
  lure,
  posing,
  RIDE,
  spotOf,
  startRide,
  stepRide,
  type Ride,
  type RideEvent,
} from './ride';

const DT = 1 / 60;
type Hands = (r: Ride) => { walk: -1 | 0 | 1; squat?: boolean };
function play(r: Ride, sec: number, hands: Hands) {
  const seen: RideEvent[] = [];
  for (let t = 0; t < sec && !r.end; t += DT) {
    const h = hands(r);
    seen.push(...stepRide(r, h.walk, h.squat ?? false, DT));
  }
  return seen;
}

/** 14도를 넘으면 종종걸음으로 바로 서고, 보는 눈이 오면 알맞게 숨는 사람 */
function careful(limit = 14): Hands {
  let back = false;
  return (r) => {
    const e = r.eyes[0];
    if (
      r.eyes.some((x) => x.who === 'lord' && x.stage !== 'leave' && (x.stage === 'on' || x.t > 0.5))
    )
      return { walk: 0, squat: true };
    if (r.eyes.some((x) => x.who === 'dog' && x.stage !== 'leave')) lure(r);
    const patrol = e?.who === 'patrol' && (e.stage === 'warn' || e.stage === 'on');
    if (patrol) return { walk: r.tilt > (e.stage === 'warn' ? 4 : 9) ? 1 : 0 };
    const off = r.x - spotOf(r.got);
    if (off < -12) return { walk: r.tilt > 1 || off < -14 ? 1 : 0 };
    if (off > 11) back = true;
    if (off < -9) back = false;
    if (back) return { walk: -1 };
    return { walk: r.tilt > limit ? 1 : 0 };
  };
}

describe('목말', () => {
  it('가만히 서면 26도에서 넘어진다', () => {
    const r = startRide(false);
    play(r, 10, () => ({ walk: 0 }));
    expect(r.end).toBe('fell');
    expect(r.t).toBeGreaterThan(6);
    expect(r.t).toBeLessThan(7);
  });
  it('기우는 쪽으로 걸으면 준다. 반대로 걸으면 기우는 빠르기 그대로다', () => {
    const a = { ...startRide(false), tilt: 12, got: 3 };
    stepRide(a, 1, false, 0.1);
    expect(a.tilt).toBeCloseTo(12 + 0.1 * (4 + 2.4 - 24));
    const b = { ...startRide(false), tilt: 12, got: 3 };
    stepRide(b, -1, false, 0.1);
    expect(b.tilt).toBeCloseTo(12 + 0.1 * (4 + 2.4));
  });
  it('5도 아래와 18도 위에서는 안 따진다', () => {
    for (const tilt of [3, 19]) {
      const r = { ...startRide(false), x: spotOf(0), tilt };
      stepRide(r, 0, false, 0.05);
      expect(r.hold).toBe(0);
    }
    const r = { ...startRide(false), x: spotOf(0), tilt: 8 };
    expect(play(r, 1.7, () => ({ walk: 0 }))).toContainEqual({ type: 'pick', got: 1 });
  });
  it('종종걸음을 아는 사람은 여섯 줄 넘게 딴다', () => {
    const r = startRide(false);
    play(r, 120, careful());
    expect(r.got).toBeGreaterThanOrEqual(6);
  });
  it('쪼그리면 기울기가 멈춘다', () => {
    const r = { ...startRide(false), tilt: 15 };
    play(r, 3, () => ({ walk: 1, squat: true }));
    expect(r.tilt).toBeCloseTo(15, 1);
    expect(r.x).toBeCloseTo(RIDE.start, 0);
  });
  it('소나무까지 걸어가면 스스로 내려온다', () => {
    const r = startRide(false);
    play(r, 5, () => ({ walk: -1 }));
    expect(r.end).toBe('down');
  });
});

describe('보는 눈', () => {
  const facing = (who: 'patrol' | 'lord' | 'dog', nth = 1): Ride => ({
    ...startRide(),
    eyes: [{ who, nth, stage: 'warn', t: 0, alarm: 0, barks: 0 }],
  });
  it('10도 안으로 가만히 서 있으면 순라꾼이 장승인 줄 알고 지나간다', () => {
    const r = facing('patrol');
    play(r, 3, () => ({ walk: 0 }));
    expect(posing(r)).toBe(true);
    const { tilt } = r;
    play(r, 1, () => ({ walk: 0 }));
    expect(r.tilt).toBe(tilt);
    play(r, 2.5, () => ({ walk: 0, squat: true }));
    expect(r.end).toBeNull();
    expect(r.eyes).toEqual([]);
  });
  it('순라꾼 앞에서 기울어 있으면 0.6초 뒤에 들킨다', () => {
    const r = { ...facing('patrol'), tilt: 12 };
    const seen = play(r, 3, () => ({ walk: 0 }));
    expect(seen).toContainEqual({ type: 'alarm', who: 'patrol' });
    expect(r.end).toBe('seen');
  });
  it('셋째 순라꾼은 기대어 하품한다. 바로 서 있었으면 버틴다', () => {
    const r = facing('patrol', 3);
    r.tilt = 3;
    const seen = play(r, 9, (x) => ({ walk: x.eyes[0]?.stage === 'doze' && x.tilt > 14 ? 1 : 0 }));
    expect(seen).toContainEqual({ type: 'eye', who: 'patrol', stage: 'doze', nth: 3 });
    expect(r.end).toBeNull();
  });
  it('쪼그리면 원님에게 안 들키고, 서 있으면 들킨다', () => {
    const hid = facing('lord');
    play(hid, 4.4, () => ({ walk: 0, squat: true }));
    expect(hid.end).toBeNull();
    const stood = facing('lord');
    play(stood, 4.4, () => ({ walk: 0 }));
    expect(stood.end).toBe('seen');
  });
  it('삽살개 앞에서 한 번 걸으면 짖고 두 번째에 들킨다. 강아지가 데려갈 수도 있다', () => {
    const r = facing('dog');
    play(r, 1.6, () => ({ walk: 0 }));
    expect(play(r, 0.2, () => ({ walk: 1 }))).toEqual([{ type: 'bark' }]);
    play(r, 1, () => ({ walk: 0, squat: true }));
    expect(r.end).toBeNull();
    play(r, 1, () => ({ walk: 1 }));
    expect(r.end).toBe('seen');
    const b = facing('dog');
    expect(lure(b)).toBe(true);
    expect(b.eyes).toEqual([]);
  });
  it('딴 줄 수마다 차례표대로 온다', () => {
    const r = startRide();
    const seen = play(r, 200, careful(13));
    const came = seen.filter((e) => e.type === 'eye' && e.stage === 'warn');
    const want = Object.values(EYES).flatMap((g) => g.flatMap(([, ...who]) => who));
    expect(r.got).toBeGreaterThanOrEqual(4);
    expect(came.map((e) => 'who' in e && e.who)).toEqual(want.slice(0, came.length));
    expect(came.length).toBeGreaterThanOrEqual(3);
  });
});
