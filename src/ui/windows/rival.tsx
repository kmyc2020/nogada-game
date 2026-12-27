/** 맞수와 겨루기(M9-82): 마을에서 말을 걸면 바로 한 판. 이기면 열린 곳과 배운 재주로 이어 준다. 규칙은 core/rivals */
import { useState } from 'preact/hooks';
import { rivalNow, type RivalNow } from '../../core/rivals';
import { rivalData } from '../../data/rivals';
import { MADE } from '../../minigames/rival/sawArt';
import type { PricePlan, PriceResult } from '../../minigames/rival/priceScene';
import type { SawPlan, SawResult } from '../../minigames/rival/sawScene';
import { useGame, useGameContext } from '../../store/useGame';
import { neighborGoal } from '../../world/scene';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { priceText } from '../priceText';
import { rivalText as t } from '../rivalText';
import { close } from '../router';
import { sawText } from '../sawText';
import { walkWorldTo } from '../testHooks';
import { Portrait } from './neighbor';

/** 창이 닫히고 마을이 다시 움직인 뒤에 걷는다 */
const walkLater = (goal: string) => setTimeout(() => walkWorldTo(goal), 60);

type End = { round: number; first: boolean; gifts: string[] } | 'lost';

export function RivalDialog({ id, onClose }: { id: string; onClose(): void }) {
  const { game, data } = useGameContext();
  const now = useGame((s) => rivalNow(s, id))!;
  const [duel, setDuel] = useState<RivalNow | null>(null);
  const [end, setEnd] = useState<End | null>(null);
  const def = data.neighborById[id]!;
  const w = t.who[id]!;

  const finish = (r: { won: number; lost: number; made?: SawResult['made'] }) => {
    const { round } = duel!;
    setDuel(null);
    if (r.won >= round) {
      const made = r.made ? MADE.indexOf(r.made) + 1 : null;
      const e = game
        .dispatch({ type: 'rival/won', id, made })
        .find((x) => x.type === 'rival/beaten');
      if (e?.type === 'rival/beaten') return setEnd(e);
    } else if (r.lost > 0) {
      game.dispatch({ type: 'rival/lost', id });
      return setEnd('lost');
    }
    // 도중에 그만두면 없던 일이다
    onClose();
  };
  if (duel) {
    const plan = {
      seed: `${game.getState().meta.seed}/${id}/${duel.round}/${game.getState().clock.day}`,
      from: duel.round,
      learn: duel.fresh,
      only: true,
    };
    return id === 'neighbor.daepae' ? (
      <ScenePlayer
        scene={(s) => s.sawMinigame}
        plan={plan as SawPlan}
        labels={sawText.labels}
        title={sawText.title}
        help={sawText.help}
        onFinish={finish}
      />
    ) : (
      <ScenePlayer
        scene={(s) => s.priceMinigame}
        plan={plan as PricePlan}
        labels={priceText.labels}
        title={priceText.title}
        help={priceText.help}
        onFinish={(r: PriceResult) => finish(r)}
      />
    );
  }
  if (end === 'lost')
    return (
      <Dialog label={t.title} testId="rival-lost" onClose={onClose}>
        <h2 class="dialog__title center">
          {def.emoji} {def.name}
        </h2>
        <p class="center">{t.mine[id]}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => setDuel(now)}
            data-testid="rival-again"
          >
            {def.emoji} {t.go}
          </button>
          <button type="button" class="button" onClick={onClose} data-testid="rival-close">
            {t.later}
          </button>
        </div>
      </Dialog>
    );
  if (end) {
    const leave = (goal: string) => {
      onClose();
      walkLater(goal);
    };
    const opened = end.first ? w.opens[end.round - 1] : undefined;
    return (
      <Dialog label={t.title} testId="rival-won" onClose={onClose}>
        <h2 class="dialog__title center">🎉 {t.won(def.name)}</h2>
        {opened && (
          <p class="center">
            <strong>🔓 {opened}</strong>
          </p>
        )}
        {end.first && end.round === 1 && (
          <section class="paper stack stack--tight" data-testid="rival-skill">
            <strong>
              {w.skill.emoji} {t.learned}: {w.skill.name}
            </strong>
            <span>{w.skill.how}</span>
          </section>
        )}
        {end.gifts.length > 0 && (
          <p class="center" data-testid="rival-gifts">
            🎁 {t.gave(def.name)}:{' '}
            <strong>
              {end.gifts
                .map((g) => `${data.toolById[g]!.emoji} ${data.toolById[g]!.name}`)
                .join(' · ')}
            </strong>
          </p>
        )}
        {end.first && <p class="muted center">{t.forfeit[id]}</p>}
        {end.first && (
          <p class="muted small center">{end.round < now.def.rounds ? t.more : t.end}</p>
        )}
        <div class="button-row">
          {end.first && end.round === 1 && (
            <>
              <button
                type="button"
                class="button button--primary"
                onClick={() => leave(now.def.use)}
                data-testid="rival-use"
              >
                {w.skill.emoji} {w.skill.go}
              </button>
              {now.def.door !== now.def.use && (
                <button
                  type="button"
                  class="button"
                  onClick={() => leave(now.def.door)}
                  data-testid="rival-door"
                >
                  {w.goDoor}
                </button>
              )}
            </>
          )}
          <button type="button" class="button" onClick={onClose} data-testid="rival-close">
            {t.close}
          </button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog label={def.name} testId="rival" onClose={onClose}>
      <div class="talk">
        <Portrait def={def} happy={false} />
        <div class="talk__who">
          <h2 class="dialog__title">
            {def.emoji} {def.name}
          </h2>
          <p class="muted">
            {def.title}
            {!now.done && ` · ${t.round(now.round, now.def.rounds)}`}
          </p>
        </div>
      </div>
      <p class="talk__say" data-testid="rival-say">
        {now.done ? w.fun : w.dare[now.round - 1]}
      </p>
      {!now.done && (
        <p class="center">
          🔓 {w.opens[now.round - 1]}
          {now.round === 1 && (
            <>
              <br />
              {w.skill.emoji} {t.teaches}: {w.skill.name}
            </>
          )}
        </p>
      )}
      <div class="button-row button-row--big">
        <button
          type="button"
          class="button button--primary"
          onClick={() => setDuel(now)}
          data-autofocus
          data-testid="rival-go"
        >
          {def.emoji} {t.go}
        </button>
        <button type="button" class="button" onClick={onClose} data-testid="rival-later">
          {t.later}
        </button>
      </div>
    </Dialog>
  );
}

/** 그 일의 창에서: 쉬던 맞수가 다시 겨루자고 소리친다 */
export function RivalNotice({ door }: { door: string }) {
  const { data } = useGameContext();
  const def = rivalData.list.find((r) => r.door === door);
  const [open, setOpen] = useState(false);
  const calls = useGame((s) => {
    const now = def ? rivalNow(s, def.id) : null;
    return !now || now.won === 0 || !now.ready ? null : now.done ? 'fun' : 'call';
  });
  if (!def || !calls || data.neighborById[def.id] === undefined) return null;
  if (open) return <RivalDialog id={def.id} onClose={() => setOpen(false)} />;
  // 다 이긴 맞수는 마을에서 여느 이웃처럼 말하고, 재미로 겨루기는 여기서 연다
  if (calls === 'fun')
    return (
      <button type="button" class="button" onClick={() => setOpen(true)} data-testid="rival-fun">
        {def.emoji} {t.again(def.name)}
      </button>
    );
  return (
    <section class="notice stack stack--tight" data-testid="rival-notice">
      <strong>
        {def.emoji} {t.notice(def.name)}
      </strong>
      <MeetButton id={def.id} name={def.name} />
    </section>
  );
}

function MeetButton({ id, name }: { id: string; name: string }) {
  return (
    <button
      type="button"
      class="button"
      onClick={() => {
        close();
        walkLater(neighborGoal(id));
      }}
      data-testid="rival-meet"
    >
      {t.meet(name)}
    </button>
  );
}

/** 잠긴 곳의 창에서: 이기면 열린다고 알려 주고 그 사람에게 데려간다 */
export function LockedRival({ place }: { place: string }) {
  const def = rivalData.list.find((r) => r.door === place);
  return def ? <MeetButton id={def.id} name={def.name} /> : null;
}
