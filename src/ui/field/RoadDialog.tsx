/** 장삿길에서 만난 일(M8-08b ②): 무엇을 내주고 무엇을 받는지 보고 하나를 고른다 */
import { roadChoices, roadNow, type RoadChoice } from '../../core/road';
import type { RoadEventId } from '../../data';
import type { RoadReply } from '../../minigames/field';
import { useGame, useGameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '../format';
import { lateText } from '../lateText';
import { text } from '../text.ko';

const t = lateText.road;
type Look = [emoji: string, name: string, note: string, after: string];
const lookOf = (event: RoadEventId, choice: string): Look =>
  (t.events[event].choices as Record<string, Look>)[choice]!;

/** 고른 뒤의 한 줄 */
export const roadToast = (event: RoadEventId, choice: string): string => {
  const [emoji, , , after] = lookOf(event, choice);
  return `${emoji} ${after}`;
};

export function RoadDialog(props: {
  /** null = 나중에. spent = 장면에 알릴 쓴 것과 배낭에 든 것 */
  onPick(choice: string | null, spent: Pick<RoadReply, 'fed' | 'blown' | 'got'>): void;
}) {
  const { data } = useGameContext();
  const state = useGame((s) => s);
  const event = roadNow(state, data);
  if (!event) return null;
  const { emoji, title, body } = t.events[event];
  const none = { fed: 0, blown: 0, got: [] };
  const list = (items: RoadChoice['gives']) =>
    items
      .map(({ itemId, qty }) => {
        const item = data.itemById[itemId]!;
        return `${item.emoji} ${item.name} ${qty}개`;
      })
      .join(', ');
  const noteOf = (c: RoadChoice, note: string) => {
    if (c.block) {
      const need = t.need[c.id];
      if (c.block === 'not-enough-time' || !need) return text.reject[c.block];
      return typeof need === 'function' ? need(data.fields.road.bridge.wood) : need;
    }
    const parts = [
      note,
      ...(c.gives.length > 0 ? [`${t.gives}: ${list(c.gives)}`] : []),
      // 샛길에 무엇이 있는지는 가 봐야 안다
      ...(c.gets.length > 0 && c.id !== 'look' ? [`${t.gets}: ${list(c.gets)}`] : []),
      ...(c.money ? [`💰 ${formatMoney(c.money)}`] : []),
      ...(c.minutes > 0 ? [`⏳ ${t.minutes(c.minutes)}`] : []),
    ].filter((p) => p !== '');
    return parts.map((p) => (
      <span key={p} class="road-note">
        {p}
      </span>
    ));
  };
  const units = state.fields.out!.load.reduce((n, l) => n + l.qty, 0);
  return (
    <Dialog label={title} testId="field-road-event" onClose={() => props.onPick(null, none)}>
      {/* 저절로 뜨는 창이라 단추에 초점을 두지 않는다. 누르고 있던 공격 글쇠가 첫 단추를 누른다 */}
      <h2 class="dialog__title" tabIndex={-1} data-autofocus>
        {emoji} {title}
      </h2>
      <p>{body}</p>
      {units > 0 && <p class="muted small">🎒 {t.load(units)}</p>}
      <div class="stack">
        {roadChoices(state, data).map((c) => {
          const [icon, name, note] = lookOf(event, c.id);
          return (
            <button
              key={c.id}
              type="button"
              class="button dusk__pick"
              disabled={c.block !== null}
              onClick={() =>
                props.onPick(c.id, {
                  fed: c.id === 'feed' ? 1 : 0,
                  blown: c.id === 'blast' ? 1 : 0,
                  got: c.id === 'look' || c.id === 'take' ? c.gets : [],
                })
              }
              data-testid={`road-${c.id}`}
            >
              <span class="dusk__emoji" aria-hidden="true">
                {icon}
              </span>
              <span>
                <strong>{name}</strong>
                <small>{noteOf(c, note)}</small>
              </span>
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
