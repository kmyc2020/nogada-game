/** 큰 사냥의 문 앞(M8-06a): 사냥감의 성질과 내 준비 넷을 나란히 보인다. 잠겨 있으면 찾은 흔적도 */
import {
  isOwnSky,
  isSealed,
  natureOf,
  prepsFor,
  traceNeed,
  traceOf,
  type PrepKind,
} from '../../core/hunts';
import { isUnlocked } from '../../core/progression';
import type { DoorDef, GameData, HuntNature } from '../../data';
import { useGame, useGameContext } from '../../store/useGame';
import { text } from '../text.ko';
import { villageText } from '../villageText';
import { conditionText } from '../village/kit';

const t = text.field.hunt;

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

export function HuntReady({ door }: { door: DoorDef }) {
  const { data } = useGameContext();
  const state = useGame((s) => s);
  const nature = natureOf(data, door)!;
  const { trace, unlock, region, sky } = door.guard!.hunt!;
  const own = isOwnSky(state, data, door);
  const first = data.world.weather.kinds.find((w) => w.id === sky?.weather?.[0])?.name ?? '';
  // 달을 보는 보스는 날씨 대신 달의 이름으로
  const when = sky?.moon ? villageText.calendar.moon[sky.moon] : t.weather(first);
  const preps = prepsFor(state, data, nature);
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
        {nature.emoji} {t.title(nature.name, preps.filter((p) => p.ok).length)}
      </h3>
      <ul class="hunt__preps">
        {preps.map(({ kind, ok }) => {
          const [emoji, label] = prepLook(data, nature, kind);
          return (
            <li key={kind} class={ok ? 'is-ready' : ''} data-testid={`prep-${kind}`} data-ok={ok}>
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
      {sky && (
        <p class={own ? 'notice notice--warn' : 'muted small'} data-testid="hunt-sky">
          🌬️ {own ? t.sky(when, !!sky.next) : t.skyHint(when, !!sky.next)}
        </p>
      )}
      <small class="muted">{t.note}</small>
    </section>
  );
}
