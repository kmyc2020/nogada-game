/**
 * 전투 봇 (M5-01): 사람처럼 늦게 보고(반응 지연) 가끔 놓치며, 위험한 자리를 피하고 다가가 때린다.
 */
import {
  isCovered,
  ARENA,
  duelEnemy,
  duelResult,
  duelWeapon,
  foeMove,
  foeIsAway,
  foeIsCurled,
  canBurst,
  foeIsOpen,
  IDLE_INPUT,
  markOf,
  onSilk,
  startDuel,
  stepDuel,
  threats,
  type Threat,
  type DuelInput,
  type DuelPlan,
  type DuelResult,
  type DuelState,
} from '../src/core/duel';
import { createRng } from '../src/core/rng';

export interface DuelSkill {
  /** 위험을 보고 움직이기까지(ms) */
  reactMs: number;
  /** 위험을 알아채는 확률(위험마다 한 번 정한다) */
  notice: number;
  /** 몸 말기를 알아채고 멈추는가 */
  readsCurl: boolean;
  /** 구르기로 피하는가 */
  dashes: boolean;
  /** 빈틈에 모아치기를 섞는가 */
  heavy: boolean;
  /** 멀 때 돌을 던지는가 */
  throws: boolean;
}

export const DUEL_SKILLS = {
  /** 붙어서 치기만 한다 */
  masher: { reactMs: 1e9, notice: 0, readsCurl: false, dashes: false, heavy: false, throws: false },
  novice: {
    reactMs: 450,
    notice: 0.55,
    readsCurl: false,
    dashes: false,
    heavy: false,
    throws: false,
  },
  normal: { reactMs: 320, notice: 0.85, readsCurl: true, dashes: true, heavy: false, throws: true },
  expert: { reactMs: 220, notice: 0.98, readsCurl: true, dashes: true, heavy: true, throws: true },
} as const satisfies Record<string, DuelSkill>;

const STEP = 1000 / 60;
/** 이보다 긴 판은 끝나지 않는 것으로 본다 */
const MAX_MS = 180_000;
/** 고비 다섯짜리는 더 오래 싸운다(M8-11a) */
const LONG_MS = 480_000;

export const runDuel = (plan: DuelPlan, skill: DuelSkill): DuelResult =>
  duelResult(playDuel(plan, skill));

/** 끝까지 싸운 뒤의 상태(탐험 봇이 남은 체력·먹을 것을 이어 쓴다) */
export function playDuel(plan: DuelPlan, skill: DuelSkill): DuelState {
  const rng = createRng(plan.seed, 'duel-bot');
  const s = startDuel(plan);
  const weapon = duelWeapon(plan);
  const enemy = duelEnemy(plan);
  const me = plan.config.player;
  let dangerKey = '';
  let dangerAt = 0;
  let noticed = false;
  let held = 0;
  let cool = 0;
  /** 떨어지는 것·고리마다 처음 본 때와 알아챘는지 */
  const seen = new Map<number, { at: number; noticed: boolean }>();
  const seesHazard = (id: number) => {
    let v = seen.get(id);
    if (!v) seen.set(id, (v = { at: s.t, noticed: rng.chance(skill.notice) }));
    return v.noticed && s.t - v.at >= skill.reactMs;
  };

  const limit = duelEnemy(plan).peak ? LONG_MS : MAX_MS;
  while (s.outcome === 'playing' && s.t < limit) {
    const input: DuelInput = { ...IDLE_INPUT };
    const key = `${s.foe.phraseCount}:${s.foe.queue.length}:${s.foe.phase === 'windup' || s.foe.phase === 'act'}:${s.foe.bounces}:${s.foe.dive?.left}`;
    if (key !== dangerKey) {
      dangerKey = key;
      dangerAt = s.t;
      noticed = rng.chance(skill.notice);
    }
    const aware = noticed && s.t - dangerAt >= skill.reactMs;
    // 둔갑: 그림자를 알아봤으면 진짜에게, 아니면 가까운 것에게 간다. 터지기 직전에만 물러난다
    // 굳은 것은 껍질을 깨러 붙었다가, 못 깨겠으면 물러난다
    const acting = s.foe.phase === 'act' ? foeMove(plan, s).kind : null;
    const split = acting === 'split';
    const seek =
      (split || acting === 'crust') && s.t - s.foe.from < (s.foe.until - s.foe.from) * 0.72;
    // 숨은 동안에는 가운데서 기다린다
    const away = foeIsAway(s);
    const middle = { x: (ARENA.left + ARENA.right) / 2, y: (ARENA.top + ARENA.bottom) / 2 };
    const blind = split && !(aware && s.t - s.foe.from > skill.reactMs * 2);
    // 불씨가 기어 돌아가면 가까운 것부터 끈다
    const coal = noticed
      ? s.hazards
          .flatMap((h) => (h.kind === 'coal' && s.t > h.until ? [h] : []))
          .sort((a, b) => far(s, a) - far(s, b))[0]
      : undefined;
    // 여의주가 떠 있으면 먼저 깬다
    const orb = noticed ? s.hazards.find((h) => h.kind === 'orb') : undefined;
    const lamps = noticed ? s.hazards.find((h) => h.kind === 'lamps') : undefined;
    // 꺼진 등불은 가까운 것부터 켠다
    const lamp =
      lamps?.kind === 'lamps'
        ? lamps.lamps.filter((v) => !v.lit).sort((a, b) => far(s, a) - far(s, b))[0]
        : undefined;
    const goal = lamp ?? orb ?? (away ? middle : blind ? markOf(s) : (coal ?? s.foe));
    const flee = escape(
      plan,
      s,
      threats(plan, s).filter((th) =>
        'hazard' in th && th.hazard !== undefined ? seesHazard(th.hazard) : aware && !seek,
      ),
      skill.dashes,
    );
    const shot = noticed && skill.notice > 0 ? sidestep(s) : null;
    const size = lamp ? 6 : orb ? orb.r : goal === coal ? coal!.r : enemy.radius;
    const dist = far(s, goal) - size - me.radius;
    const curled =
      skill.readsCurl &&
      (foeIsCurled(plan, s) || (s.foe.phase === 'windup' && s.foe.queue[0] === 'move.curl'));
    cool -= STEP;
    if (flee) {
      [input.moveX, input.moveY] = flee.dir;
      // 맞기 바로 전이면 막고, 아직 멀었으면 구른다. 못 구르면 일찍이라도 든다
      const last = s.foe.phase === 'windup' && s.foe.until - s.t < me.guard.parryMs * 0.8;
      const block =
        !!plan.kit?.talents?.shield && s.t >= s.me.throwReadyAt && (last || s.t < s.me.dashReadyAt);
      if (skill.dashes && flee.urgent) {
        if (block) input.throw = true;
        else input.dash = !s.me.guard;
      }
      held = 0;
    } else if (shot) {
      [input.moveX, input.moveY] = shot;
      held = 0;
    } else {
      const reach = weapon.light.reach * 0.85;
      const toward = Math.atan2(goal.y - s.me.y, goal.x - s.me.x);
      const want = curled ? 70 : reach;
      if (dist > want) {
        // 고인 곳과 떨어질 자리는 돌아서 간다
        const bad = threats(plan, s).filter(
          (th) => th.kind === 'circle' && th.hazard !== undefined && seesHazard(th.hazard),
        );
        [input.moveX, input.moveY] = around(s, toward, bad);
      } else if (weapon.bow && !away && skill.notice > 0 && dist < weapon.bow.near + 25) {
        // 바짝 붙으면 약하니 물러나며 당긴다
        [input.moveX, input.moveY] = inward(s, toward + Math.PI);
      } else if (curled && dist < want - 15) {
        input.moveX = -Math.cos(toward);
        input.moveY = -Math.sin(toward);
      }
      // 거미줄을 밟았으면 헛치더라도 걷는다
      const canHit =
        (dist <= weapon.light.reach && !curled && (!away || !!orb || !!lamp)) ||
        (noticed && onSilk(s) && !curled);
      if (held > 0) {
        // 다 모았으면 뗀다
        input.attackHeld = held < me.chargeMs + 60;
        held = input.attackHeld ? held + STEP : 0;
      } else if (canHit && cool <= 0) {
        input.attackPressed = true;
        const left = s.foe.until - s.t;
        if (skill.heavy && foeIsOpen(plan, s) && left > weapon.light.duration + me.chargeMs + 250) {
          held = STEP - weapon.light.duration;
          input.attackHeld = true;
          held = 1;
        }
        // 활은 늘 끝까지 당긴다
        if (skill.notice > 0 && weapon.bow) {
          input.attackHeld = true;
          held = 1;
        }
        // 사람 손은 쉬지 않고 정확히 연타하지 못한다
        cool = weapon.light.duration + rng.range(40, 160);
      }
      if (held > 0 && s.me.swing) held = 1;
    }
    // 실에 걸렸으면 굴러서 끊는다
    if (skill.dashes && acting === 'yank' && s.t - s.foe.from > skill.reactMs) input.dash = true;
    if (
      skill.throws &&
      !plan.kit?.talents?.shield &&
      !flee &&
      !shot &&
      !curled &&
      dist > weapon.light.reach + 10
    )
      input.throw = true;
    // 적이 공격을 준비할 때 화약으로 끊는다
    if (skill.throws && aware && s.me.bombs > 0 && s.foe.phase === 'windup') input.bomb = true;
    // 동료 재주: 적이 공격을 준비하거나 웅크렸을 때
    if (s.pet && s.t >= s.pet.readyAt && (s.foe.phase === 'windup' || foeIsCurled(plan, s)))
      input.pet = true;
    if (canBurst(plan, s)) input.pet = true;
    if (s.me.hp <= s.me.maxHp * 0.45 && s.me.food > 0) input.eat = true;
    stepDuel(plan, s, STEP, input);
  }
  return s;
}

type Dir = [number, number];

/** 위험한 자리에 있으면 나가는 방향. 곧 터지면 urgent */
function escape(
  plan: DuelPlan,
  s: DuelState,
  list: Threat[],
  dashes: boolean,
): { dir: Dir; urgent: boolean } | null {
  const pad = plan.config.player.radius + 6;
  for (const th of list) {
    if (th.kind === 'flood') {
      // 등불을 켜는 동안은 하던 대로 하고, 곧 덮치면 켜진 쪽으로 간다
      if (th.lamps && (th.spots.length === 0 || th.progress < 0.72)) continue;
      const off = (v: { x: number; y: number }) => Math.hypot(v.x - s.me.x, v.y - s.me.y);
      const spot = th.spots.reduce((a, b) => (off(b) < off(a) ? b : a));
      // 떠도는 달빛은 안에 있기만 하면 하던 일을 한다
      if (th.moon && off(spot) < th.r * 0.7) continue;
      // 안에 들어섰으면 끝날 때까지 기다린다
      if (off(spot) < th.r * 0.5) return { dir: [0, 0], urgent: false };
      const a = Math.atan2(spot.y - s.me.y, spot.x - s.me.x);
      return { dir: [Math.cos(a), Math.sin(a)], urgent: th.progress > 0.8 && off(spot) > th.r };
    }
    if (th.kind === 'breath') {
      if (isCovered(s.me, th, th.spots, th.r * 0.6)) return { dir: [0, 0], urgent: false };
      // 가장 가까운 기둥의 뒤로 간다
      const back = th.spots
        .map((v) => {
          const a = Math.atan2(v.y - th.y, v.x - th.x);
          return { x: v.x + Math.cos(a) * th.r, y: v.y + Math.sin(a) * th.r };
        })
        .sort((a, b) => far(s, a) - far(s, b))[0]!;
      const a = Math.atan2(back.y - s.me.y, back.x - s.me.x);
      return { dir: [Math.cos(a), Math.sin(a)], urgent: th.progress > 0.8 && far(s, back) > 40 };
    }
    if (th.kind === 'wall') {
      const away = wallEscape(s, th, dashes);
      if (away) return away;
      continue;
    }
    if (th.kind === 'edge') {
      // 잠길 곳에서 안쪽으로 들어온다
      const deep = th.to + 14;
      const x = s.me.x < ARENA.left + deep ? 1 : s.me.x > ARENA.right - deep ? -1 : 0;
      const y = s.me.y < ARENA.top + deep ? 1 : s.me.y > ARENA.bottom - deep ? -1 : 0;
      if (x || y) return { dir: [x, y], urgent: false };
      continue;
    }
    if (th.kind === 'circle' && th.coal) continue;
    if (th.kind === 'tile') {
      const { x, y, w, h } = th.tile;
      const inside = (v: { x: number; y: number }, m: number) =>
        v.x > x - m && v.x < x + w + m && v.y > y - m && v.y < y + h + m;
      if (!th.next || !inside(s.me, 4)) continue;
      // 바로 다음에 터질 칸이면, 그 차례가 아닌 가장 가까운 옆으로 나간다
      const bad = list.filter((v) => v.kind === 'tile' && v.next && v.hazard === th.hazard);
      const out = [
        { x: x - 14, y: s.me.y },
        { x: x + w + 14, y: s.me.y },
        { x: s.me.x, y: y - 14 },
        { x: s.me.x, y: y + h + 14 },
      ]
        .filter(
          (v) =>
            v.x > ARENA.left &&
            v.x < ARENA.right &&
            v.y > ARENA.top &&
            v.y < ARENA.bottom &&
            !bad.some((b) => {
              if (b.kind !== 'tile') return false;
              const c = b.tile;
              return v.x > c.x && v.x < c.x + c.w && v.y > c.y && v.y < c.y + c.h;
            }),
        )
        .sort((a, b) => far(s, a) - far(s, b))[0];
      if (!out) continue;
      const a = Math.atan2(out.y - s.me.y, out.x - s.me.x);
      return { dir: [Math.cos(a), Math.sin(a)], urgent: th.progress > 0.92 && far(s, out) > 30 };
    }
    if (th.kind === 'ring' && th.inward) {
      const d = Math.hypot(s.me.x - th.x, s.me.y - th.y);
      if (d > th.r + 14) continue;
      const g = th.gaps[0]!;
      const a = Math.atan2(s.me.y - th.y, s.me.x - th.x);
      const near = Math.abs(th.r - d) < 26 && !th.soon;
      // 못 빠져나갔으면 닿기 직전에 밖으로 구른다
      if (near && dashes && s.t >= s.me.dashReadyAt)
        return { dir: [Math.cos(a), Math.sin(a)], urgent: true };
      const to = { x: th.x + Math.cos(g) * (th.r + 24), y: th.y + Math.sin(g) * (th.r + 24) };
      const way = Math.atan2(to.y - s.me.y, to.x - s.me.x);
      return { dir: [Math.cos(way), Math.sin(way)], urgent: false };
    }
    if (th.kind === 'ring') {
      const away = ringEscape(s, th, dashes);
      if (away) return away;
      continue;
    }
    if (th.kind === 'circle') {
      const d = Math.hypot(s.me.x - th.x, s.me.y - th.y);
      if (d > th.r + pad) continue;
      const a = d > 1 ? Math.atan2(s.me.y - th.y, s.me.x - th.x) : 0;
      return { dir: inward(s, a), urgent: th.progress > 0.6 && d < th.r };
    }
    const rx = s.me.x - th.x;
    const ry = s.me.y - th.y;
    const along = rx * th.dx + ry * th.dy;
    const across = rx * -th.dy + ry * th.dx;
    if (along < -10 || along > th.length || Math.abs(across) > th.half + pad) continue;
    let side = across >= 0 ? 1 : -1;
    // 벽 쪽이면 반대로 비킨다
    const ex = s.me.x - th.dy * side * 60;
    const ey = s.me.y + th.dx * side * 60;
    if (ex < ARENA.left || ex > ARENA.right || ey < ARENA.top || ey > ARENA.bottom) side = -side;
    return { dir: [-th.dy * side, th.dx * side], urgent: th.progress >= 0.75 };
  }
  return null;
}

/** 가려는 쪽 바로 앞이 위험하면 조금씩 틀어 돌아간다 */
function around(s: DuelState, toward: number, bad: Threat[]): Dir {
  for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
    const x = s.me.x + Math.cos(toward + turn) * 26;
    const y = s.me.y + Math.sin(toward + turn) * 26;
    if (bad.every((th) => th.kind !== 'circle' || Math.hypot(x - th.x, y - th.y) > th.r + 6))
      return [Math.cos(toward + turn), Math.sin(toward + turn)];
  }
  return [0, 0];
}

/** 다가오는 고리: 가까운 틈까지 걸어갈 수 있으면 걷고, 늦었으면 닿기 직전에 고리 쪽으로 구른다 */
function ringEscape(
  s: DuelState,
  th: Extract<Threat, { kind: 'ring' }>,
  dashes: boolean,
): { dir: Dir; urgent: boolean } | null {
  const d = Math.hypot(s.me.x - th.x, s.me.y - th.y);
  if (d < th.r - 8) return null;
  const a = Math.atan2(s.me.y - th.y, s.me.x - th.x);
  const turn = th.gaps
    .map((g) => Math.atan2(Math.sin(g - a), Math.cos(g - a)))
    .sort((p, q) => Math.abs(p) - Math.abs(q))[0]!;
  const need = Math.abs(turn) - th.half * 0.6;
  if (need <= 0) return null;
  const eta = ((d - th.r - 14) / th.speed) * 1000;
  if (dashes && !th.soon && eta < 60 && s.t >= s.me.dashReadyAt)
    return { dir: [-Math.cos(a), -Math.sin(a)], urgent: true };
  const side = Math.sign(turn);
  return { dir: [-Math.sin(a) * side, Math.cos(a) * side], urgent: false };
}

/** 밀려오는 장막: 가까운 쪽 틈으로 걷고, 못 닿겠으면 닿기 직전에 마주 구른다 */
function wallEscape(
  s: DuelState,
  th: Extract<Threat, { kind: 'wall' }>,
  dashes: boolean,
): { dir: Dir; urgent: boolean } | null {
  const mine = s.me.x * th.nx + s.me.y * th.ny;
  if (mine < th.at - 10) return null;
  const off = th.gap - (th.nx === 0 ? s.me.x : s.me.y);
  if (Math.abs(off) < th.half * 0.55) return null;
  const eta = ((mine - th.at - 14) / th.speed) * 1000;
  if (dashes && !th.soon && eta < 60 && s.t >= s.me.dashReadyAt)
    return { dir: [-th.nx, -th.ny], urgent: true };
  const side = Math.sign(off);
  return { dir: th.nx === 0 ? [side, 0] : [0, side], urgent: false };
}

const far = (s: DuelState, v: { x: number; y: number }) => Math.hypot(v.x - s.me.x, v.y - s.me.y);

/** 벽에 막히는 쪽이면 벽을 따라 돈다 */
function inward(s: DuelState, a: number): Dir {
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
    const x = s.me.x + Math.cos(a + turn) * 40;
    const y = s.me.y + Math.sin(a + turn) * 40;
    if (x > ARENA.left + 13 && x < ARENA.right - 13 && y > ARENA.top + 13 && y < ARENA.bottom - 13)
      return [Math.cos(a + turn), Math.sin(a + turn)];
  }
  return [Math.cos(a), Math.sin(a)];
}

/** 날아오는 것이 부딪힐 길이면 옆으로 */
function sidestep(s: DuelState): Dir | null {
  for (const shot of s.shots) {
    const v = Math.hypot(shot.vx, shot.vy);
    const dx = shot.vx / v;
    const dy = shot.vy / v;
    const rx = s.me.x - shot.x;
    const ry = s.me.y - shot.y;
    const along = rx * dx + ry * dy;
    const across = rx * -dy + ry * dx;
    if (along < 0 || along > 110 || Math.abs(across) > 20) continue;
    const side = across >= 0 ? 1 : -1;
    return [-dy * side, dx * side];
  }
  return null;
}
