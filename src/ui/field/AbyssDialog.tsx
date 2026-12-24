/** 끝없는 굴의 창들 (M8-11a): 들어갈 층 고르기, 힘 고르기, 지금 지닌 힘 보기 */
import {
  abyssOf,
  abyssStarts,
  boonCount,
  boonOffer,
  floorName,
  isAbyssOpen,
  isBossFloor,
  startPicks,
} from '../../core/abyss';
import { scrollsLeft } from '../../core/field';
import type { BoonDef } from '../../data';
import { useGame, useGameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { text } from '../text.ko';
import { windowText } from '../windowText';

const t = windowText.abyss;
/** 한 번에 보여 주는 이정표(가장 깊은 것부터) */
const STARTS = 5;

/** 구멍 앞: 몇 층에서 시작할지 */
export function AbyssGate(props: { onEnter(floor: number): void; onClose(): void }) {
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

function BoonButton(props: { boon: BoonDef; onPick(): void }) {
  const { boon } = props;
  const have = useGame((s) => (abyssOf(s) ? boonCount(abyssOf(s)!, boon.id) : 0));
  return (
    <button
      type="button"
      class="button dusk__pick"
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
          {item.emoji} {text.field.scroll(item.name, scrolls)}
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
          {text.field.goOn}
        </button>
      </div>
    </Dialog>
  );
}
