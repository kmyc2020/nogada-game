import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  ARENA,
  duelResult,
  IDLE_INPUT,
  NO_TALENTS,
  startDuel,
  stepDuel,
  threats,
  type DuelInput,
  type DuelPlan,
  type DuelState,
  type DuelTalents,
} from './duel';

const config = getGameData().combat;
const STEP = 1000 / 60;
const planOf = (
  enemyId = 'foe.boar',
  weaponId = 'style.sword',
  gearId = 'gear.cheap',
): DuelPlan => ({
  config,
  seed: 't',
  enemyId,
  weaponId,
  gearId,
});
const run = (p: DuelPlan, s: DuelState, ms: number, input: Partial<DuelInput> = {}) => {
  const events = [];
  for (let t = 0; t < ms; t += STEP) {
    stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
    events.push(...s.events);
  }
  return events;
};
const press = (p: DuelPlan, s: DuelState, input: Partial<DuelInput>) =>
  stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });

/** 플레이어를 적 바로 아래에 세우고 적의 행동을 정한다 */
function facing(p: DuelPlan, move: string, phase: DuelState['foe']['phase'], ms = 5000, gap = 45) {
  const s = startDuel(p);
  s.foe.queue = [move];
  s.foe.phase = phase;
  s.foe.from = 0;
  s.foe.until = ms;
  s.me.x = s.foe.x;
  s.me.y = s.foe.y + gap;
  return s;
}

describe('실시간 전투 규칙', () => {
  it('같은 시드에 같은 조작이면 결과가 같다', () => {
    const p = planOf();
    const go = () => {
      const s = startDuel(p);
      run(p, s, 9000, { moveX: 0.4, attackPressed: true });
      return JSON.stringify(s);
    };
    expect(go()).toBe(go());
  });

  it('움직이면 정해진 빠르기로 가고 싸움터 밖으로 나가지 않는다', () => {
    const p = planOf();
    const s = startDuel(p);
    const { x } = s.me;
    run(p, s, 500, { moveX: 1 });
    expect(s.me.x - x).toBeCloseTo(config.player.speed * 0.5, -1);
    run(p, s, 4000, { moveX: 1, moveY: 1 });
    expect(s.me.x).toBeLessThanOrEqual(ARENA.right);
    expect(s.me.y).toBeLessThanOrEqual(ARENA.bottom);
  });

  it('닿는 거리에서 치면 피해가 들어가고, 멀면 헛친다', () => {
    const p = planOf();
    const near = facing(p, 'move.tusk', 'windup');
    press(p, near, { attackPressed: true });
    run(p, near, 200);
    expect(near.foe.maxHp - near.foe.hp).toBe(config.weapons[0]!.light.damage);
    const far = facing(p, 'move.tusk', 'windup', 5000, 150);
    press(p, far, { attackPressed: true });
    run(p, far, 200);
    expect(far.foe.hp).toBe(far.foe.maxHp);
  });

  it('빈틈에 때리면 피해가 배율만큼 커진다', () => {
    const p = planOf();
    const s = facing(p, 'move.snort', 'recover');
    press(p, s, { attackPressed: true });
    run(p, s, 200);
    expect(s.foe.maxHp - s.foe.hp).toBe(
      Math.round(config.weapons[0]!.light.damage * config.player.openMul),
    );
  });

  it('꾹 눌렀다 떼면 모아치기가 나가고, 짧게 누르면 한 번만 친다', () => {
    const p = planOf();
    const s = facing(p, 'move.snort', 'recover', 1e6, 200);
    press(p, s, { attackPressed: true, attackHeld: true });
    run(p, s, 1100, { attackHeld: true });
    const events = run(p, s, 60);
    expect(events).toContainEqual({ type: 'swing', heavy: true });
    const short = facing(p, 'move.snort', 'recover', 1e6, 200);
    press(p, short, { attackPressed: true, attackHeld: true });
    expect(run(p, short, 1500).filter((e) => e.type === 'swing')).toHaveLength(0);
  });

  it('구르는 동안에는 맞지 않고, 바로 또 구를 수 없다', () => {
    const p = planOf();
    const s = facing(p, 'move.tusk', 'windup', 60);
    press(p, s, { dash: true, moveX: 0.01 });
    run(p, s, 150);
    expect(s.hitsTaken).toBe(0);
    const until = s.me.dashReadyAt;
    press(p, s, { dash: true });
    expect(s.me.dashReadyAt).toBe(until);
  });

  it('맞을 자리를 미리 보여 주고, 그 자리에 있으면 맞고 비키면 안 맞는다', () => {
    const p = planOf();
    const stay = facing(p, 'move.tusk', 'windup', 300);
    expect(threats(p, stay)[0]).toMatchObject({ kind: 'circle', x: stay.foe.x, y: stay.foe.y });
    run(p, stay, 400);
    expect(stay.hitsTaken).toBe(1);
    const away = facing(p, 'move.tusk', 'windup', 300, 130);
    run(p, away, 400);
    expect(away.hitsTaken).toBe(0);
  });

  it('모든 큰 공격은 보고 걸어서 비켜날 시간이 있다', () => {
    for (const e of config.enemies)
      for (const m of e.moves) {
        if (m.kind === 'swipe' || m.kind === 'leap') {
          const seconds = (m.windup + (m.kind === 'leap' ? m.air : 0)) / 1000;
          // 가장 안쪽에서 나가야 하는 거리(후려치기는 적의 몸 밖에서 시작)
          const need =
            m.radius +
            config.player.radius * 0.7 -
            (m.kind === 'swipe' ? e.radius + config.player.radius : 0);
          expect(config.player.speed * seconds, m.id).toBeGreaterThan(need);
        }
        if (m.kind === 'charge' || m.kind === 'throw')
          expect(m.windup, m.id).toBeGreaterThanOrEqual(500);
      }
  });

  it('돌진은 벽에 박으면 비틀거린다', () => {
    const p = planOf();
    const s = facing(p, 'move.charge', 'windup', 850, 250);
    const events: string[] = [];
    for (let t = 0; t < 2400; t += STEP) {
      press(p, s, { moveX: 1 });
      events.push(...s.events.map((e) => e.type));
    }
    expect(events).toContain('wall');
    expect(s.foe.phase).toBe('stunned');
    expect(s.hitsTaken).toBe(0);
  });

  it('몸을 만 적을 치면 되레 찔리고, 창의 모아치기는 뚫는다', () => {
    const p = planOf('foe.hedgehog');
    const s = facing(p, 'move.curl', 'act');
    press(p, s, { attackPressed: true });
    run(p, s, 200);
    expect(s.hitsTaken).toBe(1);
    const q = planOf('foe.hedgehog', 'style.spear');
    const t = facing(q, 'move.curl', 'act');
    t.me.swing = { heavy: true, at: 0, dir: -Math.PI / 2, done: false };
    run(q, t, 200);
    expect(t.hitsTaken).toBe(0);
    expect(t.foe.maxHp - t.foe.hp).toBe(config.weapons[1]!.heavy.damage);
  });

  it('방망이 모아치기는 준비하던 적을 멈춰 세운다', () => {
    const p = planOf('foe.boar', 'style.club');
    const s = facing(p, 'move.charge', 'windup');
    s.me.swing = { heavy: true, at: 0, dir: -Math.PI / 2, done: false };
    expect(run(p, s, 250).some((e) => e.type === 'interrupt')).toBe(true);
    expect(s.foe.phase).toBe('stunned');
  });

  it('주먹밥은 다쳤을 때만, 가진 만큼만 먹는다', () => {
    const p = planOf();
    const s = startDuel(p);
    press(p, s, { eat: true });
    expect(s.me.food).toBe(config.food.count);
    s.me.hp = 5;
    press(p, s, { eat: true });
    expect(s.me.hp).toBe(5 + config.food.heal);
    s.me.food = 0;
    press(p, s, { eat: true });
    expect(s.me.hp).toBe(5 + config.food.heal);
  });

  it('돌은 멀리서도 맞고, 바로 또 던질 수 없다', () => {
    const p = planOf();
    const s = facing(
      p,
      p.config.enemies.find((e) => e.id === p.enemyId)!.moves[0]!.id,
      'gap',
      5000,
      220,
    );
    const events = run(p, s, 700, { throw: true });
    expect(events.filter((e) => e.type === 'throw')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'hit')).toHaveLength(1);
    expect(s.foe.hp).toBe(s.foe.maxHp - config.player.throw.damage);
    expect(s.rocks).toHaveLength(0);
  });

  it('쉬는 적을 돌로 맞히면 이번에는 회복하지 못한다', () => {
    const rest = (input: Partial<DuelInput>) => {
      const p = planOf('foe.raccoon');
      const s = facing(p, 'move.snack', 'recover', 900, 150);
      s.foe.hp = 100;
      press(p, s, input);
      return run(p, s, 1000).some((e) => e.type === 'foeHeal');
    };
    expect(rest({})).toBe(true);
    expect(rest({ throw: true })).toBe(false);
  });

  it('쓰러지면 끝나고, 그 뒤로는 바뀌지 않는다', () => {
    const p = planOf();
    const s = facing(p, 'move.tusk', 'windup', 100);
    s.me.hp = 1;
    run(p, s, 300);
    expect(duelResult(s)).toMatchObject({ outcome: 'lost', hp: 0 });
    const { t } = s;
    run(p, s, 300);
    expect(s.t).toBe(t);
  });

  describe('탐험에서 이어 온 상태(kit)', () => {
    const kitted = (over: Partial<NonNullable<DuelPlan['kit']>> = {}): DuelPlan => ({
      ...planOf(),
      kit: {
        hp: 30,
        maxHp: 80,
        attackMul: 2,
        foods: [
          { emoji: '🍵', heal: 40 },
          { emoji: '🍙', heal: 20 },
        ],
        bombs: 1,
        ...over,
      },
    });

    it('체력·먹을 것을 이어 쓰고, 챙긴 순서대로 먹는다', () => {
      const p = kitted();
      const s = startDuel(p);
      expect([s.me.hp, s.me.maxHp, s.me.food]).toEqual([30, 80, 2]);
      press(p, s, { eat: true });
      expect(s.me.hp).toBe(70);
      press(p, s, { eat: true });
      expect(s.me.hp).toBe(80);
      expect(s.me.food).toBe(0);
    });

    it('적의 체력·피해 배율이 들어간다', () => {
      const weak: DuelPlan = { ...kitted(), foe: { hp: 0.5, damage: 0.5 } };
      expect(startDuel(weak).foe.maxHp).toBe(Math.round(startDuel(planOf()).foe.maxHp / 2));
    });

    it('화약은 가진 만큼만 던지고, 준비하던 적을 멈춰 세우며 크게 다치게 한다', () => {
      const p = kitted();
      const s = facing(p, startDuel(p).foe.queue[0]!, 'windup');
      const hp = s.foe.hp;
      press(p, s, { bomb: true });
      expect(s.me.bombs).toBe(0);
      const events = run(p, s, 600, { bomb: true });
      expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['blast', 'hit']));
      expect(events.filter((e) => e.type === 'blast')).toHaveLength(1);
      expect(s.foe.phase).toBe('stunned');
      expect(hp - s.foe.hp).toBe(config.player.bomb.damage * 2);
    });
  });

  describe('내 스탯의 재주(M8-07b)', () => {
    const withTalents = (talents: Partial<DuelTalents>, foe = 'foe.boar'): DuelPlan => ({
      ...planOf(foe),
      kit: {
        hp: 100,
        maxHp: 100,
        attackMul: 1,
        foods: [],
        bombs: 0,
        talents: { ...NO_TALENTS, ...talents },
      },
    });

    it('두 번 구르기: 이어서 두 번 구르고 나서야 기다린다', () => {
      const p = withTalents({ dashes: 1 });
      const s = facing(p, 'move.snort', 'recover', 1e6, 200);
      const { ms, cooldownMs } = config.player.dash;
      const rolls = run(p, s, cooldownMs * 0.8, { dash: true, moveX: 1 }).filter(
        (x) => x.type === 'dash',
      );
      expect(rolls).toHaveLength(2);
      expect(ms * 2).toBeLessThan(cooldownMs * 0.8);
      const one = facing(planOf(), 'move.snort', 'recover', 1e6, 200);
      const single = run(planOf(), one, cooldownMs * 0.8, { dash: true, moveX: 1 });
      expect(single.filter((x) => x.type === 'dash')).toHaveLength(1);
    });

    it('날램: 구르기가 더 빨리 돌아온다', () => {
      const at = (cooldown: number) => {
        const p = withTalents({ cooldown });
        const s = facing(p, 'move.snort', 'recover', 1e6, 200);
        press(p, s, { dash: true });
        return s.me.dashReadyAt - s.t;
      };
      expect(at(0.5)).toBeCloseTo(at(1) / 2);
    });

    it('묵직한 돌팔매: 돌에 맞으면 준비 동작이 늦어진다', () => {
      const p = withTalents({ stoneDelay: 500 });
      const s = facing(p, 'move.tusk', 'windup', 5000, 90);
      const { until } = s.foe;
      const e = run(p, s, 600, { throw: true });
      expect(e.some((x) => x.type === 'falter')).toBe(true);
      expect(s.foe.until).toBe(until + 500);
    });

    it('모아치기 메아리: 절반의 힘으로 한 번 더 들어간다', () => {
      const p = withTalents({ heavyEcho: 0.5 });
      const s = facing(p, 'move.snort', 'recover', 1e6);
      run(p, s, 1500, { attackHeld: true });
      const hits = run(p, s, 1200).flatMap((e) => (e.type === 'hit' && e.heavy ? [e.amount] : []));
      expect(hits).toHaveLength(2);
      expect(hits[1]! / hits[0]!).toBeCloseTo(0.5, 1);
    });

    it('흐름 끊기: 못 끊던 무기의 모아치기도 준비 동작을 끊는다', () => {
      const stopped = (heavyStop: number) => {
        const p = withTalents({ heavyStop });
        const s = facing(p, 'move.tusk', 'windup', 1e6);
        run(p, s, 1500, { attackHeld: true });
        return run(p, s, 600).some((e) => e.type === 'interrupt');
      };
      expect(stopped(0)).toBe(false);
      expect(stopped(800)).toBe(true);
    });

    it('구르며 베기: 한 번 구를 때 한 번 벤다', () => {
      const p = withTalents({ dashCut: 1 });
      const s = facing(p, 'move.snort', 'recover', 1e6, 60);
      const e = run(p, s, config.player.dash.ms, { dash: true, moveY: -1 });
      expect(e.filter((x) => x.type === 'hit')).toHaveLength(1);
    });

    it('틈새 치기: 구르기로 흘리면 다음 한 대만 두 배다', () => {
      const p = withTalents({ counter: 1 });
      const s = facing(p, 'move.tusk', 'windup', 40);
      const e = run(p, s, 300, { dash: true });
      expect(e.some((x) => x.type === 'flow')).toBe(true);
      expect(s.me.hp).toBe(100);
      s.foe.phase = 'recover';
      s.foe.queue = ['move.snort'];
      s.foe.until = 1e9;
      s.me.x = s.foe.x;
      s.me.y = s.foe.y + 45;
      const hits = run(p, s, 1500, { attackPressed: true }).flatMap((x) =>
        x.type === 'hit' ? [x.amount] : [],
      );
      // 정수로 어림해 1쯤 어긋난다
      expect(Math.abs(hits[0]! - hits[1]! * 2)).toBeLessThanOrEqual(1);
    });

    it('오뚝이: 싸움마다 한 번 일어나고, 두 번째는 쓰러진다', () => {
      const p = withTalents({ endure: 0.3 });
      p.kit!.hp = 1;
      const s = facing(p, 'move.tusk', 'windup', 60);
      const e = run(p, s, 400);
      expect(e.some((x) => x.type === 'rise')).toBe(true);
      expect(s.outcome).toBe('playing');
      expect(s.me.hp).toBe(30);
      s.me.hp = 1;
      s.me.safeUntil = 0;
      s.me.x = s.foe.x;
      s.me.y = s.foe.y + 45;
      s.foe.queue = ['move.tusk'];
      s.foe.phase = 'windup';
      s.foe.until = s.t + 60;
      run(p, s, 400);
      expect(s.outcome).toBe('lost');
    });

    it('버티는 다리: 맞아도 모으던 힘이 남고 밀려나지 않는다', () => {
      const held = (steady: boolean) => {
        const p = withTalents({ steady });
        const s = facing(p, 'move.tusk', 'windup', 300);
        const e = run(p, s, 420, { attackHeld: true });
        expect(e.some((x) => x.type === 'hurt')).toBe(true);
        return {
          charging: s.me.chargeAt !== null && s.t - s.me.chargeAt > 300,
          kx: s.me.kx,
          ky: s.me.ky,
        };
      };
      expect(held(true)).toEqual({ charging: true, kx: 0, ky: 0 });
      expect(held(false).charging).toBe(false);
    });
  });
});

describe('사냥꾼 비법(M8-08d)', () => {
  const kit = { hp: 100, maxHp: 100, attackMul: 1, foods: [], bombs: 0 };
  const hunter = (enemyId: string, crafts: { trap?: boolean; vital?: boolean }): DuelPlan => ({
    ...planOf(enemyId),
    kit: { ...kit, ...crafts },
  });

  it('덫은 시작한 자리에 하나 놓이고, 밟은 적은 발이 묶여 빈틈이 된다', () => {
    expect(startDuel(hunter('foe.boar', {})).trap).toBeNull();
    const p = hunter('foe.boar', { trap: true });
    const s = facing(p, 'move.charge', 'windup');
    expect(s.trap).not.toBeNull();
    [s.foe.x, s.foe.y] = [s.trap!.x, s.trap!.y];
    s.me.y = s.foe.y - 60;
    press(p, s, {});
    expect(s.events.map((e) => e.type)).toContain('trapped');
    expect(s.foe.phase).toBe('stunned');
    expect(s.trap).toBeNull();
    press(p, s, { attackPressed: true });
    expect(run(p, s, 300).find((e) => e.type === 'hit')).toMatchObject({ open: true });
  });

  it('뛰어넘는 적은 덫을 밟지 않는다', () => {
    const p = hunter('foe.toad', { trap: true });
    const s = startDuel(p);
    const { moves } = config.enemies.find((e) => e.id === 'foe.toad')!;
    s.foe.queue = [moves.find((m) => m.kind === 'leap')!.id];
    s.foe.phase = 'act';
    [s.foe.sx, s.foe.tx, s.foe.x] = [s.trap!.x, s.trap!.x, s.trap!.x];
    [s.foe.sy, s.foe.ty, s.foe.y] = [s.trap!.y, s.trap!.y, s.trap!.y];
    press(p, s, {});
    expect(s.trap).not.toBeNull();
  });

  it('고비가 있는 적은 체력이 크게 줄 때마다 급소가 보이고, 그쪽에서 쳐야 주저앉는다', () => {
    const p = hunter('foe.boar', { vital: true });
    const at = (turn: number) => {
      const s = facing(p, 'move.charge', 'windup');
      s.foe.x = (ARENA.left + ARENA.right) / 2;
      s.foe.y = (ARENA.top + ARENA.bottom) / 2;
      [s.me.x, s.me.y] = [s.foe.x, s.foe.y + 45];
      s.foe.hp = s.foe.maxHp * 0.6;
      press(p, s, {});
      expect(s.vitals).toBe(1);
      const dir = s.vital!.dir + turn;
      [s.me.x, s.me.y] = [s.foe.x + Math.cos(dir) * 45, s.foe.y + Math.sin(dir) * 45];
      press(p, s, { attackPressed: true });
      return { s, events: run(p, s, 300).map((e) => e.type) };
    };
    const right = at(0);
    expect(right.events).toContain('vital');
    expect(right.s.foe.phase).toBe('stunned');
    expect(at(Math.PI).events).not.toContain('vital');
    // 두 번째 고비에 한 번 더, 때를 놓치면 사라진다
    right.s.foe.hp = 1;
    press(p, right.s, {});
    expect(right.s.vitals).toBe(2);
    right.s.me.safeUntil = 1e9;
    run(p, right.s, config.player.vital.ms + 50);
    expect(right.s.vital).toBeNull();
    // 고비가 없는 적에게는 보이지 않는다
    const plain = hunter('foe.raccoon', { vital: true });
    const s = facing(plain, 'move.scratch', 'recover');
    s.foe.hp = 1;
    press(plain, s, {});
    expect(s.vital).toBeNull();
  });
});
