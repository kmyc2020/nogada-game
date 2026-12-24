/** 수첩의 실마리(M8-07f, LOOP §2): 전설마다 들은 말이 모이고, 넷을 다 모으면 조건이 그대로 적힌다 */
import {
  cluesOf,
  isLegendKnown,
  isLegendTime,
  legendChance,
  legendGrade,
  legendsToday,
  rodNeeded,
} from '../../core/legends';
import { isFound } from '../../core/collection';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { text } from '../text.ko';
import { GradeTag, gradeLook, Help } from './kit';

const t = text.village.legend;

export function CluesView({ state, data }: { state: GameState; data: GameData }) {
  const { legends } = data.legends;
  const heard = legends.filter((l) => cluesOf(state, l.id).length > 0);
  const today = legendsToday(state, data);
  return (
    <div class="stack" data-testid="clues">
      {heard.length === 0 && <p class="empty">{t.none}</p>}
      {heard.map((def) => {
        const clues = cluesOf(state, def.id);
        const known = isLegendKnown(state, def);
        const found = isFound(state, def.item);
        const item = data.itemById[def.item]!;
        const look = gradeLook(data, legendGrade(data, def));
        const missed = state.legends.misses[def.id] ?? 0;
        const now = today.includes(def);
        const rod = known ? rodNeeded(state, data, def) : null;
        const day = isLegendTime(state, data, def, state.clock.day);
        return (
          <article
            key={def.id}
            class={`clue-card${known ? ' is-known' : ''}`}
            style={{ '--grade': look.color }}
            data-testid={`clues-${def.id}`}
            data-clues={clues.length}
          >
            <header class="clue-card__head">
              <span class={`clue-card__emoji${found ? '' : ' is-shadow'}`} aria-hidden="true">
                {item.emoji}
              </span>
              <strong>{known || found ? item.name : t.unknown}</strong>
              <GradeTag grade={look} />
            </header>
            <ol class="clue-card__lines">
              {def.clues.map((line, i) => {
                const has = clues.includes(i);
                return (
                  <li key={i} class={has ? '' : 'is-blank'}>
                    <span class="chip">{t.kinds[i]}</span>
                    <span>
                      {has ? line : t.blank}
                      {known && i > 0 && (
                        <strong data-testid={`exact-${i}`}>✅ {def.exact[i - 1]}</strong>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
            {rod && (
              <p class="notice" data-testid="legend-rod">
                {rod.emoji} {t.rod(rod.name)}
              </p>
            )}
            {known && (
              <p class={now ? 'notice notice--good' : 'muted'} data-testid="legend-when">
                {now ? `⭐ ${t.now}` : day ? t.prepare : t.wait}{' '}
                {t.chance(Math.round(legendChance(state, data, def) * 100), missed)}
              </p>
            )}
          </article>
        );
      })}
      {heard.length < legends.length && (
        <p class="muted center" data-testid="clues-left">
          ❔ {t.left(legends.length - heard.length)}
        </p>
      )}
      <Help>
        <p>{t.help}</p>
      </Help>
    </div>
  );
}
