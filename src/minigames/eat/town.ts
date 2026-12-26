/**
 * 바뀐 몸을 본 마을의 반응 서른(M9-107, jobs/eat.md §4). 닿거나 가까이서 무엇을 하면 저마다 3초에 한 번.
 * 여기는 누가 어디서 무엇을 하는지만. 그림은 townArt.ts, 글은 ui/eatText.ts.
 */
import { settle, type BodyId } from '../../core/body';
import type { Cue } from '../../audio/cue';
import type { Point } from '../../world/walk';
import { gap, toward } from '../horde/horde';
import { INN, WELL } from './land';
import { partyHop, type Eat } from './play';

export type Who = 'dalle' | 'kong' | 'hani' | 'well' | 'inn';
export const FOLK: readonly Who[] = ['dalle', 'kong', 'hani'];
export interface Act {
  body: BodyId;
  at: number;
  until: number;
  /** 시작할 때 나의 자리와, 상대가 나를 본 쪽 */
  from: Point;
  dir: number;
  /** 한 번만 할 일을 했나 */
  did: boolean;
}
export interface Folk extends Point {
  who: Who;
  home: Point;
  face: number;
  moving: boolean;
  act: Act | null;
  ready: number;
  /** 땅에서 뜬 높이, 누운 정도(라디안) */
  lift: number;
  lean: number;
}
export type TownEvent =
  | { type: 'say'; who: Who; key: string }
  | { type: 'cue'; name: Cue; up: number }
  | { type: 'word'; key: string; x: number; y: number; size: number }
  | { type: 'puff' | 'splash'; x: number; y: number };
export interface Town {
  folk: Record<Who, Folk>;
  /** 나를 늘이거나 감추거나 띄운다 */
  pose: { hidden: boolean; stretch: { dir: number; k: number } | null; lift: number };
  /** 손자국 */
  prints: (Point & { at: number })[];
  bucket: Point | null;
  events: TownEvent[];
  /** 지금까지 본 반응 */
  seen: Set<string>;
}
const COOL = 3000;
const TOUCH = 42;
const USED = 60;

const person = (who: Who, x: number, y: number): Folk => ({
  who,
  x,
  y,
  home: { x, y },
  face: -1,
  moving: false,
  act: null,
  ready: 0,
  lift: 0,
  lean: 0,
});
export const openTown = (): Town => ({
  folk: {
    dalle: person('dalle', 196, 306),
    kong: person('kong', 300, 210),
    hani: person('hani', 380, 420),
    well: person('well', WELL.x, WELL.y),
    inn: person('inn', INN.art.x + INN.art.w / 2, 172),
  },
  pose: { hidden: false, stretch: null, lift: 0 },
  prints: [],
  bucket: null,
  events: [],
  seen: new Set(),
});

const MS: Partial<Record<`${Who}.${BodyId}`, number>> = {
  'dalle.fire': 2400,
  'dalle.toot': 4200,
  'dalle.honey': 3000,
  'kong.dough': 1500,
  'kong.ice': 3200,
  'kong.honey': 2400,
  'hani.dough': 1900,
  'hani.puff': 2800,
  'hani.honey': 4500,
  'well.dough': 1000,
  'well.honey': 6000,
  'well.ice': 5000,
  'well.fire': 3200,
  'inn.dough': 1100,
  'inn.puff': 1700,
  'inn.fire': 6000,
  'inn.ice': 6000,
};
/** 말이 있는 것. 나머지는 몸짓만 */
const SAYS = new Set([
  'dalle.fire',
  'dalle.dough',
  'dalle.ice',
  'dalle.honey',
  'dalle.puff',
  'kong.fire',
  'kong.puff',
  'kong.ice',
  'kong.dough',
  'hani.fire',
  'hani.puff',
  'hani.toot',
  'hani.dough',
  'inn.honey',
]);

const near = (s: Eat, f: Folk, used: boolean): boolean => {
  const { me } = s;
  if (f.who === 'inn') {
    const { x, w } = INN.art;
    return me.x > x - 16 && me.x < x + w + 16 && me.y > 96 && me.y < (used ? 206 : 192);
  }
  return gap(f, me) < (used ? USED : TOUCH) + (f.who === 'well' ? 10 : 0);
};

/** used: 이번에 구르거나 뿜거나 단추를 썼나 */
export function stepTown(s: Eat, w: Town, used: boolean, dt: number): void {
  const { t, me } = s;
  w.pose = { hidden: false, stretch: null, lift: 0 };
  w.bucket = null;
  for (const f of Object.values(w.folk)) {
    if (f.act && t >= f.act.until) {
      f.act = null;
      [f.lift, f.lean] = [0, 0];
    }
    if (!f.act && me.body && t >= f.ready && t >= me.heldUntil && near(s, f, used)) start(s, w, f);
    if (f.act) play(s, w, f, f.act, dt);
    else if (FOLK.includes(f.who)) stroll(s, f, dt);
  }
  w.prints = w.prints.filter((p) => t - p.at < 5000);
}
function start(s: Eat, w: Town, f: Folk): void {
  const { t, me } = s;
  const body = me.body!;
  const key = `${f.who}.${body}` as const;
  // 처마에는 떠 있을 때만 걸린다
  if (key === 'inn.puff' && me.move?.body !== 'puff') return;
  if (key === 'well.dough' && gap(f, me) > 44) return;
  f.act = {
    body,
    at: t,
    until: t + (MS[key] ?? 2000),
    from: { x: me.x, y: me.y },
    dir: toward(f, me),
    did: false,
  };
  f.ready = t + Math.max(COOL, (MS[key] ?? 2000) + 900);
  f.face = me.x < f.x ? -1 : 1;
  f.moving = false;
  w.seen.add(key);
  if (SAYS.has(key)) w.events.push({ type: 'say', who: f.who === 'inn' ? 'dalle' : f.who, key });
  const hush = (name: Cue, up = 0): void => void w.events.push({ type: 'cue', name, up });
  switch (key) {
    case 'dalle.puff':
      if (me.move) me.move.until = Math.min(me.move.until, t + 200);
      me.hurtDir = Math.PI / 2;
      me.push = 24;
      return hush('swing', -3);
    case 'kong.dough':
      me.move = null;
      me.heldUntil = t + 1150;
      return hush('grab', 4);
    case 'hani.dough':
      return hush('grab', -2);
    case 'hani.honey':
      return hush('grab');
    case 'well.dough':
    case 'inn.dough':
      me.move = null;
      me.heldUntil = t + (f.who === 'well' ? 960 : 1060);
      return hush('dash', -6);
    case 'well.ice':
      return hush('ice2');
    case 'well.fire':
      return hush('bubble', 3);
    case 'well.puff':
    case 'well.honey':
      return hush('splash', f.who === 'well' ? 2 : 0);
    case 'well.toot':
      return hush('bubble', -9);
    case 'inn.puff':
      me.move = null;
      me.heldUntil = t + 1500;
      return hush('thud', 5);
    case 'inn.fire':
    case 'kong.fire':
      return hush('sizzle');
    case 'inn.ice':
      return hush('ice3');
    default:
      if (FOLK.includes(f.who)) hush('tap', f.who === 'kong' ? 9 : f.who === 'hani' ? -3 : 3);
  }
}

/** 늘 제자리 둘레를 천천히 오간다 */
function stroll(s: Eat, f: Folk, dt: number): void {
  const i = FOLK.indexOf(f.who);
  const k = s.t / 2600 + i * 2.1;
  const to = { x: f.home.x + Math.sin(k) * 22, y: f.home.y + Math.sin(k * 0.7) * 9 };
  go(f, to, 46, dt);
  f.lift = partyHop(s, i);
}
function go(f: Folk, to: Point, v: number, dt: number): void {
  const d = gap(f, to);
  f.moving = d > 2;
  if (!f.moving) return;
  const step = Math.min(d, (v * dt) / 1000);
  if (Math.abs(to.x - f.x) > 1.5) f.face = to.x < f.x ? -1 : 1;
  f.x += ((to.x - f.x) / d) * step;
  f.y += ((to.y - f.y) / d) * step;
}
/** 튀어 나가 떨어진다 */
const arc = (q: number, high: number): number =>
  Math.sin(Math.min(1, Math.max(0, q)) * Math.PI) * high;

function play(s: Eat, w: Town, f: Folk, a: Act, dt: number): void {
  const { t, me } = s;
  const age = t - a.at;
  const once = (when: number, run: () => void) => {
    if (a.did || age < when) return;
    a.did = true;
    run();
  };
  const behind = (far: number): Point => ({
    x: me.x - Math.cos(me.dir) * far,
    y: me.y - Math.sin(me.dir) * far * 0.8,
  });
  const ride = (to: Point, k: number) => {
    f.x += (to.x - f.x) * k;
    f.y += (to.y - f.y) * k;
  };
  switch (`${f.who}.${a.body}` as `${Who}.${BodyId}`) {
    case 'dalle.ice': {
      // 쟁반을 든 채 미끄러져 갔다 온다
      const q = age / (a.until - a.at);
      f.x = f.home.x + Math.sin(q * Math.PI * 2) * 58;
      f.lean = Math.sin(age / 90) * 0.3 * (1 - q);
      return;
    }
    case 'dalle.honey':
      if (w.prints.length === 0 || gap(w.prints.at(-1)!, me) > 26)
        w.prints.push({ x: me.x, y: me.y + 8, at: t });
      return;
    case 'kong.fire':
      f.lift = Math.abs(Math.sin(age / 130)) * 12;
      return;
    case 'kong.dough': {
      // 붙잡고 뒤로 간다: 나는 두 배까지 늘어났다가 탁
      const out = Math.min(1, age / 850);
      const pull = age < 1150 ? out : Math.max(0, 1 - (age - 1150) / 120);
      const dir = a.dir + Math.PI;
      if (age < 1150) {
        const far = 22 + out * 46;
        f.x = a.from.x + Math.cos(dir) * far;
        f.y = a.from.y + Math.sin(dir) * far;
        f.lean = -Math.sign(Math.cos(dir) || 1) * 0.4;
      }
      w.pose.stretch = { dir, k: 1 + pull };
      once(1150, () => {
        me.push = 46;
        me.hurtDir = dir;
        w.events.push({ type: 'cue', name: 'throw', up: 5 });
        w.events.push({ type: 'word', key: 'snap', x: me.x, y: me.y, size: 24 });
      });
      if (age > 1150) {
        f.lean = 0;
        f.lift = arc((age - 1150) / 350, 16);
      }
      return;
    }
    case 'kong.puff': {
      // 끈을 잡고 같이 뜬다. 내가 날고 있으면 그만큼
      const up = me.move?.body === 'puff' ? me.move.lift : arc(age / 2000, 30);
      if (me.move?.body !== 'puff') w.pose.lift = up;
      else a.until = Math.max(a.until, t + 60);
      ride({ x: me.x + 4, y: me.y + 6 }, 0.3);
      f.lift = Math.max(0, up - 16);
      f.lean = Math.sin(age / 150) * 0.25;
      return;
    }
    case 'kong.ice':
      ride(behind(26), 0.24);
      f.lean = Math.sin(age / 120) * 0.12;
      return;
    case 'kong.honey':
      go(f, { x: me.x + (f.x < me.x ? -20 : 20), y: me.y + 2 }, 190, dt);
      f.face = me.x < f.x ? -1 : 1;
      return;
    case 'kong.toot':
      f.lean = age > 250 ? Math.sin(age / 60) * 0.12 : 0;
      return;
    case 'hani.dough': {
      // 어깨로 밀었다가 제가 날아간다
      const back = a.dir + Math.PI;
      if (age < 260) f.x = f.home.x + Math.cos(a.dir) * (age / 260) * 10;
      else {
        once(260, () => {
          me.hurtAt = t;
          me.hurtDir = back;
          w.events.push({ type: 'cue', name: 'throw', up: 0 });
          w.events.push({ type: 'word', key: 'boing', x: f.x, y: f.y, size: 26 });
        });
        const q = Math.min(1, (age - 260) / 620);
        f.x = f.home.x + Math.cos(back) * 92 * q;
        f.y = f.home.y + Math.sin(back) * 60 * q;
        f.lift = arc(q, 62);
        f.lean = q < 1 ? q * Math.PI * 2 * Math.sign(Math.cos(back) || 1) : Math.PI / 2;
      }
      return;
    }
    case 'hani.puff': {
      // 바늘을 찾아 바닥을 뒤진다
      const k = Math.floor(age / 420);
      go(
        f,
        {
          x: f.home.x + [40, -34, 26, -48, 12, 0, 0][k]!,
          y: f.home.y + [10, 22, -14, 4, 26, 0, 0][k]!,
        },
        170,
        dt,
      );
      f.lean = f.face * 0.5;
      return;
    }
    case 'hani.ice':
      f.lean = age > 620 ? Math.min(Math.PI / 2, (age - 620) / 130) : 0;
      once(760, () => {
        w.events.push({ type: 'cue', name: 'thud', up: 0 });
        w.events.push({ type: 'say', who: 'hani', key: 'hani.ice' });
      });
      return;
    case 'hani.honey': {
      // 악수가 안 떨어진다. 40px 넘게 당기면 퐁
      const d = gap(f, me);
      const back = toward(me, f);
      for (const [i, who] of (['kong', 'dalle'] as const).entries()) {
        const o = w.folk[who];
        if (o.act) continue;
        o.ready = Math.max(o.ready, t + 1500);
        go(
          o,
          { x: f.x + Math.cos(back) * 22 * (i + 1), y: f.y + Math.sin(back) * 16 * (i + 1) },
          300,
          dt,
        );
        o.face = me.x < o.x ? -1 : 1;
      }
      f.lean = -f.face * Math.min(0.5, d / 120);
      const free = d > 72 || age > 4200;
      if (!free && d > 28 && !me.move) {
        me.x += Math.cos(back) * 62 * (dt / 1000);
        me.y += Math.sin(back) * 62 * (dt / 1000);
      }
      if (free) {
        a.until = t;
        f.ready = t + COOL;
        me.push = 34;
        me.hurtDir = back + Math.PI;
        w.events.push({ type: 'cue', name: 'throw', up: 7 });
        w.events.push({ type: 'word', key: 'pong', x: f.x, y: f.y, size: 28 });
      }
      return;
    }
    case 'hani.toot':
      once(700, () => {
        w.events.push({ type: 'cue', name: 'bubble', up: -12 });
        w.events.push({ type: 'puff', x: f.x - f.face * 18, y: f.y + 6 });
        w.events.push({ type: 'word', key: 'bbong', x: f.x, y: f.y, size: 18 });
      });
      return;
    case 'well.dough': {
      // 퐁당 빠졌다가 퐁 튀어나온다
      const land = { x: WELL.x + 6, y: WELL.y + 62 };
      if (age < 160) {
        const q = age / 160;
        me.x = a.from.x + (WELL.x - a.from.x) * q;
        me.y = a.from.y + (WELL.y - a.from.y) * q;
        w.pose.lift = arc(q, 18);
      } else if (age < 560) {
        w.pose.hidden = true;
        [me.x, me.y] = [WELL.x, WELL.y];
      } else {
        once(560, () => {
          w.events.push({ type: 'splash', x: WELL.x, y: WELL.y });
          w.events.push({ type: 'cue', name: 'splash', up: 5 });
        });
        const q = Math.min(1, (age - 560) / 380);
        me.x = WELL.x + (land.x - WELL.x) * q;
        me.y = WELL.y + (land.y - WELL.y) * q;
        w.pose.lift = arc(q, 70);
      }
      return;
    }
    case 'well.puff':
      w.pose.lift = me.move ? 0 : 6 + Math.sin(age / 170) * 5;
      return;
    case 'well.honey':
      w.bucket = behind(30);
      return;
    case 'inn.dough': {
      // 문틈으로 쭉 들어갔다가 옆 창으로 나온다
      const door = { x: f.x, y: 178 };
      const out = { x: INN.art.x + INN.art.w + 26, y: 170 };
      if (age < 260) {
        const q = age / 260;
        me.x = a.from.x + (door.x - a.from.x) * q;
        me.y = a.from.y + (door.y - a.from.y) * q;
        w.pose.stretch = { dir: Math.PI / 2, k: 1 + q * 0.9 };
      } else if (age < 700) {
        w.pose.hidden = true;
        [me.x, me.y] = [out.x, out.y];
      } else {
        once(700, () => w.events.push({ type: 'cue', name: 'throw', up: 3 }));
        const q = Math.min(1, (age - 700) / 300);
        me.x = out.x - 22 * (1 - q);
        w.pose.stretch = { dir: 0, k: 1.9 - q * 0.9 };
        w.pose.lift = arc(q, 14);
      }
      if (age > 1040) settle(s.world, me.body, out);
      return;
    }
    case 'inn.puff': {
      // 처마에 걸렸다. 콩알이 막대로 쿡
      const at = { x: f.x + Math.max(-30, Math.min(30, a.from.x - f.x)), y: 126 };
      const k = w.folk.kong;
      if (!k.act) {
        k.ready = Math.max(k.ready, t + 1200);
        go(k, { x: at.x + 26, y: 196 }, 420, dt);
        k.face = -1;
      }
      if (age < 1400) {
        me.x += (at.x - me.x) * 0.3;
        me.y += (at.y - me.y) * 0.3;
        w.pose.lift = 6 + Math.sin(age / 110) * 3;
      } else {
        once(1400, () => {
          w.events.push({ type: 'cue', name: 'snap', up: 4 });
          w.events.push({ type: 'word', key: 'poke', x: me.x, y: me.y, size: 22 });
        });
        me.y += (200 - me.y) * 0.25;
      }
      if (age > 1660) {
        me.y = Math.max(me.y, 196);
        settle(s.world, me.body, { x: at.x, y: 200 });
      }
      return;
    }
    default:
  }
}
