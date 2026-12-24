/** 달 없는 밤 마을 지키기의 규칙 (M9-20c) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  act,
  canDo,
  isLit,
  isSeen,
  startWatch,
  wavesOf,
  type FoeKind,
  type WatchGame,
} from './watch';

const { foes, levels } = getGameData().watch;
const start = (helpers: Parameters<typeof startWatch>[0]['helpers'] = [], prep = 3): WatchGame => ({
  ...startWatch({ seed: 'w', level: levels[0]!, foes, helpers, prep }),
  foes: [],
});
const night = (g: WatchGame): WatchGame => ({ ...act(g, { type: 'next' }), turn: 100 - 100 });
const put = (g: WatchGame, kind: FoeKind, c: number, r: number): WatchGame => ({
  ...g,
  foes: [...g.foes, { no: 90 + g.foes.length, kind, hp: foes[kind].hp, c, r }],
});
const next = (g: WatchGame) => act(g, { type: 'next' });
const find = (g: WatchGame, no = 90) => g.foes.find((f) => f.no === no);

describe('달 없는 밤의 규칙', () => {
  it('같은 씨앗이면 같은 밤이고, 적힌 수만큼 온다', () => {
    for (const level of levels) {
      const setup = { seed: 'a', level, foes, helpers: [], prep: 3 };
      const w = wavesOf(setup);
      expect(w).toEqual(wavesOf(setup));
      const count = level.come.reduce((n, c) => n + c.count, 0) + (level.boss ? 1 : 0);
      expect(w).toHaveLength(count);
      expect(new Set(w.map((x) => `${x.turn}/${x.c}`)).size).toBe(count);
    }
  });

  it('미리 놓은 것은 도로 거둘 수 있고, 밤이 되면 못 거둔다', () => {
    let g = act(start(), { type: 'fence', c: 1, r: 3 });
    expect(g.prep).toBe(2);
    expect(canDo(g, { type: 'fence', c: 1, r: 3 })).toBe(false);
    g = act(g, { type: 'back', c: 1, r: 3 });
    expect(g.prep).toBe(3);
    g = night(act(g, { type: 'fence', c: 1, r: 3 }));
    expect(canDo(g, { type: 'back', c: 1, r: 3 })).toBe(false);
    expect(g.hands).toBe(2);
  });

  it('숲 바로 앞줄에는 못 놓고, 등불은 셋까지다', () => {
    let g = start([], 9);
    expect(canDo(g, { type: 'fence', c: 0, r: 0 })).toBe(false);
    for (const c of [0, 2, 4]) g = act(g, { type: 'lamp', c, r: 2 });
    expect(canDo(g, { type: 'lamp', c: 0, r: 4 })).toBe(false);
  });

  it('어두운 곳의 적은 돌로 못 맞힌다. 비추면 맞힌다', () => {
    let g = put(night(start()), 'raccoon', 2, 1);
    expect(isSeen(g, find(g)!)).toBe(false);
    expect(canDo(g, { type: 'stone', c: 2, r: 1 })).toBe(false);
    g = act(g, { type: 'lamp', c: 1, r: 2 });
    expect(isLit(g, 2, 1)).toBe(true);
    g = act(g, { type: 'stone', c: 2, r: 1 });
    expect(find(g)!.hp).toBe(1);
  });

  it('멧돼지는 울타리를 부수고, 너구리는 넘고, 들쥐는 막힌다', () => {
    const fenced = (kind: FoeKind) =>
      next(put(night(act(start(), { type: 'fence', c: 2, r: 3 })), kind, 2, 2));
    expect(fenced('boar').things).toHaveLength(0);
    expect(find(fenced('raccoon'))!.r).toBe(3);
    const rat = fenced('rat');
    expect(find(rat)!.r).toBe(2);
    expect(rat.things[0]).toMatchObject({ hp: 2 });
  });

  it('덫은 한 번 물고 사라지고, 박쥐는 날아 넘지만 불빛에는 못 들어온다', () => {
    const trapped = (kind: FoeKind) =>
      next(put(night(act(start(), { type: 'trap', c: 2, r: 3 })), kind, 2, 2));
    expect(find(trapped('raccoon'))).toBeUndefined();
    expect(trapped('raccoon').things).toHaveLength(0);
    expect(trapped('bat').things).toHaveLength(1);
    const lit = next(put(night(act(start(), { type: 'lamp', c: 2, r: 4 })), 'bat', 2, 2));
    expect(find(lit)).toMatchObject({ r: 2 });
  });

  it('도깨비는 등불을 끄고, 징은 모두를 한 줄 물린 뒤 한동안 쉰다', () => {
    const g = night(act(start(), { type: 'lamp', c: 2, r: 3 }));
    expect(next(put(g, 'goblin', 2, 2)).things).toHaveLength(0);
    const rung = act(put(put(g, 'rat', 0, 3), 'rat', 0, 2), { type: 'gong' });
    expect(rung.foes.map((f) => f.r)).toEqual([2, 1]);
    expect(canDo(rung, { type: 'gong' })).toBe(false);
  });

  it('마을에 닿으면 등불이 꺼지고, 다 꺼지면 진다. 날이 밝으면 이긴다', () => {
    const g = put(night(start()), 'raccoon', 0, 5);
    expect(next(g).lights).toBe(4);
    expect(next({ ...g, lights: 1 }).phase).toBe('lost');
    const dawn = { ...put(night(start()), 'boar', 0, 0), turn: levels[0]!.turns + 4 };
    expect(next(dawn).phase).toBe('won');
  });

  it('이웃마다 재주를 부린다', () => {
    const stand = (
      help: Parameters<typeof start>[0],
      kind: FoeKind,
      c: number,
      r: number,
      turn = 0,
    ) => {
      const g = act(start(help), { type: 'helper', id: help![0]!.id, c: 2, r: 4 });
      return next({ ...put(night(g), kind, c, r), turn });
    };
    const h = (help: never, power = 0) => [{ id: 'x', help, power }];
    expect(find(stand(h('shoot' as never), 'boar', 2, 0))!.hp).toBe(2);
    expect(find(stand(h('smash' as never), 'boar', 1, 3))!.hp).toBe(2);
    expect(find(stand(h('pet' as never, 2), 'boar', 1, 3))!.hp).toBe(1);
    expect(find(stand(h('net' as never), 'boar', 1, 3))!.r).toBe(3);
    expect(find(stand(h('smoke' as never), 'boar', 1, 3, 1))!.r).toBe(3);
    // 말로 한 줄 물린 뒤 한 줄 내려온다
    expect(find(stand(h('talk' as never), 'boar', 2, 2, 1))!.r).toBe(2);
    expect(stand(h('food' as never), 'boar', 0, 0).hands).toBe(3);
  });
});
