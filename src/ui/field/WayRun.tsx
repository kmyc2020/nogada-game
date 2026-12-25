/** 철에만 열리는 길(M9-50b): 들머리에서 묻는 창과 길 한 판 */
import { wayVisit } from '../../core/ways';
import { minutesLeftOf } from '../../core/time';
import { yearOf } from '../../core/calendar';
import type { WayDef } from '../../data/schema';
import { useGame, useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { wayText as t } from '../wayText';

export function WayDialog(props: { way: WayDef; onGo(): void; onClose(): void }) {
  const { data } = useGameContext();
  const { way } = props;
  const visit = useGame((s, d) => wayVisit(s, d, way.id));
  const late = useGame((s, d) => minutesLeftOf(s, d) < d.ways.minutes);
  const words = t.ways[way.id];
  return (
    <Dialog label={way.name} testId="way" onClose={props.onClose}>
      <h2 class="dialog__title">
        {way.emoji} {way.name}
      </h2>
      <p>{words.ask}</p>
      {visit !== 'first' && <p class="muted">{t.visit[visit]}</p>}
      <p class="muted small">{late ? t.late : t.cost(data.ways.minutes)}</p>
      <div class="button-row">
        <button type="button" class="button" onClick={props.onClose} data-testid="way-back">
          {t.back}
        </button>
        <button
          type="button"
          class="button button--primary"
          disabled={late}
          onClick={props.onGo}
          data-testid="way-go"
          data-autofocus
        >
          {words.go}
        </button>
      </div>
    </Dialog>
  );
}

export function WayRun(props: { way: WayDef; hold: boolean; onDone(done: boolean): void }) {
  const { way } = props;
  const words = t.ways[way.id];
  const year = useGame((s, d) => `${s.meta.seed}/${yearOf(d, s.clock.day)}`);
  const first = useGame((s) => s.ways.went[way.id] === undefined);
  return (
    <ScenePlayer
      scene={(s) => s.wayMinigame}
      plan={{ id: way.id, seed: year, gift: first ? way.prize.emoji : null }}
      title={`${way.emoji} ${way.name}`}
      help={words.help}
      labels={words.labels}
      fluid
      hold={props.hold}
      onFinish={(r) => props.onDone(r.done)}
    />
  );
}
