import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  canDo,
  isEdge,
  lordWon,
  neighbors,
  playLord,
  START_CELL,
  startLord,
  toEdge,
  wayNow,
  type LordGame,
} from './lordFight';
import { KNOWS_BAIT, KNOWS_SKY, lordBlock, lordOf } from './lords';
import { addToInventory } from './inventory';
import { statValue } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { STAT } from './statIds';
import { lazyLord, lordBout, wildLord, wiseLord } from './testing/lordBot';
import { weatherOn } from './world';

const data = getGameData();
const { lords, baits } = data.jobs.fishing;
const dock = lordOf(data, 'zone.dock')!;

/** 하늘이 그 주인의 마음에 들거나 안 드는 날의 나루터 */
function harbor(liked: boolean): GameState {
  const s = createInitialState(data, { seed: 'lords', now: 0 });
  for (let day = 1; ; day++) {
    const w = weatherOn(data, s.meta, day);
    if (w.closes?.includes('job.fishing') || dock.skies.includes(w.id) !== liked) continue;
    s.clock.day = day;
    break;
  }
  for (const b of baits) addToInventory(s.inventory, b.item, 5);
  s.tools.equipped['slot.rod'] ??= 'tool.rod.bamboo';
  return s;
}
const other = baits.find((b) => b.item !== dock.bait && !b.keep)!.item;
const call = (s: GameState, bait: string) =>
  reduce(s, { type: 'lord/call', zone: dock.zone, bait }, data);

describe('물의 주인 부르기(M9-20a)', () => {
  it('미끼와 하늘이 다 맞아야 올라오고, 틀리면 맞은 것만 알아낸다', () => {
    const wrong = call(harbor(false), dock.bait);
    expect(wrong.state.lords.at).toBeNull();
    expect(wrong.state.lords.known[dock.zone]).toBe(KNOWS_BAIT);
    expect(lordBlock(wrong.state, data, dock.zone, dock.bait)).toBe('already-done');
    expect(call(harbor(true), other).state.lords.known[dock.zone]).toBe(KNOWS_SKY);
    expect(call(harbor(false), other).state.lords.known[dock.zone]).toBeUndefined();
    const right = call(harbor(true), dock.bait);
    expect(right.state.lords.at).toBe(dock.zone);
    expect(right.state.lords.known[dock.zone]).toBe(KNOWS_BAIT | KNOWS_SKY);
  });

  it('미끼 하나와 시간을 쓴다', () => {
    const s = harbor(true);
    const { state } = call(s, dock.bait);
    const qty = (x: GameState) => x.inventory.find((l) => l.itemId === dock.bait)!.qty;
    expect(qty(state)).toBe(qty(s) - 1);
    expect(state.clock).not.toEqual(s.clock);
  });

  it('겨루다 만 주인이 있으면 다른 주인을 못 부르고 까닭을 말한다', () => {
    const at = call(harbor(true), dock.bait).state;
    expect(lordBlock(at, data, 'zone.breakwater', dock.bait)).toBe('lord-waiting');
  });

  it('놓치면 그날 다시 부를 수 있고, 이기면 답례·첫 상·늘 듣는 힘을 얻고 쉬게 둔다', () => {
    const at = call(harbor(true), dock.bait).state;
    const lost = reduce(at, { type: 'lord/finish', won: false }, data).state;
    expect(lost.lords.at).toBeNull();
    expect(lost.player.money).toBe(at.player.money);
    expect(lordBlock(lost, data, dock.zone, dock.bait)).toBeNull();
    const won = reduce(at, { type: 'lord/finish', won: true }, data).state;
    expect(won.player.money).toBe(at.player.money + dock.money);
    expect(won.lords.best[dock.zone]).toBeGreaterThanOrEqual(dock.size[0]);
    expect(won.inventory.some((l) => l.itemId === dock.gift.item)).toBe(true);
    expect(lordBlock(won, data, dock.zone, dock.bait)).toBe('already-done');
    expect(statValue(won, data, STAT.fishingTensionMax)).toBeGreaterThan(
      statValue(at, data, STAT.fishingTensionMax),
    );
    expect(reduce(won, { type: 'lord/finish', won: true }, data).state).toBe(won);
  });
});

describe('물의 주인과 겨루기(M9-20a)', () => {
  it('달아나는 차례는 되풀이되고, 틀리게 막으면 줄이 상한다', () => {
    let g = startLord(dock.rules, 'a');
    const first = wayNow(g);
    for (let i = 0; i < dock.rules.pattern; i++) g = playLord(g, { do: 'watch' });
    expect(g.line).toBe(dock.rules.line);
    expect(wayNow(g)).toBe(first);
    expect(canDo(g, { do: 'watch' })).toBe(dock.rules.watch > dock.rules.pattern);
    const bad = playLord(g, { do: 'hold', way: first === 0 ? 1 : 0 });
    expect(bad.line).toBe(g.line - 1);
    expect(playLord(g, { do: 'hold', way: first }).held).toBe(1);
  });

  it('지친 주인은 몸을 뒤집어 지나온 차례를 거꾸로 달아난다', () => {
    const { rules } = lords.find((l) => l.rules.turnAt > 0)!;
    let g = startLord(rules, 'b');
    while (g.held < rules.turnAt) g = playLord(g, { do: 'hold', way: wayNow(g) });
    expect(g.beats.some((b) => b.type === 'turned')).toBe(true);
    const past = [...g.seen];
    // 방금 간 쪽의 바로 앞부터 거꾸로
    expect(wayNow(g)).toBe(past.at(-2));
    g = playLord(g, { do: 'hold', way: wayNow(g) });
    expect(wayNow(g)).toBe(past.at(-3));
  });

  it('이웃 칸은 서로 이웃이고, 둘러싸이면 갇히고, 틈에 닿으면 줄이 상한다', () => {
    for (let c = 0; c < 49; c++) for (const n of neighbors(c)) expect(neighbors(n)).toContain(c);
    const ring = neighbors(START_CELL);
    expect(ring).toHaveLength(6);
    expect(toEdge(ring)[START_CELL]).toBe(Infinity);
    const base: LordGame = { ...startLord(dock.rules, 'c'), stage: 1 };
    const caged = playLord({ ...base, blocks: ring.slice(1) }, { do: 'block', cell: ring[0]! });
    expect(caged.stage).toBe(2);
    const near = [...Array(49).keys()].find((c) => !isEdge(c) && neighbors(c).some(isEdge))!;
    const far = [...Array(49).keys()].find((c) => c !== near && !neighbors(near).includes(c))!;
    const hid = playLord({ ...base, blocks: [], fish: near }, { do: 'block', cell: far });
    expect(hid.line).toBe(base.line - dock.rules.hideHurt);
    expect(hid.fish).toBe(START_CELL);
    expect(hid.blocks.length).toBe(dock.rules.rocks + 3);
  });

  it('성난 칸이 다 차면 솟구치고, 늦추면 가라앉는다', () => {
    const base: LordGame = { ...startLord(dock.rules, 'd'), stage: 2, rage: 9, rise: 4 };
    const leapt = playLord(base, { do: 'reel' });
    expect(leapt.line).toBe(base.line - dock.rules.leapHurt);
    expect(leapt.rage).toBe(0);
    const eased = playLord(base, { do: 'slack' });
    expect([eased.rage, eased.line]).toEqual([5, base.line]);
  });

  it('읽고 하면 이기고, 설렁설렁 하면 뒤로 갈수록 놓치고, 막 누르면 못 이긴다', () => {
    const rate = (i: number, bot: typeof wildLord) => {
      let n = 0;
      for (let k = 0; k < 80; k++)
        if (lordWon(lordBout(lords[i]!.rules, `s${k}`, bot(`q${k}`)))) n++;
      return n / 80;
    };
    for (let i = 0; i < lords.length; i++) {
      expect(rate(i, () => wiseLord)).toBeGreaterThan(0.9);
      expect(rate(i, wildLord)).toBeLessThan(0.05);
    }
    expect(rate(0, lazyLord)).toBeGreaterThan(0.8);
    const last = rate(lords.length - 1, lazyLord);
    expect(last).toBeGreaterThan(0.35);
    expect(last).toBeLessThan(0.75);
  });
});
