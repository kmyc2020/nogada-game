/** 떠돌이 고수(M9-20c)에게 말을 걸고, 칼을 맞대고, 한 수를 배운다 */
import { useRef, useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import type { GameState } from '../../core/state';
import {
  bladeEdge,
  wandererBlock,
  wandererNow,
  wandererOf,
  wandererTips,
} from '../../core/wanderers';
import type { GameData } from '../../data';
import type { WandererDef } from '../../data/schema';
import type { BladePlan, FairResult } from '../../minigames/fair';
import { useGame, useGameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { bladeText as t } from '../fairText';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { Chip } from '../village/kit';
import { bladeScene } from './blade';

type Ended = Extract<GameEvent, { type: 'wander/finished' }>;

const countBits = (n: number): number => (n === 0 ? 0 : (n & 1) + countBits(n >> 1));

function bladePlan(state: GameState, data: GameData, who: WandererDef): BladePlan {
  return {
    kind: 'blade',
    setup: {
      seed: `${state.meta.seed}/${state.wanderers.bouts}/${who.id}`,
      foe: who,
      edge: bladeEdge(state, data),
      known: state.wanderers.seen[who.id] ?? 0,
    },
    rival: who,
    tip: wandererTips(state, who).at(-1) ?? null,
  };
}

export function WandererDialog(props: {
  /** gone = 꺾어서 떠났다. events = 그사이 오른 경험치와 명성 */
  onDone(gone: boolean, events: readonly GameEvent[]): void;
}) {
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const [plan, setPlan] = useState<BladePlan | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const log = useRef<GameEvent[]>([]);
  // 이긴 뒤에는 떠난 사람이라 처음 본 사람을 붙들어 둔다
  const [who] = useState(() => wandererNow(state, data)?.who);
  if (!who) return null;
  const { seen, wins } = state.wanderers;
  const resume = state.wanderers.at === who.id;
  const block = resume ? null : wandererBlock(state, data);
  const tips = wandererTips(state, who);

  const start = () => {
    if (
      !resume &&
      game.dispatch({ type: 'wander/enter' }).some((e) => e.type === 'action/rejected')
    )
      return;
    setPlan(bladePlan(game.getState(), data, who));
  };
  const finish = (r: FairResult) => {
    const events = game.dispatch({ type: 'wander/finish', won: r.won, known: r.known ?? 0 });
    log.current.push(...events);
    setPlan(null);
    const e = events.find((x) => x.type === 'wander/finished');
    if (e?.type === 'wander/finished') setEnded(e);
  };

  if (plan) return bladeScene(plan, finish);
  if (ended)
    return (
      <EndDialog event={ended} data={data} onClose={() => props.onDone(ended.won, log.current)} />
    );
  return (
    <Dialog label={who.name} testId="wanderer" onClose={() => props.onDone(false, log.current)}>
      <h2 class="dialog__title">🗡️ {who.name}</h2>
      <p>“{who.says}”</p>
      <p class="notice">
        {wins[who.id] ? t.again : `${who.art.emoji} ${t.learned(who.art.name)} — ${who.art.desc}`}
      </p>
      <p data-testid="wanderer-ready">
        <strong>❤️ {t.hp(5 + bladeEdge(state, data))}</strong> · 📖{' '}
        {t.seen(countBits(seen[who.id] ?? 0), who.forms.length)}
        <br />
        <small class="muted">{t.hpHelp}</small>
      </p>
      {tips.length > 0 && (
        <small data-testid="wanderer-tips">
          💡 {t.tip}: {tips.join(' ')}
        </small>
      )}
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={block !== null}
          onClick={start}
          data-testid="wanderer-go"
        >
          {resume
            ? t.resume
            : block === 'not-enough-time'
              ? t.late
              : block
                ? text.reject[block]
                : t.go(data.wanderers.hours)}
        </button>
        <button type="button" class="button" onClick={() => props.onDone(false, log.current)}>
          {t.later}
        </button>
      </div>
    </Dialog>
  );
}

function EndDialog(p: { event: Ended; data: GameData; onClose(): void }) {
  const { event: e, data } = p;
  const { people } = data.wanderers;
  const who = wandererOf(data, e.who)!;
  const title = (e.won ? t.won : t.lost)(who.name);
  return (
    <Dialog label={title} testId="wanderer-result" onClose={p.onClose}>
      <h2 class="dialog__title center">
        {e.won ? '🎉' : '🍂'} {title}
      </h2>
      {e.first && (
        <p class="center" data-testid="wanderer-art">
          <span class="cook-result__emoji" aria-hidden="true">
            {who.art.emoji}
          </span>
          <br />
          {t.art}: <strong>{who.art.name}</strong>
          <br />
          {who.art.desc}
          <br />
          <small class="muted">{t.artNote}</small>
        </p>
      )}
      {e.won ? (
        <p>{e.first && people.at(-1) === who ? t.last : t.bow}</p>
      ) : (
        <>
          {e.tip && <p class="notice">💡 {t.heard(e.tip)}</p>}
          <p>📖 {t.keep}</p>
        </>
      )}
      {e.won && (
        <div class="chips">
          {e.money > 0 && <Chip tone="good">💰 +{formatMoney(e.money)}</Chip>}
          <Chip tone="good">🪧 {t.fame(data.fameById[e.field]!.name, e.fame)}</Chip>
        </div>
      )}
      <button
        type="button"
        class="button button--primary"
        onClick={p.onClose}
        data-autofocus
        data-testid="wanderer-close"
      >
        {t.close}
      </button>
    </Dialog>
  );
}
