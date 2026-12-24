/** M9-20b: 무기의 갈래와 합친 전설 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import type { PathKind } from '../data/schema';
import { IDLE_INPUT, startDuel, stepDuel, type DuelEvent, type DuelPlan } from './duel';
import { fighterOf } from './fighter';
import { pathFor, practice, withPath } from './paths';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { list, tiers } = data.gear.paths;
const base = combatOf(data.combat);
const STEP = 1000 / 60;

/** 곁(gap)에 선 적을 시각(ms)마다 그냥 치거나 모아친다 */
function fight(
  kind: PathKind | null,
  gap: number,
  opts: { heavy?: boolean; ms?: number; shot?: boolean; tier?: number },
) {
  const def = list.find((x) => x.kind === kind);
  const style = def?.style ?? 'style.sword';
  const config = withPath(base, def ? { def, tier: opts.tier ?? 1 } : null);
  const plan: DuelPlan = {
    config,
    seed: 'path',
    enemyId: 'foe.boar',
    weaponId: style,
    gearId: 'gear.good',
    foe: { hp: 9999, damage: 1 },
  };
  if (!config.gears.some((g) => g.id === plan.gearId)) plan.gearId = config.gears[0]!.id;
  const s = startDuel(plan);
  const r = config.enemies.find((e) => e.id === 'foe.boar')!.radius;
  s.foe.x = s.me.x;
  const y = s.me.y - gap - r - config.player.radius;
  s.foe.y = y;
  s.foe.phase = 'windup';
  s.foe.until = 1e9;
  if (opts.shot)
    s.shots.push({ x: s.me.x + 20, y: s.me.y - 20, vx: 0, vy: 0, damage: 5, emoji: '🌰' });
  const events: DuelEvent[] = [];
  const charge = config.player.chargeMs + 60;
  for (let t = 0; t < (opts.ms ?? 1500); t += STEP) {
    const held = opts.heavy ? t < charge : false;
    const attackPressed = !opts.heavy && Math.floor(t / STEP) % 6 === 0;
    // 밀려나도 제자리에 둔다
    s.foe.y = y;
    stepDuel(plan, s, STEP, { ...IDLE_INPUT, attackHeld: held, attackPressed });
    events.push(...s.events);
  }
  const hits = events.filter((e) => e.type === 'hit');
  return {
    s,
    events,
    hits,
    hurt: s.foe.maxHp - s.foe.hp,
    has: (type: string) => events.some((e) => e.type === type),
  };
}

describe('무기의 갈래(M9-20b)', () => {
  it('빠른 칼은 같은 동안 더 자주 베고 네 번째마다 한 번 더 벤다', () => {
    const [quick, plain] = [fight('flurry', 10, { ms: 3000 }), fight(null, 10, { ms: 3000 })];
    expect(quick.hits.length).toBeGreaterThan(plain.hits.length * 1.3);
    expect(quick.has('flurry')).toBe(true);
  });

  it('묵직한 칼은 모아치면 멀리 있는 적에게도 칼바람이 닿는다', () => {
    expect(fight('wave', 120, { heavy: true }).hits).toHaveLength(1);
    expect(fight(null, 120, { heavy: true }).hits).toHaveLength(0);
  });

  it('찌르는 창은 창끝으로 맞힐 때만 더 아프다', () => {
    const at = (gap: number) => fight('tip', gap, { ms: 400 }).hits[0]!;
    expect(at(60)).toMatchObject({ type: 'hit' });
    expect((at(60) as { amount: number }).amount).toBeGreaterThan(
      (at(5) as { amount: number }).amount,
    );
  });

  it('휘두르는 창은 날아오는 것을 쳐서 되돌린다', () => {
    const swept = fight('sweep', 150, { ms: 900, shot: true });
    expect(swept.has('swat')).toBe(true);
    expect(swept.hurt).toBeGreaterThan(0);
  });

  it('땅울림 방망이는 빗나가도 둘레의 적이 다친다', () => {
    expect(fight('quake', 90, { heavy: true }).hurt).toBeGreaterThan(0);
  });

  it('몰아치는 방망이는 여섯 번째에 휘청하게 하고, 단이 오르면 더 오래 멈춘다', () => {
    expect(fight('daze', 5, { ms: 3200 }).has('interrupt')).toBe(true);
    const def = list.find((x) => x.kind === 'daze')!;
    expect(def.power[2]).toBeGreaterThan(def.power[0]);
  });

  it('겹화살은 세 대가 나가고, 꿰뚫는 화살은 준비하던 것을 멈춘다', () => {
    const { hits } = fight('volley', 20, { heavy: true });
    expect(hits).toHaveLength(3);
    expect(fight('skewer', 100, { heavy: true }).has('interrupt')).toBe(true);
  });
});

function armed(): GameState {
  const s = createInitialState(data, { seed: 's', now: 0 });
  s.player.money = 10_000_000;
  s.player.gradeId = 'grade.g5';
  s.player.regionId = 'region.meonmul';
  s.tools.owned.push('tool.weapon.sword7', 'tool.weapon.club7', 'tool.weapon.bow7');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword7';
  return s;
}

describe('갈래 고르기와 익힘(M9-20b)', () => {
  it('들고 이긴 만큼 고른 갈래만 익고, 바꿔도 익힘은 남는다', () => {
    let s = reduce(armed(), { type: 'gear/path', pathId: 'path.sword_quick' }, data).state;
    expect(fighterOf(s, data)!.path).toMatchObject({ tier: 1 });
    s = structuredClone(s);
    while (pathFor(s, data, 'style.sword')!.tier < 2) practice(s, data, 'style.sword', 'boss');
    expect(s.gear.skill['path.sword_quick']).toBeGreaterThanOrEqual(tiers[1]);
    s = reduce(s, { type: 'gear/path', pathId: 'path.sword_heavy' }, data).state;
    expect(pathFor(s, data, 'style.sword')!.tier).toBe(1);
    s = reduce(s, { type: 'gear/path', pathId: 'path.sword_quick' }, data).state;
    expect(pathFor(s, data, 'style.sword')!.tier).toBe(2);
    expect(pathFor(s, data, 'style.club')).toBeNull();
  });
});

describe('전설 합치기(M9-20b)', () => {
  const [SWORD, CLUB, BOW] = ['tool.weapon.sword7', 'tool.weapon.club7', 'tool.weapon.bow7'];
  it('힘을 받으면 두 힘을 함께 내고, 내준 것은 못 들며, 나누면 그대로 돌아온다', () => {
    const s = armed();
    const one = reduce(s, { type: 'gear/fuse', toolId: SWORD!, guestId: CLUB! }, data).state;
    const { fang, flame } = fighterOf(one, data)!.talents;
    expect(Math.min(fang, flame)).toBeGreaterThan(0);
    expect(one.player.money).toBeLessThan(s.player.money);
    const hold = reduce(one, { type: 'tool/equip', toolId: CLUB! }, data);
    expect(hold.events[0]).toMatchObject({ type: 'action/rejected', reason: 'tool-lent' });
    // 이미 힘을 내준 것은 다른 것과 또 합치지 못한다
    const twice = reduce(one, { type: 'gear/fuse', toolId: BOW!, guestId: CLUB! }, data);
    expect(twice.events[0]).toMatchObject({ reason: 'tool-lent' });
    const back = reduce(one, { type: 'gear/fuse', toolId: SWORD!, guestId: null }, data).state;
    expect(fighterOf(back, data)!.talents.flame).toBe(0);
    expect(back.tools.owned).toContain(CLUB);
  });

  it('들고 있던 것이 힘을 내주면 받은 쪽으로 바꿔 든다', () => {
    const one = reduce(armed(), { type: 'gear/fuse', toolId: CLUB!, guestId: SWORD! }, data).state;
    expect(one.tools.equipped['slot.weapon']).toBe(CLUB);
  });
});
