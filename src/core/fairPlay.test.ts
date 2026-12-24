/** 큰 장날 겨루기 네 가지의 규칙 (M8-04) */
import { describe, expect, it } from 'vitest';
import {
  cookWon,
  grapple,
  offer,
  plateScore,
  PRICES,
  raceWon,
  rivalBoat,
  RIVER,
  row,
  rowBoat,
  servePlate,
  startCook,
  startRace,
  startTrade,
  startWrestle,
  TIP_OVER,
  wrestleWon,
  type FairSetup,
  type Water,
} from './fairPlay';

const setup = (over: Partial<FairSetup> = {}): FairSetup => ({
  seed: 'fair',
  level: 1,
  edge: 0,
  ...over,
});
const bite = (taste: number, q = 1) => ({ taste, q });

describe('먹거리 겨루기', () => {
  const judge = { loves: 0, likes: 1, hates: 2 };
  it('좋아하는 맛은 세 배, 싫어하는 맛은 깎고, 세 맛이 다르면 어울림이 붙는다', () => {
    expect(plateScore(judge, [bite(0, 2), bite(0), bite(1)])).toBe(6 + 3 + 2);
    expect(plateScore(judge, [bite(0), bite(1), bite(3)])).toBe(3 + 2 + 1 + 3);
    expect(plateScore(judge, [bite(2), bite(2), bite(2)])).toBe(0);
  });
  it('쓴 재료는 다시 못 쓰고, 두 사람의 마음을 얻으면 끝난다', () => {
    const g = servePlate(startCook(setup()), [0, 1, 2]);
    expect(g.mine).toHaveLength(1);
    expect(servePlate(g, [2, 3, 4])).toBe(g);
    expect(cookWon({ ...g, mine: [99, 99] })).toBe(true);
    expect(cookWon({ ...g, mine: [99, 0] })).toBeNull();
    expect(cookWon({ ...g, mine: [0, 0] })).toBe(false);
  });
  it('준비한 만큼 재료가 좋아지고 맞수의 점수는 그대로다', () => {
    const [a, b] = [startCook(setup()), startCook(setup({ edge: 3 }))];
    const sum = (g: typeof a) => g.tray.reduce((n, x) => n + x.q, 0);
    expect(sum(b) - sum(a)).toBe(3);
    expect(b.rival).toEqual(a.rival);
  });
});

describe('배 젓기', () => {
  const water = (rows: Partial<Record<number, [Water, Water, Water]>>): Water[][] =>
    Array.from({ length: RIVER + 1 }, (_, i) => rows[i] ?? ['calm', 'calm', 'calm']);
  const me = { lane: 1, pos: 0, breath: 4 };
  it('물살은 두 칸 더 밀어 주고, 바위는 앞에서 멈추며 숨을 뺏는다', () => {
    const flow = water({ 1: ['calm', 'flow', 'calm'] });
    expect(rowBoat(flow, 4, me, { side: 0, hard: false })!.boat.pos).toBe(3);
    const rock = water({ 1: ['calm', 'rock', 'calm'] });
    const hit = rowBoat(rock, 4, me, { side: 0, hard: true })!;
    expect(hit).toMatchObject({ bumped: true, boat: { pos: 0, breath: 1 } });
  });
  it('둑으로는 못 가고, 숨이 모자라면 힘껏 못 젓는다', () => {
    expect(rowBoat(water({}), 4, { ...me, lane: 0 }, { side: -1, hard: false })).toBeNull();
    expect(rowBoat(water({}), 4, { ...me, breath: 1 }, { side: 0, hard: true })).toBeNull();
  });
  it('맞수는 정해진 차례에 닿고, 같이 닿으면 내가 이긴다', () => {
    const g = startRace(setup());
    const end = { ...g, turn: g.rival.length - 1 };
    expect(rivalBoat(end).pos).toBe(RIVER);
    expect(raceWon(end)).toBe(false);
    expect(raceWon({ ...end, me: { ...g.me, pos: RIVER } })).toBe(true);
  });
  it('어떤 물길도 막혀 있지 않다', () => {
    for (let i = 0; i < 200; i++) {
      const g = startRace(setup({ seed: `river${i}` }));
      expect(g.rival.length).toBeGreaterThan(6);
      expect(g.rival.at(-1)!.pos).toBe(RIVER);
    }
  });
  it('못 가는 쪽을 고르면 차례가 흐르지 않는다', () => {
    const g = startRace(setup());
    const side = row({ ...g, me: { ...g.me, lane: 0 } }, { side: -1, hard: false });
    expect(side.turn).toBe(0);
  });
});

describe('씨름', () => {
  it('버티면 한 칸 밀리고 힘이 차며, 힘이 없으면 기술을 못 건다', () => {
    const g = { ...startWrestle(setup()), power: 0 };
    expect(grapple(g, 0)).toBe(g);
    expect(grapple(g, 'brace')).toMatchObject({ power: 2, lean: -1, turn: 1 });
  });
  it('눈속임 뒤의 진짜 기술은 한 상대에게서 늘 같은 버릇이다', () => {
    for (let i = 0; i < 30; i++) {
      let g = startWrestle(setup({ seed: `w${i}`, level: 3 }));
      const habits = new Set<number>();
      while (wrestleWon(g) === null) {
        const { show } = g;
        g = grapple(g, 'brace');
        const real = g.last!.real;
        if (show.twitch && real !== show.hold) habits.add((real! - show.hold + 3) % 3);
        if (!show.twitch && !show.tired) expect(real).toBe(show.hold);
      }
      expect(habits.size).toBeLessThanOrEqual(1);
    }
  });
  it('기울기가 끝까지 가면 한 판이고, 두 판을 먼저 이기면 끝난다', () => {
    const g = { ...startWrestle(setup()), lean: 1 - TIP_OVER };
    const lost = grapple(g, 'brace');
    expect(lost).toMatchObject({ lost: 1, lean: 0 });
    expect(wrestleWon({ ...g, won: 2 })).toBe(true);
    expect(wrestleWon({ ...g, lost: 2 })).toBe(false);
  });
});

describe('장사 겨루기', () => {
  const start = startTrade(setup());
  const buyer = { ...start.buyers[0]!, want: 0, purse: 1, rival: 1, regular: false };
  const with1 = (over: Partial<typeof buyer>) => ({
    ...start,
    rival: 0,
    buyers: [{ ...buyer, ...over }, ...start.buyers.slice(1)],
  });
  it('값이 같으면 내게 오지만 단골은 맞수에게 간다', () => {
    const plain = { price: 1, extra: false };
    expect(offer(with1({}), plain)).toMatchObject({ mine: PRICES[1], rival: 0 });
    expect(offer(with1({ regular: true }), plain)).toMatchObject({ mine: 0, rival: PRICES[1] });
  });
  it('덤을 얹으면 한 칸 싸게 느끼고, 주머니보다 비싸면 그냥 간다', () => {
    const extra = offer(with1({ regular: true }), { price: 1, extra: true });
    expect(extra).toMatchObject({ mine: PRICES[1], extras: start.extras - 1 });
    expect(offer(with1({ rival: 2 }), { price: 2, extra: false }).last!.to).toBe('none');
  });
  it('헛기침하지 않으면 외친 값 그대로이고, 허풍 버릇은 한 맞수에게서 늘 같다', () => {
    let lies = 0;
    for (let i = 0; i < 60; i++) {
      const g = startTrade(setup({ seed: `t${i}`, level: 3 }));
      for (const b of g.buyers) {
        if (!b.cough) expect(b.rival).toBe(b.call);
        if (b.rival === b.call) continue;
        lies++;
        expect(b.rival - b.call).toBe(g.habit);
      }
    }
    expect(lies).toBeGreaterThan(60);
  });
  it('다 팔린 물건과 없는 덤은 못 내놓는다', () => {
    const out = { ...with1({}), stock: [0, 2, 2] };
    expect(offer(out, { price: 0, extra: false })).toBe(out);
    const dry = { ...with1({}), extras: 0 };
    expect(offer(dry, { price: 0, extra: true })).toBe(dry);
  });
});
