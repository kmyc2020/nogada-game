/** 주막 씨름: 버릇을 읽으면 이기고, 보이는 대로만 하면 갈수록 못 이긴다 (M9-03) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { InnRival } from '../data/schema';
import type { Answer, Hold } from './fairPlay';
import { grappleInn, innWon, startInn, styleNow, type InnGame } from './innWrestle';
import { createRng } from './rng';

const { rivals } = getGameData().inn;
const add = (h: number, by: number) => ((h + by + 6) % 3) as Hold;

/** 귀띔을 다 들은 사람. 화면에 보이는 것(show·past)만 본다 */
function knows(g: InnGame): Answer {
  const { hold: own, turn: dir } = g.setup.rival;
  const { hold, twitch, tired, yawn } = g.show;
  if (g.power < 1) return 'brace';
  if (tired) return 0;
  const seen = g.past.filter((p) => p.real !== null);
  const last = seen.at(-1)?.real ?? 0;
  if (yawn) return last;
  switch (styleNow(g)) {
    case 'cycle':
      return hold ?? add(last, dir);
    case 'fixed':
      return twitch ? own : hold!;
    case 'twice':
      return hold ?? last;
    case 'heavy':
      return twitch ? 'brace' : hold!;
    case 'reverse':
      return twitch ? hold! : add(hold!, dir);
    case 'mirror': {
      const mine = [...g.past].reverse().find((p) => p.answer !== 'brace')?.answer;
      return hold ?? add(mine as Hold, dir);
    }
    case 'bounce':
      return twitch ? add(hold!, dir) : hold!;
    case 'flip': {
      const n = g.past.filter((p) => p.show.twitch).length;
      return twitch ? add(hold!, n % 2 ? -dir : dir) : hold!;
    }
    case 'dark': {
      const rests = g.past.filter((p) => p.show.tired).length;
      return hold ?? add(last, rests % 2 ? -dir : dir);
    }
    default:
      return hold!;
  }
}
/** 보이는 대로만 하는 사람 */
const plain = (g: InnGame, roll: number): Answer =>
  g.power < 1 ? 'brace' : g.show.tired ? 0 : (g.show.hold ?? (roll as Hold));

function rate(rival: InnRival, who: 'knows' | 'plain'): number {
  let won = 0;
  const N = 300;
  for (let n = 0; n < N; n++) {
    const rng = createRng(`p${n}`);
    let g = startInn({ seed: `${rival.id}/${n}`, rival, edge: 1 });
    for (let t = 0; innWon(g) === null; t++) {
      expect(t).toBeLessThan(400);
      g = grappleInn(g, who === 'knows' ? knows(g) : plain(g, rng.int(0, 2)));
    }
    if (innWon(g)) won++;
  }
  return won / N;
}

describe('주막 씨름의 장사 열둘', () => {
  it('귀띔대로 하면 누구든 넉넉히 이긴다', () => {
    const got = rivals.map((r) => [r.name, rate(r, 'knows')] as const);
    for (const [name, p] of got) expect(p, name).toBeGreaterThan(0.85);
  });
  it('보이는 대로만 하면 첫 장사는 이겨도 뒤로 갈수록 막힌다', () => {
    const got = rivals.map((r) => rate(r, 'plain'));

    expect(got[0]).toBeGreaterThan(0.95);
    for (const [i, p] of got.entries()) if (i >= 5) expect(p, rivals[i]!.name).toBeLessThan(0.4);
  });
  it('버릇은 그 사람의 것이라 저녁이 바뀌어도 같다', () => {
    const tofu = rivals.find((r) => r.style === 'fixed')!;
    for (let n = 0; n < 40; n++) {
      let g = startInn({ seed: `night${n}`, rival: tofu, edge: 0 });
      for (let t = 0; t < 20 && innWon(g) === null; t++) {
        if (g.show.twitch) expect(g.real).toBe(tofu.hold);
        g = grappleInn(g, 'brace');
      }
    }
  });
  it('오뚝이는 판마다 한 번 다시 선다', () => {
    const r = rivals.find((x) => x.style === 'bounce')!;
    let g = startInn({ seed: 'x', rival: r, edge: 0 });
    let rises = 0;
    while (innWon(g) === null) {
      g = grappleInn(g, knows(g));
      if (g.last!.rose) rises++;
    }
    expect(rises).toBe(g.won);
  });
});
