/**
 * 밭 돌보기 봇(단위 테스트·시뮬 성과 모델용).
 * 차례마다 할 일이 있는 칸을 하나씩 눌러 보고, 남은 차례를 손 놓고 흘렸을 때 피해가 가장 적은 칸을 고른다
 * (한 수 앞 내다보기). mistake 확률로는 할 일이 있는 칸 가운데 아무 데나 누른다(사람의 실수·덜 생각한 수).
 */
import {
  applyTap,
  boardDamage,
  settleBoard,
  tapKind,
  type FarmcarePlan,
  type FarmcareResult,
} from '../src/core/jobs/farmcare';
import type { Rng } from '../src/core/rng';

export function playFarmcare(plan: FarmcarePlan, mistake: number, rng: Rng): FarmcareResult {
  const taps: number[] = [];
  let board = plan.start;
  while (taps.length < plan.actions) {
    const options = board.cells.map((_, i) => i).filter((i) => tapKind(plan, board, i) !== null);
    if (options.length === 0) break;
    let pick = options[0]!;
    if (rng.next() < mistake) {
      pick = options[rng.int(0, options.length - 1)]!;
    } else {
      let best = Infinity;
      for (const i of options) {
        const step = applyTap(plan, board, i)!;
        const damage = boardDamage(plan, settleBoard(plan, step.board));
        if (damage < best) {
          best = damage;
          pick = i;
        }
      }
    }
    board = applyTap(plan, board, pick)!.board;
    taps.push(pick);
  }
  return { taps };
}
