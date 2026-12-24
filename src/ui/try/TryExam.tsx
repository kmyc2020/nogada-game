/** 맛보기: 명장 시험(M9-20d). 주소 `?try=exam` 또는 `?try=exam.3`처럼 몇째 시험과 바로 */
import { useState } from 'preact/hooks';
import type { ExamLine } from '../../core/examPlay';
import type { GameData } from '../../data';
import type { ExamDef } from '../../data/schema';
import { examText as t } from '../examText';
import { anySeed, ExamEnd, ExamScene, sit, type Sitting } from '../windows/exams';

export function TryExam({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const { exams } = data.exams;
  const [on, setOn] = useState<Sitting | null>(() => {
    const exam = exams[Number((fieldId ?? '').split('.')[1]) - 1];
    return exam ? sit(data, exam, anySeed()) : null;
  });
  const [ended, setEnded] = useState<{ exam: ExamDef; lines: ExamLine[] } | null>(null);
  if (on)
    return (
      <ExamScene
        data={data}
        on={on}
        onDone={(lines) => {
          setEnded({ exam: on.exam, lines });
          setOn(null);
        }}
      />
    );
  return (
    <main class="try-pal">
      <h1>{t.try.title}</h1>
      <p class="muted small">{t.try.note}</p>
      {exams.map((exam, i) => (
        <section key={exam.id} class="stack stack--tight">
          <h2>
            {exam.master.emoji} {exam.title}
          </h2>
          <p class="small">{exam.goal}</p>
          <button
            type="button"
            class="button button--primary"
            onClick={() => setOn(sit(data, exam, anySeed()))}
            data-testid={`try-exam-${i + 1}`}
          >
            {t.practice}
          </button>
        </section>
      ))}
      <button type="button" class="button" onClick={() => location.assign(location.pathname)}>
        {t.try.back}
      </button>
      {ended && <ExamEnd {...ended} practice onClose={() => setEnded(null)} />}
    </main>
  );
}
