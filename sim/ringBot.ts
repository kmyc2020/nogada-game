/** 펫 겨루기 봇(M9-06): 몸짓을 믿는 사람, 버릇을 읽는 사람, 아무거나 누르는 사람 */
import {
  BEATEN_BY,
  canAct,
  edgeOf,
  frontOf,
  isBig,
  playRing,
  ringWon,
  startRing,
  teamOf,
  type RingAct,
  type RingGame,
  type RingMove,
  type RingSetup,
} from '../src/core/petRing';
import { createRng } from '../src/core/rng';

export type RingSkill = 'random' | 'trust' | 'reader';

/** reader는 버릇을 다 외운 것은 아니라 열에 여덟만 맞힌다 */
const READ = 0.8;

export function playRingBot(setup: RingSetup, skill: RingSkill): { won: boolean; turns: number } {
  let g = startRing(setup);
  const rng = createRng(setup.seed, 'bot');
  for (let i = 0; i < 300 && ringWon(g) === null; i++) g = playRing(g, choose(g, skill, rng));
  return { won: ringWon(g) === true, turns: g.turn };
}

function choose(g: RingGame, skill: RingSkill, rng: ReturnType<typeof createRng>): RingAct {
  const { cycle, trick } = g.setup.rules;
  const foe = frontOf(g, 1);
  const me = frontOf(g, 0);
  const edge = (i: number) => edgeOf(cycle, teamOf(g, 0)[i]!.attr, foe.pet.attr);
  const bench = g.sides[0].pets
    .map((_, i) => i)
    .filter((i) => canAct(g, { do: 'swap', to: i }))
    .sort((a, b) => edge(b) - edge(a));
  if (g.pick) return { do: 'swap', to: bench[0]! };
  if (skill === 'random') {
    const all: RingMove[] = (['hit', 'gather', 'guard', 'trick'] as const).filter((d) =>
      canAct(g, { do: d }),
    );
    return { do: rng.pick(all) ?? 'hit' };
  }
  const reads = skill === 'reader' && rng.chance(READ);
  const seen = reads ? g.real.do : g.show.tell;
  const ready = me.now.energy >= trick;
  if (seen === 'trick') return { do: 'guard' };
  if (seen === 'swap') return { do: 'gather' };
  if (seen === null)
    return { do: ready ? 'trick' : (rng.pick(['hit', 'gather', 'guard'] as const) ?? 'hit') };
  // 상대가 모으거나 막을 때가 바꿔 세울 틈이다
  if (seen === 'guard' && edge(g.sides[0].at) < 0 && bench[0] !== undefined && edge(bench[0]) >= 0)
    return { do: 'swap', to: bench[0] };
  if (
    ready &&
    seen !== 'guard' &&
    (isBig(g, 0) || me.pet.art.bursts.length === 0 || seen === 'gather')
  )
    return { do: 'trick' };
  return { do: BEATEN_BY[seen] };
}
