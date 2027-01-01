/** 걸어 다니는 우리 집(M9-40b): 들어가는 단추와 방 안 화면, 집 넓히기. 놓는 규칙은 core/homeRoom.ts */
import { isClose } from '../../core/together';
import { togetherData } from '../../data/together';
import { closer } from '../dallaeText';
import { render } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { roomPieces, type RoomPiece } from '../../core/fair';
import { cellBlock, freeCell, homeGuest, nextWiden, pieceAt, type Cell } from '../../core/homeRoom';
import { companions, petLook, petName, petsOf } from '../../core/pets';
import { isUnlocked, statValue } from '../../core/progression';
import type { GameState } from '../../core/state';
import { STAT } from '../../core/statIds';
import type { GameData } from '../../data';
import type { GameStore } from '../../store/gameStore';
import { useGameContext } from '../../store/useGame';
import {
  createHomeScene,
  type HomeScene,
  type HomeTarget,
  type HomeView,
} from '../../world/homeScene';
import { fairText } from '../fairText';
import { formatMoney } from '../format';
import { open } from '../router';
import { setActiveHome } from '../testHooks';
import { text } from '../text.ko';
import { Chip, conditionText, itemEmoji, useSay, type WindowProps } from '../village/kit';

const t = fairText.room;

export function RoomView(
  p: Pick<WindowProps, 'state' | 'data'> & { onSleep(): void; onMirror(): void },
) {
  const { state, data } = p;
  const { game } = useGameContext();
  const [inside, setInside] = useState(false);
  const guest = homeGuest(state, data);
  const leave = () => setInside(false);
  /** 창에서 하던 일로 이어 준다 */
  const use = (what: 'bed' | 'chest' | 'stove' | 'mirror' | 'door') => {
    leave();
    if (what === 'bed') p.onSleep();
    if (what === 'mirror') p.onMirror();
    if (what === 'stove') {
      const map = data.maps.maps.find((m) => m.region === state.player.regionId);
      const stove = map?.places.find((x) => x.window.type === 'kitchen');
      if (stove) open({ kind: 'at', placeId: stove.id });
    }
    if (what === 'chest')
      setTimeout(() => document.querySelector('[data-testid=storage]')?.scrollIntoView(), 0);
  };
  return (
    <>
      <button
        type="button"
        class="button home-enter"
        onClick={() => setInside(true)}
        data-testid="room-enter"
      >
        <span class="home-enter__icon" aria-hidden="true">
          🚪
        </span>
        <strong>{t.enter}</strong>
        <small>{guest ? `💬 ${t.guest(guest.name)}` : t.enterHint}</small>
      </button>
      {inside && (
        <Above>
          <HomeRoom state={state} data={data} game={game} onUse={use} />
        </Above>
      )}
    </>
  );
}

/** 창 밖(문서 맨 위)에 그린다: 굴러가는 창 안에 두면 폰에서 잘린다 */
function Above({ children }: { children: preact.ComponentChildren }) {
  const [box] = useState(() => document.createElement('div'));
  useLayoutEffect(() => {
    document.body.appendChild(box);
    return () => {
      render(null, box);
      box.remove();
    };
  }, []);
  useLayoutEffect(() => render(children, box));
  return null;
}

/** 놀러 온 이웃의 한마디 */
function guestLine(state: GameState, id: string, placed: RoomPiece[]): string {
  const { day } = state.clock;
  const piece = placed[day % Math.max(1, placed.length)];
  const lines = t.lines[id] ?? [];
  const own = closer(state, lines[(day >> 1) % Math.max(1, lines.length)] ?? '');
  // 말을 놓은 달래는 집에 와서도 반말이다
  if (piece && day % 2 === 0 && !(id === togetherData.neighbor && isClose(state)))
    return t.seen[(day / 2) % t.seen.length]!(piece.name);
  return own;
}

function HomeRoom(p: {
  state: GameState;
  data: GameData;
  game: GameStore;
  onUse(what: 'bed' | 'chest' | 'stove' | 'mirror' | 'door'): void;
}) {
  const { state, data, game } = p;
  const stage = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const scene = useRef<HomeScene | null>(null);
  const [target, setTarget] = useState<HomeTarget | null>(null);
  const [decor, setDecor] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const pieces = roomPieces(state, data);
  const { put, wide } = state.home;
  const mine = pieces.find((x) => x.id === picked);
  const seats = useMemo(
    () =>
      pieces.flatMap((x) =>
        x.owned && put[x.id] ? [{ id: x.id, emoji: x.emoji, at: put[x.id]! }] : [],
      ),
    [put],
  );

  const view: HomeView = useMemo(() => {
    const walking = companions(state, data);
    // 마당이 있으면 쉬던 펫도 나와서 논다
    const resting = wide >= 2 ? petsOf(state, data).filter((x) => !walking.includes(x)) : [];
    const guest = homeGuest(state, data);
    const shown = [
      ...walking,
      ...resting.filter((x) => !walking.some((w) => w.own.no === x.own.no)),
    ].slice(0, 6);
    return {
      wide,
      put: seats,
      pets: shown.map((x) => ({ ...petLook(data, x), name: petName(x) })),
      guest: guest && {
        name: guest.name,
        look: guest.look,
        line: guestLine(
          state,
          guest.id,
          pieces.filter((x) => put[x.id]),
        ),
      },
      night: state.clock.hour >= 18,
      walkMul: statValue(state, data, STAT.walkSpeed),
      decor: decor
        ? { picked, can: mine?.owned ? (at) => !cellBlock(state, mine.id, at) : null }
        : null,
    };
  }, [state, decor, picked]);

  const place = (id: string, at: Cell | null) => {
    const no = game
      .dispatch({ type: 'room/put', piece: id, at })
      .find((e) => e.type === 'action/rejected');
    if (no?.type === 'action/rejected') {
      setNote(no.reason === 'no-spot' ? t.noSpot : text.reject[no.reason]);
      return;
    }
    setPicked(null);
    setNote(at ? t.put : t.cleared);
  };
  const choose = (id: string | null) => {
    setPicked(id);
    setNote(null);
  };
  const onCell = (at: Cell) => {
    const there = pieceAt(state, at);
    if (there && there !== picked) choose(there);
    else if (mine?.owned) place(mine.id, at);
    else choose(null);
  };
  const buy = (x: RoomPiece) => {
    const no = game
      .dispatch({ type: 'room/buy', piece: x.id })
      .find((e) => e.type === 'action/rejected');
    setNote(no?.type === 'action/rejected' ? text.reject[no.reason] : t.bought(x.name));
  };
  const toggle = () => {
    setDecor(!decor);
    choose(null);
  };

  // 장면은 한 번만 만들고, 부를 것은 늘 지금 것을 부른다
  const now = useRef({ onCell, onUse: p.onUse, decor, toggle });
  now.current = { onCell, onUse: p.onUse, decor, toggle };
  useLayoutEffect(() => {
    const s = createHomeScene(stage.current!, {
      view,
      onTarget: setTarget,
      onUse: (what) => now.current.onUse(what),
      onCell: (at) => now.current.onCell(at),
    });
    scene.current = s;
    setActiveHome(s);
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (now.current.decor) now.current.toggle();
      else now.current.onUse('door');
    };
    const onHide = () => s.setPaused(document.hidden);
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      setActiveHome(null);
      s.destroy();
    };
  }, []);
  useEffect(() => scene.current?.setView(view), [view]);

  const [icon, verb] = target ? t.use[target]! : [];
  const order = (x: RoomPiece) => (x.owned ? (put[x.id] ? 1 : 0) : x.price !== null ? 2 : 3);
  const message =
    note ??
    (mine
      ? mine.owned
        ? t.aim(mine.name)
        : mine.price === null
          ? t.locked(mine.name)
          : mine.name
      : t.pick);
  return (
    <div
      class="play homeroom"
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
      tabIndex={-1}
      ref={panel}
      data-testid="home-room"
    >
      <header class="play__bar">
        <h2 class="play__title">🏠 {t.title}</h2>
        <div class="play__tools">
          <button
            type="button"
            class={`button${decor ? ' button--primary' : ''}`}
            onClick={toggle}
            aria-pressed={decor}
            data-testid="room-decor"
          >
            {decor ? `✅ ${t.done}` : `🛋️ ${t.decorate}`}
          </button>
          {!decor && (
            <button
              type="button"
              class="button"
              disabled={!!state.jobs.active}
              onClick={() => p.onUse('bed')}
              data-testid="room-sleep"
            >
              🌙 {t.sleep}
            </button>
          )}
          {!decor && (
            <button
              type="button"
              class="button"
              onClick={() => p.onUse('door')}
              aria-label={t.leave}
              data-testid="room-leave"
            >
              ✕
            </button>
          )}
        </div>
      </header>
      <div class="homeroom__stage" ref={stage} aria-label={t.label} data-testid="room-stage">
        {!decor && icon && (
          <button
            type="button"
            class="homeroom__act"
            onClick={() => scene.current?.use()}
            data-testid="room-use"
          >
            <span aria-hidden="true">{icon}</span>
            {verb}
          </button>
        )}
      </div>
      {decor ? (
        <div class="homeroom__foot" data-testid="room-tray">
          <p role="status">{message}</p>
          <div class="button-row">
            {mine?.owned && (
              <button
                type="button"
                class="button"
                onClick={() => {
                  const { [mine.id]: _, ...rest } = put;
                  const at = freeCell({ ...state, home: { wide, put: rest } }, mine.id);
                  if (at) place(mine.id, at);
                  else setNote(t.full);
                }}
                data-testid="room-auto"
              >
                {t.auto}
              </button>
            )}
            {mine && put[mine.id] && (
              <button
                type="button"
                class="button"
                onClick={() => place(mine.id, null)}
                data-testid="room-clear"
              >
                {t.clear}
              </button>
            )}
            {mine && !mine.owned && mine.price !== null && (
              <button
                type="button"
                class="button button--primary"
                disabled={state.player.money < mine.price}
                onClick={() => buy(mine)}
                data-testid="room-buy"
              >
                {t.buy(formatMoney(mine.price))}
              </button>
            )}
          </div>
          <div class="homeroom__tray">
            {[...pieces]
              .sort((a, b) => order(a) - order(b))
              .map((x) => (
                <button
                  key={x.id}
                  type="button"
                  class={`homeroom__piece${x.owned || x.price !== null ? '' : ' is-locked'}`}
                  aria-pressed={x.id === picked}
                  aria-label={x.name}
                  onClick={() => choose(x.id === picked ? null : x.id)}
                  data-testid={x.id}
                >
                  {x.emoji}
                  <small>
                    {x.owned ? (put[x.id] ? t.placed : ' ') : x.price === null ? '🔒' : '💰'}
                  </small>
                </button>
              ))}
          </div>
        </div>
      ) : (
        <p class="play__help">{t.hint}</p>
      )}
    </div>
  );
}

/** 집 넓히기: 방 → 마루 → 마당 → 다락 */
export function WidenView({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { game } = useGameContext();
  const { rejected, say } = useSay();
  const next = nextWiden(state, data);
  const { wide } = state.home;
  const tw = t.widen;
  const have = (id: string) =>
    state.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);
  const locked = next && !isUnlocked(state, data, next.unlock);
  const go = () => {
    if (!next || rejected(game.dispatch({ type: 'home/widen' }))) return;
    say({ message: tw.done(next.name), celebrate: true });
  };
  return (
    <section class="stack stack--tight" data-testid="home-widen">
      <h3 class="section-title">🔨 {tw.title}</h3>
      <p class="muted">
        {tw.now([tw.base, ...data.fair.home.slice(0, wide).map((h) => h.name)].join(' · '))}
      </p>
      {next ? (
        <>
          <p>
            {next.emoji} <strong>{next.name}</strong> — {next.desc}
          </p>
          <div class="chips">
            {next.items.map(({ item, qty }) => (
              <Chip key={item} tone={have(item) >= qty ? 'good' : 'warn'}>
                {itemEmoji(data, item)} {data.itemById[item]!.name}{' '}
                <strong>
                  {Math.min(have(item), qty)}/{qty}
                </strong>
              </Chip>
            ))}
          </div>
          <button
            type="button"
            class="button"
            disabled={
              !!locked ||
              state.player.money < next.price ||
              next.items.some(({ item, qty }) => have(item) < qty)
            }
            onClick={go}
            data-testid="home-widen-go"
          >
            {locked
              ? `🔒 ${conditionText(data, next.unlock)}`
              : tw.go(next.name, formatMoney(next.price))}
          </button>
        </>
      ) : (
        <p>{tw.all}</p>
      )}
    </section>
  );
}
