/** 눈마루 온천(M9-04 ④): 펫과 몸을 담그고 이웃의 이야기를 듣는다. 돈도 상도 시간도 없이 쉬는 곳 */
import { useState } from 'preact/hooks';
import { petLook, petName, petOf, soarOf } from '../../core/pets';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { withJosa } from '../format';
import { spaText as t, STORIES } from '../spaText';
import { useSay, type WindowProps } from '../village/kit';

/** 한 탕에 드는 만큼 */
const CREW = 5;

export function SpaWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [soaking, setSoaking] = useState(false);
  const { spa } = state.pets;
  const story = STORIES[spa % STORIES.length]!;
  const guest = data.neighbors.people.find((p) => p.id === story.who)!;
  const crew = [
    ...state.pets.with.map((no) => petOf(state, data, no)),
    soarOf(state, data),
  ].flatMap((p) => p ?? []);
  const inside = crew.slice(0, CREW);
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
            story: story.lines,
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
