import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { standIn } from './field.testkit';
import { fameTier } from './fame';
import { isLegendTime } from './legends';
import { itemCount } from './selectors';
import { addPet, canReach, mountOf } from './pets';
import { reduce } from './reducer';
import { secretKey } from './secrets';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const BOMB = data.jobs.explore.params.bombItem;
const all = data.fields.fields.flatMap((field) => field.secrets.map((s) => ({ field, s })));
const act = (s: GameState, a: Action) => reduce(s, a, data);
const no = (s: GameState, a: Action) => {
  const e = act(s, a).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
const take = (secret: string): Action => ({ type: 'field/secret', secret });

/** 그 숨은 곳이 있는 필드에 서 있는 사람. ready면 열쇠도 갖췄다 */
function finder({ field, s: secret }: (typeof all)[number], ready: boolean): GameState {
  const base = createInitialState(data, { seed: 'secret', now: 0 });
  base.player.gradeId = 'grade.g5';
  base.tools.owned.push('tool.weapon.sword1');
  base.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  const { open } = secret;
  if (ready && open.by === 'pet') {
    addPet(base, data, open.pet);
  }
  if (ready && open.by === 'ride')
    addPet(base, data, data.pets.pets.find((p) => p.ride && canReach(p.ride, open.way))!.id);
  // 초전설의 자리는 제 하늘이 뜬 날에만 있다
  const { only } = secret;
  while (only && !isLegendTime(base, data, data.legendById[only]!, base.clock.day))
    base.clock.day += 1;
  if (ready && open.by === 'clue') base.legends.clues[open.legend] = [1];
  if (ready && (open.by === 'trick' || open.by === 'skill')) {
    const job = open.by === 'skill' ? data.legendById[open.legend]!.job : 'job.explore';
    const fame = data.fameByJob[job]!;
    base.fame.points[fame.id] = 1_000_000;
    expect(fameTier(base, data, fame.id)).toBeGreaterThan(0);
  }
  const s = standIn(base, data, field);
  if (ready && open.by === 'bomb') {
    s.inventory.push({ itemId: BOMB, qty: 2, age: 0, quality: 0 });
    s.fields.out!.bombs = 2;
  }
  return s;
}

describe('숨은 곳(M8-08c ②)', () => {
  it('여는 법마다 둘씩이고, 그림 쪽지로 여는 곳이 하나, 솜씨로 여는 초전설 자리가 둘 있다', () => {
    const ways = all.map(({ s }) => (s.open.by === 'pet' ? s.open.pet : s.open.by));
    const count = Object.fromEntries(ways.map((w) => [w, ways.filter((v) => v === w).length]));
    expect(count).toEqual({
      bomb: 2,
      trick: 2,
      'pet.badger': 2,
      'pet.magpie': 2,
      'pet.otter': 2,
      'pet.goat': 2,
      clue: 1,
      skill: 2,
      ride: 13,
    });
  });

  it.each(all.map((x) => [x.s.name, x] as const))('%s: 열쇠가 있어야 열린다', (_, x) => {
    expect(no(finder(x, false), take(x.s.id))).toBe('locked');
    const { state, events } = act(finder(x, true), take(x.s.id));
    const got = events.find((e) => e.type === 'field/secret-taken');
    expect(got).toMatchObject({ secret: x.s.id, first: true });
    if (got?.type !== 'field/secret-taken') return;
    for (const { itemId, qty } of got.items) expect(state.fields.out!.bag[itemId]).toBe(qty);
    expect(no(state, take(x.s.id))).toBe('nothing-here');
  });

  it('타고 가는 숨은 길은 한 번 열었어도 다시 타고 가야 한다(M9-05 ③)', () => {
    const x = all.find(({ s }) => s.open.by === 'ride')!;
    const state = structuredClone(act(finder(x, true), take(x.s.id)).state);
    expect(mountOf(state, data)).not.toBeNull();
    state.clock.day += x.s.again;
    state.pets.with = [];
    expect(secretKey(state, data, x.s)).toBe(false);
  });

  it('한 번 열면 열쇠 없이도 며칠 뒤 다시 꺼내고, 처음 연 경험치는 한 번뿐이다', () => {
    const x = all.find(({ s }) => s.open.by === 'bomb')!;
    const start = finder(x, true);
    const opened = act(start, take(x.s.id)).state;
    expect(itemCount(opened, BOMB)).toBe(1);
    expect(opened.fields.out!.bombs).toBe(1);
    expect(opened.fields.out!.used[BOMB]).toBe(1);
    expect(opened.self.xp - start.self.xp).toBe(data.level.xp.first);

    const later = structuredClone(opened);
    later.fields.out!.bombs = 0;
    later.clock.day = 1 + x.s.again - 1;
    expect(no(later, take(x.s.id))).toBe('nothing-here');
    later.clock.day += 1;
    const again = act(later, take(x.s.id));
    expect(again.events[0]).toMatchObject({ type: 'field/secret-taken', first: false });
    expect(itemCount(again.state, BOMB)).toBe(1);
    expect(again.state.self.xp).toBe(later.self.xp);
  });

  it('본 곳만 기억하고, 다른 필드의 것은 열지 못한다', () => {
    const [x, other] = [all[0]!, all.at(-1)!];
    const s = finder(x, false);
    const seen = act(s, { type: 'field/spot', secret: x.s.id }).state;
    expect(seen.fields.secrets).toEqual({ [x.s.id]: 0 });
    expect(no(seen, { type: 'field/spot', secret: x.s.id })).toBe('already-done');
    expect(no(seen, take(x.s.id))).toBe('locked');
    expect(no(s, take(other.s.id))).toBe('unknown-field');
  });
});
