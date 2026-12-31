/** 마을 위에 떠 있는 것: 위쪽 상태줄과 할 일·지도·가방 단추, 오른쪽 아래 행동 단추 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import {
  dayInSeason,
  daysUntilMarketDay,
  isMarketDay,
  mapNow,
  seasonOf,
  skyOn,
} from '../../core/calendar';
import { levelProgress, pointsLeft } from '../../core/growth';
import { currentGrade } from '../../core/progression';
import { dayEndOf, hoursLeftOf } from '../../core/time';
import type { TodoKind } from '../../core/todo';
import { CASE_GOAL, FOLK_GOAL } from '../../world/happening';
import { neighborToVisit, nextTodo, todaysGoal } from '../../world/view';
import { weatherOn } from '../../core/world';
import type { Place } from '../../data';
import { gait } from '../../gfx/gait';
import { jsonEqual, shallowEqual, useGame, useGameContext } from '../../store/useGame';
import { neighborGoal, type Act } from '../../world/scene';
import type { HappeningVerb } from '../../world/happening';
import { formatMoney, withJosa } from '../format';
import { open, type Panel } from '../router';
import { text } from '../text.ko';

const t = text.status;
const tv = text.village;

export function StatusBar() {
  const v = useGame((s, data) => {
    const season = seasonOf(data, s.clock.day);
    const w = weatherOn(data, s.meta, s.clock.day);
    const skies = skyOn(data, s.meta, s.clock.day);
    const { dayStartHour } = data.game.calendar;
    return {
      day: s.clock.day,
      season: `${season.emoji} ${t.seasonDay(season.name, dayInSeason(data, s.clock.day))}`,
      market: isMarketDay(data, s.clock.day),
      marketIn: daysUntilMarketDay(data, s.clock.day),
      weather: w.emoji + skies.map((k) => k.emoji).join(''),
      weatherName: [w.name, ...skies.map((k) => k.name)].join(', '),
      hour: s.clock.hour,
      minute: s.clock.minute,
      left: hoursLeftOf(s, data),
      gone: (s.clock.hour - dayStartHour) / (dayEndOf(s, data) - dayStartHour),
      money: s.player.money,
      grade: currentGrade(s, data).name,
      level: levelProgress(s, data).level,
      points: pointsLeft(s, data),
      region: `${data.regionById[s.player.regionId]?.emoji ?? ''} ${data.regionById[s.player.regionId]?.name ?? ''}`,
    };
  }, shallowEqual);
  return (
    <header class="hud" aria-label={t.label}>
      <div class="hud__row">
        <span class="hud__chip">
          <strong data-testid="status-day">{t.day(v.day)}</strong>
          <span class="hud__wide">{v.season}</span>
          <span
            data-testid="status-weather"
            role="img"
            aria-label={`${t.weather} ${v.weatherName}`}
            title={v.weatherName}
          >
            {v.weather}
          </span>
          <span class={v.market ? 'hud__market' : 'hud__soft'}>
            {v.market ? `🎪 ${t.marketDay}` : t.marketDayIn(v.marketIn)}
          </span>
        </span>
        <span
          class="hud__chip hud__level"
          data-testid="status-level"
          aria-label={text.village.mirror.chipLabel(v.level, v.points)}
        >
          {text.village.mirror.chip(v.level)}
          {v.points > 0 && <span class="hud__points">✨{v.points}</span>}
        </span>
        <span class="hud__chip hud__money" data-testid="status-money" aria-label={t.money}>
          💰 {formatMoney(v.money < BIG ? v.money : v.money - (v.money % 10_000))}
        </span>
      </div>
      <div class="hud__row">
        <span class="hud__chip hud__clock" data-testid="status-clock">
          <span class="hud__sun" aria-hidden="true">
            <span style={{ left: `${Math.min(1, Math.max(0, v.gone)) * 100}%` }}>
              {v.left > 0 ? '☀️' : '🌙'}
            </span>
          </span>
          {t.clock(v.hour, v.minute)} · {v.left > 0 ? t.hoursLeft(v.left) : t.dayOver}
        </span>
        <span class="hud__chip hud__wide" data-testid="status-region" aria-label={t.region}>
          {v.region}
        </span>
        <span class="hud__chip" data-testid="status-grade" aria-label={t.grade}>
          🎖️ {v.grade}
        </span>
      </div>
    </header>
  );
}

/** 이만큼 넘으면 상태줄에서는 만 냥 아래를 뗀다(좁은 폰). 정확한 돈은 은행과 장부에 있다 */
const BIG = 10_000_000;

const BUTTONS: readonly { panel: Panel; emoji: string }[] = [
  { panel: 'map', emoji: '🗺️' },
  { panel: 'bag', emoji: '🎒' },
  { panel: 'book', emoji: '📒' },
  { panel: 'menu', emoji: '⚙️' },
];

/** 오늘의 일보다 먼저 알릴 일 */
const URGENT = new Set<TodoKind>([
  'ending',
  'legend',
  'spoil',
  'quest-ready',
  'promote',
  'ripe',
  'quest-due',
  'loan-due',
  'night-boat',
  'day-over',
]);

const isTouch = () => matchMedia('(pointer: coarse)').matches;

/** 상태줄 아래 한 줄: 지금 하면 좋은 일과 지도·가방·장부·설정 */
export function ToolBar(p: {
  near: string | null;
  onGo(id: string): void;
  /** 꽂아 둔 것(M9-02). 뒤에 받는 묶음에서 온다 */
  children?: ComponentChildren;
}) {
  const { data } = useGameContext();
  const hint = useGame((s) => {
    const { places } = mapNow(s, data);
    const placeName = (id: string) => places.find((p) => p.id === id)?.name ?? '';
    const next = nextTodo(s, data);
    const today = todaysGoal(s, data);
    // 급한 일이 없으면 오늘의 일을 권한다
    const calm = !(next && URGENT.has(next.todo.kind));
    const who = neighborToVisit(s, data);
    // 사건은 풀 때까지 기다리니 기다리는 이웃이 먼저다
    // 밤에 부르는 사람은 하루가 끝났다는 말보다 먼저다
    const called =
      (today?.placeId === FOLK_GOAL || today?.emoji === '📣') && next?.todo.kind === 'day-over';
    if (today && (called || (calm && !(who && today.placeId === CASE_GOAL))))
      return {
        kind: 'happening',
        label: `${today.emoji} ${today.name}`,
        placeId: today.placeId,
      };
    if (who && calm)
      return {
        kind: 'neighbor',
        label: `${who.mark} ${(who.mark === '❗' ? tv.neighbor.give : tv.neighbor.call)(who.name)}`,
        placeId: neighborGoal(who.id),
      };
    if (!next) return null;
    const { kind, count, item } = next.todo;
    const name = item ? withJosa(data.itemById[item]!.name, '을', '를') : placeName(next.placeId);
    return { kind, label: tv.todo[kind](count, name), placeId: next.placeId };
  }, jsonEqual);
  // 첫 5분을 마치고 마을에 선 참이다. 아직 한 판도 안 했다
  const firstDay = useGame(
    (s) =>
      hint?.kind === 'first-favor' && !Object.keys(s.stats).some((k) => k.startsWith('rounds.')),
  );
  return (
    <div class="tools">
      <div class="tools__row">
        <div class="tools__left">
          {hint && hint.placeId !== p.near && (
            <button
              type="button"
              class="tools__hint"
              onClick={() => p.onGo(hint.placeId)}
              data-testid="todo"
              data-kind={hint.kind}
            >
              👉 {hint.label}
            </button>
          )}
        </div>
        <nav class="tools__buttons" aria-label={tv.map.help}>
          {BUTTONS.map((b) => (
            <button
              key={b.panel}
              type="button"
              class="tools__button"
              onClick={() => open({ kind: 'panel', panel: b.panel })}
              data-testid={`open-${b.panel}`}
            >
              <span aria-hidden="true">{b.emoji}</span>
              {tv.buttons[b.panel as keyof typeof tv.buttons]}
            </button>
          ))}
        </nav>
      </div>
      {p.children}
      {(hint?.kind === 'first-job' || firstDay) && !p.near && (
        <p class="tools__tip" data-testid="walk-tip">
          {isTouch() ? tv.tipTouch : tv.tipPointer}
        </p>
      )}
    </div>
  );
}

/**
 * 오른쪽 아래 행동 단추. 자리는 전투 화면과 같다.
 * 스틱을 잡은 채 두 번째 손가락으로 누르면 click이 오지 않으므로 pointer 이벤트로 받는다.
 */
export function ActionPad(p: {
  place: Place | null;
  talk: boolean;
  dig: boolean;
  verb: HappeningVerb | null;
  onAct(act: Act): void;
}) {
  const keys = !isTouch();
  // 필드에서 바꾸고 돌아올 수 있으니 켜졌는지는 늘 gait에서 읽는다
  const [, redraw] = useState({});
  const press = (act: Act | 'run') => {
    if (act !== 'run') return p.onAct(act);
    gait.on = !gait.on;
    redraw({});
  };
  const button = (
    act: Act | 'run',
    label: string,
    key: string,
    more: Record<string, unknown> = {},
  ) => (
    <button
      type="button"
      class={`act act--${act}`}
      onPointerDown={(e) => {
        if (e.button === 0) press(act);
      }}
      // 마우스로 눌러도 초점을 가져가지 않아야 Space가 계속 '공격'으로 간다
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail === 0) press(act);
      }}
      onContextMenu={(e) => e.preventDefault()}
      data-testid={`act-${act}`}
      {...more}
    >
      {label}
      {keys && <kbd>{key}</kbd>}
    </button>
  );
  const ready = p.place !== null || p.talk || p.dig || p.verb !== null;
  const use = p.place
    ? tv.acts.enter
    : p.verb
      ? tv.acts.verbs[p.verb]
      : p.talk
        ? tv.acts.talk
        : p.dig
          ? tv.acts.dig
          : tv.acts.use;
  return (
    <div class="acts" role="group" aria-label={tv.acts.label}>
      {/* 스틱 바로 위. 한 번 눌러 켜고 다시 눌러 끈다 */}
      {button('run', tv.acts.run, 'Shift 꾹', { 'aria-pressed': gait.on })}
      {button('attack', tv.acts.attack, 'Space')}
      {button('dash', tv.acts.dash, 'Shift 톡')}
      {button('throw', tv.acts.throw, 'Q')}
      {/* 창이 열린 뒤 같은 손가락의 click이 창에 떨어지지 않게, 뗄 때 연다 */}
      {button('use', use, 'E', {
        'data-ready': ready,
        'data-testid': p.place ? 'enter' : 'act-use',
        ...(p.place && { 'aria-label': tv.enter(p.place.name) }),
        onPointerDown: undefined,
        onPointerUp: (e: PointerEvent) => {
          if (!e.isPrimary) p.onAct('use');
        },
        onClick: () => p.onAct('use'),
      })}
    </div>
  );
}
