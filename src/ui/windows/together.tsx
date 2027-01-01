/** 달래와 함께하는 저녁의 일(M9-76): 주막 창 맨 위의 그림과 오늘의 일, 저녁 국, 지난 저녁 다시 하기 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { pickSay } from '../../core/talk';
import {
  eveFavor,
  eveWait,
  hasBox,
  innMarks,
  isClose,
  isEveDone,
  nextEve,
  soupReady,
  yardNow,
} from '../../core/together';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { togetherData, type EveId } from '../../data/together';
import { petOf, pupOf } from '../../core/pets';
import type { Pup } from '../../gfx/pupArt';
import { isCalm } from '../../gfx/comfort';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { BundleMaps } from '../components/CharcoalMap';
import { Dialog } from '../components/Dialog';
import { eveText as t } from '../eveText';
import { withOnce } from '../howText';
import {
  brawlText,
  bundleText,
  chairText,
  fireText,
  lanternText,
  lanternWords,
  laundryText,
  leakText,
  saltText,
  signText,
  toastText,
  tuskText,
} from '../togetherText';
import { joinedText, useSay, type WindowProps } from '../village/kit';
import { drawInnRoom, H, W, type Room } from './innRoom';
import { FavorNeeds } from './neighbor';

interface End {
  id: EveId;
  won: boolean;
  /** 새로 마쳤다(다시 해 본 것이 아니다) */
  fresh: boolean;
  head: string;
  score: string;
  /** 진 자리. 0이면 처음부터뿐 */
  from: number;
  fromName: string;
  /** 고른 국 이름 */
  sign?: number;
  /** 새 펫이 따라왔다 */
  joined?: string;
}

function RoomArt({ room }: { room: Room }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef(room);
  live.current = room;
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.5);
    c.width = W * dpr;
    c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const calm = isCalm();
    let raf = 0;
    let last = -1e9;
    const paint = (now: number) => {
      raf = requestAnimationFrame(paint);
      if (now - last < (calm ? 400 : 33)) return;
      last = now;
      drawInnRoom(g, live.current, calm ? 0 : now);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} class="eve__room" aria-hidden="true" />;
}

/** 저녁의 일 한 판. from: 어디서부터 */
function EveScene(p: {
  id: EveId;
  from: number;
  sign: number;
  pup: Pup;
  onEnd: (r: Omit<End, 'id' | 'fresh'>) => void;
}) {
  const { id, from, onEnd } = p;
  const [seed] = useState(() => `${id}/${crypto.getRandomValues(new Uint32Array(1))[0]}`);
  const plan = { seed, from };
  const stopped = t.result.stopped;
  if (id === 'fire')
    return (
      <ScenePlayer
        scene={(s) => s.fireMinigame}
        plan={{}}
        labels={withOnce(fireText.labels, 'fire')}
        title={fireText.title}
        help={fireText.help}
        fluid
        onFinish={(r) =>
          onEnd({
            won: r.won,
            head: r.won ? fireText.done : stopped,
            score: fireText.score(Math.round(r.ms / 1000), r.spills),
            from: 0,
            fromName: '',
          })
        }
      />
    );
  if (id === 'salt')
    return (
      <ScenePlayer
        scene={(s) => s.saltMinigame}
        plan={plan}
        labels={withOnce(saltText.labels, 'salt')}
        title={saltText.title}
        help={saltText.help}
        fluid
        onFinish={(r) =>
          onEnd({
            won: r.won,
            head: r.won ? saltText.done(r.saved) : stopped,
            score: r.won ? saltText.score(r.caught, r.scooped) : saltText.tip,
            from: r.stage,
            fromName: saltText.vessels[r.stage] ?? '',
          })
        }
      />
    );
  if (id === 'chair')
    return (
      <ScenePlayer
        scene={(s) => s.chairMinigame}
        plan={plan}
        labels={withOnce(chairText.labels, 'chair')}
        title={chairText.title}
        help={chairText.help}
        fluid
        onFinish={(r) =>
          onEnd({
            won: r.won,
            head: r.won ? chairText.done(r.falls) : stopped,
            score: r.won ? chairText.score(r.perfect, r.closes) : chairText.tip,
            from: r.who,
            fromName: chairText.chairs[r.who] ?? '',
          })
        }
      />
    );
  if (id === 'laundry')
    return (
      <ScenePlayer
        scene={(s) => s.laundryMinigame}
        plan={plan}
        labels={withOnce(laundryText.labels, 'laundry')}
        title={laundryText.title}
        help={laundryText.help}
        fluid
        onFinish={(r) =>
          onEnd({
            won: r.won,
            head: r.won ? laundryText.done : laundryText.lost,
            score: r.won ? laundryText.score(r.spare, r.tears, r.rides) : laundryText.tip,
            from: r.saved,
            fromName: t.result.laundry[r.saved] ?? '',
          })
        }
      />
    );
  if (id === 'sign')
    return (
      <ScenePlayer
        scene={(s) => s.signMinigame}
        plan={{ seed, nail: from, pup: p.pup, ...(p.sign && { sign: p.sign }) }}
        labels={withOnce(signText.labels, 'sign')}
        title={signText.title}
        help={signText.help}
        fluid
        onFinish={(r) =>
          onEnd({
            won: r.won,
            head: r.won ? signText.done : r.falls < 3 ? stopped : signText.lost,
            score: r.won ? signText.score(r.falls) : signText.tip,
            from: r.nail,
            fromName: t.result.sign[r.nail] ?? '',
            sign: r.sign,
          })
        }
      />
    );
  if (id === 'leak')
    return (
      <ScenePlayer
        scene={(s) => s.leakMinigame}
        plan={{ seed, pup: p.pup }}
        labels={withOnce(leakText.labels, 'leak')}
        title={leakText.title}
        help={leakText.help}
        fluid
        onFinish={(r) =>
          onEnd({
            won: r.won,
            head: r.won ? leakText.done : stopped,
            score: r.won ? leakText.score(r.caught, r.caught + r.missed, r.best) : leakText.tip,
            from: 0,
            fromName: '',
          })
        }
      />
    );
  if (id === 'tusk') return <TuskEve from={from} onEnd={onEnd} />;
  return (
    <ScenePlayer
      scene={(s) => s.brawlMinigame}
      plan={plan}
      labels={withOnce(brawlText.labels, 'brawl')}
      title={brawlText.title}
      help={brawlText.help}
      fluid
      onFinish={(r) =>
        onEnd({
          won: r.won,
          head: r.won ? brawlText.done : stopped,
          score: brawlText.score(Math.round(r.ms / 1000), r.best, r.falls),
          from: r.wave,
          fromName: t.result.brawl[r.wave] ?? '',
        })
      }
    />
  );
}

/** 흉내 싸움을 이기면 그대로 건배로 이어진다. from 3은 건배부터 */
const TOAST_AT = 3;
function TuskEve(p: { from: number; onEnd: (r: Omit<End, 'id' | 'fresh'>) => void }) {
  const [toast, setToast] = useState(p.from >= TOAST_AT);
  const lost = (from: number, head: string, score: string) =>
    p.onEnd({ won: false, head, score, from, fromName: t.result.tusk[from] ?? '' });
  if (!toast)
    return (
      <ScenePlayer
        key="tusk"
        scene={(s) => s.tuskMinigame}
        plan={{ from: p.from }}
        labels={withOnce(tuskText.labels, 'tusk')}
        title={tuskText.title}
        help={tuskText.help}
        fluid
        onFinish={(r) =>
          r.won
            ? setToast(true)
            : lost(r.act, r.guests ? t.result.stopped : tuskText.lost, tuskText.tip)
        }
      />
    );
  return (
    <ScenePlayer
      key="toast"
      scene={(s) => s.toastMinigame}
      plan={{}}
      labels={withOnce(toastText.labels, 'toast')}
      title={toastText.title}
      help={toastText.help}
      fluid
      onFinish={(r) => {
        const score = toastText.score(r.great, r.best, r.bills);
        if (!r.won) return lost(TOAST_AT, t.result.stopped, score);
        p.onEnd({ won: true, head: toastText.done, score, from: 0, fromName: '' });
      }}
    />
  );
}

/** 지금 달래가 하는 말 */
function dallaeSays(state: GameState, data: GameData): string {
  if (yardNow(state)) return t.ask.laundry;
  const next = nextEve(state, data);
  if (next)
    return next.when === 'tomorrow' && Object.keys(state.together.done).length
      ? t.tomorrow[next.eve.id]
      : t.ask[next.eve.id];
  if (isClose(state)) return pickSay(state, data, togetherData.neighbor, [], [])?.text ?? '';
  return state.clock.hour < togetherData.hour ? t.morning : t.calm;
}

export function EvePanel({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [play, setPlay] = useState<{ n: number; id: EveId; from: number; sign: number } | null>(
    null,
  );
  const [end, setEnd] = useState<End | null>(null);
  const [lantern, setLantern] = useState(false);
  // 여는 동안 시계가 가지 않으니 말은 상태가 바뀔 때만 다시 고른다
  const [line, setLine] = useState(() => dallaeSays(state, data));
  useEffect(() => setLine(dallaeSays(state, data)), [state.together, state.clock.hour]);

  const next = nextEve(state, data);
  const done = togetherData.eves.filter((e) => isEveDone(state, e.id));
  const { bundles } = state.fields;
  const carried = state.together.carried > 0;
  if (!next && !done.length && !carried) return null;
  const busy = !!state.jobs.active;
  const yard = yardNow(state);
  const wait = yard ? null : eveWait(state, data);
  const pup = state.pets.owned.find((p) => p.kind === 'pet.puppy' && p.form > 0);
  /** sign: 이미 고른 국 이름. 0이면 고르는 것부터 */
  const start = (id: EveId, from = 0, sign = state.together.sign) => {
    setEnd(null);
    setPlay({ n: (play?.n ?? 0) + 1, id, from, sign });
  };

  if (lantern)
    return (
      <ScenePlayer
        scene={(s) => s.lanternMinigame}
        plan={{ empty: bundles.length === 0 }}
        labels={withOnce(lanternWords(isClose(state)), 'lantern')}
        title={lanternText.title}
        help={lanternText.help}
        fluid
        onFinish={() => setLantern(false)}
      />
    );
  if (play && !end)
    return (
      <EveScene
        key={play.n}
        id={play.id}
        from={play.from}
        sign={play.sign}
        pup={pup ? pupOf(petOf(state, data, pup.no)!) : 'friend'}
        onEnd={(r) => {
          const fresh = r.won && !isEveDone(game.getState(), play.id);
          const events = fresh
            ? game.dispatch({
                type: 'together/done',
                id: play.id,
                ...(r.sign && { sign: r.sign }),
              })
            : [];
          if (rejected(events)) return setPlay(null);
          const pet = events.find((e) => e.type === 'pet/joined');
          setEnd({
            ...r,
            id: play.id,
            fresh,
            ...(pet?.type === 'pet/joined' && { joined: joinedText(data, pet) }),
          });
        }}
      />
    );

  const night = state.clock.hour >= togetherData.hour;
  const eat = () => {
    const events = game.dispatch({ type: 'together/soup' });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'together/fed');
    if (e?.type === 'together/fed') say(t.soupAte(e.healed));
  };
  return (
    <section class="eve" data-testid="eve-panel">
      <RoomArt
        room={{
          fire: isEveDone(state, 'fire'),
          apron: isEveDone(state, 'salt'),
          chairs: isEveDone(state, 'chair'),
          hole: isEveDone(state, 'brawl'),
          tusk: isEveDone(state, 'tusk'),
          bowl: state.together.grown > 0,
          shelf: isEveDone(state, 'leak'),
          map: bundles.length ? 'marked' : carried ? 'plain' : 'none',
          night,
          guests: !night ? 0 : (innMarks(state)?.guests ?? 0),
        }}
      />
      <div class="stack stack--tight">
        {line && (
          <p class="talk__say" data-testid="eve-say">
            {line}
          </p>
        )}
        {yard && (
          <button
            type="button"
            class="button button--primary button--go"
            onClick={() => start('laundry')}
            data-testid="eve-yard"
          >
            {t.emoji.laundry} {t.names.laundry} <small>{t.yard}</small>
          </button>
        )}
        {wait && (
          <p class="muted small center" data-testid="eve-wait">
            {t.wait[wait]}
          </p>
        )}
        {next && (
          <div class="stack stack--tight center" data-testid="eve-next" data-eve={next.eve.id}>
            {next.eve.needs && (
              <FavorNeeds state={state} data={data} favor={eveFavor(next.eve)} center />
            )}
            {next.eve.needs && next.have < next.eve.needs.qty && t.where[next.eve.id] && (
              <span class="muted small">{t.where[next.eve.id]}</span>
            )}
            <button
              type="button"
              class="button button--primary button--go"
              disabled={!next.ready || busy}
              onClick={() => start(next.eve.id)}
              data-testid="eve-go"
            >
              {t.emoji[next.eve.id]} {t.names[next.eve.id]}{' '}
              <small>
                {next.when === 'tomorrow'
                  ? t.later
                  : next.when === 'evening'
                    ? t.evening(togetherData.hour)
                    : busy
                      ? t.busy
                      : t.go}
              </small>
            </button>
          </div>
        )}
        {soupReady(state) && (
          <button type="button" class="button" onClick={eat} data-testid="eve-soup">
            🍲 {t.soup} <small>{t.soupNote}</small>
          </button>
        )}
        {hasBox(state) && <p class="muted small center">{t.box}</p>}
        {isEveDone(state, 'leak') && (
          <button
            type="button"
            class="button"
            onClick={() => setLine(t.shelfSay)}
            data-testid="eve-shelf"
          >
            🎀 {t.shelf}
          </button>
        )}
        {bundles.length > 0 && (
          <details data-testid="wall-map">
            <summary class="small">🎒 {bundleText.wall(bundles.length)}</summary>
            <BundleMaps state={state} data={data} />
          </details>
        )}
        {(done.length > 0 || carried) && (
          <details>
            <summary class="small">{t.again}</summary>
            <div class="button-row">
              {done.map(({ id }) => (
                <button
                  key={id}
                  type="button"
                  class="button"
                  disabled={busy}
                  onClick={() => start(id)}
                  data-testid={`eve-again-${id}`}
                >
                  {t.emoji[id]} {t.names[id]}
                </button>
              ))}
              {carried && (
                <button
                  type="button"
                  class="button"
                  disabled={busy}
                  onClick={() => setLantern(true)}
                  data-testid="eve-again-lantern"
                >
                  🏮 {bundleText.again}
                </button>
              )}
            </div>
          </details>
        )}
      </div>
      {end && (
        <EveEnd
          end={end}
          onAgain={(from) => start(end.id, from, from ? end.sign : undefined)}
          onClose={() => {
            setEnd(null);
            setPlay(null);
          }}
        />
      )}
    </section>
  );
}

const AFTER: Record<EveId, string> = {
  fire: fireText.after,
  salt: saltText.after,
  chair: chairText.after,
  brawl: brawlText.after,
  tusk: toastText.after,
  laundry: laundryText.after,
  sign: signText.after,
  leak: leakText.after,
};

function EveEnd(p: { end: End; onAgain: (from: number) => void; onClose(): void }) {
  const { end } = p;
  const back = !end.won && end.from > 0;
  return (
    <Dialog label={t.names[end.id]} testId="eve-end" onClose={p.onClose}>
      <h2 class="dialog__title center">
        {t.emoji[end.id]} {end.head}
      </h2>
      {end.fresh && (
        <p class="center">
          <strong>{AFTER[end.id]}</strong>
          <br />
          {t.result.next[end.id]}
          {end.joined && (
            <>
              <br />
              {end.joined}
            </>
          )}
        </p>
      )}
      <p class="small center">{end.score}</p>
      {!end.won && <p class="muted small center">{t.result.stay}</p>}
      <div class="button-row">
        {back && (
          <button
            type="button"
            class="button button--primary"
            onClick={() => p.onAgain(end.from)}
            data-testid="eve-retry"
          >
            {t.result.from(end.fromName)}
          </button>
        )}
        {!end.won && (
          <button
            type="button"
            class={back ? 'button' : 'button button--primary'}
            onClick={() => p.onAgain(0)}
            data-testid="eve-first"
          >
            {back ? t.result.first : t.result.again}
          </button>
        )}
        <button
          type="button"
          class={end.won ? 'button button--primary button--go' : 'button'}
          onClick={p.onClose}
          data-autofocus
          data-testid="eve-close"
        >
          {t.result.close}
        </button>
      </div>
    </Dialog>
  );
}
