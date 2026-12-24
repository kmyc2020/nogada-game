/** 명장 마루(M9-20d): 여덟 명장이 저마다 어려운 판을 하나씩 낸다. 붙으면 새 재주를 배운다 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { examPassed, examLines, makeExam, type ExamLine, type ExamPlan } from '../../core/examPlay';
import { examBlock, examPractice, isPassed } from '../../core/exams';
import { defaultDisplay, type HagglePlan } from '../../core/jobs/haggle';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import type { ExamDef, Look } from '../../data/schema';
import { drawFigure, shadow } from '../../gfx/figure';
import { useGameContext } from '../../store/useGame';
import { JobPlayer, ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { examText as t } from '../examText';
import { Chip, Help, Tile, Tiles, useSay, type WindowProps } from '../village/kit';
import { windowText } from '../windowText';

const W = 104;
const H = 96;

function MasterFace({ look }: { look: Look }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#e9d6b0';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#c79b63';
    g.fillRect(0, 74, W, H);
    g.translate(W / 2, 54);
    g.scale(2, 2);
    shadow(g, 0, 14, 12);
    drawFigure(g, look, { step: 0 });
  }, [look]);
  return <canvas ref={ref} class="talk__face" style={{ width: W, height: H }} aria-hidden="true" />;
}

/** 명장의 얼굴과 한마디 */
export function Master({ exam, line }: { exam: ExamDef; line: string }) {
  const { master } = exam;
  return (
    <div class="talk">
      <MasterFace look={master.look} />
      <p>
        <strong>
          {master.emoji} {master.name}
        </strong>
        <br />“{line}”
      </p>
    </div>
  );
}

const namesOf = (data: GameData, ids: readonly string[]) =>
  Object.fromEntries(
    ids.map((id) => {
      const { name, emoji } = data.itemById[id]!;
      return [id, { name, emoji }];
    }),
  );
const haggleItems = (data: GameData, plan: HagglePlan) =>
  namesOf(
    data,
    plan.lots.map((l) => l.itemId),
  );

export interface Sitting {
  exam: ExamDef;
  at: ExamPlan;
}
export const sit = (data: GameData, exam: ExamDef, seed: string): Sitting => ({
  exam,
  at: makeExam(data, exam, seed),
});
export const anySeed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

/** 시험 판. 노가다 판을 그대로 쓴다 */
export function ExamScene(p: { data: GameData; on: Sitting; onDone(lines: ExamLine[]): void }) {
  const { data, on } = p;
  const { exam, at } = on;
  const title = t.board(exam.title);
  const onFinish = (result: unknown) => p.onDone(examLines(exam, at, result));
  const job = { job: exam.job, title, onFinish };
  switch (at.kind) {
    case 'fishing':
      return <JobPlayer {...job} scene={(s) => s.fishingMinigame} plan={at.plan} />;
    case 'mining':
      return <JobPlayer {...job} scene={(s) => s.miningMinigame} plan={at.plan} />;
    case 'carry':
      return <JobPlayer {...job} scene={(s) => s.carryMinigame} plan={at.plan} />;
    case 'farmcare':
      return <JobPlayer {...job} scene={(s) => s.farmcareMinigame} plan={at.plan} />;
    case 'haggle':
      return (
        <JobPlayer
          {...job}
          scene={(s) => s.haggleMinigame}
          plan={{
            plan: at.plan,
            display: defaultDisplay(at.plan),
            items: haggleItems(data, at.plan),
          }}
        />
      );
    case 'workshop':
      return (
        <JobPlayer
          {...job}
          scene={(s) => s.workshopMinigame}
          plan={at.plan}
          extra={Object.fromEntries(data.market.quality.map((q, i) => [`q${i}`, q.name]))}
        />
      );
    case 'dive':
      return (
        <JobPlayer
          {...job}
          scene={(s) => s.diveMinigame}
          plan={{
            plan: at.plan,
            items: namesOf(
              data,
              at.plan.cells.flatMap((c) => ('item' in c ? [c.item] : [])),
            ),
          }}
        />
      );
    case 'kitchen': {
      const k = windowText.kitchen;
      const { test } = exam;
      return (
        <ScenePlayer
          scene={(s) => s.cookingMinigame}
          plan={{ ...at.plan, emojis: test.kind === 'kitchen' ? test.emojis : [] }}
          title={title}
          help={k.fireHelp}
          labels={k.labels}
          onFinish={onFinish}
        />
      );
    }
  }
}

/** 줄마다 넘었는지 */
export const LineChips = ({ lines }: { lines: readonly ExamLine[] }) => (
  <div class="chips chips--center" data-testid="exam-lines">
    {lines.map((l) => (
      <Chip key={l.what} tone={l.got >= l.need ? 'good' : 'warn'}>
        {l.got >= l.need ? '✅' : '✖️'} {t.line(l)}
      </Chip>
    ))}
  </div>
);

const SkillLine = ({ exam }: { exam: ExamDef }) => (
  <p>
    {exam.skill.emoji} <strong>{exam.skill.name}</strong> {exam.skill.desc}
  </p>
);

export function ExamsWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const { exams, hours } = data.exams;
  const { at, passed, tries } = state.exams;
  const [picked, setPicked] = useState(
    () =>
      at ??
      (
        exams.find((e) => !isPassed(state, e.id) && examPractice(state, e) >= e.need) ??
        exams.find((e) => !isPassed(state, e.id)) ??
        exams[0]!
      ).id,
  );
  const [on, setOn] = useState<(Sitting & { practice: boolean }) | null>(null);
  const [ended, setEnded] = useState<{
    exam: ExamDef;
    lines: ExamLine[];
    practice: boolean;
  } | null>(null);
  const exam = exams.find((e) => e.id === picked)!;
  const done = isPassed(state, exam.id);
  const block = examBlock(state, data, exam.id);
  const n = examPractice(state, exam);

  const start = (practice: boolean) => {
    if (!practice && at !== exam.id && rejected(game.dispatch({ type: 'exam/enter', id: exam.id })))
      return;
    const { meta, exams: now } = game.getState();
    const seed = practice ? anySeed() : `${meta.seed}.exam${now.tries}`;
    setOn({ ...sit(data, exam, seed), practice });
  };
  const finish = (lines: ExamLine[]) => {
    const { practice } = on!;
    setOn(null);
    if (!practice && rejected(game.dispatch({ type: 'exam/finish', passed: examPassed(lines) })))
      return;
    setEnded({ exam, lines, practice });
  };

  return (
    <div class="stack" data-testid="exams">
      <h3 class="section-title">
        {t.exams} <small class="muted">{t.passedCount(passed.length, exams.length)}</small>
      </h3>
      <Tiles label={t.exams}>
        {exams.map((e) => {
          const k = examPractice(state, e);
          const won = isPassed(state, e.id);
          return (
            <Tile
              key={e.id}
              emoji={e.master.emoji}
              name={e.job === 'kitchen' ? windowText.kitchen.examName : data.jobById[e.job]!.name}
              sub={won ? t.passed : k >= e.need ? t.ready : t.needShort(k, e.need)}
              tone={won ? 'up' : 'muted'}
              selected={e.id === picked}
              onPick={() => setPicked(e.id)}
              testId={e.id}
            />
          );
        })}
      </Tiles>
      <section class="card stack stack--tight" data-testid="exam-card">
        <h3 class="card__title">{exam.title}</h3>
        <Master exam={exam} line={done ? exam.master.won : exam.master.line} />
        <p>
          <strong>{t.goal}</strong> {exam.goal}
        </p>
        <strong>{done ? t.learned : t.skill}</strong>
        <SkillLine exam={exam} />
      </section>
      {!done && (
        <button
          type="button"
          class="button button--primary button--go"
          disabled={at ? at !== exam.id : !!block}
          onClick={() => start(false)}
          data-testid="exam-go"
        >
          {at === exam.id
            ? t.resume
            : at
              ? t.resumeFirst
              : block === 'locked'
                ? t.need(n, exam.need, exam.job === 'kitchen')
                : block === 'not-enough-time'
                  ? t.late
                  : block === 'job-in-progress'
                    ? t.busy
                    : t.go(hours)}
        </button>
      )}
      <button type="button" class="button" onClick={() => start(true)} data-testid="exam-practice">
        {t.practice}
      </button>
      <Help>
        <p>{t.help}</p>
      </Help>
      {on && <ExamScene key={tries} data={data} on={on} onDone={finish} />}
      {ended && <ExamEnd {...ended} onClose={() => setEnded(null)} />}
    </div>
  );
}

export function ExamEnd(p: {
  exam: ExamDef;
  lines: ExamLine[];
  practice: boolean;
  onClose(): void;
}) {
  const { exam, lines, practice } = p;
  const won = examPassed(lines);
  const title = practice ? t.practiceTitle : won ? t.wonTitle : t.lostTitle;
  return (
    <Dialog label={title} testId="exam-result" onClose={p.onClose}>
      <h2 class="dialog__title center">
        {won ? '🎉' : '🍂'} {title}
      </h2>
      <Master exam={exam} line={won ? exam.master.won : exam.master.lost} />
      <LineChips lines={lines} />
      {practice ? (
        <p class="center">{won ? t.practiceWon : t.practiceLost}</p>
      ) : (
        won && (
          <div class="card" data-testid="exam-skill">
            <strong>{t.learned}</strong>
            <SkillLine exam={exam} />
          </div>
        )
      )}
      <button
        type="button"
        class="button button--primary"
        onClick={p.onClose}
        data-autofocus
        data-testid="exam-close"
      >
        {t.close}
      </button>
    </Dialog>
  );
}
