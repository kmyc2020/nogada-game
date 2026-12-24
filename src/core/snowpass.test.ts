import { fateOf } from './calendar';
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { fieldToday, gatesOf, roadOf } from './field';
import { fieldTripFor } from './fieldPlan';
import { standIn } from './field.testkit';
import { CLUES, cluesOf, legendsToday } from './legends';
import { addPet } from './pets';
import { reduce } from './reducer';
import { todos } from './todo';
import { createInitialState, type GameState } from './state';
import { peakWeatherOn, weatherOn } from './world';

const data = getGameData();
const field = data.fieldById['field.snowpass']!;
const GINSENG = 'legend.old_ginseng';
const CRACK: Action = { type: 'field/secret', secret: 'secret.snowpass_crack' };
const act = (s: GameState, a: Action) => reduce(s, a, data);

/** 산에 그 날씨가 오는 날 눈 고개에 선 사람 */
function climber(sky: string, ready?: (s: GameState) => void): GameState {
  const s = createInitialState(data, { seed: 'snow', now: 0 });
  s.player.gradeId = 'grade.g5';
  s.player.regionId = 'region.soljae';
  s.tools.owned.push('tool.weapon.sword5');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword5';
  while (peakWeatherOn(data, fateOf('snow'), s.clock.day).id !== sky) s.clock.day += 1;
  ready?.(s);
  return standIn(s, data, field);
}
const withGoat = (s: GameState) => {
  addPet(s, data, 'pet.goat');
  s.pets.gifts['pet.goat'] = 3;
};
const withNote = (s: GameState) => {
  s.legends.clues[GINSENG] = [CLUES.site];
};

describe('눈마루(M8-08c ④)', () => {
  it('솔재에서만 이어지고, 옆 마을로 빠지지 않는다', () => {
    expect(gatesOf(data, 'region.soljae').map((f) => f.id)).toContain(field.id);
    expect(roadOf(data, field.id).map((r) => r.id)).toEqual([
      'region.soljae',
      field.id,
      'field.icefall',
    ]);
  });

  it('마을에 비가 오거나 흐리면 산에는 눈, 폭풍이면 눈보라가 온다', () => {
    const above = new Map<string, Set<string>>();
    for (let day = 1; day <= 400; day++) {
      const below = weatherOn(data, fateOf('sky'), day).id;
      above.set(
        below,
        (above.get(below) ?? new Set()).add(peakWeatherOn(data, fateOf('sky'), day).id),
      );
    }
    expect([...above.get('weather.rain')!]).toEqual(['weather.snow']);
    expect([...above.get('weather.cloudy')!]).toEqual(['weather.snow']);
    expect([...above.get('weather.storm')!]).toEqual(['weather.blizzard']);
    expect([...above.get('weather.clear')!]).toEqual(['weather.clear']);
    expect([...above.get('weather.snow')!]).toEqual(['weather.snow']);
  });

  it('눈보라 치는 날에는 적이 세고 전리품이 두 배다', () => {
    const { rooms } = data.trailById[field.site]!;
    for (const [sky, mul, power] of [
      ['weather.snow', 1, 1],
      ['weather.blizzard', 2, data.fields.params.blizzard.damage],
    ] as const) {
      const s = climber(sky);
      const trip = fieldTripFor(s, data)!;
      expect(trip.sky!.id).toBe(sky);
      for (const foe of trip.foes) {
        const room = rooms.find((r) => r.kind === 'fight' && r.foe === foe.foeId)!;
        if (room.kind !== 'fight') continue;
        expect(foe.damage).toBeCloseTo(room.damage * power);
        const [low, high] = room.loot[0]!.qty;
        const { qty } = foe.loot[0]!;
        expect(qty % mul).toBe(0);
        expect(qty).toBeGreaterThanOrEqual(low * mul);
        expect(qty).toBeLessThanOrEqual(high * mul);
      }
    }
    // 마을과 같은 하늘인 숲은 폭풍이 와도 그대로다
    expect(
      fieldTripFor(
        standIn(climber('weather.blizzard'), data, data.fieldById['field.bamboo']!),
        data,
      )!.sky,
    ).toBeNull();
  });

  it('눈사람 장수를 처음 이기면 산삼 자리를 그린 쪽지를 받고, 그제야 바위틈이 열린다', () => {
    const s = climber('weather.clear');
    expect(act(s, CRACK).events[0]).toMatchObject({ type: 'action/rejected', reason: 'locked' });
    const win: Action = {
      type: 'field/door',
      door: 'door.snowman',
      result: { outcome: 'won', hp: 1, ate: 0, bombs: 0 },
    };
    const r = act(s, win);
    expect(r.events).toContainEqual({
      type: 'legend/clue',
      id: GINSENG,
      clue: CLUES.site,
      from: 'find',
    });
    expect(cluesOf(r.state, GINSENG)).toEqual([CLUES.site]);
    expect(act(r.state, CRACK).events.some((e) => e.type === 'field/secret-taken')).toBe(true);
  });

  it('눈 오는 날 염소와 함께여야 만나고, 어긋나면 무엇이 어긋났는지 알려 준다', () => {
    const news = (s: GameState) => {
      const e = act(s, CRACK).events.find((x) => x.type === 'field/secret-taken');
      return e?.type === 'field/secret-taken' ? (e.legend?.missed ?? null) : undefined;
    };
    const both = (s: GameState) => {
      withGoat(s);
      withNote(s);
    };
    // 1 = 때, 2 = 방법
    expect(news(climber('weather.clear', both))).toBe(1);
    expect(news(climber('weather.snow', withNote))).toBe(2);
    // 조건이 맞으면 날마다 확률이 올라 끝내 만난다
    let s = climber('weather.snow', both);
    let found = 0;
    for (let i = 0; i < 12 && !found; i++) {
      const plan = fieldTripFor(s, data)!.secrets[0]!;
      const r = act(s, CRACK);
      // 화면이 미리 받은 것과 실제로 얻은 것이 같다
      expect(r.events).toContainEqual(expect.objectContaining({ items: plan.loot }));
      found = r.state.fields.out!.bag['herb.old_ginseng'] ?? 0;
      s = structuredClone(r.state);
      if (found) break;
      do s.clock.day += 1;
      while (peakWeatherOn(data, fateOf('snow'), s.clock.day).id !== 'weather.snow');
      s = standIn(s, data, field);
    }
    expect(found).toBe(1);
    expect(s.legends.misses[GINSENG]).toBe(0);
    expect(s.stats[`legends.${GINSENG}`]).toBe(1);
    expect(cluesOf(s, GINSENG)).toHaveLength(4);
  });

  it('조건을 다 알면 갈 수 있는 날에만 오늘의 전설로 알린다', () => {
    const know = (s: GameState) => {
      s.legends.clues[GINSENG] = [0, 1, 2, 3];
    };
    const today = (s: GameState) => legendsToday(s, data).some((l) => l.id === GINSENG);
    const all = (s: GameState) => {
      know(s);
      withGoat(s);
    };
    expect(today(climber('weather.snow', all))).toBe(true);
    // 할 일은 눈 고개로 나가는 문을 가리킨다
    expect(todos(climber('weather.snow', all), data)).toContainEqual(
      expect.objectContaining({ kind: 'legend', at: 'field', site: field.id }),
    );
    expect(today(climber('weather.clear', all))).toBe(false);
    expect(today(climber('weather.snow', know))).toBe(false);
  });

  it('같은 날 다시 들어와도 같은 모습이다', () => {
    const s = climber('weather.snow');
    expect(fieldToday(s, field.id)).toEqual(fieldToday(climber('weather.snow'), field.id));
  });
});
