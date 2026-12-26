import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import {
  ARENA,
  duelEnemy,
  duelResult,
  foeIsAway,
  foeIsOpen,
  IDLE_INPUT,
  isSwallowed,
  markOf,
  NO_TALENTS,
  startDuel,
  stepDuel,
  threats,
  type DuelInput,
  type DuelPlan,
  type DuelState,
  type DuelTalents,
  webLinks,
  withTrait,
} from './duel';

const config = combatOf(getGameData().combat);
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

  it('구르기를 조금 일찍 눌러도 되는 순간에 저절로 구른다', () => {
    const p = planOf();
    const s = facing(p, 'move.snort', 'recover', 1e6, 200);
    press(p, s, { dash: true, moveX: 1 });
    run(p, s, s.me.dashReadyAt - s.t - 150);
    press(p, s, { dash: true, moveX: 1 });
    expect(run(p, s, 200).filter((e) => e.type === 'dash')).toHaveLength(1);
    // 너무 일찍 누른 것은 잊는다
    run(p, s, s.me.dashReadyAt - s.t - 400);
    press(p, s, { dash: true });
    expect(run(p, s, 500).filter((e) => e.type === 'dash')).toHaveLength(0);
  });

  it('마우스로 겨누면 그쪽을 치고, 겨누지 않으면 알아서 적을 친다', () => {
    const p = planOf();
    const hits = (aim?: number) => {
      const s = facing(p, 'move.snort', 'recover', 1e6, 45);
      press(p, s, { attackPressed: true, ...(aim !== undefined && { aim }) });
      const dir = s.me.swing!.dir;
      return { dir, hit: run(p, s, 200).some((e) => e.type === 'hit') };
    };
    // 적은 바로 위에 있다
    const up = -Math.PI / 2;
    expect(hits()).toEqual({ dir: up, hit: true });
    expect(hits(Math.PI / 2)).toEqual({ dir: Math.PI / 2, hit: false });
    // 조금 빗나가게 겨누면 적 쪽으로 맞춰 준다
    expect(hits(up + 0.3)).toEqual({ dir: up, hit: true });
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
        // 떨어지는 것: 한가운데 있어도 떨어지기 전에 걸어 나간다
        if (m.kind === 'rain')
          expect((config.player.speed * m.delay) / 1000, m.id).toBeGreaterThan(
            m.radius + config.player.radius * 0.7,
          );
        // 고리: 붙어 있을 때 틈까지, 그리고 겹과 겹 사이에 다음 틈까지 걸어간다
        if (m.kind === 'ring') {
          const near = e.radius + config.player.radius + 20;
          const walk = ((m.turn - m.gap / 2) * Math.PI * near) / 180;
          expect((config.player.speed * m.windup) / 1000, m.id).toBeGreaterThan(walk);
          if (m.rings > 1)
            expect((config.player.speed * m.every) / 1000, m.id).toBeGreaterThan(
              (m.turn * Math.PI * near) / 180,
            );
        }
        // 도는 줄기: 곁에 붙으면 걷는 빠르기로 같이 돌 수 있다
        if (m.kind === 'spin')
          expect(config.player.speed, m.id).toBeGreaterThan(
            ((m.turn * Math.PI) / 180) * (e.radius + config.player.radius + 20) * 1.2,
          );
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

    it('모아치기 불길: 헛쳐도 땅에 남아 그 자리에 선 적을 태우고, 비키면 안 탄다', () => {
      const p = withTalents({ flame: 0.1 });
      const burns = (away: boolean) => {
        const s = facing(p, 'move.snort', 'recover', 1e6);
        run(p, s, 1500, { attackHeld: true });
        run(p, s, 300);
        expect(s.me.flames).toHaveLength(1);
        if (away) s.foe.x += s.foe.x > 200 ? -170 : 170;
        const e = run(p, s, 4000);
        expect(s.me.flames).toHaveLength(0);
        return e.filter((x) => x.type === 'hit' && x.burn).length;
      };
      expect(burns(false)).toBeGreaterThanOrEqual(5);
      expect(burns(true)).toBe(0);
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

describe('떨어뜨리기·고리·돌리기와 고비(M8-10d)', () => {
  /** 적이 그 행동을 막 시작하는 순간에 세우고, 손을 뗀 뒤 다음 행동은 오지 않게 한다 */
  const cast = (enemyId: string, move: string, gap = 90, x?: number) => {
    const p = planOf(enemyId, 'style.sword', 'gear.fine');
    const s = facing(p, move, 'windup', 0, gap);
    if (x) s.me.x = x;
    const m = config.enemies.find((e) => e.id === enemyId)!.moves.find((x) => x.id === move)!;
    press(p, s, {});
    if (s.foe.phase !== 'act') s.foe.until = 1e9;
    return { p, s, m };
  };

  it('쫓아오며 떨어지는 것은 서 있으면 맞고, 계속 걸으면 안 맞는다', () => {
    const still = cast('foe.rooster_chief', 'move.feather_rain');
    run(still.p, still.s, 3000);
    expect(still.s.hitsTaken).toBeGreaterThanOrEqual(2);
    expect(still.s.hazards).toEqual([]);
    const walk = cast('foe.rooster_chief', 'move.feather_rain', 90, ARENA.left + 20);
    run(walk.p, walk.s, 2000, { moveX: 1 });
    expect(walk.s.hitsTaken).toBe(0);
  });

  it('떨어진 자리에 고이면 밟을 때 다치고, 시간이 지나면 마른다', () => {
    const { p, s, m } = cast('foe.octopus_storm', 'move.ink_pool');
    if (m.kind !== 'rain') throw new Error('떨어뜨리기가 아닙니다');
    run(p, s, m.delay + 100);
    const pool = s.hazards.find((h) => h.kind === 'pool')!;
    expect(pool.damage).toBeLessThan(m.damage);
    s.me.safeUntil = 0;
    const hits = s.hitsTaken;
    run(p, s, 100);
    expect(s.hitsTaken).toBe(hits + 1);
    run(p, s, m.every * m.count + m.delay + m.stay! + 500, { moveX: 1 });
    expect(s.hazards).toEqual([]);
  });

  it('고리는 틈에 서면 지나가고, 틈 밖이면 한 겹에 한 번 맞고, 구르면 넘는다', () => {
    const at = (offset: number, dash = false) => {
      const { p, s } = cast('foe.crab_general', 'move.quake');
      const h = s.hazards[0]!;
      if (h.kind !== 'ring') throw new Error('고리가 아닙니다');
      const a = h.gaps[0]! + offset;
      s.me.x = s.foe.x + Math.cos(a) * 90;
      s.me.y = s.foe.y + Math.sin(a) * 90;
      for (let t = 0; t < 2500; t += STEP) {
        const r = 25 + (h.speed * (s.t - h.born)) / 1000;
        // 고리가 코앞에 왔을 때 고리 쪽으로 구른다
        const roll = dash && r > 66;
        press(p, s, roll ? { dash: true, moveX: -Math.cos(a), moveY: -Math.sin(a) } : {});
        if (roll) dash = false;
      }
      return s.hitsTaken;
    };
    expect(at(0)).toBe(0);
    expect(at(Math.PI / 2)).toBe(1);
    expect(at(Math.PI / 2, true)).toBe(0);
  });

  it('다음 겹의 틈은 퍼지기 전에 미리 보인다', () => {
    const { p, s, m } = cast('foe.turtle_elder', 'move.ripple');
    if (m.kind !== 'ring') throw new Error('고리가 아닙니다');
    run(p, s, m.every - 200);
    const rings = threats(p, s).filter((th) => th.kind === 'ring');
    expect(rings.map((th) => th.soon)).toEqual([false, true]);
    expect(rings[0]!.gaps).not.toEqual(rings[1]!.gaps);
  });

  it('도는 줄기는 가만히 있으면 맞고, 줄기 끝 밖에 있으면 안 맞는다', () => {
    const near = cast('foe.hedgehog_elder', 'move.whirl', 60);
    run(near.p, near.s, 2000);
    expect(near.s.hitsTaken).toBeGreaterThan(0);
    const far = cast('foe.hedgehog_elder', 'move.whirl', 150);
    run(far.p, far.s, 2000);
    expect(far.s.hitsTaken).toBe(0);
  });

  it('고비에 들어서면 여는 공격을 한 번 하고, 그 뒤로 그 고비의 묶음을 쓴다', () => {
    const boar = config.enemies.find((e) => e.id === 'foe.boar')!;
    const only = (move: string) => [{ weight: 1, moves: [move] }];
    const staged = {
      ...config,
      enemies: [
        {
          ...boar,
          phrases: only('move.tusk'),
          rage: { below: 0.6, enter: ['move.stomp'], phrases: only('move.recharge') },
          last: { below: 0.3, enter: ['move.charge'], phrases: only('move.snort') },
        },
      ],
    };
    const p = { ...planOf(), config: staged };
    const s = startDuel(p);
    const next = (left: number) => {
      s.foe.hp = Math.round(s.foe.maxHp * left);
      s.foe.phase = 'recover';
      s.foe.until = 0;
      press(p, s, {});
      return [s.foe.stage, s.foe.queue[0]];
    };
    expect(next(0.9)).toEqual([0, 'move.tusk']);
    expect(next(0.5)).toEqual([1, 'move.stomp']);
    expect(s.events).toContainEqual({ type: 'rage', last: false });
    expect(next(0.5)).toEqual([1, 'move.recharge']);
    // 한꺼번에 크게 다쳐도 고비는 차례로 온다
    expect(next(0.1)).toEqual([2, 'move.charge']);
    expect(s.events).toContainEqual({ type: 'rage', last: true });
    expect(next(0.1)).toEqual([2, 'move.snort']);
  });
});

describe('큰 사냥의 공격(M8-06a)', () => {
  const p = planOf('foe.ember_fox', 'style.sword', 'gear.fine');
  const fox = config.enemies.find((e) => e.id === 'foe.ember_fox')!;
  const moveOf = (id: string) => fox.moves.find((m) => m.id === id)!;
  /** 그 행동을 막 시작한 순간 */
  const cast = (move: string) => {
    const s = facing(p, move, 'windup', 0, 150);
    press(p, s, {});
    return s;
  };

  it('둔갑: 저마다 제 자리에 서고, 겨누는 것은 가장 가까운 것이다', () => {
    const s = cast('move.split');
    expect(s.foe.phase).toBe('act');
    expect(s.foe.twins).toHaveLength(2);
    const twin = s.foe.twins[0]!;
    Object.assign(s.me, { x: twin.x, y: twin.y + 50 });
    expect(markOf(s)).toBe(twin);
    Object.assign(s.me, { x: s.foe.x, y: s.foe.y + 50 });
    expect(markOf(s)).toBe(s.foe);
  });

  it('둔갑: 진짜를 치면 가짜가 사라지고 주저앉으며, 그 한 대부터 빈틈이다', () => {
    const s = cast('move.split');
    Object.assign(s.me, { x: s.foe.x, y: s.foe.y + 45 });
    const events = run(p, s, 400, { attackPressed: true });
    expect(events.map((e) => e.type)).toContain('unmask');
    expect(events.find((e) => e.type === 'hit')).toMatchObject({ open: true });
    expect(s.foe).toMatchObject({ phase: 'stunned', twins: [] });
  });

  it('둔갑: 가짜를 치면 사라지고 그 자리가 터진다. 물러나면 안 맞는다', () => {
    for (const stay of [true, false]) {
      const s = cast('move.split');
      const twin = s.foe.twins[0]!;
      Object.assign(s.me, { x: twin.x, y: twin.y + 45 });
      const { hp } = s.me;
      const foeHp = s.foe.hp;
      for (let t = 0; s.foe.twins.length > 1 && t < 600; t += 16)
        press(p, s, { attackPressed: t === 0 });
      expect(s.foe.twins).toHaveLength(1);
      if (!stay) s.me.y += 60;
      run(p, s, 700);
      expect(s.foe.hp).toBe(foeHp);
      if (stay) expect(s.me.hp).toBeLessThan(hp);
      else expect(s.me.hp).toBe(hp);
    }
  });

  it('둔갑: 끝까지 못 찾으면 가까이 있던 것에게 덴다', () => {
    const s = cast('move.split');
    Object.assign(s.me, { x: s.foe.x, y: s.foe.y + 45 });
    const { hp } = s.me;
    run(p, s, 3_100);
    expect(s.me.hp).toBeLessThan(hp);
    expect(s.foe.twins).toEqual([]);
  });

  it('온통 덮기: 보이는 자리 안에 서면 멀쩡하고, 밖에 있으면 덴다', () => {
    const move = moveOf('move.blaze');
    if (move.kind !== 'flood') throw new Error('온통 덮기가 아닙니다');
    for (const inside of [true, false]) {
      const s = cast(move.id);
      const { hp } = s.me;
      for (let i = 0; i < move.waves; i++) {
        const th = threats(p, s).find((v) => v.kind === 'flood');
        if (th?.kind !== 'flood') throw new Error('멀쩡한 자리가 안 보입니다');
        expect(th.spots).toHaveLength(move.safe);
        const at = inside ? th.spots[0]! : { x: ARENA.left + 14, y: ARENA.top + 14 };
        for (let t = 0; t < move.every; t += 1000 / 60) {
          Object.assign(s.me, { x: at.x, y: at.y });
          press(p, s, {});
        }
        Object.assign(s.me, { x: at.x, y: at.y });
        press(p, s, {});
      }
      if (inside) expect(s.me.hp).toBe(hp);
      else expect(s.me.hp).toBeLessThan(hp);
    }
  });

  it('온통 덮기: 다음 자리는 앞의 자리에서 걸어서 닿는다', () => {
    const move = moveOf('move.blaze');
    if (move.kind !== 'flood') throw new Error('온통 덮기가 아닙니다');
    const walk = (config.player.speed * (move.every - 400)) / 1000 + move.radius;
    for (let seed = 0; seed < 40; seed++) {
      const q = { ...p, seed: `flood${seed}` };
      const s = facing(q, move.id, 'windup', 0, 150);
      press(q, s, {});
      const waves = s.hazards.flatMap((h) => (h.kind === 'flood' ? [h.spots] : []));
      expect(waves).toHaveLength(move.waves);
      // 어느 자리에 섰든 다음 자리 가운데 하나에는 닿는다
      const near = (a: { x: number; y: number }, to: (typeof waves)[number]) =>
        Math.min(...to.map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
      expect(near(s.me, waves[0]!)).toBeLessThan(walk);
      for (let i = 1; i < waves.length; i++)
        for (const a of waves[i - 1]!) expect(near(a, waves[i]!)).toBeLessThan(walk);
    }
  });

  it('급소: 둔갑한 진짜를 급소 쪽에서 쳐도 더 오래 주저앉고, 덮던 불은 함께 멎는다', () => {
    const s = cast('move.split');
    const move = moveOf('move.split');
    if (move.kind !== 'split') throw new Error('둔갑이 아닙니다');
    Object.assign(s.me, { x: s.foe.x, y: s.foe.y + 45 });
    s.vital = { dir: Math.PI / 2, until: 1e9 };
    const events = run(p, s, 400, { attackPressed: true }).map((e) => e.type);
    expect(events).toEqual(expect.arrayContaining(['unmask', 'vital']));
    expect(s.foe.until - s.foe.from).toBe(move.stun);

    const b = cast('move.blaze');
    Object.assign(b.me, { x: b.foe.x, y: b.foe.y + 45 });
    b.vital = { dir: Math.PI / 2, until: 1e9 };
    run(p, b, 400, { attackPressed: true });
    expect(b.foe.phase).toBe('stunned');
    expect(b.hazards).toEqual([]);
  });

  describe('숨기와 맞바람(안개 나방)', () => {
    const q = planOf('foe.mist_moth', 'style.sword', 'gear.fine');
    const moves = config.enemies.find((e) => e.id === 'foe.mist_moth')!.moves;
    const start = (id: string, seed = q.seed) => {
      const plan = { ...q, seed };
      const s = facing(plan, id, 'windup', 0, 150);
      press(plan, s, {});
      return { plan, s, move: moves.find((m) => m.id === id)! };
    };
    const inside = (v: { x: number; y: number }) =>
      v.x >= ARENA.left && v.x <= ARENA.right && v.y >= ARENA.top && v.y <= ARENA.bottom;

    it('숨은 동안에는 맞지 않고, 길이 보인 뒤에 덮친다. 가만히 서 있으면 맞는다', () => {
      const { plan, s, move } = start('move.veil');
      if (move.kind !== 'veil') throw new Error('숨기가 아닙니다');
      expect(foeIsAway(s)).toBe(true);
      expect(inside(s.foe)).toBe(false);
      const [lane] = threats(plan, s);
      expect(lane).toMatchObject({ kind: 'lane' });
      const { hp } = s.foe;
      const mine = s.me.hp;
      run(plan, s, move.tell - 60, { throw: true });
      expect(s.foe.hp).toBe(hp);
      expect(s.me.hp).toBe(mine);
      run(plan, s, 900);
      expect(s.me.hp).toBeLessThan(mine);
    });

    it('길에서 옆으로 비키면 어느 쪽에서 덮쳐도 안 맞고, 다 지나가면 안쪽에 내려앉아 빈틈을 보인다', () => {
      for (const id of ['move.veil', 'move.veil_deep'])
        for (let i = 0; i < 25; i++) {
          const { plan, s, move } = start(id, `dive${i}`);
          if (move.kind !== 'veil') throw new Error('숨기가 아닙니다');
          const { hp } = s.me;
          const seen = new Set<number>();
          let side = 0;
          for (let t = 0; t < 12_000 && s.foe.phase === 'act'; t += 16) {
            const { dive, vx, vy, x, y } = s.foe;
            if (!seen.has(dive!.left)) side = 0;
            seen.add(dive!.left);
            // 굳은 길을 보고서야 가운데 쪽으로 비킨다
            const locked = s.t > dive!.at - move.tell / 2 + 60;
            const across = (s.me.x - x) * -vy + (s.me.y - y) * vx;
            const home = (180 - s.me.x) * -vy + (290 - s.me.y) * vx;
            if (locked) side ||= Math.sign(home) || 1;
            const go = locked && Math.abs(across) < 44;
            press(plan, s, go ? { moveX: -vy * side, moveY: vx * side } : {});
          }
          expect(seen.size).toBe(move.dives);
          expect(s.me.hp, `${id} ${i}`).toBe(hp);
          expect(s.foe.phase).toBe('recover');
          expect(foeIsOpen(plan, s)).toBe(true);
          expect(inside(s.foe)).toBe(true);
        }
    });

    it('스쳐 가는 순간에 치면 떨어져 주저앉는다. 돌로는 떨어지지 않는다', () => {
      const { plan, s, move } = start('move.veil');
      if (move.kind !== 'veil') throw new Error('숨기가 아닙니다');
      const near = () => {
        const { vx, vy } = s.foe;
        // 날아드는 길 바로 옆, 앞쪽에 선다
        Object.assign(s.me, { x: 180 - vy * 40, y: 290 + vx * 40 });
        Object.assign(s.foe, { x: 180 - vx * 45, y: 290 - vy * 45 });
      };
      s.foe.dive!.at = s.t;
      s.foe.dive!.until = s.t + 2_000;
      near();
      s.rocks.push({ x: s.foe.x, y: s.foe.y, vx: 1, vy: 0, damage: 5, emoji: '🪨' });
      press(plan, s, {});
      expect(s.events.map((e) => e.type)).toContain('hit');
      expect(s.foe.dive).not.toBeNull();
      near();
      const events = run(plan, s, 200, { attackPressed: true });
      expect(events).toContainEqual(expect.objectContaining({ type: 'unmask', dive: true }));
      expect(events.find((e) => e.type === 'hit')).toMatchObject({ open: true });
      expect(s.foe).toMatchObject({ phase: 'stunned', dive: null });
      expect(s.foe.until - s.foe.from).toBe(move.stun);
    });

    it('맞바람은 나를 밀어내지만 거슬러 걸을 수 있고, 번갈아 날아온다', () => {
      const { plan, s, move } = start('move.gust');
      if (move.kind !== 'gust') throw new Error('맞바람이 아닙니다');
      expect(move.push).toBeLessThan(config.player.speed * 0.6);
      const off = () => Math.hypot(s.me.x - s.foe.x, s.me.y - s.foe.y);
      const before = off();
      run(plan, s, 400);
      expect(off()).toBeGreaterThan(before + 15);
      const pushed = off();
      run(plan, s, 180, { moveY: -1 });
      expect(off()).toBeLessThan(pushed);
      s.shots = [];
      const volleys: number[] = [];
      while (s.foe.phase === 'act') {
        press(plan, s, {});
        if (s.shots.length > 0) volleys.push(s.shots.length);
        s.shots = [];
      }
      expect(new Set(volleys)).toEqual(new Set([move.count, move.count + 1]));
    });

    it('안개 자락을 새기면 구를 때 맞지 않는 시간이 길어진다', () => {
      const trait = getGameData().gear.engrave.traits.find((v) => v.id === 'trait.mist')!;
      const { dash } = withTrait(config, trait).player;
      expect(dash).toEqual({ ...config.player.dash, safeMs: config.player.dash.safeMs * 1.5 });
    });
  });

  describe('번개 이무기의 몸통·여의주·벼락 장단과 번개 창(M8-06b)', () => {
    const q = planOf('foe.thunder_imugi', 'style.sword', 'gear.fine');
    const cast = (move: string, gap = 150, p = q) => {
      const s = facing(p, move, 'windup', 0, gap);
      press(p, s, {});
      return s;
    };
    const still = (s: DuelState) => Object.assign(s.foe, { phase: 'recover', until: 1e9 });
    const orbOf = (s: DuelState) => {
      const h = s.hazards.find((v) => v.kind === 'orb');
      if (h?.kind !== 'orb') throw new Error('여의주가 없습니다');
      return h;
    };

    it('지나간 자리에 누운 몸통은 닿으면 아프고, 때가 되면 사라진다', () => {
      const s = cast('move.cross');
      for (let t = 0; t < 6000 && !s.hazards.some((h) => h.kind === 'body'); t += STEP)
        press(q, s, {});
      const h = s.hazards.find((v) => v.kind === 'body');
      if (h?.kind !== 'body') throw new Error('몸통이 없습니다');
      s.hazards = [h];
      Object.assign(s.foe, { x: ARENA.left + 30, y: ARENA.top + 30 });
      still(s);
      const mid = { x: (h.a.x + h.b.x) / 2, y: (h.a.y + h.b.y) / 2 };
      const way = Math.atan2(h.b.y - h.a.y, h.b.x - h.a.x) + Math.PI / 2;
      s.t = Math.max(s.t, h.until - 600);
      s.me.safeUntil = 0;
      s.me.hp = s.me.maxHp;
      Object.assign(s.me, { x: mid.x + Math.cos(way) * 60, y: mid.y + Math.sin(way) * 60 });
      run(q, s, 50);
      expect(s.me.hp).toBe(s.me.maxHp);
      Object.assign(s.me, mid);
      run(q, s, 50);
      expect(s.me.hp).toBeLessThan(s.me.maxHp);
      run(q, s, 700);
      expect(s.hazards).toHaveLength(0);
    });

    it('여의주는 하나만 떠서 벼락을 부르고, 돌로도 깎인다. 깨면 주저앉는다', () => {
      const s = cast('move.orb');
      Object.assign(s.foe, { phase: 'windup', until: 0, queue: ['move.orb'] });
      press(q, s, {});
      expect(s.hazards.filter((h) => h.kind === 'orb')).toHaveLength(1);
      still(s);
      const h = orbOf(s);
      run(q, s, h.every + 50);
      expect(s.hazards.some((v) => v.kind !== 'orb')).toBe(true);
      s.hazards = [h];
      const rock = { x: h.x, y: h.y, vx: 0, vy: 0, damage: 1 };
      s.rocks = [{ ...rock } as DuelState['rocks'][number]];
      const e = run(q, s, 20);
      expect(e.some((v) => v.type === 'orbHit')).toBe(true);
      expect(h.hp).toBe(h.shell - 1);
      expect(s.rocks).toHaveLength(0);
      h.hp = 1;
      s.rocks = [{ ...rock } as DuelState['rocks'][number]];
      const broke = run(q, s, 20);
      expect(broke.some((v) => v.type === 'orbBreak')).toBe(true);
      expect(foeIsOpen(q, s)).toBe(true);
    });

    it('벼락 장단은 내 자리부터 치고, 다음 박에는 옆 칸을 친다', () => {
      const s = cast('move.beat', 200);
      still(s);
      const beats = s.hazards.flatMap((h) => (h.kind === 'strand' ? [h] : []));
      expect(beats).toHaveLength(4);
      const across = (i: number) =>
        beats[i]!.lines.map(([a, b]) => (Math.abs(a.y - b.y) < 1 ? a.y - s.me.y : a.x - s.me.x));
      const nearest = (i: number) => Math.min(...across(i).map(Math.abs));
      expect(nearest(0)).toBeLessThan(1);
      expect(nearest(1)).toBeGreaterThan(50);
      expect(nearest(2)).toBeLessThan(1);
    });

    it('번개 창은 찌를 때 가까운 여의주도 함께 깎는다', () => {
      const left = (arc: number) => {
        const p: DuelPlan = {
          ...q,
          kit: {
            hp: 100,
            maxHp: 100,
            attackMul: 1,
            foods: [],
            bombs: 0,
            talents: { ...NO_TALENTS, arc },
          },
        };
        const s = cast('move.orb', 45, p);
        still(s);
        const h = orbOf(s);
        // 창이 닿지 않는 적의 등 뒤
        Object.assign(h, { x: s.foe.x, y: s.foe.y - 90, at: 1e9 });
        run(p, s, 400, { attackPressed: true });
        expect(s.foe.hp).toBeLessThan(s.foe.maxHp);
        return h.hp;
      };
      expect(left(0)).toBe(7);
      expect(left(0.12)).toBeLessThan(7);
    });
  });

  describe('흰 그늘 범의 그림자·달빛과 달 이빨 칼(M8-06b)', () => {
    const q = planOf('foe.white_tiger', 'style.sword', 'gear.fine');
    const cast = (move: string, gap = 150) => {
      const s = facing(q, move, 'windup', 0, gap);
      press(q, s, {});
      return s;
    };
    const still = (s: DuelState) => Object.assign(s.foe, { phase: 'recover', until: 1e9 });

    it('그림자를 떼어 놓은 동안에만, 후려친 자리를 뒤늦게 한 번 더 친다', () => {
      const swiped = (echo: boolean) => {
        const s = facing(q, 'move.claw', 'windup', 0, 60);
        if (echo) s.foe.echo = { until: 1e9, lag: 950, mul: 0.7 };
        press(q, s, {});
        still(s);
        const first = s.me.maxHp - s.me.hp;
        s.me.hp = s.me.maxHp;
        s.me.safeUntil = 0;
        const early = run(q, s, 850).some((e) => e.type === 'hurt');
        run(q, s, 200);
        return { first, early, second: s.me.maxHp - s.me.hp };
      };
      expect(swiped(false)).toMatchObject({ early: false, second: 0 });
      const { first, early, second } = swiped(true);
      expect(early).toBe(false);
      expect(second).toBeGreaterThan(0);
      expect(second).toBeLessThan(first);
    });

    it('달린 길은 그림자가 되짚고, 비켜서면 안 맞는다', () => {
      const chased = (aside: number) => {
        const s = facing(q, 'move.rush', 'windup', 0, 150);
        s.foe.echo = { until: 1e9, lag: 950, mul: 0.7 };
        s.foe.vx = 0;
        s.foe.vy = 1;
        for (let t = 0; t < 3000 && !s.hazards.some((h) => h.kind === 'ghost'); t += STEP)
          press(q, s, {});
        const h = s.hazards.find((v) => v.kind === 'ghost');
        if (h?.kind !== 'ghost') throw new Error('그림자가 없습니다');
        still(s);
        Object.assign(s.foe, { x: ARENA.left + 30, y: ARENA.top + 30 });
        s.me.hp = s.me.maxHp;
        s.me.safeUntil = 0;
        Object.assign(s.me, { x: (h.a.x + h.b.x) / 2 + aside, y: (h.a.y + h.b.y) / 2 });
        run(q, s, h.until - s.t + 50);
        expect(s.hazards.some((v) => v.kind === 'ghost')).toBe(false);
        return s.me.hp < s.me.maxHp;
      };
      expect(chased(0)).toBe(true);
      expect(chased(70)).toBe(false);
    });

    it('달빛 안은 멀쩡하고 밖은 다친다. 어둠이 깔리기 전에는 안 다치고, 달빛은 흘러간다', () => {
      const s = cast('move.wane', 180);
      still(s);
      const h = s.hazards.find((v) => v.kind === 'moon');
      if (h?.kind !== 'moon') throw new Error('달빛이 없습니다');
      const from = { x: h.x, y: h.y };
      const follow = (ms: number, off: number) => {
        let hurt = 0;
        for (let t = 0; t < ms; t += STEP) {
          s.me.x = h.x;
          s.me.y = h.y + off;
          press(q, s, {});
          hurt += s.events.filter((e) => e.type === 'hurt').length;
        }
        return hurt;
      };
      const out = h.y > (ARENA.top + ARENA.bottom) / 2 ? -h.r - 30 : h.r + 30;
      expect(follow(1200, out)).toBe(0);
      expect(follow(3000, 0)).toBe(0);
      expect(Math.hypot(h.x - from.x, h.y - from.y)).toBeGreaterThan(40);
      s.me.safeUntil = 0;
      expect(follow(300, h.y > (ARENA.top + ARENA.bottom) / 2 ? -h.r - 30 : h.r + 30)).toBe(1);
      run(q, s, h.until - s.t + 50);
      expect(s.hazards).toHaveLength(0);
    });

    it('달 이빨 칼은 구르기를 마친 뒤 첫 한 대만 두 배로 들어간다', () => {
      const blows = (fang: number) => {
        const p: DuelPlan = {
          ...q,
          kit: {
            hp: 100,
            maxHp: 100,
            attackMul: 1,
            foods: [],
            bombs: 0,
            talents: { ...NO_TALENTS, fang },
          },
        };
        const s = facing(p, 'move.yawn', 'gap', 1e9, 45);
        const near = () => Object.assign(s.me, { x: s.foe.x, y: s.foe.y + 45 });
        press(p, s, { dash: true });
        for (let t = 0; t < 600 && s.me.dash; t += STEP) press(p, s, {});
        return [0, 1].map(() => {
          near();
          const e = run(p, s, 500);
          expect(e.some((v) => v.type === 'hit')).toBe(false);
          near();
          const hit = [...run(p, s, STEP, { attackPressed: true }), ...run(p, s, 400)].find(
            (v) => v.type === 'hit',
          );
          return hit?.type === 'hit' ? hit.amount : 0;
        });
      };
      const [plain, plain2] = blows(0);
      expect(plain).toBeGreaterThan(0);
      expect(plain2).toBe(plain);
      const [first, second] = blows(1);
      expect(first).toBeGreaterThan(plain! * 1.8);
      expect(second).toBe(plain);
    });
  });

  describe('물빛 용의 얼음 숨결(M8-06b)', () => {
    const q = planOf('foe.water_dragon', 'style.sword', 'gear.fine');
    /** 숨결을 불 때 기둥의 어느 쪽(1 = 적의 반대쪽, -1 = 적 쪽)에 섰는지 */
    const blown = (side: number) => {
      const s = facing(q, 'move.breath', 'windup', 0, 150);
      press(q, s, {});
      const h = s.hazards.find((v) => v.kind === 'breath');
      if (h?.kind !== 'breath') throw new Error('숨결이 없습니다');
      Object.assign(s.foe, { phase: 'recover', until: 1e9 });
      s.me.hp = s.me.maxHp;
      s.me.safeUntil = 0;
      const v = h.spots[0]!;
      const far = Math.hypot(v.x - h.x, v.y - h.y);
      s.me.x = v.x + ((v.x - h.x) / far) * 30 * side;
      s.me.y = v.y + ((v.y - h.y) / far) * 30 * side;
      const early = run(q, s, h.at - s.t - 50).some((e) => e.type === 'hurt');
      expect(run(q, s, 120).map((e) => e.type)).toContain('breath');
      expect(s.hazards.some((x) => x.kind === 'breath')).toBe(false);
      return { early, hurt: s.me.hp < s.me.maxHp };
    };

    it('기둥 뒤에 숨으면 멀쩡하고, 기둥 앞에 서면 다친다', () => {
      expect(blown(1)).toEqual({ early: false, hurt: false });
      expect(blown(-1)).toEqual({ early: false, hurt: true });
    });
  });

  describe('차례로 터지는 바닥(M9-20c)', () => {
    const q = planOf('foe.raging_charcoal', 'style.sword', 'gear.fine');
    /** 바닥이 나뉜 판. 나는 turn째에 터질 칸 한가운데에 선다 */
    const laid = (turn: number) => {
      const s = facing(q, 'move.crack', 'windup', 0, 150);
      press(q, s, {});
      const h = s.hazards.find((v) => v.kind === 'tiles');
      if (h?.kind !== 'tiles') throw new Error('바닥이 나뉘지 않았습니다');
      Object.assign(s.foe, { phase: 'recover', until: 1e9, x: ARENA.left + 30, y: ARENA.top + 30 });
      const tiles = [...h.tiles];
      const on = tiles.find((v) => v.turn === turn)!;
      const stand = (v: typeof on) =>
        Object.assign(s.me, { x: v.x + v.w / 2, y: v.y + v.h / 2, safeUntil: 0 });
      Object.assign(s.me, { hp: 1e4, maxHp: 1e4 });
      stand(on);
      return { s, tiles, on, stand };
    };

    it('싸움터를 빈틈없이 나누고, 어느 칸이든 옆에 차례가 다른 칸이 있다', () => {
      const { tiles } = laid(1);
      const area = tiles.reduce((n, v) => n + v.w * v.h, 0);
      expect(area).toBeCloseTo((ARENA.right - ARENA.left) * (ARENA.bottom - ARENA.top));
      for (const v of tiles)
        expect(
          tiles.some(
            (o) =>
              o.turn !== v.turn &&
              Math.abs(o.x - v.x) / v.w + Math.abs(o.y - v.y) / v.h < 1.1 &&
              o !== v,
          ),
        ).toBe(true);
    });

    it('제 차례에만 다치고, 한 번 터진 칸은 멀쩡하다', () => {
      const { s, on } = laid(2);
      run(q, s, on.at - s.t - 60);
      expect(s.me.hp).toBe(s.me.maxHp);
      run(q, s, 120);
      expect(s.me.hp).toBeLessThan(s.me.maxHp);

      const w = laid(3);
      const first = w.tiles.find((v) => v.turn === 1)!;
      run(q, w.s, first.at - w.s.t + 60);
      w.stand(first);
      run(q, w.s, 5000);
      expect(w.s.me.hp).toBe(w.s.me.maxHp);
      expect(w.s.hazards).toEqual([]);
    });
  });

  describe('올가미(M9-20c)', () => {
    const q = planOf('foe.raging_spider', 'style.sword', 'gear.fine');
    const roped = () => {
      const s = facing(q, 'move.noose', 'windup', 0, 150);
      Object.assign(s.me, { x: 180, y: 300, hp: 1e4, maxHp: 1e4, safeUntil: 0 });
      press(q, s, {});
      press(q, s, {});
      Object.assign(s.foe, { phase: 'recover', until: 1e9, x: ARENA.left + 30, y: ARENA.top + 30 });
      const h = s.hazards.find((v) => v.kind === 'noose');
      if (h?.kind !== 'noose') throw new Error('올가미가 없습니다');
      s.hazards = [h];
      return { s, h };
    };

    it('가만히 있으면 조여 와서 한 번만 다친다', () => {
      const { s } = roped();
      const hurt = run(q, s, 3000).filter((e) => e.type === 'hurt');
      expect(hurt).toHaveLength(1);
      expect(s.hazards).toEqual([]);
    });

    it('트인 쪽으로 걸어 나가면 멀쩡하고, 막힌 쪽으로 걸으면 다친다', () => {
      const walk = (turn: number) => {
        const { s, h } = roped();
        const a = h.gap + turn;
        run(q, s, 2600, { moveX: Math.cos(a), moveY: Math.sin(a) });
        return s.me.hp === s.me.maxHp;
      };
      expect(walk(0)).toBe(true);
      // 조이기 시작한 뒤에 막힌 쪽에 서 있으면 걸린다
      const { s, h } = roped();
      run(q, s, h.at - s.t);
      expect(
        run(q, s, 2000, { moveX: -Math.cos(h.gap), moveY: -Math.sin(h.gap) }).some(
          (e) => e.type === 'hurt',
        ),
      ).toBe(true);
    });
  });

  describe('두목의 휘파람(M9-20c)', () => {
    const call = (band: string[]) => {
      const q = { ...planOf('foe.bandit_chief', 'style.sword', 'gear.fine'), band };
      const s = facing(q, 'move.whistle', 'windup', 0, 150);
      Object.assign(s.me, { x: 180, y: 300, hp: 1e4, maxHp: 1e4, safeUntil: 0 });
      press(q, s, {});
      press(q, s, {});
      return { q, s, mates: s.hazards.filter((h) => h.kind === 'ghost') };
    };

    it('남은 부하만큼, 많아야 셋이 달려온다. 가만히 있으면 치인다', () => {
      expect(call(['foe.thug']).mates).toHaveLength(1);
      const { q, s, mates } = call(['foe.thug', 'foe.archer', 'foe.netter', 'foe.thug']);
      expect(mates).toHaveLength(3);
      expect(foeIsOpen(q, s)).toBe(false);
      Object.assign(s.foe, { phase: 'recover', until: 1e9, x: ARENA.left + 30, y: ARENA.top + 30 });
      expect(run(q, s, 4200).some((e) => e.type === 'hurt')).toBe(true);
      expect(s.hazards.filter((h) => h.kind === 'ghost')).toEqual([]);
    });

    it('부하가 없으면 아무도 오지 않고 두리번거리는 빈틈이 생긴다', () => {
      const { q, s, mates } = call([]);
      expect(mates).toEqual([]);
      expect(foeIsOpen(q, s)).toBe(true);
      expect(s.foe.until - s.t).toBeGreaterThan(2000);
    });
  });

  describe('성난 물빛 용의 소용돌이(M8-06e)', () => {
    const q = planOf('foe.raging_dragon', 'style.sword', 'gear.fine');
    const mid = { x: (ARENA.left + ARENA.right) / 2, y: (ARENA.top + ARENA.bottom) / 2 };
    /** 소용돌이가 돌기 시작한 판. 나는 한가운데에서 오른쪽으로 gap만큼 */
    const whirl = (gap: number) => {
      const s = facing(q, 'move.whirl', 'windup', 0, 150);
      press(q, s, {});
      const h = s.hazards.find((v) => v.kind === 'whirl');
      if (h?.kind !== 'whirl') throw new Error('소용돌이가 없습니다');
      Object.assign(s.foe, { phase: 'recover', until: 1e9, x: ARENA.left + 40, y: ARENA.top + 40 });
      Object.assign(s.me, { x: mid.x + gap, y: mid.y, hp: 1e4, maxHp: 1e4, safeUntil: 0 });
      return { s, h };
    };

    it('돌기 전에는 끌지 않고, 돌면 서 있는 나를 한가운데로 끌어 다치게 한다', () => {
      const { s, h } = whirl(110);
      run(q, s, h.at - s.t - 50);
      expect(s.me.x).toBeCloseTo(mid.x + 110, 0);
      run(q, s, h.until - s.t - 50);
      expect(s.me.hp).toBeLessThan(s.me.maxHp);
      // 맞아 멈칫한 동안만큼 늦게 걷힌다
      run(q, s, 1500);
      expect(s.hazards.some((x) => x.kind === 'whirl')).toBe(false);
    });

    it('바깥으로 걸으면 벗어난다', () => {
      const { s, h } = whirl(70);
      run(q, s, h.until - s.t, { moveX: 1 });
      expect(s.me.hp).toBe(s.me.maxHp);
      expect(s.me.x).toBeGreaterThan(mid.x + 100);
    });
  });

  describe('안개 거미의 거미줄·줄·실과 안개 옷(M8-06b)', () => {
    const q = planOf('foe.mist_spider', 'style.sword', 'gear.fine');
    /** 그 공격을 막 시작한 판 */
    const cast = (move: string, gap = 150, p = q) => {
      const s = facing(p, move, 'windup', 0, gap);
      s.foe.vx = 0;
      s.foe.vy = 1;
      press(p, s, {});
      return s;
    };
    const still = (s: DuelState) => Object.assign(s.foe, { phase: 'recover', until: 1e9 });

    it('거미줄은 다치게 하지 않고 걸음만 늦추며, 한 번 치면 걷힌다', () => {
      const walked = (web: boolean) => {
        const s = cast('move.silk');
        still(s);
        s.hazards = s.hazards.slice(0, web ? 1 : 0);
        const x = s.me.x;
        run(q, s, 160, { moveX: 1 });
        expect(s.me.hp).toBe(s.me.maxHp);
        return s.me.x - x;
      };
      expect(walked(true)).toBeLessThan(walked(false) * 0.6);
      const s = cast('move.silk');
      still(s);
      run(q, s, 500);
      const before = s.hazards.length;
      const e = run(q, s, 400, { attackPressed: true });
      expect(e.some((x) => x.type === 'cut')).toBe(true);
      expect(s.hazards.length).toBeLessThan(before);
    });

    it('거미줄은 아홉 곳을 넘지 않고, 때가 되면 삭는다', () => {
      const s = cast('move.silk');
      for (let i = 0; i < 3; i++) {
        Object.assign(s.foe, { phase: 'windup', until: 0, queue: ['move.silk'] });
        press(q, s, {});
      }
      still(s);
      expect(s.hazards).toHaveLength(9);
      run(q, s, 16_000);
      expect(s.hazards).toHaveLength(0);
    });

    it('튕기는 줄은 내가 선 자리를 지나고, 비켜서면 안 맞는다', () => {
      const hit = (aside: number) => {
        const s = cast('move.strands', 200);
        still(s);
        s.hazards = s.hazards.slice(0, 1);
        const [h] = s.hazards;
        if (h?.kind !== 'strand') throw new Error('줄이 없습니다');
        const [a, b] = h.lines[0]!;
        const way = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
        const go = { moveX: Math.cos(way) * aside, moveY: Math.sin(way) * aside };
        const e = run(q, s, 1100, go);
        expect(e.some((x) => x.type === 'snap')).toBe(true);
        return s.me.hp < s.me.maxHp;
      };
      expect(hit(0)).toBe(true);
      expect(hit(1)).toBe(false);
    });

    it('바둑판의 빈칸은 안 맞고, 다음 벌은 그 칸을 지난다', () => {
      const s = cast('move.net', 150);
      still(s);
      const nets = s.hazards.flatMap((h) => (h.kind === 'strand' ? [h] : []));
      expect(nets).toHaveLength(2);
      const xs = nets[0]!.lines.filter(([a, b]) => a.x === b.x).map(([a]) => a.x);
      const ys = nets[0]!.lines.filter(([a, b]) => a.y === b.y).map(([a]) => a.y);
      Object.assign(s.me, { x: (xs[0]! + xs[1]!) / 2, y: (ys[1]! + ys[2]!) / 2 });
      run(q, s, nets[0]!.at + 60);
      expect(s.me.hp).toBe(s.me.maxHp);
      run(q, s, nets[1]!.at - nets[0]!.at);
      expect(s.me.hp).toBeLessThan(s.me.maxHp);
    });

    it('실에 걸리면 끌려가고, 구르면 끊긴다', () => {
      const s = cast('move.yank', 200);
      expect(s.foe.phase).toBe('act');
      const far = s.me.y - s.foe.y;
      run(q, s, 300);
      expect(s.me.y - s.foe.y).toBeLessThan(far - 60);
      const e = run(q, s, 200, { dash: true, moveX: 1 });
      expect(e.some((x) => x.type === 'free')).toBe(true);
      expect(s.foe.phase).not.toBe('act');
    });

    it('안개 옷은 한 싸움에 한 번 대신 맞는다', () => {
      const p: DuelPlan = {
        ...q,
        kit: {
          hp: 100,
          maxHp: 100,
          attackMul: 1,
          foods: [],
          bombs: 0,
          talents: { ...NO_TALENTS, ward: 1 },
        },
      };
      const s = cast('move.bite', 45, p);
      expect(s.me).toMatchObject({ hp: 100, warded: 1 });
      s.me.safeUntil = 0;
      Object.assign(s.foe, { phase: 'windup', until: 0, queue: ['move.bite'] });
      press(p, s, {});
      expect(s.me.hp).toBeLessThan(100);
    });
  });

  describe('숯덩이의 껍질·불씨·불길(M8-06b)', () => {
    const q = planOf('foe.charcoal', 'style.sword', 'gear.fine');
    const crust = duelEnemy(q).moves.find((m) => m.kind === 'crust')!;
    if (crust.kind !== 'crust') throw new Error('껍질이 없습니다');
    const harden = (gap: number) => {
      const s = facing(q, crust.id, 'windup', 0, gap);
      press(q, s, {});
      expect(s.foe).toMatchObject({ phase: 'act', shell: crust.shell });
      return s;
    };

    it('굳은 껍질을 다 깨면 터지지 않고 길게 주저앉는다', () => {
      const s = harden(45);
      const events = [];
      for (let t = 0; t < crust.hold - 200 && s.foe.phase === 'act'; t += STEP) {
        stepDuel(q, s, STEP, { ...IDLE_INPUT, attackPressed: true });
        events.push(...s.events.map((e) => e.type));
      }
      expect(events.filter((e) => e === 'chip')).toHaveLength(crust.shell - 1);
      expect(events).toContain('crack');
      expect(foeIsOpen(q, s)).toBe(true);
      expect(s.me.hp).toBe(s.me.maxHp);
    });

    it('못 깨면 터진다. 원 밖으로 나가 있으면 안 맞는다', () => {
      const near = harden(45);
      run(q, near, crust.hold + 100);
      expect(near.me.hp).toBeLessThan(near.me.maxHp);
      const far = harden(45);
      Object.assign(far.foe, { x: 60, y: 160 });
      Object.assign(far.me, { x: 330, y: 450 });
      run(q, far, crust.hold + 100);
      expect(far.me.hp).toBe(far.me.maxHp);
    });

    it('불씨는 숯덩이에게 돌아가 기운을 되찾아 주고, 한 대면 꺼진다', () => {
      const start = () => {
        const s = facing(q, 'move.brood', 'windup', 0, 150);
        s.foe.hp = s.foe.maxHp / 2;
        press(q, s, {});
        Object.assign(s.foe, { phase: 'recover', until: 1e9 });
        return s;
      };
      const s = start();
      const { hp } = s.foe;
      const coals = s.hazards.filter((h) => h.kind === 'coal').length;
      expect(coals).toBeGreaterThan(2);
      Object.assign(s.me, { x: 20, y: 470 });
      run(q, s, 9000);
      expect(s.hazards.filter((h) => h.kind === 'coal')).toHaveLength(0);
      expect(s.foe.hp).toBeGreaterThan(hp);
      // 나온 불씨 하나 앞에 서서 친다
      const t = start();
      run(q, t, 700);
      const coal = t.hazards.find((h) => h.kind === 'coal')!;
      if (coal.kind !== 'coal') throw new Error('불씨가 아닙니다');
      Object.assign(t.me, { x: coal.x, y: coal.y + 30, dir: -Math.PI / 2 });
      Object.assign(t.foe, { x: coal.x, y: ARENA.top + 30 });
      const e = run(q, t, 400, { attackPressed: true });
      expect(e.some((x) => x.type === 'snuff')).toBe(true);
    });

    it('뛰어올라 있는 동안에는 불씨가 못 돌아간다', () => {
      const gain = (move: string, phase: 'act' | 'recover') => {
        const s = facing(q, 'move.brood', 'windup', 0, 150);
        s.foe.hp = s.foe.maxHp / 2;
        press(q, s, {});
        const { hp } = s.foe;
        Object.assign(s.me, { x: 20, y: 470 });
        for (const h of s.hazards)
          if (h.kind === 'coal') Object.assign(h, { x: s.foe.x, y: s.foe.y, until: s.t });
        Object.assign(s.foe, { queue: [move], phase, from: s.t, until: 1e9 });
        Object.assign(s.foe, { sx: s.foe.x, sy: s.foe.y, tx: s.foe.x, ty: s.foe.y });
        run(q, s, 100);
        return s.foe.hp - hp;
      };
      expect(gain('move.slam', 'act')).toBe(0);
      expect(gain('move.brood', 'recover')).toBeGreaterThan(0);
    });

    it('조이기를 준비하다 끊겨도 다시 해서, 마지막 고비에는 꼭 불길이 온다', () => {
      const s = facing(q, 'move.squeeze', 'stunned', 200, 150);
      Object.assign(s.foe, { stage: 3, hp: s.foe.maxHp * 0.2 });
      Object.assign(s.me, { hp: 1e6, maxHp: 1e6 });
      run(q, s, 3000);
      expect(s.hazards.filter((h) => h.kind === 'edge')).toHaveLength(1);
      run(q, s, 6000);
      expect(s.hazards.filter((h) => h.kind === 'edge')).toHaveLength(1);
    });

    it('불길은 조여 오기 전에 알려 주고, 가장자리에 서 있으면 다친다', () => {
      const start = (x: number) => {
        const s = facing(q, 'move.squeeze', 'windup', 0, 150);
        press(q, s, {});
        Object.assign(s.foe, { phase: 'recover', until: 1e9 });
        s.me.x = x;
        return s;
      };
      const s = start(ARENA.left + 14);
      expect(threats(q, s)).toContainEqual(expect.objectContaining({ kind: 'edge', inset: 0 }));
      run(q, s, 900);
      expect(s.me.hp).toBe(s.me.maxHp);
      run(q, s, 2500);
      expect(s.me.hp).toBeLessThan(s.me.maxHp);
      const safe = start((ARENA.left + ARENA.right) / 2);
      run(q, safe, 5000);
      expect(safe.me.hp).toBe(safe.me.maxHp);
    });
  });

  describe('번개 그물(번개 장어)', () => {
    const q = planOf('foe.thunder_eel', 'style.sword', 'gear.fine');
    /** 그물을 막 친 때. 적은 멀리서 멍하니 있다 */
    const start = (seed = q.seed) => {
      const plan = { ...q, seed };
      const s = facing(plan, 'move.web', 'windup', 0, 150);
      press(plan, s, {});
      const web = s.hazards.find((h) => h.kind === 'web')!;
      if (web.kind !== 'web') throw new Error('그물이 아닙니다');
      Object.assign(s.foe, { phase: 'recover', until: 1e9, x: 40, y: 140 });
      return { plan, s, web };
    };
    const middle = (web: { spots: { x: number; y: number }[] }) => {
      const [a, b] = webLinks(web.spots)[0]!;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };

    it('줄이 달아오른 뒤에 번개가 흐르고, 줄 위에 서 있으면 맞는다', () => {
      const { plan, s, web } = start();
      const at = middle(web);
      Object.assign(s.me, at);
      expect(threats(plan, s).filter((t) => t.kind === 'lane')).toHaveLength(0);
      run(plan, s, web.at - s.t - 100);
      expect(s.me.hp).toBe(s.me.maxHp);
      expect(threats(plan, s).filter((t) => t.kind === 'lane')).toHaveLength(3);
      expect(run(plan, s, 200).map((e) => e.type)).toContain('zap');
      expect(s.me.hp).toBeLessThan(s.me.maxHp);
    });

    it('줄에서 떨어지면 한 번도 안 맞고, 정해진 번만 흐른 뒤 걷힌다', () => {
      for (let i = 0; i < 20; i++) {
        const { plan, s, web } = start(`web${i}`);
        Object.assign(s.me, { x: 180, y: (ARENA.top + ARENA.bottom) / 2 });
        const events = run(plan, s, web.every * web.left + 400);
        expect(events.filter((e) => e.type === 'zap')).toHaveLength(5);
        expect(s.me.hp).toBe(s.me.maxHp);
        expect(s.hazards).toEqual([]);
      }
    });

    it('돌진하다 구슬에 부딪히면 제 번개에 주저앉고 그물이 걷힌다', () => {
      const { plan, s, web } = start();
      const node = web.spots[0]!;
      const [cx, cy] = [180, (ARENA.top + ARENA.bottom) / 2];
      Object.assign(s.foe, { x: cx, y: cy, queue: ['move.rush'], phase: 'windup', until: s.t });
      // 구슬 바로 앞에 서서 끌어들인다
      Object.assign(s.me, { x: cx + (node.x - cx) * 0.7, y: cy + (node.y - cy) * 0.7 });
      const dir = Math.atan2(node.y - cy, node.x - cx);
      Object.assign(s.foe, { dir, vx: Math.cos(dir), vy: Math.sin(dir) });
      const events = run(plan, s, 700);
      expect(events.map((e) => e.type)).toContain('shock');
      expect(s.foe.phase).toBe('stunned');
      expect(s.foe.until - s.foe.from).toBe(web.stun);
      expect(foeIsOpen(plan, s)).toBe(true);
      expect(s.hazards.some((h) => h.kind === 'web')).toBe(false);
    });

    it('번개 촉을 새기면 네 번째 치기마다 두 배로 아프다', () => {
      const trait = getGameData().gear.engrave.traits.find((v) => v.id === 'trait.thunder')!;
      const plan = { ...planOf('foe.boar'), config: withTrait(config, trait) };
      const s = facing(plan, 'move.nothing', 'recover', 1e9, 40);
      s.foe.queue = [config.enemies.find((e) => e.id === 'foe.boar')!.moves[0]!.id];
      s.foe.hp = 1e6;
      const hits = [];
      for (let i = 0; i < 1200 && hits.length < 8; i++) {
        press(plan, s, { attackPressed: true });
        s.me.y = s.foe.y + 40;
        s.me.x = s.foe.x;
        hits.push(...s.events.filter((e) => e.type === 'hit'));
      }
      expect(hits.map((h) => !!h.spark)).toEqual([0, 0, 0, 1, 0, 0, 0, 1].map(Boolean));
      expect(hits[3]!.amount).toBeGreaterThan(hits[0]!.amount * 1.6);
    });
  });

  describe('장막과 그림자(그림자 까마귀 떼)', () => {
    const q = planOf('foe.shadow_crows', 'style.sword', 'gear.fine');
    const start = (move: string, seed: string, at: { x: number; y: number }) => {
      const plan = { ...q, seed };
      const s = facing(plan, move, 'windup', 0, 150);
      Object.assign(s.me, at);
      press(plan, s, {});
      Object.assign(s.foe, { phase: 'recover', until: 1e9, x: -900, y: -900 });
      return { plan, s };
    };
    const spots = Array.from({ length: 40 }, (_, i) => ({
      x: ARENA.left + 20 + ((i * 67) % (ARENA.right - ARENA.left - 40)),
      y: ARENA.top + 20 + ((i * 97) % (ARENA.bottom - ARENA.top - 40)),
    }));

    it('보이는 대로 틈을 찾아 걷기만 해도 어느 줄이든 지나간다', () => {
      for (const id of ['move.curtain', 'move.curtains'])
        for (const [i, at] of spots.entries()) {
          const { plan, s } = start(id, `wall${i}`, at);
          for (let t = 0; t < 9_000; t += STEP) {
            // 아직 지나가지 않은 줄 가운데 가장 가까운 것의 틈으로 간다
            const next = threats(plan, s)
              .filter((v) => v.kind === 'wall')
              .filter((v) => s.me.x * v.nx + s.me.y * v.ny > v.at - 20)
              .sort((a, b) => b.at - a.at)[0];
            const off = next ? next.gap - (next.nx === 0 ? s.me.x : s.me.y) : 0;
            const go = Math.abs(off) < 6 ? 0 : Math.sign(off);
            press(plan, s, next?.nx === 0 ? { moveX: go } : { moveY: go });
          }
          expect(s.me.hp, `${id} ${i}`).toBe(s.me.maxHp);
          expect(s.hazards).toEqual([]);
        }
    });

    it('장막이 지나가는 중에 또 불러도 같은 쪽에서 뒤를 잇는다', () => {
      for (let i = 0; i < 20; i++) {
        const { plan, s } = start('move.curtains', `again${i}`, spots[i]!);
        run(plan, s, 2_500, { moveX: i % 2 ? 1 : -1, moveY: i % 3 ? 1 : -1 });
        Object.assign(s.foe, { queue: ['move.curtains'], phase: 'windup', until: s.t });
        press(plan, s, {});
        const walls = s.hazards.flatMap((h) => (h.kind === 'wall' ? [h] : []));
        expect(walls.length).toBeGreaterThan(5);
        expect(new Set(walls.map((w) => `${w.nx},${w.ny}`)).size).toBe(1);
        for (const [n, w] of walls.slice(1).entries())
          expect(w.born - walls[n]!.born).toBeGreaterThanOrEqual(1_300);
      }
    });

    it('틈 밖에 가만히 서 있으면 한 줄에 한 번만 맞는다', () => {
      const { plan, s } = start('move.curtain', 'still', { x: 180, y: 290 });
      const [wall] = s.hazards;
      if (wall?.kind !== 'wall') throw new Error('장막이 아닙니다');
      s.hazards = [wall];
      const far = wall.gap > (wall.nx === 0 ? 180 : 290) ? -1 : 1;
      Object.assign(s.me, wall.nx === 0 ? { x: 180 + far * 120 } : { y: 290 + far * 120 });
      const events = run(plan, s, 6_000);
      expect(events.filter((e) => e.type === 'hurt')).toHaveLength(1);
    });

    it('그림자는 걸은 길을 뒤따르고, 계속 걸으면 안 맞고 멈춰 서면 맞는다', () => {
      const { plan, s } = start('move.shade', 'shade', { x: 60, y: 200 });
      const lag = 1_300;
      run(plan, s, lag - 600);
      expect(s.me.hp).toBe(s.me.maxHp);
      // 네모를 그리며 돈다
      const turns = [{ moveX: 1 }, { moveY: 1 }, { moveX: -1 }, { moveY: -1 }];
      for (let i = 0; i < 4; i++) run(plan, s, 1_000, turns[i]);
      expect(s.me.hp).toBe(s.me.maxHp);
      run(plan, s, lag + 200);
      expect(s.me.hp).toBeLessThan(s.me.maxHp);
      run(plan, s, 6_000);
      expect(s.hazards).toEqual([]);
    });

    it('그림자 가르기를 새기면 빈틈을 더 아프게 친다', () => {
      const trait = getGameData().gear.engrave.traits.find((v) => v.id === 'trait.shadow')!;
      expect(withTrait(config, trait).player.openMul).toBeCloseTo(config.player.openMul * 1.3);
    });
  });

  it('선 채로 구르면 눈앞의 것에게서 멀어진다(진짜가 어디인지 드러나지 않게)', () => {
    const s = cast('move.split');
    const twin = s.foe.twins[0]!;
    Object.assign(s.me, { x: twin.x, y: twin.y + 50 });
    press(p, s, { dash: true });
    expect(s.me.dash!.dy).toBeCloseTo(1);
  });

  it('불꼬리 달리기: 달린 자리에 불길이 남았다가 꺼진다', () => {
    const s = cast('move.run');
    const seen = Math.max(
      ...Array.from({ length: 90 }, () => {
        press(p, s, {});
        return s.hazards.filter((h) => h.kind === 'pool').length;
      }),
    );
    expect(seen).toBeGreaterThan(3);
    s.foe.phase = 'recover';
    s.foe.until = 1e9;
    run(p, s, 3_000);
    expect(s.hazards).toEqual([]);
  });
});

describe('해 먹는 어둠(M8-11a)', () => {
  const p = planOf('foe.sun_eater', 'style.sword', 'gear.fine');
  const { moves } = config.enemies.find((e) => e.id === 'foe.sun_eater')!;
  const lampMove = moves.find((m) => m.kind === 'lamps')!;
  const lampsOf = (s: DuelState) => {
    const h = s.hazards.find((v) => v.kind === 'lamps');
    return h?.kind === 'lamps' ? h : null;
  };
  /** 등불이 막 놓인 때 */
  const dark = () => {
    const s = facing(p, lampMove.id, 'windup', 0, 120);
    run(p, s, 50);
    return s;
  };
  /** 등불 곁에 서서 한 번 친다 */
  const kindle = (s: DuelState, i: number) => {
    const v = lampsOf(s)!.lamps[i]!;
    [s.me.x, s.me.y] = [v.x, v.y + 26];
    press(p, s, { attackPressed: true });
    return run(p, s, 350);
  };

  it('등불을 켜고 그 빛 안에 서면 덮치는 어둠에 안 다치고, 안 켜거나 밖에 서면 다친다', () => {
    const wait = (s: DuelState) => run(p, s, lampMove.kind === 'lamps' ? lampMove.tell : 0);
    const lazy = dark();
    expect(wait(lazy).map((e) => e.type)).toContain('dusk');
    expect(lazy.me.hp).toBeLessThan(lazy.me.maxHp);
    const lit = dark();
    expect(kindle(lit, 0).map((e) => e.type)).toContain('lit');
    const safe = structuredClone(lit);
    wait(safe);
    expect(safe.me.hp).toBe(safe.me.maxHp);
    [lit.me.x, lit.me.y] = [lampsOf(lit)!.lamps[1]!.x, lampsOf(lit)!.lamps[1]!.y];
    wait(lit);
    expect(lit.me.hp).toBeLessThan(lit.me.maxHp);
  });

  it('등불을 다 켜면 어둠이 걷히고 주저앉는다', () => {
    const s = dark();
    const n = lampsOf(s)!.lamps.length;
    const events = Array.from({ length: n }, (_, i) => kindle(s, i)).flat();
    expect(events.filter((e) => e.type === 'lit')).toHaveLength(n);
    expect(events.map((e) => e.type)).toContain('dawn');
    expect(s.foe.phase).toBe('stunned');
    expect(lampsOf(s)).toBeNull();
  });

  const gulp = moves.find((m) => m.kind === 'leap' && m.swallow)!;
  const swallowed = () => {
    const s = facing(p, gulp.id, 'gap', 0);
    const events = run(p, s, gulp.windup + 900).map((e) => e.type);
    expect(events).toContain('swallow');
    return s;
  };

  it('삼켜지면 배 속의 해를 깨고 나오고, 나오면 주저앉아 있다', () => {
    const s = swallowed();
    expect(isSwallowed(p, s)).toBe(true);
    s.me.safeUntil = 1e9;
    const sun = s.hazards.find((h) => h.kind === 'orb')!;
    for (let i = 0; i < 12 && isSwallowed(p, s); i++) {
      if (sun.kind === 'orb') [s.me.x, s.me.y] = [sun.x, sun.y + 40];
      press(p, s, { attackPressed: true });
      run(p, s, 330);
    }
    expect(isSwallowed(p, s)).toBe(false);
    expect(s.foe.phase).toBe('stunned');
    expect(foeIsOpen(p, s)).toBe(true);
  });

  it('못 깨면 다치며 뱉어지고 싸움은 이어진다', () => {
    const s = swallowed();
    const { hp } = s.me;
    const events = run(p, s, 12_000).map((e) => e.type);
    expect(events).toContain('spit');
    expect(s.me.hp).toBeLessThan(hp);
  });

  it('구르기로 피하면 삼켜지지 않는다', () => {
    const s = facing(p, gulp.id, 'gap', 0);
    s.me.safeUntil = 1e9;
    expect(run(p, s, gulp.windup + 900).map((e) => e.type)).toContain('land');
    expect(isSwallowed(p, s)).toBe(false);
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
