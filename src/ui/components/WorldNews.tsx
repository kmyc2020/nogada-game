import type { Fate } from '../../core/calendar';
import { isUnlocked } from '../../core/progression';
import { nightNear } from '../../core/watchNight';
import { forecastFor, eventsOn, rumorsOn, sourceReliability, weatherOn } from '../../core/world';
import {
  dayInSeason,
  daysUntilNextSeason,
  moonOn,
  seasonIndex,
  seasonOf,
  skyOn,
} from '../../core/calendar';
import { bigNews, bigNow } from '../../core/bigWeather';
import { birthdayOn, isBirthday, nextFete } from '../../core/fete';
import { isNeighborMet } from '../../core/neighbors';
import { courtLeft, pickNow } from '../../core/court';
import { courtText } from '../courtText';
import { wayNews } from '../../core/ways';
import { wayText } from '../wayText';
import { feteText } from '../feteText';
import { happeningHere, isHappeningDone } from '../../core/happenings';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { text } from '../text.ko';
import { windowText } from '../windowText';
import { townText } from '../townText';

const t = townText.world;
const th = text.village.happening;
const percent = (x: number) => Math.round(x * 100);

/** 오늘 계절·다음 계절까지 남은 날과 계절 설명(M3-01) */
export function SeasonLine({ data, day }: { data: GameData; day: number }) {
  const season = seasonOf(data, day);
  const seasons = data.game.calendar.seasons;
  const next = seasons[(seasonIndex(data, day) + 1) % seasons.length]!;
  return (
    <p data-testid="season-today" data-season={season.id}>
      <strong>
        {t.seasonLabel}:{' '}
        {t.season(
          season.emoji,
          season.name,
          dayInSeason(data, day),
          next.name,
          daysUntilNextSeason(data, day),
        )}
      </strong>
      <br />
      <span class="muted">{season.desc}</span>
    </p>
  );
}

/** 오늘 날씨와 그 효과 설명 */
export function WeatherLine({ data, fate, day }: { data: GameData; fate: Fate; day: number }) {
  const w = weatherOn(data, fate, day);
  return (
    <p data-testid="weather-today" data-weather={w.id}>
      <strong>
        {t.weatherLabel}: {t.weather(w.emoji, w.name)}
      </strong>
      <br />
      <span class="muted">{w.note}</span>
    </p>
  );
}

/** 오늘 온 하늘의 날과 달(M8-07c). 아무 날도 아니면 그리지 않는다 */
export function SkyLine({ data, fate, day }: { data: GameData; fate: Fate; day: number }) {
  const moon = moonOn(data, day);
  const skies = skyOn(data, fate, day);
  if (!moon && skies.length === 0) return null;
  const tc = windowText.calendar;
  return (
    <p data-testid="sky-today" data-sky={skies.map((s) => s.id).join(' ')}>
      {moon && skies.length === 0 && (
        <strong>
          {moon === 'full' ? '🌕' : '🌑'} {tc.moonNight[moon]}
        </strong>
      )}
      {skies.map((s) => (
        <span key={s.id} class="sky-line">
          <strong>
            {s.emoji} {s.name}
          </strong>{' '}
          {s.news}
        </span>
      ))}
    </p>
  );
}

/** 달 없는 밤이 가까우면 알린다(M9-20c) */
export function NightLine({ data, state }: { data: GameData; state: GameState }) {
  const left = nightNear(data, state.clock.day);
  if (left === null || !isUnlocked(state, data, { grade: data.watch.grade })) return null;
  if (state.watch.won === state.clock.day) return null;
  return (
    <p data-testid="night-near" data-left={left}>
      🌑 <strong>{windowText.calendar.nightIn(left)}</strong>
    </p>
  );
}

/** 명절이 사흘 안이거나, 오늘이 만난 이웃의 생일이면 알린다(M9-40c) */
export function FeteLine({ data, state }: { data: GameData; state: GameState }) {
  const { day } = state.clock;
  const { fete, left } = nextFete(data, day);
  const friend = data.neighborById[birthdayOn(data, day) ?? ''];
  const cake = friend && isNeighborMet(state, data, friend) && isBirthday(state, data, friend.id);
  if (left > 3 && !cake) return null;
  return (
    <p data-testid="fete-near" data-left={left}>
      {left <= 3 && (
        <strong>
          {fete.emoji} {feteText.lineIn(fete.name, left)}
        </strong>
      )}
      {left <= 3 && cake && <br />}
      {cake && <strong>🎂 {feteText.cakeIn(friend.name)}</strong>}
    </p>
  );
}

/** 큰 날씨가 다가오거나, 왔거나, 숲에 무언가를 남겼으면 알린다(M9-50a) */
export function BigLine({ data, state }: { data: GameData; state: GameState }) {
  const news = bigNews(state, data);
  const big = news && bigNow(data, state.meta.seed, state.clock.day);
  if (!big) return null;
  return (
    <p data-testid="big-weather" data-big={big.def.id} data-phase={big.phase}>
      <strong>
        {big.def.emoji} {feteText.big[big.phase](big.def.name, big.left)}
      </strong>
      <br />
      <span class="muted">{news}</span>
    </p>
  );
}

/** 철이 막 바뀌어 새 길이 열렸으면 알린다(M9-50b) */
export function WayLine({ data, state }: { data: GameData; state: GameState }) {
  const way = wayNews(state, data);
  if (!way) return null;
  return (
    <p data-testid="way-near" data-way={way.id}>
      {way.emoji} <strong>{wayText.ways[way.id].news}</strong>
    </p>
  );
}

/** 원님 자리가 비었거나 마을이 하나를 물으면 알린다(M9-40h). news = 오늘 생긴 것만(날마다 다그치지 않는다) */
export function CourtLine(p: { data: GameData; state: GameState; news?: boolean }) {
  const { data, state } = p;
  if (state.player.regionId !== data.court.region) return null;
  const { clock, court } = state;
  const calls =
    courtLeft(state, data) === 0 && (!p.news || clock.day === court.day + data.court.every);
  const pick = pickNow(state, data) !== null && (!p.news || dayInSeason(data, clock.day) === 1);
  if (!calls && !pick) return null;
  return (
    <p data-testid="court-near">
      {calls && <strong>⚖️ {courtText.line.court}</strong>}
      {calls && pick && <br />}
      {pick && <strong>🏗️ {courtText.line.pick}</strong>}
    </p>
  );
}

/** 오늘의 일(M8-01). 없으면 아무것도 그리지 않는다 */
export function HappeningLine({ data, state }: { data: GameData; state: GameState }) {
  const def = happeningHere(state, data);
  if (!def) return null;
  return (
    <p data-testid="happening-today" data-happening={def.id}>
      <strong>
        {th.title}: {def.emoji} {def.name}
      </strong>{' '}
      {isHappeningDone(state, data) && <span class="badge">{th.finished}</span>}
      <br />
      <span class="muted">{def.news}</span>
    </p>
  );
}

/** 내일 예보(맞을 확률을 함께 보여 준다) */
export function ForecastLine({ data, fate, day }: { data: GameData; fate: Fate; day: number }) {
  const f = forecastFor(data, fate, day);
  return (
    <p class="muted" data-testid="weather-forecast" data-weather={f.id}>
      {t.forecastLabel}: {t.forecast(f.emoji, f.name, percent(data.world.weather.forecastAccuracy))}
    </p>
  );
}

/** 지금 일어난 사건과 들리는 소문 */
export function NewsList({ data, seed, day }: { data: GameData; seed: string; day: number }) {
  const events = eventsOn(data, seed, day);
  const rumors = rumorsOn(data, seed, day);
  const sourceName = (id: string) => data.world.rumors.sources.find((s) => s.id === id)?.name ?? id;
  return (
    <div class="stack" data-testid="world-news">
      <h3 class="section-title">{t.eventsTitle}</h3>
      {events.length === 0 ? (
        <p class="muted">{t.noEvents}</p>
      ) : (
        <ul class="news-list" data-testid="news-events">
          {events.map((ev) => (
            <li key={`${ev.def.id}-${ev.start}`} data-event={ev.def.id}>
              <strong>
                {ev.def.emoji} {ev.def.name}
              </strong>{' '}
              <span class="badge">{t.eventLeft(ev.start + ev.days - day)}</span>
              <br />
              {ev.def.news}
            </li>
          ))}
        </ul>
      )}
      <h3 class="section-title">{t.rumorsTitle}</h3>
      {rumors.length === 0 ? (
        <p class="muted">{t.noRumors}</p>
      ) : (
        <ul class="news-list" data-testid="news-rumors">
          {rumors.map((r) => (
            <li key={`${r.def.id}-${r.day}-${r.heard}`}>
              <span class="badge">{t.rumorWhen(r.day - day)}</span> {r.def.rumor}
              <br />
              <span class="muted">
                {t.rumorSource(
                  sourceName(r.sourceId),
                  percent(sourceReliability(data, r.sourceId)),
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
