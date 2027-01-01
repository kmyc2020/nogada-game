/**
 * 달래가 사라지는 아침(M9-65)의 맛보기: 빈터에서 깨어 마을을 돌아다니고, 강아지를 따라 뒷산까지 간다.
 * 질 일도 시간 제한도 없다. 저장도 보상도 없다. 지시서는 docs/design/jobs/gone.md
 */
import type { RegionMap } from '../../data';
import type { Ctx } from '../../gfx/figure';
import { drawGuide } from '../../world/art';
import { buildWalkMap, findPath, slide, type Point } from '../../world/walk';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import type { Walk } from '../first/chase';
import { createKit } from '../first/kit';
import { cue } from '../../audio/cue';
import { drawHill, drawPage, drawWrap, HILL, TOUCH } from './close';
import {
  BED,
  DIG,
  LINES,
  PAGES,
  PEOPLE,
  SNOW,
  TRAIL,
  withoutInn,
  type Page,
  type Person,
} from './plan';
import { createGoneTown, drawHandle, FEET } from './town';

export interface GonePlan {
  region: RegionMap;
  walk: Walk;
}
export interface GoneResult {
  ms: number;
  talked: number;
  pages: number;
}

const FADE_MS = 450;
/** 눈꺼풀이 열리고 일어서기까지 */
const WAKE_MS = 3600;
const UP_MS = 500;
/** 마을에서 한눈에 보이는 가장 넓은 폭 */
const WIDE = 860;
const NEAR = 46;
/** 말풍선은 이만큼 멀어지면 걷힌다 */
const AWAY = 96;
/** 강아지가 빈터로 부르러 가는 때: 두 사람과 말했거나 이만큼 지났다 */
const CALL_TALKS = 2;
const CALL_MS = 26_000;
const DIG_MS = 1500;
const HOLD_MS = 2300;
/** 뒷산을 보여 주고 돌아온다 */
const PAN = { go: 1300, stay: 1700, back: 900 } as const;
const PUP_SPEED = 230;
/** 강아지는 이만큼 앞서가면 기다린다 */
const AHEAD = 130;
const LIFT_MS = 800;
const QUIET_MS = 2600;
const FALL_MS = 1900;

type Mode = 'wake' | 'town' | 'find' | 'pan' | 'hill' | 'wrap';
type Errand = 'follow' | 'call' | 'dig' | 'lead';

const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

export function createGoneScene(plan: GonePlan, ctx: SceneContext<GoneResult>): Scene<GoneResult> {
  const kit = createKit(ctx.labels);
  const { label: L, calm, controls, later, shake } = kit;
  const region = withoutInn(plan.region);
  const map = buildWalkMap(region, plan.walk.radius);
  const town = createGoneTown(region, calm);
  const names = Object.fromEntries(PEOPLE.map((p) => [p.id, L(`who.${p.id}`)])) as Record<
    Person['id'],
    string
  >;
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let mode: Mode = 'wake';
  let modeAt = 0;
  let dim: { at: number; then(): void } | null = null;
  let done = false;
  const me = { ...BED, face: 1, moving: false, back: false };
  const pup = { x: BED.x + 24, y: BED.y + 2, face: -1, moving: false, sit: false };
  const cam = { x: 0, y: 0, set: false };
  let rose = -1;
  let errand: Errand = 'follow';
  let trail: Point[] = [];
  let hole = 0;
  let stick = true;
  let snow = false;
  let talk: { who: Person; at: number } | null = null;
  let page = -1;
  let bark: { text: string; until: number } | null = null;
  let barked = 0;
  const met = new Set<string>();
  const turned = new Set<Page>();
  const rung = new Set<string>();
  const steps: Point[] = [];
  let touch = 0;
  let touchAt = -1e9;
  let openAt = -1;
  let liftAt = -1;

  const go = (next: Mode) => {
    mode = next;
    modeAt = now;
  };
  const once = (key: string, after: number, run: () => void) => {
    if (now - modeAt < after || rung.has(key)) return;
    rung.add(key);
    run();
  };
  const fade = (then: () => void) => (dim ??= { at: now, then });
  const woof = (key: string, ms = 900) => {
    bark = { text: L(key), until: now + ms };
    cue('tap', 5);
  };
  const result = (): GoneResult => ({
    ms: Math.round(now),
    talked: met.size,
    pages: turned.size,
  });
  const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  /** 마을보다 넓은 화면이면 마을을 키워 채운다 */
  const zoom = () => Math.max(1, view.width / WIDE);
  const pane = (): StageView => ({ width: view.width / zoom(), height: view.height / zoom() });
  const nearPerson = (): Person | null => {
    let best: Person | null = null;
    for (const p of PEOPLE)
      if (far(p, me) < NEAR && (!best || far(p, me) < far(best, me))) best = p;
    return best;
  };
  const canTake = () =>
    errand === 'dig' && hole >= 1 && Math.hypot(me.x - DIG.x, me.y - DIG.y) < NEAR;

  // ── 강아지 ──────────────────────────────────────────

  function send(next: Errand, to?: Point) {
    errand = next;
    trail = to ? (findPath(map, pup, to) ?? [to]) : [];
  }
  function trot(to: Point, dtMs: number, speed: number): boolean {
    const d = far(to, pup);
    const step = (speed * dtMs) / 1000;
    if (Math.abs(to.x - pup.x) > 3) pup.face = Math.sign(to.x - pup.x);
    pup.moving = true;
    if (d <= step) {
      pup.x = to.x;
      pup.y = to.y;
      return true;
    }
    pup.x += ((to.x - pup.x) / d) * step;
    pup.y += ((to.y - pup.y) / d) * step;
    return false;
  }
  function stepPup(dtMs: number) {
    pup.moving = false;
    pup.sit = false;
    if (errand === 'follow') {
      const d = far(me, pup);
      if (d > 34) trot(me, dtMs, Math.min(Math.max(plan.walk.speed, (d - 34) * 5), d * 20));
      const wait = met.size >= CALL_TALKS || now - modeAt > CALL_MS;
      if (!wait || talk || page >= 0 || rose < 0) return;
      woof('bark');
      send('call', { x: DIG.x - 14, y: DIG.y });
      return;
    }
    if (errand === 'call') {
      if (trail.length > 0) {
        if (trot(trail[0]!, dtMs, PUP_SPEED)) trail.shift();
      } else {
        pup.face = 1;
        send('dig');
      }
      return;
    }
    if (errand === 'dig') {
      pup.face = 1;
      // 내가 보이는 데까지 와야 마저 판다
      if (far(me, DIG) < 210) hole = Math.min(1, hole + dtMs / DIG_MS);
      if (hole > 0 && hole < 1 && Math.floor(hole * 6) !== Math.floor((hole - dtMs / DIG_MS) * 6))
        cue('dig', 3);
      if (hole >= 1) pup.sit = true;
      if (now - barked > 2600 && (far(me, DIG) > 210 || hole >= 1)) {
        barked = now;
        woof('bark');
      }
      return;
    }
    // 앞장선다. 너무 앞서면 앉아서 돌아본다
    if (trail.length === 0 || far(me, pup) > AHEAD) {
      pup.sit = true;
      if (Math.abs(me.x - pup.x) > 3 && trail.length > 0) pup.face = Math.sign(me.x - pup.x);
      if (now - barked > 3000) {
        barked = now;
        woof('bark');
      }
      return;
    }
    if (trot(trail[0]!, dtMs, PUP_SPEED)) trail.shift();
  }

  // ── 마을 ────────────────────────────────────────────

  function walk(dtMs: number, mx: number, my: number, run: boolean) {
    const len = Math.hypot(mx, my);
    me.moving = len > 0.1;
    if (!me.moving) return;
    const gone = (plan.walk.speed * (run ? plan.walk.runMul : 1) * dtMs) / 1000 / Math.max(1, len);
    const to = slide(map, me, mx * gone, my * gone);
    me.x = to.x;
    me.y = to.y;
    if (Math.abs(mx) > 0.2) me.face = Math.sign(mx);
    me.back = my < -0.4 && Math.abs(mx) < Math.abs(my);
  }
  function flip() {
    cue('pick', page);
    page += 1;
    if (page >= PAGES.length) page = -1;
    else turned.add(PAGES[page]!);
  }
  function act() {
    if (talk) {
      talk.at += 1;
      if (talk.at >= LINES[talk.who.id]) talk = null;
      else cue('tap', 1);
      return;
    }
    if (canTake()) {
      stick = false;
      cue('grab');
      pup.face = 1;
      go('find');
      return;
    }
    const who = nearPerson();
    if (!who) return;
    talk = { who, at: 0 };
    met.add(who.id);
    me.face = Math.sign(who.x - me.x) || me.face;
    cue('tap', -1);
  }
  function stepTown(dtMs: number, input: InputFrame) {
    controls.mates = [];
    controls.roaming = true;
    controls.strides = page < 0;
    controls.strip = false;
    controls.only = ['run', 'eat', 'throw'];
    controls.read(input, { bomb: false, pet: false }, now);
    const k = controls.take();
    if (page >= 0) {
      me.moving = false;
      if (kit.pressed(input) || k.throw || k.eat) flip();
      return;
    }
    if (k.throw) {
      talk = null;
      flip();
      return;
    }
    walk(dtMs, k.moveX, k.moveY, controls.running);
    if (talk && far(talk.who, me) > AWAY) talk = null;
    const { tap } = controls;
    if (k.eat || k.attackPressed || (tap && (talk || touches(tap)))) act();
    if (mode !== 'town') return;
    stepPup(dtMs);
    town.step(dtMs, me, now);
    if (snow && me.y < TRAIL.y + 14 && Math.abs(me.x - TRAIL.x) < 46) fade(toHill);
  }
  /** 사람이나 구덩이를 바로 눌러도 된다 */
  function touches(tap: Point): boolean {
    const at = { x: tap.x / zoom() + cam.x, y: tap.y / zoom() + cam.y };
    const who = nearPerson();
    return (canTake() && far(at, DIG) < 44) || (who !== null && far(at, who) < 44);
  }
  const spot = (p: Point): Point => {
    const eye = pane();
    const fit = (at: number, size: number, all: number) =>
      all <= size ? (all - size) / 2 : Math.max(0, Math.min(all - size, at));
    return {
      x: fit(p.x - eye.width / 2, eye.width, town.width),
      y: fit(p.y - eye.height * 0.46, eye.height, town.height),
    };
  };
  function look(dtMs: number, p: Point = me) {
    const at = spot(p);
    const k = cam.set ? 1 - Math.exp(-dtMs / 160) : 1;
    cam.x += (at.x - cam.x) * k;
    cam.y += (at.y - cam.y) * k;
    cam.set = true;
  }

  // ── 산자리와 보자기 ─────────────────────────────────

  function toHill() {
    Object.assign(me, { x: 0, y: HILL.bottom - 14, face: 1, moving: false, back: true });
    Object.assign(pup, { x: 30, y: 24, face: -1, moving: false, sit: true });
    bark = null;
    go('hill');
  }
  function stepHill(dtMs: number, input: InputFrame) {
    controls.strides = false;
    controls.only = ['eat'];
    controls.read(input, { bomb: false, pet: false }, now);
    const k = controls.take();
    const len = Math.hypot(k.moveX, k.moveY);
    me.moving = len > 0.1;
    if (me.moving) {
      const by = (86 * dtMs) / 1000 / Math.max(1, len);
      me.x = Math.max(-HILL.half, Math.min(HILL.half, me.x + k.moveX * by));
      me.y = Math.max(HILL.top, Math.min(HILL.bottom, me.y + k.moveY * by));
      // 보자기는 밟지 않는다
      const d = Math.hypot(me.x, (me.y - 4) * 1.3);
      if (d < 27) {
        me.x *= 27 / Math.max(1, d);
        me.y = 4 + ((me.y - 4) * 27) / Math.max(1, d);
      }
      if (Math.abs(k.moveX) > 0.2) me.face = Math.sign(k.moveX);
      me.back = k.moveY < -0.4 && Math.abs(k.moveX) < Math.abs(k.moveY);
      const last = steps.at(-1);
      if (!last || far(last, me) > 11) {
        steps.push({ x: me.x + (steps.length % 2 ? 4 : -4), y: me.y });
        cue('tap', -8);
      }
    }
    if (bundleNear() && (k.eat || k.attackPressed || controls.tap)) fade(() => go('wrap'));
  }
  const bundleNear = () => Math.hypot(me.x, me.y - 4) < 62;

  function stepWrap(input: InputFrame) {
    const hit = kit.pressed(input);
    controls.read(input, { bomb: false, pet: false }, now);
    controls.take();
    if (touch < TOUCH) {
      if (!hit || now - touchAt < 140) return;
      touch += 1;
      touchAt = now;
      cue(touch <= 2 ? 'tap' : touch <= 4 ? 'ice1' : 'pick', touch <= 2 ? -5 : touch);
      if (touch > 2) shake(3);
      if (touch === TOUCH) openAt = now;
      return;
    }
    if (liftAt < 0) {
      if (!hit || now - openAt < 900) return;
      liftAt = now;
      cue('grab', -3);
      return;
    }
    const t = now - liftAt - LIFT_MS - QUIET_MS;
    if (t < 0) return;
    for (const [i, at] of [0, 380, 700, 960, 1180, 1380, 1560].entries())
      if (t >= at && !rung.has(`fall${i}`)) {
        rung.add(`fall${i}`);
        cue('thud', -6 + i);
        shake(4 + i * 2);
      }
    if (t < FALL_MS) return;
    done = true;
    ctx.finish(result());
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    kit.tick(at);
    controls.place(view.width, view.height);
    if (dim) {
      controls.read(input, { bomb: false, pet: false }, now);
      controls.take();
      me.moving = false;
      if (now - dim.at < FADE_MS) return;
      const { then } = dim;
      dim = null;
      then();
      return;
    }
    switch (mode) {
      case 'wake': {
        once('bird', 500, () => cue('tap', 12));
        once('bird2', 760, () => cue('tap', 14));
        once('bird3', 1900, () => cue('tap', 12));
        once('lick', 2300, () => woof('lick', 1100));
        look(dtMs);
        const early = now - modeAt > 1500 && kit.pressed(input);
        controls.read(input, { bomb: false, pet: false }, now);
        controls.take();
        if (now - modeAt < WAKE_MS && !early) return;
        rose = now;
        cue('dash', -4);
        go('town');
        return;
      }
      case 'town':
        stepTown(dtMs, input);
        look(dtMs);
        return;
      case 'find':
        controls.read(input, { bomb: false, pet: false }, now);
        controls.take();
        me.moving = false;
        pup.sit = true;
        once('sniff', 900, () => woof('sniff', 1100));
        if (now - modeAt < HOLD_MS) return;
        snow = true;
        cue('ice2');
        later(260, () => cue('ice4'));
        go('pan');
        return;
      case 'pan': {
        controls.read(input, { bomb: false, pet: false }, now);
        controls.take();
        town.step(dtMs, me, now);
        const t = now - modeAt;
        const k =
          t < PAN.go + PAN.stay ? ease(t / PAN.go) : 1 - ease((t - PAN.go - PAN.stay) / PAN.back);
        const [a, b] = [spot(me), spot({ x: SNOW.x, y: SNOW.y })];
        cam.x = a.x + (b.x - a.x) * k;
        cam.y = a.y + (b.y - a.y) * k;
        if (t < PAN.go + PAN.stay + PAN.back) return;
        send('lead', TRAIL);
        barked = now - 2200;
        go('town');
        return;
      }
      case 'hill':
        stepHill(dtMs, input);
        return;
      case 'wrap':
        stepWrap(input);
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  function drawTown(g: Ctx) {
    const at = { x: Math.round(cam.x), y: Math.round(cam.y) };
    const near = mode === 'town' && !talk && !canTake() ? nearPerson() : null;
    const eye = pane();
    const z = zoom();
    g.save();
    g.scale(z, z);
    town.draw(g, eye, at, {
      now,
      me,
      pup: { ...pup, dig: errand === 'dig' && hole < 1 && far(me, DIG) < 210 && mode === 'town' },
      up: rose < 0 ? 0 : ease((now - rose) / UP_MS),
      hole,
      stick,
      snow,
      near,
      names,
      talk: talk && {
        who: talk.who,
        text: L(`say.${talk.who.id}.${talk.at + 1}`),
      },
      bark: bark && now < bark.until ? bark.text : null,
    });
    if (mode === 'find') {
      const k = ease((now - modeAt) / 260);
      drawHandle(g, me.x - at.x + 20, me.y - at.y - 24 - k * 14, 1 + k * 0.7, -0.35);
    }
    if (mode === 'town' && page < 0 && !dim) guide(g, at, eye);
    g.restore();
    if (snow) drift(g);
    if (mode === 'wake') return lids(g);
    if (mode !== 'town' || dim) return;
    if (page >= 0)
      return drawPage(
        g,
        view,
        PAGES[page]!,
        page,
        PAGES.length,
        L,
        L(page + 1 < PAGES.length ? 'next' : 'close'),
      );
    const use = talk ? 'more' : canTake() ? 'look' : near ? 'talk' : null;
    controls.draw(g, {
      run: {
        on: true,
        title: L('run'),
        ...(controls.running && { color: '#e8590c' }),
      },
      throw: { on: true, title: L('bag') },
      ...(use && { eat: { on: true, title: L(use), beat: kit.beat(use) } }),
    });
  }
  /** 강아지가 화면 밖에 있으면 그쪽을 가리킨다 */
  function guide(g: Ctx, at: Point, eye: StageView) {
    if (errand === 'follow') return;
    const p = { x: pup.x - at.x, y: pup.y - at.y };
    if (p.x > 10 && p.x < eye.width - 10 && p.y > 30 && p.y < eye.height - 10) return;
    const a = Math.atan2(pup.y - me.y, pup.x - me.x);
    drawGuide(g, me.x - at.x, me.y - at.y, a, calm ? 0 : now);
  }
  /** 뒷산에서 날아온 눈송이 몇 */
  function drift(g: Ctx) {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 9; i++) {
      const k = ((calm ? 0 : now / 5200) + i * 0.381) % 1;
      const x = view.width * (1.05 - k * 0.8 - (i % 3) * 0.12);
      g.beginPath();
      g.arc(x, k * view.height, 1.8 + (i % 3) * 0.6, 0, 7);
      g.fill();
    }
  }
  /** 눈꺼풀: 한 번 떴다 감고 다시 뜬다 */
  function lids(g: Ctx) {
    const t = now - modeAt;
    const k =
      t < 700
        ? 0
        : t < 1100
          ? ((t - 700) / 400) * 0.35
          : t < 1400
            ? 0.35 * (1 - (t - 1100) / 300)
            : ease((t - 1500) / 700);
    if (k >= 1) return;
    const h = view.height * 0.5;
    g.fillStyle = '#14100c';
    for (const s of [-1, 1]) {
      const y = h + s * (h * k * 1.3);
      g.beginPath();
      g.moveTo(-10, y);
      g.quadraticCurveTo(view.width / 2, y + s * h * k * 0.5, view.width + 10, y);
      g.lineTo(view.width + 10, s < 0 ? -10 : view.height + 10);
      g.lineTo(-10, s < 0 ? -10 : view.height + 10);
      g.fill();
    }
  }

  function render(g: Ctx, v: StageView) {
    view = v;
    g.save();
    kit.quake(g);
    if (mode === 'hill') {
      drawHill(g, v, { now, calm, me, pup, steps });
      if (!dim)
        controls.draw(g, {
          ...(bundleNear() && { eat: { on: true, title: L('look'), beat: kit.beat('look2') } }),
        });
    } else if (mode === 'wrap') {
      const lift = liftAt < 0 ? 0 : ease((now - liftAt) / LIFT_MS);
      drawWrap(g, v, {
        now,
        calm,
        touch,
        since: now - touchAt,
        open: openAt < 0 ? 0 : ease((now - openAt - 150) / 600),
        lift,
        fall: liftAt < 0 ? 0 : Math.max(0, (now - liftAt - LIFT_MS - QUIET_MS) / FALL_MS),
      });
      if (lift >= 1 && now - liftAt < LIFT_MS + QUIET_MS)
        textAt(g, L('name'), v.width / 2, v.height - 30, 16, '#3b2a1e');
      if (liftAt < 0 && (touch < TOUCH ? now - modeAt > 500 : now - openAt > 900))
        textAt(g, L(touch < TOUCH ? 'tap' : 'lift'), v.width / 2, v.height - 30, 15, '#3b2a1e');
    } else drawTown(g);
    g.restore();
    const dark = dim
      ? (now - dim.at) / FADE_MS
      : mode === 'hill' || mode === 'wrap'
        ? 1 - (now - modeAt) / 500
        : 0;
    if (dark <= 0) return;
    g.fillStyle = `rgba(13,15,22,${Math.min(1, dark).toFixed(3)})`;
    g.fillRect(0, 0, v.width, v.height);
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      mode,
      errand,
      me: { x: me.x, y: me.y },
      pup: { x: pup.x, y: pup.y },
      met: [...met],
      talking: talk?.who.id ?? null,
      page,
      hole,
      snow,
      canTake: canTake(),
      touch,
      lifted: liftAt >= 0,
      dim: dim !== null,
      feet: FEET,
    }),
  };
}

export const goneMinigame = defineMinigame<GonePlan, GoneResult>('gone', createGoneScene, {
  pad: true,
});
