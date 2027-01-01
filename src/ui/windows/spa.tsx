/** 눈마루 온천(M9-04 ④): 펫과 몸을 담그거나 얼음 알까기를 한다 */
import { useState } from 'preact/hooks';
import { flickFoes, flickPrize, flickStones } from '../../core/flick';
import { flickData } from '../../data/flick';
import { seedToString } from '../../core/rng';
import type { FlickPlan } from '../../minigames/flick';
import { flickText as ft } from '../flickText';
import { withHow } from '../howText';
import { petLook, petName, petOf, soarOf } from '../../core/pets';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { closer } from '../dallaeText';
import { withJosa } from '../format';
import { spaText as t, STORIES } from '../spaText';
import { useSay, type WindowProps } from '../village/kit';

/** 한 탕에 드는 만큼 */
const CREW = 5;

export function SpaWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [soaking, setSoaking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [match, setMatch] = useState<{
    plan: FlickPlan;
    labels: Readonly<Record<string, string>>;
  } | null>(null);
  const { spa } = state.pets;
  const story = STORIES[spa % STORIES.length]!;
  const guest = data.neighbors.people.find((p) => p.id === story.who)!;
  const crew = [
    ...state.pets.with.map((no) => petOf(state, data, no)),
    soarOf(state, data),
  ].flatMap((p) => p ?? []);
  const inside = crew.slice(0, CREW);
  if (choosing)
    return (
      <div class="stack center" data-testid="flick-choose">
        <p class="notice">{ft.choose}</p>
        {flickFoes(state).map(({ id, stone }, from) => {
          const { first, item } = flickPrize(state, id);
          return (
            <button
              key={id}
              type="button"
              class="button"
              style={{ flexDirection: 'column', gap: 2 }}
              data-testid={`flick-${id}`}
              onClick={() => {
                const won = flickStones(state);
                const firstPick = won.length > 0 && !state.stats['flick.picked'];
                const labels = withHow(
                  ft.labels,
                  'flick',
                  firstPick || !state.stats['flick.played'],
                );
                setMatch({
                  plan: {
                    from,
                    seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
                    won,
                    only: true,
                  },
                  labels: {
                    ...labels,
                    ...(firstPick && state.stats['flick.played']
                      ? { 'how.pull': '', 'how.pull.pc': '' }
                      : {}),
                    next: ft.next,
                    rematch: first ? '' : item ? ft.daily(data.itemById[item]!.name) : ft.received,
                  },
                });
                game.dispatch({ type: 'flick/start' });
              }}
            >
              <span>
                {ft.labels[id]} · {ft.labels[id + '.way']}
              </span>
              <span class="small">
                {first
                  ? ft.first + ' ' + ft.labels[stone]
                  : item
                    ? ft.daily(data.itemById[item]!.name)
                    : ft.received}
              </span>
            </button>
          );
        })}
        <button type="button" class="button" onClick={() => setChoosing(false)}>
          {ft.back}
        </button>
        {match && (
          <ScenePlayer
            scene={(s) => s.flickMinigame}
            plan={match.plan}
            labels={match.labels}
            title={ft.title}
            help={ft.help}
            fluid
            onFinish={({ victory }) => {
              setMatch(null);
              if (!victory) return;
              const { id, stone } = flickData.foes[match.plan.from]!;
              const e = game
                .dispatch({ type: 'flick/won', id })
                .find((e) => e.type === 'flick/prize');
              setChoosing(false);
              if (e)
                say(
                  e.first
                    ? ft.got(ft.labels[stone]!)
                    : e.full
                      ? ft.full
                      : e.item
                        ? ft.got(data.itemById[e.item]!.name)
                        : ft.win,
                );
            }}
          />
        )}
      </div>
    );
  return (
    <div class="stack" data-testid="spa">
      <p class="notice center">{t.intro}</p>
      <p class="center">
        {guest.emoji} {t.tonight(withJosa(guest.name, '이', '가'))}
      </p>
      <p class="center muted small">
        {inside.length > 0 ? t.with(inside.map(petName).join(', ')) : t.alone}
      </p>
      <button
        type="button"
        class="button button--primary button--go"
        onClick={() => setSoaking(true)}
        data-testid="spa-go"
      >
        {t.go}
      </button>
      <button
        type="button"
        class="button"
        data-testid="flick-open"
        onClick={() => setChoosing(true)}
      >
        🧊 {ft.open}
      </button>
      <p class="center muted small" data-testid="spa-heard">
        💬 {t.heard(spa, STORIES.length)}
      </p>
      {soaking && (
        <ScenePlayer
          scene={(s) => s.spaMinigame}
          plan={{
            pets: inside.map((p) => ({
              look: petLook(data, p),
              name: petName(p),
              sound: p.def.sound,
            })),
            guest: { name: guest.name, look: guest.look },
            story: story.lines.map((x) => closer(state, x)),
            night: state.clock.hour >= 18,
          }}
          labels={t.labels}
          title={t.title}
          help={window.matchMedia('(pointer: coarse)').matches ? t.helpTouch : t.helpPointer}
          onFinish={({ heard }) => {
            setSoaking(false);
            if (heard) game.dispatch({ type: 'spa/heard' });
            say(t.bye);
          }}
        />
      )}
    </div>
  );
}
