/** 펫 돌보기(M9-04 ②③): 재주 가르쳐 끼우기, 장비, 이름과 숨은 빛깔, 둘을 닮은 새끼 */
import { useState } from 'preact/hooks';
import { gemOf } from '../../core/gems';
import {
  petAttrs,
  petGrade,
  petLevel,
  petLook,
  petName,
  petOf,
  petsOf,
  type Pet,
} from '../../core/pets';
import { canNest, heritage, NAME_MAX, nestBlock } from '../../core/petNest';
import {
  canLearn,
  equipBlock,
  gearCost,
  gearDef,
  gearOn,
  gemGift,
  makeGearBlock,
  playBlock,
  showBlock,
  showPay,
  skillOf,
  skillSlots,
  skillsOn,
} from '../../core/petSkills';
import { isMarketDay } from '../../core/calendar';
import { itemCount } from '../../core/selectors';
import { isSecretArt } from '../../core/ring';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { PetGearSlot, PetSkill } from '../../data/schema';
import { petPlayFate } from '../../minigames/petplay/fate';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { formatMoney } from '../format';
import { petText } from '../petText';
import { windowText } from '../windowText';
import { attrLook, Chip, effectText, itemEmoji, Meter, Tile, Tiles, useSay } from '../village/kit';
import { gradeName } from './petBag';

const t = petText;
const giftText = windowText.yard.grow.gift;

interface Props {
  pet: Pet;
  state: GameState;
  data: GameData;
  /** 기뻐서 뛴다 */
  onHappy(): void;
}

/** 재주가 하는 일을 말로 */
export function skillText(data: GameData, s: PetSkill): string {
  const duel = Object.entries(s.duel ?? {}).map(([k, v]) =>
    t.skill.duel[k as keyof typeof t.skill.duel](Math.round((v ?? 0) * 100)),
  );
  const gift = s.gift ? [giftText[s.gift.kind](s.gift.value)] : [];
  return [...duel, ...gift, ...s.effects.map((e) => effectText(e, data))].join(' · ');
}

// ── 재주 ─────────────────────────────────────────────────────

export function SkillTab({ pet, state, data, onHappy }: Props) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { own } = pet;
  const { skills } = own;
  const [picked, setPicked] = useState<string | null>(skills.goal);
  const [playing, setPlaying] = useState(false);
  const goal = skills.goal ? skillOf(data, skills.goal) : undefined;
  const slots = skillSlots(data, pet);
  const { hours } = data.pets.skills;
  const name = petName(pet);
  const chosen = picked ? skillOf(data, picked) : undefined;
  const market = isMarketDay(data, state.clock.day) && skills.known.length > 0;

  const teach = (id: string) => {
    rejected(game.dispatch({ type: 'pet/goal', pet: own.no, skill: id }));
  };
  const equip = (id: string, on: boolean) => {
    if (!rejected(game.dispatch({ type: 'pet/skill', pet: own.no, skill: id, on }))) onHappy();
  };
  const played = ({ hearts }: { hearts: number }) => {
    setPlaying(false);
    const events = game.dispatch({ type: 'pet/play', pet: own.no, hearts });
    if (rejected(events)) return;
    onHappy();
    const e = events.find((x) => x.type === 'pet/played');
    if (e?.type !== 'pet/played') return;
    const coat = data.pets.coats.find((c) => c.id === e.coat);
    if (coat) say({ message: `🎨 ${t.look.found(name, coat.name)}`, celebrate: true });
    if (e.skill)
      say({ message: t.skill.learned(name, skillOf(data, e.skill)!.name), celebrate: true });
    if (coat || e.skill) return;
    say(
      t.skill.played(
        hearts,
        goal ? Math.max(1, goal.need - (skills.hearts[goal.id] ?? 0) - hearts) : null,
      ),
    );
  };
  const show = () => {
    const events = game.dispatch({ type: 'pet/show', pet: own.no });
    if (rejected(events)) return;
    onHappy();
    say({ message: t.skill.showed(name, formatMoney(showPay(data, pet))), celebrate: true });
  };

  return (
    <section class="stack" data-testid="pet-care-skill">
      <h4 class="section-title">
        🎓 <span data-testid="skill-slots">{t.skill.slots(skillsOn(data, pet).length, slots)}</span>
      </h4>
      {skills.known.length === 0 ? (
        <p class="muted small">{t.skill.none}</p>
      ) : (
        <div class="chips">
          {skillsOn(data, pet).map((s) => (
            <Chip key={s.id} tone="good">
              {s.emoji} {s.name}
            </Chip>
          ))}
        </div>
      )}
      {goal ? (
        <div class="plus-row" data-testid="skill-goal">
          <span>
            {goal.emoji} {goal.name}
          </span>
          <Meter
            value={skills.hearts[goal.id] ?? 0}
            max={goal.need}
            label={t.skill.goal(goal.name)}
            tone="good"
          />
          <strong>
            ❤️ {skills.hearts[goal.id] ?? 0}/{goal.need}
          </strong>
        </div>
      ) : (
        <p class="muted small">{t.skill.noGoal}</p>
      )}
      <button
        type="button"
        class="button button--primary button--go"
        disabled={playBlock(state, data, own.no) !== null}
        onClick={() => setPlaying(true)}
        data-testid="pet-play-go"
      >
        🤚 {t.skill.go(hours)}
      </button>
      {market &&
        (state.pets.showed === state.clock.day ? (
          <p class="center muted small">🎪 {t.skill.showDone}</p>
        ) : (
          <button
            type="button"
            class="button"
            disabled={showBlock(state, data, own.no) !== null}
            onClick={show}
            data-testid="pet-show"
          >
            🎪 {t.skill.show(formatMoney(showPay(data, pet)))}
          </button>
        ))}
      {(['fight', 'field', 'work', 'master'] as const).map((group) => (
        <div key={group} class="stack stack--tight">
          <h4 class="section-title">{t.skill.group[group]}</h4>
          <p class="muted small">{t.skill.groupHint[group]}</p>
          <Tiles label={t.skill.group[group]}>
            {data.pets.skills.list
              .filter((s) => s.group === group)
              .map((s) => {
                const known = skills.known.includes(s.id);
                const on = skills.on.includes(s.id);
                const at = skills.hearts[s.id] ?? 0;
                const { min } = s;
                const secret = !known && isSecretArt(state, data, s.id);
                return (
                  <Tile
                    key={s.id}
                    emoji={s.emoji}
                    name={s.name}
                    {...(secret
                      ? {
                          locked: t.skill.beat(
                            data.ring.masters.find((m) => m.skill === s.id)!.name,
                          ),
                        }
                      : min && !known && !canLearn(pet, s)
                        ? { locked: t.skill.from(gradeName(data, min)) }
                        : {
                            sub: on
                              ? `✔ ${t.skill.on}`
                              : known
                                ? t.skill.known
                                : `❤️ ${at}/${s.need}`,
                            tone: known ? ('up' as const) : ('muted' as const),
                          })}
                    selected={s.id === picked}
                    onPick={() => setPicked(s.id === picked ? null : s.id)}
                    testId={`skill-${s.id}`}
                  />
                );
              })}
          </Tiles>
          {chosen?.group === group && (
            <div class="notice stack stack--tight" data-testid="skill-detail">
              <strong>
                {chosen.emoji} {chosen.name}
              </strong>
              <span>{skillText(data, chosen)}</span>
              {skills.known.includes(chosen.id) ? (
                <button
                  type="button"
                  class="button"
                  disabled={
                    equipBlock(state, data, own.no, chosen.id, !skills.on.includes(chosen.id)) !==
                    null
                  }
                  onClick={() => equip(chosen.id, !skills.on.includes(chosen.id))}
                  data-testid="skill-equip"
                >
                  {skills.on.includes(chosen.id)
                    ? t.skill.take
                    : `${t.skill.put} (${skills.on.length}/${slots})`}
                </button>
              ) : (
                canLearn(pet, chosen) &&
                !isSecretArt(state, data, chosen.id) && (
                  <button
                    type="button"
                    class="button"
                    disabled={skills.goal === chosen.id}
                    onClick={() => teach(chosen.id)}
                    data-testid="skill-teach"
                  >
                    {skills.goal === chosen.id ? `✔ ${t.skill.teaching}` : t.skill.teach}
                  </button>
                )
              )}
            </div>
          )}
        </div>
      ))}
      {playing && (
        <ScenePlayer
          scene={(s) => s.petPlayMinigame}
          plan={{
            look: petLook(data, pet),
            name,
            sound: pet.def.sound,
            skill: goal ? { name: goal.name, emoji: goal.emoji } : null,
            ...petPlayFate(state.meta.seed, state.clock.day, state.clock.hour, own.no),
          }}
          labels={t.play.labels}
          title={t.play.title}
          help={
            window.matchMedia('(pointer: coarse)').matches ? t.play.helpTouch : t.play.helpPointer
          }
          onFinish={played}
        />
      )}
    </section>
  );
}

// ── 장비 ─────────────────────────────────────────────────────

export function GearTab({ pet, state, data, onHappy }: Props) {
  return (
    <section class="stack" data-testid="pet-care-gear">
      <p class="muted small">{t.gear.hint}</p>
      {data.pets.gear.slots.map((s) => (
        <GearSlot key={s.id} slot={s.id} pet={pet} state={state} data={data} onHappy={onHappy} />
      ))}
    </section>
  );
}

function GearSlot({ slot, pet, state, data, onHappy }: Props & { slot: PetGearSlot }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const def = gearDef(data, slot);
  const worn = gearOn(state, pet.own.no, slot);
  const list = state.pets.gear.flatMap((g, at) => (g.slot === slot ? [{ g, at }] : []));
  const [picked, setPicked] = useState<number | null>(worn ? state.pets.gear.indexOf(worn) : null);
  const chosen = picked === null ? undefined : state.pets.gear[picked];
  const busy = !!state.jobs.active;
  const effect = (tier: number) =>
    t.skill.duel[def.by](Math.round((def.value[tier - 1] ?? 0) * 100));
  const make = (at: number | null) => {
    if (rejected(game.dispatch({ type: 'pet/gear-make', slot, at }))) return;
    if (at === null) setPicked(state.pets.gear.length);
    say({ message: `${def.emoji} ${t.gear.made(def.name)}`, celebrate: true });
  };
  const wear = (at: number, no: number | null) => {
    if (!rejected(game.dispatch({ type: 'pet/gear-wear', at, pet: no }))) onHappy();
  };
  const cost = (tier: number) => {
    const c = gearCost(data, slot, tier);
    return (
      c && (
        <div class="chips">
          {c.items.map((i) => {
            const have = itemCount(state, i.item);
            return (
              <Chip key={i.item} tone={have >= i.qty ? 'good' : 'warn'}>
                {itemEmoji(data, i.item)} {data.itemById[i.item]!.name} {Math.min(have, i.qty)}/
                {i.qty}
              </Chip>
            );
          })}
        </div>
      )
    );
  };
  const makeButton = (at: number | null, tier: number) => {
    const c = gearCost(data, slot, tier);
    return (
      c && (
        <button
          type="button"
          class="button"
          disabled={makeGearBlock(state, data, slot, at) !== null}
          onClick={() => make(at)}
          data-testid={at === null ? `gear-new-${slot}` : `gear-up-${slot}`}
        >
          {at === null
            ? t.gear.make(formatMoney(c.money))
            : t.gear.better(tier + 1, formatMoney(c.money))}
        </button>
      )
    );
  };
  const gems = data.items.filter((i) => itemCount(state, i.id) > 0 && gemGift(data, i.id));
  const gem = chosen?.gem ? gemGift(data, chosen.gem) : null;
  const wearer = chosen?.on != null ? petOf(state, data, chosen.on) : null;
  const mine = chosen?.on === pet.own.no;
  return (
    <div class="notice stack stack--tight" data-testid={`gear-${slot}`}>
      <strong>
        {def.emoji} {def.name} · {worn ? effect(worn.tier) : t.gear.bare}
      </strong>
      {list.length > 0 && (
        <Tiles label={def.name}>
          {list.map(({ g, at }) => {
            const by = g.on === null ? null : petOf(state, data, g.on);
            return (
              <Tile
                key={at}
                emoji={def.emoji}
                name={t.gear.tier(def.name, g.tier)}
                sub={by ? `${by.def.emoji} ${petName(by)}` : t.gear.free}
                tone={by ? 'up' : 'muted'}
                {...(g.gem && { badge: itemEmoji(data, g.gem) })}
                selected={at === picked}
                onPick={() => setPicked(at === picked ? null : at)}
                testId={`gear-${slot}-${at}`}
              />
            );
          })}
        </Tiles>
      )}
      {chosen && picked !== null ? (
        <>
          <span class="small">
            {effect(chosen.tier)}
            {gem && ` · ${giftText[gem.kind](Math.round(gem.value * 1000) / 1000)}`}
          </span>
          {wearer && !mine && <span class="muted small">{t.gear.wornBy(petName(wearer))}</span>}
          <button
            type="button"
            class="button button--primary"
            disabled={busy}
            onClick={() => wear(picked, mine ? null : pet.own.no)}
            data-testid={`gear-wear-${slot}`}
          >
            {mine ? t.gear.off : t.gear.on}
          </button>
          {chosen.gem ? (
            <button
              type="button"
              class="button"
              disabled={busy}
              onClick={() =>
                rejected(game.dispatch({ type: 'pet/gear-gem', at: picked, itemId: null }))
              }
              data-testid={`gear-pull-${slot}`}
            >
              {itemEmoji(data, chosen.gem)} {t.gear.pull(data.itemById[chosen.gem]!.name)}
            </button>
          ) : gems.length === 0 ? (
            <span class="muted small">💎 {t.gear.noGem}</span>
          ) : (
            <>
              <span class="small">💎 {t.gear.gem}</span>
              <Tiles label={t.gear.gem}>
                {gems.map((i) => (
                  <Tile
                    key={i.id}
                    emoji={i.emoji}
                    name={i.name}
                    count={itemCount(state, i.id)}
                    sub={gemOf(data, i.id)!.nature.name}
                    disabled={busy}
                    onPick={() =>
                      rejected(game.dispatch({ type: 'pet/gear-gem', at: picked, itemId: i.id }))
                    }
                    testId={`gear-gem-${slot}-${i.id}`}
                  />
                ))}
              </Tiles>
            </>
          )}
          {gearCost(data, slot, chosen.tier) ? (
            <>
              {cost(chosen.tier)}
              {makeButton(picked, chosen.tier)}
            </>
          ) : (
            <span class="accent small">🌟 {t.gear.best}</span>
          )}
        </>
      ) : (
        list.length < data.pets.gear.max && (
          <>
            <span class="small">{def.desc}</span>
            {cost(0)}
            {makeButton(null, 0)}
          </>
        )
      )}
    </div>
  );
}

// ── 이름과 빛깔 ──────────────────────────────────────────────

export function LookTab({ pet, data, onHappy }: Props) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { own } = pet;
  const [name, setName] = useState(petName(pet));
  const rename = () => {
    if (rejected(game.dispatch({ type: 'pet/name', pet: own.no, name }))) return;
    const now = petOf(game.getState(), data, own.no)!;
    setName(petName(now));
    onHappy();
    say(t.look.named(petName(now)));
  };
  const wear = (coat: string | null) => {
    if (!rejected(game.dispatch({ type: 'pet/coat', pet: own.no, coat }))) onHappy();
  };
  return (
    <section class="stack" data-testid="pet-care-look">
      <form
        class="pet-name"
        onSubmit={(e) => {
          e.preventDefault();
          rename();
        }}
      >
        <input
          type="text"
          maxLength={NAME_MAX}
          value={name}
          aria-label={t.look.name}
          onInput={(e) => setName(e.currentTarget.value)}
          data-testid="pet-name"
        />
        <button type="submit" class="button button--primary" data-testid="pet-rename">
          {t.look.rename}
        </button>
      </form>
      <div class="chips">
        <Chip tone="good" testId="pet-bond">
          💗 {t.look.bond(own.bond)}
        </Chip>
        {own.kin && (
          <Chip>🪺 {t.kin.of(data.petById[own.kin[0]]!.name, data.petById[own.kin[1]]!.name)}</Chip>
        )}
      </div>
      <h4 class="section-title">
        🎨 {t.look.coats} {own.coats.length}/{data.pets.coats.length}
      </h4>
      <p class="muted small">{t.look.coatHint}</p>
      <div class="coats">
        {own.coats.length > 0 && (
          <Coat
            name={t.look.plain}
            on={own.coat === null}
            onPick={() => wear(null)}
            testId="coat-none"
          />
        )}
        {data.pets.coats.map((c) =>
          own.coats.includes(c.id) ? (
            <Coat
              key={c.id}
              name={c.name}
              color={c.color}
              on={own.coat === c.id}
              onPick={() => wear(c.id)}
              testId={c.id}
            />
          ) : (
            <p key={c.id} class="coat coat--hidden" data-testid={c.id}>
              <span class="coat__dot">?</span>
              <span>{c.hint}</span>
            </p>
          ),
        )}
      </div>
    </section>
  );
}

function Coat(p: { name: string; color?: string; on: boolean; onPick(): void; testId: string }) {
  return (
    <button
      type="button"
      class="coat"
      aria-pressed={p.on}
      onClick={p.onPick}
      data-testid={p.testId}
    >
      <span class="coat__dot" style={p.color ? { background: p.color } : {}} />
      <strong>{p.name}</strong>
      {p.on && '✔'}
    </button>
  );
}

// ── 둘을 닮은 새끼 ───────────────────────────────────────────

export function KinTab({ pet, state, data, onHappy }: Props) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { bond, days } = data.pets.nest;
  const mates = petsOf(state, data).filter((p) => p.own.no !== pet.own.no && canNest(data, p));
  const [mate, setMate] = useState<number | null>(null);
  const [kind, setKind] = useState(pet.own.kind);
  const [coat, setCoat] = useState<string | null>(null);
  const [skill, setSkill] = useState<string | null>(null);
  const partner = mates.find((p) => p.own.no === mate);
  const { nest } = state.pets;
  if (petGrade(pet.def) === 'mythic') return <p class="notice">{t.kin.mythic}</p>;
  const intro = <p class="muted small">{t.kin.hint(bond, days)}</p>;
  if (nest)
    return (
      <>
        {intro}
        <p class="center" data-testid="kin-busy">
          🪺 {nest.day > state.clock.day ? t.kin.wait(nest.day - state.clock.day) : t.kin.ready}
        </p>
      </>
    );
  if (!canNest(data, pet) || mates.length === 0)
    return (
      <>
        {intro}
        <p class="notice" data-testid="kin-shy">
          {canNest(data, pet) ? t.kin.noMate : t.kin.shy(petName(pet), pet.own.bond, bond)}
        </p>
      </>
    );
  const pick = (no: number) => {
    setMate(no);
    setKind(pet.own.kind);
    setCoat(null);
    setSkill(null);
  };
  const gifts = partner && heritage(data, [pet, partner], kind);
  const wish = partner && {
    pets: [pet.own.no, partner.own.no] as [number, number],
    kind,
    coat,
    skill: skill && gifts!.skills.includes(skill) ? skill : null,
  };
  const go = () => {
    if (!wish || rejected(game.dispatch({ type: 'pet/nest', ...wish }))) return;
    onHappy();
    say({ message: `🪺 ${t.kin.made(days)}`, celebrate: true });
  };
  return (
    <section class="stack" data-testid="pet-care-kin">
      {intro}
      <h4 class="section-title">💞 {t.kin.mate}</h4>
      <Tiles label={t.kin.mate}>
        {mates.map((p) => (
          <Tile
            key={p.own.no}
            emoji={p.def.emoji}
            name={petName(p)}
            sub={`${petAttrs(data, p)
              .map((a) => attrLook(data, a).emoji)
              .join('')} ${windowText.yard.level(petLevel(data, p))}`}
            selected={p.own.no === mate}
            onPick={() => pick(p.own.no)}
            testId={`mate-${p.own.no}`}
          />
        ))}
      </Tiles>
      {partner && gifts && wish && (
        <>
          {partner.own.kind !== pet.own.kind && (
            <>
              <h4 class="section-title">🐾 {t.kin.kind}</h4>
              <Tiles label={t.kin.kind}>
                {[pet, partner].map((p) => (
                  <Tile
                    key={p.own.kind}
                    emoji={p.def.emoji}
                    name={p.def.name}
                    selected={p.own.kind === kind}
                    onPick={() => setKind(p.own.kind)}
                    testId={`young-${p.own.kind}`}
                  />
                ))}
              </Tiles>
            </>
          )}
          {gifts.coats.length > 0 && (
            <>
              <h4 class="section-title">🎨 {t.kin.coat}</h4>
              <div class="coats">
                <Coat
                  name={t.kin.nothing}
                  on={coat === null}
                  onPick={() => setCoat(null)}
                  testId="young-coat-none"
                />
                {data.pets.coats
                  .filter((c) => gifts.coats.includes(c.id))
                  .map((c) => (
                    <Coat
                      key={c.id}
                      name={c.name}
                      color={c.color}
                      on={coat === c.id}
                      onPick={() => setCoat(c.id)}
                      testId={`young-${c.id}`}
                    />
                  ))}
              </div>
            </>
          )}
          {gifts.skills.length > 0 && (
            <>
              <h4 class="section-title">🎓 {t.kin.skill}</h4>
              <Tiles label={t.kin.skill}>
                {gifts.skills.map((id) => {
                  const s = skillOf(data, id)!;
                  return (
                    <Tile
                      key={id}
                      emoji={s.emoji}
                      name={s.name}
                      selected={wish.skill === id}
                      onPick={() => setSkill(skill === id ? null : id)}
                      testId={`young-${id}`}
                    />
                  );
                })}
              </Tiles>
            </>
          )}
          <button
            type="button"
            class="button button--primary button--go"
            disabled={nestBlock(state, data, wish) !== null}
            onClick={go}
            data-testid="nest-go"
          >
            🪺 {t.kin.go}
          </button>
        </>
      )}
    </section>
  );
}

/** 마당 맨 위: 둥지가 있으면 며칠 남았는지, 다 됐으면 만나기 */
export function Nest(p: { state: GameState; data: GameData; onBorn(no: number): void }) {
  const { state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { nest } = state.pets;
  if (!nest) return null;
  const left = nest.day - state.clock.day;
  const meet = () => {
    const events = game.dispatch({ type: 'pet/meet-young' });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'pet/born');
    if (e?.type !== 'pet/born') return;
    const name = data.petById[nest.kind]!.name;
    say({ message: `🐣 ${t.kin.born(name)}`, celebrate: true });
    p.onBorn(e.pet);
  };
  return (
    <div class="notice center stack stack--tight" data-testid="pet-nest">
      <span>
        🪺 {nest.kin.map((id) => data.petById[id]!.emoji).join('💞')}{' '}
        {left > 0 ? t.kin.wait(left) : t.kin.ready}
      </span>
      {left <= 0 && (
        <button
          type="button"
          class="button button--primary button--go"
          onClick={meet}
          data-testid="nest-meet"
        >
          🐣 {t.kin.meet}
        </button>
      )}
    </div>
  );
}
