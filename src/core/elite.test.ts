/** 제 적이 지키는 돌문(M8-08d ②): 정예 열둘과 갯벌 우두머리 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { doorBeaten, doorBoss, doorOpensOn } from './field';
import { fieldTripFor } from './fieldPlan';
import { rarityOf } from './rarity';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const bamboo = data.fieldById['field.bamboo']!;
const chief = bamboo.doors.find((d) => d.id === 'door.rooster_chief')!;
const all = data.fields.fields.flatMap((field) => field.doors.map((door) => ({ field, door })));
const guarded = all.filter((x) => x.door.guard);
const act = (s: GameState, a: Action) => reduce(s, a, data);

function atBamboo(): GameState {
  const s = createInitialState(data, { seed: 'elite', now: 0 });
  s.player.gradeId = 'grade.g2';
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  return act(s, { type: 'field/enter', to: bamboo.id, foods: [], bombs: 0 }).state;
}
const fight = (outcome: 'won' | 'lost', door = chief.id): Action => ({
  type: 'field/door',
  door,
  result: { outcome, hp: outcome === 'won' ? 1 : 0, ate: 0, bombs: 0 },
});

describe('제 적이 지키는 돌문(M8-08d)', () => {
  it('정예의 문이 열둘, 산길과 따로인 우두머리가 둘(물범·도적 두목), 준최종이 넷, 최종이 다섯이다', () => {
    const ranks = guarded.map((x) => x.door.guard!.rank);
    expect(ranks.filter((r) => r === 'elite')).toHaveLength(12);
    expect(ranks.filter((r) => r === 'boss')).toHaveLength(2);
    expect(ranks.filter((r) => r === 'hunt')).toHaveLength(4);
    expect(ranks.filter((r) => r === 'final')).toHaveLength(5);
    expect(new Set(guarded.map((x) => x.door.guard!.foe)).size).toBe(guarded.length);
  });

  it('어느 날 이겨도 레어를 하나는, 준최종은 에픽을 둘, 최종은 전설 둘과 에픽 셋을 준다', () => {
    const s = structuredClone(atBamboo());
    const least = {
      elite: { rare: 1 },
      boss: { rare: 1 },
      hunt: { epic: 2 },
      final: { legend: 2, epic: 3 },
    };
    for (const { field, door } of guarded)
      for (let day = 1; day <= 12; day++) {
        s.clock.day = day;
        const { loot } = doorBoss(s, data, field, door);
        for (const [grade, n] of Object.entries(least[door.guard!.rank]))
          expect(
            loot.reduce((m, l) => m + (rarityOf(data, l.itemId) === grade ? l.qty : 0), 0),
            `${door.id} ${day}일째 ${grade}`,
          ).toBeGreaterThanOrEqual(n);
      }
  });

  it('이기면 전리품과 경험치·사냥꾼 명성을 얻고, 산길의 기록은 그대로다', () => {
    const s = atBamboo();
    const plan = fieldTripFor(s, data)!.doors.find((d) => d.id === chief.id)!;
    expect(plan).toMatchObject({ foeId: 'foe.rooster_chief', elite: true });
    const { state, events } = act(s, fight('won'));
    expect(events[0]).toMatchObject({ outcome: 'won', firstWin: true, rank: 'elite' });
    for (const l of plan.loot) expect(state.fields.out!.bag[l.itemId]).toBe(l.qty);
    expect(state.explore).toEqual(s.explore);
    expect(state.fields.out!.won ?? null).toBeNull();
    expect(state.self.xp - s.self.xp).toBe(data.level.xp.elite - data.level.xp.fight);
    const hunter = data.fameByJob[data.jobs.explore.id]!.id;
    expect(state.fame.points[hunter]).toBe(data.fame.points.elite);
    expect(doorBeaten(state, bamboo, chief)).toBe(true);
    expect(doorOpensOn(state, data, chief)).toBe(s.clock.day + chief.again);
    expect(act(state, fight('won')).events[0]).toMatchObject({ reason: 'door-closed' });
    // 우두머리 멧돼지의 문은 그대로 열려 있고 아직 못 이긴 채다
    const boar = bamboo.doors.find((d) => !d.guard)!;
    expect(doorOpensOn(state, data, boar)).toBeNull();
    expect(doorBeaten(state, bamboo, boar)).toBe(false);
  });

  it('지면 마을로 돌아오지만 우두머리가 지치지는 않고, 문은 이튿날도 열려 있다', () => {
    const { state } = act(atBamboo(), fight('lost'));
    expect(state.fields.out).toBeNull();
    expect(state.explore['trail.backhill']!.tired).toBe(0);
    expect(state.fields.doors[chief.id]).toBe(0);
    expect(doorOpensOn(state, data, chief)).toBeNull();
    expect(doorBeaten(state, bamboo, chief)).toBe(false);
  });

  it('이긴 자리에서 레어 펫이 따라나서고, 돌아온 셈에 친구로 남는다(M8-08e)', () => {
    const seen = new Set<boolean>();
    for (let n = 0; n < 40 && seen.size < 2; n++) {
      const s = structuredClone(atBamboo());
      s.meta.seed = `pet${n}`;
      const { state, events } = act(s, fight('won'));
      const joined = events.find((e) => e.type === 'pet/joined');
      seen.add(!!joined);
      if (joined?.type !== 'pet/joined') {
        expect(state.pets.misses['pet.bee']).toBe(1);
        continue;
      }
      expect(joined).toMatchObject({ petId: 'pet.bee', follows: true });
      expect(state.pets.owned).toMatchObject([{ no: joined.no, kind: 'pet.bee' }]);
      expect(state.fields.out!.met).toContainEqual({ petId: 'pet.bee', friend: true });
    }
    expect(seen.size).toBe(2);
    // 지면 아무도 따라오지 않고, 확률도 그대로다
    expect(act(atBamboo(), fight('lost')).state.pets).toMatchObject({ owned: [], misses: {} });
  });
});
