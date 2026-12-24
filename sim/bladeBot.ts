/** 떠돌이 고수와 맞서는 봇(M9-20c). 이겨야 하는 까닭이 '읽기'인지 잰다 */
import {
  answerBlade,
  bladeStyle,
  bladeWon,
  isOpening,
  startBlade,
  type BladeAnswer,
  type BladeGame,
  type BladeSetup,
  type Line,
} from '../src/core/blade';
import { createRng } from '../src/core/rng';

export type BladeSkill = 'blind' | 'shown' | 'reader';

/** 지금 보이는 것과 수첩에 맞는 초식들 */
function fits(g: BladeGame) {
  const style = bladeStyle(g);
  return g.setup.foe.forms.flatMap((f, form) => {
    if (!(g.known & (1 << form))) return [];
    const lines = g.flip ? [...f.lines].reverse() : f.lines;
    if (g.past.some((p, i) => p.real !== lines[i])) return [];
    if (lines.length < g.at) return [];
    const { line, feint } = g.show;
    if (line !== null) {
      if (feint && lines[g.at] === line) return [];
      if (!feint && lines[style === 'early' ? g.at + 1 : g.at] !== line) return [];
    }
    return [{ lines, trap: !!f.trap }];
  });
}

/** blind: 아무렇게나 / shown: 보이는 대로 막고 늘 벤다 / reader: 수첩으로 짚는다 */
export function bladeBot(skill: BladeSkill, seed: string) {
  let turn = 0;
  return (g: BladeGame): BladeAnswer => {
    const rng = createRng(seed, 'blade-bot', turn++);
    const any = rng.int(0, 2) as Line;
    if (isOpening(g)) {
      if (skill !== 'reader') return 'cut';
      return fits(g).some((f) => f.trap) ? 'wait' : 'cut';
    }
    if (skill === 'blind') return any;
    const { line, feint } = g.show;
    if (skill === 'reader') {
      const next = new Set(fits(g).map((f) => f.lines[g.at]!));
      if (next.size === 1) return [...next][0]!;
      if (line !== null && !feint && bladeStyle(g) !== 'early') return line;
      if (g.steps > 0) return 'back';
      if (next.size > 1) return rng.pick([...next])!;
      return feint && any === line ? (((any + 1) % 3) as Line) : any;
    }
    if (line !== null) return line;
    return g.steps > 0 ? 'back' : any;
  };
}

export function playBlade(setup: BladeSetup, bot: (g: BladeGame) => BladeAnswer): BladeGame {
  let g = startBlade(setup);
  for (let i = 0; i < 400 && bladeWon(g) === null; i++) g = answerBlade(g, bot(g));
  return g;
}
