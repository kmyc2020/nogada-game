/** 끝없는 굴의 창들 (M8-11a): 들어갈 층 고르기, 힘 고르기, 지금 지닌 힘 보기 */
import {
  abyssOf,
  abyssStarts,
  boonCount,
  boonOffer,
  floorName,
  isAbyssOpen,
  isBossFloor,
  pairsWith,
  startPicks,
  TRIAL_STAT,
  trialLeft,
  trialMinutes,
  trialWins,
} from '../../core/abyss';
import { scrollsLeft } from '../../core/field';
import type { BoonDef } from '../../data';
import { useGame, useGameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { fieldText } from '../fieldText';
import { windowText } from '../windowText';

const t = windowText.abyss;
/** 한 번에 보여 주는 이정표(가장 깊은 것부터) */
const STARTS = 5;

/** 구멍 앞: 몇 층에서 시작할지 */
export function AbyssGate(props: {
  onEnter(floor: number): void;
  onTrial(): void;
  onClose(): void;
}) {
  const { data } = useGameContext();
  const open = useGame((s, d) => isAbyssOpen(s, d));
  const best = useGame((s) => s.fields.abyss);
  const starts = useGame(
    (s, d) => abyssStarts(s, d),
    (a, b) => a.length === b.length,
  );
  const shown = [...new Set([...starts.slice(-STARTS).reverse(), 1])];
  return (
    <Dialog label={t.name} testId="abyss-gate" onClose={props.onClose}>
      <h2 class="dialog__title">
        {data.abyss.emoji} {t.name}
      </h2>
      {open ? (
        <>
          <p>{best > 0 ? t.best(best) : t.first}</p>
          <div class="stack">
            {shown.map((floor, i) => (
              <button
                key={floor}
                type="button"
                class={`button dusk__pick${i === 0 ? ' button--primary' : ''}`}
                onClick={() => props.onEnter(floor)}
                data-testid={`abyss-from-${floor}`}
              >
                <span>
                  <strong>{t.from(floor, floorName(data, floor))}</strong>
                  <small>{floor > 1 ? t.fromNote(startPicks(data, floor)) : t.fromTop}</small>
                </span>
              </button>
            ))}
          </div>
          <TrialDoor onGo={props.onTrial} />
        </>
      ) : (
        <p data-testid="abyss-locked">🔒 {t.locked}</p>
      )}
      <button type="button" class="button" onClick={props.onClose} data-testid="abyss-back">
        {t.back}
      </button>
    </Dialog>
  );
}

/** 다섯 문 이어 달리기로 들어가는 단추. 아직이면 남은 보스를 알려 준다 */
function TrialDoor({ onGo }: { onGo(): void }) {
  const { data } = useGameContext();
  const v = useGame(
    (s, d) => ({
      left: trialLeft(s, d),
      wins: trialWins(s),
      best: s.stats[TRIAL_STAT.best] ?? 0,
    }),
    (a, b) => JSON.stringify(a) === JSON.stringify(b),
  );
  const { trial } = data.abyss;
  const names = data.combat.enemies.filter((e) => v.left.includes(e.id)).map((e) => e.name);
  return (
    <div class="stack stack--tight">
      <p>{t.trial.intro}</p>
      <button
        type="button"
        class="button dusk__pick"
        disabled={names.length > 0}
        onClick={onGo}
        data-testid="trial-go"
      >
        <span class="dusk__emoji" aria-hidden="true">
          {trial.emoji}
        </span>
        <span>
          <strong>{trial.name}</strong>
          <small>
            {names.length > 0
              ? `🔒 ${t.trial.locked(names.join(', '))}`
              : v.wins > 0
                ? t.trial.best(v.best, v.wins)
                : t.trial.go(trialMinutes(data))}
          </small>
        </span>
      </button>
    </div>
  );
}

/** 이어 달리기에서 하나를 이긴 뒤, 또는 하는 중에 보는 창 */
export function TrialNext(props: {
  /** 싸우는 동안에는 그만두고 빠져나갈 수 없다 */
  fighting: boolean;
  onNext(): void;
  onUp(): void;
  onClose(): void;
}) {
  const { data } = useGameContext();
  const run = useGame(abyssOf);
  const best = useGame((s) => s.stats[TRIAL_STAT.best] ?? 0);
  const wins = useGame(trialWins);
  if (!run || run.trial === null) return null;
  const { trial } = data.abyss;
  const passed = run.beaten.length > 0;
  const next = passed && data.combat.enemies.find((e) => e.id === trial.foes[run.floor]);
  const done = passed && !next;
  return (
    <Dialog label={trial.name} testId="trial-next" onClose={props.onClose}>
      <h2 class="dialog__title">
        {trial.emoji} {done ? t.trial.done : t.trial.title(run.floor, trial.foes.length)}
      </h2>
      <p data-testid="trial-hits">{t.trial.hits(run.trial)}</p>
      {done && <p class="accent">{t.trial.best(best, wins)}</p>}
      {next && <p>{t.trial.next(next.name)}</p>}
      <div class="button-row">
        {!done && (
          <button
            type="button"
            class="button"
            disabled={props.fighting}
            onClick={props.onUp}
            data-testid="trial-quit"
          >
            {t.trial.quit}
          </button>
        )}
        <button
          type="button"
          class="button button--primary"
          onClick={next ? props.onNext : done ? props.onUp : props.onClose}
          data-testid="trial-on"
          data-autofocus
        >
          {next ? t.trial.goNext : done ? t.up : fieldText.goOn}
        </button>
      </div>
    </Dialog>
  );
}

function BoonButton(props: { boon: BoonDef; onPick(): void }) {
  const { boon } = props;
  const { data } = useGameContext();
  const run = useGame(abyssOf);
  const have = run ? boonCount(run, boon.id) : 0;
  const pair = boon.pair?.map((id) => data.abyss.boons.find((b) => b.id === id)!);
  const opens = run ? pairsWith(data, run, boon) : [];
  return (
    <button
      type="button"
      class={`button dusk__pick${pair ? ' boon--pair' : ''}`}
      onClick={props.onPick}
      data-testid={`boon-${boon.id}`}
    >
      <span class="dusk__emoji" aria-hidden="true">
        {boon.emoji}
      </span>
      <span>
        <strong>
          {boon.name}
          {have > 0 && ` · ${t.have(have)}`}
        </strong>
        <small>{boon.desc}</small>
        {pair && (
          <small class="boon__pair">
            {t.pair(pair.map((b) => `${b.emoji} ${b.name}`).join(' + '))}
          </small>
        )}
        {opens.map((b) => (
          <small key={b.id} class="boon__pair" data-testid="boon-opens">
            {t.opens(`${b.emoji} ${b.name}`)}
          </small>
        ))}
      </span>
    </button>
  );
}

/** 힘 셋 가운데 하나. picks가 남아 있으면 시작하기 전에, 아니면 층을 비우고 내려가며 고른다 */
export function AbyssPick(props: {
  onPick(boon: string | null): void;
  /** 남은 힘을 알아서 고르고 바로 시작한다 */
  onAuto(): void;
  onUp(): void;
  /** 닫고 이 층에 더 머문다. 시작하기 전에는 닫을 수 없다 */
  onClose: (() => void) | null;
}) {
  const { data } = useGameContext();
  const run = useGame(abyssOf);
  const offer = useGame(
    (s, d) => boonOffer(s, d),
    (a, b) => a.map((x) => x.id).join() === b.map((x) => x.id).join(),
  );
  if (!run) return null;
  const { floor, picks } = run;
  const next = floor + 1;
  return (
    <Dialog
      label={picks > 0 ? t.ready : t.cleared(floor)}
      testId="abyss-pick"
      onClose={props.onClose ?? (() => {})}
    >
      <h2 class="dialog__title">
        {data.abyss.emoji} {picks > 0 ? t.ready : t.cleared(floor)}
      </h2>
      <p>{picks > 0 ? t.picks(picks) : isBossFloor(data.abyss, next) ? t.boss(next) : t.pick}</p>
      <div class="stack">
        {offer.map((b) => (
          <BoonButton key={b.id} boon={b} onPick={() => props.onPick(b.id)} />
        ))}
        {offer.length === 0 && (
          <button
            type="button"
            class="button button--primary"
            onClick={() => props.onPick(null)}
            data-testid="abyss-down"
          >
            {t.down(next)}
          </button>
        )}
      </div>
      <div class="button-row">
        <button type="button" class="button" onClick={props.onUp} data-testid="abyss-up">
          {t.up}
        </button>
        {picks > 1 && (
          <button
            type="button"
            class="button button--primary"
            onClick={props.onAuto}
            data-testid="abyss-auto"
          >
            {t.auto}
          </button>
        )}
        {props.onClose && (
          <button type="button" class="button" onClick={props.onClose} data-testid="abyss-stay">
            {t.stay}
          </button>
        )}
      </div>
    </Dialog>
  );
}

/** 굴에서는 지도 대신 지닌 힘을 본다 */
export function AbyssBag(props: {
  fighting: boolean;
  onScroll(): void;
  onUp(): void;
  onClose(): void;
}) {
  const { data } = useGameContext();
  const run = useGame(abyssOf);
  const scrolls = useGame(scrollsLeft);
  if (!run) return null;
  const mine = data.abyss.boons.filter((b) => boonCount(run, b.id) > 0);
  const item = data.itemById[data.fields.params.scroll]!;
  return (
    <Dialog label={t.bag} testId="abyss-bag" onClose={props.onClose}>
      <h2 class="dialog__title">✨ {t.bag}</h2>
      {mine.length === 0 ? (
        <p class="muted">{t.empty}</p>
      ) : (
        <ul class="boss-tips">
          {mine.map((b) => (
            <li key={b.id}>
              <span class="boss-tips__emoji" aria-hidden="true">
                {b.emoji}
              </span>
              <span>
                <strong>
                  {b.name} · {t.have(boonCount(run, b.id))}
                </strong>
                <small>{b.desc}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div class="button-row">
        <button
          type="button"
          class="button"
          disabled={scrolls === 0 || props.fighting}
          onClick={props.onScroll}
          data-testid="field-scroll"
        >
          {item.emoji} {fieldText.scroll(item.name, scrolls)}
        </button>
        <button type="button" class="button" disabled={props.fighting} onClick={props.onUp}>
          {t.up}
        </button>
        <button
          type="button"
          class="button button--primary"
          onClick={props.onClose}
          data-testid="field-map-close"
          data-autofocus
        >
          {fieldText.goOn}
        </button>
      </div>
    </Dialog>
  );
}
