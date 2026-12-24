/** 펫 겨루기: 셋을 고르고, 한 명씩, 처음 이기면 재주를 배운다 (M9-06) */
import { describe, expect, it } from 'vitest';
import { playRingBot, type RingSkill } from '../../sim/ringBot';
import { getGameData } from '../data';
import type { Action } from './actions';
import {
  BEATEN_BY,
  canAct,
  masterTeam,
  playRing,
  ringPet,
  startRing,
  type RingSetup,
} from './petRing';
import { equipBlock, goalBlock, petKit, skillOf } from './petSkills';
import { addPet, petOf } from './pets';
import { reduce } from './reducer';
import { nextMaster, ringTips } from './ring';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { masters } = data.ring;
const start = (n = 3): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'ring', now: 0 }));
  s.pets.owned = [];
  for (const id of ['pet.puppy', 'pet.otter', 'pet.goat'].slice(0, n)) addPet(s, data, id);
  return s;
};
const nos = (s: GameState) => s.pets.owned.map((p) => p.no);
const run = (s: GameState, ...actions: Action[]) => {
  let state = s;
  let events: ReturnType<typeof reduce>['events'] = [];
  for (const a of actions) ({ state, events } = reduce(state, a, data));
  return { state, events, no: events.find((e) => e.type === 'action/rejected') };
};
const enter = (s: GameState, n: number): Action => ({
  type: 'ring/enter',
  who: masters[n]!.id,
  team: nos(s),
});
const finish = (won: boolean): Action => ({ type: 'ring/finish', won });

describe('펫 겨루기 터', () => {
  it('셋을 데리고, 한 시간을 들여, 아래부터 한 명씩', () => {
    const two = start(2);
    expect(run(two, enter(two, 0)).no).toMatchObject({ reason: 'unknown-pet' });
    const s = start();
    expect(run(s, enter(s, 1)).no).toMatchObject({ reason: 'locked' });
    const same = { type: 'ring/enter', who: masters[0]!.id, team: [1, 1, 2] } satisfies Action;
    expect(run(s, same).no).toMatchObject({ reason: 'unknown-pet' });
    const { state } = run(s, enter(s, 0));
    expect(state.clock.hour).toBe(s.clock.hour + data.ring.hours);
    expect(state.ring).toMatchObject({ at: { who: masters[0]!.id, team: nos(s) }, bouts: 1 });
    expect(run(state, enter(s, 0)).no).toMatchObject({ reason: 'already-done' });
  });
  it('처음 이기면 상금과 재주를 받고, 다시 이기면 하트만 얻는다', () => {
    const s = start();
    const m = masters[0]!;
    expect(goalBlock(s, data, nos(s)[1]!, m.skill)).toBe('locked');
    const first = run(s, enter(s, 0), finish(true));
    expect(first.state.player.money).toBe(s.player.money + m.money);
    const [lead, second] = nos(s).map((no) => petOf(first.state, data, no)!);
    expect(lead!.own.skills.known).toContain(m.skill);
    expect(equipBlock(first.state, data, lead!.own.no, m.skill, false)).toBeNull();
    expect(second!.own.bond).toBe(data.ring.bond.won);
    expect(goalBlock(first.state, data, second!.own.no, m.skill)).toBeNull();
    expect(nextMaster(first.state, data)).toBe(masters[1]);
    const again = run(first.state, enter(s, 0), finish(true));
    expect(again.state.player.money).toBe(first.state.player.money);
    expect(run(again.state, finish(true)).no).toMatchObject({ reason: 'nothing-here' });
  });
  it('질 때마다 버릇을 하나씩 듣고, 져도 조금 친해진다', () => {
    const s = start();
    const m = masters[0]!;
    const one = run(s, enter(s, 0), finish(false));
    expect(one.events.find((e) => e.type === 'ring/finished')).toMatchObject({ tip: m.tips[0] });
    expect(one.state.pets.owned[0]!.bond).toBe(data.ring.bond.lost);
    const two = run(one.state, enter(s, 0), finish(false));
    expect(ringTips(two.state, data, m)).toEqual(m.tips);
  });
  it('마지막 고수를 이기면 선물을 받는다', () => {
    const s = start();
    for (const m of masters.slice(0, -1)) s.ring.wins[m.id] = 1;
    const { events } = run(s, enter(s, masters.length - 1), finish(true));
    expect(events.find((e) => e.type === 'ring/finished')).toMatchObject({
      gift: masters.at(-1)!.gift,
    });
  });
});

describe('겨루기의 규칙', () => {
  const setup = (n: number, seed: string): RingSetup => {
    const master = masters[n]!;
    const theirs = masterTeam(data, master);
    // 고수의 기량을 뺀, 똑같이 자란 펫 셋
    const mine = masterTeam(data, { ...master, craft: 1 });
    return { seed, rules: data.ring.rules, master, mine, theirs };
  };
  const rate = (n: number, skill: RingSkill, games = 60) => {
    let won = 0;
    for (let i = 0; i < games; i++) won += Number(playRingBot(setup(n, `r${i}`), skill).won);
    return won / games;
  };
  it('같은 씨앗이면 같은 판이고, 원래 판은 바뀌지 않는다', () => {
    const g = startRing(setup(3, 'same'));
    const before = JSON.stringify(g);
    const a = playRing(g, { do: 'hit' });
    expect(JSON.stringify(g)).toBe(before);
    expect(JSON.stringify(playRing(g, { do: 'hit' }))).toBe(JSON.stringify(a));
  });
  it('거짓 몸짓도 버릇이다: 이기는 수가 늘 있다', () => {
    expect(BEATEN_BY[BEATEN_BY[BEATEN_BY.hit]]).toBe('hit');
    const g = startRing(setup(0, 'first'));
    expect(canAct(g, { do: 'trick' })).toBe(false);
    expect(canAct(g, { do: 'swap', to: 0 })).toBe(false);
  });
  it('첫 고수는 몸짓만 믿어도 이기고, 뒤의 고수는 버릇을 읽어야 이긴다', () => {
    expect(rate(0, 'trust')).toBeGreaterThan(0.9);
    for (let n = 0; n < masters.length; n++) {
      expect(rate(n, 'reader'), `${masters[n]!.name} 읽는 사람`).toBeGreaterThan(0.75);
      if (n >= 4) {
        expect(rate(n, 'random'), `${masters[n]!.name} 아무거나`).toBeLessThan(0.3);
        expect(rate(n, 'trust'), `${masters[n]!.name} 믿는 사람`).toBeLessThan(0.65);
      }
    }
  }, 30_000);
  it('높은 등급이 더 세고, 끼운 재주가 판에서도 듣는다', () => {
    const s = start();
    addPet(s, data, 'pet.moon_rabbit');
    const kit = (i: number) => petKit(s, data, petOf(s, data, s.pets.owned[i]!.no)!);
    const might = (i: number) => ringPet(data, petOf(s, data, s.pets.owned[i]!.no)!, kit(i)).might;
    expect(might(3)).toBeGreaterThan(might(0) * 2);
    const plain = might(0);
    s.pets.owned[0]!.skills.on = [data.pets.skills.list.find((k) => (k.duel?.power ?? 0) > 0)!.id];
    expect(might(0)).toBeGreaterThan(plain);
    expect(masters.every((m) => skillOf(data, m.skill)?.group === 'master')).toBe(true);
  });
});
