/**
 * 곶감 서리의 목말(M9-91): 순수 규칙.
 * 돌쇠는 늘 오른쪽으로 뻗어 둘이 기운다. 기우는 쪽으로 걸으면 바로 서고, 반대로 걷는 것은 기울기에 아무 일도 안 한다.
 */
export const RIDE = {
  /** 소나무, 처음 서는 곳, 첫 줄을 따는 자리 */
  pine: 40,
  start: 100,
  first: 130,
  gap: 34,
  strings: 9,
  speed: 74,
  /** 놓으면 서는 시간 */
  stop: 0.15,
  lean: 4,
  leanMore: 0.8,
  right: 24,
  near: 14,
  low: 5,
  high: 18,
  take: 1.6,
  jolt: 6,
  fall: 26,
  wobble: 16,
  squat: 0.25,
  /** 이 안이면 장승으로 안다 */
  post: 10,
  slack: 0.6,
  /** 딴 뒤 보는 눈이 오기까지 */
  hush: 1.1,
} as const;

/** 줄을 딸 때 발이 서는 자리 */
export const spotOf = (i: number): number => RIDE.first + RIDE.gap * i;

export type Who = 'patrol' | 'dog' | 'lord';
export type Stage = 'warn' | 'on' | 'doze' | 'leave';
export interface Eye {
  who: Who;
  /** 이 사람이 몇 번째로 왔나 */
  nth: number;
  stage: Stage;
  /** 이 단계가 시작되고 흐른 시간(초) */
  t: number;
  /** 규칙을 어긴 채 흐른 시간 */
  alarm: number;
  /** 삽살개가 짖은 수 */
  barks: number;
}
const LAST: Record<Who, Partial<Record<Stage, number>>> = {
  patrol: { warn: 1.6, on: 3, doze: 3, leave: 1.6 },
  dog: { warn: 1.4, on: 6, leave: 1.4 },
  lord: { warn: 1.2, on: 2.6, leave: 0.5 },
};
/** 원님이 창을 연 뒤 아직 못 봤다고 치는 시간 */
const LORD_SLACK = 0.2;
/** 하품하며 기대면 초당 이만큼 기운다 */
const DOZE = 5;
/** 삽살개가 짖고 나서 걸음을 멈출 틈 */
const BARK_GRACE = 0.6;

/** 딴 줄 수마다 오는 것. 앞의 것이 끝나야 다음이 온다. 숫자는 그 앞에 쉬는 시간(초) */
export const EYES: Readonly<Record<number, readonly (readonly [number, ...Who[]])[]>> = {
  1: [[0, 'patrol']],
  2: [[0, 'lord']],
  3: [[0, 'dog']],
  4: [[0, 'patrol']],
  5: [[0, 'lord']],
  6: [[0, 'patrol']],
  7: [
    [0, 'lord'],
    [4, 'lord'],
  ],
  8: [[0, 'patrol', 'dog']],
};

export interface Ride {
  x: number;
  v: number;
  tilt: number;
  most: number;
  got: number;
  /** 0~1.6 */
  hold: number;
  /** 0~1 */
  squat: number;
  eyes: Eye[];
  queue: { wait: number; who: Who[] }[];
  came: Record<Who, number>;
  watched: boolean;
  shaky: boolean;
  /** 강아지가 데려간 삽살개가 노는 남은 시간 */
  play: number;
  walking: boolean;
  t: number;
  end: 'fell' | 'seen' | 'down' | null;
}
export type RideEvent =
  | { type: 'pick'; got: number }
  | { type: 'shaky' | 'fell' | 'down' | 'bark' | 'play' }
  | { type: 'alarm' | 'seen'; who: Who }
  | { type: 'eye'; who: Who; stage: Stage | 'gone'; nth: number };

export const startRide = (watched = true): Ride => ({
  x: RIDE.start,
  v: 0,
  tilt: 0,
  most: 0,
  got: 0,
  hold: 0,
  squat: 0,
  eyes: [],
  queue: [],
  came: { patrol: 0, dog: 0, lord: 0 },
  watched,
  shaky: false,
  play: 0,
  walking: false,
  t: 0,
  end: null,
});

const eyeOf = (r: Ride, who: Who, stage: Stage) =>
  r.eyes.find((e) => e.who === who && e.stage === stage);
/** 순라꾼 앞에서 장승 노릇을 하는 중 */
export const posing = (r: Ride): boolean =>
  !!eyeOf(r, 'patrol', 'on') && !r.walking && r.tilt <= RIDE.post;
/** 손이 닿는 기울기인가 */
export const reaches = (r: Ride): boolean =>
  r.tilt >= RIDE.low && r.tilt <= RIDE.high && r.squat === 0;
export const atString = (r: Ride): boolean =>
  r.got < RIDE.strings && Math.abs(r.x - spotOf(r.got)) <= RIDE.near;

function stepEye(r: Ride, e: Eye, dt: number, out: RideEvent[]): void {
  e.t += dt;
  const bad = (slack: number) => {
    if (e.alarm === 0) out.push({ type: 'alarm', who: e.who });
    e.alarm += dt;
    if (e.alarm < slack) return;
    r.end = 'seen';
    out.push({ type: 'seen', who: e.who });
  };
  if (e.stage === 'on') {
    if (e.who === 'patrol') {
      if (r.walking || r.tilt > RIDE.post) bad(RIDE.slack);
      else e.alarm = 0;
    } else if (e.who === 'lord') {
      if (r.squat < 0.7) bad(LORD_SLACK);
    } else {
      if (e.barks > 0) e.alarm += dt;
      if (r.walking && (e.barks === 0 || e.alarm > BARK_GRACE)) {
        e.barks++;
        e.alarm = 0;
        out.push({ type: 'bark' });
        if (e.barks > 1) {
          r.end = 'seen';
          out.push({ type: 'seen', who: 'dog' });
        }
      }
    }
  }
  if (e.t < LAST[e.who][e.stage]!) return;
  const next: Stage | null =
    e.stage === 'warn'
      ? 'on'
      : e.stage === 'on'
        ? e.who === 'patrol' && e.nth === 3
          ? 'doze'
          : 'leave'
        : e.stage === 'doze'
          ? 'leave'
          : null;
  if (next === null) {
    r.eyes.splice(r.eyes.indexOf(e), 1);
    out.push({ type: 'eye', who: e.who, stage: 'gone', nth: e.nth });
    return;
  }
  e.stage = next;
  e.t = e.alarm = 0;
  out.push({ type: 'eye', who: e.who, stage: next, nth: e.nth });
}

function callEyes(r: Ride, dt: number, out: RideEvent[]): void {
  const next = r.queue[0];
  if (!next || r.eyes.length > 0) return;
  next.wait -= dt;
  if (next.wait > 0) return;
  r.queue.shift();
  for (const who of next.who) {
    const nth = ++r.came[who];
    r.eyes.push({ who, nth, stage: 'warn', t: 0, alarm: 0, barks: 0 });
    out.push({ type: 'eye', who, stage: 'warn', nth });
  }
}

/** 강아지를 내보내 삽살개를 데려간다 */
export function lure(r: Ride): boolean {
  const dog = r.eyes.find((e) => e.who === 'dog' && e.stage !== 'leave');
  if (!dog || r.end) return false;
  r.eyes.splice(r.eyes.indexOf(dog), 1);
  r.play = 12;
  return true;
}

export function stepRide(r: Ride, walk: -1 | 0 | 1, squat: boolean, dt: number): RideEvent[] {
  const out: RideEvent[] = [];
  if (r.end) return out;
  r.t += dt;
  r.play = Math.max(0, r.play - dt);
  r.squat = Math.max(0, Math.min(1, r.squat + (squat ? dt : -dt) / RIDE.squat));
  const dir = squat || r.squat > 0 ? 0 : walk;
  r.walking = dir !== 0;
  const pull = (RIDE.speed / RIDE.stop) * dt;
  const want = dir * RIDE.speed;
  r.v += Math.max(-pull, Math.min(pull, want - r.v));
  r.x = Math.max(RIDE.pine, Math.min(spotOf(RIDE.strings - 1) + 24, r.x + r.v * dt));

  const still = squat || r.squat > 0 || posing(r);
  let rate = still ? 0 : RIDE.lean + RIDE.leanMore * r.got;
  if (eyeOf(r, 'patrol', 'doze')) rate = DOZE;
  if (dir * r.tilt > 0) rate -= RIDE.right * dir;
  r.tilt = Math.max(0, r.tilt + rate * dt);

  if (atString(r) && reaches(r)) r.hold += dt;
  else r.hold = Math.max(0, r.hold - dt / 2);
  if (r.hold >= RIDE.take) {
    r.hold = 0;
    r.got++;
    r.tilt += RIDE.jolt;
    out.push({ type: 'pick', got: r.got });
    if (r.watched)
      for (const [i, [wait, ...who]] of (EYES[r.got] ?? []).entries())
        r.queue.push({ wait: i === 0 ? RIDE.hush : wait, who });
  }
  r.most = Math.max(r.most, Math.min(RIDE.fall, r.tilt));
  if (r.tilt > RIDE.wobble !== r.shaky) {
    r.shaky = !r.shaky;
    if (r.shaky) out.push({ type: 'shaky' });
  }
  if (r.tilt >= RIDE.fall) {
    r.end = 'fell';
    out.push({ type: 'fell' });
    return out;
  }
  for (const e of [...r.eyes]) if (!r.end) stepEye(r, e, dt, out);
  callEyes(r, dt, out);
  if (!r.end && (r.x <= RIDE.pine || r.got >= RIDE.strings)) {
    r.end = 'down';
    out.push({ type: 'down' });
  }
  return out;
}
