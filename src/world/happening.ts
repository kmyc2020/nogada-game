/**
 * 마을에 놓인 오늘의 일 (M8-01): 버섯·떠돌이 장수·까치·송아지·궤짝을 그리고 움직인다.
 * 규칙과 보상은 코어(`happening/do`)가 맡고, 여기서는 손이 닿았는지만 보고 `onDo`로 알린다.
 */
import type { Look } from '../data';
import type { Ctx } from '../gfx/figure';
import { drawFigure, shadow } from '../gfx/figure';
import { drawPet } from '../gfx/pet';
import { emoji } from './art';
import { isCalm } from '../gfx/comfort';
import { findPath, slide, type Point, type WalkMap } from './walk';

export type HappeningKind =
  | 'school'
  | 'leak'
  | 'moving'
  | 'mushroom'
  | 'barter'
  | 'magpie'
  | 'calf'
  | 'crate'
  | 'board'
  | 'gather'
  | 'hide'
  | 'lead'
  | 'tale'
  | 'case'
  | 'note'
  | 'folk'
  | 'ready';

/** 마을 그림에 필요한 오늘의 일 */
export interface HappeningView {
  /** 날마다 새로 놓기 위한 값 */
  key: string;
  kind: HappeningKind;
  emoji: string;
  x: number;
  y: number;
  parts: number;
  done: number[];
  /** 손댈 것이 남았는지(노가다를 바꾸는 일은 아직 안 해 봤는지) */
  open: boolean;
  /** 기다리는 사람의 차림 */
  look?: Look;
  /** 까치가 옮겨 앉는 지붕 */
  perches: Point[];
  /** 송아지 울타리, 또는 데려다줄 깃발 */
  pen: Point | null;
  /** 울타리에 가둔다(아니면 쫓아 보낸다) */
  fence: boolean;
  /** 조각마다의 자리(버섯·흩어진 것·숨은 아이) */
  points: Point[];
  /** 조각의 그림(`snow`는 눈더미) */
  thing: string;
  /** 궤짝을 열거나 조각을 거두는 데 드는 횟수 */
  hits: number;
  /** 까치 동료가 있어 저절로 되찾는다 */
  helper: boolean;
}

/** `walkTo`에 주면 오늘의 일이 있는 곳으로 간다 */
export const HAPPENING_GOAL = '@happening';
/** 이어지는 사건(M9-30h) */
export const AFFAIR_GOAL = '@affair';
/** 수상한 사건(M9-40f) */
export const CASE_GOAL = '@case';
/** 바닷가에 떠내려온 쪽지(M9-30i) */
export const NOTE_GOAL = '@note';

/** 담 위에서 부르는 사람(M9-91) */
export const FOLK_GOAL = '@folk';
/** 큰 날씨를 함께 준비하는 곳(M9-50a) */
export const BIG_GOAL = '@big';

/** 오른쪽 아래 '사용'이 하는 일 */
export type HappeningVerb =
  | 'pick'
  | 'trade'
  | 'hit'
  | 'aim'
  | 'help'
  | 'find'
  | 'lead'
  | 'listen'
  | 'read'
  | 'ready'
  | 'call'
  | 'probe';
/** 서서 기다리는 사람과 물건에게 하는 일 */
const STANDER_VERB: Partial<Record<HappeningKind, HappeningVerb>> = {
  tale: 'listen',
  note: 'read',
  case: 'probe',
  ready: 'ready',
  folk: 'call',
};
/** 그 자리에서 창이나 판을 여는 일 */
export const opensWindow = (verb: HappeningVerb): boolean =>
  verb === 'trade' ||
  verb === 'help' ||
  verb === 'listen' ||
  verb === 'read' ||
  verb === 'ready' ||
  verb === 'call' ||
  verb === 'probe';

export interface HappeningHost {
  map(): WalkMap;
  onDo(part: number): void;
  /** 떠돌이 장수의 창이나 놀이판을 연다 */
  onTrade(): void;
  /** 한 조각을 마쳤을 때의 반짝임 */
  burst(x: number, y: number, z: number, color: string, n: number): void;
  throwAt(target: Point, land: () => void): void;
}

const REACH = 42;
const AIM_REACH = 190;
const PEN_R = 48;
/** 송아지가 달아나기 시작하는 거리와 빠르기 */
const SCARE = 82;
const CALF_SPEED = 118;
/** 까치: 딴 데 보는 시간과 이쪽을 보는 시간(ms) */
const BUSY_MS = 2300;
const WATCH_MS = 1500;
const FLY_MS = 520;

/** 숨은 아이: 이 안이면 키득거리고, 더 다가가면 보인다 */
const GIGGLE = 290;
const PEEK = 105;
/** 뒤따라오는 이의 걸음과, 놓치는 거리 */
const FOLLOW_SPEED = 120;
const LOST = 210;
/** 받지 못했을 때 다시 알리는 사이 */
const RETRY_MS = 6000;

const PATCH: readonly Point[] = [
  { x: -40, y: 4 },
  { x: 4, y: 20 },
  { x: 44, y: 2 },
  { x: -18, y: 36 },
  { x: 30, y: 40 },
];

export const patchSpot = (at: Point, part: number): Point => {
  const p = PATCH[part % PATCH.length]!;
  return { x: at.x + p.x, y: at.y + p.y };
};

export function createHappening(host: HappeningHost) {
  let view: HappeningView | null = null;
  let calf = { x: 0, y: 0, face: 1, moving: false, until: 0, dx: 0, dy: 0 };
  let route: Point[] = [];
  let routeAt = 0;
  let bird = { perch: 0, from: 0, flyAt: -1e9, turnAt: 0, watch: false };
  let hits = 0;
  let hitAt = -1e9;
  /** 조각마다 두드린 횟수 */
  let knocks: number[] = [];
  /** 뒤따라오는 이와, 내가 지나온 발자국 */
  let guest = { x: 0, y: 0, face: 1, moving: false, on: false };
  let crumbs: Point[] = [];
  let hero: Point = { x: 0, y: 0 };
  /** 받지 못한 뒤 저절로 다시 알리기까지 */
  let waitUntil = -1e9;
  let clock = 0;
  /** 이미 알린 조각(상태가 돌아오기 전에 두 번 알리지 않게) */
  let sent = new Set<number>();

  const open = (part: number) => !!view && !view.done.includes(part) && !sent.has(part);
  const spotOf = (part: number): Point => view!.points[part]!;
  const strew = () => view?.kind === 'mushroom' || view?.kind === 'gather';
  /** 아직 남은 조각들 */
  const left = () => (view ? view.points.map((_, i) => i).filter(open) : []);
  const send = (part: number, at: Point, color: string) => {
    if (!open(part)) return;
    sent.add(part);
    host.burst(at.x, at.y, 14, color, 12);
    host.onDo(part);
  };
  const perch = (i: number): Point => view!.perches[i % Math.max(1, view!.perches.length)]!;
  const birdAt = (now: number): Point => {
    const k = Math.min(1, (now - bird.flyAt) / FLY_MS);
    const a = perch(bird.from);
    const b = perch(bird.perch);
    return {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * 50,
    };
  };
  const hop = (now: number) => {
    bird = {
      perch: (bird.perch + 1) % Math.max(1, view!.perches.length),
      from: bird.perch,
      flyAt: now,
      turnAt: now + FLY_MS + BUSY_MS,
      watch: false,
    };
  };

  /** 손이 닿는 것: 무엇을 할 수 있는지와 그 거리 */
  function reach(me: Point, now: number): { verb: HappeningVerb; part: number; d: number } | null {
    if (!view) return null;
    const { kind } = view;
    const dist = (p: Point) => Math.hypot(p.x - me.x, p.y - me.y);
    if (strew() || kind === 'hide') {
      const verb = kind === 'hide' ? 'find' : view.hits > 1 ? 'hit' : 'pick';
      let best: { verb: HappeningVerb; part: number; d: number } | null = null;
      for (const part of left()) {
        const d = dist(spotOf(part));
        if (d < (best?.d ?? (kind === 'hide' ? REACH + 14 : REACH - 8))) best = { verb, part, d };
      }
      return best;
    }
    const d = dist(view);
    if (kind === 'board' && d < REACH + 12 && view.open) return { verb: 'help', part: 0, d };
    const stander = STANDER_VERB[kind];
    if (stander && d < REACH + 12) return { verb: stander, part: 0, d };
    if (kind === 'lead' && open(0) && !guest.on && dist(guest) < REACH + 12)
      return { verb: 'lead', part: 0, d: dist(guest) };
    if (kind === 'barter' && d < REACH + 12 && view.open) return { verb: 'trade', part: 0, d };
    if (kind === 'crate' && d < REACH && open(0)) return { verb: 'hit', part: 0, d };
    if (kind === 'magpie' && open(0) && view.perches.length > 0) {
      const b = birdAt(now);
      const far = dist({ x: b.x, y: b.y + 60 });
      // 지붕은 멀리서도 겨눌 수 있어 다른 할 일보다 뒤로 미룬다
      if (far < AIM_REACH) return { verb: 'aim', part: 0, d: 40 + far };
    }
    return null;
  }

  function knock(now: number) {
    hits += 1;
    hitAt = now;
    host.burst(view!.x, view!.y, 10, '#c98d4b', 7);
    if (hits >= view!.hits) send(0, view!, '#ffd98a');
  }

  /** 흩어진 것 하나를 건드린다. 여러 번 쳐야 하는 것도 있다 */
  function touch(part: number, now: number) {
    const at = spotOf(part);
    knocks[part] = (knocks[part] ?? 0) + 1;
    hitAt = now;
    if (knocks[part]! >= view!.hits) return send(part, at, '#d8b48a');
    host.burst(at.x, at.y, 10, view!.thing === 'snow' ? '#ffffff' : '#c98d4b', 7);
  }

  function moveGuest(me: Point, dt: number) {
    if (!guest.on || !open(0)) return;
    const tail = crumbs.at(-1);
    if (!tail || Math.hypot(tail.x - me.x, tail.y - me.y) > 12) crumbs.push({ x: me.x, y: me.y });
    const d = Math.hypot(me.x - guest.x, me.y - guest.y);
    if (d > LOST) {
      // 너무 앞서가면 멈춰 서서 기다린다
      guest = { ...guest, on: false, moving: false };
      return;
    }
    let go = d > 34 ? FOLLOW_SPEED * dt : 0;
    guest = { ...guest, moving: go > 0 };
    while (go > 0 && crumbs.length > 0) {
      const to = crumbs[0]!;
      const td = Math.hypot(to.x - guest.x, to.y - guest.y);
      if (td <= go) {
        guest = { ...guest, x: to.x, y: to.y };
        crumbs.shift();
        go -= td;
        continue;
      }
      const dx = ((to.x - guest.x) / td) * go;
      guest = {
        ...guest,
        x: guest.x + dx,
        y: guest.y + ((to.y - guest.y) / td) * go,
        face: Math.abs(dx) > 0.1 ? dx : guest.face,
      };
      go = 0;
    }
    const { pen } = view!;
    if (pen && Math.hypot(guest.x - pen.x, guest.y - pen.y) < PEN_R) send(0, guest, '#ffe27a');
  }

  function shoot(now: number): boolean {
    if (!open(0) || now - bird.flyAt < FLY_MS) return false;
    const alert = bird.watch;
    const at = perch(bird.perch);
    host.throwAt(at, () => {
      if (!alert && view?.kind === 'magpie') send(0, at, '#ffe27a');
    });
    // 보고 있을 때 던지면 돌이 닿기 전에 날아간다
    if (alert) hop(now);
    return true;
  }

  function moveCalf(me: Point, dt: number, now: number) {
    const pen = view!.pen!;
    if (!open(0)) return;
    if (Math.hypot(calf.x - pen.x, calf.y - pen.y) < PEN_R) {
      if (now >= waitUntil) send(0, calf, '#ffffff');
      return;
    }
    const away = { x: calf.x - me.x, y: calf.y - me.y };
    const d = Math.hypot(away.x, away.y) || 1;
    if (d < SCARE) {
      if (now - routeAt > 350) {
        route = findPath(host.map(), calf, pen) ?? [];
        routeAt = now;
      }
      const to = route.find((p) => Math.hypot(p.x - calf.x, p.y - calf.y) > 14) ?? pen;
      const td = Math.hypot(to.x - calf.x, to.y - calf.y) || 1;
      const ax = away.x / d;
      const ay = away.y / d;
      const px = (to.x - calf.x) / td;
      const py = (to.y - calf.y) / td;
      // 뒤에서 몰면 울타리 길로, 앞에서 막아서면 되돌아 달아난다
      const pull = ax * px + ay * py > -0.15 ? 1.1 : 0;
      const len = Math.hypot(ax + px * pull, ay + py * pull) || 1;
      calf.dx = (ax + px * pull) / len;
      calf.dy = (ay + py * pull) / len;
      calf.until = now + 320;
    } else if (now >= calf.until) {
      calf.moving = false;
      return;
    }
    const speed = d < SCARE ? CALF_SPEED : CALF_SPEED * 0.6;
    let next = slide(host.map(), calf, calf.dx * speed * dt, calf.dy * speed * dt);
    if (Math.hypot(next.x - calf.x, next.y - calf.y) < speed * dt * 0.3) {
      // 구석에 몰리면 옆으로 빠져나간다
      const side = away.x * calf.dy - away.y * calf.dx > 0 ? 1 : -1;
      next = slide(host.map(), calf, -calf.dy * side * speed * dt, calf.dx * side * speed * dt);
    }
    if (Math.abs(next.x - calf.x) > 0.2) calf.face = next.x - calf.x;
    calf = { ...calf, x: next.x, y: next.y, moving: true };
  }

  /** 술래와 숨은 아이들. 찾은 아이는 술래 곁에 와 선다 */
  function hiders(g: Ctx, v: HappeningView, now: number) {
    const out = [{ y: v.y + 9, draw: () => drawPet(g, v.emoji, v.x, v.y + 4, now, STILL) }];
    v.points.forEach((spot, i) => {
      const found = !open(i);
      const p = found ? { x: v.x + 26 + i * 22, y: v.y + 6 } : spot;
      const d = Math.hypot(p.x - hero.x, p.y - hero.y);
      if (!found && d > GIGGLE) return;
      out.push({
        y: p.y + 9,
        draw() {
          if (found || d < PEEK) drawPet(g, v.thing, p.x, p.y + 4, now, STILL);
          else drawBush(g, p, isCalm() ? 0 : Math.sin(now / 90 + i) * 2);
          // 웃음소리는 가까울수록 자주 들린다
          if (!found && (now / (260 + d * 3) + i / 3) % 1 < 0.5) emoji(g, '🤭', p.x, p.y - 34, 18);
        },
      });
    });
    return out;
  }

  return {
    setView(next: HappeningView | null) {
      if (next?.key !== view?.key) {
        sent = new Set();
        hits = 0;
        route = [];
        bird = { perch: 0, from: 0, flyAt: -1e9, turnAt: 0, watch: false };
        knocks = [];
        crumbs = [];
        if (next) guest = { x: next.x, y: next.y, face: 1, moving: false, on: false };
        if (next) calf = { x: next.x, y: next.y, face: -1, moving: false, until: 0, dx: 0, dy: 0 };
      }
      view = next;
    },
    /** 거부되었으면(창고가 참) 다시 할 수 있게 푼다 */
    retry(part: number) {
      sent.delete(part);
      hits = 0;
      knocks = [];
      // 창고가 가득해 못 받았으면 데려온 이는 그 자리에서 기다리고, 몰아넣은 짐승은 조금 뒤에 다시 알린다
      guest = { ...guest, on: false, moving: false };
      waitUntil = clock + RETRY_MS;
    },
    reach,
    /** '사용' */
    use(me: Point, now: number): boolean {
      const r = reach(me, now);
      if (!r) return false;
      if (strew()) touch(r.part, now);
      else if (r.verb === 'find') send(r.part, spotOf(r.part), '#ffe27a');
      else if (opensWindow(r.verb)) host.onTrade();
      else if (r.verb === 'lead') {
        guest.on = true;
        crumbs = [];
      } else if (r.verb === 'hit') knock(now);
      else shoot(now);
      return true;
    },
    /** 막대를 휘둘렀다 */
    struck(within: (p: Point) => boolean, now: number) {
      if (!view) return;
      if (view.kind === 'crate' && open(0) && within(view)) knock(now);
      if (strew()) for (const i of left()) if (within(spotOf(i))) touch(i, now);
    },
    /** 던지기 단추: 까치를 겨눌 수 있으면 겨눠 던지고 true */
    aim(me: Point, now: number): boolean {
      return view?.kind === 'magpie' && reach(me, now)?.verb === 'aim' && shoot(now);
    },
    update(me: Point, dt: number, now: number) {
      hero = { x: me.x, y: me.y };
      clock = now;
      if (!view) return;
      if (view.kind === 'lead') moveGuest(me, dt);
      if (view.kind === 'calf' && view.pen) moveCalf(me, dt, now);
      if (view.kind === 'magpie' && open(0) && view.perches.length > 0) {
        if (now >= bird.turnAt) {
          bird.watch = !bird.watch;
          bird.turnAt = now + (bird.watch ? WATCH_MS : BUSY_MS);
        }
        const b = birdAt(now);
        // 까치 동료는 제 말로 달래서 되찾아 온다
        if (view.helper && Math.hypot(b.x - me.x, b.y + 60 - me.y) < 130) send(0, b, '#ffe27a');
      }
    },
    /** 화면 밖일 때 가리킬 자리(할 것이 없으면 null) */
    where(now: number): Point | null {
      if (!view?.open) return null;
      if (view.kind === 'calf') return calf;
      if (view.kind === 'lead') return guest.on ? view.pen : guest;
      if (strew()) {
        const near = (i: number) => Math.hypot(spotOf(i).x - hero.x, spotOf(i).y - hero.y);
        const next = left().sort((a, b) => near(a) - near(b))[0];
        return next === undefined ? null : spotOf(next);
      }
      if (view.kind === 'magpie' && view.perches.length > 0) return birdAt(now);
      return view;
    },
    /** 화면 밖이면 가장자리에서 가리킬 곳들. 송아지를 몰 때는 울타리도 가리킨다 */
    signs(me: Point, now: number): (Point & { emoji: string })[] {
      const at = this.where(now);
      if (!at || !view) return [];
      const lead = view.kind === 'lead' && guest.on;
      const out = [{ x: at.x, y: at.y, emoji: lead ? '🚩' : view.emoji }];
      if (!lead && view.pen && Math.hypot(at.x - me.x, at.y - me.y) < 200)
        out.push({ ...view.pen, emoji: '🚩' });
      return out;
    },
    /** 걸어갈 자리(까치는 지붕 아래) */
    stand(now: number): Point | null {
      const p = this.where(now);
      if (!p || !view) return null;
      if (view.kind === 'magpie') return { x: p.x, y: p.y + 120 };
      // 궤짝은 물가에 있어 뭍 쪽에 선다
      if (view.kind === 'crate') return { x: p.x, y: p.y - 16 };
      if (view.kind === 'hide' || view.kind === 'lead') return { x: p.x + 28, y: p.y + 4 };
      return strew() || view.kind === 'calf' ? p : { x: p.x, y: p.y + 18 };
    },
    items(g: Ctx, now: number): { y: number; draw(): void }[] {
      if (!view) return [];
      const v = view;
      const out: { y: number; draw(): void }[] = [];
      if (v.kind === 'school') out.push({ y: -1e5, draw: () => drawSchool(g, v, now) });
      if (v.kind === 'leak') out.push({ y: v.y, draw: () => drawLeak(g, v, now) });
      if (v.kind === 'moving') out.push({ y: v.y, draw: () => drawLuggage(g, v) });
      if (strew())
        for (const i of left()) {
          const p = spotOf(i);
          const n = knocks[i] ?? 0;
          const jig = n > 0 && now - hitAt < 200 ? Math.sin(now / 14) * 3 : 0;
          out.push({
            y: p.y,
            draw() {
              if (v.thing === 'snow') return drawMound(g, p.x + jig, p.y, 1 - (n / v.hits) * 0.55);
              shadow(g, p.x, p.y + 5, 10);
              emoji(g, v.thing, p.x + jig, p.y - 4 + Math.sin(now / 400 + i) * 0.8, 25);
            },
          });
        }
      if (v.kind === 'board' || v.kind === 'tale' || v.kind === 'case' || v.kind === 'ready')
        out.push({ y: v.y + 12, draw: () => drawAsker(g, v, now) });
      if (v.kind === 'note')
        out.push({
          y: v.y + 6,
          draw() {
            // 물가에서 까딱거리는 병
            const bob = isCalm() ? 0 : Math.sin(now / 520);
            shadow(g, v.x, v.y + 9, 12);
            g.save();
            g.translate(v.x, v.y + bob * 1.5);
            g.rotate(0.5 + bob * 0.12);
            emoji(g, v.emoji, 0, 0, 27);
            g.restore();
          },
        });
      if (v.kind === 'hide') out.push(...hiders(g, v, now));
      if (v.kind === 'lead' && v.pen) {
        const { pen } = v;
        const at = open(0) ? guest : { ...pen, face: 1, moving: false, on: false };
        out.push({ y: pen.y, draw: () => emoji(g, '🚩', pen.x + 20, pen.y - 16, 26) });
        out.push({
          y: at.y + 9,
          draw() {
            drawPet(g, v.emoji, at.x, at.y + 4, now, at);
            if (open(0) && !at.on) emoji(g, '❓', at.x, at.y - 34, 17);
          },
        });
      }
      if (v.kind === 'barter') out.push({ y: v.y + 12, draw: () => drawPeddler(g, v, now) });
      if (v.kind === 'crate' && open(0))
        out.push({ y: v.y + 8, draw: () => drawCrate(g, v, hits, now - hitAt) });
      if (v.kind === 'calf' && v.pen) {
        const { pen } = v;
        const inside = !open(0);
        const at = inside ? { ...pen, face: 1, moving: false } : calf;
        if (open(0))
          out.push({ y: pen.y, draw: () => emoji(g, '🚩', pen.x + PEN_R, pen.y - 26, 22) });
        if (v.fence) {
          out.push({ y: pen.y - PEN_R * 0.7, draw: () => drawPen(g, pen, true) });
          out.push({ y: pen.y + PEN_R * 0.7, draw: () => drawPen(g, pen, false) });
        } else if (inside) return out;
        out.push({
          y: at.y + 9,
          draw: () => drawPet(g, v.emoji, at.x, at.y + 4, now, at),
        });
      }
      if (v.kind === 'magpie' && open(0) && v.perches.length > 0) {
        const p = birdAt(now);
        const flying = now - bird.flyAt < FLY_MS;
        const peck = !bird.watch && !flying ? Math.sin(now / 130) * 2.5 : 0;
        out.push({
          y: 2e5,
          draw() {
            emoji(g, v.emoji, p.x, p.y - 8 + peck, 27);
            emoji(g, '✨', p.x + 15, p.y - 1 + peck, 13);
            if (bird.watch && !flying) emoji(g, '👀', p.x, p.y - 32, 19);
          },
        });
      }
      return out;
    },
    /** 테스트용 */
    inspect(now: number) {
      if (!view) return null;
      return {
        kind: view.kind,
        ...(this.where(now) ?? { x: view.x, y: view.y }),
        points: left().map(spotOf),
        pen: view.pen,
        following: guest.on,
        watch: bird.watch,
        hits,
        open: view.open,
      };
    },
  };
}

export type HappeningScene = ReturnType<typeof createHappening>;

// ── 그림 ───────────────────────────────────────────────────

/** 물속을 도는 큰 그림자들 */
function drawSchool(g: Ctx, v: Point, now: number) {
  for (let i = 0; i < 6; i++) {
    const a = now / 2600 + (i * Math.PI) / 3;
    const x = v.x + Math.cos(a) * (34 + (i % 3) * 13);
    const y = v.y + Math.sin(a) * (15 + (i % 2) * 7);
    const size = 9 + (i % 3) * 4;
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(Math.cos(a) * 0.5, -Math.sin(a)));
    g.fillStyle = 'rgba(16,48,70,0.5)';
    g.beginPath();
    g.ellipse(0, 0, size, size * 0.42, 0, 0, 7);
    g.moveTo(-size * 0.8, 0);
    g.lineTo(-size * 1.5, -size * 0.45);
    g.lineTo(-size * 1.5, size * 0.45);
    g.fill();
    g.restore();
  }
}

/** 굴 앞에 고인 물과 떨어지는 물방울 */
function drawLeak(g: Ctx, v: Point, now: number) {
  g.fillStyle = 'rgba(70,140,190,0.6)';
  g.beginPath();
  g.ellipse(v.x, v.y + 10, 34, 11, 0, 0, 7);
  g.ellipse(v.x + 24, v.y + 20, 18, 7, 0, 0, 7);
  g.fill();
  for (let i = 0; i < 3; i++) {
    const k = (now / 900 + i / 3) % 1;
    emoji(g, '💧', v.x - 18 + i * 17, v.y - 26 + k * k * 34, 12);
  }
}

/** 짐터에 쌓인 이삿짐 */
function drawLuggage(g: Ctx, v: Point) {
  shadow(g, v.x, v.y + 14, 34);
  const box = (x: number, y: number, w: number, h: number, fill: string, icon = '') => {
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#6d4a2a';
    g.lineWidth = 1.5;
    g.strokeRect(x, y, w, h);
    if (icon) emoji(g, icon, x + w / 2, y + h / 2, 14);
  };
  box(v.x - 32, v.y - 8, 30, 22, '#8b7f73', '🪨');
  box(v.x + 1, v.y - 8, 30, 22, '#c98d4b');
  box(v.x - 17, v.y - 30, 32, 21, '#9fc3c9', '🏺');
}

const STILL = { face: 1, moving: false };

/** 거들어 줄 사람을 기다리는 이와, 그 옆에 놓인 일감 */
function drawAsker(g: Ctx, v: HappeningView, now: number) {
  shadow(g, v.x + 28, v.y + 12, 15);
  emoji(g, v.emoji, v.x + 28, v.y - 3, 31);
  shadow(g, v.x, v.y + 13, 11);
  g.save();
  g.translate(v.x, v.y);
  drawFigure(g, v.look ?? { shirt: '#8a6b3d', hat: 'none' }, {
    look: v.open ? Math.sin(now / 1500) : 0.8,
    blink: Math.sin(now / 700) > 0.985,
  });
  g.restore();
  if (v.open)
    emoji(
      g,
      v.kind === 'tale' ? '💬' : v.kind === 'case' ? '🔍' : '❗',
      v.x,
      v.y - 40 + (isCalm() ? 0 : Math.sin(now / 260) * 2),
      17,
    );
}

/** 아이가 숨은 덤불 */
function drawBush(g: Ctx, p: Point, sway: number) {
  shadow(g, p.x, p.y + 10, 20);
  for (const [dx, dy, r, c] of [
    [-12, 0, 13, '#4c8a4a'],
    [12, 0, 13, '#47833f'],
    [0, -9, 16, '#5c9c55'],
  ] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(p.x + dx + sway, p.y + dy, r, 0, 7);
    g.fill();
  }
}

/** 치울 눈더미. size는 남은 크기 */
function drawMound(g: Ctx, x: number, y: number, size: number) {
  shadow(g, x, y + 10, 30 * size);
  for (const [dx, dy, r, c] of [
    [-16, 3, 15, '#dfe9f2'],
    [16, 3, 15, '#d3e0ec'],
    [0, -6, 21, '#f7fbff'],
  ] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x + dx * size, y + dy * size, r * size, 0, 7);
    g.fill();
  }
}

/** 떠돌이 장수와 짐수레 */
function drawPeddler(g: Ctx, v: Point, now: number) {
  shadow(g, v.x + 30, v.y + 14, 26);
  emoji(g, '🛒', v.x + 32, v.y - 2, 34);
  shadow(g, v.x, v.y + 13, 11);
  g.save();
  g.translate(v.x, v.y);
  drawFigure(
    g,
    { shirt: '#7a4f8a', hat: 'scarf' },
    { look: Math.sin(now / 1500), blink: Math.sin(now / 700) > 0.985 },
  );
  g.restore();
}

function drawCrate(g: Ctx, v: Point, hits: number, since: number) {
  const jig = since < 220 ? Math.sin(since / 14) * 4 : 0;
  shadow(g, v.x, v.y + 14, 22);
  g.save();
  g.translate(v.x + jig, v.y);
  g.rotate(-0.08);
  g.fillStyle = '#a9713d';
  g.fillRect(-21, -20, 42, 32);
  g.strokeStyle = '#6d4526';
  g.lineWidth = 2;
  g.strokeRect(-21, -20, 42, 32);
  g.beginPath();
  g.moveTo(-21, -9);
  g.lineTo(21, -9);
  g.moveTo(-21, 1);
  g.lineTo(21, 1);
  g.stroke();
  g.fillStyle = '#4f8a5b';
  g.fillRect(-21, 6, 14, 6);
  if (hits > 0) {
    g.strokeStyle = '#2f1d0e';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-4, -20);
    g.lineTo(3, -8);
    g.lineTo(-4, 2);
    if (hits > 1) {
      g.moveTo(3, -8);
      g.lineTo(15, 4);
      g.moveTo(-4, 2);
      g.lineTo(-14, 9);
    }
    g.stroke();
  }
  g.restore();
}

/** 동그란 나무 울타리(뒤쪽 반·앞쪽 반). 앞이 트여 있다 */
function drawPen(g: Ctx, pen: Point, back: boolean) {
  const [from, to] = back ? [Math.PI, Math.PI * 2] : [0.1, Math.PI - 0.1];
  const rx = PEN_R;
  const ry = PEN_R * 0.62;
  g.strokeStyle = '#8a5f36';
  g.lineWidth = 3;
  const post = (a: number) => {
    const x = pen.x + Math.cos(a) * rx;
    const y = pen.y + Math.sin(a) * ry;
    g.beginPath();
    g.moveTo(x, y + 4);
    g.lineTo(x, y - 14);
    g.stroke();
  };
  const n = 7;
  // 앞쪽은 가운데가 문이다
  for (let i = 0; i <= n; i++) if (back || i < 2 || i > n - 2) post(from + ((to - from) * i) / n);
  const rail = (a: number, b: number) => {
    for (const lift of [4, 10]) {
      g.beginPath();
      g.ellipse(pen.x, pen.y - lift, rx, ry, 0, a, b);
      g.stroke();
    }
  };
  if (back) rail(from, to);
  else {
    rail(from, from + 0.42);
    rail(to - 0.42, to);
  }
}
