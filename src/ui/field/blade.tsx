/** 떠돌이 고수와 칼 맞대기(M9-20c)의 판을 연다 */
import type { BladePlan, FairResult } from '../../minigames/fair';
import { ScenePlayer } from '../chunks';
import { fairText } from '../fairText';

export const bladeScene = (plan: BladePlan, onFinish: (r: FairResult) => void) => (
  <ScenePlayer
    key={plan.setup.seed}
    scene={(s) => s.fairMinigame}
    plan={plan}
    labels={fairText.labels}
    title={fairText.labels['title.blade']!}
    help={
      window.matchMedia('(pointer: coarse)').matches ? fairText.help.touch : fairText.help.pointer
    }
    onFinish={onFinish}
  />
);
