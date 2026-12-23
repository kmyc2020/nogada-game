/**
 * 탐험 (PLAN §4.9, M5-04): 이어진 곳곳을 걸어 다니며 싸우고 줍는 한 판(2~5분).
 *
 * - 위쪽 길목으로 걸어 나가면 다음 곳이다. 길목마다 무엇이 있는지 그림 팻말이 서 있다.
 * - 싸움은 전투 장면(`duel`)을 그대로 쓰고, 체력·먹을 것·화약을 이어 간다.
 * - 조작은 마을·전투와 같다. 사용은 모닥불·돌아가는 팻말 옆에서는 그것을, 아니면 먹을 것을 쓴다.
 * - 제한 시간은 없다. 보상은 코어(`replayExplore`)가 계산하고 여기서는 지나온 길만 돌려준다.
 */
import { ARENA, duelWeapon, withTrait, type DuelPlan } from '../../core/duel';
import {
  placeLoot,
  type ExplorePlace,
  type ExplorePlan,
  type ExploreResult,
  type Loot,
} from '../../core/jobs/explore';
import type { DuelPet } from '../../core/pets';
import type { CombatConfig } from '../../data/schema';
import { shadow } from '../../gfx/figure';
import { drawHearts, drawPet } from '../../gfx/pet';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls } from '../duel/controls';
import {
  bar,
  disc,
  drawAir,
  drawField,
  drawHero,
  LAND,
  drawRim,
  emojiAt,
  textAt,
} from '../duel/draw';
import { drawGlow } from '../../gfx/glow';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';

type Ctx = CanvasRenderingContext2D;

export interface PackedFood {
  itemId: string;
  emoji: string;
  heal: number;
}

export interface ExploreSetup {
  plan: ExplorePlan;
  combat: CombatConfig;
  /** 출발하는 갈림길 */
  start: number;
  /** 가방에 넣은 먹을 것(앞에서부터 먹는다)과 화약 */
  foods: PackedFood[];
  bombs: number;
  /** 물건 그림과 이름 */
  items: Readonly<Record<string, { emoji: string; name: string }>>;
  rare: string;
  /** 이번에 만날 수 있는 동물들 */
  meets: Readonly<Record<string, MeetInfo>>;
}

export interface MeetInfo {
  /** 친해지면 쓰는 재주(처음 단계) */
  duel: DuelPet;
  name: string;
  /** 지금까지 먹이를 준 횟수와 친해지기까지의 횟수 */
  bond: number;
  need: number;
  /** 좋아하는 것 그림 */
  likes: string[];
  /** 건넬 먹이(창고에 없으면 null) */
  treat: string | null;
}

const FADE_MS = 260;
/** 우두머리를 쫓아낸 뒤 마을로 돌아가기까지 */
const CHEER_MS = 2200;
const ENTER = { x: (ARENA.left + ARENA.right) / 2, y: ARENA.bottom - 62 };
const HOME_SIGN = { x: ARENA.left + 34, y: ARENA.bottom - 42 };
const FIRE = { x: ARENA.left + 110, y: ARENA.top + 190 };
const MEET = { x: ARENA.left + 230, y: ARENA.top + 200 };
const EXIT_Y = ARENA.top + 30;
const NEAR = 46;

interface Exit {
  x: number;
  choice: number;
  place: ExplorePlace;
}
interface Node {
  x: number;
  y: number;
  hits: number;
  shakeAt: number;
  taken: boolean;
}
interface Fly {
  emoji: string;
  x: number;
  y: number;
  vx: number;
  at: number;
}
interface Note {
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  at: number;
}

const exitXs = (n: number): number[] => {
  const w = ARENA.right - ARENA.left;
  const at = n === 1 ? [0.5] : n === 2 ? [0.29, 0.71] : [0.18, 0.5, 0.82];
  return at.map((k) => ARENA.left + w * k);
};

type NodeArt = Extract<ExplorePlace, { kind: 'gather' }>['art'];
const NODE_SIGN: Record<NodeArt, string> = {
  rock: '⛏️',
  bush: '🌿',
  mud: '🫧',
  mushroom: '🍄',
  cache: '🗝️',
};

export function createExploreScene(
  setup: ExploreSetup,
  ctx: SceneContext<ExploreResult>,
): Scene<ExploreResult> {
  const { plan } = setup;
  const combat = withTrait(setup.combat, plan.trait);
  const cfg = combat.player;
  const label = (key: string) => ctx.labels[key] ?? key;
  const weapon = duelWeapon({
    config: combat,
    weaponId: plan.weaponId,
    enemyId: '',
    gearId: '',
    seed: '',
  });
  const controls = new Controls();

  let hp = plan.maxHp;
  let foods = [...setup.foods];
  let bombs = setup.bombs;
  const used = new Map<string, number>();
  const path: number[] = [];
  const done: number[][] = [];
  const bag = new Map<string, number>();

  /** 지금 있는 곳. 처음에는 산 어귀(null) */
  let place: ExplorePlace | null = null;
  let exits: Exit[] = [];
  let nodes: Node[] = [];
  let fight: DuelScene | null = null;
  let outcome: ExploreResult['outcome'] = 'home';
  let finished = false;
  let endAt: number | null = null;
  /** 함께 다니는 동료(이번에 친해졌으면 바로 따라온다) */
  let pet: DuelPet | null = plan.pet;
  const petAt = { x: ENTER.x - 26, y: ENTER.y + 14, face: 1, moving: false };
  const gifts: ExploreResult['gifts'] = [];
  let giftAt = -1e9;
  let fade: { at: number; to: Exit; moved: boolean } | null = null;

  let now = 0;
  let healedAt = -1e9;
  let flies: Fly[] = [];
  let notes: Note[] = [];
  const me = {
    x: ENTER.x,
    y: ENTER.y,
    dir: -Math.PI / 2,
    moving: false,
    swing: null as { heavy: boolean; at: number; dir: number; done: boolean } | null,
    dash: null as { until: number; dx: number; dy: number } | null,
    dashReadyAt: 0,
    safeUntil: 0,
  };

  const stageIndex = () => setup.start + path.length;
  const itemOf = (id: string) => setup.items[id] ?? { emoji: '📦', name: id };
  const say = (text: string, x: number, y: number, size = 18, color = '#2b8a3e') =>
    notes.push({ text, x, y, size, color, at: now });

  function openExits() {
    const stage = plan.stages[stageIndex()] ?? [];
    const xs = exitXs(stage.length);
    exits = stage.map((p, i) => ({ x: xs[i]!, choice: i, place: p }));
  }
  openExits();

  // ── 얻기 ────────────────────────────────────────────

  function gain(loot: readonly Loot[], x: number, y: number) {
    let i = 0;
    for (const l of loot) {
      const it = itemOf(l.itemId);
      bag.set(l.itemId, (bag.get(l.itemId) ?? 0) + l.qty);
      for (let n = 0; n < l.qty; n++) {
        flies.push({ emoji: it.emoji, x, y, vx: ((i % 5) - 2) * 38, at: now + i * 70 });
        i += 1;
      }
      const rare = l.itemId === setup.rare;
      say(
        rare ? `✨ ${it.name}!` : `${it.emoji} +${l.qty}`,
        Math.max(96, Math.min(264, x)),
        y - 26 - i * 9,
        rare ? 22 : 17,
        rare ? '#d9480f' : '#2b8a3e',
      );
    }
  }

  function use(itemId: string) {
    used.set(itemId, (used.get(itemId) ?? 0) + 1);
  }

  // ── 곳곳 ────────────────────────────────────────────

  function enter(exit: Exit) {
    place = exit.place;
    path.push(exit.choice);
    done.push([]);
    exits = [];
    nodes = [];
    flies = [];
    me.x = ENTER.x;
    me.y = ENTER.y;
    me.dir = -Math.PI / 2;
    me.swing = null;
    me.dash = null;
    petAt.x = me.x - 26;
    petAt.y = me.y + 14;
    if (place.kind === 'fight' || place.kind === 'boss') startFight(place);
    else {
      if (place.kind === 'gather')
        nodes = place.nodes.map((n) => ({
          x: ARENA.left + n.x * (ARENA.right - ARENA.left),
          y: ARENA.top + n.y * (ARENA.bottom - ARENA.top),
          hits: 0,
          shakeAt: -1e9,
          taken: false,
        }));
      openExits();
    }
  }

  function startFight(at: Extract<ExplorePlace, { foeId: string }>) {
    const duel: DuelPlan = {
      config: combat,
      seed: `${plan.seed}/${stageIndex()}`,
      enemyId: at.foeId,
      weaponId: plan.weaponId,
      gearId: '',
      foe: { hp: at.foeHp, damage: at.foeDamage },
      kit: {
        hp,
        maxHp: plan.maxHp,
        attackMul: plan.attackMul,
        foods,
        bombs,
        pet,
        talents: plan.talents,
        x: me.x,
        y: me.y,
      },
    };
    fight = createDuelScene(
      duel,
      { labels: ctx.labels, finish: () => endFight(at) },
      { theme: plan.theme, vary: stageIndex(), autoStart: true, controls },
    );
  }

  /** 싸움에서 먹고 던진 것 */
  function fightUse(add: (itemId: string) => void) {
    if (!fight) return;
    const s = fight.state;
    for (const f of foods.slice(0, foods.length - s.me.food)) add(f.itemId);
    for (let i = s.me.bombs; i < bombs; i++) add(plan.bombItem);
  }

  function endFight(at: Extract<ExplorePlace, { foeId: string }>) {
    const s = fight!.state;
    fightUse(use);
    foods = foods.slice(foods.length - s.me.food);
    bombs = s.me.bombs;
    hp = s.me.hp;
    me.x = s.me.x;
    me.y = s.me.y;
    if (s.pet) {
      petAt.x = s.pet.x;
      petAt.y = s.pet.y;
    }
    fight = null;
    if (s.outcome !== 'won') {
      outcome = 'lost';
      finish();
      return;
    }
    done[done.length - 1] = [0];
    gain(placeLoot(at, [0]), s.foe.x, s.foe.y);
    if (at.kind === 'boss') {
      outcome = 'won';
      endAt = now + CHEER_MS;
    } else openExits();
  }

  function result(): ExploreResult {
    const eaten = new Map(used);
    fightUse((id) => eaten.set(id, (eaten.get(id) ?? 0) + 1));
    const inFight = fight !== null;
    // 이긴 뒤 만세를 부르는 사이에 끝내도 이긴 것으로 친다
    const beaten = inFight && fight!.state.outcome === 'won';
    const last = done.length - 1;
    return {
      start: setup.start,
      path: [...path],
      done: done.map((d, i) => (beaten && i === last ? [0] : [...d])),
      used: [...eaten].map(([itemId, qty]) => ({ itemId, qty })),
      gifts: gifts.map((v) => ({ ...v })),
      outcome: inFight ? (beaten ? (place!.kind === 'boss' ? 'won' : 'home') : 'lost') : outcome,
    };
  }

  function finish() {
    if (finished) return;
    finished = true;
    ctx.finish(result());
  }

  // ── 걷기 ────────────────────────────────────────────

  const nearHome = () => Math.hypot(me.x - HOME_SIGN.x, me.y - HOME_SIGN.y) < NEAR;
  const canRest = () => place?.kind === 'rest' && done.at(-1)!.length === 0;
  const nearFire = () => canRest() && Math.hypot(me.x - FIRE.x, me.y - FIRE.y) < NEAR + 14;

  // ── 동물과 친해지기 ─────────────────────────────────

  const meeting = () => (place?.kind === 'meet' ? setup.meets[place.petId]! : null);
  const gave = () => place?.kind === 'meet' && done.at(-1)!.length > 0;
  const isNewFriend = (m: MeetInfo) => gave() && m.bond + 1 >= m.need;
  /** 친해져서 이미 나를 따라다니는 중이면 그 자리에 없다 */
  const meetGone = (m: MeetInfo) => isNewFriend(m) && pet?.id === m.duel.id;
  const nearPet = () => {
    const m = meeting();
    return m && !gave() && Math.hypot(me.x - MEET.x, me.y - MEET.y) < NEAR + 14 ? m : null;
  };

  function give(m: MeetInfo) {
    if (!m.treat) {
      say(label('noTreat'), MEET.x, MEET.y - 74, 15, '#5c5c5c');
      return;
    }
    gifts.push({ petId: m.duel.id, itemId: m.treat });
    done[done.length - 1] = [0];
    giftAt = now;
    say(`${itemOf(m.treat).emoji} ❤️`, MEET.x, MEET.y - 30, 24, '#c2255c');
    if (!isNewFriend(m)) return;
    petAt.x = MEET.x;
    petAt.y = MEET.y;
    pet ??= m.duel;
  }

  /** 뒤를 졸졸 따라온다 */
  function follow(dt: number) {
    const tx = me.x + (Math.cos(me.dir) > 0 ? -26 : 26);
    const ty = me.y + 14;
    const d = Math.hypot(tx - petAt.x, ty - petAt.y);
    petAt.moving = d > 5;
    if (d <= 3) return;
    const step = Math.min(d, Math.max(70, d * 5) * dt);
    if (Math.abs(tx - petAt.x) > 2) petAt.face = tx - petAt.x;
    petAt.x += ((tx - petAt.x) / d) * step;
    petAt.y += ((ty - petAt.y) / d) * step;
  }

  function nearestNode(): Node | null {
    let best: Node | null = null;
    let bestD = 74;
    for (const n of nodes) {
      const d = Math.hypot(n.x - me.x, n.y - me.y);
      if (!n.taken && d < bestD) [best, bestD] = [n, d];
    }
    return best;
  }

  function hitNodes() {
    if (place?.kind !== 'gather') return;
    const n = nearestNode();
    if (!n) return;
    n.hits += 1;
    n.shakeAt = now;
    if (n.hits < (place.art === 'rock' ? 2 : 1)) return;
    n.taken = true;
    const got = done.at(-1)!;
    const before = placeLoot(place, got).length;
    got.push(nodes.indexOf(n));
    gain(placeLoot(place, got).slice(before), n.x, n.y);
  }

  function walk(dtMs: number) {
    const cmd = controls.take();
    const dt = dtMs / 1000;
    const len = Math.hypot(cmd.moveX, cmd.moveY);
    const k = len > 1 ? 1 / len : 1;
    const mx = cmd.moveX * k;
    const my = cmd.moveY * k;
    me.moving = len > 0.15;

    if (cmd.dash && now >= me.dashReadyAt) {
      const a = me.moving ? Math.atan2(my, mx) : me.dir;
      me.dash = { until: now + cfg.dash.ms, dx: Math.cos(a), dy: Math.sin(a) };
      me.dashReadyAt = now + cfg.dash.cooldownMs * plan.talents.cooldown;
    }
    if (me.dash && now >= me.dash.until) me.dash = null;
    if (me.swing) {
      if (!me.swing.done && now >= me.swing.at + weapon.light.hitAt) {
        me.swing.done = true;
        hitNodes();
      }
      if (now >= me.swing.at + weapon.light.duration) me.swing = null;
    } else if (cmd.attackPressed || cmd.attackHeld) {
      const n = nearestNode();
      if (n) me.dir = Math.atan2(n.y - me.y, n.x - me.x);
      me.swing = { heavy: false, at: now, dir: me.dir, done: false };
    }
    if (cmd.eat) {
      if (nearFire() && place?.kind === 'rest' && hp >= plan.maxHp) {
        say(label('full'), me.x, me.y - 30, 15, '#5c5c5c');
      } else if (nearFire() && place?.kind === 'rest') {
        const amount = Math.min(place.heal, plan.maxHp - hp);
        hp += amount;
        done[done.length - 1] = [0];
        healedAt = now;
        say(`+${amount}`, me.x, me.y - 30, 24);
      } else if (nearPet()) give(nearPet()!);
      else if (nearHome()) {
        finish();
        return;
      } else if (foods[0] && hp < plan.maxHp) {
        const food = foods[0];
        const amount = Math.min(food.heal, plan.maxHp - hp);
        foods = foods.slice(1);
        hp += amount;
        use(food.itemId);
        healedAt = now;
        say(`+${amount}`, me.x, me.y - 30, 20);
      }
    }

    if (cmd.pet && pet) say(pet.sound, petAt.x, petAt.y - 22, 17, '#2f6f3f');

    const speed = me.dash ? cfg.dash.speed : cfg.speed * (me.swing ? cfg.slow : 1.15);
    me.x += (me.dash ? me.dash.dx : mx) * speed * dt;
    me.y += (me.dash ? me.dash.dy : my) * speed * dt;
    if (me.moving && !me.swing) me.dir = Math.atan2(my, mx);
    const push = (x: number, y: number, r: number) => {
      const d = Math.hypot(me.x - x, me.y - y);
      if (d >= r) return;
      const a = d > 0.01 ? Math.atan2(me.y - y, me.x - x) : Math.PI / 2;
      me.x = x + Math.cos(a) * r;
      me.y = y + Math.sin(a) * r;
    };
    for (const n of nodes) if (!n.taken) push(n.x, n.y, 32);
    if (place?.kind === 'rest') push(FIRE.x, FIRE.y, 34);
    const friend = meeting();
    if (friend && !meetGone(friend)) push(MEET.x, MEET.y, 30);
    me.x = Math.max(ARENA.left + cfg.radius, Math.min(ARENA.right - cfg.radius, me.x));
    me.y = Math.max(ARENA.top + cfg.radius, Math.min(ARENA.bottom - cfg.radius, me.y));

    follow(dt);

    const exit = exits.find((e) => Math.abs(e.x - me.x) < 32 && me.y < EXIT_Y + 4);
    if (exit) fade = { at: now, to: exit, moved: false };
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    if (finished) return;
    notes = notes.filter((n) => now - n.at < 1100);
    flies = flies.filter((f) => now - f.at < 900);
    if (fight) {
      fight.update(dtMs, input, at);
      return;
    }
    controls.read(input, { bomb: setup.bombs > 0, pet: pet !== null });
    if (endAt !== null) {
      controls.take();
      if (now >= endAt) finish();
      return;
    }
    if (fade) {
      controls.take();
      if (!fade.moved && now - fade.at >= FADE_MS) {
        fade.moved = true;
        enter(fade.to);
      }
      if (now - fade.at >= FADE_MS * 2) fade = null;
      return;
    }
    walk(dtMs);
  }

  // ── 그리기 ──────────────────────────────────────────

  function drawExit(g: Ctx, e: Exit) {
    g.fillStyle = LAND[plan.theme].path;
    g.beginPath();
    g.moveTo(e.x - 22, ARENA.top - 16);
    g.lineTo(e.x + 22, ARENA.top - 16);
    g.lineTo(e.x + 30, ARENA.top + 64);
    g.lineTo(e.x - 30, ARENA.top + 64);
    g.fill();
  }

  function drawSign(g: Ctx, e: Exit) {
    const p = e.place;
    const bob = Math.sin(now / 300 + e.x) * 2;
    const y = ARENA.top + 8 + bob;
    const boss = p.kind === 'boss';
    const { find } = plan;
    if (find && p.kind === 'gather' && p.nodes.some((n) => n.itemId === find.itemId))
      drawGlow(g, e.x, y, 32, find.color, now);
    disc(g, e.x, y, 25, boss ? '#c92a2a' : '#7a5c2e');
    disc(g, e.x, y, 22, '#fff8e6');
    if (p.kind === 'fight' || p.kind === 'boss') {
      const foe = combat.enemies.find((f) => f.id === p.foeId);
      emojiAt(g, foe?.emoji ?? '❓', e.x, y + 1, 27);
      if (boss) emojiAt(g, '👑', e.x, y - 26, 20);
    } else if (p.kind === 'meet') {
      emojiAt(g, setup.meets[p.petId]!.duel.emoji, e.x, y + 1, 26);
      emojiAt(g, '❤️', e.x + 19, y - 16, 15);
    } else if (p.kind === 'gather')
      emojiAt(g, p.id === 'room.lost' ? '❗' : NODE_SIGN[p.art], e.x, y + 1, 26);
    else emojiAt(g, '🔥', e.x, y, 26);
    if ('rare' in p && p.rare && !boss) emojiAt(g, '✨', e.x + 20, y - 16, 17);
    // 위로 나가라는 화살촉
    g.fillStyle = 'rgba(90,65,25,0.75)';
    const ay = ARENA.top + 50 - ((now / 60) % 10);
    g.beginPath();
    g.moveTo(e.x - 9, ay + 7);
    g.lineTo(e.x, ay);
    g.lineTo(e.x + 9, ay + 7);
    g.lineTo(e.x, ay + 3.5);
    g.fill();
  }

  /** 발자국 읽기(M8-07d): 길마다 얻을 것, 아래에는 그다음 갈림길 */
  function drawTracks(g: Ctx) {
    if (!plan.tracks || exits.length === 0) return;
    const chip = (text: string, x: number, y: number) => {
      g.font = '15px system-ui, sans-serif';
      const w = g.measureText(text).width + 14;
      g.fillStyle = 'rgba(255,250,235,0.92)';
      g.beginPath();
      g.roundRect(x - w / 2, y - 12, w, 24, 12);
      g.fill();
      textAt(g, text, x, y, 15, '#3b2f1e');
    };
    for (const e of exits) chip(hidden(e.place), e.x, ARENA.top + 80);
    const next = plan.stages[stageIndex() + 1];
    if (next)
      chip(
        `👣 ${label('nextFork')} ${next.map(signOf).join(' ')}`,
        (ARENA.left + ARENA.right) / 2,
        ARENA.top + 110,
      );
  }

  function hidden(p: ExplorePlace): string {
    if (p.kind === 'rest') return `❤️ +${p.heal}`;
    if (p.kind === 'meet') return '🐾';
    const all = p.kind === 'gather' ? p.nodes.map((_, i) => i) : [0];
    const got = new Map<string, number>();
    for (const l of placeLoot(p, all)) got.set(l.itemId, (got.get(l.itemId) ?? 0) + l.qty);
    const rich = [...got].sort(([a], [b]) => Number(b === setup.rare) - Number(a === setup.rare));
    return rich
      .slice(0, 2)
      .map(([id, qty]) => `${itemOf(id).emoji}${qty}`)
      .join(' ');
  }

  function signOf(p: ExplorePlace): string {
    if (p.kind === 'rest') return '🔥';
    if (p.kind === 'meet') return setup.meets[p.petId]!.duel.emoji;
    if (p.kind === 'gather') return (p.rare ? '✨' : '') + NODE_SIGN[p.art];
    return (
      (p.kind === 'boss' ? '👑' : '') +
      (combat.enemies.find((f) => f.id === p.foeId)?.emoji ?? '❓')
    );
  }

  function drawNode(g: Ctx, n: Node, art: NodeArt, emoji: string, rare: boolean) {
    const jig = now - n.shakeAt < 200 ? Math.sin(now / 14) * 3 : 0;
    const x = n.x + jig;
    shadow(g, x, n.y + 15, 20);
    if (n.taken) {
      if (art === 'mushroom') disc(g, x, n.y + 13, 4, '#a99a7a');
      else if (art === 'bush') disc(g, x, n.y + 12, 7, '#6f8f4a');
      else {
        disc(g, x - 7, n.y + 12, 6, art === 'cache' ? '#8a5f36' : '#8f8a80');
        disc(g, x + 6, n.y + 13, 5, '#7d7970');
      }
      return;
    }
    if (art === 'mushroom') {
      disc(g, x - 11, n.y + 12, 8, LAND[plan.theme].bush[0]!);
      disc(g, x + 11, n.y + 12, 8, LAND[plan.theme].bush[1]!);
      emojiAt(g, emoji, x, n.y - 1, 30);
    } else if (art === 'cache') {
      // 나무 궤짝
      g.fillStyle = '#9a6a3c';
      g.strokeStyle = '#5f3f22';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(x - 19, n.y - 8, 38, 24, 4);
      g.fill();
      g.stroke();
      g.fillStyle = '#b98350';
      g.beginPath();
      g.roundRect(x - 21, n.y - 15, 42, 10, 4);
      g.fill();
      g.stroke();
      emojiAt(g, emoji, x, n.y + 4, 16);
    } else if (art === 'bush') {
      const c = LAND[plan.theme].bush;
      disc(g, x - 12, n.y + 4, 13, c[0]!);
      disc(g, x + 12, n.y + 4, 13, c[0]!);
      disc(g, x, n.y - 5, 16, c[1]!);
      emojiAt(g, emoji, x, n.y - 1, 17);
    } else {
      g.fillStyle = '#87827a';
      g.beginPath();
      g.moveTo(x - 20, n.y + 15);
      g.lineTo(x - 15, n.y - 8);
      g.lineTo(x - 2, n.y - 18);
      g.lineTo(x + 14, n.y - 9);
      g.lineTo(x + 20, n.y + 15);
      g.fill();
      emojiAt(g, emoji, x, n.y + 1, 17);
      if (n.hits > 0) {
        g.strokeStyle = '#3d3a35';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x - 4, n.y - 16);
        g.lineTo(x + 2, n.y - 6);
        g.lineTo(x - 5, n.y + 4);
        g.stroke();
      }
    }
    if (rare) emojiAt(g, '✨', x + 15, n.y - 16 + Math.sin(now / 200) * 2, 14);
  }

  function drawFire(g: Ctx) {
    const lit = canRest();
    shadow(g, FIRE.x, FIRE.y + 14, 26);
    g.strokeStyle = '#6d4526';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(FIRE.x - 18, FIRE.y + 14);
    g.lineTo(FIRE.x + 14, FIRE.y + 4);
    g.moveTo(FIRE.x + 18, FIRE.y + 14);
    g.lineTo(FIRE.x - 14, FIRE.y + 4);
    g.stroke();
    if (lit) {
      disc(g, FIRE.x, FIRE.y - 4, 46 + Math.sin(now / 120) * 3, 'rgba(255,190,80,0.22)');
      emojiAt(g, '🔥', FIRE.x, FIRE.y - 8 + Math.sin(now / 90), 34);
    } else if (now - healedAt < 1600) emojiAt(g, '💨', FIRE.x, FIRE.y - 14, 20);
  }

  /** 만난 동물: 머리 위에 하트와 좋아하는 것 */
  function drawMeet(g: Ctx) {
    const m = meeting();
    if (!m || meetGone(m)) return;
    const happy = now - giftAt < 1600;
    drawPet(g, m.duel.emoji, MEET.x, MEET.y, now, {
      face: me.x - MEET.x,
      size: 34,
      moving: happy,
    });
    const top = MEET.y - 36;
    drawHearts(g, MEET.x, top, m.bond + (gave() ? 1 : 0), m.need);
    if (gave()) return;
    // 생각 풍선
    const w = m.likes.length * 22 + 16;
    g.fillStyle = 'rgba(255,253,246,0.95)';
    g.strokeStyle = '#8d6b45';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(MEET.x - w / 2, top - 44, w, 30, 13);
    g.fill();
    g.stroke();
    disc(g, MEET.x + 8, top - 10, 3, '#fffdf6');
    m.likes.forEach((e, i) =>
      emojiAt(g, e, MEET.x + (i - (m.likes.length - 1) / 2) * 22, top - 28, 17),
    );
  }

  function drawHomeSign(g: Ctx) {
    const { x, y } = HOME_SIGN;
    shadow(g, x, y + 20, 12);
    g.fillStyle = '#6d4c2c';
    g.fillRect(x - 3, y - 4, 6, 24);
    g.fillStyle = '#a9794a';
    g.beginPath();
    g.moveTo(x - 27, y - 8);
    g.lineTo(x - 17, y - 19);
    g.lineTo(x + 26, y - 19);
    g.lineTo(x + 26, y + 3);
    g.lineTo(x - 17, y + 3);
    g.fill();
    textAt(g, label('home'), x + 3, y - 8, 12, '#fff', false);
  }

  function drawStages(g: Ctx) {
    const total = plan.stages.length;
    const gap = Math.min(34, 200 / total);
    const x0 = 180 - ((total - 1) * gap) / 2;
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x0, 22);
    g.lineTo(x0 + (total - 1) * gap, 22);
    g.stroke();
    const at = stageIndex() - 1;
    for (let i = 0; i < total; i++) {
      const x = x0 + i * gap;
      const boss = i === total - 1;
      disc(g, x, 22, i === at ? 9 : 7, i <= at ? '#ffd43b' : 'rgba(30,40,25,0.65)');
      if (boss) emojiAt(g, '👑', x, 21, 15);
    }
    g.fillStyle = '#fff';
    g.font = '700 14px system-ui, sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'right';
    g.fillText(`🎒 ${[...bag.values()].reduce((a, b) => a + b, 0)}`, 346, 22);
  }

  function drawButtons(g: Ctx) {
    const food = foods[0];
    const look = nearFire()
      ? { on: true, title: label('rest'), color: '#c0582b' }
      : nearPet()
        ? { on: !!nearPet()!.treat, title: label('give'), color: '#c2255c' }
        : nearHome()
          ? { on: true, title: label('leave'), color: '#2b8a3e' }
          : {
              on: !!food && hp < plan.maxHp,
              title: `${food?.emoji ?? '🍙'}${foods.length}`,
            };
    controls.draw(g, {
      attack: { on: true, title: label('attack') },
      dash: { on: now >= me.dashReadyAt, title: label('dash') },
      throw: { on: false, title: label('throw') },
      eat: look,
      ...(setup.bombs > 0 && { bomb: { on: false, title: `${cfg.bomb.emoji}${bombs}` } }),
      ...(pet && { pet: { on: true, title: pet.emoji } }),
    });
  }

  function hint(): string | null {
    if (endAt !== null) return label('cheer');
    if (nearFire()) return label('hintRest');
    const m = meeting();
    if (m && isNewFriend(m)) return label('hintFriend');
    if (m && gave()) return label('hintMore');
    if (m) return label(!m.treat ? 'hintNoTreat' : nearPet() ? 'hintGive' : 'hintMeet');
    if (nearHome()) return label('hintLeave');
    if (place?.kind === 'gather' && done.at(-1)!.length === 0)
      return label(
        {
          rock: 'hintRock',
          bush: 'hintBush',
          mud: 'hintBush',
          mushroom: 'hintMushroom',
          cache: 'hintCache',
        }[place.art],
      );
    if (place?.kind === 'rest' && canRest()) return label('hintFire');
    if (path.length === 0) return label('hintStart');
    if (path.length === 1) return label('hintNext');
    return null;
  }

  function render(g: Ctx, view: StageView) {
    if (fight) fight.render(g, view);
    else {
      drawField(g, view, plan.theme, stageIndex());
      drawRim(
        g,
        exits.map((e) => e.x),
      );
      for (const e of exits) drawExit(g, e);
      if (endAt === null) drawHomeSign(g);
      if (place?.kind === 'rest') drawFire(g);
      drawMeet(g);
      if (pet) drawPet(g, pet.emoji, petAt.x, petAt.y, now, { ...petAt, ribbon: pet.ribbon });
      const hero = () =>
        drawHero(g, { me, t: now, now, cfg, weapon, ...(endAt !== null && { cheer: true }) });
      const gather = place?.kind === 'gather' ? place : null;
      const order = nodes.map((n, i) => ({ n, i })).sort((a, b) => a.n.y - b.n.y);
      let drawn = false;
      for (const { n, i } of order) {
        if (!drawn && n.y > me.y) {
          hero();
          drawn = true;
        }
        const { itemId } = gather!.nodes[i]!;
        const { emoji } = itemOf(itemId);
        if (plan.find?.itemId === itemId && !n.taken)
          drawGlow(g, n.x, n.y - 4, 26, plan.find.color, now);
        drawNode(g, n, gather!.art, emoji, !!gather!.rare);
      }
      if (!drawn) hero();
      for (const e of exits) drawSign(g, e);
      drawTracks(g);
      drawAir(g, view, plan.theme, now);
      const h = hint();
      if (h) textAt(g, h, 206, ARENA.bottom - 14, 15, '#3b2f1e');
      drawStages(g);
      bar(g, 40, `${weapon.emoji} ${label('me')}`, hp, plan.maxHp, '#2f9e6e');
      drawButtons(g);
    }
    for (const f of flies) {
      const t = now - f.at;
      if (t < 0) continue;
      const k = Math.min(1, t / 900);
      const jump = Math.min(1, t / 400);
      const px = f.x + f.vx * jump;
      const py = f.y - Math.sin(jump * Math.PI) * 34;
      const pull = Math.max(0, (k - 0.5) * 2) ** 2;
      emojiAt(g, f.emoji, px + (me.x - px) * pull, py + (me.y - 8 - py) * pull, 20);
    }
    for (const n of notes) {
      const k = (now - n.at) / 1100;
      g.globalAlpha = Math.min(1, 2 - k * 2);
      textAt(g, n.text, n.x, Math.max(ARENA.top + 4, n.y - k * 24), n.size, n.color);
    }
    g.globalAlpha = 1;
    if (fade) {
      const k = (now - fade.at) / FADE_MS;
      g.fillStyle = `rgba(20,25,15,${Math.max(0, k < 1 ? k : 2 - k)})`;
      g.fillRect(0, 0, view.width, ARENA.bottom + 10);
    }
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      phase: fight ? 'fight' : endAt !== null ? 'cheer' : fade ? 'fade' : 'walk',
      kind: place?.kind ?? 'start',
      stage: stageIndex(),
      hp,
      foods: foods.length,
      bombs,
      me: { x: me.x, y: me.y },
      exits: exits.map((e) => ({ x: e.x, y: ARENA.top + 16, kind: e.place.kind })),
      nodes: nodes.map((n) => ({ x: n.x, y: n.y, taken: n.taken })),
      fire: FIRE,
      home: HOME_SIGN,
      meet: place?.kind === 'meet' ? { ...MEET, petId: place.petId, gave: gave() } : null,
      pet: pet?.id ?? null,
      duel: fight?.inspect?.() ?? null,
    }),
  };
}

export const exploreMinigame = defineMinigame<ExploreSetup, ExploreResult>(
  'job.explore',
  createExploreScene,
  { pad: true },
);
