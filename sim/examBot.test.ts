/** 명장 시험의 난이도: 처음 하는 사람은 거의 떨어지고 잘하는 사람은 거의 붙는다 (M9-20d). 낚시는 장면으로 따로 잰다 */
import { expect, it } from 'vitest';
import { examLines, examPassed, makeExam } from '../src/core/examPlay';
import { getGameData } from '../src/data';
import { playExam } from './examBot';
import profiles from './profiles.json';
import type { Profile } from './schema';

const data = getGameData();
const N = 60;
const EASY_WIN = 0.55;

for (const exam of data.exams.exams.filter((e) => e.test.kind !== 'fishing'))
  it(exam.title, () => {
    const rate = (who: 'novice' | 'normal' | 'expert') => {
      let n = 0;
      for (let i = 0; i < N; i++) {
        const at = makeExam(data, exam, `e${i}`);
        const result = playExam(
          at,
          data,
          profiles.profiles.find((p) => p.id === who) as unknown as Profile,
          `b${i}`,
        );
        if (examPassed(examLines(exam, at, result))) n++;
      }
      return n / N;
    };
    const expert = rate('expert');
    expect(expert).toBeGreaterThan(EASY_WIN);
    // 흥정은 봇의 셋이 솜씨가 아니라 부르는 버릇이 다를 뿐이라 손님을 읽는 사람만 본다
    if (exam.test.kind === 'haggle') return;
    const novice = rate('novice');
    expect(novice).toBeLessThan(0.3);
    const normal = rate('normal');
    expect(normal).toBeGreaterThan(novice);
    expect(expert).toBeGreaterThan(normal);
  });
