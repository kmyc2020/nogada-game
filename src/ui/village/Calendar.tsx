/** 장부의 달력(M8-07c, LOOP §2.2): 이번 철 스무 날, 남은 날씨 카드, 다가오는 하늘의 날 */
import { useState } from 'preact/hooks';
import {
  dayInSeason,
  isMarketDay,
  isSkyKnown,
  moonOn,
  nextSkyDay,
  seasonOf,
  skyOn,
} from '../../core/calendar';
import { isFairDay } from '../../core/fair';
import { isAuctionDay, warDay } from '../../core/feud';
import { bigNow } from '../../core/bigWeather';
import { birthdayOn, feteOn, nextFete } from '../../core/fete';
import { isNeighborMet } from '../../core/neighbors';
import { ripeDay } from '../../core/farm';
import { isUnlocked } from '../../core/progression';
import type { GameState } from '../../core/state';
import { forecastFor, isRainbowDay, weatherLeft, weatherOn } from '../../core/world';
import type { GameData } from '../../data';
import { SeasonLine } from '../components/WorldNews';
import { feteText } from '../feteText';
import { text } from '../text.ko';
import { windowText } from '../windowText';
import { Chip } from './kit';

const t = windowText.calendar;

/** 그날 달력에 적을 것. 앞날의 날씨는 내일 예보까지만 안다 */
function dayNotes(state: GameState, data: GameData, day: number) {
  const { meta } = state;
  const today = state.clock.day;
  const weather =
    day <= today
      ? weatherOn(data, meta, day)
      : day === today + 1
        ? forecastFor(data, meta, today)
        : null;
  const moon = moonOn(data, day);
  const ripe =
    day >= today ? state.farm.plantings.filter((p) => ripeDay(data, p) === day).length : 0;
  const fete = feteOn(data, day);
  // 소문이 돌기 전에는 알 수 없다
  const big = bigNow(data, state.meta.seed, today);
  const friend = data.neighborById[birthdayOn(data, day) ?? ''];
  const due = state.quests.active.filter((q) => q.dueDay === day).length;
  return {
    weather,
    guess: day > today,
    skies: skyOn(data, meta, day).filter(
      (s) => day <= today || meta.called?.day === day || isSkyKnown(data, s, today),
    ),
    marks: [
      ...(fete ? [{ emoji: fete.emoji, label: fete.name }] : []),
      ...(big?.start === day ? [{ emoji: big.def.emoji, label: big.def.name }] : []),
      ...(friend && isNeighborMet(state, data, friend)
        ? [{ emoji: '🎂', label: feteText.birthday(friend.name) }]
        : []),
      ...(isMarketDay(data, day) ? [{ emoji: '🎪', label: text.status.marketDay }] : []),
      ...(isFairDay(data, day) ? [{ emoji: '🎏', label: t.fair }] : []),
      ...(warDay(data, day) >= 0 ? [{ emoji: '🪭', label: t.feud }] : []),
      ...(isAuctionDay(data, day) ? [{ emoji: '🔨', label: t.auction }] : []),
      ...(moon ? [{ emoji: moon === 'full' ? '🌕' : '🌑', label: t.moon[moon] }] : []),
      ...(moon === 'new' && isUnlocked(state, data, { grade: data.watch.grade })
        ? [{ emoji: '🐾', label: t.night }]
        : []),
      ...(day <= today + 1 && isRainbowDay(data, meta, day)
        ? [{ emoji: '🌈', label: t.rainbow }]
        : []),
      ...(ripe > 0 ? [{ emoji: '🧺', label: t.ripe(ripe) }] : []),
      ...(due > 0 ? [{ emoji: '⌛', label: t.due(due) }] : []),
    ],
  };
}

export function Calendar({ state, data }: { state: GameState; data: GameData }) {
  const today = state.clock.day;
  const [picked, setPicked] = useState(today);
  const start = today - dayInSeason(data, today) + 1;
  const days = Array.from({ length: data.game.calendar.seasonLength }, (_, i) => start + i);
  const note = dayNotes(state, data, picked);
  const left = weatherLeft(data, state.meta.seed, today);
  const coming = data.world.sky.kinds
    .filter((s) => isSkyKnown(data, s, today))
    .map((sky) => ({ sky, day: nextSkyDay(sky, today) }))
    .sort((a, b) => a.day - b.day);
  const next = nextFete(data, today);
  const hidden = data.world.sky.kinds.length - coming.length;
  return (
    <>
      <section class="stack stack--tight">
        <SeasonLine data={data} day={today} />
        <div class="calendar" data-testid="calendar">
          {days.map((day) => {
            const n = dayNotes(state, data, day);
            const labels = [
              n.weather && (n.guess ? t.guess(n.weather.name) : n.weather.name),
              ...n.skies.map((s) => s.name),
              ...n.marks.map((m) => m.label),
            ].filter(Boolean);
            return (
              <button
                key={day}
                type="button"
                class={[
                  'calendar__day',
                  day < today && 'is-past',
                  day === today && 'is-today',
                  day === picked && 'is-on',
                  n.skies.length > 0 && 'is-sky',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-pressed={day === picked}
                aria-label={[text.status.day(day), ...labels].join(', ')}
                onClick={() => setPicked(day)}
                data-testid={`calendar-${day}`}
              >
                <span class="calendar__no">{day}</span>
                <span class="calendar__sky" aria-hidden="true">
                  {n.skies.length > 0 ? n.skies.map((s) => s.emoji).join('') : n.weather?.emoji}
                  {n.guess && n.weather && n.skies.length === 0 && <small>?</small>}
                </span>
                <span class="calendar__marks" aria-hidden="true">
                  {n.marks.map((m) => m.emoji).join('')}
                </span>
              </button>
            );
          })}
        </div>
        <div class="calendar__note" data-testid="calendar-note">
          <strong>{text.status.day(picked)}</strong>
          <span>
            {[
              n(note.weather && `${note.weather.emoji} ${note.weather.name}`, note.guess),
              ...note.marks.map((m) => `${m.emoji} ${m.label}`),
            ]
              .filter(Boolean)
              .join(' · ') || t.nothing}
          </span>
          {note.weather && !note.guess && <span class="muted">{note.weather.note}</span>}
          {note.skies.map((s) => (
            <span key={s.id}>
              {s.emoji} <strong>{s.name}</strong> {s.news}
            </span>
          ))}
        </div>
      </section>
      <section class="stack stack--tight" data-testid="calendar-fete">
        <h3 class="section-title">🏮 {feteText.tab}</h3>
        <p class="calendar__coming">
          <span>{next.fete.emoji}</span>
          <span>
            <strong>{next.fete.name}</strong> <span class="muted">{feteText.rest}</span>
          </span>
          <span class="badge">
            {next.left === 0 ? text.status.day(today) : t.inDays(next.left, today + next.left)}
          </span>
        </p>
      </section>
      <section class="stack stack--tight" data-testid="calendar-cards">
        <h3 class="section-title">🃏 {t.cards(seasonOf(data, today).name)}</h3>
        {left.length === 0 ? (
          <p class="muted">{t.noCards}</p>
        ) : (
          <div class="chips">
            {left.map(({ weather, count }) => (
              <Chip key={weather.id}>
                {weather.emoji} {weather.name} {count}
              </Chip>
            ))}
          </div>
        )}
        <p class="muted">{t.cardsHelp}</p>
      </section>
      <section class="stack stack--tight" data-testid="calendar-sky">
        <h3 class="section-title">🌠 {t.sky}</h3>
        {coming.map(({ sky, day }) => (
          <p key={sky.id} class="calendar__coming" data-sky={sky.id}>
            <span>{sky.emoji}</span>
            <span>
              <strong>{sky.name}</strong> <span class="muted">{sky.news}</span>
            </span>
            <span class="badge">{t.inDays(day - today, day)}</span>
          </p>
        ))}
        {hidden > 0 && <p class="muted">{t.hidden(hidden)}</p>}
      </section>
    </>
  );

  function n(name: string | null, guess: boolean) {
    return name && (guess ? t.guess(name) : name);
  }
}
