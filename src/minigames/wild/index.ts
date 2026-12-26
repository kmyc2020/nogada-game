/**
 * 숲의 주인 첫 판(M9-96): 같은 대숲을 쫓기며, 맞서며, 쫓으며 세 번 지난다. 저장도 보상도 없다.
 * 규칙은 play.ts(나와 숲)·lord.ts(멧돼지)·leap.ts(대나무). 여기서는 장면을 잇고 그림·소리·멈칫·말을 맡는다.
 */
import { cue, setOverPlace } from '../../audio/cue';
import type { DuelPlan } from '../../core/duel';
import { PUP_FORMS } from '../../core/pups';
import type { CombatConfig, FieldDef } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { shadow, type Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { drawPup } from '../../gfx/pupArt';
import { drawBubble, drawGround, drawProp, drawWaves } from '../../world/art';
import { findPath, type Point } from '../../world/walk';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls, type ButtonId, type ButtonLook } from '../duel/controls';
import { emojiAt, textAt } from '../duel/draw';
import { drawFoeBody } from '../duel/foeBody';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { drawRing } from '../field/draw';
import { arenaCorner, placeArena } from '../field/map';
import { drawFelled, drawGate, drawNest, drawPole, drawPrint, drawStump, leafyAt } from './art';
import { DEEP_Y, MOUTH_Y, NEST } from './forest';
import { frameAll } from './frame';
import { LEAP } from './leap';
import { createShow, shout } from './show';
import { isHunting, LORD } from './lord';
import {
  aimed,
  atNest,
  carrying,
  dropping,
  inWhip,
  startWild,
  step,
  useOf,
  type Mob,
  type Pal,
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
const TITLE_MS = 2000;
const FADE_MS = 420;
const TIP_MS = 3800;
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

export function createWildScene(plan: WildPlan, ctx: SceneContext<WildResult>): Scene<WildResult> {
  const calm = isCalm();
  const map = plan.field;
  const label = (key: string) => ctx.labels[key] ?? key;
  let now = 0;
  let act = plan.from;
  let w = startWild(map, act);
  const show = createShow(w, label);
  const {
    fx,
    once,
    trail,
    standing,
    jolt,
    stop,
    word,
    hint,
    say,
    away,
    see,
    drawMe,
    drawLord,
    pill,
    drawAim,
    drawBits,
    drawWhere,
  } = show;
  const { cam } = fx;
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
  /** 넘어간 대나무와 발자국: 땅 그림에 구워 넣고, 다시 구울 때를 위해 적어 둔다 */
  let ground: { canvas: HTMLCanvasElement; g: Ctx; k: number } | null = null;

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
    show.reset(w);
    ground = null;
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
    if (now < fx.stopUntil) return;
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
    if (
      fx.screamAt > 0 &&
      now - fx.screamAt > 950 &&
      w.act === 1 &&
      fx.told.has('scream') === false
    ) {
      fx.told.add('scream');
      setOverPlace(null);
      cue('thud', -8);
      jolt(6);
    }
    trail(map, ground?.g ?? null);
    talk();
    if (atNest(w)) return startDuel();
    if (w.end !== null && w.end > END_SEC[act] && closing === null) closing = now;
    if (closing !== null && now - closing > FADE_MS) leave();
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
      if (root && l && since > 0 && now - fx.screamAt > 1600) {
        if (away() < 190 && once('shut')) say('root', 'root.shut');
        else if (away() < 430 && once('wide')) say('root', 'root.wide');
        hint('flee', 3500);
      }
      if (!root && me.y > MOUTH_Y && fx.told.has('scream')) hint('again');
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
    if (fx.tip && w.leaps > 0 && fx.tip.text === label('tip.back')) fx.tip = null;
  }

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
    if (fx.tip && fx.tip.text !== label('tip.lost')) fx.tip = null;
    const scene = createDuelScene(
      duelPlan,
      {
        labels: ctx.labels,
        finish: () => {
          if (scene.state.outcome === 'won') closing ??= now;
          else {
            fx.tip = { text: label('tip.lost'), until: now + TIP_MS };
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
    show.tick(at);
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
    for (const p of fx.prints) drawPrint(c, p.x, p.y, p.dir, p.wet);
    for (const [i, dir] of fx.felled) drawFelled(c, map.props[i]!.x, map.props[i]!.y, dir);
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
    const q = calm ? 0 : fx.shake.k * Math.max(0, 1 - (now - fx.shake.at) / 260);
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
      if (fx.felled.has(i) || !seen(p, 110)) continue;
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
    list.push(...standing(g, seen, duel !== null));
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
    const hush = now - fx.screamAt < 1000 ? 1 - Math.max(0, (now - fx.screamAt - 800) / 200) : 0;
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
    fx.view = stage;
    if (part === 'gate') {
      const t = (now - gateAt) / 1000;
      const at = drawGate(g, view.width, view.height, t, now, fx.gotRoots);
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
    if (fx.tip && now < fx.tip.until && !staring)
      pill(g, fx.tip.text, !duel ? 28 : view.width > view.height ? view.height - 26 : 84);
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
      felled: fx.felled.size,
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
