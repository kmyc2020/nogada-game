/**
 * 시작 화면(M9-01): 마지막에 하던 내 마을을 배경으로 이어하기·불러오기·새로하기.
 * 게임을 열지 않고 저장만 읽으므로, 여기서는 아무것도 바뀌지 않는다(이름·복사·지우기·가져오기만).
 */
import { heroWear } from '../../core/outfit';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { wearsRobe } from '../../core/abyss';
import { seasonOf } from '../../core/calendar';
import { companions, petLook } from '../../core/pets';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { drawFigure, HERO, setWear, shadow } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import {
  addSlot,
  deleteSlot,
  freeSlot,
  lastSlot,
  listSlots,
  NAME_MAX,
  readSlot,
  renameSlot,
  SLOT_COUNT,
  usedSlots,
  type SlotEntry,
} from '../../store/slots';
import type { KeyValueStore } from '../../store/storage';
import { createWorld } from '../../world/scene';
import { worldView } from '../../world/view';
import { buildInfo } from '../buildInfo';
import { Dialog } from '../components/Dialog';
import { ImportSave } from '../components/ImportSave';
import { formatMoney } from '../format';
import { lateText } from '../lateText';
import { text } from '../text.ko';

const t = lateText.title;
const nameOf = (e: SlotEntry) => e.name ?? text.boot.slotName(e.slot);
const stateOf = (e: SlotEntry | null) => (e?.main.status === 'ok' ? e.main.file.state : null);

function summaryOf({ main }: SlotEntry, data: GameData): string {
  if (main.status !== 'ok') return main.error.code === 'newer-version' ? t.newer : t.broken;
  const { clock, player } = main.file.state;
  const grade = data.gradeById[player.gradeId]?.name ?? player.gradeId;
  return t.summary(clock.day, grade, formatMoney(player.money));
}

/** 뒤에 깔리는 마을: 저장에 있는 고장·철·시각 그대로, 펫도 곁에 있다 */
function Scenery({ data, state }: { data: GameData; state: GameState }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setWear(heroWear(state, data, wearsRobe(state)));
    const low = matchMedia('(orientation: landscape) and (max-height: 520px)').matches;
    const noop = () => {};
    const world = createWorld(host.current!, {
      data,
      view: worldView(state, data),
      outside: state.fields.out !== null,
      scenery: true,
      insets: low ? { top: 0, bottom: 0 } : { top: 130, bottom: 260 },
      words: text.village,
      onEnter: noop,
      onWalkOut: noop,
      onTarget: noop,
      onHappening: noop,
      onTrade: noop,
      onNote() {},
      onDig() {},
      onAffair: noop,
      onBig: noop,
      onCase: noop,
      onCall: noop,
      onNeighbor: noop,
    });
    return () => world.destroy();
  }, [data, state]);
  return <div class="title__world" ref={host} aria-hidden="true" />;
}

const PIC_W = 116;
const PIC_H = 60;
const GROUND: Record<string, string> = {
  'season.spring': '#a9d18a',
  'season.summer': '#7fbf6b',
  'season.autumn': '#e0b468',
  'season.winter': '#e3ebf0',
};

/** 칸마다 나와 곁의 펫을 그려 한눈에 가린다 */
function Portrait({ data, state }: { data: GameData; state: GameState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    ref.current!.width = PIC_W * dpr;
    ref.current!.height = PIC_H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = GROUND[seasonOf(data, state.clock.day).id] ?? '#a9d18a';
    g.fillRect(0, 0, PIC_W, PIC_H);
    setWear(heroWear(state, data, wearsRobe(state)));
    shadow(g, 26, 47, 11);
    g.save();
    g.translate(26, 34);
    drawFigure(g, HERO, { look: 0.6 });
    g.restore();
    companions(state, data).forEach((p, i) =>
      drawPet(g, p.def.emoji, 60 + i * 34, 36, 0, { ...petLook(data, p), size: 24 }),
    );
  }, [data, state]);
  return <canvas ref={ref} class="slot__pic" aria-hidden="true" />;
}

function SlotCard({
  entry,
  data,
  current,
  full,
  onPlay,
  onRename,
  onCopy,
  onDelete,
}: {
  entry: SlotEntry;
  data: GameData;
  current: boolean;
  full: boolean;
  onPlay(): void;
  onRename(name: string): void;
  onCopy(): void;
  onDelete(): void;
}) {
  const [open, setOpen] = useState<'more' | 'name' | 'delete' | null>(null);
  const [name, setName] = useState('');
  const state = stateOf(entry);
  const title = nameOf(entry);
  const newer = entry.main.status === 'corrupt' && entry.main.error.code === 'newer-version';
  return (
    <li class="slot" data-testid={`slot-${entry.slot}`}>
      <div class="slot__row">
        <button type="button" class="slot__play" onClick={onPlay} disabled={newer}>
          {state && <Portrait data={data} state={state} />}
          <span class="slot__text">
            <strong>{title}</strong>
            <span>{summaryOf(entry, data)}</span>
            {entry.main.status === 'ok' && (
              <span class="muted">
                {current ? `${t.current} · ` : ''}
                {t.savedAt(
                  new Date(entry.main.file.savedAt).toLocaleString('ko-KR', {
                    month: 'long',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  }),
                )}
              </span>
            )}
          </span>
        </button>
        <button
          type="button"
          class="button slot__more"
          aria-label={`${title} ${t.more}`}
          aria-expanded={open !== null}
          onClick={() => setOpen(open ? null : 'more')}
        >
          ⋯
        </button>
      </div>
      {open === 'more' && (
        <div class="button-row">
          <button
            type="button"
            class="button"
            onClick={() => {
              setName(title);
              setOpen('name');
            }}
          >
            {t.rename}
          </button>
          {state && (
            <button type="button" class="button" onClick={onCopy} disabled={full}>
              {t.copy}
            </button>
          )}
          <button type="button" class="button" onClick={() => setOpen('delete')}>
            {t.remove}
          </button>
        </div>
      )}
      {open === 'name' && (
        <form
          class="slot__name"
          onSubmit={(e) => {
            e.preventDefault();
            onRename(name === text.boot.slotName(entry.slot) ? '' : name);
            setOpen(null);
          }}
        >
          <input
            type="text"
            maxLength={NAME_MAX}
            value={name}
            aria-label={t.nameLabel}
            onInput={(e) => setName(e.currentTarget.value)}
          />
          <button type="submit" class="button button--primary">
            {t.ok}
          </button>
        </form>
      )}
      {open === 'delete' && (
        <div class="stack confirm-box">
          <p>{t.removeAsk(title)}</p>
          <div class="button-row">
            <button type="button" class="button button--danger" onClick={onDelete}>
              {t.removeYes}
            </button>
            <button type="button" class="button" onClick={() => setOpen(null)}>
              {t.cancel}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export function TitleScreen({
  data,
  store,
  newState,
  onPlay,
}: {
  data: GameData;
  store: KeyValueStore;
  /** 저장이 하나도 없을 때 배경으로 쓸 첫날의 마을 */
  newState(): GameState;
  onPlay(slot: number): void;
}) {
  const [version, setVersion] = useState(0);
  const [listing, setListing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const used = usedSlots(store).length;
  const last = useMemo(() => readSlot(store, data, lastSlot(store)), [store, data, version]);
  const list = useMemo(() => (listing ? listSlots(store, data) : []), [listing, version]);
  // 이름만 바꿔도 배경이 다시 만들어지지 않게 저장 내용으로 붙든다
  const scene = useRef<{ key: string; state: GameState } | null>(null);
  const seen = stateOf(last);
  const key = seen && last ? `${last.slot}/${seen.meta.seed}/${seen.clock.day}` : '';
  if (scene.current?.key !== key) scene.current = { key, state: seen ?? newState() };

  const changed = (say: string | null) => {
    setVersion((n) => n + 1);
    setMessage(say);
  };
  const put = (entry: SlotEntry) => {
    if (entry.main.status !== 'ok') return;
    const slot = addSlot(store, entry.main.file, entry.name ?? '');
    changed(slot === null ? t.full(SLOT_COUNT) : t.copied(text.boot.slotName(slot)));
  };
  const fresh = () => {
    const slot = freeSlot(store);
    if (slot === null) setMessage(t.full(SLOT_COUNT));
    else onPlay(slot);
  };
  const note = message && (
    <p class="notice" role="status">
      {message}
    </p>
  );
  const blocked = last?.main.status === 'corrupt' && last.main.error.code === 'newer-version';

  return (
    <main class="title" data-testid="title">
      <Scenery data={data} state={scene.current.state} />
      <h1 class="title__sign">
        {t.name.map((word) => (
          <span key={word}>{word}</span>
        ))}
      </h1>
      <div class="title__menu">
        {!listing && note}
        {last ? (
          <button
            type="button"
            class="button button--primary title__go"
            onClick={() => onPlay(last.slot)}
            disabled={blocked}
            data-testid="title-continue"
          >
            <strong>{t.go}</strong>
            <span>{summaryOf(last, data)}</span>
          </button>
        ) : (
          <p class="notice">{t.noSave}</p>
        )}
        <div class="button-row button-row--big">
          <button
            type="button"
            class="button"
            onClick={() => {
              setMessage(null);
              setListing(true);
            }}
            data-testid="title-load"
          >
            {t.load(used)}
          </button>
          <button type="button" class="button" onClick={fresh} data-testid="title-new">
            {t.fresh}
          </button>
        </div>
        <p class="title__version">v{buildInfo.version}</p>
      </div>
      {listing && (
        <Dialog label={t.listTitle} testId="slot-list" onClose={() => setListing(false)}>
          <div class="row">
            <h2 class="dialog__title">{t.listTitle}</h2>
            <button type="button" class="button" onClick={() => setListing(false)}>
              {t.close}
            </button>
          </div>
          <p class="muted">{t.room(used, SLOT_COUNT)}</p>
          {note}
          <ul class="slots">
            {list.map((entry) => (
              <SlotCard
                key={entry.slot}
                entry={entry}
                data={data}
                current={entry.slot === last?.slot}
                full={used >= SLOT_COUNT}
                onPlay={() => onPlay(entry.slot)}
                onRename={(name) => {
                  renameSlot(store, entry.slot, name);
                  changed(null);
                }}
                onCopy={() => put(entry)}
                onDelete={() => {
                  deleteSlot(store, entry.slot);
                  changed(null);
                }}
              />
            ))}
          </ul>
          <ImportSave
            data={data}
            title={t.importTitle}
            help={t.importHelp}
            action={t.importAction}
            note={t.importNote}
            onLoad={(file) => {
              const slot = addSlot(store, file);
              changed(null);
              return slot === null ? t.full(SLOT_COUNT) : t.imported(text.boot.slotName(slot));
            }}
          />
        </Dialog>
      )}
    </main>
  );
}
