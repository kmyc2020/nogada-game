/**
 * 숲의 주인 첫 판(M9-96): 같은 대숲을 쫓기며, 맞서며, 쫓으며 세 번 지난다. 저장도 보상도 없다.
 * 규칙은 play.ts(나와 숲)·lord.ts(멧돼지)·leap.ts(대나무). 여기서는 장면을 잇고 그림·소리·멈칫·말을 맡는다.
 */
import { cue, setOverPlace } from '../../audio/cue';
import type { DuelPlan } from '../../core/duel';
import { PUP_FORMS } from '../../core/pups';
import type { CombatConfig, FieldDef } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { drawPup } from '../../gfx/pupArt';
import { drawBubble, drawGround, drawProp, drawWaves } from '../../world/art';
import { findPath, type Point } from '../../world/walk';
import { createDuelScene, type DuelScene } from '../duel';
import { drawAim as drawReach } from '../duel/aim';
import { Controls, type ButtonId, type ButtonLook } from '../duel/controls';
import { disc, emojiAt, textAt } from '../duel/draw';
import { drawFoeBody } from '../duel/foeBody';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { drawRing } from '../field/draw';
import { arenaCorner, placeArena } from '../field/map';
import {
  drawBird,
  drawBoar,
  drawFelled,
  drawGate,
  drawNest,
  drawPole,
  drawPrint,
  drawRider,
  drawRoot,
  drawStump,
  drawTarget,
  leafyAt,
  type RootLook,
} from './art';
import { DEEP_Y, MOUTH_Y, NEST } from './forest';
import { edgeOf, frameAll } from './frame';
import { LEAP } from './leap';
import { isHunting, LORD } from './lord';
import {
  aimed,
  atNest,
  carrying,
  dropping,
  inWhip,
  RUB_SEC,
  startWild,
  step,
  SWORD,
  useOf,
  type Mob,
  type Pal,
  type PlayEvent,
  type PlayInput,
} from './play';

export { drawCard } from './art';

export interface WildPlan {
  seed: string;
  config: CombatConfig;
  field: FieldDef;
  from: 1 | 2 | 3;
  /** 그 장면 하나만 */
  only: boolean;
}
export interface WildResult {
  ms: number;
  /** 한 번에 이어 난 수 */
  best: number;
  bowled: number;
  from: 1 | 2 | 3;
}
interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
  color: string;
  r: number;
  leaf: boolean;
}
interface Word {
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  at: number;
}

const TITLE_MS = 2000;
const FADE_MS = 420;
const TIP_MS = 3800;
const SAY_MS = 2600;
const RING_MS = 420;
const GATE_SEC = 6.4;
const END_SEC = { 1: 3, 2: 1, 3: 0.9 } as const;
const HP = 100;
const RICE = { emoji: '🍙', heal: 30 };
/** 숲에서 가볍게 18이 들어가게: 칼 6의 세 배 */
const EDGE = 3;
/** 결전을 시작할 때의 체력은 적어도 이만큼 */
const REST = 0.42;
/** 결전 자리의 굵은 대나무(싸움터 좌표) */
const POST = { x: 180, y: 200, near: 36, ms: 1200 } as const;
/** 지도 밖까지 구워 두는 땅 */
const BAKE = { x: -40, y: -40, w: 1040, h: 1740 } as const;

/** 숲 위에 뜨는 밝은 글: 테두리를 어둡게 해야 읽힌다 */
function shout(g: Ctx, str: string, x: number, y: number, size: number, color: string) {
  g.font = `900 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(4, size / 5);
  g.strokeStyle = 'rgba(38,28,14,0.88)';
  g.strokeText(str, x, y);
  g.fillStyle = color;
  g.fillText(str, x, y);
}

export function createWildScene(plan: WildPlan, ctx: SceneContext<WildResult>): Scene<WildResult> {
  const calm = isCalm();
  const map = plan.field;
  const label = (key: string) => ctx.labels[key] ?? key;
  let now = 0;
  let act = plan.from;
  let w = startWild(map, act);
  /** 장면이 바뀌어도 같은 것을 쓴다: 누르고 있던 스틱이 끊기지 않게 */
  const controls = new Controls();
  let openedAt = 0;
  let part: 'wild' | 'gate' = 'wild';
  let gateAt = 0;
  let duel: {
    scene: DuelScene;
    origin: Point;
    from: Point;
    at: number;
    post: number | null;
  } | null = null;
  let closing: number | null = null;
  const sum: WildResult = { ms: 0, best: 0, bowled: 0, from: plan.from };
  let done = false;

  // 그림에만 쓰는 것
  let view: StageView = { width: 360, height: 640 };
  let stopUntil = 0;
  let shake = { at: -1e9, k: 0 };
  let specks: Speck[] = [];
  let words: Word[] = [];
  let rings: { x: number; y: number; at: number; big: number }[] = [];
  let birds: { x: number; y: number; at: number }[] = [];
  let said: { who: 'root' | 'boar'; text: string; until: number } | null = null;
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();
  const cam = { x: 480, y: 1350, z: 1 };
  /** 넘어간 대나무와 발자국: 땅 그림에 구워 넣고, 다시 구울 때를 위해 적어 둔다 */
  let felled = new Map<number, number>();
  let prints: { x: number; y: number; dir: number; wet: boolean }[] = [];
  let ground: { canvas: HTMLCanvasElement; g: Ctx; k: number } | null = null;
  const stumps = new Map<number, { at: number; dir: number }>();
  let flipAt = -1e9;
  let screamAt = -1e9;
  let gotRoots = 0;

  function open(next: 1 | 2 | 3) {
    act = next;
    w = startWild(map, act);
    controls.take();
    Object.assign(controls, { roaming: true, strides: true, strip: false, mates: [] });
    controls.only = act === 3 ? ['eat', 'dash', 'run'] : null;
    openedAt = now;
    part = 'wild';
    duel = null;
    closing = null;
    specks = [];
    words = [];
    rings = [];
    birds = [];
    said = null;
    tip = null;
    felled = new Map();
    prints = [];
    ground = null;
    stumps.clear();
    gotRoots = 0;
    Object.assign(cam, { x: w.me.x, y: w.me.y, z: 1 });
    cue(act === 3 ? 'great' : 'good');
  }
  function leave() {
    sum.best = Math.max(sum.best, w.best);
    sum.bowled += w.bowled;
    if (act === 3) {
      part = 'gate';
      gateAt = now;
      cue('won');
    } else if (plan.only) finish();
    else open((act + 1) as 2 | 3);
  }
  function finish() {
    if (done) return;
    done = true;
    ctx.finish(result());
  }
  const result = (): WildResult => ({
    ...sum,
    ms: Math.round(now),
    best: Math.max(sum.best, w.best),
  });

  // ── 손맛 ───────────────────────────────────────────

  const jolt = (k: number) => {
    if (now - shake.at > 160 || k >= shake.k) shake = { at: now, k };
  };
  const stop = (ms: number) => (stopUntil = Math.max(stopUntil, now + ms));
  const word = (p: Point, text: string, size: number, color: string, up = 40) =>
    words.push({ x: p.x, y: p.y - up, text, size, color, at: now });
  function burst(p: Point, color: string, n: number, speed: number, r: number, leaf = false) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + i;
      const v = speed * (0.6 + ((i * 37) % 10) / 16);
      specks.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.7 - (leaf ? 60 : 30),
        at: now,
        color,
        r,
        leaf,
      });
    }
  }
  const hint = (key: string, ms = TIP_MS) => {
    if (told.has(key)) return;
    told.add(key);
    tip = { text: label(`tip.${key}`), until: now + ms };
  };
  const say = (who: 'root' | 'boar', key: string, ms = SAY_MS) => {
    said = { who, text: label(key), until: now + ms };
  };
  const away = () => (w.lord ? Math.hypot(w.lord.x - w.me.x, w.lord.y - w.me.y) : 1e9);

  function see(e: PlayEvent) {
    const { me, lord } = w;
    switch (e.type) {
      case 'hug':
        cue('grab');
        break;
      case 'bend':
        cue('knock', (w.creak - 1) * 3);
        break;
      case 'leap':
        cue('swing', (e.chain - 1) * 2);
        jolt(5);
        burst(w.poles[w.move.mode === 'air' ? w.move.pole : 0]!, '#7fae50', 6, 130, 5, true);
        if (e.chain > 1) word(e.at, `${e.chain}`, 26 + Math.min(16, e.chain * 3), '#ffe066', 60);
        break;
      case 'land':
        stop(30);
        jolt(4);
        cue(e.caught ? 'grab' : 'thud', e.caught ? 5 : 0);
        rings.push({ ...e.at, at: now, big: e.caught ? 26 : 38 });
        burst(e.at, e.caught ? '#9ccc65' : '#d6c08a', 8, 90, 4, e.caught);
        break;
      case 'step': {
        const d = w.move.mode === 'ride' ? 0 : away();
        if (d < 520) {
          jolt(d < 260 ? 3 : d < 400 ? 2 : 1);
          cue('heavy', -16);
        }
        break;
      }
      case 'huh':
        word(lord!, '?', 34, '#fff3bf', 74);
        cue('nibble', -5);
        break;
      case 'scrape':
        word(lord!, '!', 40, '#ff6b5e', 74);
        cue('roar', 2);
        break;
      case 'lost':
        word(lord!, '…', 32, '#ffffff', 74);
        break;
      case 'crash': {
        stop(100);
        jolt(14);
        cue('crack');
        cue('thud');
        if (e.pole !== null) stumps.set(e.pole, { at: now, dir: lord!.dir });
        burst(e.pole === null ? lord! : w.poles[e.pole]!, '#9ccc65', 12, 200, 6, true);
        word(lord!, label('crash'), 24, '#ffe066', 70);
        break;
      }
      case 'gore':
        stop(70);
        jolt(12);
        cue('hurt');
        word(me, label('gore'), 26, '#ff8787', 44);
        word(lord!, label('huff'), 22, '#ffffff', 78);
        burst(me, '#ffffff', 9, 170, 4);
        break;
      case 'whip':
        cue('swing', 5);
        cue(e.hit ? 'crack' : 'dash');
        jolt(6);
        rings.push({
          x: e.at.x + Math.cos(e.aim) * 80,
          y: e.at.y + Math.sin(e.aim) * 80,
          at: now,
          big: 44,
        });
        burst(e.at, '#7fae50', 10, 220, 6, true);
        break;
      case 'flip':
        stop(180);
        jolt(16);
        cue('heavy', 4);
        flipAt = now;
        word(e.at, label('whack'), 34, '#ffd43b', 84);
        burst(e.at, '#fff3bf', 14, 260, 5);
        break;
      case 'stomp':
        stop(40);
        jolt(8);
        cue('thud', -4);
        word(e.at, label('stomp'), 22, '#ffe066');
        break;
      case 'stone':
        cue('knock', -4);
        rings.push({ ...e.at, at: now, big: 60 });
        break;
      case 'hit':
        stop(e.by > 60 ? 70 : 35);
        jolt(e.by > 60 ? 9 : 5);
        cue(e.by > 40 ? 'heavy' : 'hit');
        if (e.by > 1) word(e.at, `${e.by}`, e.by > 60 ? 30 : 22, '#ffffff', 60 + ((now * 7) % 20));
        else word(e.at, label('tink'), 18, '#dee2e6', 60);
        burst(e.at, '#ffe8cc', 6, 150, 4);
        break;
      case 'swing':
        cue('swing');
        break;
      case 'bowl':
        stop(20);
        jolt(3);
        cue('hit', Math.min(14, e.n));
        burst(e.at, '#ffe066', 5, 150, 4);
        break;
      case 'pluck':
        cue('dig');
        jolt(2);
        burst(me, '#8a6237', 4, 80, 3.5);
        break;
      case 'scream':
        screamAt = now;
        setOverPlace({ ground: 'under', sea: 0 });
        cue('roar', 12);
        jolt(6);
        break;
      case 'drop':
        cue('no');
        break;
      case 'cross':
        for (let i = 0; i < 11; i++)
          birds.push({
            x: me.x - 90 + ((i * 53) % 230),
            y: me.y - 300 - ((i * 31) % 60),
            at: now + i * 45,
          });
        cue('dash', 7);
        jolt(1);
        break;
      case 'hat':
        cue('dash', -6);
        break;
      case 'nohome':
        word(lord!, label('limp'), 20, '#d0ebff', 80);
        hint('nest', 5000);
        break;
      case 'notice':
        cue('roar');
        jolt(5);
        break;
      case 'freeze':
        setOverPlace({ ground: 'under', sea: 0 });
        cue('bubble', -8);
        break;
      case 'bolt':
        setOverPlace(null);
        cue('dash', 6);
        word(lord!, label('eek'), 28, '#d0ebff', 78);
        hint('block');
        break;
      case 'blocked':
        stop(60);
        jolt(9);
        cue('block');
        rings.push({ x: me.x, y: me.y, at: now, big: 54 });
        burst(lord!, '#d6c08a', 12, 180, 6);
        word(lord!, `${lord!.blocked}`, 38, '#ffe066', 78);
        break;
      case 'belly':
        flipAt = now;
        cue('thud');
        jolt(8);
        hint('belly', 6000);
        break;
      case 'mount':
        cue('great');
        hint('ride');
        break;
      case 'root':
        gotRoots += 1;
        cue('roar', 12 + gotRoots * 2);
        say('root', `root.${gotRoots}`);
        burst(e.at, '#8a6237', 7, 130, 4);
        break;
      case 'saved':
        cue('good');
        break;
      case 'gate':
        cue('great');
        break;
      default:
    }
  }

  // ── 한 걸음 ─────────────────────────────────────────

  /** 마우스가 가리키는 쪽 */
  function aimDir(): number | null {
    const at = controls.cursor;
    if (!at) return null;
    const x = cam.x + (at.x - view.width / 2) / cam.z;
    const y = cam.y + (at.y - view.height / 2) / cam.z;
    return Math.atan2(y - w.me.y, x - w.me.x);
  }
  function roam(dt: number, input: InputFrame) {
    controls.strides = w.move.mode !== 'hug' && w.move.mode !== 'ride';
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    if (now < stopUntil) return;
    const k = controls.take();
    const run: PlayInput = {
      mx: k.moveX,
      my: k.moveY,
      keys: !controls.touch,
      run: controls.running,
      use: controls.useHeld,
      tapUse: k.eat === true,
      roll: k.dash,
      attack: k.attackPressed,
      held: k.attackHeld,
      stone: k.throw,
      aim: aimDir(),
    };
    step(w, run, dt / 1000);
    for (const e of w.events) see(e);
    if (screamAt > 0 && now - screamAt > 950 && w.act === 1 && told.has('scream') === false) {
      told.add('scream');
      setOverPlace(null);
      cue('thud', -8);
      jolt(6);
    }
    trail();
    talk();
    if (atNest(w)) return startDuel();
    if (w.end !== null && w.end > END_SEC[act] && closing === null) closing = now;
    if (closing !== null && now - closing > FADE_MS) leave();
  }

  /** 멧돼지가 지나간 자리: 발자국과 쓰러진 대나무 */
  function trail() {
    const l = w.lord;
    if (!l) return;
    const last = prints.at(-1);
    if (l.moving && (!last || Math.hypot(last.x - l.x, last.y - l.y) > 24)) {
      const p = { x: l.x, y: l.y, dir: l.dir, wet: l.mode === 'limp' };
      prints.push(p);
      if (ground) drawPrint(ground.g, p.x, p.y, p.dir, p.wet);
    }
    if (!l.moving) return;
    for (const [i, p] of map.props.entries()) {
      if (p.kind !== 'bamboo' || felled.has(i) || Math.hypot(p.x - l.x, p.y - l.y) > 26) continue;
      const dir = l.dir + (((i * 13) % 10) / 10 - 0.5) * 0.9;
      felled.set(i, dir);
      if (ground) drawFelled(ground.g, p.x, p.y, dir);
      burst(p, '#7fae50', 4, 110, 5, true);
      if (away() < 420) cue('snap', -4 + (i % 5));
    }
  }

  /** 때가 되면 한 번씩만 하는 말과 안내 */
  function talk() {
    const { me, lord: l } = w;
    const since = now - openedAt;
    if (act === 1) {
      if (since > 400) hint('goal', 3000);
      if (since > 3500 && w.leaps === 0 && useOf(w) === 'pull') hint('pull', 6000);
      if (w.move.mode === 'hug' && w.leaps === 0) hint('back', 5000);
      if (l && away() < 330 && !isHunting(l)) hint('still', 4500);
      const root = carrying(w);
      if (root && l && since > 0 && now - screamAt > 1600) {
        if (away() < 190 && once('shut')) say('root', 'root.shut');
        else if (away() < 430 && once('wide')) say('root', 'root.wide');
        hint('flee', 3500);
      }
      if (!root && me.y > MOUTH_Y && told.has('scream')) hint('again');
      if (w.end !== null && w.end > 0.9 && once('tongue')) {
        say('root', 'root.bye', 2400);
        cue('nibble', 8);
        cue('roar', -4);
      }
    } else if (act === 2) {
      if (since > 700) hint('stone', 5200);
      if (since > 6500 && l && !isHunting(l) && w.move.mode === 'walk') hint('whip', 6000);
      if (w.move.mode === 'hug' && w.creak > 0) hint('snap', 5000);
      if (l?.mode === 'flip') hint('beat', 2600);
    } else {
      if (since > 700) hint('back2', 2600);
      if (w.move.mode === 'ride' && me.y > MOUTH_Y) hint('home');
    }
    if (tip && w.leaps > 0 && tip.text === label('tip.back')) tip = null;
  }
  const once = (key: string) => !told.has(key) && !!told.add(key);

  // ── 결전 ───────────────────────────────────────────

  function startDuel() {
    const { me } = w;
    const l = w.lord!;
    const origin = placeArena(map, me, l);
    const duelPlan: DuelPlan = {
      config: plan.config,
      seed: `${plan.seed}:${Math.round(now)}`,
      enemyId: 'foe.boar',
      weaponId: 'style.sword',
      gearId: '',
      foe: { hp: 1, damage: 1 },
      kit: {
        hp: HP,
        maxHp: HP,
        attackMul: EDGE,
        bombs: 0,
        foods: [RICE, RICE],
        x: me.x - origin.x,
        y: me.y - 12 - origin.y,
        pack: {
          mates: [{ def: PUP_FORMS.friend, hp: PUP_FORMS.friend.maxHp, down: false }],
          sweep: false,
          retreat: false,
        },
      },
    };
    controls.take();
    Object.assign(controls, { roaming: false, strides: false });
    if (tip && tip.text !== label('tip.lost')) tip = null;
    const scene = createDuelScene(
      duelPlan,
      {
        labels: ctx.labels,
        finish: () => {
          if (scene.state.outcome === 'won') closing ??= now;
          else {
            tip = { text: label('tip.lost'), until: now + TIP_MS };
            startDuel();
          }
        },
      },
      { autoStart: true, controls, overMs: 1100, mates: { fresh: null } },
    );
    const s = scene.state;
    s.foe.x = l.x - origin.x;
    s.foe.y = l.y - 14 - origin.y;
    // 둥지에서 숨을 고른 만큼 돌아온다: 마지막 판이 몇 대에 끝나지 않게
    s.foe.hp = Math.min(s.foe.hp, Math.round(Math.max(l.hp, LORD.max * REST)));
    s.foe.until = 900;
    s.me.safeUntil = 700;
    duel = {
      scene,
      origin,
      from: { x: (me.x + l.x) / 2, y: (me.y + l.y) / 2 },
      at: now,
      post: null,
    };
    cue('roar', -3);
    jolt(8);
  }

  function fight(dt: number, input: InputFrame) {
    const d = duel!;
    if (closing !== null) {
      d.scene.idle(now);
      if (now - closing > FADE_MS) leave();
      return;
    }
    if (now - d.at < RING_MS) {
      controls.read(input, { bomb: false, pet: false }, now);
      controls.take();
      return;
    }
    d.scene.update(dt, input, now);
    if (duel !== d || d.post !== null) return;
    const { foe, t } = d.scene.state;
    // 돌진하다 굵은 대나무를 들이받으면 멎는다
    if (foe.phase !== 'act' || Math.hypot(foe.x - POST.x, foe.y - POST.y) > POST.near) return;
    d.post = now;
    foe.phase = 'stunned';
    foe.until = t + POST.ms;
    stop(100);
    jolt(14);
    cue('crack');
    word({ x: d.origin.x + POST.x, y: d.origin.y + POST.y }, label('crash'), 26, '#ffe066', 60);
  }

  function update(dt: number, input: InputFrame, at: number) {
    now = at;
    controls.place(view.width, view.height);
    if (part === 'gate') {
      const t = (now - gateAt) / 1000;
      if (Math.floor(t / 0.32) !== Math.floor((t - dt / 1000) / 0.32) && t < 5) cue('heavy', -16);
      const tapped = (input.pad?.pressed.length ?? 0) + (input.pad?.keyPressed.length ?? 0) > 0;
      if (t > GATE_SEC || (t > 3 && tapped)) finish();
      return;
    }
    if (duel) fight(dt, input);
    else roam(dt, input);
  }

  // ── 그리기 ──────────────────────────────────────────

  /** 땅 전체를 한 번 구워 두고 옮겨 붙인다. 발자국과 쓰러진 대나무도 여기에 */
  function bake(k: number) {
    if (ground?.k === k) return ground;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(BAKE.w * k);
    canvas.height = Math.ceil(BAKE.h * k);
    const c = canvas.getContext('2d')!;
    c.setTransform(k, 0, 0, k, -BAKE.x * k, -BAKE.y * k);
    drawGround(c, map, 'season.autumn', BAKE);
    if (act !== 3) drawNest(c, NEST.x, NEST.y);
    for (const p of prints) drawPrint(c, p.x, p.y, p.dir, p.wet);
    for (const [i, dir] of felled) drawFelled(c, map.props[i]!.x, map.props[i]!.y, dir);
    ground = { canvas, g: c, k };
    return ground;
  }

  /** 맞서는 중인가. 켜지는 거리와 꺼지는 거리를 달리해 화면이 출렁이지 않게 한다 */
  let facing = false;
  function isFacing() {
    const l = w.lord;
    const shown = l && !['freeze', 'meet', 'belly'].includes(l.mode) && w.move.mode !== 'ride';
    // 첫 장면은 소리로 듣고 피하는 판이라 가까이 왔을 때만
    const [on, off] = act === 1 ? [420, 520] : [640, 760];
    facing = !!shown && w.end === null && away() < (facing ? off : on);
    return facing;
  }

  /** 볼 곳과 당기는 정도 */
  function look() {
    const { me, move, lord: l } = w;
    const narrow = view.width < 520;
    if (duel) {
      const at = arenaCorner(duel.origin, view);
      return {
        x: at.x + view.width / 2,
        y: at.y + view.height / 2,
        z: 1,
        speed: 0.14,
        free: true,
      };
    }
    if (w.end !== null && act === 1)
      return { x: 480 + (me.x - 480) * 0.55, y: 1080, z: 1, speed: 0.05 };
    if (l?.mode === 'freeze') {
      const t = w.pals[0]!;
      return { x: l.x * 0.6 + t.x * 0.4, y: l.y * 0.6 + t.y * 0.4 - 10, z: 1.45, speed: 0.09 };
    }
    if (l?.mode === 'meet')
      return { x: (l.x + me.x) / 2, y: (l.y + me.y) / 2 + 20, z: 0.86, speed: 0.07 };
    // 둘째 장면부터는 날고 당기는 동안에도 멧돼지가 화면에서 사라지지 않는다
    if (isFacing() && act !== 1) {
      const to = move.mode === 'air' ? dropping(w)!.to : null;
      return { ...frameAll(me, to ? [l!, to] : [l!], view), speed: 0.1 };
    }
    // 아래로 날 때는 나를 덜 밀어 올린다: 위에는 안내 글, 아래에는 단추가 있다
    const mid = (to: Point) => (to.y > me.y ? 0.38 : 0.55);
    const at = aimed(w);
    if (at) {
      const pull = Math.max(0, at.pull);
      return {
        x: me.x + (at.to.x - me.x) * 0.5,
        y: me.y + (at.to.y - me.y) * mid(at.to) + 30,
        z: 1 - pull * (narrow ? 0.3 : 0.16),
        speed: 0.09,
      };
    }
    if (move.mode === 'air') {
      const to = dropping(w)!.to;
      return {
        x: me.x + (to.x - me.x) * 0.55,
        y: me.y + (to.y - me.y) * mid(to) + 30,
        z: cam.z,
        speed: 0.12,
      };
    }
    if (move.mode === 'ride')
      return {
        x: me.x + Math.cos(me.dir) * 50,
        y: me.y + Math.sin(me.dir) * 90,
        z: 0.9,
        speed: 0.08,
      };
    if (facing) return { ...frameAll(me, [l!], view), speed: 0.09 };
    // 멧돼지가 가까우면 그쪽을 조금 더 보여 준다
    const lean = l && away() < 420 && l.mode !== 'belly' ? 0.2 : 0;
    return {
      x: me.x + ((l?.x ?? 0) - me.x) * lean,
      y: me.y + ((l?.y ?? 0) - me.y) * lean + 46,
      z: move.mode === 'hug' ? cam.z + (0.92 - cam.z) * 0.1 : lean ? 0.92 : 1,
      speed: 0.09,
    };
  }
  function frame() {
    const to = look();
    cam.x += (to.x - cam.x) * to.speed;
    cam.y += (to.y - cam.y) * to.speed;
    cam.z += (to.z - cam.z) * to.speed;
    const [hw, hh] = [view.width / 2 / cam.z, view.height / 2 / cam.z];
    if (!to.free) {
      cam.x = map.width < hw * 2 ? map.width / 2 : Math.min(map.width - hw, Math.max(hw, cam.x));
      cam.y = Math.min(map.height + 130 - hh, Math.max(hh - 20, cam.y));
    }
  }

  function leanOf(id: number): Point {
    const m = w.move;
    if (m.mode === 'hug' && m.pole === id && !m.wait) {
      const p = w.poles[id]!;
      return { x: w.me.x - p.x, y: w.me.y - p.y };
    }
    const s = w.sway.filter((o) => o.pole === id).at(-1);
    if (!s) {
      const l = w.lord;
      const near =
        l &&
        l.mode === 'busy' &&
        l.stop === 2 &&
        l.stay > 0 &&
        Math.hypot(l.x - w.poles[id]!.x, l.y - w.poles[id]!.y) < 210;
      return near ? { x: Math.sin(now / 90) * 16, y: 0 } : { x: 0, y: 0 };
    }
    const t = w.t - s.at;
    const k = -Math.cos(t * 17) * Math.exp(-t * 3) * 78 * s.k;
    return { x: Math.cos(s.aim) * k, y: Math.sin(s.aim) * k * 0.8 };
  }

  /** 지금 땅에서 뜬 높이 */
  function heightOf(): number {
    const m = w.move;
    if (m.mode === 'air') return Math.sin(Math.min(1, m.t / m.sec) * Math.PI) * m.high;
    if (m.mode === 'knock') return Math.sin(Math.min(1, m.t / 0.42) * Math.PI) * 34;
    if (m.mode === 'hop') return Math.sin(Math.min(1, m.t / 0.2) * Math.PI) * 12;
    if (m.mode === 'hug' && m.wait) return 34;
    return 0;
  }

  function drawMe(g: Ctx) {
    const { aim } = w;
    if (aim !== null && act !== 3 && !duel && w.move.mode === 'walk' && !carrying(w))
      drawReach(g, w.me, aim, SWORD.reach, SWORD.arc);
    const { me, move: m } = w;
    if (m.mode === 'ride') {
      drawRider(g, me.x, me.y, now, gotRoots, 1, me.dir, me.moving);
      return;
    }
    const high = heightOf();
    shadow(g, me.x, me.y + 1, 11 * (1 - Math.min(0.5, high / 200)));
    if (m.mode === 'air') {
      // 바람 줄 셋
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = 3;
      g.lineCap = 'round';
      const a = Math.atan2(m.to.y - m.from.y, m.to.x - m.from.x);
      for (const s of [-1, 0, 1]) {
        const [bx, by] = [me.x - Math.sin(a) * s * 11, me.y - 16 - high + Math.cos(a) * s * 11];
        g.beginPath();
        g.moveTo(bx - Math.cos(a) * 20, by - Math.sin(a) * 20);
        g.lineTo(bx - Math.cos(a) * (44 + (s ? 0 : 18)), by - Math.sin(a) * (44 + (s ? 0 : 18)));
        g.stroke();
      }
    }
    const fast = me.running ? 55 : 75;
    const root = carrying(w);
    const behind = Math.sin(me.dir) > -0.2;
    const back = { x: me.x - (Math.cos(me.dir) < 0 ? -1 : 1) * 9, y: me.y - 12 - high };
    const load = () => {
      if (root) drawRoot(g, back.x, back.y, now, rootLook());
      if (act === 1 && (m.mode === 'air' || m.mode === 'hug'))
        drawPup(g, 'pup', back.x, back.y + 4, now, {
          face: Math.cos(me.dir) || 1,
          bare: true,
          k: 0.2,
        });
    };
    if (behind) load();
    g.save();
    g.translate(me.x, me.y - 14 - high);
    if (m.mode === 'air')
      g.rotate((Math.cos(m.aim) < 0 ? -1 : 1) * 0.5 * Math.cos((m.t / m.sec) * Math.PI));
    else if (m.mode === 'knock') g.rotate((m.t / 0.42) * Math.PI * 2);
    else if (m.mode === 'roll') g.rotate((m.t / 0.19) * Math.PI * 2);
    else if (m.mode === 'dizzy') g.rotate(m.t < 0.55 ? Math.PI / 2 : 0);
    else if (m.mode === 'hug' && !m.wait) g.rotate(-Math.cos(m.aim) * 0.35);
    const capless = w.hat !== null && w.t - w.hat < 1.2;
    drawFigure(g, capless ? { ...HERO, hat: 'none' } : HERO, {
      step:
        m.mode === 'hug' && !m.wait
          ? Math.sin(now / 45) * 0.5
          : me.moving
            ? Math.sin(now / fast)
            : 0,
      look: Math.cos(me.dir),
      back: Math.sin(me.dir) < -0.75 && m.mode !== 'hug',
    });
    g.restore();
    if (capless) {
      // 모자가 콧김에 날아갔다 제자리로
      const q = (w.t - w.hat!) / 1.2;
      const far = Math.sin(q * Math.PI) * 42;
      g.save();
      g.translate(me.x + far, me.y - 33 - far * 0.7);
      g.rotate(q * Math.PI * 2);
      g.fillStyle = '#e0b04b';
      g.beginPath();
      g.ellipse(0, 0, 14, 4.5, 0, 0, Math.PI * 2);
      g.arc(0, -1, 7, Math.PI, 0);
      g.fill();
      g.restore();
    }
    if (!behind) load();
    if (m.mode === 'dizzy')
      for (let i = 0; i < 3; i++) {
        const a = now / 160 + (i * Math.PI * 2) / 3;
        textAt(g, '★', me.x + Math.cos(a) * 16, me.y - 38 + Math.sin(a) * 5, 14, '#f5b301');
      }
    drawSwing(g);
  }
  function drawSwing(g: Ctx) {
    const { me, swing } = w;
    const age = swing ? (w.t - swing.at) / 0.2 : 1;
    if (swing && age < 1) {
      const r = swing.heavy ? 54 : 42;
      const half = swing.heavy ? Math.PI : (65 * Math.PI) / 180;
      g.globalAlpha = 1 - age * age;
      g.strokeStyle = '#ffffff';
      g.lineWidth = swing.heavy ? 13 : 9;
      g.lineCap = 'round';
      g.beginPath();
      const from = swing.dir - half;
      g.arc(me.x, me.y - 14, r, from, from + half * 2 * Math.min(1, age * 2.4));
      g.stroke();
      g.globalAlpha = 1;
    }
    const charge = w.charge === null ? 0 : Math.min(1, (w.t - w.charge) / 0.55);
    if (charge < 0.3) return;
    g.strokeStyle = charge >= 1 ? '#f59f00' : 'rgba(255,255,255,0.9)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(me.x, me.y - 16, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    g.stroke();
  }

  const rootLook = (): RootLook => {
    if (now - screamAt < 900) return 'yell';
    if (w.end !== null) return 'tongue';
    const d = away();
    return d < 180 ? 'shut' : d < 420 ? 'wide' : 'hum';
  };

  function drawPal(g: Ctx, p: Pal) {
    const up = w.move.mode === 'air' || w.move.mode === 'hug';
    if (p.kind === 'pup' && up) return;
    const quake = p.scared && p.kind === 'pup' ? Math.sin(now / 28) * 1.3 : 0;
    if (p.kind === 'pup' || p.kind === 'friend')
      drawPup(g, p.kind, p.x + quake, p.y, now, {
        face: p.face,
        moving: p.moving,
        sit: !p.moving && !p.scared,
      });
    else if (p.kind === 'tiger') {
      drawPet(g, '🐯', p.x, p.y - 22, now, {
        face: p.face,
        moving: p.moving,
        size: 44,
        glow: '#8fd3ff',
        rank: 3,
        form: 2,
      });
      if (w.lord?.mode === 'freeze') textAt(g, '…', p.x, p.y - 64, 30, '#3b5b7a');
    } else
      drawPet(g, '🐖', p.x, p.y - 15, now, {
        face: p.face,
        moving: p.moving,
        size: 34,
        glow: '#ffa94d',
        rank: 2,
      });
  }

  function drawMob(g: Ctx, b: Mob) {
    g.save();
    if (b.mode === 'bowl') {
      const lift = Math.sin(Math.min(1, b.bowl!.age / 500) * Math.PI) * 26;
      shadow(g, b.x, b.y, 9);
      g.translate(b.x, b.y - 12 - lift);
      g.rotate(b.bowl!.turned);
    } else {
      shadow(g, b.x, b.y, 11);
      g.translate(b.x, b.y - (b.moving ? Math.abs(Math.sin(now / 70 + b.id)) * 5 : 0));
      if (b.mode === 'flat') g.scale(1.35, 0.35);
      g.translate(0, -11);
    }
    if (b.kind === '🦝') drawFoeBody(g, '🦝', 13, b.face < 0 ? Math.PI - 0.4 : 0.4);
    else {
      if (b.face > 0) g.scale(-1, 1);
      emojiAt(g, b.kind, 0, 0, 27);
    }
    g.restore();
    if (b.mode === 'flat') textAt(g, '★', b.x + Math.sin(now / 130) * 10, b.y - 18, 12, '#f5b301');
    else if (b.mode === 'run') textAt(g, '💦', b.x - b.face * 14, b.y - 24, 13, '#4dabf7', false);
  }

  function drawLord(g: Ctx) {
    const l = w.lord;
    if (!l || w.move.mode === 'ride') return;
    const lying = l.mode === 'flip' || l.mode === 'belly';
    const over = lying ? Math.min(1, (now - flipAt) / 480) : 0;
    const resting = l.mode === 'busy' && l.stay > 0;
    const kind = resting ? (['eat', 'mud', 'rub', 'nap'] as const)[l.stop]! : null;
    const y = l.y + (kind === 'nap' ? 5 : 0);
    if (kind === 'mud') {
      g.fillStyle = 'rgba(94,70,44,0.75)';
      g.beginPath();
      g.ellipse(l.x, l.y + 2, 50, 20, 0, 0, Math.PI * 2);
      g.fill();
    }
    const rubbing = w.move.mode === 'rub' ? w.move.t : 0;
    drawBoar(g, l.x + (kind === 'rub' ? Math.sin(now / 90) * 7 : 0), y, now, {
      dir: kind === 'mud' ? now / 500 : l.dir,
      moving: l.moving,
      scrape: l.mode === 'scrape' || l.mode === 'freeze',
      shock: l.mode === 'freeze',
      over: kind === 'mud' ? (Math.floor(now / 1400) % 2 ? 1 : 0) : over,
      kick: lying || kind === 'mud' ? (l.mode === 'belly' ? (rubbing ? 1.6 : 0.25) : 1) : 0,
    });
    const top = l.y - 66;
    if (kind === 'nap' || l.mode === 'home')
      for (let i = 0; i < 3; i++) {
        const q = (now / 1800 + i / 3) % 1;
        g.globalAlpha = 1 - q;
        textAt(
          g,
          l.mode === 'home' ? '💧' : 'Z',
          l.x + 20 + q * 18,
          top + 22 - q * 30,
          13 + q * 9,
          '#fff',
        );
        g.globalAlpha = 1;
      }
    if (l.mode === 'huh') shout(g, '?', l.x, top - 2, 30, '#fff3bf');
    if (['scrape', 'pant', 'stalk', 'guard', 'rush', 'charge'].includes(l.mode))
      emojiAt(g, '💢', l.x + 26, top + 8, 19);
    if (['scrape', 'pant'].includes(l.mode) || (w.end !== null && act === 1)) {
      // 콧김 셋
      const q = (now % 270) / 270;
      for (const s of [-1, 1])
        disc(
          g,
          l.x + Math.cos(l.dir) * (34 + q * 26) - Math.sin(l.dir) * 8 * s,
          l.y - 20 + Math.sin(l.dir) * (22 + q * 26) + Math.cos(l.dir) * 8 * s,
          4 + q * 7,
          `rgba(255,255,255,${(0.8 * (1 - q)).toFixed(2)})`,
        );
    }
    if (l.mode === 'dazed' || (l.mode === 'flip' && over >= 1))
      for (let i = 0; i < 4; i++) {
        const a = now / 170 + (i * Math.PI) / 2;
        textAt(g, '★', l.x + Math.cos(a) * 30, top + 6 + Math.sin(a) * 8, 17, '#f5b301');
      }
    if (['bolt', 'skid', 'yield'].includes(l.mode)) {
      emojiAt(g, '💦', l.x - Math.cos(l.dir) * 34, top + 12, 21);
      if (l.mode === 'yield') shout(g, '…!', l.x, top - 6, 24, '#d0ebff');
    }
    if (l.mode === 'belly' && !w.rubbed) {
      const q = rubbing / RUB_SEC;
      if (q > 0) {
        g.strokeStyle = '#ffd43b';
        g.lineWidth = 6;
        g.beginPath();
        g.arc(l.x, l.y - 22, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * q);
        g.stroke();
        emojiAt(g, '❤️', l.x + Math.sin(now / 200) * 20, top - 10 - q * 14, 17);
      }
    }
    if (w.rubbed) emojiAt(g, '❤️', l.x, top - 8 - Math.abs(Math.sin(now / 240)) * 8, 24);
  }

  function pill(g: Ctx, text: string, y: number) {
    g.font = '800 15px system-ui, sans-serif';
    const wide = Math.min(view.width - 16, g.measureText(text).width + 32);
    g.fillStyle = 'rgba(30,24,16,0.8)';
    g.beginPath();
    g.roundRect(view.width / 2 - wide / 2, y - 16, wide, 32, 16);
    g.fill();
    textAt(g, text, view.width / 2, y, 15, '#fff', false);
  }

  function buttons(): Partial<Record<ButtonId, ButtonLook>> {
    const use = useOf(w);
    const bent = w.move.mode === 'hug' && w.creak > 0;
    const beat = calm ? 1 : 1 + Math.max(0, Math.sin(now / 120)) * 0.1;
    const title = use ? label(`use.${use}`) : label('use.none');
    const eat: ButtonLook = {
      on: use !== null,
      title,
      color: {
        pick: '#8a6237',
        pull: '#4f8a2f',
        rub: '#c2255c',
        mount: '#c2255c',
        none: '#6b6257',
      }[use ?? 'none'],
      ...(use && w.move.mode === 'walk' && { beat }),
      ...(w.move.mode === 'pick' && { left: 1 - w.move.t / 1.6 }),
    };
    if (w.move.mode === 'ride') return {};
    return {
      ...(act !== 3 && {
        attack: { on: true, title: carrying(w) ? label('drop') : label('hit') },
      }),
      dash: {
        on: true,
        title: bent ? label('snap') : label('roll'),
        ...(bent && { color: '#e8a317', beat: inWhip(w) ? beat * 1.12 : 1 }),
        ...(inWhip(w) && { color: '#d6336c' }),
      },
      ...(act === 2 && { throw: { on: w.stones > 0 && !w.stone, title: `🪨${w.stones}` } }),
      run: {
        on: controls.running,
        title: label('run'),
        ...(controls.running && { color: '#2f8f5b' }),
      },
      eat,
    };
  }

  function drawWild(g: Ctx) {
    frame();
    const base = g.getTransform().a;
    const k = Math.min(2, base);
    const land = bake(k);
    const q = calm ? 0 : shake.k * Math.max(0, 1 - (now - shake.at) / 260);
    const [hw, hh] = [view.width / 2 / cam.z, view.height / 2 / cam.z];
    const box = { x: cam.x - hw, y: cam.y - hh, w: hw * 2, h: hh * 2 };
    g.fillStyle = '#6c8a4a';
    g.fillRect(0, 0, view.width, view.height);
    g.save();
    g.translate(view.width / 2, view.height / 2);
    g.scale(cam.z, cam.z);
    g.translate(-cam.x + Math.sin(now * 0.9) * q, -cam.y + Math.cos(now * 1.1) * q);
    // 보이는 데만 잘라 붙인다
    const sx = Math.max(BAKE.x, box.x - 20);
    const sy = Math.max(BAKE.y, box.y - 20);
    const sw = Math.min(BAKE.x + BAKE.w, box.x + box.w + 20) - sx;
    const sh = Math.min(BAKE.y + BAKE.h, box.y + box.h + 20) - sy;
    if (sw > 0 && sh > 0)
      g.drawImage(
        land.canvas,
        (sx - BAKE.x) * k,
        (sy - BAKE.y) * k,
        sw * k,
        sh * k,
        sx,
        sy,
        sw,
        sh,
      );
    drawWaves(g, map, box, now);

    const seen = (p: Point, up = 160) =>
      p.x > box.x - 60 && p.x < box.x + box.w + 60 && p.y > box.y - 30 && p.y < box.y + box.h + up;
    const { me } = w;
    const l = w.lord;
    const ringed = duel ? Math.min(1, (now - duel.at) / RING_MS) : 0;
    const list: { y: number; x: number; lean?: boolean; paint: () => void }[] = [];
    for (const [i, p] of map.props.entries()) {
      if (felled.has(i) || !seen(p, 110)) continue;
      if (p.kind !== 'bamboo') {
        list.push({
          x: p.x,
          y: p.y,
          lean: true,
          paint: () => drawProp(g, p, 'season.autumn', now, 1.4),
        });
        continue;
      }
      list.push({
        x: p.x,
        y: p.y,
        lean: true,
        paint: () => {
          const covers = (o: Point) => Math.abs(p.x - o.x) < 28 && p.y > o.y - 4 && p.y < o.y + 72;
          const was = g.globalAlpha;
          if (!duel && (covers(me) || (l && covers(l)))) g.globalAlpha = was * 0.42;
          const dx = p.x - me.x;
          const d = Math.hypot(dx, (p.y - me.y) * 1.5);
          let bend = d < 34 && !duel ? (Math.sign(dx) || 1) * (34 - d) * 0.5 : 0;
          // 등을 비비면 둘레의 우듬지가 흔들린다
          if (l && Math.hypot(p.x - l.x, p.y - l.y) < 90 && (l.moving || l.mode === 'busy'))
            bend += Math.sin(now / 80 + p.x) * 9;
          leafyAt(g, k, p.x, p.y, now, bend);
          g.globalAlpha = was;
        },
      });
    }
    for (const p of w.poles) {
      if (!seen(p, 240)) continue;
      const s = stumps.get(p.id);
      list.push({
        x: p.x,
        y: p.y - (w.move.mode === 'hug' && w.move.pole === p.id ? 0.5 : 0),
        lean: true,
        paint: () => {
          if (p.broken) return drawStump(g, p.x, p.y, s?.dir ?? 0, s ? (now - s.at) / 900 : 1);
          const was = g.globalAlpha;
          if (!duel && Math.abs(p.x - me.x) < 16 && p.y > me.y + 2 && p.y < me.y + 120)
            g.globalAlpha = was * 0.55;
          drawPole(g, p.x, p.y, leanOf(p.id), now);
          g.globalAlpha = was;
        },
      });
    }
    for (const r of w.roots) {
      if (r.at === 'back' || r.at === 'gone' || !seen(r, 60)) continue;
      const pull =
        w.move.mode === 'pick' && w.move.root === r.id && r.at === 'in' ? w.move.t / 1.6 : 0;
      list.push({
        x: r.x,
        y: r.y,
        paint: () => {
          if (r.at === 'in') {
            // 멀리서도 눈에 띄게 붉은 빛이 숨쉰다
            const glow = 22 + Math.sin(now / 360) * 4;
            disc(g, r.x, r.y - 8, glow, 'rgba(255,212,120,0.28)');
          }
          drawRoot(g, r.x, r.y, now, r.at === 'in' ? 'in' : away() < 180 ? 'shut' : 'wide', pull);
        },
      });
    }
    for (const b of w.mobs)
      if (b.mode !== 'gone' && seen(b)) list.push({ x: b.x, y: b.y, paint: () => drawMob(g, b) });
    // 새끼줄이 둘러지는 동안에도 멧돼지와 나는 그 자리에 그대로 보인다
    const swarm = list.length;
    if (!duel || ringed < 1) {
      for (const p of w.pals) list.push({ x: p.x, y: p.y, paint: () => drawPal(g, p) });
      if (l) list.push({ x: l.x, y: l.y, paint: () => drawLord(g) });
      if (w.move.mode !== 'air') list.push({ x: me.x, y: me.y, paint: () => drawMe(g) });
    }
    const actors = new Set(list.slice(swarm));
    list.sort((a, b) => a.y - b.y);
    if (duel) drawRing(g, box, duel.origin, duel.from, ringed);
    for (const o of list) {
      const d = duel;
      const inside =
        d &&
        !actors.has(o) &&
        o.x > d.origin.x &&
        o.x < d.origin.x + 360 &&
        o.y > d.origin.y + 66 &&
        o.y < d.origin.y + 560;
      g.globalAlpha = inside ? 1 - ringed : 1;
      if (g.globalAlpha > 0) o.paint();
    }
    g.globalAlpha = 1;
    if (!duel) drawAim(g);
    if (w.move.mode === 'air' && !duel) drawMe(g);
    if (w.stone) {
      const { from, to, t } = w.stone;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      shadow(g, x, y, 5);
      emojiAt(g, '🪨', x, y - 14 - Math.sin(t * Math.PI) * 60, 17);
    }
    if (duel) {
      g.save();
      g.translate(duel.origin.x, duel.origin.y);
      if (duel.post === null) drawPole(g, POST.x, POST.y, { x: 0, y: 0 }, now);
      else drawStump(g, POST.x, POST.y, 0.4, (now - duel.post) / 900);
      if (ringed >= 1) duel.scene.paintFight(g);
      g.restore();
    }
    drawBits(g, box);
    g.restore();
    drawAirs(g);
  }

  function drawAim(g: Ctx) {
    const at = aimed(w);
    if (at) {
      const kind = at.catch !== null ? 'catch' : at.bad ? 'bad' : 'ok';
      drawTarget(g, { x: w.me.x, y: w.me.y - 14 }, at.to, { kind, ready: at.ready, now, high: 60 });
      return;
    }
    const down = dropping(w);
    if (!down) return;
    const color = down.catch !== null ? '#ffd43b' : down.bad ? '#ff6b5e' : '#ffffff';
    g.fillStyle = 'rgba(24,30,14,0.4)';
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(down.to.x, down.to.y, 17, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  /** 먼지·잎·글자·새·말 */
  function drawBits(g: Ctx, box: { x: number; y: number; w: number; h: number }) {
    rings = rings.filter((r) => now - r.at < 420);
    for (const r of rings) {
      const q = (now - r.at) / 420;
      g.globalAlpha = 1 - q;
      g.strokeStyle = '#f3e6c0';
      g.lineWidth = 6 * (1 - q) + 1;
      g.beginPath();
      g.ellipse(
        r.x,
        r.y,
        r.big * (0.3 + q * 0.7),
        r.big * (0.3 + q * 0.7) * 0.6,
        0,
        0,
        Math.PI * 2,
      );
      g.stroke();
    }
    specks = specks.filter((s) => now - s.at < 620);
    for (const s of specks) {
      const t = (now - s.at) / 1000;
      g.globalAlpha = 1 - t / 0.62;
      const [x, y] = [s.x + s.vx * t, s.y + s.vy * t + 190 * t * t];
      if (s.leaf) {
        g.fillStyle = s.color;
        g.beginPath();
        g.ellipse(x, y, s.r * 1.7, s.r * 0.55, t * 9 + s.vx, 0, Math.PI * 2);
        g.fill();
      } else disc(g, x, y, s.r, s.color);
    }
    g.globalAlpha = 1;
    birds = birds.filter((b) => now - b.at < 2300);
    for (const [i, b] of birds.entries()) {
      const t = (now - b.at) / 1000;
      if (t < 0) continue;
      drawBird(g, b.x + (i % 2 ? 1 : -1) * t * 70, b.y + 120 - t * 190, now, i);
    }
    words = words.filter((o) => now - o.at < 850);
    for (const o of words) {
      const t = (now - o.at) / 850;
      const pop = t < 0.18 ? t * 7 : 1.26 - Math.min(0.26, (t - 0.18) * 1.4);
      g.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      shout(g, o.text, o.x, o.y - t * 26, o.size * pop, o.color);
    }
    g.globalAlpha = 1;
    if (now - screamAt < 950 && w.act === 1) {
      const t = (now - screamAt) / 950;
      shout(
        g,
        label('scream'),
        w.me.x + Math.sin(now / 18) * 3,
        w.me.y - 74 - t * 16,
        26,
        '#ff6b5e',
      );
    }
    if (said && now < said.until) {
      const at = said.who === 'boar' && w.lord ? w.lord : w.me;
      drawBubble(g, said.text, at.x, at.y - (w.move.mode === 'ride' ? 108 : 62) - heightOf(), {
        ...box,
        y: box.y + 40,
      });
    }
  }

  /** 숲의 깊이와 비명의 어둠 */
  function drawAirs(g: Ctx) {
    const { width: vw, height: vh } = view;
    const y = w.me.y;
    const deep = y < DEEP_Y ? 0.22 : y < MOUTH_Y - 20 ? 0.1 : 0;
    dusk += (deep - dusk) * 0.03;
    if (dusk > 0.004) {
      g.fillStyle = `rgba(20,30,40,${dusk.toFixed(3)})`;
      g.fillRect(0, 0, vw, vh);
    }
    const hush = now - screamAt < 1000 ? 1 - Math.max(0, (now - screamAt - 800) / 200) : 0;
    const frozen = w.lord?.mode === 'freeze' ? Math.min(1, w.lord.t / 0.15) : 0;
    const dark = Math.max(hush, frozen) * 0.6;
    if (dark > 0) {
      const v = g.createRadialGradient(vw / 2, vh * 0.48, vw * 0.24, vw / 2, vh * 0.48, vh * 0.62);
      v.addColorStop(0, 'rgba(12,10,20,0)');
      v.addColorStop(1, `rgba(12,10,20,${dark.toFixed(2)})`);
      g.fillStyle = v;
      g.fillRect(0, 0, vw, vh);
    }
  }
  let dusk = 0;

  function render(g: Ctx, stage: StageView) {
    view = stage;
    if (part === 'gate') {
      const t = (now - gateAt) / 1000;
      const at = drawGate(g, view.width, view.height, t, now, gotRoots);
      if (t > 1.9)
        drawBubble(g, label('neoksal'), at.x, at.y, { x: 0, y: 30, w: view.width, h: view.height });
      if (t < 0.4) fade(g, 1 - t / 0.4);
      return;
    }
    drawWild(g);
    // 눈이 마주친 동안은 화면에 둘만 남긴다
    const staring = w.lord?.mode === 'freeze';
    if (duel) {
      g.fillStyle = 'rgba(28,40,20,0.5)';
      g.beginPath();
      g.roundRect(4, 7, 350, 54, 12);
      g.fill();
      if (now - duel.at >= RING_MS) duel.scene.paintHud(g, view);
    } else if (w.end === null && !staring) controls.draw(g, buttons());
    if (!duel && !staring && w.end === null) drawWhere(g);
    // 결전은 싸움터 위쪽에서 시작하므로 넓은 화면의 글은 아래에 둔다
    if (tip && now < tip.until && !staring)
      pill(g, tip.text, !duel ? 28 : view.width > view.height ? view.height - 26 : 84);
    const since = now - openedAt;
    if (since < TITLE_MS && !staring && w.lord?.mode !== 'meet') {
      g.globalAlpha = Math.min(1, since / 200, (TITLE_MS - since) / 350);
      shout(g, label(`act.${act}`), view.width / 2, view.height * 0.27, 38, '#fff6df');
      shout(g, label(`act.${act}.sub`), view.width / 2, view.height * 0.27 + 36, 16, '#ffe8b0');
      g.globalAlpha = 1;
    }
    if (since < FADE_MS) fade(g, 1 - since / FADE_MS);
    if (closing !== null) fade(g, Math.min(1, (now - closing) / FADE_MS));
  }
  /** 멧돼지가 화면 밖이면 가장자리에 있는 쪽을 알려 준다. 첫 장면은 쫓길 때만 */
  function drawWhere(g: Ctx) {
    const l = w.lord;
    if (!l || w.move.mode === 'ride' || (act === 1 && !isHunting(l))) return;
    const at = edgeOf(
      {
        x: (l.x - cam.x) * cam.z + view.width / 2,
        y: (l.y - cam.y) * cam.z + view.height / 2,
      },
      view,
    );
    if (!at) return;
    const color = isHunting(l) ? '#d43d3d' : '#6b4a2f';
    g.save();
    g.translate(at.x, at.y);
    g.rotate(at.dir);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(31, 0);
    g.lineTo(17, -11);
    g.lineTo(17, 11);
    g.fill();
    g.restore();
    disc(g, at.x, at.y, 21, color);
    disc(g, at.x, at.y, 17, '#fff6e0');
    emojiAt(g, '🐗', at.x, at.y, 22);
  }
  function fade(g: Ctx, k: number) {
    g.fillStyle = `rgba(22,26,14,${k.toFixed(3)})`;
    g.fillRect(0, 0, view.width, view.height);
  }

  open(plan.from);

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      part: duel ? 'duel' : part,
      act,
      t: w.t,
      me: { ...w.me },
      move: { ...w.move },
      aimed: aimed(w),
      dropping: dropping(w),
      use: useOf(w),
      lord: w.lord && { ...w.lord, path: null },
      poles: w.poles.map((p) => ({ ...p })),
      roots: w.roots.map((r) => ({ ...r })),
      stones: w.stones,
      best: w.best,
      leaps: w.leaps,
      bowled: w.bowled,
      rubbed: w.rubbed,
      end: w.end,
      cam: { ...cam },
      view: { ...view },
      swing: w.swing,
      felled: felled.size,
      way: (x: number, y: number) =>
        findPath(w.move.mode === 'ride' ? w.big : w.walk, w.me, { x, y }),
      far: LEAP.far,
      duel: duel && {
        outcome: duel.scene.state.outcome,
        t: duel.scene.state.t,
        me: { ...duel.scene.state.me },
        foe: { ...duel.scene.state.foe },
        post: duel.post !== null,
      },
    }),
  };
}

export const wildMinigame = defineMinigame<WildPlan, WildResult>('wild', createWildScene, {
  pad: true,
});
