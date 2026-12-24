/** 물의 주인(M9-20a): 소문을 듣고 미끼와 하늘을 맞춰 불러내 겨룬다. 낚시 창 아래에 붙는다 */
import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { KNOWS_BAIT, KNOWS_SKY, lordBlock, lordOf, lordSeed, lordSize } from '../../core/lords';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { LordDef } from '../../data/schema';
import type { LordPlan } from '../../minigames/lord';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '../format';
import { lordText as t } from '../lordText';
import { text } from '../text.ko';
import { Chip, itemEmoji, useSay } from '../village/kit';
import { gemText } from './gems';

type Ended = Extract<GameEvent, { type: 'lord/finished' }>;

export const lordScene = (plan: LordPlan, onFinish: (r: { won: boolean }) => void) => (
  <ScenePlayer
    key={plan.seed}
    scene={(s) => s.lordMinigame}
    plan={plan}
    labels={t.labels}
    title={t.title}
    help={t.help}
    onFinish={onFinish}
  />
);
export const lordPlan = (lord: LordDef, seed: string, size: number): LordPlan => ({
  seed,
  rules: lord.rules,
  name: lord.name,
  art: { kind: lord.kind, colors: lord.colors },
  size,
});

/** 알아낸 미끼와 하늘. 모르면 소문만 */
function Clue(p: { title: string; hint: string; found: string | null }) {
  return (
    <li>
      <strong>{p.title}</strong> {p.found ?? <span class="muted">❔ {p.hint}</span>}
    </li>
  );
}

export function LordPanel(p: {
  state: GameState;
  data: GameData;
  zoneId: string;
  bait: string | null;
}) {
  const { state, data, zoneId, bait } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [plan, setPlan] = useState<LordPlan | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const lord = lordOf(data, zoneId);
  if (!lord) return null;
  const { lords } = state;
  const wins = lords.wins[zoneId] ?? 0;
  const known = lords.known[zoneId] ?? 0;
  const block = lordBlock(state, data, zoneId, bait ?? '');
  const resting = lords.tried[zoneId] === state.clock.day;
  const skies = data.world.weather.kinds.filter((w) => lord.skies.includes(w.id));

  const play = () => {
    const now = game.getState();
    setPlan(lordPlan(lord, lordSeed(now, zoneId), lordSize(now, lord)));
  };
  const call = () => {
    const events = game.dispatch({ type: 'lord/call', zone: zoneId, bait: bait! });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'lord/called');
    if (e?.type !== 'lord/called') return;
    if (e.came) play();
    else say(e.bait ? t.wrong.bait : e.sky ? t.wrong.sky : t.wrong.both);
  };
  const finish = (r: { won: boolean }) => {
    const events = game.dispatch({ type: 'lord/finish', won: r.won });
    setPlan(null);
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'lord/finished');
    if (e?.type === 'lord/finished') setEnded(e);
  };
  return (
    <section class="notice stack stack--tight" data-testid="lord">
      <h3 class="section-title">🌊 {wins > 0 ? `${t.title} · ${lord.name}` : t.title}</h3>
      <p class="muted">{wins > 0 ? lord.desc : t.rumor(data.zoneById[zoneId]!.name)}</p>
      <ul class="plain-list stack stack--tight" data-testid="lord-clues">
        <Clue
          title={t.bait}
          hint={lord.baitHint}
          found={
            known & KNOWS_BAIT
              ? `${itemEmoji(data, lord.bait)} ${data.itemById[lord.bait]!.name}`
              : null
          }
        />
        <Clue
          title={t.sky}
          hint={lord.skyHint}
          found={known & KNOWS_SKY ? skies.map((w) => `${w.emoji} ${w.name}`).join(' · ') : null}
        />
      </ul>
      {wins > 0 && (
        <div class="chips">
          <Chip testId="lord-best">📏 {t.best(lords.best[zoneId]!, wins)}</Chip>
          {lord.power.map((e) => (
            <Chip key={e.stat} tone="good">
              {gemText(data, e)}
            </Chip>
          ))}
        </div>
      )}
      {lords.at === zoneId ? (
        <button
          type="button"
          class="button button--primary button--go"
          onClick={play}
          data-testid="lord-resume"
        >
          {t.resume}
        </button>
      ) : lords.at ? (
        <p class="muted small center" data-testid="lord-waiting">
          {t.waiting(data.zoneById[lords.at]!.name)}
        </p>
      ) : resting ? (
        <p class="muted small center" data-testid="lord-resting">
          {t.tomorrow}
        </p>
      ) : (
        <button
          type="button"
          class="button button--go"
          disabled={!!block}
          onClick={call}
          data-testid="lord-call"
        >
          {bait ? `${itemEmoji(data, bait)} ${t.call(data.jobs.fishing.lordHours)}` : t.needBait}
        </button>
      )}
      {bait && block && !resting && !lords.at && (
        <p class="muted small center">{text.reject[block]}</p>
      )}
      {plan && lordScene(plan, finish)}
      {ended && (
        <Dialog
          label={ended.won ? t.wonTitle(lord.name) : t.lostTitle}
          testId="lord-ended"
          onClose={() => setEnded(null)}
        >
          <h2 class="dialog__title center">{ended.won ? t.wonTitle(lord.name) : t.lostTitle}</h2>
          {ended.won ? (
            <>
              <p class="center">
                📏 <strong>{ended.size}cm</strong> {ended.record && `🏅 ${t.record}`}
              </p>
              <p class="center">{t.wonBody}</p>
              <div class="chips chips--center">
                {ended.money > 0 && <Chip>💰 {formatMoney(ended.money)}</Chip>}
                {ended.gift && (
                  <Chip>
                    {itemEmoji(data, ended.gift.item)} {data.itemById[ended.gift.item]!.name}
                  </Chip>
                )}
                {ended.first &&
                  lord.power.map((e) => (
                    <Chip key={e.stat} tone="good" testId="lord-power">
                      {t.power} {gemText(data, e)}
                    </Chip>
                  ))}
              </div>
            </>
          ) : (
            <p class="center">{t.lostBody}</p>
          )}
          <button
            type="button"
            class="button button--primary button--go"
            onClick={() => setEnded(null)}
            data-testid="lord-close"
          >
            {t.close}
          </button>
        </Dialog>
      )}
    </section>
  );
}
