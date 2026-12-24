import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { addPet } from './pets';
import { combatOf } from '../data/foes';
import {
  ARENA,
  duelEnemy,
  markOf,
  NO_TALENTS,
  startDuel,
  stepDuel,
  withTrait,
  type DuelPlan,
} from './duel';
import { doorBoss } from './field';
import { fieldTripFor } from './fieldPlan';
import { engraveBlock, engraveCost } from './gear';
import { huntDoors, isSealed, natureOf, prepsFor, sniffTrace, traceOf } from './hunts';
import { addToInventory } from './inventory';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import type { Action } from './actions';
import type { GameEvent } from './events';

const data = getGameData();
const { hunts } = data.fields;
const FOX = 'door.ember_fox';
const { field, door } = huntDoors(data).find((x) => x.door.id === FOX)!;

/** 대상인이고 무기·갑옷을 갖춘 사람 */
function hunter(seed = 'hunt'): GameState {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.player.money = 1_000_000;
  s.tools.owned.push('tool.weapon.sword4', 'tool.armor.vest4');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword4';
  s.tools.equipped['slot.armor'] = 'tool.armor.vest4';
  return s;
}
/** 문이 있는 필드에 선 사람 */
function atDoor(s = hunter()): GameState {
  let now = reduce(s, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 }, data).state;
  now = reduce(now, { type: 'field/go', to: field.id }, data).state;
  expect(now.fields.out?.at).toBe(field.id);
  return now;
}
const fight = {
  type: 'field/door',
  door: FOX,
  result: { outcome: 'won', hp: 1, ate: 0, bombs: 0 },
} as const;
const open = (s: GameState): GameState => {
  const next = structuredClone(s);
  next.fields.traces[FOX] = { found: hunts.need, missed: 0 };
  return next;
};

describe('흔적으로 여는 문(M8-06a)', () => {
  it('늦어도 정해진 판 안에 하나씩 나오고, 다 모으면 문이 열려 더는 나오지 않는다', () => {
    for (let n = 0; n < 20; n++) {
      const s = hunter(`trace${n}`);
      const seen: GameEvent[] = [];
      let rounds = 0;
      while (isSealed(s, data, door)) {
        sniffTrace(s, data, (e) => seen.push(e));
        rounds += 1;
        expect(rounds).toBeLessThanOrEqual(hunts.within * hunts.need);
      }
      expect(seen).toHaveLength(hunts.need);
      expect(seen.at(-1)).toMatchObject({ door: FOX, field: field.id, found: hunts.need });
      sniffTrace(s, data, (e) => seen.push(e));
      expect(seen).toHaveLength(hunts.need);
    }
  });

  it('때가 되기 전이나 다른 고장에서는 나오지 않는다', () => {
    const early = hunter();
    early.player.gradeId = 'grade.g3';
    const away = hunter();
    away.player.regionId = 'region.meonmul';
    for (const s of [early, away]) {
      const seen: GameEvent[] = [];
      for (let i = 0; i < 20; i++) sniffTrace(s, data, (e) => seen.push(e));
      // 다른 고장에서는 그 고장의 큰 사냥 흔적만 나온다
      if (s === early) expect(seen).toEqual([]);
      for (const e of seen) expect(e).not.toMatchObject({ door: FOX });
      expect(traceOf(s, FOX)).toEqual({ found: 0, missed: 0 });
    }
  });

  it('직접 한 판을 끝내면 흔적을 찾아본다', () => {
    const s = hunter();
    s.fields.traces[FOX] = { found: 0, missed: hunts.within - 1 };
    const job = data.jobs.carry;
    const on = reduce(s, { type: 'job/start', jobId: job.id, zoneId: 'errand.rice_sacks' }, data);
    expect(on.state.jobs.active).not.toBeNull();
    const result = { delivered: 5, drops: [] };
    const done = reduce(on.state, { type: 'job/complete', result }, data);
    expect(done.events).toContainEqual(expect.objectContaining({ type: 'hunt/trace', found: 1 }));
  });

  it('잠긴 문은 두드릴 수 없고, 이기면 나흘 뒤에 다시 열린다', () => {
    const s = atDoor();
    expect(reduce(s, fight, data).events[0]).toMatchObject({ reason: 'door-sealed' });
    // 앞까지 가 봤어도 이정표 돌로 가서 헛걸음하지 않는다
    const home = hunter();
    home.fields.doors[FOX] = 0;
    const warp: Action = { type: 'field/warp', door: FOX, foods: [], bombs: 0 };
    expect(reduce(home, warp, data).events[0]).toMatchObject({ reason: 'door-sealed' });
    expect(reduce(open(home), warp, data).state.fields.out?.at).toBe(field.id);
    expect(fieldTripFor(s, data)!.doors.find((d) => d.id === FOX)!.hunt).toMatchObject({
      found: 0,
    });
    const { state, events } = reduce(open(s), fight, data);
    expect(events[0]).toMatchObject({ outcome: 'won', firstWin: true, rank: 'hunt' });
    expect(state.fields.out!.bag['loot.ember_tail']).toBe(1);
    expect(reduce(state, fight, data).events[0]).toMatchObject({ reason: 'door-closed' });
  });
});

describe('성질과 준비 넷', () => {
  const nature = natureOf(data, door)!;
  const ready = (s: GameState) => prepsFor(s, data, nature).flatMap((p) => (p.ok ? [p.kind] : []));

  it('준비 하나마다 하나씩 켜지고, 그만큼 보스가 약해진다', () => {
    const s = hunter();
    let before = doorBoss(s, data, field, door);
    expect(ready(s)).toEqual([]);
    const steps: [string, () => void][] = [
      ['pet', () => (s.pets.with = [addPet(s, data, 'pet.otter').no])],
      ['food', () => (s.kitchen.meal = { day: s.clock.day, itemId: 'meal.sea_stew', tier: 0 })],
      ['gem', () => (s.gear.gems['tool.armor.vest4'] = ['gem.pearl'])],
      ['alloy', () => (s.gear.alloy['tool.weapon.sword4'] = 'alloy.snow')],
    ];
    steps.forEach(([kind, prepare], i) => {
      prepare();
      expect(ready(s)).toHaveLength(i + 1);
      expect(ready(s)).toContain(kind);
      const now = doorBoss(s, data, field, door);
      expect(now.hp).toBeLessThan(before.hp);
      expect(now.damage).toBeLessThan(before.damage);
      before = now;
    });
  });

  it('어제 먹은 것, 뒤에 선 펫, 벗어 둔 장비의 보석은 세지 않는다', () => {
    const s = hunter();
    s.kitchen.meal = { day: s.clock.day - 1, itemId: 'meal.sea_stew', tier: 0 };
    s.pets.with = [addPet(s, data, 'pet.puppy').no, addPet(s, data, 'pet.otter').no];
    s.tools.owned.push('tool.weapon.club4');
    s.gear.gems['tool.weapon.club4'] = ['gem.pearl'];
    expect(ready(s)).toEqual([]);
    // 망가진 칼은 들고 있어도 1단 칼로 싸우니 박은 것도 듣지 않는다
    s.gear.gems['tool.weapon.sword4'] = ['gem.pearl'];
    expect(ready(s)).toEqual(['gem']);
    s.gear.wear['tool.weapon.sword4'] = 100;
    expect(ready(s)).toEqual([]);
  });
});

describe('에픽 버릇 불씨 날', () => {
  it('이겨 봐야 배우고, 꼬리털이 따로 든다', () => {
    const s = hunter();
    const tool = data.toolById['tool.weapon.sword4']!;
    const cost = engraveCost(s, data, tool, 'trait.ember');
    expect(cost.items.map((i) => i.itemId)).toContain('loot.ember_tail');
    for (const i of cost.items) addToInventory(s.inventory, i.itemId, i.qty);
    // 대장간이 있는 솔재에서, 모루에게 새기는 법을 배웠다
    s.player.regionId = 'region.soljae';
    const smith = {
      ...data,
      statById: {
        ...data.statById,
        'gear.engrave': { ...data.statById['gear.engrave']!, default: 1 },
      },
      stats: data.stats.map((x) => (x.id === 'gear.engrave' ? { ...x, default: 1 } : x)),
    };
    expect(engraveBlock(s, smith, tool.id, 'trait.quick')).toBeNull();
    expect(engraveBlock(s, smith, tool.id, 'trait.ember')).toBe('locked');
    s.fields.doors[FOX] = 3;
    expect(engraveBlock(s, smith, tool.id, 'trait.ember')).toBeNull();
  });

  /** 불씨 날로 가만히 선 적을 때린다. frames 동안 모아치기를 every마다 */
  const swing = (enemyId: string, o: { every: number; frames: number; echo?: number }) => {
    const ember = data.gear.engrave.traits.find((x) => x.id === 'trait.ember')!;
    const config = withTrait(combatOf(data.combat), ember);
    const plan: DuelPlan = {
      config,
      enemyId,
      weaponId: 'style.sword',
      gearId: data.combat.gears[0]!.id,
      seed: 'burn',
      foe: { hp: 500, damage: 0 },
      kit: {
        hp: 9999,
        maxHp: 9999,
        attackMul: 1,
        foods: [],
        bombs: 0,
        talents: { ...NO_TALENTS, heavyEcho: o.echo ?? 0 },
      },
    };
    const s = startDuel(plan);
    const hits: { at: number; burn: boolean; heavy: boolean; amount: number; split: boolean }[] =
      [];
    for (let i = 0; i < o.frames; i++) {
      const mark = markOf(s);
      s.me.x = mark.x;
      s.me.y = Math.min(ARENA.bottom - 20, mark.y + duelEnemy(plan).radius + 20);
      const t = i % o.every;
      stepDuel(plan, s, 16, {
        moveX: 0,
        moveY: 0,
        attackHeld: t < 70,
        attackPressed: t === 0,
        dash: false,
        throw: false,
        eat: false,
        bomb: false,
        pet: false,
      });
      for (const e of s.events)
        if (e.type === 'hit')
          hits.push({
            at: s.t,
            burn: !!e.burn,
            heavy: e.heavy,
            amount: e.amount,
            split: s.foe.twins.length > 0,
          });
    }
    return hits;
  };
  const sum = (list: { amount: number }[]) => list.reduce((n, h) => n + h.amount, 0);

  it('모아치기 피해의 절반이 조금 뒤까지 더 들어가고, 이어 치거나 메아리가 쳐도 버려지지 않는다', () => {
    for (const echo of [0, 0.5])
      for (const every of [80, 200]) {
        const hits = swing('foe.boar', { every, frames: 3000, echo });
        const heavy = sum(hits.filter((h) => h.heavy));
        const burnt = sum(hits.filter((h) => h.burn));
        expect(heavy).toBeGreaterThan(200);
        // 끝날 때 덜 탄 것과 반올림만큼만 모자란다
        expect(burnt / heavy, `메아리 ${echo}, 간격 ${every}`).toBeGreaterThan(0.38);
        expect(burnt / heavy).toBeLessThan(0.58);
      }
  });

  it('둔갑한 동안에는 멈추고, 풀린 뒤에도 하나씩 탄다', () => {
    const burns = swing('foe.ember_fox', { every: 80, frames: 6000 }).filter((h) => h.burn);
    expect(burns.length).toBeGreaterThan(10);
    expect(burns.some((h) => h.split)).toBe(false);
    burns.slice(1).forEach((h, i) => expect(h.at - burns[i]!.at).toBeGreaterThan(400));
  });
});
