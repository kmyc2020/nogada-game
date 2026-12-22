import { daysUntilMarketDay, dayInSeason, isMarketDay, seasonOf } from '../../core/calendar';
import { currentGrade } from '../../core/progression';
import { hoursLeftOf } from '../../core/time';
import { weatherOn } from '../../core/world';
import { shallowEqual, useGame } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';

/** 상단 상태줄: 날짜·계절·장날, 시각·남은 시간, 현금, 등급 */
export function StatusBar() {
  const v = useGame((s, data) => {
    const season = seasonOf(data, s.clock.day);
    return {
      day: s.clock.day,
      season: `${season.emoji} ${text.status.seasonDay(season.name, dayInSeason(data, s.clock.day))}`,
      marketDay: isMarketDay(data, s.clock.day),
      marketIn: daysUntilMarketDay(data, s.clock.day),
      weather: (() => {
        const w = weatherOn(data, s.meta.seed, s.clock.day);
        return `${w.emoji} ${w.name}`;
      })(),
      hour: s.clock.hour,
      left: hoursLeftOf(s, data),
      money: s.player.money,
      grade: currentGrade(s, data).name,
      // 처음 지역을 떠나 있을 때만 보인다
      away:
        s.player.regionId === data.game.start.regionId
          ? null
          : `${data.regionById[s.player.regionId]?.emoji ?? ''} ${data.regionById[s.player.regionId]?.name ?? ''}`,
    };
  }, shallowEqual);
  return (
    <header class="statusbar" aria-label={text.status.label}>
      <div class="statusbar__group">
        <strong data-testid="status-day">{text.status.day(v.day)}</strong>
        <span>{v.season}</span>
        {v.away && (
          <span class="badge" aria-label={text.status.region} data-testid="status-region">
            {v.away}
          </span>
        )}
        <span aria-label={text.status.weather} data-testid="status-weather">
          {v.weather}
        </span>
        {v.marketDay ? (
          <span class="badge badge--accent">{text.status.marketDay}</span>
        ) : (
          <span class="badge">{text.status.marketDayIn(v.marketIn)}</span>
        )}
      </div>
      <div class="statusbar__group">
        <span data-testid="status-clock">
          🕗 {text.status.clock(v.hour)} ·{' '}
          {v.left > 0 ? text.status.hoursLeft(v.left) : text.status.dayOver}
        </span>
      </div>
      <div class="statusbar__group statusbar__group--end">
        <span class="statusbar__money" data-testid="status-money" aria-label={text.status.money}>
          💰 {formatMoney(v.money)}
        </span>
        <span class="badge" aria-label={text.status.grade} data-testid="status-grade">
          🎖️ {v.grade}
        </span>
      </div>
    </header>
  );
}
