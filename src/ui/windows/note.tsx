/** 떠내려온 쪽지(M9-30i): 두 줄 수수께끼나 찢어진 풍경 그림을 펼쳐 보고, 파내면 무엇이 나왔는지 본다 */
import { useEffect, useRef } from 'preact/hooks';
import type { NoteFound } from '../../core/events';
import { noteCount, pictureOf } from '../../core/notes';
import type { GameData } from '../../data';
import type { PictureDef } from '../../data/schema';
import { useGame, useGameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '../format';
import { noteText as t, riddles } from '../noteText';
import { drawPicture, PIC } from './noteArt';

function Picture({ data, pic }: { data: GameData; pic: PictureDef }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.2);
    c.width = PIC.w * dpr;
    c.height = PIC.h * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPicture(g, data, pic, 1 + data.notes.pictures.indexOf(pic));
  }, [pic.id]);
  return <canvas ref={canvas} class="note__picture" role="img" aria-label={t.picture} />;
}

const nameOf = (data: GameData, where: string) =>
  (data.fieldById[where] ?? data.regionById[where]!).name;

function Paper({ data, id }: { data: GameData; id: string }) {
  const pic = pictureOf(data, id);
  if (pic) return <Picture data={data} pic={pic} />;
  return (
    <blockquote class="note__lines" data-testid="note-lines">
      {riddles[id]!.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </blockquote>
  );
}

export function NoteWindow({ found, onClose }: { found: NoteFound | null; onClose(): void }) {
  const { game, data } = useGameContext();
  const note = useGame((s) => s.note);
  const id = found?.id ?? note.id;
  if (!id) return null;
  const pic = pictureOf(data, id);
  const riddle = data.notes.riddles.find((r) => r.id === id);
  const prize = found && data.notes.prizes.find((p) => p.id === found.prize);
  const drop = () => {
    game.dispatch({ type: 'note/drop' });
    onClose();
  };
  return (
    <Dialog key={String(!!found)} label={t.title} testId="note" onClose={onClose}>
      <h2 class="dialog__title">{found ? `🎁 ${t.found}` : `📜 ${t.title}`}</h2>
      {!found && <p class="muted">{pic ? t.picture : t.riddle}</p>}
      <Paper data={data} id={id} />
      {found ? (
        <div class="talk__say" data-testid="note-found">
          <p>{t.answer(pic ? nameOf(data, pic.where) : riddles[id]!.answer)}</p>
          <div class="chips chips--center">
            <span class="chip">💰 +{formatMoney(found.money)}</span>
            {found.items.map((i) => (
              <span key={i.itemId} class="chip">
                {data.itemById[i.itemId]!.emoji} {data.itemById[i.itemId]!.name} {i.qty}
              </span>
            ))}
          </div>
          {prize && <p>{t.prize(prize.emoji, prize.name)}</p>}
        </div>
      ) : (
        <div>
          <p>
            <strong>
              {riddle
                ? t.town(nameOf(data, riddle.region))
                : data.fieldById[pic!.where]
                  ? t.backField(nameOf(data, pic!.where))
                  : t.backTown(nameOf(data, pic!.where))}
            </strong>
          </p>
          <p>
            {riddle ? t.howRiddle : t.howPicture} {t.free}
          </p>
        </div>
      )}
      <p class="muted small">{t.count(note.found.length, noteCount(data))}</p>
      <div class="stack">
        <button
          type="button"
          class="button button--primary"
          onClick={onClose}
          data-autofocus
          data-testid="note-close"
        >
          {found ? t.done : t.close}
        </button>
        {!found && (
          <button type="button" class="button button--quiet" onClick={drop} data-testid="note-drop">
            {t.drop}
          </button>
        )}
      </div>
    </Dialog>
  );
}

/** 지닌 쪽지를 다시 펼치는 단추 */
export function NoteChip({ onOpen }: { onOpen(): void }) {
  return (
    <button type="button" class="button note-chip" onClick={onOpen} data-testid="note-chip">
      📜 {t.chip}
    </button>
  );
}
