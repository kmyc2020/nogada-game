/** 갖고 싶은 것 하나 꽂기(M9-02): 화면 구석의 쪽지와, 창마다 붙는 꽂기 단추 */
import { useState } from 'preact/hooks';
import { knewPet } from '../../core/pets';
import { lacks, pinView, type PinNeed } from '../../core/pin';
import type { Pin } from '../../core/state';
import { jsonEqual, useGame, useGameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { formatKoreanNumber } from '../format';
import { windowText } from '../windowText';
import { Meter } from './kit';

const t = windowText.pin;

const nameOf = (n: PinNeed) =>
  n.kind === 'boss' ? t.boss(n.name) : n.kind === 'item' ? n.name : t[n.kind];
const countOf = (n: PinNeed) =>
  n.kind === 'item' || n.kind === 'gift' || n.kind === 'money'
    ? `${formatKoreanNumber(Math.min(n.have, n.need))}/${formatKoreanNumber(n.need)}`
    : '';

/** 꽂아 둔 것과 이름. 아직 못 만난 펫은 이름을 감춘다 */
function usePin() {
  return useGame((s, data) => {
    const view = s.pin && pinView(s, data, s.pin);
    if (!s.pin || !view) return null;
    const hidden = s.pin.kind === 'pet' && !knewPet(s, s.pin.id);
    return {
      ...view,
      emoji: hidden ? '❔' : view.emoji,
      name: hidden ? t.unknown : view.plus ? `${view.name} +${view.plus}` : view.name,
    };
  }, jsonEqual);
}

/** 쪽지: 이름과 가장 먼저 모자란 것 한 줄. 누르면 모두 보인다 */
export function PinNote(props: { field?: boolean; onOpen: (open: boolean) => void }) {
  const { game } = useGameContext();
  const [open, setOpenState] = useState(false);
  const setOpen = (on: boolean) => {
    setOpenState(on);
    // 읽는 동안 마을도 필드도 멈춘다
    props.onOpen(on);
  };
  const pin = usePin();
  if (!pin) return null;
  const left = pin.needs.filter(lacks);
  // 돈은 늘 모자라기 쉬우니 어디로 갈지 알려 주는 것부터
  const next = left.find((n) => n.from.length > 0) ?? left[0];
  const from = next?.from[0];
  return (
    <>
      <button
        type="button"
        class={`pin${props.field ? ' pin--field' : ''}${left.length === 0 ? ' is-ready' : ''}`}
        onClick={() => setOpen(true)}
        data-testid={props.field ? 'field-pin' : 'pin-note'}
      >
        <span class="pin__emoji" aria-hidden="true">
          {pin.emoji}
        </span>
        <span class="pin__text">
          <strong>📌 {pin.name}</strong>
          {pin.done || !next ? (
            <span>✨ {pin.done ? t.done : t.ready}</span>
          ) : (
            <span>
              {next.emoji} {nameOf(next)} {countOf(next)}
              {from && ` · ${from.name}`}
            </span>
          )}
        </span>
      </button>
      {open && (
        <Dialog label={t.title} testId="pin-dialog" onClose={() => setOpen(false)}>
          <h2 class="dialog__title">
            📌 {pin.emoji} {pin.name}
          </h2>
          {left.length === 0 && <p class="notice notice--good">✨ {pin.done ? t.done : t.ready}</p>}
          {!pin.done && (
            <ul class="plain-list stack">
              {pin.needs.map((n, i) => (
                <li key={i} class="pin-need" data-testid="pin-need">
                  <div class="need">
                    <span class="need__name">
                      {lacks(n) ? n.emoji : '✅'} {nameOf(n)}
                    </span>
                    {countOf(n) && (
                      <>
                        <Meter
                          value={Math.min(n.have, n.need)}
                          max={n.need}
                          label={nameOf(n)}
                          tone="good"
                        />
                        <strong>{countOf(n)}</strong>
                      </>
                    )}
                  </div>
                  {lacks(n) && n.from.length > 0 && (
                    <small class="muted">
                      {t.from}: {n.from.map((f) => `${f.emoji} ${f.name}`).join(', ')}
                    </small>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div class="button-row">
            <button type="button" class="button button--primary" onClick={() => setOpen(false)}>
              {t.close}
            </button>
            <button
              type="button"
              class="button"
              onClick={() => {
                setOpen(false);
                game.dispatch({ type: 'pin/set', pin: null });
              }}
              data-testid="pin-out"
            >
              {t.out}
            </button>
          </div>
          <p class="muted small">{t.help}</p>
        </Dialog>
      )}
    </>
  );
}

/** 창 안의 꽂기 단추. 이미 이룬 것에는 나오지 않는다 */
export function PinButton({ pin }: { pin: Pin }) {
  const { game, data } = useGameContext();
  const now = usePin();
  // 고른 값이 아니라 상태를 받아 그때그때 센다. 같은 자리에서 pin만 바뀔 수 있다(만들기 → 강화)
  const state = useGame((s) => s);
  const on = state.pin?.kind === pin.kind && state.pin.id === pin.id;
  const done = pinView(state, data, pin)?.done ?? true;
  if (done && !on) return null;
  return (
    <button
      type="button"
      class={`button pin-button${on ? ' is-on' : ''}`}
      aria-pressed={on}
      onClick={() => game.dispatch({ type: 'pin/set', pin: on ? null : pin })}
      data-testid={`pin-${pin.kind}`}
    >
      📌 {on ? t.out : now ? t.swap(now.name) : t.put}
    </button>
  );
}
