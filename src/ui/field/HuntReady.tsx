/** 큰 사냥의 문 앞(M8-06a): 사냥감의 성질과 내 준비 넷을 나란히 보인다. 잠겨 있으면 찾은 흔적도 */
import {
  isFury,
  isOwnSky,
  huntLookOf,
  isSealed,
  isWhole,
  natureOf,
  prepsFor,
  ragingFoe,
  traceNeed,
  traceOf,
  type PrepKind,
} from '../../core/hunts';
import { skyOn } from '../../core/calendar';
import { isUnlocked } from '../../core/progression';
import type { DoorDef, GameData, HuntNature } from '../../data';
import type { GameState } from '../../core/state';
import { useGame, useGameContext } from '../../store/useGame';
import { fieldText } from '../fieldText';
import { windowText } from '../windowText';
import { conditionText } from '../village/kit';

const t = fieldText.hunt;

function prepLook(data: GameData, nature: HuntNature, kind: PrepKind): [string, string] {
  if (kind === 'pet') {
    const attr = data.pets.attrs.find((a) => a.id === nature.pet)!;
    return [attr.emoji, t.pet(attr.name)];
  }
  if (kind === 'food') return [nature.food.emoji, t.food(nature.food.name)];
  if (kind === 'gem') {
    const gem = data.gear.gems.natures.find((n) => n.id === nature.gem)!;
    const item = data.itemById[gem.items[0]!]!;
    return [item.emoji, t.gem(gem.name, item.name)];
  }
  const alloy = data.gear.alloys.list.find((a) => a.id === nature.alloy)!;
  return [alloy.emoji, t.alloy(alloy.name)];
}

/** 네 성질을 모두 지닌 적(M8-06b): 성질마다 넷 가운데 아무것이나 하나 */
function prepRows(state: GameState, data: GameData, door: DoorDef) {
  if (isWhole(data, door))
    return data.fields.hunts.natures.map((n) => {
      const pet = data.pets.attrs.find((a) => a.id === n.pet)!.name;
      const gem = data.gear.gems.natures.find((x) => x.id === n.gem)!.name;
      const alloy = data.gear.alloys.list.find((a) => a.id === n.alloy)!.name;
      const label = t.anyOf(n.name, pet, n.food.name, gem, alloy);
      const ok = prepsFor(state, data, n).some((p) => p.ok);
      return { key: n.id, emoji: n.emoji, label, ok };
    });
  const nature = natureOf(data, door)!;
  return prepsFor(state, data, nature).map(({ kind, ok }) => {
    const [emoji, label] = prepLook(data, nature, kind);
    return { key: kind, emoji, label, ok };
  });
}

export function HuntReady({ door }: { door: DoorDef }) {
  const { data } = useGameContext();
  const state = useGame((s) => s);
  const nature = huntLookOf(data, door)!;
  const whole = isWhole(data, door);
  const { trace, unlock, region, sky } = door.guard!.hunt!;
  const furious = isFury(state, data, door);
  const own = isOwnSky(state, data, door);
  const first = data.world.weather.kinds.find((w) => w.id === sky?.weather?.[0])?.name ?? '';
  // 달을 보는 보스는 날씨 대신 달의 이름으로
  const angry = ragingFoe(state, data, door);
  const today = skyOn(data, state.meta, state.clock.day);
  const when = sky?.days
    ? data.world.sky.kinds
        .filter((k) => sky.days!.includes(k.id) && (!angry || today.includes(k)))
        .map((k) => k.name)
        .join('이나 ')
    : sky?.moon
      ? windowText.calendar.moon[sky.moon]
      : t.weather(first);
  const preps = prepRows(state, data, door);
  const need = traceNeed(data, door);
  const { found } = traceOf(state, door.id);
  return (
    <section class="hunt" style={{ '--nature': nature.color }} data-testid="hunt-ready">
      {isSealed(state, data, door) && (
        <p class="hunt__trace" data-testid="hunt-trace">
          <strong>
            {Array.from({ length: need }, (_, i) => (
              <span key={i} class={i < found ? '' : 'is-off'} aria-hidden="true">
                {trace.emoji}
              </span>
            ))}{' '}
            {trace.name} {found}/{need}
          </strong>
          <small>
            {isUnlocked(state, data, unlock)
              ? t.sealed(data.regionById[region]!.name, need)
              : t.early(conditionText(data, unlock))}
          </small>
        </p>
      )}
      <h3 class="section-title">
        {nature.emoji} {(whole ? t.whole : t.title)(nature.name, preps.filter((p) => p.ok).length)}
      </h3>
      <ul class={`hunt__preps${whole ? ' is-whole' : ''}`}>
        {preps.map(({ key, emoji, label, ok }) => {
          return (
            <li key={key} class={ok ? 'is-ready' : ''} data-testid={`prep-${key}`} data-ok={ok}>
              <span class="hunt__emoji" aria-hidden="true">
                {emoji}
              </span>
              <span>{label}</span>
              <span role="img" aria-label={ok ? t.ok : t.no}>
                {ok ? '✅' : '⬜'}
              </span>
            </li>
          );
        })}
      </ul>
      {sky && !furious && (
        <p class={own ? 'notice notice--warn' : 'muted small'} data-testid="hunt-sky">
          {sky.foe
            ? t[angry ? 'raging' : 'ragingHint'](when)
            : `🌬️ ${own ? t.sky(when, !!sky.next) : t.skyHint(when, !!sky.next)}`}
        </p>
      )}
      {sky?.fury && (
        <p class={furious ? 'notice notice--warn' : 'muted small'} data-testid="hunt-fury">
          {furious
            ? t.fury(today.map((k) => k.name).join('·'))
            : t.furyHint(data.world.sky.kinds.map((k) => k.name).join('·'))}
        </p>
      )}
      <small class="muted">{whole ? t.wholeNote : t.note}</small>
    </section>
  );
}
