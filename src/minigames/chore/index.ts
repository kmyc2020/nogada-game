/**
 * 짧은 일(M9-30g): 마을 사람을 거드는 생각하는 놀이판 열한 가지. 성과는 풀었는지뿐이고 고마움은 코어가 준다.
 */
import { cue } from '../../audio/cue';
import {
  makeBeat,
  makeCut,
  makeFit,
  makeHook,
  makeJug,
  makeKnot,
  makePair,
  makePipe,
  makeRope,
  makeTruth,
  makeWeigh,
} from '../../core/chorePlay';
import { createRng } from '../../core/rng';
import type { ChoreBoard } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { defineMinigame } from '../engine/host';
import type { Scene, SceneContext } from '../engine/types';
import { box, buttonPad, words, write, type Board, type Say } from '../fair/frame';
import { fitBoard, hookBoard, pairBoard, pipeBoard, ropeBoard } from './boards';
import { beatBoard, cutBoard, jugBoard, knotBoard, weighBoard } from './boards2';
import { SKINS, type Skin } from './skins';
import { truthBoard } from './truth';

export interface ChorePlan {
  board: ChoreBoard;
  skin: string;
  seed: string;
  /** 등급이 높으면 조금 더 큰 판 */
  hard: boolean;
  title: string;
}
export interface ChoreResult {
  won: boolean;
}

export function choreBoard(plan: ChorePlan, skin: Skin, say: Say): Board {
  const rng = createRng(plan.seed, 'chore', plan.skin);
  const { hard } = plan;
  switch (plan.board) {
    case 'fit':
      return fitBoard(makeFit(rng, hard), skin, say);
    case 'hook':
      return hookBoard(makeHook(rng, hard), skin, say);
    case 'rope':
      return ropeBoard(makeRope(rng, hard), skin, say);
    case 'pair':
      return pairBoard(makePair(rng, hard), skin, say);
    case 'pipe':
      return pipeBoard(makePipe(rng, hard), skin, say);
    case 'beat':
      return beatBoard(makeBeat(rng, hard), skin, say);
    case 'weigh':
      return weighBoard(makeWeigh(rng, hard), skin, say);
    case 'cut':
      return cutBoard(makeCut(rng, hard), skin, say);
    case 'knot':
      return knotBoard(makeKnot(rng, hard), skin, say);
    case 'jug':
      return jugBoard(makeJug(rng, hard), skin, say);
    case 'truth':
      return truthBoard(makeTruth(rng, hard), skin, say);
  }
}

export function createChoreScene(
  plan: ChorePlan,
  ctx: SceneContext<ChoreResult>,
): Scene<ChoreResult> {
  const say = words(ctx.labels);
  const skin = SKINS[plan.skin]!;
  const board = choreBoard(plan, skin, say);
  const pad = buttonPad();
  let now = 0;
  let overAt: number | null = null;
  let finished = false;
  return {
    update(_dt, input, t) {
      now = t;
      if (overAt !== null) {
        if (now > overAt + 400 && input.events.some((e) => e.type === 'tap') && !finished) {
          finished = true;
          ctx.finish({ won: true });
        }
        return;
      }
      if (board.won()) {
        overAt = now;
        cue('won');
        return;
      }
      for (const e of input.events) {
        if (board.busy(now) || board.won()) break;
        pad.read({ ...input, events: [e] }, board.buttons())?.press();
      }
    },
    render(g, view) {
      g.fillStyle = skin.sky;
      g.fillRect(0, 0, 360, 400);
      g.fillStyle = skin.ground;
      g.fillRect(0, 400, 360, 240);
      board.draw(g, view, now);
      pad.draw(g, board.buttons());
      box(g, -4, -8, 368, 44, 'rgba(58,36,18,0.88)');
      write(g, plan.title, 12, 19, 16, '#ffe9b8', 'left', true, 330);
      if (overAt === null) return;
      const k = isCalm() ? 1 : Math.min(1, (now - overAt) / 260);
      g.fillStyle = `rgba(30,18,8,${0.5 * k})`;
      g.fillRect(0, 0, 360, 640);
      box(g, 30, 240, 300, 150, '#fff3c4', '#d0862a', 18);
      write(g, '🎉', 180, 280, 42);
      write(g, say('over'), 180, 326, 22, '#33261a', 'center', true, 280);
      write(g, say('over.tap'), 180, 364, 15, '#6b5a45', 'center', false);
    },
    currentResult: () => ({ won: overAt !== null }),
    inspect: () => ({
      phase: overAt === null ? 'play' : 'over',
      busy: board.busy(now),
      buttons: board.buttons().map(({ id, x, y, w, h, off }) => ({ id, x, y, w, h, off: !!off })),
      ...board.inspect(),
    }),
  };
}

export const choreMinigame = defineMinigame('chore', createChoreScene);
