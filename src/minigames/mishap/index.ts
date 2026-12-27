/**
 * 낚시하다 배째 끌려가기(M9-83): 평범한 낚시 → 물이 검어지고 배가 튀어 나간다 → 바위를 비키며 당긴다 →
 * 뱃전으로 온 놈의 머리를 노로 친다 → 배만 한 잉어를 싣고 나루로. 규칙은 `boat.ts`
 */
import { setOverPlace } from '../../audio/cue';
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import type { FishingMishap } from '../../core/jobs/mishap';
import { drawBubble } from '../../world/art';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createFx } from '../horde/fx';
import {
  drawBanks,
  drawBeast,
  drawBoat,
  drawBoil,
  drawCapsized,
  drawCarp,
  drawDark,
  drawDucks,
  drawFin,
  drawFloat,
  drawHarbor,
  drawHead,
  drawLine,
  drawMate,
  drawNoeulBoat,
  drawRow,
  drawWater,
  rowY,
  tipOf,
} from './art';
import {
  BOAT_Y,
  HITS,
  RAGE,
  RING,
  startDrag,
  startSide,
  stepDrag,
  stepSide,
  type Drag,
  type Side,
} from './boat';

/** 1 낚시부터, 2 끌려가기부터, 3 뱃전부터 */
export type MishapFrom = 1 | 2 | 3;
export interface MishapPlan {
  seed: string;
  from: MishapFrom;
  /** 여기부터는 진짜 낚시에서 터졌을 때만. 누가 물었나 */
  who?: Exclude<FishingMishap['who'], 'friend'>;
  /** 전에 진 횟수: 바위 사이가 넓어지고 놈은 그때의 노를 꽂고 온다 */
  soft?: number;
  /** 이만큼 뒤집히면 판이 끝난다 */
  lives?: number;
  /** 함께 탄 펫. null이면 혼자 */
  pet?: FishingMishap['pet'];
}
/** 놈마다의 기운, 크기, 실은 길이와 배가 가라앉는 정도. 기운이 적으면 날뛰지도 않는다 */
const KINDS = {
  small: { tired: 55, k: 0.62, wild: false, len: 104, sunk: 0.35 },
  big: { tired: 80, k: 0.82, wild: true, len: 156, sunk: 0.7 },
  master: { tired: 100, k: 1, wild: true, len: 214, sunk: 1 },
  brother: { tired: 100, k: 1, wild: true, len: 214, sunk: 1 },
} as const;
export interface MishapResult {
  won: boolean;
  /** 끌려간 시간 */
  ms: number;
  /** 물에 빠진 횟수 */
  falls: number;
  /** 기회를 다 쓰고 뒤집혔다 */
  lost?: boolean;
}
type Phase =
  'fish' | 'gone' | 'launch' | 'drag' | 'near' | 'side' | 'sunk' | 'lost' | 'home' | 'let';
/** 낚시의 걸음: 기다림 → 입질 → 감기 → (첫 고기는 배로) / 둘째는 검은 물 */
type Cast = 'wait' | 'nibble' | 'reel' | 'leap' | 'rest' | 'under';

const W = 360;
const CAST = { x: 180, y: 268 };
const DOCK = { x: 180, y: 430 };
/** 뱃전에서 배의 자리와 다가간 정도 */
const HULL = { x: 180, y: 320 };
const ZOOM = 1.35;
const REEL_MS = 2600;
const DARK_MS = 3000;
const LET_MS = 1000;
/** 고기는 배보다 이만큼 앞에서 헤엄친다: 먼저 빈 문을 지나가며 길을 보여 준다 */
const AHEAD = 372;

export function createMishapScene(
  plan: MishapPlan,
  ctx: SceneContext<MishapResult>,
): Scene<MishapResult> {
  const L = words(ctx.labels);
  const kind = KINDS[plan.who ?? 'master'];
  const soft = plan.soft ?? 0;
  const alone = plan.pet === null;
  const mate = plan.pet?.look;
  /** 놈마다 다른 말이 있으면 그것 */
  const mine = (key: string) => (`${key}.${plan.who}` in ctx.labels ? `${key}.${plan.who}` : key);
  const calm = isCalm();
  const fx = createFx();
  const rng = createRng(plan.seed, 'mishap');
  const controls = new Controls();
  controls.strip = false;
  let now = 0;
  let t = 0;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let kick = -1e9;
  let phase: Phase = 'fish';
  let since = 0;
  let done = false;

  let cast: Cast = 'wait';
  let castAt = 0;
  let caught = 0;
  let reeled = 0;
  let loose = 0;
  let dark = 0;
  let lets = 0;
  let pulls = 0;

  const setOff = (tired: number = kind.tired) => startDrag(rng, falls + soft, tired, kind.wild);
  let falls = 0;
  let d: Drag = setOff();
  let dragMs = 0;
  let pull = false;
  let tilt = 0;
  let beat = 0;
  let reelAt = 0;
  let barked = -1;
  let barkAt = -1e9;
  let duckAt: number | null = null;
  let noeulAt: number | null = null;
  let raged = false;
  /** 글쇠로 저은 뒤에는 마우스를 움직일 때까지 마우스를 안 따라간다 */
  let parked: { x: number; y: number } | null = null;

  let s: Side = startSide(rng, 0);
  let face = -Math.PI / 2;
  let swingAt = -1e9;
  let hurtAt = -1e9;
  let upAt = 0;
  let ramAt = -1e9;
  let sunkIn: 'drag' | 'side' = 'drag';
  let homed = 0;

  /** x가 없으면 배를 따라간다 */
  let say: { text: string; until: number; x: number | null; y: number } | null = null;
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();

  const enter = (next: Phase) => {
    phase = next;
    since = t;
  };
  const step = (next: Cast) => {
    cast = next;
    castAt = t;
  };
  const speak = (key: string, x: number | null, y: number, ms = 2400) =>
    (say = { text: L(mine(`say.${key}`)), until: now + ms, x, y });
  const hint = (key: string) => {
    if (told.has(key) || (tip && now < tip.until)) return;
    told.add(key);
    tip = { text: L(`tip.${key}`), until: now + 2500 };
  };
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  const result = (): MishapResult => ({
    won: s.end === 'landed',
    ms: Math.round(dragMs),
    falls,
    ...(phase === 'lost' && { lost: true }),
  });
  const finish = () => {
    if (done) return;
    done = true;
    setOverPlace(null);
    ctx.finish(result());
  };

  // ── 낚시 ─────────────────────────────────────────────

  function fish(dt: number, held: boolean) {
    const age = t - castAt;
    switch (cast) {
      case 'wait':
        if (age > 500) ctx.teach?.('fish', { ...CAST, r: 40 });
        if (age > (caught ? 1100 : 1400)) {
          step('nibble');
          pulls = 0;
        }
        break;
      case 'nibble':
        if (pulls < 3 && age > pulls * 260) {
          fx.ring('nibble', pulls * 2);
          pulls++;
        }
        if (age > 350) hint('hold');
        if (age > 560 && held) {
          reeled = loose = 0;
          step('reel');
        }
        break;
      case 'reel':
        if (held) {
          reeled += dt;
          loose = 0;
          if (now > reelAt) {
            reelAt = now + 190;
            fx.ring('reel', caught ? -2 : Math.round(reeled / 500));
          }
        } else loose += dt;
        if (!caught) {
          if (reeled < REEL_MS) break;
          fx.ring('splash');
          fx.splash(CAST, 0.8);
          step('leap');
          break;
        }
        if (reeled < 900) break;
        if (dark === 0) setOverPlace({ ground: 'cave', sea: 0 });
        if (Math.floor((dark + dt) / 1000) > Math.floor(dark / 1000)) fx.ring('heavy', -14);
        dark += dt;
        if (loose > LET_MS) {
          lets++;
          tip = null;
          fx.ring('snap', -4);
          enter('gone');
        } else if (dark > DARK_MS && loose === 0) {
          fx.ring('bubble', -6);
          step('under');
        }
        break;
      case 'leap':
        if (age > 620) {
          caught = 1;
          fx.ring('good');
          fx.burst({ x: DOCK.x, y: DOCK.y - 6 }, '#e6f4fa', 8, 110, 3);
          speak('one', DOCK.x, DOCK.y - 52, 1700);
          step('rest');
        }
        break;
      case 'rest':
        if (age > 1500) step('wait');
        break;
      case 'under':
        if (age > 420) launch();
        break;
    }
  }
  /** 줄을 놓았다: 그림자가 배 밑을 지나간다 */
  function gone() {
    const age = t - since;
    dark = Math.max(0, dark - 40);
    if (age < 3400) return;
    if (lets >= 2) {
      setOverPlace(null);
      speak('let', 180, 250, 4200);
      return enter('let');
    }
    setOverPlace({ ground: 'shore', sea: 0.7 });
    dark = 0;
    phase = 'fish';
    step('wait');
  }
  function launch() {
    setOverPlace({ ground: 'shore', sea: 1 });
    jolt(160, 16);
    kick = now;
    fx.ring('splash');
    fx.ring('roar', -6);
    fx.splash({ x: DOCK.x, y: DOCK.y + 30 }, 1.6);
    speak('huh', null, 0, 1900);
    tip = null;
    d = setOff();
    enter('launch');
  }

  // ── 끌려가기 ─────────────────────────────────────────

  function steerOf(input: InputFrame): number {
    const keys = input.pad?.keys;
    const byKey = (keys?.has('right') ? 1 : 0) - (keys?.has('left') ? 1 : 0);
    const at = input.pad?.cursor ?? null;
    if (byKey) {
      parked = at ? { ...at } : { x: -999, y: 0 };
      return byKey;
    }
    if (controls.touch) return controls.move.x;
    if (!at || (parked && Math.hypot(at.x - parked.x, at.y - parked.y) < 24)) return 0;
    parked = null;
    const off = at.x - d.x;
    return Math.abs(off) < 3 ? 0 : off / 16;
  }
  function drag(dt: number, input: InputFrame) {
    const steer = Math.max(-1, Math.min(1, steerOf(input)));
    pull = controls.attackHeld;
    const was = d.x;
    const row = d.rows[d.passed]!;
    // 새 문이 다가오면 강아지가 빈 쪽을 보고 짖는다
    if (!alone && barked !== d.passed && row.y - d.at < 230) {
      barked = d.passed;
      barkAt = now;
      if (d.passed % 2 === 0) fx.ring('bite', 9);
    }
    for (const e of stepDrag(d, steer, pull, dt)) {
      const at = { x: d.x, y: BOAT_Y - 26 };
      switch (e.type) {
        case 'bump':
          jolt(90, 14);
          fx.ring('crack');
          fx.ring('thud');
          fx.burst(at, '#a9713f', 9, 190, 4);
          fx.word(at, L('bump'), 32, '#ff8787', 24);
          tip = null;
          hint('steer');
          break;
        case 'graze':
          fx.ring('swing', 4);
          fx.word(at, L('graze'), 22, '#e7f5ff', 20);
          break;
        case 'pass':
          if (d.passed === 1) hint('pull');
          break;
        case 'caught':
          pull = false;
          fx.ring('great');
          speak('tired', null, 0, 1500);
          enter('near');
          break;
        case 'sunk':
          sink('drag');
          break;
      }
    }
    dragMs += dt;
    const lean = (d.x - was) / (dt / 1000) / 210;
    tilt += (lean * 0.22 - tilt) * 0.16;
    if (pull && now > reelAt) {
      reelAt = now + 150;
      fx.ring('reel', Math.round((100 - d.tired) / 9));
    }
    if (!raged && d.wild && d.tired < RAGE.at) {
      raged = true;
      shake = { at: now, k: 8 };
      fx.ring('roar', -3);
      fx.word({ x: 180, y: 190 }, L('rage'), 32, '#ffd43b', 0);
    }
    if (duckAt === null && d.passed === 3) duckAt = d.at;
    if (noeulAt === null && d.tired < kind.tired * 0.64) {
      noeulAt = d.at;
      told.add('noeul');
    }
  }
  function sink(where: 'drag' | 'side') {
    sunkIn = where;
    falls++;
    pull = false;
    say = tip = null;
    jolt(120, 16);
    fx.ring('splash');
    fx.ring('lost');
    fx.splash(where === 'drag' ? { x: d.x, y: BOAT_Y } : HULL, 1.8);
    fx.word({ x: 180, y: 190 }, L('flip'), 44, '#e7f5ff', 0);
    enter('sunk');
  }
  /** 뒤집힌 데서 바로 다시. 문은 넓어지고 고기는 조금만 기운을 차린다 */
  function retry() {
    fx.clear();
    say = null;
    if (sunkIn === 'drag') {
      d = setOff(Math.min(kind.tired, d.tired + 12));
      barked = -1;
      duckAt = null;
      noeulAt = told.has('noeul') ? -1e9 : null;
      return enter('drag');
    }
    s = startSide(rng, 0, s.hits);
    enter('side');
  }

  // ── 뱃전 ─────────────────────────────────────────────

  /** 뱃전의 자리를 화면의 자리로 */
  const onScreen = (x: number, y: number) => ({
    x: HULL.x + (x - HULL.x) * ZOOM,
    y: HULL.y + (y - HULL.y) * ZOOM,
  });
  const headAt = () => ({
    x: HULL.x + Math.cos(s.angle) * RING * 0.86,
    y: HULL.y + Math.sin(s.angle) * RING,
  });
  function side(dt: number, input: InputFrame, taken: { hit: boolean; dog: boolean }) {
    let hit = taken.hit;
    const { move, cursor } = controls;
    if (Math.hypot(move.x, move.y) > 0.3) face = Math.atan2(move.y, move.x);
    else if (cursor) face = Math.atan2(cursor.y - HULL.y, cursor.x - HULL.x);
    // 솟은 머리를 바로 눌러도 된다
    const h = headAt();
    const spot = onScreen(h.x, h.y);
    for (const p of input.pad?.pressed ?? [])
      if (Math.hypot(p.x - spot.x, p.y - (spot.y - 14)) < 78) {
        face = s.angle;
        hit = true;
      }
    if (hit && s.t >= s.ready) swingAt = now;
    for (const e of stepSide(s, face, hit, taken.dog, rng, dt)) {
      switch (e.type) {
        case 'boil':
          fx.ring('bubble', -4);
          break;
        case 'up':
          upAt = now;
          fx.ring('splash', -2);
          fx.splash(headAt(), 0.9);
          hint('oar');
          break;
        case 'bite':
          jolt(40, 3);
          fx.ring('bite');
          break;
        case 'hit': {
          const n = s.hits;
          jolt(n >= HITS ? 220 : 80, n >= HITS ? 18 : 9);
          hurtAt = now;
          upAt = now;
          fx.ring('heavy', [0, 3, 7][n - 1]!);
          fx.burst(h, '#ffd43b', n >= HITS ? 18 : 10, 200 + n * 40, 7, true);
          fx.burst(h, '#f0d08c', 7, 130, 4);
          fx.word({ x: n >= HITS ? HULL.x : h.x, y: h.y }, L(`hit${n}`), 26 + n * 6, '#ffd43b', 46);
          if (n === 1 && !alone) {
            hint('dog');
            if (s.bite === 'ready') ctx.teach?.('dog', controls.spot('pet'));
          }
          break;
        }
        case 'miss':
          fx.ring('swing', -2);
          fx.word(
            { x: HULL.x + Math.cos(face) * 66, y: HULL.y + Math.sin(face) * 66 },
            L('miss'),
            18,
            '#e7f5ff',
            10,
          );
          break;
        case 'ram':
          jolt(90, 14);
          ramAt = now;
          fx.ring('crack');
          fx.ring('thud');
          fx.burst(HULL, '#a9713f', 9, 190, 4);
          fx.word(HULL, L('ram'), 34, '#ff8787', 40);
          break;
        case 'landed':
          fx.ring('won');
          break;
        case 'sunk':
          sink('side');
          break;
      }
    }
  }

  // ── 한 걸음 ──────────────────────────────────────────

  let kept = { hit: false, dog: false };
  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    controls.only = phase === 'side' && !alone ? ['attack', 'pet'] : ['attack'];
    controls.stickless = phase !== 'drag' && phase !== 'side' && phase !== 'near';
    controls.read(input, { bomb: false, pet: phase === 'side' && !alone, aim: true }, now);
    const c = controls.take();
    kept = { hit: kept.hit || c.attackPressed, dog: kept.dog || (c.pet && !alone) };
    if (now < frozen) return;
    t += dt;
    const taken = kept;
    kept = { hit: false, dog: false };
    const age = t - since;
    const held = (input.pad?.pointers.length ?? 0) > 0 || (input.pad?.keys.has('attack') ?? false);
    beat += dt * 0.001 * Math.PI * 2 * (0.5 + (d.tired / 100) * 2.6);
    switch (phase) {
      case 'fish':
        return fish(dt, held);
      case 'gone':
        return gone();
      case 'launch':
        if (age > 900) enter('drag');
        return;
      case 'drag':
        ctx.teach?.('drag', controls.spot('attack'));
        return drag(dt, input);
      case 'near':
        tilt *= 0.9;
        if (age > 1500) {
          s = startSide(rng, d.cracks);
          fx.clear();
          enter('side');
        }
        return;
      case 'side':
        ctx.teach?.('side');
        side(dt, input, taken);
        if (s.end === 'landed') enter('home');
        return;
      case 'sunk':
        if (falls >= (plan.lives ?? Infinity)) {
          if (age < 1100) return;
          enter('lost');
          setOverPlace({ ground: 'shore', sea: 0.7 });
          return speak('lost', 112, 168, 4000);
        }
        if (age > 1200 || (age > 500 && taken.hit)) retry();
        return;
      case 'lost':
        if (age > 3400 || (age > 1200 && taken.hit)) finish();
        return;
      case 'home':
        return home(age, taken.hit);
      case 'let':
        if (age > 4400 || (age > 1500 && taken.hit)) finish();
    }
  }
  const HOME_AT = 1300;
  function home(age: number, skip: boolean) {
    const q = age - HOME_AT;
    if (homed === 0 && q > 0) {
      homed = 1;
      fx.clear();
      tip = null;
    }
    if (homed === 1 && q > 2300) {
      homed = 2;
      shake = { at: now, k: 7 };
      fx.ring('splash');
      fx.ring('great', 3);
      fx.word({ x: 180, y: 480 }, L(mine('carp')), 38, '#ffd43b', 0);
      speak('pier', 180, 176, 3200);
    }
    if (homed === 2 && q > 5700) {
      homed = 3;
      speak('crowd', 96, 62, 2200);
    }
    if (q > 8200 || (homed >= 2 && q > 4200 && skip)) finish();
  }

  // ── 그리기 ──────────────────────────────────────────

  const fishLook = { k: kind.k, oar: soft > 0 };
  /** 함께 탄 녀석이 있으면 배에 앉힌다 */
  const aboard = (dog: { face: number; hop: number }) =>
    alone ? {} : { dog: { ...dog, ...(mate && { look: mate }) } };

  const sank = () => phase === 'sunk' || phase === 'lost';
  /** 배 옆의 말풍선 자리. 줄을 가리지 않게 넓은 쪽으로 비킨다 */
  function besideBoat() {
    const run = phase === 'launch' ? ease((t - since) / 900) : 1;
    const near = phase === 'near' ? ease((t - since - 500) / 1000) : phase === 'side' ? 1 : 0;
    const x = d.x + (HULL.x - d.x) * near;
    const y = DOCK.y + (BOAT_Y - DOCK.y) * run;
    return { x: x + (x > 180 ? -78 : 78), y: y + (HULL.y - y) * near - 8 };
  }
  function render(g: Ctx, view: StageView) {
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 300);
    const lift = calm ? 0 : 40 * Math.max(0, 1 - (now - kick) / 420);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q - lift);
    const homing = phase === 'home' && t - since > HOME_AT;
    if (homing) harbor(g, view);
    else if (phase === 'side' || phase === 'home' || (sank() && sunkIn === 'side'))
      sideView(g, view);
    else if (phase === 'fish' || phase === 'gone' || phase === 'let') pond(g, view);
    else river(g, view);
    if (homing) fx.over(g);
    g.restore();
    // 노을이 배를 저어 건지러 온다
    if (phase === 'lost') drawNoeulBoat(g, -60 + 150 * ease((t - since) / 700), 226, now);
    if (say && now < say.until)
      drawBubble(g, say.text, say.x ?? besideBoat().x, say.x === null ? besideBoat().y : say.y, {
        x: 0,
        y: 0,
        w: view.width,
        h: view.height,
      });
    if (plan.lives && phase !== 'home') {
      // 몇 번 더 뒤집혀도 되는지
      const left = Math.max(0, plan.lives - falls);
      textAt(
        g,
        `${L('lives')} ${'●'.repeat(left)}${'○'.repeat(plan.lives - left)}`,
        180,
        24,
        16,
        '#3b2a1e',
      );
    }
    if (tip && now < tip.until && !sank()) textAt(g, tip.text, 180, 60, 22, '#3b2a1e');
    if (phase === 'drag' || phase === 'side' || phase === 'near') buttons(g);
  }
  function buttons(g: Ctx) {
    const onSide = phase === 'side';
    controls.draw(g, {
      attack: { on: phase !== 'near', title: L(onSide ? 'oar' : 'pull') },
      ...(onSide &&
        !alone && {
          pet: {
            on: s.bite === 'ready',
            title: mate?.emoji ?? '🐶',
            ...(s.bite === 'rest' && { left: 0.99 }),
          },
        }),
    });
  }
  /** 낚시할 때는 가까이서 본다. 튀어 나가면 물러선다 */
  const closeUp = (g: Ctx, z: number) => {
    g.translate(180, 350);
    g.scale(z, z);
    g.translate(-180, -350);
  };
  function pond(g: Ctx, view: StageView) {
    g.save();
    closeUp(g, ZOOM);
    pondScene(g, view);
    g.restore();
  }
  function pondScene(g: Ctx, view: StageView) {
    drawWater(g, W, view.height, 0, 0, now);
    drawBanks(g, W, view.height, 0);
    const age = t - castAt;
    const deep = Math.min(1, dark / DARK_MS);
    drawDark(g, CAST.x, CAST.y, ease(deep), now);
    const watch = dark > 0 || phase === 'gone';
    const reeling = phase === 'fish' && cast === 'reel' && loose === 0;
    const bend = cast === 'under' ? 0.3 : reeling ? 0.45 + deep * 0.55 : 0.05;
    if (phase === 'gone') {
      const q = (t - since) / 3000;
      if (q < 1)
        drawBeast(
          g,
          180 + Math.sin(q * 3) * 26,
          CAST.y + 10 + q * 470,
          { turn: Math.PI, tired: 0, beat: now / 170, dark: true },
          now,
        );
    }
    const at = { x: DOCK.x, y: DOCK.y + Math.sin(now / 700) * 2 };
    drawBoat(
      g,
      {
        ...at,
        rod: bend,
        back: true,
        tilt: Math.sin(now / 900) * 0.03,
        dog: {
          face: phase === 'gone' && t - since > 1500 ? -1 : 1,
          hop: watch && dark < 260 ? 6 : 0,
          sleep: !watch && cast !== 'leap' && cast !== 'rest',
        },
      },
      now,
    );
    if (phase !== 'fish') return fx.over(g);
    const tip0 = tipOf(bend);
    const nib = cast === 'nibble' ? (age < 560 ? Math.abs(Math.sin(age / 83)) * 0.7 : 0.85) : 0;
    const dip = cast === 'under' ? 1 : cast === 'reel' ? 0.75 : nib;
    const jig = cast === 'reel' && loose === 0 ? Math.sin(now / 45) * 3 : 0;
    if (cast !== 'leap' && cast !== 'rest') {
      const near = cast === 'reel' && !caught ? (reeled / REEL_MS) * 70 : 0;
      const spot = { x: CAST.x + jig, y: CAST.y + near };
      if (cast !== 'under')
        drawLine(
          g,
          { x: at.x + tip0.x, y: at.y + tip0.y },
          { x: spot.x, y: spot.y - 6 },
          reeling ? 0.5 + deep / 2 : 0.1,
        );
      drawFloat(g, spot.x, spot.y, dip, now);
    }
    if (cast === 'leap') {
      const k = Math.min(1, age / 600);
      drawCarp(
        g,
        CAST.x + Math.sin(k * 3) * 26,
        CAST.y + 70 + (DOCK.y - CAST.y - 70) * k - Math.sin(k * Math.PI) * 90,
        46,
        now / 40,
        true,
      );
    }
    fx.over(g);
  }
  /** 고기가 있는 곳: 배보다 앞서 빈 문을 지나간다 */
  function fishAt() {
    const far = d.at + AHEAD;
    let a = { y: 0, gap: 180 };
    for (const r of d.rows) {
      if (r.y > far) {
        const k = Math.max(0, Math.min(1, (far - a.y) / (r.y - a.y)));
        const e = k * k * (3 - 2 * k);
        return {
          x: a.gap + (r.gap - a.gap) * e,
          turn: ((r.gap - a.gap) / 150) * Math.sin(k * Math.PI) * 0.6,
        };
      }
      a = r;
    }
    return { x: 180, turn: 0 };
  }
  function river(g: Ctx, view: StageView) {
    const age = t - since;
    const launching = phase === 'launch';
    const run = launching ? ease(age / 900) : 1;
    const nearing = phase === 'near' ? ease((age - 500) / 1000) : 0;
    g.save();
    if (launching) closeUp(g, ZOOM + (1 - ZOOM) * run);
    if (nearing > 0) {
      // 뱃전으로 다가간다
      const z = 1 + (ZOOM - 1) * nearing;
      const to = { x: d.x + (HULL.x - d.x) * nearing, y: BOAT_Y + (HULL.y - BOAT_Y) * nearing };
      g.translate(to.x, to.y);
      g.scale(z, z);
      g.translate(-d.x, -BOAT_Y);
    }
    const at = launching ? (age / 1000) * 260 * run - 234 * run : d.at;
    drawWater(g, W, view.height, at, (0.35 + (d.v / 255) * 0.65) * run * (1 - nearing), now);
    drawBanks(g, W, view.height, at);
    if (duckAt !== null) {
      const q = d.at - duckAt;
      if (q < 700) drawDucks(g, q - 60, Math.max(0, (q - 170) / 260));
    }
    d.rows.slice(Math.max(0, d.passed - 2), d.passed + 5).forEach((r, i) => {
      const y = rowY(r, launching ? 0 : d.at);
      if (y > -80 && y < view.height + 80 && nearing < 0.6) {
        g.globalAlpha = 1 - nearing / 0.6;
        drawRow(g, r, y, W, Math.max(0, d.passed - 2) + i, now);
        g.globalAlpha = 1;
      }
    });
    if (noeulAt !== null && noeulAt > 0) {
      const y = (d.at - noeulAt) * 0.8 - 40;
      if (y < view.height + 60) {
        drawNoeulBoat(g, 316, y, now);
        if (y > 40 && y < 430)
          drawBubble(g, L(mine('say.master')), 292, y - 40, { x: 0, y: 0, w: W, h: view.height });
      }
    }
    const tired = 1 - d.tired / kind.tired;
    const f = fishAt();
    const drawn = phase === 'lost' ? 1 : phase === 'sunk' ? ease(age / 900) : 0;
    const by = BOAT_Y - AHEAD + (launching ? (1 - run) * 190 : 0) - drawn * 260;
    const fy = by + nearing * 220;
    const fx0 = launching ? 180 : f.x + nearing * 70;
    drawBeast(
      g,
      fx0,
      fy,
      { turn: f.turn * (1 - nearing), tired, beat, k: kind.k, oar: soft > 0 },
      now,
    );
    const x = launching ? 180 : d.x;
    const y = launching ? DOCK.y + (BOAT_Y - DOCK.y) * run : BOAT_Y;
    if (sank()) {
      drawCapsized(g, Math.max(110, Math.min(236, x)), y - 40, now, alone ? null : mate);
      fx.over(g);
      g.restore();
      return;
    }
    const bend = pull || launching ? 1 : 0.35;
    const next = d.rows[d.passed]!;
    const bark = phase === 'drag' && now - barkAt < 520;
    const way = next.gap > d.x ? 1 : -1;
    drawBoat(
      g,
      {
        x,
        y,
        tilt: tilt + (pull ? Math.sin(now / 40) * 0.02 : 0),
        cracks: d.cracks,
        spray: ((pull ? 1 : 0.35) + (raged ? 0.15 : 0)) * run * (1 - nearing),
        rod: bend,
        back: true,
        ...aboard({ face: way, hop: bark ? Math.abs(Math.sin(now / 80)) * 6 : 0 }),
      },
      now,
    );
    if (nearing < 0.5) {
      const tp = tipOf(bend);
      drawLine(g, { x: x + tp.x, y: y + tp.y }, { x: fx0, y: fy + 30 }, pull ? 1 : 0.15);
    }
    if (bark && Math.abs(next.gap - d.x) > 24)
      textAt(g, plan.pet?.sound ?? L('bark'), d.x + way * 46, BOAT_Y - 50, 20, '#3b2a1e');
    fx.over(g);
    g.restore();
  }
  function sideView(g: Ctx, view: StageView) {
    const age = t - since;
    g.save();
    g.translate(HULL.x, HULL.y);
    g.scale(ZOOM, ZOOM);
    g.translate(-HULL.x, -HULL.y);
    drawWater(g, W, view.height, 0, 0, now);
    g.restore();
    drawBanks(g, W, view.height, 0);
    g.save();
    g.translate(HULL.x, HULL.y);
    g.scale(ZOOM, ZOOM);
    g.translate(-HULL.x, -HULL.y);
    const h = headAt();
    if (sank()) {
      drawCapsized(g, HULL.x, HULL.y - 30, now, alone ? null : mate);
      fx.over(g);
      return g.restore();
    }
    const over = phase === 'home';
    // 뒤에 있는 것부터: 고기가 배보다 위면 먼저 그린다
    const beast = () => {
      if (over) {
        g.save();
        g.translate(h.x, h.y);
        g.rotate(0.15);
        drawCarp(g, 0, 6 + Math.sin(now / 300) * 3, 150 * kind.k, 0);
        g.restore();
        return;
      }
      if (now - hurtAt < 420 && s.mode === 'circle')
        return drawHead(
          g,
          h.x,
          h.y,
          {
            up: 1 - ease((now - hurtAt - 160) / 260),
            look: 0,
            hurt: true,
            gape: 0.8,
            bitten: false,
            ...fishLook,
          },
          now,
        );
      if (s.mode === 'circle') drawFin(g, h.x, h.y, s.spin * -Math.sin(s.angle) >= 0 ? 1 : -1, now);
      else if (s.mode === 'boil') drawBoil(g, h.x, h.y, 1 - (s.until - s.t) / 900, now);
      else {
        const ramming = s.mode === 'ram' ? Math.sin(Math.min(1, (now - ramAt) / 420) * Math.PI) : 0;
        drawHead(
          g,
          h.x - Math.cos(s.angle) * 34 * ramming,
          h.y - Math.sin(s.angle) * 34 * ramming,
          {
            up: s.mode === 'ram' ? 1 - ease((now - ramAt - 420) / 260) : ease((now - upAt) / 180),
            look: Math.sign(HULL.x - h.x) * 0.9,
            hurt: false,
            gape: s.mode === 'ram' ? 1 : 0.4 + Math.sin(now / 160) * 0.3,
            bitten: s.bite === 'rest' && s.rest === 2,
            ...fishLook,
            ...(mate && { mate }),
          },
          now,
        );
      }
    };
    const boat = () => {
      const swing = Math.min(1, (now - swingAt) / 170);
      const rock = now - ramAt < 500 ? Math.sin((now - ramAt) / 45) * 0.12 : 0;
      drawBoat(
        g,
        {
          ...HULL,
          tilt: Math.sin(now / 420) * 0.04 + rock,
          cracks: s.cracks,
          oar: { face, swing: over ? 0 : swing < 1 ? Math.max(0.01, swing) : 0 },
          look: Math.cos(face),
          back: Math.sin(face) < -0.6,
          ...(!(s.bite === 'rest' && s.rest === 2 && s.mode === 'up') &&
            aboard({
              face: Math.cos(s.angle) >= 0 ? 1 : -1,
              hop: s.mode === 'boil' || over ? Math.abs(Math.sin(now / 80)) * 6 : 0,
            })),
        },
        now,
      );
    };
    if (!over) {
      // 노가 닿는 쪽
      g.fillStyle = 'rgba(255,246,224,0.2)';
      g.beginPath();
      g.moveTo(HULL.x, HULL.y);
      g.arc(HULL.x, HULL.y, 104, face - 0.87, face + 0.87);
      g.fill();
    }
    if (h.y < HULL.y) {
      beast();
      boat();
    } else {
      boat();
      beast();
    }
    fx.over(g);
    g.restore();
    if (over) {
      g.fillStyle = `rgba(20,24,40,${Math.max(0, (age - 850) / 450)})`;
      g.fillRect(-60, -60, W + 120, view.height + 120);
    }
  }
  function harbor(g: Ctx, view: StageView) {
    const q = t - since - HOME_AT;
    const k = ease(q / 2300);
    const wet = Math.max(0, 1 - Math.max(0, q - 2300) / 700) * (q > 2300 ? 1 : 0);
    drawHarbor(g, W, view.height, Math.min(1, Math.max(0, (q - 500) / 1700)), wet, now);
    const y = 660 + (356 - 660) * k;
    const bob = Math.sin(now / 420) * 3;
    drawBoat(
      g,
      {
        x: 180,
        y: y + bob,
        k: 1.7,
        sunk: kind.sunk,
        spray: 0.12 * (1 - k),
        cracks: 0,
        arms: q > 2300,
      },
      now,
    );
    drawCarp(g, 180, y + bob + 54, kind.len, q > 2300 ? now / 160 : 0);
    if (!alone) drawMate(g, 226, y + bob + 34, now, 0.32, { face: -1, sit: true }, mate);
    if (q < 350) {
      g.fillStyle = `rgba(20,24,40,${1 - q / 350})`;
      g.fillRect(-60, -60, W + 120, view.height + 120);
    }
  }

  setOverPlace({ ground: 'shore', sea: 0.7 });
  if (plan.from === 2) launch();
  if (plan.from === 3) {
    d.cracks = 0;
    enter('side');
  }
  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase,
      cast,
      dark,
      x: d.x,
      at: d.at,
      tired: d.tired,
      cracks: phase === 'side' ? s.cracks : d.cracks,
      gap: d.rows[d.passed]?.gap ?? 180,
      ahead: (d.rows[d.passed]?.y ?? 0) - d.at,
      mode: s.mode,
      hits: s.hits,
      bite: s.bite,
      head: onScreen(headAt().x, headAt().y),
    }),
  };
}
export const mishapMinigame = defineMinigame<MishapPlan, MishapResult>(
  'mishap',
  createMishapScene,
  {
    pad: true,
  },
);
