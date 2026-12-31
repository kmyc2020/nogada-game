/** 게임의 바탕 화면: 걸어 다니는 마을, 그 위의 상태줄·단추, 그리고 장소 창 */
import { heroWear } from '../../core/outfit';
import { setPlace, setSky } from '../../audio/cue';
import { hearEvents } from '../../audio/events';
import { seaNear } from '../../audio/nature';
import { wearsRobe } from '../../core/abyss';
import { setWear } from '../../gfx/figure';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { mapNow, mapOn } from '../../core/calendar';
import { happeningHere, happeningParts, hasRoomFor } from '../../core/happenings';
import { isNeighborMet } from '../../core/neighbors';
import type { NoteFound } from '../../core/events';
import type { DayReport } from '../../core/state';
import { applyUpdate } from '../../pwa/register';
import { jsonEqual, useGame, useGameContext } from '../../store/useGame';
import { createWorld, type UseTarget, type WorldHandle } from '../../world/scene';
import { worldView } from '../../world/view';
import { IntroDialog } from '../components/IntroDialog';
import { ChunkWait, preloadChunks, scenesChunk, windowsChunk } from '../chunks';
import { formatMoney } from '../format';
import { close, hashOf, open, useRoute } from '../router';
import { setActiveWorld, warpWorldTo } from '../testHooks';
import { text } from '../text.ko';
import { UiContext, type UiOverlays } from '../uiContext';
import { usePwa } from '../usePwa';
import { ActionPad, StatusBar, ToolBar } from './Hud';
import { JobsProvider, useJobs } from './jobs';
import { legendLines, raisedText } from './kit';

const tv = text.village;
const INSETS = { top: 138, bottom: 150 };
const TOAST_MS = 4500;

export function Village({ storageOk, firstRun }: { storageOk: boolean; firstRun: boolean }) {
  const [report, setReport] = useState<DayReport | null>(null);
  const [first, setFirst] = useState(firstRun);
  const [help, setHelp] = useState(false);
  const [ending, setEnding] = useState(false);
  const [debug] = useState(() => new URLSearchParams(location.search).get('debug') === '1');
  const windows = windowsChunk.use();
  useEffect(preloadChunks, []);
  const ready = windows !== null && windows !== 'failed' ? windows : null;
  const overlays = useMemo<UiOverlays>(
    () => ({
      openReport: setReport,
      openIntro: () => setHelp(true),
      openEnding: () => setEnding(true),
      openFirst: () => setFirst(true),
    }),
    [],
  );
  return (
    <UiContext.Provider value={overlays}>
      <JobsProvider covered={!!report} onReport={setReport}>
        <Stage storageOk={storageOk} covered={!!report || help || first || ending} />
      </JobsProvider>
      {report &&
        (ready ? (
          <ready.DayReportDialog report={report} onClose={() => setReport(null)} />
        ) : (
          <ChunkWait failed={windows === 'failed'} />
        ))}
      {ending && ready && (
        <ready.EndingShow
          onClose={() => {
            setEnding(false);
            close();
          }}
        />
      )}
      {help && <IntroDialog onClose={() => setHelp(false)} />}
      {first && <FirstDay onClose={() => setFirst(false)} />}
      {debug && ready && <ready.DebugPanel />}
    </UiContext.Provider>
  );
}

/** 새 게임의 첫 5분(M9-72). 끝나면 달래 주막 앞에 강아지와 함께 선다 */
function FirstDay({ onClose }: { onClose(): void }) {
  const { data } = useGameContext();
  const scenes = scenesChunk.use();
  if (scenes === null || scenes === 'failed')
    return (
      <div class="first-wait">
        <ChunkWait failed={scenes === 'failed'} />
      </div>
    );
  const end = () => {
    onClose();
    warpWorldTo('place.inn');
  };
  return (
    <scenes.FirstStart
      data={data}
      onEnd={end}
      onLoad={() => {
        end();
        open({ kind: 'panel', panel: 'menu' });
      }}
    />
  );
}

function Stage({ storageOk, covered }: { storageOk: boolean; covered: boolean }) {
  const { game, data } = useGameContext();
  setWear(useGame((s) => heroWear(s, data, wearsRobe(s)), jsonEqual));
  const jobs = useJobs();
  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;
  const windows = windowsChunk.use();
  const ready = windows !== null && windows !== 'failed' ? windows : null;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const route = useRoute();
  const view = useGame(worldView, jsonEqual);
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<WorldHandle | null>(null);
  const [target, setTarget] = useState<UseTarget | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [trading, setTrading] = useState(false);
  const [tale, setTale] = useState<'affair' | 'case' | 'folk' | null>(null);
  const [big, setBig] = useState(false);
  /** 쪽지 창: 펼쳐 보는 중 / 방금 파낸 것 */
  const [note, setNote] = useState<'read' | NoteFound | null>(null);
  const [reading, setReading] = useState(false);
  const [talking, setTalking] = useState<string | null>(null);
  const { updateReady } = usePwa();
  const [skipUpdate, setSkipUpdate] = useState(false);
  const map = mapOn(data, view, view.regionId, view.day, view.steps);
  const place =
    route.kind === 'at' ? (map.places.find((p) => p.id === route.placeId) ?? null) : null;
  const enter = (placeId: string) => open({ kind: 'at', placeId });

  useEffect(() => {
    const w = createWorld(host.current!, {
      data,
      view,
      outside: game.getState().fields.out !== null,
      insets: INSETS,
      onEnter: enter,
      onWalkOut(placeId) {
        // 장면은 한 번만 만들므로 지도는 그때그때 찾는다(마을을 옮겼을 수 있다)
        const { places } = mapNow(game.getState(), data);
        const gate = places.find((p) => p.id === placeId)!;
        // 못 나서는 까닭(무기 없음·아직 잠김)은 준비 창이 알려 준다
        if (jobsRef.current.walkOut(gate.window.site!).some((e) => e.type === 'action/rejected'))
          enter(placeId);
      },
      words: text.village,
      onTarget: setTarget,
      onHappening(part) {
        const events = game.dispatch({ type: 'happening/do', part });
        const no = events.find((e) => e.type === 'action/rejected');
        if (no?.type !== 'action/rejected') return;
        setToast(text.reject[no.reason]);
        w.retryHappening(part);
      },
      onTrade() {
        // 놀이판은 풀고 나서 못 받는 일이 없게 자리부터 본다
        const s = game.getState();
        if (happeningHere(s, data)?.play.kind === 'board' && !hasRoomFor(s, data, 0))
          setToast(text.reject['storage-full']);
        else setTrading(true);
      },
      onAffair: () => setTale('affair'),
      onCase: () => setTale('case'),
      onCall: () => setTale('folk'),
      onBig: () => setBig(true),
      onNote() {
        if (game.dispatch({ type: 'note/take' }).some((e) => e.type === 'note/taken'))
          setNote('read');
      },
      onDig(x, y) {
        for (const e of game.dispatch({ type: 'note/dig', x, y })) {
          if (e.type === 'note/found') setNote(e);
          if (e.type === 'note/dug') setToast(e.near ? tv.acts.dugNear : tv.acts.dug);
          if (e.type === 'action/rejected') setToast(text.reject[e.reason]);
        }
      },
      onNeighbor: setTalking,
      onSay: (who, list) => readyRef.current?.sayTo(game, data, who, list) ?? null,
      onOverhear: (a, b) => readyRef.current?.overhear(game, data, a, b) ?? null,
      onOuch: () => readyRef.current?.ouched(game),
    });
    world.current = w;
    setActiveWorld(w);
    return () => {
      setActiveWorld(null);
      w.destroy();
    };
  }, []);
  useEffect(() => world.current?.setView(view), [view]);

  // 자연 소리: 바다에 다가갈수록 파도가 커진다(M9-03)
  useEffect(() => {
    setSky({ weather: view.weatherId, hour: view.hour, season: view.seasonId });
    const listen = () => {
      const me = world.current?.position();
      if (me) setPlace({ ground: 'village', sea: seaNear(map.areas, me) });
    };
    listen();
    const id = setInterval(listen, 700);
    return () => clearInterval(id);
  }, [view.regionId, view.weatherId, view.hour, view.seasonId]);

  // 다른 마을의 장소이거나 없는 장소면 마을로 돌아온다. 지도로 바로 열었으면 그 앞으로 옮긴다
  useEffect(() => {
    if (route.kind !== 'at') return;
    if (!place) {
      // 이 뒷정리가 돌기 전에 다른 창을 열었으면 그 창은 그대로 둔다
      if (location.hash === hashOf(route)) close();
    } else if (world.current && world.current.position().near !== place.id)
      world.current.warp(place.id);
  }, [route.kind === 'at' ? route.placeId : null, view.regionId]);

  const paused =
    covered ||
    trading ||
    tale !== null ||
    big ||
    note !== null ||
    reading ||
    talking !== null ||
    jobs.busy ||
    route.kind !== 'world';
  // 처음에는 장면이 아직 없어 뒤에 한 번 더, 그 뒤로는 창이 보이는 그 순간에 멈춘다
  useEffect(() => world.current?.setPaused(paused), [paused]);
  useLayoutEffect(() => world.current?.setPaused(paused), [paused]);

  // 담 위에서 부르기 시작하면 한 번 알린다. 창이 열려 있으면 닫힌 뒤에
  const heard = useRef<string | null>(null);
  const stall = view.neighbors.some((n) => n.mark === '📣');
  const calling = view.call?.key ?? (stall ? `stall/${view.day}` : null);
  useEffect(() => {
    if (!calling || paused || heard.current === calling) return;
    heard.current = calling;
    setToast(stall ? tv.folk.drum : tv.folk.heard);
  }, [calling, paused]);

  // 다른 마을에 닿으면 알린다
  useEffect(
    () =>
      game.subscribe((_, events) => {
        hearEvents(events);
        for (const x of events)
          if (x.type === 'happening/done') {
            const def = data.happeningById[x.id]!;
            if (x.items.length === 0) {
              const n = game.getState().happening.done.length;
              setToast(tv.happening.part(def.emoji, n, happeningParts(def)));
              continue;
            }
            const got = x.items
              .map((i) => {
                const item = data.itemById[i.itemId]!;
                return `${item.emoji} ${item.name} ${i.qty}`;
              })
              .join(', ');
            setToast(tv.happening.done(def.emoji, got, x.reputation));
          }
        // 판 결과에는 따로 나오므로 그 밖의 일(의뢰·오늘의 일)로 올랐을 때만
        const up = events.find((x) => x.type === 'self/leveled');
        if (up?.type === 'self/leveled' && !events.some((x) => x.type === 'job/completed'))
          setToast(`⭐ ${tv.mirror.up(up.level, game.getState().self.auto)}`);
        const raised = events.find((x) => x.type === 'fame/raised');
        if (raised?.type === 'fame/raised' && !events.some((x) => x.type === 'job/completed'))
          setToast(raisedText(data, raised));
        const friend = events.find((x) => x.type === 'neighbor/closer' && x.hearts !== null);
        if (friend?.type === 'neighbor/closer') {
          const def = data.neighborById[friend.id]!;
          if (isNeighborMet(game.getState(), data, def))
            setToast(`💗 ${tv.neighbor.closer(def.name)}`);
        }
        // 이웃 이야기나 의뢰로 들은 실마리. 판과 거두기에서는 그 자리에서 알린다
        const told = events.some((x) => x.type === 'job/completed' || x.type === 'farm/harvested')
          ? []
          : legendLines(data, events, undefined);
        if (told.length > 0) setToast(told.join('\n'));
        const e = events.find((x) => x.type === 'travel/arrived');
        if (e?.type === 'travel/arrived')
          setToast(
            text.trade.arrived(
              data.regionById[e.to]?.name ?? e.to,
              e.hours,
              formatMoney(e.fare),
              e.units,
            ),
          );
      }),
    [game],
  );
  const notice = route.kind === 'world' ? jobs.notice : null;
  useEffect(() => {
    if (!notice) return;
    setToast(notice);
    jobs.clearNotice();
  }, [notice]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  return (
    <div class="village">
      <main
        class="world"
        ref={host}
        aria-label={text.village.label}
        data-testid="world"
        data-region={view.regionId}
      />
      <StatusBar />
      {!storageOk && (
        <p class="notice notice--warn village__warning" role="alert">
          {text.boot.storageWarning}
        </p>
      )}
      {toast && (
        <p class="toast" role="status" data-testid="toast">
          {toast}
        </p>
      )}
      {updateReady && !skipUpdate && !toast && (
        <div class="toast update-note" role="status" data-testid="update-note">
          <span>{text.village.app.updateReady}</span>
          <button
            type="button"
            class="button button--primary"
            onClick={() => {
              game.flush();
              applyUpdate();
            }}
            data-testid="update-apply"
          >
            {text.village.app.update}
          </button>
          <button type="button" class="button" onClick={() => setSkipUpdate(true)}>
            {text.village.app.later}
          </button>
        </div>
      )}
      <ToolBar
        near={target?.kind === 'place' ? target.id : null}
        onGo={(id) => world.current?.walkTo(id)}
      >
        {ready && <ready.PinNote onOpen={setReading} />}
        {ready && view.dig && <ready.NoteChip onOpen={() => setNote('read')} />}
      </ToolBar>
      <ActionPad
        place={
          target?.kind === 'place' ? (map.places.find((p) => p.id === target.id) ?? null) : null
        }
        talk={target?.kind === 'talk'}
        dig={target?.kind === 'dig'}
        verb={target?.kind === 'happening' ? target.verb : null}
        onAct={(a) => world.current?.act(a)}
      />
      {ready && !paused && !toast && <ready.NameWatch onNews={setToast} />}
      {trading && ready && <ready.TodayDialog onClose={() => setTrading(false)} />}
      {tale === 'affair' && ready && <ready.AffairWindow onClose={() => setTale(null)} />}
      {tale === 'case' && ready && <ready.CaseWindow onClose={() => setTale(null)} />}
      {tale === 'folk' && ready && <ready.FolkWindow onClose={() => setTale(null)} />}
      {big && ready && <ready.BigWindow onClose={() => setBig(false)} />}
      {note && ready && (
        <ready.NoteWindow found={note === 'read' ? null : note} onClose={() => setNote(null)} />
      )}
      {talking && ready && <ready.NeighborDialog id={talking} onClose={() => setTalking(null)} />}
      {route.kind !== 'world' && <div class="scrim" onClick={close} aria-hidden="true" />}
      {!ready && (place || route.kind === 'panel') && <ChunkWait failed={windows === 'failed'} />}
      {ready && place && <ready.PlaceWindow key={place.id} place={place} />}
      {ready && route.kind === 'panel' && (
        <ready.PanelWindow
          key={route.panel}
          panel={route.panel}
          position={() => world.current?.position() ?? null}
        />
      )}
    </div>
  );
}
