/** 펫 겨루기 터(M9-06): 셋을 골라 고수 열둘을 한 명씩 꺾어 올라간다 */
import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { masterTeam, ringPet } from '../../core/petRing';
import { petKit, skillOf } from '../../core/petSkills';
import { petName, petOf, petsOf, type Pet } from '../../core/pets';
import { nextMaster, ringBlock, ringMaster, ringTips } from '../../core/ring';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { RingMaster } from '../../data/schema';
import type { RingPlan } from '../../minigames/petring';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '../format';
import { ringText as t } from '../ringText';
import { Chip, Help, Tile, Tiles, useSay, type WindowProps } from '../village/kit';

type Ended = Extract<GameEvent, { type: 'ring/finished' }>;
const SHOWN = 9;

export function ringPlan(
  data: GameData,
  master: RingMaster,
  mine: RingPlan['setup']['mine'],
  seed: string,
  tip: string | null,
): RingPlan {
  return {
    setup: { seed, rules: data.ring.rules, master, mine, theirs: masterTeam(data, master) },
    master,
    attrs: data.pets.attrs,
    tip,
  };
}

export const ringScene = (plan: RingPlan, onFinish: (r: { won: boolean }) => void) => (
  <ScenePlayer
    key={plan.setup.seed}
    scene={(s) => s.ringMinigame}
    plan={plan}
    labels={t.labels}
    title={t.labels['title']!}
    help={t.help}
    onFinish={onFinish}
  />
);

export function RingWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [plan, setPlan] = useState<RingPlan | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const [all, setAll] = useState(false);
  const { masters, hours, team: size } = data.ring;
  const pets = petsOf(state, data)
    .map((pet) => ({ pet, might: ringPet(data, pet, petKit(state, data, pet)).might }))
    .sort((a, b) => b.might - a.might || a.pet.own.no - b.pet.own.no);
  const [picks, setPicks] = useState<number[]>(() => {
    const last = state.ring.team.filter((no) => petOf(state, data, no));
    return last.length === size ? last : pets.slice(0, size).map((p) => p.pet.own.no);
  });
  const team = picks.filter((no) => petOf(state, data, no));
  const next = nextMaster(state, data);
  const { at } = state.ring;
  const down = masters.filter((m) => state.ring.wins[m.id]);

  const play = (who: string, nos: readonly number[]) => {
    const now = game.getState();
    const mine = nos.flatMap((no) => {
      const pet = petOf(now, data, no);
      return pet ? [ringPet(data, pet, petKit(now, data, pet))] : [];
    });
    const master = ringMaster(data, who)!;
    // 데리고 나온 펫이 그사이 모두 떠났으면 겨룰 수 없다
    if (mine.length === 0) return finish({ won: false });
    setPlan(
      ringPlan(
        data,
        master,
        mine,
        `${now.meta.seed}/${now.ring.bouts}/${who}`,
        ringTips(now, data, master).at(-1) ?? null,
      ),
    );
  };
  const finish = (r: { won: boolean }) => {
    const events = game.dispatch({ type: 'ring/finish', won: r.won });
    setPlan(null);
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'ring/finished');
    if (e?.type === 'ring/finished') setEnded(e);
  };
  const goButton = (m: RingMaster, main: boolean) => {
    const block = ringBlock(state, data, m.id, team);
    return (
      <button
        type="button"
        class={`button${main ? ' button--primary button--go' : ''}`}
        disabled={!!block}
        onClick={() => {
          if (!rejected(game.dispatch({ type: 'ring/enter', who: m.id, team }))) play(m.id, team);
        }}
        data-testid={`ring-go-${m.id}`}
      >
        {block === 'unknown-pet'
          ? t.few(size)
          : block === 'not-enough-time'
            ? t.late
            : block === 'job-in-progress'
              ? t.busy
              : main
                ? t.go(hours)
                : t.again}
      </button>
    );
  };
  const attr = (id: string) => data.pets.attrs.find((a) => a.id === id)!;
  const pick = (no: number) =>
    setPicks(
      team.includes(no)
        ? team.filter((n) => n !== no)
        : [...(team.length < size ? team : team.slice(0, size - 1)), no],
    );
  const shown = all ? pets : pets.filter((p, i) => i < SHOWN || team.includes(p.pet.own.no));
  const foes = (m: RingMaster) =>
    m.pets
      .map((p) => `${data.petById[p.pet]!.emoji}${attr(p.attr).emoji}${attr(p.attr).name}`)
      .join('  ');

  return (
    <div class="stack" data-testid="ring">
      <h3 class="section-title" data-testid="ring-rung">
        🏵️ {t.rung(down.length, masters.length)}
      </h3>
      {at && (
        <button
          type="button"
          class="button button--primary button--go"
          onClick={() => play(at.who, at.team)}
          data-testid="ring-resume"
        >
          {t.resume}
        </button>
      )}
      {next ? (
        <section class="notice stack stack--tight" data-testid="ring-next">
          <small class="muted">{t.next}</small>
          <strong>{next.name}</strong>
          <span>{foes(next)}</span>
          <Tips state={state} data={data} master={next} />
          <span>
            💰 {t.purse(formatMoney(next.money))} · {skillOf(data, next.skill)!.emoji}{' '}
            {t.art(skillOf(data, next.skill)!.name)}
            {next.gift &&
              ` · ${data.itemById[next.gift.item]!.emoji} ${data.itemById[next.gift.item]!.name} ×${next.gift.qty}`}
          </span>
          {goButton(next, true)}
        </section>
      ) : (
        <p class="notice">🚩 {t.allDown}</p>
      )}
      <section class="stack stack--tight">
        <h3 class="section-title">
          {t.team} {team.length}/{size}
        </h3>
        <small class="muted">{t.teamHelp}</small>
        <Tiles label={t.team} testId="ring-team">
          {shown.map(({ pet, might }) => {
            const n = team.indexOf(pet.own.no);
            return (
              <Tile
                key={pet.own.no}
                emoji={pet.def.emoji}
                name={petName(pet)}
                sub={`${attr(pet.own.attr).emoji} ${t.power(Math.round(might))}`}
                {...(n >= 0 && { badge: `${n + 1}` })}
                selected={n >= 0}
                onPick={() => pick(pet.own.no)}
                testId={`ring-pet-${pet.own.no}`}
              />
            );
          })}
        </Tiles>
        {shown.length < pets.length && (
          <button type="button" class="button" onClick={() => setAll(true)}>
            {t.more} ({pets.length - shown.length})
          </button>
        )}
        <small>
          {t.cycle}:{' '}
          {[...data.ring.rules.cycle, data.ring.rules.cycle[0]!]
            .map((id) => `${attr(id).emoji}${attr(id).name}`)
            .join(' › ')}
        </small>
      </section>
      {down.length > 0 && (
        <section class="stack stack--tight" data-testid="ring-beaten">
          <h3 class="section-title">{t.beaten}</h3>
          {[...down].reverse().map((m) => (
            <div key={m.id} class="trait">
              <span class="trait__emoji" aria-hidden="true">
                {skillOf(data, m.skill)!.emoji}
              </span>
              <span class="stack stack--tight">
                <strong>{m.name}</strong>
                <small class="muted">{foes(m)}</small>
                <small class="muted">{m.tips.at(-1)}</small>
                {goButton(m, false)}
              </span>
            </div>
          ))}
        </section>
      )}
      <Help>
        <p>{t.helpLong}</p>
      </Help>
      {plan && ringScene(plan, finish)}
      {ended && (
        <EndDialog event={ended} state={state} data={data} onClose={() => setEnded(null)} />
      )}
    </div>
  );
}

function Tips({ state, data, master }: { state: GameState; data: GameData; master: RingMaster }) {
  const tips = ringTips(state, data, master);
  if (tips.length === 0) return <small class="muted">{t.untold}</small>;
  return (
    <small data-testid="ring-tips">
      💡 {t.tip}: {tips.join(' ')}
    </small>
  );
}

function EndDialog(p: { event: Ended; state: GameState; data: GameData; onClose(): void }) {
  const { event: e, state, data } = p;
  const master = ringMaster(data, e.who)!;
  const title = (e.won ? t.won : t.lost)(master.name);
  const nameOf = (no: number) => {
    const pet: Pet | null = petOf(state, data, no);
    return pet ? petName(pet) : '';
  };
  const art = skillOf(data, master.skill)!;
  const gift = e.gift && data.itemById[e.gift.item]!;
  return (
    <Dialog label={title} testId="ring-result" onClose={p.onClose}>
      <h2 class="dialog__title center">
        {e.won ? '🎉' : '🐾'} {title}
      </h2>
      {!e.won && (
        <p class="notice" data-testid="ring-heard">
          {e.tip ? t.heard(e.tip) : t.cheer}
        </p>
      )}
      {e.first && nameOf(e.pet) && (
        <p class="center" data-testid="ring-art">
          <span class="cook-result__emoji" aria-hidden="true">
            {art.emoji}
          </span>
          <br />
          <strong>{t.learned(nameOf(e.pet), art.name)}</strong>
          <br />
          <small class="muted">{t.others}</small>
        </p>
      )}
      {e.first && data.ring.masters.at(-1) === master && <p class="notice">{t.last}</p>}
      <div class="chips">
        {e.money > 0 && <Chip tone="good">💰 +{formatMoney(e.money)}</Chip>}
        {gift && (
          <Chip tone="good">
            {gift.emoji} {gift.name} +{e.gift!.qty}
          </Chip>
        )}
        <Chip tone="good">{t.bond(e.hearts)}</Chip>
        {e.learned.map((l) => (
          <Chip key={l.pet} tone="good">
            {t.learned(nameOf(l.pet), skillOf(data, l.skill)!.name)}
          </Chip>
        ))}
      </div>
      <button
        type="button"
        class="button button--primary"
        onClick={p.onClose}
        data-autofocus
        data-testid="ring-close"
      >
        {t.close}
      </button>
    </Dialog>
  );
}
