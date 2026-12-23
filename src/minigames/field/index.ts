/**
 * 필드 — 해 보는 판 (M8-08a ①, LOOP §5): 숲을 걸어 다니다 적과 부딪히면 화면이 바뀌지 않고 그 자리에서 싸운다.
 *
 * - 걷기와 적의 움직임은 여기서, 싸움은 전투 장면(`duel`)의 규칙과 그림을 필드의 그 자리로 옮겨 쓴다.
 * - 적은 어슬렁거리다 나를 알아보면 쫓아온다. 나보다 느리고 집에서 멀어지면 돌아가므로 피해 지나갈 수 있다.
 * - 먼저 때리면 적이 잠깐 어지러운 채로 싸움이 시작된다.
 * - 저장·보상·게임 시간은 없다. 손맛이 확인된 뒤 규칙과 함께 붙인다.
 */
import { ARENA, duelWeapon, NO_TALENTS, type DuelInput, type DuelPlan } from '../../core/duel';
import { createRng } from '../../core/rng';
import type { CombatConfig, CombatEnemy } from '../../data/schema';
import { shadow } from '../../gfx/figure';
import { drawGround, drawProp, drawWaves } from '../../world/art';
import { canStand, clearLine, findPath, nearestFree, slide, type Point } from '../../world/walk';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls } from '../duel/controls';
import { bar, drawHero, emojiAt, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { drawBamboo, drawFire, drawNode, drawRing, drawSignpost } from './draw';
import { fieldWalk, placeArena, type FieldMap, type FieldProp, type FieldWalk } from './map';

type Ctx = CanvasRenderingContext2D;

export interface FieldPlan {
  map: FieldMap;
  combat: CombatConfig;
  seed: string;
  weaponId: string;
  maxHp: number;
  attackMul: number;
  foods: { emoji: string; heal: number }[];
  items: Readonly<Record<string, { emoji: string; name: string }>>;
}

export interface FieldResult {
  /** 마을로 돌아옴 / 숲을 다 건넘 / 쓰러짐 */
  outcome: 'home' | 'through' | 'lost';
  beaten: number;
  foes: number;
  bag: { itemId: string; qty: number }[];
}

type FoeMode = 'roam' | 'notice' | 'chase' | 'back' | 'gone';

interface Foe extends Point {
  key: number;
  def: CombatEnemy;
  spot: FieldMap['foes'][number];
  mode: FoeMode;
  /** 지금 모습이 끝나는 시각(놀람·쉬기) */
  until: number;
  goal: Point;
  face: number;
  moving: boolean;
}
interface Node extends Point {
  art: FieldMap['nodes'][number]['art'];
  item: string;
  hits: number;
  shakeAt: number;
  taken: boolean;
}
interface Stone extends Point {
  vx: number;
  vy: number;
  until: number;
}
interface Fly extends Point {
  emoji: string;
  vx: number;
  at: number;
}
interface Note extends Point {
  text: string;
  size: number;
  color: string;
  at: number;
}

/** 몸 가운데에서 발까지. 땅에 설 수 있는지는 발로 본다 */
const FEET = 12;
const FOOT_R = 7;
/** 테두리가 그어지는 동안은 아직 싸우지 않는다 */
const RING_MS = 420;
const RING_OUT_MS = 350;
const NOTE_MS = 1100;
const FLY_MS = 900;
/** 먼저 때렸을 때 적이 어지러운 시간 */
const FIRST_STUN_MS = 1100;
/** 싸움이 끝난 뒤 다른 적이 못 알아보는 시간 */
const CALM_MS = 1600;
const NEAR = 52;
const GROUND_PAD = 140;

export function createFieldScene(
  plan: FieldPlan,
  ctx: SceneContext<FieldResult>,
): Scene<FieldResult> {
  const { map, combat } = plan;
  const cfg = combat.player;
  const label = (key: string) => ctx.labels[key] ?? key;
  const weapon = duelWeapon({
    config: combat,
    weaponId: plan.weaponId,
    enemyId: '',
    gearId: '',
    seed: '',
  });
  const walkable = fieldWalk(map, FOOT_R);
  /** 싸울 때: 나무와 바위는 비켜서 있고 비탈과 물만 막는다 */
  const bare = fieldWalk(map, FOOT_R, true);
  const rng = createRng(plan.seed, 'field');
  const controls = new Controls();
  controls.roaming = true;
  controls.strip = false;

  let now = 0;
  let hp = plan.maxHp;
  let foods = [...plan.foods];
  let fireLit = true;
  let outcome: FieldResult['outcome'] = 'home';
  let finished = false;
  let beaten = 0;
  const bag = new Map<string, number>();
  const me = {
    x: map.spawn[0],
    y: map.spawn[1],
    dir: -Math.PI / 2,
    moving: false,
    swing: null as { heavy: boolean; at: number; dir: number; done: boolean } | null,
    dash: null as { until: number; dx: number; dy: number } | null,
    dashReadyAt: 0,
    throwReadyAt: 0,
    safeUntil: 0,
  };
  let path: Point[] = [];
  let aimAt: { foe: Foe } | { node: Node } | null = null;
  let fight: {
    scene: DuelScene;
    foe: Foe;
    origin: Point;
    from: Point;
    at: number;
    meWas: Point;
  } | null = null;
  let closing: { origin: Point; from: Point; at: number } | null = null;
  let calmUntil = 1200;
  let hintUntil = 7000;
  let stones: Stone[] = [];
  let flies: Fly[] = [];
  let notes: Note[] = [];
  const cam = { x: 0, y: 0, ready: false };
  let view: StageView = { width: 360, height: 640 };

  const foes: Foe[] = map.foes.map((spot, key) => ({
    key,
    def: combat.enemies.find((e) => e.id === spot.id)!,
    spot,
    x: spot.at[0],
    y: spot.at[1],
    mode: 'roam',
    until: 300 + key * 400,
    goal: { x: spot.at[0], y: spot.at[1] },
    face: key % 2 ? 1 : -1,
    moving: false,
  }));
  const nodes: Node[] = map.nodes.map((n) => ({
    art: n.art,
    item: n.item,
    x: n.at[0],
    y: n.at[1],
    hits: 0,
    shakeAt: -1e9,
    taken: false,
  }));
  const [fireX, fireY] = map.fire;

  const say = (text: string, x: number, y: number, size = 18, color = '#2b8a3e') =>
    notes.push({ text, x, y, size, color, at: now });
  const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

  /** 몸을 한 걸음 옮긴다. 막히면 미끄러진다 */
  function step(land: FieldWalk, p: Point, dx: number, dy: number) {
    const to = slide(land, { x: p.x, y: p.y + FEET }, dx, dy);
    p.x = to.x;
    p.y = to.y - FEET;
  }

  function gain(itemId: string, qty: number, x: number, y: number) {
    const it = plan.items[itemId] ?? { emoji: '📦', name: itemId };
    bag.set(itemId, (bag.get(itemId) ?? 0) + qty);
    for (let i = 0; i < qty; i++)
      flies.push({ emoji: it.emoji, x, y, vx: ((i % 5) - 1) * 40, at: now + i * 80 });
    say(`${it.emoji} +${qty}`, x, y - 30, 18);
  }

  // ── 적 ──────────────────────────────────────────────

  function notice(f: Foe) {
    f.mode = 'notice';
    f.until = now + map.sight.noticeMs;
    f.moving = false;
  }

  function stepFoe(f: Foe, dt: number) {
    if (f.mode === 'gone') return;
    const { speed, sight } = map;
    const home = { x: f.spot.at[0], y: f.spot.at[1] };
    const d = dist(f, me);
    const toward = (to: Point, v: number) => {
      const gap = dist(f, to);
      if (gap < 4) return true;
      const go = Math.min(gap, v * dt);
      const was = { x: f.x, y: f.y };
      step(walkable, f, ((to.x - f.x) / gap) * go, ((to.y - f.y) / gap) * go);
      f.moving = true;
      if (Math.abs(to.x - f.x) > 3) f.face = Math.sign(to.x - f.x);
      return dist(was, f) < go * 0.2;
    };
    f.moving = false;
    if (f.mode === 'roam' || f.mode === 'back') {
      if (f.mode === 'roam' && now > calmUntil && d < sight.notice)
        if (clearLine(walkable, feetOf(f), feetOf(me))) {
          notice(f);
          return;
        }
      if (f.mode === 'back') {
        if (toward(home, speed.back)) {
          f.mode = 'roam';
          f.until = now + 700;
        }
      } else if (now >= f.until && toward(f.goal, speed.roam)) {
        f.until = now + rng.range(700, 2300);
        const a = rng.range(0, Math.PI * 2);
        const r = rng.range(20, 62);
        f.goal = { x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r * 0.8 };
      }
    } else if (f.mode === 'notice') {
      f.face = Math.sign(me.x - f.x) || f.face;
      if (now >= f.until) f.mode = 'chase';
    } else {
      toward(me, speed.chase);
      if (d > sight.lose || dist(f, home) > sight.leash) {
        f.mode = 'back';
        say('…', f.x, f.y - 40, 20, '#5c5c5c');
      }
    }
    if (d < f.def.radius + cfg.radius && now > calmUntil && !me.dash) startFight(f, false);
  }
  const feetOf = (p: Point) => ({ x: p.x, y: p.y + FEET });

  // ── 싸움 ────────────────────────────────────────────

  function startFight(foe: Foe, first: boolean) {
    const origin = placeArena(map, me, foe);
    const duel: DuelPlan = {
      config: combat,
      seed: `${plan.seed}/${foe.key}`,
      enemyId: foe.def.id,
      weaponId: plan.weaponId,
      gearId: '',
      foe: { hp: foe.spot.hp, damage: foe.spot.damage },
      kit: {
        hp,
        maxHp: plan.maxHp,
        attackMul: plan.attackMul,
        foods,
        bombs: 0,
        talents: NO_TALENTS,
        x: me.x - origin.x,
        y: me.y - origin.y,
      },
    };
    const scene = createDuelScene(
      duel,
      { labels: ctx.labels, finish: () => endFight() },
      { autoStart: true, controls, overMs: 1100 },
    );
    const s = scene.state;
    s.foe.x = foe.x - origin.x;
    s.foe.y = foe.y - origin.y;
    s.me.dir = me.dir;
    s.me.safeUntil = 500;
    s.foe.until = foe.def.gapMs + 200;
    if (first) {
      s.foe.hp = Math.max(1, s.foe.hp - Math.round(weapon.light.damage * plan.attackMul));
      s.foe.phase = 'stunned';
      s.foe.until = FIRST_STUN_MS;
      say(label('first'), foe.x, foe.y - 52, 20, '#d9480f');
    }
    const from = { x: (me.x + foe.x) / 2, y: (me.y + foe.y) / 2 };
    fight = {
      scene,
      foe,
      origin,
      from,
      at: now,
      meWas: { x: me.x, y: me.y },
    };
    closing = null;
    controls.roaming = false;
    path = [];
    aimAt = null;
    stones = [];
    me.swing = null;
    me.dash = null;
    // 구경하던 적은 싸움터 밖으로 비켜선다
    for (const f of foes) {
      if (f === foe || f.mode === 'gone') continue;
      f.moving = false;
      if (inArena(origin, f, 30)) f.mode = 'back';
    }
  }

  const inArena = (o: Point, p: Point, pad = 0) =>
    p.x > o.x + ARENA.left - pad &&
    p.x < o.x + ARENA.right + pad &&
    p.y > o.y + ARENA.top - pad &&
    p.y < o.y + ARENA.bottom + pad;

  function stepFight(dtMs: number, input: InputFrame) {
    const f = fight!;
    // 테두리가 다 그어질 때까지는 스틱만 읽어 손이 끊기지 않게 한다
    if (now - f.at < RING_MS) {
      controls.read(input, { bomb: false, pet: false });
      controls.take();
      return;
    }
    const s = f.scene.state;
    f.scene.update(dtMs, input, now);
    if (!fight) return;
    // 나는 비탈과 물에 들어가지 못한다. 적은 막지 않는다(돌진은 싸움터 끝에 닿아야 멈춘다)
    const keep = (p: Point, was: Point) => {
      const at = { x: p.x + f.origin.x, y: p.y + f.origin.y };
      if (!canStand(bare.def, at.x, at.y + FEET, FOOT_R)) {
        const from = { ...was };
        step(bare, from, at.x - was.x, at.y - was.y);
        at.x = from.x;
        at.y = from.y;
        p.x = at.x - f.origin.x;
        p.y = at.y - f.origin.y;
      }
      was.x = at.x;
      was.y = at.y;
    };
    keep(s.me, f.meWas);
  }

  function endFight() {
    const { scene, foe, origin, from } = fight!;
    const s = scene.state;
    hp = s.me.hp;
    foods = foods.slice(foods.length - s.me.food);
    me.x = s.me.x + origin.x;
    me.y = s.me.y + origin.y;
    me.dir = s.me.dir;
    fight = null;
    if (s.outcome !== 'won') {
      outcome = 'lost';
      finish();
      return;
    }
    // 비켜서 있던 나무나 바위와 겹치면 가까운 빈 곳으로
    const f = feetOf(me);
    if (!canStand(walkable.def, f.x, f.y, FOOT_R) && nearestFree(walkable, f) !== null)
      step(walkable, me, 0, 0);
    closing = { origin, from, at: now };
    controls.roaming = true;
    calmUntil = now + CALM_MS;
    foe.mode = 'gone';
    beaten += 1;
    gain(foe.spot.item, foe.spot.qty, s.foe.x + origin.x, s.foe.y + origin.y);
  }

  const result = (): FieldResult => ({
    outcome: finished ? outcome : 'home',
    beaten,
    foes: foes.length,
    bag: [...bag].map(([itemId, qty]) => ({ itemId, qty })),
  });

  function finish() {
    if (finished) return;
    finished = true;
    ctx.finish(result());
  }

  // ── 걷기 ────────────────────────────────────────────

  const nearFire = () => fireLit && Math.hypot(me.x - fireX, me.y - fireY) < NEAR;

  function nearestTarget(): { p: Point; hit(): void } | null {
    let best: { p: Point; hit(): void } | null = null;
    let bestD = Infinity;
    const reach = weapon.light.reach + cfg.radius;
    for (const f of foes) {
      const d = dist(f, me) - f.def.radius;
      if (f.mode !== 'gone' && d < reach + 10 && d < bestD) {
        best = { p: f, hit: () => startFight(f, true) };
        bestD = d;
      }
    }
    if (best) return best;
    for (const n of nodes) {
      const d = dist(n, me) - 18;
      if (!n.taken && d < reach && d < bestD) {
        best = { p: n, hit: () => hitNode(n) };
        bestD = d;
      }
    }
    return best;
  }

  function hitNode(n: Node) {
    n.hits += 1;
    n.shakeAt = now;
    if (n.hits < (n.art === 'rock' ? 2 : 1)) return;
    n.taken = true;
    gain(n.item, 1 + (n.art === 'bush' ? 1 : 0), n.x, n.y);
  }

  function swing() {
    if (me.swing || me.dash) return;
    const t = nearestTarget();
    if (t) me.dir = Math.atan2(t.p.y - me.y, t.p.x - me.x);
    me.swing = { heavy: false, at: now, dir: me.dir, done: false };
  }

  /** 땅·적·덤불을 눌렀다 */
  function onTap(p: Point) {
    const foe = foes.find((f) => f.mode !== 'gone' && dist(f, p) < f.def.radius + 14);
    const node = nodes.find((n) => !n.taken && dist(n, p) < 26);
    aimAt = foe ? { foe } : node ? { node } : null;
    path = findPath(walkable, feetOf(me), node ? { x: node.x, y: node.y + 26 } : p) ?? [];
  }

  /** 눌러 둔 곳으로 걸어간다 */
  function follow(): Point {
    if (aimAt) {
      const t = 'foe' in aimAt ? aimAt.foe : aimAt.node;
      const r = 'foe' in aimAt ? aimAt.foe.def.radius : 18;
      const gone = 'foe' in aimAt ? aimAt.foe.mode === 'gone' : aimAt.node.taken;
      if (gone) aimAt = null;
      else if (dist(t, me) - r < weapon.light.reach + 2) {
        path = [];
        swing();
        return { x: 0, y: 0 };
      } else if ('foe' in aimAt) path = findPath(walkable, feetOf(me), feetOf(t)) ?? [];
    }
    while (path[0] && dist(path[0], feetOf(me)) < 5) path.shift();
    const to = path[0];
    if (!to) return { x: 0, y: 0 };
    const d = dist(to, feetOf(me));
    return { x: (to.x - me.x) / d, y: (to.y - me.y - FEET) / d };
  }

  function eat() {
    const heal = nearFire() ? plan.maxHp : (foods[0]?.heal ?? 0);
    const amount = Math.min(heal, plan.maxHp - hp);
    if (amount <= 0) {
      if (hp >= plan.maxHp) say(label('full'), me.x, me.y - 34, 15, '#5c5c5c');
      return;
    }
    if (nearFire()) fireLit = false;
    else foods = foods.slice(1);
    hp += amount;
    say(`+${amount}`, me.x, me.y - 34, 22);
  }

  function walk(dtMs: number, cmd: DuelInput) {
    const dt = dtMs / 1000;
    let len = Math.hypot(cmd.moveX, cmd.moveY);
    let mx = cmd.moveX / Math.max(1, len);
    let my = cmd.moveY / Math.max(1, len);
    if (len > 0.15 || cmd.dash || cmd.attackPressed) {
      path = [];
      aimAt = null;
    } else if (path.length > 0 || aimAt) {
      ({ x: mx, y: my } = follow());
      len = Math.hypot(mx, my);
    }
    me.moving = len > 0.15;
    if (cmd.dash && now >= me.dashReadyAt) {
      const a = me.moving ? Math.atan2(my, mx) : me.dir;
      me.dash = { until: now + cfg.dash.ms, dx: Math.cos(a), dy: Math.sin(a) };
      me.dashReadyAt = now + cfg.dash.cooldownMs;
    }
    if (me.dash && now >= me.dash.until) me.dash = null;
    if (cmd.throw && now >= me.throwReadyAt) {
      me.throwReadyAt = now + cfg.throw.cooldownMs / 2;
      const f = foes
        .filter((v) => v.mode !== 'gone' && dist(v, me) < 260)
        .sort((a, b) => dist(a, me) - dist(b, me))[0];
      const a = f ? Math.atan2(f.y - me.y, f.x - me.x) : me.dir;
      const { speed } = cfg.throw;
      stones.push({
        x: me.x,
        y: me.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        until: now + 700,
      });
    }
    if (cmd.eat) eat();
    if (cmd.attackPressed || cmd.attackHeld) swing();
    if (me.swing) {
      if (!me.swing.done && now >= me.swing.at + weapon.light.hitAt) {
        me.swing.done = true;
        nearestTarget()?.hit();
        if (fight) return;
      }
      if (me.swing && now >= me.swing.at + weapon.light.duration) me.swing = null;
    }
    const v = me.dash ? cfg.dash.speed : map.speed.walk * (me.swing ? cfg.slow : 1);
    step(walkable, me, (me.dash ? me.dash.dx : mx) * v * dt, (me.dash ? me.dash.dy : my) * v * dt);
    if (me.moving && !me.swing) me.dir = Math.atan2(my, mx);
    for (const n of nodes) push(n.taken ? null : n, 27);
    push({ x: fireX, y: fireY }, 26);

    if (me.y > map.height - 34) finish();
    else if (me.y < 34) {
      outcome = 'through';
      finish();
    }
  }

  function push(p: Point | null, r: number) {
    if (!p) return;
    const d = dist(me, p);
    if (d >= r) return;
    const a = d > 0.01 ? Math.atan2(me.y - p.y, me.x - p.x) : Math.PI / 2;
    step(walkable, me, Math.cos(a) * (r - d), Math.sin(a) * (r - d));
  }

  function stepStones(dt: number) {
    stones = stones.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const hit = foes.find((f) => f.mode !== 'gone' && dist(f, s) < f.def.radius + 6);
      if (hit) {
        // 멀리서 맞히면 한 마리만 불러낼 수 있다
        if (hit.mode !== 'chase') notice(hit);
        say(label('lured'), hit.x, hit.y - 44, 15, '#c92a2a');
        return false;
      }
      return now < s.until;
    });
  }

  // ── 갱신 ────────────────────────────────────────────

  function moveCamera(dt: number) {
    const { width: w, height: h } = view;
    const tall = h > w;
    let x: number;
    let y: number;
    if (fight) {
      // 위에는 체력 막대, 세로 화면의 아래에는 단추가 있다
      x = fight.origin.x + 180 - w / 2;
      y = fight.origin.y + ARENA.top - (tall ? 78 + (h - 640) * 0.35 : 66 + (h - 480) / 2);
    } else {
      x = me.x - w / 2;
      y = me.y - h * (tall ? 0.45 : 0.52);
      const clamp = (v: number, lo: number, hi: number) =>
        lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v));
      x = clamp(x, -20, map.width + 20 - w);
      y = clamp(y, -56, map.height + (tall ? 150 : 40) - h);
    }
    const k = cam.ready ? 1 - Math.exp(-dt * (fight ? 7 : 9)) : 1;
    cam.x += (x - cam.x) * k;
    cam.y += (y - cam.y) * k;
    cam.ready = true;
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    if (finished) return;
    const dt = dtMs / 1000;
    controls.place(view.width, view.height);
    notes = notes.filter((n) => now - n.at < NOTE_MS);
    flies = flies.filter((f) => now - f.at < FLY_MS);
    if (closing && now - closing.at > RING_OUT_MS) closing = null;
    if (fight) {
      stepFight(dtMs, input);
      for (const f of foes) if (f !== fight?.foe && f.mode === 'back') stepBack(f, dt);
      moveCamera(dt);
      return;
    }
    controls.read(input, { bomb: false, pet: false });
    if (controls.tap) onTap({ x: controls.tap.x + cam.x, y: controls.tap.y + cam.y });
    walk(dtMs, controls.take());
    if (!fight && !finished) {
      stepStones(dt);
      for (const f of foes) {
        stepFoe(f, dt);
        if (fight) break;
      }
    }
    moveCamera(dt);
  }

  /** 싸움이 벌어진 동안 비켜서는 적: 싸움터를 벗어나면 멈춰 구경한다 */
  function stepBack(f: Foe, dt: number) {
    const o = fight!.origin;
    f.moving = inArena(o, f, 34);
    if (!f.moving) return;
    const cx = o.x + (ARENA.left + ARENA.right) / 2;
    const cy = o.y + (ARENA.top + ARENA.bottom) / 2;
    const a = Math.atan2(f.y - cy, f.x - cx);
    step(bare, f, Math.cos(a) * 150 * dt, Math.sin(a) * 150 * dt);
  }

  // ── 그리기 ──────────────────────────────────────────

  let ground: {
    canvas: HTMLCanvasElement;
    x: number;
    y: number;
    w: number;
    h: number;
    k: number;
  } | null = null;

  /** 땅은 무거워서 넓게 한 번 그려 두고 옮겨 붙인다 */
  function paintGround(g: Ctx, rect: { x: number; y: number; w: number; h: number }) {
    const k = g.getTransform().a;
    const fits =
      ground &&
      ground.k === k &&
      rect.x >= ground.x &&
      rect.y >= ground.y &&
      rect.x + rect.w <= ground.x + ground.w &&
      rect.y + rect.h <= ground.y + ground.h;
    if (!fits) {
      const canvas = ground?.canvas ?? document.createElement('canvas');
      const area = {
        x: Math.floor(rect.x - GROUND_PAD),
        y: Math.floor(rect.y - GROUND_PAD),
        w: Math.ceil(rect.w + GROUND_PAD * 2),
        h: Math.ceil(rect.h + GROUND_PAD * 2),
      };
      canvas.width = Math.ceil(area.w * k);
      canvas.height = Math.ceil(area.h * k);
      const c = canvas.getContext('2d')!;
      c.setTransform(k, 0, 0, k, -area.x * k, -area.y * k);
      drawGround(c, map, 'season.summer', area);
      ground = { canvas, ...area, k };
    }
    const { canvas, x, y } = ground!;
    // 화소에 맞춰 그대로 붙인다. 소수점 자리에 늘려 붙이면 느린 폰에서 세 배 느리다
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(canvas, Math.round((x - rect.x) * k), Math.round((y - rect.y) * k));
    g.restore();
  }

  function paintProp(g: Ctx, p: FieldProp) {
    const near = fight ? null : me;
    if (p.kind !== 'bamboo') {
      drawProp(g, { kind: p.kind, x: p.x, y: p.y }, 'season.summer', now, 1.4);
      return;
    }
    const dx = near ? p.x - near.x : 99;
    const dy = near ? p.y - near.y - FEET : 99;
    const d = Math.hypot(dx, dy * 1.5);
    const bend = d < 34 ? (Math.sign(dx) || 1) * (34 - d) * 0.5 : 0;
    // 나를 가리는 대나무는 비쳐 보인다
    const hides = Math.abs(dx) < 24 && dy > -6 && dy < 72;
    if (hides) g.globalAlpha *= 0.5;
    drawBamboo(g, p.x, p.y, now, bend);
  }

  function paintFoe(g: Ctx, f: Foe) {
    const r = f.def.radius;
    const hop = f.moving
      ? Math.abs(Math.sin(now / (f.mode === 'chase' ? 75 : 130) + f.key)) * 5
      : 0;
    shadow(g, f.x, f.y + r * 0.8, r);
    g.save();
    g.translate(f.x, f.y - hop - (f.mode === 'notice' ? 5 : 0));
    g.scale(f.face > 0 ? -1 : 1, 1);
    emojiAt(g, f.def.emoji, 0, r * 0.12, r * 2.3);
    g.restore();
    const top = f.y - r - 18;
    if (fight) emojiAt(g, '👀', f.x, top, 14);
    else if (f.mode === 'notice') textAt(g, '❗', f.x, top - 4, 24, '#c92a2a');
    else if (f.mode === 'chase') emojiAt(g, '💢', f.x + r, top + 8, 16);
  }

  function paintMe(g: Ctx) {
    drawHero(g, { me, t: now, now, cfg, weapon });
  }

  /** 싸움터가 그어진 정도 */
  const ringK = () =>
    fight
      ? Math.min(1, (now - fight.at) / RING_MS)
      : closing
        ? 1 - Math.min(1, (now - closing.at) / RING_OUT_MS)
        : 0;

  function render(g: Ctx, stage: StageView) {
    view = stage;
    if (!cam.ready) moveCamera(0);
    const rect = { x: cam.x, y: cam.y, w: stage.width, h: stage.height };
    g.save();
    g.translate(-cam.x, -cam.y);
    paintGround(g, rect);
    drawWaves(g, map, rect, now);
    const k = ringK();
    const ring = fight ?? closing;
    if (ring) drawRing(g, rect, ring.origin, ring.from, k);

    const seen = (x: number, y: number) =>
      x > rect.x - 40 && x < rect.x + rect.w + 40 && y > rect.y - 20 && y < rect.y + rect.h + 90;
    // 발끝이 아래에 있는 것을 나중에 그린다
    const items: { y: number; x: number; draw(): void; lean?: boolean }[] = [];
    for (const p of map.props)
      if (seen(p.x, p.y))
        items.push({ x: p.x, y: p.y, lean: p.kind !== 'flower', draw: () => paintProp(g, p) });
    for (const n of nodes)
      if (!n.taken && seen(n.x, n.y)) {
        const shake = now - n.shakeAt < 260 ? Math.sin((now - n.shakeAt) / 22) : 0;
        const item = plan.items[n.item]?.emoji ?? '';
        items.push({
          x: n.x,
          y: n.y + 12,
          lean: true,
          draw: () => drawNode(g, n.art, n.x, n.y, shake, item),
        });
      }
    items.push({
      x: fireX,
      y: fireY + 8,
      lean: true,
      draw: () => drawFire(g, fireX, fireY, now, fireLit),
    });
    items.push({
      x: map.spawn[0] + 58,
      y: map.height - 40,
      draw: () => drawSignpost(g, map.spawn[0] + 58, map.height - 40, label('toVillage')),
    });
    items.push({ x: 706, y: 118, draw: () => drawSignpost(g, 706, 118, label('toNext')) });
    for (const f of foes)
      if (f.mode !== 'gone' && f !== fight?.foe && seen(f.x, f.y))
        items.push({ x: f.x, y: f.y + f.def.radius * 0.8, draw: () => paintFoe(g, f) });
    const starting = fight !== null && now - fight.at < RING_MS;
    if (!fight) items.push({ x: me.x, y: me.y + FEET, draw: () => paintMe(g) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      // 싸움터 안(과 바로 아래)에 선 나무는 비켜서 거의 안 보인다
      const o = ring?.origin;
      const inside =
        o &&
        it.lean &&
        it.x > o.x + ARENA.left - 14 &&
        it.x < o.x + ARENA.right + 14 &&
        it.y > o.y + ARENA.top - 6 &&
        it.y < o.y + ARENA.bottom + 74;
      g.globalAlpha = inside ? 1 - 0.97 * k : 1;
      it.draw();
    }
    g.globalAlpha = 1;
    for (const s of stones) {
      shadow(g, s.x, s.y + 12, 5);
      emojiAt(g, cfg.throw.emoji, s.x, s.y, 15);
    }
    if (fight) {
      g.save();
      g.translate(fight.origin.x, fight.origin.y);
      fight.scene.paintFight(g);
      g.restore();
    }
    for (const f of flies) {
      const q = (now - f.at) / FLY_MS;
      if (q < 0) continue;
      // 튀어 올랐다가 나에게 날아온다
      const pull = Math.max(0, (q - 0.45) / 0.55) ** 2;
      const x = f.x + f.vx * Math.min(q, 0.45) * 2;
      const y = f.y - Math.sin(Math.min(1, q / 0.45) * Math.PI) * 38;
      emojiAt(g, f.emoji, x + (me.x - x) * pull, y + (me.y - y) * pull, 22 - pull * 8);
    }
    for (const n of notes) {
      const q = (now - n.at) / NOTE_MS;
      g.globalAlpha = Math.min(1, 2 - q * 2);
      textAt(g, n.text, n.x, n.y - q * 24, n.size, n.color);
    }
    g.globalAlpha = 1;
    if (!fight && nearFire()) textAt(g, label('rest'), fireX, fireY - 50, 15, '#d9480f');
    g.restore();

    g.fillStyle = 'rgba(28,40,20,0.5)';
    g.beginPath();
    g.roundRect(4, 7, 350, fight && !starting ? 54 : 30, 12);
    g.fill();
    if (fight && !starting) fight.scene.paintHud(g, stage);
    else paintHud(g, stage);
  }

  function paintHud(g: Ctx, stage: StageView) {
    bar(g, 14, `${weapon.emoji} ${label('me')}`, hp, plan.maxHp, '#2f9e6e');
    let x = 24;
    for (const [id, qty] of bag) {
      emojiAt(g, plan.items[id]?.emoji ?? '📦', x, 48, 17);
      textAt(g, String(qty), x + 19, 49, 14, '#3a2f22');
      x += 46;
    }
    if (now < hintUntil && beaten === 0 && !fight) {
      g.globalAlpha = Math.min(1, (hintUntil - now) / 600);
      g.fillStyle = 'rgba(30,40,20,0.62)';
      const w = Math.min(stage.width - 24, 340);
      g.beginPath();
      g.roundRect((stage.width - w) / 2, 66, w, 54, 14);
      g.fill();
      textAt(g, label('hint1'), stage.width / 2, 84, 14, '#fff', false);
      textAt(g, label('hint2'), stage.width / 2, 104, 13, '#e6edd6', false);
      g.globalAlpha = 1;
    }
    controls.draw(g, {
      attack: { on: true, title: label('attack') },
      dash: { on: now >= me.dashReadyAt, title: label('dash') },
      throw: { on: now >= me.throwReadyAt, title: label('throw') },
      eat: {
        on: nearFire() || (foods.length > 0 && hp < plan.maxHp),
        title: nearFire() ? '🔥' : `${foods[0]?.emoji ?? combat.food.emoji}${foods.length}`,
      },
    });
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      phase: fight ? 'fight' : 'walk',
      me: fight
        ? { x: fight.scene.state.me.x + fight.origin.x, y: fight.scene.state.me.y + fight.origin.y }
        : { x: me.x, y: me.y },
      hp: fight ? fight.scene.state.me.hp : hp,
      beaten,
      foes: foes.map((f) => ({ id: f.def.id, x: f.x, y: f.y, mode: f.mode })),
      origin: fight?.origin ?? null,
      cam: { x: cam.x, y: cam.y },
      duel: fight?.scene.inspect?.() ?? null,
    }),
  };
}

export const fieldMinigame = defineMinigame<FieldPlan, FieldResult>(
  'field.walk',
  createFieldScene,
  {
    pad: true,
  },
);
