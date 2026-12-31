/** 동료 마당(M5-05): 친해진 동물을 보고, 먹이를 주고, 함께할 펫을 고른다. 효과는 함께하는 펫만 낸다(M8-10e) */
import { cryAgainOn, cryBlock, cryChoices } from '../../core/cry';
import { NOD_WINS, winsWith } from '../../core/nod';
import type { Soar } from '../../core/pets';
import { useRef, useState } from 'preact/hooks';
import {
  expLeft,
  feedLimit,
  helpRate,
  joinBlock,
  foodXp,
  petCap,
  petChances,
  nextYard,
  petFoods,
  petGrowth,
  petLevel,
  petLook,
  petName,
  giftsOf,
  petOf,
  petsOf,
  type Pet,
  petWay,
  treatWay,
  petAttrs,
} from '../../core/pets';
import { itemCount } from '../../core/selectors';
import { essenceOf, pastCost, raiseBlock, raiseCost } from '../../core/essence';
import {
  activeDuo,
  lastLevel,
  promoteBlock,
  promoteItems,
  promoteMeal,
  promotesTo,
} from '../../core/petUp';
import { xpForLevel } from '../../core/growth';
import { isSpoiled } from '../../core/market';
import type { GameState } from '../../core/state';
import type { GameData, PetDef } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { petText } from '../petText';
import { windowText } from '../windowText';
import {
  Amount,
  Chip,
  Detail,
  Help,
  attrLook,
  effectText,
  gradeLook,
  itemEmoji,
  lotGrade,
  likeEmojis,
  lotKeyOf,
  lotName,
  sortLots,
  Meter,
  Tabs,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';
import { PupPath } from './pupPath';
import { Heal } from './petHeal';
import { Essences, essenceText, gradeName, PetBag, SendOff } from './petBag';
import { GearTab, KinTab, LookTab, Nest, SkillTab } from './petCare';
import { Favor } from './petFavor';
import { SkyRide } from './petSky';
import { Growth, Portrait } from './petGrowth';
import { Posts, SendToWork } from './petPosts';
import { meetSpot } from './trail';
import { townText } from '../townText';

const ty = windowText.yard;

export function YardWindow({ state, data }: WindowProps) {
  const mine = petsOf(state, data);
  const duo = activeDuo(state, data);
  // 내 펫은 번호로, 아직 못 만난 동물은 종류로 고른다
  const [picked, setPicked] = useState<number | string>(
    () => state.pets.with[0] ?? mine[0]?.own.no ?? data.pets.pets[0]!.id,
  );
  const strangers = data.pets.pets.filter((d) => !mine.some((p) => p.own.kind === d.id));
  const pet = typeof picked === 'number' ? petOf(state, data, picked) : null;
  const stranger = strangers.find((d) => d.id === picked);
  return (
    <div class="stack" data-testid="yard">
      {duo && (
        <div class="notice center" data-testid="pet-duo">
          <strong>
            {duo.pets.map((id) => data.petById[id]!.emoji).join('')} {ty.duo} · {duo.name}
          </strong>
          <span class="muted small">{duo.desc}</span>
          <div class="chips">
            {duo.effects.map((e) => (
              <Chip key={e.stat} tone="good">
                {effectText(e, data)}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <Nest state={state} data={data} onBorn={setPicked} />
      <PetBag state={state} data={data} picked={picked} onPick={setPicked} />
      {pet && (
        <Friend
          key={pet.own.no}
          pet={pet}
          state={state}
          data={data}
          onSent={() => setPicked(state.pets.with[0] ?? data.pets.pets[0]!.id)}
        />
      )}
      {mine.length > 0 && <Posts state={state} data={data} />}
      <Essences state={state} data={data} />
      {strangers.length > 0 && <h4 class="section-title">❔ {ty.strangers}</h4>}
      <Tiles label={ty.strangers}>
        {strangers.map((d) => (
          <Tile
            key={d.id}
            emoji={giftsOf(state, d.id) > 0 ? d.emoji : '❔'}
            name={ty.unmet}
            grade={d.rarity && gradeLook(data, d.rarity)}
            sub={d.meet ? `❤️ ${giftsOf(state, d.id)}/${d.meet.gifts}` : d.rescue ? '🐟' : '⚔️'}
            tone="muted"
            selected={d.id === picked}
            onPick={() => setPicked(d.id)}
            testId={`pet-${d.id}`}
          />
        ))}
      </Tiles>
      {stranger && <Stranger pet={stranger} state={state} data={data} />}
      <Build state={state} data={data} />
      <Help>
        {ty.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
    </div>
  );
}

function Stranger({ pet, state, data }: { pet: PetDef; state: GameState; data: GameData }) {
  const bond = giftsOf(state, pet.id);
  if (pet.rescue)
    return (
      <Detail
        emoji="❔"
        grade={pet.rarity && gradeLook(data, pet.rarity)}
        title={ty.unmet}
        testId="pet-rescue"
        still
      >
        <p class="center">🐟 {pet.rescue.hint}</p>
      </Detail>
    );
  if (!pet.meet) return <Wild pet={pet} state={state} data={data} />;
  const trail = data.trailById[pet.meet.site]!;
  return (
    <Detail emoji={bond > 0 ? pet.emoji : '❔'} title={ty.unmet} testId="pet-stranger" still>
      <p class="center">
        {trail.emoji} {ty.where(trail.name, meetSpot(data, pet))}
      </p>
      <p class="center pet-likes">
        {ty.likes} <span aria-hidden="true">{likeEmojis(data, pet).join(' ')}</span>
      </p>
      {bond > 0 && <p class="center accent">{ty.left(pet.meet.gifts - bond)}</p>}
    </Detail>
  );
}

/** 싸워 이겨야 따라오는 펫(M8-08e): 누구를 이기면 되는지와 지금의 확률 */
function Wild({ pet, state, data }: { pet: PetDef; state: GameState; data: GameData }) {
  const { foes } = pet.from!;
  const { chance } = petChances(state, data, foes[0]!).find((x) => x.def.id === pet.id)!;
  const { chance: base, miss, sky } = data.pets.grades[pet.rarity!].drop!;
  const percent = (n: number) => Math.min(100, Math.round(n * 100));
  return (
    <Detail
      emoji="❔"
      grade={pet.rarity && gradeLook(data, pet.rarity)}
      title={ty.unmet}
      testId="pet-wild"
      still
    >
      <p class="center">⚔️ {pet.from!.egg ? ty.beatEgg : ty.beat}</p>
      <div class="chips">
        {foes.map((id) => {
          const foe = data.combat.enemies.find((e) => e.id === id)!;
          return (
            <Chip key={id}>
              {foe.emoji} {foe.name}
            </Chip>
          );
        })}
      </div>
      <p class="center accent">
        {chance <= 0
          ? ty.notYet
          : pet.soar
            ? ty.odds(percent(chance), percent(pet.soar.chance))
            : sky === undefined
              ? ty.odds(percent(chance), percent(miss))
              : ty.oddsSky(percent(chance), percent(chance - base + sky))}
      </p>
    </Detail>
  );
}

/** 새끼 용의 힘과 용 울음(M8-06e): 이튿날의 하늘을 고른다 */
function Dragon(p: { state: GameState; data: GameData; soar: Soar; onCried(): void }) {
  const { state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const t = ty.dragon;
  // 한 번이라도 함께 이긴 달 토끼만 보인다
  const bonds = petsOf(state, data)
    .map((pet) => ({ pet, wins: Math.min(NOD_WINS, winsWith(state, pet.own.no)) }))
    .filter((x) => x.wins > 0);
  const again = cryAgainOn(state, data);
  const rest = again > state.clock.day;
  const { called } = state.meta;
  const { skies, weathers } = cryChoices(data);
  const all = [...skies, ...weathers];
  const now = called && called.day > state.clock.day ? all.find((k) => k.id === called.id) : null;
  const [picked, setPicked] = useState(skies[0]!.id);
  const pick = all.find((k) => k.id === picked)!;
  const block = cryBlock(state, data, picked);
  const cry = () => {
    if (rejected(game.dispatch({ type: 'pet/cry', sky: picked }))) return;
    p.onCried();
    say({ message: t.cried(`${pick.emoji} ${pick.name}`), celebrate: true });
  };
  return (
    <div class="notice" data-testid="dragon">
      <strong>☁️ {t.title}</strong>
      <ul class="dragon__powers">
        {p.soar.powers.map((x) => (
          <li key={x.desc}>
            <span aria-hidden="true">{x.emoji}</span> {x.desc}
          </li>
        ))}
      </ul>
      {bonds.map(({ pet, wins }) => (
        <p key={pet.own.no} class="small" data-testid="dragon-nod">
          {t.nod(petName(pet), wins, NOD_WINS)}
        </p>
      ))}
      <strong>📣 {t.cry}</strong>
      {now && (
        <p class="center accent" data-testid="cry-coming">
          {t.coming(`${now.emoji} ${now.name}`)}
        </p>
      )}
      {rest ? (
        <p class="muted small" data-testid="cry-rest">
          {t.rest(again)}
        </p>
      ) : (
        <>
          <div class="chips" role="group" aria-label={t.cry}>
            {all.map((k) => (
              <button
                key={k.id}
                type="button"
                class="filter"
                aria-pressed={k.id === picked}
                onClick={() => setPicked(k.id)}
                data-testid={`cry-${k.id}`}
              >
                {k.emoji} {k.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            class="button button--primary button--go"
            disabled={block !== null}
            onClick={cry}
            data-testid="dragon-cry"
          >
            {block === 'already-done' ? t.comes : t.call(pick.name)}
          </button>
        </>
      )}
    </div>
  );
}

const TAB_EMOJI = { grow: '🍚', skill: '🎓', gear: '📿', look: '🎨', kin: '🪺' };

function Friend(p: { pet: Pet; state: GameState; data: GameData; onSent(): void }) {
  const { pet: mine, state, data } = p;
  const { own, def: pet } = mine;
  const name = petName(mine);
  const [tab, setTab] = useState<keyof typeof petText.tabs>('grow');
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const stage = useRef<HTMLDivElement>(null);
  const foods = petFoods(state, data, pet);
  const [chosen, setChosen] = useState<string | null>(null);
  const [amount, setAmount] = useState(1);
  const food = foods.find((f) => f.itemId === chosen) ?? foods[0];
  const max = food ? feedLimit(state, data, mine, food.itemId) : 0;
  const n = Math.max(1, Math.min(amount, max));
  const level = petLevel(data, mine);
  const cap = petCap(data, mine);
  const left = expLeft(data, mine);
  const { exp } = own;
  const from = xpForLevel(data, level);
  const to = xpForLevel(data, level + 1);
  const attrs = petAttrs(data, mine).map((a) => attrLook(data, a));
  // 새끼 용은 늘 함께다(M8-06e)
  const together = !!pet.soar || state.pets.with.includes(own.no);
  const busy = !!state.jobs.active;
  const rate = helpRate(data, mine);
  const grown = petWay(data, own);
  const { kind } = pet.help;
  const shown = kind === 'news' ? Math.floor(rate) : Math.round(rate * 100);

  const hop = () => {
    const el = stage.current;
    if (!el) return;
    el.classList.remove('is-happy');
    void el.offsetWidth;
    el.classList.add('is-happy');
  };
  const feed = () => {
    if (!food) return;
    const events = game.dispatch({
      type: 'pet/feed',
      pet: own.no,
      itemId: food.itemId,
      qty: n,
    });
    if (rejected(events)) return;
    hop();
    const fed = events.find((e) => e.type === 'pet/fed');
    const up = fed?.type === 'pet/fed' ? fed.level : null;
    // 이번에 모습이 바뀌었으면 새 힘부터 알린다(M9-04)
    const form =
      up !== null &&
      petGrowth(data, mine)
        .filter((g) => g.level > level && g.level <= up)
        .at(-1);
    say(
      form
        ? { message: ty.grow.now(name, form.gift.name), celebrate: true }
        : up !== null
          ? { message: ty.leveled(name, up), celebrate: true }
          : ty.ate(pet.sound, name),
    );
    setAmount(1);
  };
  const cost = raiseCost(data, mine);
  const more = pastCost(data, mine);
  const raise = () => {
    if (rejected(game.dispatch({ type: 'pet/raise', pet: own.no }))) return;
    hop();
    say({ message: ty.raised(name, cap + (cost ?? more)!.step), celebrate: true });
  };
  const [parting, setParting] = useState(false);
  const lock = () => {
    setParting(false);
    game.dispatch({ type: 'pet/lock', pet: own.no, on: !own.locked });
  };
  const lead = state.pets.with[0] === own.no;
  const take = () => {
    if (rejected(game.dispatch({ type: 'pet/take', pet: own.no }))) return;
    hop();
    say(together ? ty.led(name) : ty.taken(pet.sound, name));
  };
  const join = () => {
    if (rejected(game.dispatch({ type: 'pet/join', pet: own.no }))) return;
    hop();
    say(ty.taken(pet.sound, name));
  };
  const full = joinBlock(state, data, own.no) === 'pets-full';
  const leave = () => {
    if (rejected(game.dispatch({ type: 'pet/leave', pet: own.no }))) return;
    hop();
    say(ty.resting(name));
  };

  return (
    <Detail
      emoji={pet.emoji}
      grade={pet.rarity && gradeLook(data, pet.rarity)}
      title={name}
      testId="pet-panel"
      still
    >
      <p class="center">
        <Chip testId="pet-attr">
          {attrs.map((a) => a.emoji).join('')}{' '}
          {attrs.length === data.pets.attrs.length
            ? ty.allAttrs
            : ty.attr(attrs.map((a) => a.name).join('·'))}
        </Chip>
      </p>
      <div class="pet-card">
        <div class="pet-stage" ref={stage} aria-hidden="true">
          <span class="pet-stage__pet">
            <Portrait look={petLook(data, mine)} />
          </span>
          {grown && <span class="pet-stage__way">{grown.way.emoji}</span>}
          <span class="pet-stage__heart">❤️</span>
        </div>
        <p class="muted small">{pet.desc}</p>
      </div>
      <Heal pet={mine} state={state} data={data} onHealed={hop} />
      <Tabs
        tabs={(['grow', 'skill', 'gear', 'look', 'kin'] as const).map((id) => ({
          id,
          emoji: TAB_EMOJI[id],
          label: petText.tabs[id],
        }))}
        value={tab}
        onChange={setTab}
      />
      {tab === 'skill' && <SkillTab pet={mine} state={state} data={data} onHappy={hop} />}
      {tab === 'gear' && <GearTab pet={mine} state={state} data={data} onHappy={hop} />}
      {tab === 'look' && <LookTab pet={mine} state={state} data={data} onHappy={hop} />}
      {tab === 'kin' && <KinTab pet={mine} state={state} data={data} onHappy={hop} />}
      {tab === 'grow' && (
        <>
          <div class="plus-row">
            <span data-testid="pet-level">{ty.levelOf(level, cap)}</span>
            <Meter
              value={left <= 0 ? 1 : exp - from}
              max={left <= 0 ? 1 : to - from}
              label={name}
              tone="good"
            />
            <strong data-testid="pet-exp">{left <= 0 ? '🌟' : `${exp - from}/${to - from}`}</strong>
          </div>
          {left <= 0 ? (
            <p class="center accent" data-testid="pet-grown">
              🌟 {cost ? ty.capped : ty.grown}
            </p>
          ) : food ? (
            <>
              <Tiles label={ty.likes} testId="pet-foods">
                {foods.map((f) => (
                  <Tile
                    key={f.itemId}
                    emoji={itemEmoji(data, f.itemId)}
                    grade={lotGrade(data, { itemId: f.itemId })}
                    name={data.itemById[f.itemId]!.name}
                    count={f.qty}
                    sub={ty.foodValue(foodXp(data, f.value))}
                    tone="up"
                    selected={f.itemId === food.itemId}
                    onPick={() => {
                      setChosen(f.itemId);
                      setAmount(1);
                    }}
                    testId={`petfood-${f.itemId}`}
                  />
                ))}
              </Tiles>
              {max > 1 && (
                <Amount
                  value={n}
                  max={max}
                  onChange={setAmount}
                  label={ty.likes}
                  testId="feed-qty"
                  allLabel={townText.market.all}
                  allTestId="feed-all"
                />
              )}
            </>
          ) : (
            <p class="center muted" data-testid="pet-nofood">
              {ty.noFood}
              <br />
              <span class="pet-likes">{likeEmojis(data, pet).join(' ')}</span>
            </p>
          )}
          <Promote pet={mine} state={state} data={data} onDone={hop} />
          <Treat pet={mine} state={state} data={data} onTreated={hop} />
          <Favor key={own.no} pet={mine} state={state} data={data} onDone={hop} />
          <SkyRide key={`sky${own.no}`} pet={mine} state={state} data={data} />
          <PupPath pet={mine} data={data} onHappy={hop} />
          <Growth pet={mine} data={data} />
          {pet.soar && <Dragon state={state} data={data} soar={pet.soar} onCried={hop} />}
          {!pet.soar && !together && full && (
            <p class="center muted small" data-testid="pet-full">
              {ty.team.full}
            </p>
          )}
          <div class="button-row">
            {!pet.soar && !together && !full && (
              <button
                type="button"
                class="button"
                disabled={busy}
                onClick={join}
                data-testid="pet-join"
              >
                🐾 {ty.take}
              </button>
            )}
            {!pet.soar && !lead && (
              <button
                type="button"
                class="button"
                disabled={busy}
                onClick={take}
                data-testid="pet-take"
              >
                ⚔️ {ty.lead}
              </button>
            )}
            {!pet.soar && together && (
              <button
                type="button"
                class="button"
                disabled={busy}
                onClick={leave}
                data-testid="pet-leave"
              >
                {ty.leave}
              </button>
            )}
            {left > 0 && food && (
              <button
                type="button"
                class="button button--primary button--go"
                disabled={busy}
                onClick={feed}
                data-testid="pet-feed"
              >
                {itemEmoji(data, food.itemId)} {ty.feed(n)}
              </button>
            )}
          </div>
          <div class="button-row">
            {cost && essenceOf(state, cost.grade) > 0 && (
              <button
                type="button"
                class="button"
                disabled={raiseBlock(state, data, own.no) !== null}
                onClick={raise}
                data-testid="pet-raise"
              >
                {essenceText(cost.grade, cost.need)} · {ty.raise(cap + cost.step)}
              </button>
            )}
            {more && itemCount(state, more.item) > 0 && (
              <button type="button" class="button" onClick={raise} data-testid="pet-raise">
                {itemEmoji(data, more.item)} {ty.past} · {ty.raise(cap + more.step)}
              </button>
            )}
            <button
              type="button"
              class="button"
              aria-pressed={own.locked}
              onClick={lock}
              data-testid="pet-lock"
            >
              {own.locked ? `🔒 ${ty.locked}` : `🔓 ${ty.unlocked}`}
            </button>
            {!pet.soar && (
              <button
                type="button"
                class="button"
                aria-expanded={parting}
                onClick={() => setParting(!parting)}
                data-testid="pet-part"
              >
                ✨ {ty.bag.choose}
              </button>
            )}
          </div>
          {parting && (own.locked || together) && (
            <div class="notice center" data-testid="part-why">
              <span>{own.locked ? ty.partLocked : ty.partWith}</span>
              <button
                type="button"
                class="button"
                disabled={busy}
                onClick={() =>
                  own.locked ? game.dispatch({ type: 'pet/lock', pet: own.no, on: false }) : leave()
                }
                data-testid="part-fix"
              >
                {own.locked ? `🔓 ${ty.unlock}` : ty.leave}
              </button>
            </div>
          )}
          {!pet.soar && !together && <SendToWork pet={mine} state={state} data={data} />}
          {parting && !own.locked && !together && (
            <SendOff nos={[own.no]} state={state} data={data} onSent={p.onSent} />
          )}
          <ul class="pet-skills">
            <li>
              <strong>
                ⚔️ {ty.trick} · {pet.trick.name}
              </strong>
              <span>{pet.trick.desc}</span>
              {pet.trick.boon && (
                <span class="accent" data-testid="pet-boon">
                  ✨ {ty.boon} {pet.trick.boon.desc}
                </span>
              )}
            </li>
            {pet.play.map((x) => (
              <li key={x.job} data-testid="pet-play">
                <strong>
                  🐾 {ty.play} · {Object.values(data.jobs).find((j) => j.id === x.job)?.name}
                </strong>
                <span>{x.desc}</span>
              </li>
            ))}
            <li>
              <strong>
                🏡 {ty.helps}{' '}
                <Chip tone={together ? 'good' : 'warn'} testId="pet-help">
                  {ty.rate[kind](shown)}
                </Chip>
              </strong>
              <span>
                {pet.help.desc}
                {!together && ` ${ty.noHelp}`}
              </span>
            </li>
          </ul>
        </>
      )}
    </Detail>
  );
}

/** 승급(M8-10b): 끝 레벨이면 정수 셋과 그 등급 재료를 골라 등급을 올린다 */
function Promote(p: { pet: Pet; state: GameState; data: GameData; onDone(): void }) {
  const { pet, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [picked, setPicked] = useState<string | null>(null);
  const to = promotesTo(data, pet);
  if (!to) return null;
  const name = gradeName(data, to);
  const last = lastLevel(data, pet);
  if (raiseCost(data, pet) || petLevel(data, pet) < last)
    return (
      <p class="center muted small" data-testid="promote-later">
        ⬆️ {ty.promoteAt(last, name)}
      </p>
    );
  const need = data.pets.promote.essence;
  const items = [...new Set(promoteItems(state, data, to).map((l) => l.itemId))];
  const item = items.find((id) => id === picked) ?? items[0];
  const meal = promoteMeal(state, data, to);
  const promote = () => {
    if (rejected(game.dispatch({ type: 'pet/promote', pet: pet.own.no, itemId: item! }))) return;
    p.onDone();
    say({ message: ty.promoted(petName(pet), name), celebrate: true });
  };
  return (
    <section class="stack stack--tight" data-testid="promote">
      <h4 class="section-title">⬆️ {ty.promoteTo(name)}</h4>
      <div class="chips">
        <Chip tone={essenceOf(state, to) >= need ? 'good' : 'warn'}>
          {essenceText(to, Math.min(need, essenceOf(state, to)))}/{need}
        </Chip>
        {meal !== undefined && <Chip tone={meal ? 'good' : 'warn'}>🍲 {ty.promoteMeal}</Chip>}
      </div>
      {items.length === 0 ? (
        <p class="muted small">{ty.noPromoteItem(name)}</p>
      ) : (
        <>
          <p class="muted small">{ty.promoteItem(name)}</p>
          <Tiles label={ty.promoteItem(name)}>
            {items.map((id) => (
              <Tile
                key={id}
                emoji={itemEmoji(data, id)}
                grade={lotGrade(data, { itemId: id })}
                name={data.itemById[id]!.name}
                selected={id === item}
                onPick={() => setPicked(id)}
                testId={`promote-${id}`}
              />
            ))}
          </Tiles>
        </>
      )}
      <button
        type="button"
        class="button button--primary button--go"
        disabled={!item || promoteBlock(state, data, pet.own.no, item) !== null}
        onClick={promote}
        data-testid="promote-go"
      >
        ⬆️ {ty.promote}
      </button>
    </section>
  );
}

/** 별식(M8-02c): 귀한 음식을 먹이면 자라는 방향이 정해진다. 다른 별식으로 언제든 바꾼다 */
function Treat(p: { pet: Pet; state: GameState; data: GameData; onTreated(): void }) {
  const { state, data } = p;
  const { own } = p.pet;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { ways } = data.pets;
  const grown = petWay(data, own);
  const wayOf = (id: string) => ways.kinds.find((w) => w.id === id)!;
  if (petLevel(data, p.pet) < ways.minLevel)
    return (
      <p class="center muted small" data-testid="treat-young">
        🍲 {ty.treatYoung(ways.minLevel)}
      </p>
    );
  const meals = sortLots(
    data,
    state.inventory.filter(
      (l) => treatWay(data, l.itemId, l.quality) && !isSpoiled(data, l.itemId, l.age),
    ),
  );
  const give = (l: (typeof meals)[number]) => {
    const { itemId, age, quality } = l;
    if (rejected(game.dispatch({ type: 'pet/treat', pet: own.no, itemId, age, quality }))) return;
    p.onTreated();
    const way = wayOf(treatWay(data, itemId, quality)!.id);
    say({ message: ty.treated(petName(p.pet), way.emoji, way.name), celebrate: true });
  };
  return (
    <section class="stack stack--tight" data-testid="treat">
      <h4 class="section-title">
        🍲 {ty.treat}{' '}
        {grown && (
          <Chip tone="good" testId="pet-way">
            {grown.way.emoji} {grown.way.name}
            {grown.rank > 1 && ' ✨'}
          </Chip>
        )}
      </h4>
      {grown && <p class="muted small">{grown.way.desc}</p>}
      {meals.length === 0 ? (
        <p class="muted small" data-testid="no-treat">
          {ty.noTreat(data.cooking.tiers[ways.minTier]!.name)}
        </p>
      ) : (
        <Tiles label={ty.treat} testId="treats">
          {meals.map((l) => {
            const next = treatWay(data, l.itemId, l.quality)!;
            const way = wayOf(next.id);
            return (
              <Tile
                key={lotKeyOf(l)}
                emoji={itemEmoji(data, l.itemId)}
                grade={lotGrade(data, l)}
                name={lotName(data, l)}
                count={l.qty}
                sub={`${way.emoji} ${way.name}`}
                tone="up"
                disabled={
                  !!state.jobs.active || (grown?.way.id === next.id && grown.rank >= next.rank)
                }
                onPick={() => give(l)}
                testId={`treat-${l.itemId}`}
              />
            );
          })}
        </Tiles>
      )}
    </section>
  );
}

/** 마당 넓히기 */
function Build({ state, data }: { state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const now = data.pets.yard[state.pets.yard]!;
  const next = nextYard(state, data);
  const none = state.pets.owned.length === 0;
  const build = () => {
    if (!next || rejected(game.dispatch({ type: 'pet/build' }))) return;
    say({ message: ty.built(next.name), celebrate: true });
  };
  return (
    <section class="yard-build" data-testid="yard-build">
      <span class="yard-build__icon" aria-hidden="true">
        {(next ?? now).emoji}
      </span>
      <div class="yard-build__text">
        <strong>{(next ?? now).name}</strong>
        <span>{(next ?? now).desc}</span>
      </div>
      {next && (
        <button
          type="button"
          class="button"
          disabled={none || state.player.money < next.price}
          onClick={build}
          data-testid="yard-upgrade"
        >
          {ty.build(formatMoney(next.price))}
        </button>
      )}
    </section>
  );
}
