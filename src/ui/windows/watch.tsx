/** 밤 망루(M9-20c): 그믐마다 이웃과 펫을 세워 몰려오는 것을 막는다. 연습은 언제든 */
import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { petName, petOf, petsOf } from '../../core/pets';
import type { GameState } from '../../core/state';
import type { Helper } from '../../core/watch';
import {
  giveBlock,
  givenNow,
  nextNight,
  stockOf,
  watchBlock,
  watchLevel,
  watchNeighbors,
  watchPower,
  type WatchTeam,
} from '../../core/watchNight';
import type { GameData } from '../../data';
import type { FairResult, WatchPlan } from '../../minigames/fair';
import type { WatchFace } from '../../minigames/fair/watch';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { fairText, watchText as t } from '../fairText';
import { formatMoney } from '../format';
import { Chip, Help, Tile, Tiles, useSay, type WindowProps } from '../village/kit';

type Ended = Extract<GameEvent, { type: 'watch/finished' }>;
const SHOWN = 6;

/** 이웃 하나의 재주와 생김새 */
export function neighborHelper(data: GameData, who: string): [Helper, WatchFace] {
  const h = data.watch.helpers.find((x) => x.who === who)!;
  const { name, emoji, look } = data.neighbors.people.find((n) => n.id === who)!;
  return [
    { id: who, help: h.help, power: 0 },
    { name, emoji, look, desc: h.desc },
  ];
}
export const petHelper = (
  id: string,
  name: string,
  emoji: string,
  power: number,
): [Helper, WatchFace] => [
  { id, help: 'pet', power },
  { name, emoji, look: null, desc: t.petDesc(power) },
];

export function watchPlan(
  data: GameData,
  level: number,
  night: number,
  seed: string,
  prep: number,
  team: readonly [Helper, WatchFace][],
): WatchPlan {
  return {
    kind: 'watch',
    night,
    setup: {
      seed,
      level: data.watch.levels[level]!,
      foes: data.watch.foes,
      helpers: team.map(([h]) => h),
      prep,
    },
    faces: Object.fromEntries(team.map(([h, face]) => [h.id, face])),
  };
}

export const watchScene = (plan: WatchPlan, onFinish: (r: FairResult) => void) => (
  <ScenePlayer
    key={plan.setup.seed}
    scene={(s) => s.fairMinigame}
    plan={plan}
    labels={fairText.labels}
    title={fairText.labels['title.watch']!}
    help={
      window.matchMedia('(pointer: coarse)').matches ? fairText.help.touch : fairText.help.pointer
    }
    onFinish={onFinish}
  />
);

/** 이번 밤에 오는 것들 */
export function FoeChips({ data, level }: { data: GameData; level: number }) {
  const { come, boss } = data.watch.levels[level]!;
  const all = [...come, ...(boss ? [{ foe: boss, count: 1 }] : [])];
  return (
    <div class="chips" data-testid="watch-foes">
      {all.map(({ foe, count }) => (
        <Chip key={foe}>
          {data.watch.foes[foe].emoji} {data.watch.foes[foe].name} {count}
        </Chip>
      ))}
    </div>
  );
}

const toggle = <T,>(list: readonly T[], x: T, max: number): T[] =>
  list.includes(x)
    ? list.filter((y) => y !== x)
    : [...(list.length < max ? list : list.slice(1)), x];

export function WatchWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [playing, setPlaying] = useState<{ plan: WatchPlan; practice: boolean } | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const { watch } = data;
  const met = watchNeighbors(state, data);
  const owned = petsOf(state, data).sort(
    (a, b) => watchPower(b) - watchPower(a) || a.own.no - b.own.no,
  );
  const [team, setTeam] = useState<WatchTeam>(() => {
    const last = state.watch.team;
    const pets = last.pets.filter((no) => petOf(state, data, no));
    return {
      neighbors: last.neighbors.length
        ? last.neighbors
        : met.slice(0, watch.neighbors).map((h) => h.who),
      pets: pets.length ? pets : owned.slice(0, watch.pets).map((p) => p.own.no),
    };
  });
  const level = watchLevel(state, data);
  const { money, prize } = watch.levels[level]!;
  const fresh = state.watch.wins <= level;
  const left = nextNight(data, state.clock.day) - state.clock.day;
  const given = givenNow(state, data);
  const { at } = state.watch;
  const shown = owned.filter((p, i) => i < SHOWN || team.pets.includes(p.own.no));

  const play = (who: WatchTeam, practice: boolean) => {
    const now: GameState = game.getState();
    const pets = who.pets.flatMap((no) => petOf(now, data, no) ?? []);
    setPlaying({
      practice,
      plan: watchPlan(
        data,
        watchLevel(now, data),
        now.watch.wins + 1,
        practice ? `practice/${Math.random()}` : `${now.meta.seed}/${now.watch.tries}/watch`,
        watch.prep + givenNow(now, data),
        [
          ...who.neighbors.map((id) => neighborHelper(data, id)),
          ...pets.map((p) => petHelper(`pet.${p.own.no}`, petName(p), p.def.emoji, watchPower(p))),
        ],
      ),
    });
  };
  const finish = (r: FairResult) => {
    const practice = playing?.practice;
    setPlaying(null);
    if (practice) return;
    const events = game.dispatch({ type: 'watch/finish', lights: r.won ? (r.lights ?? 0) : 0 });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'watch/finished');
    if (e?.type === 'watch/finished') setEnded(e);
  };
  const block = watchBlock(state, data, team);
  const giving = giveBlock(state, data);
  const items = watch.give
    .map((g) => {
      const { emoji, name } = data.itemById[g.item]!;
      return `${emoji} ${name} ${stockOf(state, g.item)}/${g.qty}`;
    })
    .join(', ');

  return (
    <div class="stack" data-testid="watch">
      <h3 class="section-title" data-testid="watch-when">
        🌑 {t.coming(left)}
      </h3>
      {at && (
        <button
          type="button"
          class="button button--primary button--go"
          onClick={() => play(at, false)}
          data-testid="watch-resume"
        >
          {t.resume}
        </button>
      )}
      <section class="notice stack stack--tight">
        <strong>{t.night(state.watch.wins + 1)}</strong>
        <small class="muted">{t.foes}</small>
        <FoeChips data={data} level={level} />
        {fresh && (
          <span>
            💰 {t.prize(formatMoney(money))} · {prize.emoji} {t.prizeRoom(prize.name)}
          </span>
        )}
      </section>
      <section class="stack stack--tight">
        <h3 class="section-title">🤝 {t.neighbors(watch.neighbors)}</h3>
        {met.length === 0 && <p class="muted">{t.noNeighbors}</p>}
        <NeighborPick
          data={data}
          ids={met.map((h) => h.who)}
          picked={team.neighbors}
          onPick={(neighbors) => setTeam({ ...team, neighbors })}
        />
      </section>
      <section class="stack stack--tight">
        <h3 class="section-title">🐾 {t.pets(watch.pets)}</h3>
        {owned.length === 0 ? (
          <p class="muted">{t.noPets}</p>
        ) : (
          <Tiles label={t.pets(watch.pets)}>
            {shown.map((p) => (
              <Tile
                key={p.own.no}
                emoji={p.def.emoji}
                name={petName(p)}
                sub={t.power(watchPower(p))}
                selected={team.pets.includes(p.own.no)}
                onPick={() => setTeam({ ...team, pets: toggle(team.pets, p.own.no, watch.pets) })}
                testId={`watch-pet-${p.own.no}`}
              />
            ))}
          </Tiles>
        )}
      </section>
      <section class="stack stack--tight">
        <h3 class="section-title" data-testid="watch-prep">
          🪵 {t.prep(watch.prep + given)}
        </h3>
        <button
          type="button"
          class="button"
          disabled={!!giving}
          onClick={() => rejected(game.dispatch({ type: 'watch/give' }))}
          data-testid="watch-give"
        >
          {giving === 'nothing-here'
            ? t.giveFar
            : giving === 'already-done'
              ? t.giveFull
              : t.give(items)}
        </button>
      </section>
      {!at && (
        <button
          type="button"
          class="button button--primary button--go"
          disabled={!!block}
          onClick={() => {
            if (!rejected(game.dispatch({ type: 'watch/enter', ...team }))) play(team, false);
          }}
          data-testid="watch-go"
        >
          {left > 0
            ? t.notToday(left)
            : block === 'already-done'
              ? t.doneToday
              : block === 'too-early'
                ? t.early(watch.fromHour)
                : block === 'not-enough-time'
                  ? t.late
                  : block === 'job-in-progress'
                    ? t.busy
                    : t.go(watch.hours)}
        </button>
      )}
      <button
        type="button"
        class="button"
        onClick={() => play(team, true)}
        data-testid="watch-practice"
      >
        {t.practice}
      </button>
      <small class="muted">{t.practiceNote}</small>
      <Help>
        <p>{t.help}</p>
      </Help>
      {playing && watchScene(playing.plan, finish)}
      {ended && <EndDialog event={ended} data={data} onClose={() => setEnded(null)} />}
    </div>
  );
}

export function NeighborPick(p: {
  data: GameData;
  ids: readonly string[];
  picked: readonly string[];
  onPick(ids: string[]): void;
}) {
  const { data, picked } = p;
  return (
    <>
      <Tiles label={t.neighbors(data.watch.neighbors)}>
        {p.ids.map((id) => {
          const [, face] = neighborHelper(data, id);
          return (
            <Tile
              key={id}
              emoji={face.emoji}
              name={face.name}
              selected={picked.includes(id)}
              onPick={() => p.onPick(toggle(picked, id, data.watch.neighbors))}
              testId={`watch-who-${id}`}
            />
          );
        })}
      </Tiles>
      {picked.map((id) => {
        const [, face] = neighborHelper(data, id);
        return (
          <small key={id}>
            {face.emoji} <strong>{face.name}</strong> {face.desc}
          </small>
        );
      })}
    </>
  );
}

function EndDialog(p: { event: Ended; data: GameData; onClose(): void }) {
  const { event: e, data } = p;
  const { levels } = data.watch;
  const { prize } = levels[e.level]!;
  const title = e.won ? t.wonTitle : t.lostTitle;
  const names = e.neighbors.map((id) => neighborHelper(data, id)[1].name).join(', ');
  return (
    <Dialog label={title} testId="watch-result" onClose={p.onClose}>
      <h2 class="dialog__title center">
        {e.won ? '🌅' : '🌑'} {title}
      </h2>
      {!e.won && <p class="notice">{t.lostNote}</p>}
      {e.first && (
        <p class="center" data-testid="watch-prize">
          <span class="cook-result__emoji" aria-hidden="true">
            {prize.emoji}
          </span>
          <br />
          <strong>{t.room(prize.name)}</strong>
        </p>
      )}
      <div class="chips">
        {e.won && <Chip tone="good">🏮 {t.lights(e.lights)}</Chip>}
        {e.money > 0 && <Chip tone="good">💰 +{formatMoney(e.money)}</Chip>}
        {names && <Chip tone="good">💗 {t.hearts(names)}</Chip>}
      </div>
      {e.first && <p class="notice">{e.level === levels.length - 1 ? t.last : t.harder}</p>}
      <button
        type="button"
        class="button button--primary"
        onClick={p.onClose}
        data-autofocus
        data-testid="watch-close"
      >
        {t.close}
      </button>
    </Dialog>
  );
}
