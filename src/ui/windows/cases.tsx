/** 수상한 사건(M9-40f): 부탁을 듣고 현장으로 가고, 풀면 끝 이야기를 읽는다. 푼 것은 게시판의 사건 수첩에 남는다 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { CASE_STARS, caseHere, nextCase } from '../../core/cases';
import type { GameEvent } from '../../core/events';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { CaseDef } from '../../data/schema';
import type { CaseNotes, CaseResult } from '../../minigames/case';
import { drawScene } from '../../minigames/case/art';
import { person } from '../../minigames/fair/frame';
import { useGame, useGameContext } from '../../store/useGame';
import { CASES, caseText as t } from '../caseText';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { text } from '../text.ko';

type Solved = Extract<GameEvent, { type: 'case/solved' }>;
const W = 360;
const H = 176;
const stars = (n: number) => '⭐'.repeat(n) + '☆'.repeat(CASE_STARS - n);

/** 나갔다 와도 찾은 자국은 그대로다(새로 켜면 처음부터) */
const kept = new Map<string, CaseNotes>();

/** 현장 한 자락과 부탁하는 사람. 짐승이 범인이면 끝에는 그 짐승 */
function CaseArt({ def, end }: { def: CaseDef; end: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    const book = CASES[def.id]!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.save();
    g.translate(0, -96);
    drawScene(g, book.scene);
    g.restore();
    const who = end ? book.folk.find((p) => p.id === book.culprit)! : null;
    if (who?.beast) {
      g.font = '60px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(who.beast, 64, 126);
    } else person(g, who?.look ?? def.look, 64, 122, 2.4);
  }, [def.id, end]);
  return <canvas ref={canvas} class="affair__canvas" aria-hidden="true" />;
}

/** 현장 판 */
export function CaseRun(p: {
  def: CaseDef;
  seed: string;
  /** 푼 것을 다시 풀 때는 처음부터 */
  fresh?: boolean;
  onDone(r: CaseResult): void;
}) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const key = `${p.seed}/${p.def.id}`;
  return (
    <ScenePlayer
      scene={(s) => s.caseMinigame}
      plan={{
        id: p.def.id,
        title: `${p.def.emoji} ${p.def.name}`,
        seed: p.seed,
        touch,
        notes: (!p.fresh && kept.get(key)) || { found: [], caught: [], misses: 0 },
      }}
      title={p.def.name}
      help={touch ? t.help.touch : t.help.pointer}
      onFinish={(r) => {
        if (r.solved) kept.delete(key);
        else if (!p.fresh) kept.set(key, r.notes);
        p.onDone(r);
      }}
    />
  );
}

/** 끝 이야기와 받은 것. 수첩에서 다시 읽을 때는 받은 것 없이 */
export function CaseStory({
  def,
  data,
  got,
  best,
}: {
  def: CaseDef;
  data: GameData;
  got?: Solved | null;
  best: number;
}) {
  const book = CASES[def.id]!;
  const who = book.folk.find((p) => p.id === book.culprit)!;
  const friend = def.friend && data.neighborById[def.friend];
  return (
    <>
      <CaseArt def={def} end />
      <div class="talk__say stack stack--tight" data-testid="case-end">
        <strong>
          {t.solved} {stars(got?.stars ?? best)}
        </strong>
        {!got && <p class="muted">{book.ask[0]}</p>}
        <p>
          {t.book.who}: {who.name}
          <br />
          {t.book.why}: {book.whys[0]!.text}
        </p>
        {book.end.map((s) => (
          <p key={s}>{s}</p>
        ))}
        {got?.first && (
          <div class="chips chips--center" data-testid="case-prize">
            <span class="chip">
              {def.prize.emoji} {def.prize.name}
            </span>
            {got.reputation > 0 && <span class="chip">🤝 +{got.reputation}</span>}
            {friend && <span class="chip">💗 {t.closer(friend.name)}</span>}
          </div>
        )}
        {got?.first && <p class="muted small">🏠 {t.prize}</p>}
      </div>
    </>
  );
}

export function CaseWindow({ onClose }: { onClose(): void }) {
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const [playing, setPlaying] = useState(false);
  const [got, setGot] = useState<Solved | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const def = (got && data.cases.list.find((c) => c.id === got.id)) || caseHere(state, data);
  if (!def) return null;
  const { seed } = state.meta;
  if (playing)
    return (
      <CaseRun
        def={def}
        seed={seed}
        onDone={(r) => {
          setPlaying(false);
          if (!r.solved) return;
          for (const e of game.dispatch({ type: 'case/solve', id: def.id, stars: r.stars })) {
            if (e.type === 'case/solved') setGot(e);
            if (e.type === 'action/rejected') setProblem(text.reject[e.reason]);
          }
        }}
      />
    );
  const book = CASES[def.id]!;
  return (
    <Dialog key={got ? 'end' : 'ask'} label={def.name} testId="case" onClose={onClose}>
      <h2 class="dialog__title">
        {def.emoji} {def.name}
      </h2>
      {got ? (
        <CaseStory def={def} data={data} got={got} best={got.stars} />
      ) : (
        <>
          <CaseArt def={def} end={false} />
          <div class="talk__say stack stack--tight" data-testid="case-ask">
            <strong>{book.asker}</strong>
            {book.ask.map((s) => (
              <p key={s}>{s}</p>
            ))}
          </div>
          <button
            type="button"
            class="button button--primary button--go"
            onClick={() => setPlaying(true)}
            data-autofocus
            data-testid="case-go"
          >
            🔍 {kept.has(`${seed}/${def.id}`) ? t.resume : t.start}
          </button>
          <p class="muted small center">{t.promise}</p>
        </>
      )}
      {problem && (
        <p class="notice notice--warn" role="alert">
          {problem}
        </p>
      )}
      <button
        type="button"
        class={got ? 'button button--primary' : 'button button--quiet'}
        onClick={onClose}
        {...(got && { 'data-autofocus': true })}
        data-testid="case-close"
      >
        {got ? t.close : t.later}
      </button>
    </Dialog>
  );
}

/** 게시판에 걸린 사건 수첩: 푼 사건을 다시 읽거나 다시 풀어 본다 */
export function CaseBook({ state, data }: { state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const [reading, setReading] = useState<CaseDef | null>(null);
  const [again, setAgain] = useState<CaseDef | null>(null);
  const { done } = state.cases;
  const solved = data.cases.list.filter((c) => done[c.id]);
  const next = nextCase(state, data);
  return (
    <div class="stack" data-testid="case-book">
      <p class="center">
        <strong>{t.book.count(solved.length, data.cases.list.length)}</strong>
      </p>
      <p class="notice center" data-testid="case-next">
        {!next ? t.book.all : next.wait ? t.book[next.wait] : t.book.waiting(next.def.name)}
      </p>
      {solved.map((c) => (
        <section class="stack stack--tight" key={c.id} data-testid={c.id}>
          <h3 class="section-title">
            {c.emoji} {c.name} <small>{stars(done[c.id]!)}</small>
          </h3>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={() => setReading(c)}
              data-testid="case-read"
            >
              📖 {t.book.read}
            </button>
            <button
              type="button"
              class="button"
              onClick={() => setAgain(c)}
              data-testid="case-again"
            >
              🔍 {t.book.again}
            </button>
          </div>
        </section>
      ))}
      {reading && (
        <Dialog label={reading.name} testId="case" onClose={() => setReading(null)}>
          <h2 class="dialog__title">
            {reading.emoji} {reading.name}
          </h2>
          <CaseStory def={reading} data={data} best={done[reading.id]!} />
          <button
            type="button"
            class="button button--primary"
            onClick={() => setReading(null)}
            data-autofocus
            data-testid="case-close"
          >
            {t.close}
          </button>
        </Dialog>
      )}
      {again && (
        <CaseRun
          def={again}
          seed={state.meta.seed}
          fresh
          onDone={(r) => {
            setAgain(null);
            if (!r.solved) return;
            game.dispatch({ type: 'case/solve', id: again.id, stars: r.stars });
            setReading(again);
          }}
        />
      )}
    </div>
  );
}
