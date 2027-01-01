/** 숲길의 차례(M8-08b): 마을에서 옆 마을까지. 안 가 본 곳은 가려지고, 불이 켜진 문이 함께 보인다 */
import { doorFoeId, doorOpensOn, roadOf } from '../../core/field';
import { isSealed } from '../../core/hunts';
import { isUnlocked } from '../../core/progression';
import { wandererNow } from '../../core/wanderers';
import { useGame, useGameContext } from '../../store/useGame';
import { bladeText } from '../fairText';
import { fieldText } from '../fieldText';

const t = fieldText;

export function FieldRoad(props: { fieldId: string; here?: string }) {
  const { data } = useGameContext();
  const state = useGame((s) => s);
  const master = wandererNow(state, data);
  return (
    <>
      <ol class="field-road">
        {roadOf(data, props.fieldId).map(({ id, side }) => {
          const field = data.fieldById[id];
          const region = data.regionById[id];
          const known = field
            ? !!state.fields.days[id]
            : isUnlocked(state, data, region!.unlock) || id === state.player.regionId;
          const spot = field ?? region!;
          return (
            <li
              key={id}
              class={`${id === props.here ? 'is-here' : ''}${side ? ' is-side' : ''}`}
              aria-current={id === props.here ? 'location' : undefined}
              data-road={id}
            >
              <span aria-hidden="true">{known || region ? spot.emoji : '❔'}</span>
              {known || region ? spot.name : t.unknown}
              {master?.field === id && ' 🗡️'}
              {state.fields.bundles.some((b) => b.field === id) && ' 🎒'}
              {field?.doors
                .filter((d) => d.id in state.fields.doors)
                .map((d) => {
                  const day = doorOpensOn(state, data, d);
                  return (
                    <small key={d.id} data-testid={`door-${d.id}`}>
                      {data.enemyById[doorFoeId(data, field, d)]!.emoji}{' '}
                      {isSealed(state, data, d)
                        ? t.doorSealed
                        : day === null
                          ? t.doorOpen
                          : t.doorOn(day)}
                    </small>
                  );
                })}
            </li>
          );
        })}
      </ol>
      {master && (
        <p class="muted small" data-testid="wanderer-where">
          🗡️{' '}
          {bladeText.here(
            master.who.name,
            state.fields.days[master.field] ? data.fieldById[master.field]!.name : t.unknown,
          )}
        </p>
      )}
    </>
  );
}
