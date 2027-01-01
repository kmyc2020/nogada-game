/** 장소 창: 위에는 가게 그림과 주인의 말, 아래에는 그 장소에서 할 일 */
import type { FunctionComponent } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Place } from '../../data';
import { hasSeenGuide, markGuideSeen } from '../../store/settings';
import { LockedRival, RivalNotice } from '../windows/rival';
import { useGame, useGameContext } from '../../store/useGame';
import { outfitForJob } from '../../core/outfit';
import { petsOf } from '../../core/pets';
import { nextEve } from '../../core/together';
import { isPlaceLocked, placeUnlock } from '../../world/view';
import { close } from '../router';
import { text } from '../text.ko';
import { townText } from '../townText';
import { windowText } from '../windowText';
import { BankWindow } from '../windows/bank';
import { BoardWindow } from '../windows/board';
import { FairWindow } from '../windows/fair';
import { InnWindow } from '../windows/inn';
import { RingWindow } from '../windows/ring';
import { SpaWindow } from '../windows/spa';
import { RidgeWindow } from '../windows/ridge';
import { CaveWindow, RiverWindow } from '../windows/river';
import { SledWindow } from '../windows/sled';
import { RodWindow } from '../windows/rod';
import { FarmWindow } from '../windows/farm';
import { FieldWindow } from '../windows/field';
import { HallWindow } from '../windows/hall';
import { HomeWindow } from '../windows/home';
import {
  CarryWindow,
  DiveWindow,
  FishingWindow,
  MiningWindow,
  StallWindow,
  WorkshopWindow,
} from '../windows/jobs';
import { KitchenWindow } from '../windows/kitchen';
import { MarketWindow } from '../windows/market';
import { ShopWindow } from '../windows/shop';
import { SmithWindow } from '../windows/smith';
import { ToolsWindow } from '../windows/tools';
import { CartWindow } from '../windows/cart';
import { TravelWindow } from '../windows/travel';
import { WaystoneWindow } from '../windows/waystone';
import { WorkersWindow } from '../windows/workers';
import { ExamsWindow } from '../windows/exams';
import { MuseumWindow } from '../windows/museum';
import { WatchWindow } from '../windows/watch';
import { WorksWindow } from '../windows/works';
import { YardWindow } from '../windows/yard';
import { Banner } from './Banner';
import { useEscape } from './escape';
import { useJobs } from './jobs';
import { conditionText, SayContext, type Say, type SayApi, type WindowProps } from './kit';

const tv = text.village;

const WINDOWS: Record<Place['window']['type'], FunctionComponent<WindowProps>> = {
  home: HomeWindow,
  kitchen: KitchenWindow,
  hall: HallWindow,
  tools: ToolsWindow,
  bank: BankWindow,
  workshop: WorkshopWindow,
  workers: WorkersWindow,
  travel: TravelWindow,
  market: MarketWindow,
  stall: StallWindow,
  board: BoardWindow,
  shop: ShopWindow,
  carry: CarryWindow,
  farm: FarmWindow,
  mining: MiningWindow,
  dive: DiveWindow,
  smith: SmithWindow,
  field: FieldWindow,
  yard: YardWindow,
  works: WorksWindow,
  fishing: FishingWindow,
  waystone: WaystoneWindow,
  fair: FairWindow,
  inn: InnWindow,
  spa: SpaWindow,
  river: RiverWindow,
  icecave: CaveWindow,
  ridge: RidgeWindow,
  sled: SledWindow,
  rod: RodWindow,
  ring: RingWindow,
  watch: WatchWindow,
  exams: ExamsWindow,
  museum: MuseumWindow,
  cart: CartWindow,
};

const NO_PETS: string[] = [];

/** 들어서면 일옷으로 갈아입는 일터(M9-20b) */
const JOB_AT: Partial<Record<Place['window']['type'], string>> = {
  fishing: 'job.fishing',
  carry: 'job.carry',
  farm: 'job.farmcare',
  mining: 'job.mining',
  stall: 'job.haggle',
  workshop: 'job.workshop',
};

export function PlaceWindow({ place }: { place: Place }) {
  const { game, data, store } = useGameContext();
  const state = useGame((s) => s);
  const jobs = useJobs();
  const panel = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState<Say | null>(null);
  // 숲으로 난 문은 창이 스스로 무엇이 모자란지 보여 준다
  const locked = place.window.type !== 'field' && isPlaceLocked(state, data, place);
  const unlock = placeUnlock(data, place);
  useEscape(close);
  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const job = JOB_AT[place.window.type];
    const outfit = job && !locked ? outfitForJob(game.getState(), data, job) : null;
    if (outfit) {
      game.dispatch({ type: 'outfit/wear', setId: outfit.id });
      setSaid({ message: townText.wear.changed(outfit.name) });
    }
    return jobs.clearNotice;
  }, []);
  const api = useMemo<SayApi>(() => {
    const say = (s: Say | string) => setSaid(typeof s === 'string' ? { message: s } : s);
    return {
      say,
      rejected(events) {
        const r = events.find((e) => e.type === 'action/rejected');
        if (r?.type === 'action/rejected') say(text.reject[r.reason]);
        return !!r;
      },
    };
  }, []);
  // 처음 들어온 곳이면 무엇을 하는 곳인지 한 줄로 알려 준다
  const [firstTip] = useState(() => {
    const tip = windowText.firstVisit[place.window.type];
    const key = `place:${place.window.type}`;
    if (!tip || locked || hasSeenGuide(store, key)) return null;
    // 달래의 저녁 일이 기다리면 그것부터. 씨름판 안내는 다음에
    if (place.window.type === 'inn' && nextEve(state, data)) return null;
    markGuideSeen(store, key);
    return tip;
  });
  const lines = place.keeper?.lines ?? [];
  const pets = place.window.type === 'yard' ? petsOf(state, data).map((p) => p.def.emoji) : NO_PETS;
  const petKey = pets.join(' ');
  // 친구가 있는 동료 마당은 말풍선이 동물을 가리지 않게 비워 둔다
  const greeting =
    pets !== NO_PETS
      ? pets.length > 0
        ? null
        : windowText.yard.empty
      : lines[(state.clock.day + place.id.length) % Math.max(1, lines.length)];
  const now: Say | null = jobs.notice
    ? { message: jobs.notice }
    : (said ?? (greeting ? { message: greeting } : null));
  const Body = WINDOWS[place.window.type];
  return (
    <div
      class="window"
      role="dialog"
      aria-label={place.name}
      tabIndex={-1}
      ref={panel}
      data-testid={`place-${place.window.type}`}
      data-place={place.id}
    >
      <header class="banner">
        <Banner
          place={place}
          night={state.clock.hour >= 18}
          pets={petKey}
          shown={
            place.window.type === 'home'
              ? state.shelf.map((x) => data.itemById[x.itemId]!.emoji).join(' ')
              : ''
          }
        />
        <h2 class="banner__sign">
          {place.emoji} {place.name}
        </h2>
        <button type="button" class="banner__close" onClick={close} data-testid="place-close">
          ✕ <span class="visually-hidden">{tv.close}</span>
        </button>
        {now && (
          <div
            class={`banner__say${place.keeper ? '' : ' banner__say--me'}${now.celebrate ? ' is-happy' : ''}`}
            role="status"
            data-testid="say"
            key={now.message}
          >
            {now.celebrate ? <strong>🎉 {now.message}</strong> : now.message}
          </div>
        )}
      </header>
      <div class="window__body stack">
        {now?.lines && now.lines.length > 0 && (
          <ul class="notice notice--celebrate unlocks" data-testid="unlock-list">
            {now.lines.map((line) => (
              <li key={line}>🎁 {line}</li>
            ))}
          </ul>
        )}
        {firstTip && (
          <p class="notice first-tip" data-testid="first-tip">
            💡 {firstTip}
          </p>
        )}
        {!locked && <RivalNotice door={place.id} />}
        <SayContext.Provider value={api}>
          {locked && unlock ? (
            <div class="locked" data-testid="place-locked">
              <span class="locked__icon" aria-hidden="true">
                🔒
              </span>
              <strong>{tv.locked}</strong>
              <span>{conditionText(data, unlock)}</span>
              <LockedRival place={place.id} />
            </div>
          ) : (
            <Body state={state} data={data} place={place} />
          )}
        </SayContext.Provider>
      </div>
    </div>
  );
}
