/** 마을 위에 떠 있는 것: 위쪽 상태줄, 아래쪽 단추와 '들어가기', 할 일 한 줄 */
import { dayInSeason, daysUntilMarketDay, isMarketDay, seasonOf } from '../../core/calendar';
import { currentGrade } from '../../core/progression';
import { hoursLeftOf } from '../../core/time';
import { todos } from '../../core/todo';
import { weatherOn } from '../../core/world';
import type { Place } from '../../data';
import { jsonEqual, shallowEqual, useGame, useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { open, type Panel } from '../router';
import { text } from '../text.ko';

const t = text.status;
const tv = text.village;

export function StatusBar() {
  const v = useGame((s, data) => {
    const season = seasonOf(data, s.clock.day);
    const w = weatherOn(data, s.meta.seed, s.clock.day);
    const { dayStartHour, dayEndHour } = data.game.calendar;
    return {
      day: s.clock.day,
      season: `${season.emoji} ${t.seasonDay(season.name, dayInSeason(data, s.clock.day))}`,
      market: isMarketDay(data, s.clock.day),
      marketIn: daysUntilMarketDay(data, s.clock.day),
      weather: w.emoji,
      weatherName: w.name,
      hour: s.clock.hour,
      left: hoursLeftOf(s, data),
      gone: (s.clock.hour - dayStartHour) / (dayEndHour - dayStartHour),
      money: s.player.money,
      grade: currentGrade(s, data).name,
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
        <span class="hud__chip hud__money" data-testid="status-money" aria-label={t.money}>
          💰 {formatMoney(v.money)}
        </span>
      </div>
      <div class="hud__row">
        <span class="hud__chip hud__clock" data-testid="status-clock">
          <span class="hud__sun" aria-hidden="true">
            <span style={{ left: `${Math.min(1, Math.max(0, v.gone)) * 100}%` }}>
              {v.left > 0 ? '☀️' : '🌙'}
            </span>
          </span>
          {t.clock(v.hour)} · {v.left > 0 ? t.hoursLeft(v.left) : t.dayOver}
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

const BUTTONS: readonly { panel: Panel; emoji: string }[] = [
  { panel: 'map', emoji: '🗺️' },
  { panel: 'bag', emoji: '🎒' },
  { panel: 'book', emoji: '📒' },
  { panel: 'menu', emoji: '⚙️' },
];

export function BottomBar(p: {
  near: Place | null;
  onEnter(id: string): void;
  onGo(id: string): void;
}) {
  const { data } = useGameContext();
  const hint = useGame((s) => {
    const places = data.mapByRegion[s.player.regionId]!.places;
    for (const todo of todos(s, data)) {
      const place = places.find((x) => x.window.type === todo.at);
      if (place)
        return { kind: todo.kind, label: tv.todo[todo.kind](todo.count), placeId: place.id };
    }
    return null;
  }, jsonEqual);
  const touch = matchMedia('(pointer: coarse)').matches;
  return (
    <div class="dock">
      <div class="dock__row">
        {p.near ? (
          <button
            type="button"
            class="button button--primary dock__enter"
            onClick={() => p.onEnter(p.near!.id)}
            data-testid="enter"
          >
            {p.near.emoji} {tv.enter(p.near.name)}
          </button>
        ) : (
          hint?.kind === 'first-job' && (
            <p class="dock__tip" data-testid="walk-tip">
              {touch ? tv.tipTouch : tv.tipPointer}
            </p>
          )
        )}
      </div>
      <div class="dock__row">
        {hint && hint.placeId !== p.near?.id && (
          <button
            type="button"
            class="dock__hint"
            onClick={() => p.onGo(hint.placeId)}
            data-testid="todo"
            data-kind={hint.kind}
          >
            👉 {hint.label}
          </button>
        )}
      </div>
      <nav class="dock__buttons" aria-label={tv.map.help}>
        {BUTTONS.map((b) => (
          <button
            key={b.panel}
            type="button"
            class="dock__button"
            onClick={() => open({ kind: 'panel', panel: b.panel })}
            data-testid={`open-${b.panel}`}
          >
            <span aria-hidden="true">{b.emoji}</span>
            {tv.buttons[b.panel as keyof typeof tv.buttons]}
          </button>
        ))}
      </nav>
    </div>
  );
}
