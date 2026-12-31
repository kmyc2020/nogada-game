/**
 * 언 강과 얼음 동굴(M9-61 나, M9-62 나): 진짜 내 무기와 싸움 펫으로 얼음 위의 싸움.
 * 이기면 다음 판이 열리고, 곰과 박쥐는 하루 한 번 저희가 모은 것을 준다. 둘을 다 이기면 강 밑의 큰 빙어가 나온다
 */
import { useState } from 'preact/hooks';
import { knewPet, petName, petOf, soarOf } from '../../core/pets';
import { seedToString } from '../../core/rng';
import {
  bellyAt,
  KIT_PET,
  lastRoom,
  riverFish,
  riverOpen,
  riverTold,
  riverWins,
} from '../../core/river';
import { riverKit, type RiverKit } from '../../core/riverKit';
import { RIVER_ROOMS, type IceSite, type RiverRoom } from '../../data/river';
import { useGameContext } from '../../store/useGame';
import { bellyText } from '../bellyText';
import { caveText } from '../caveText';
import { ScenePlayer } from '../chunks';
import { withHow, withOne } from '../howText';
import { iceText } from '../iceText';
import { smeltText } from '../smeltText';
import { useSay, type WindowProps } from '../village/kit';

const t = iceText.river;
/** 능선은 제 창(ridge.tsx)이 있다 */
type Site = Exclude<IceSite, 'ridge'>;
type Step = { site: Site; room: RiverRoom };
/** 곳마다 다른 글. 나머지 글은 함께 쓴다 */
const AT = {
  river: { text: iceText, how: 'ice', pic: '🐻', name: iceText.room, words: t.words },
  cave: { text: caveText, how: 'cave', pic: '🦇', name: caveText.room, words: caveText.words },
  smelt: {
    text: smeltText,
    how: 'smelt',
    pic: '🐟',
    name: () => smeltText.title,
    words: smeltText.words,
  },
} as const;
const newSeed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const steps = (site: Site): Step[] => RIVER_ROOMS.map((room) => ({ site, room }));
const HERE = {
  river: [...steps('river'), { site: 'smelt', room: 0 } as const],
  cave: steps('cave'),
};

export const RiverWindow = (props: WindowProps) => <IceWindow {...props} here="river" />;
export const CaveWindow = (props: WindowProps) => <IceWindow {...props} here="cave" />;

function IceWindow({ state, data, here }: WindowProps & { here: 'river' | 'cave' }) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [play, setPlay] = useState<
    | (Step & {
        seed: string;
        kit: RiverKit;
        labels: Readonly<Record<string, string>>;
      })
    | null
  >(null);
  /** 큰 빙어에게 삼켜졌다(M9-62e). 담비를 구한 뒤로는 함께 삼켜져 마지막 방만 */
  const [belly, setBelly] = useState<{ from: RiverRoom; seed: string; teach: boolean } | null>(
    null,
  );
  const kit = riverKit(state, data);
  const pup = kit?.mates.find((m) => m.def.pup)?.def.pup;
  const names = (kit?.mates ?? []).flatMap(({ no }) => {
    const pet = petOf(state, data, no) ?? soarOf(state, data);
    return pet ? [petName(pet)] : [];
  });
  const swallow = () => {
    const again = knewPet(state, KIT_PET);
    const at = bellyAt(state);
    const from = (at ?? (again ? 2 : 0)) as RiverRoom;
    setBelly({ from, seed: newSeed(), teach: !again && at === null });
    if (at === null) game.dispatch({ type: 'river/gulped', room: from });
  };
  const go = ({ site, room }: Step) => {
    if (!kit) return;
    if (site === 'smelt' && bellyAt(state) !== null) return swallow();
    const { text, how } = AT[site];
    const alone = kit.mates.length === 0 && { 'tip.saved': t.aloneSaved };
    const labels = { ...text.labels, ...alone };
    // 큰 빙어는 고비 둘을 이어서 하니 설명도 다 깐다
    const some =
      site === 'smelt' ? [''] : [`${how}.${room}`, ...(room === 2 ? AT[site].words.how : [])];
    setPlay({
      site,
      room,
      kit,
      seed: newSeed(),
      labels: riverTold(state, room, site) ? labels : withOne(labels, how, some),
    });
    game.dispatch({ type: 'river/start', site, room });
  };
  const won = ({ site, room }: Step) => {
    const e = game
      .dispatch({ type: 'river/won', site, room })
      .find((x) => x.type === 'river/prize');
    if (!e) return;
    const { words, name } = AT[site];
    say(
      e.kit
        ? smeltText.words.kit
        : e.full
          ? t.full
          : e.item
            ? words.got(data.itemById[e.item]!.name)
            : !e.first
              ? words.again
              : room === lastRoom(site)
                ? words.first
                : t.open(name(room + 1)),
    );
  };
  const { words } = AT[here];
  return (
    <div class="stack center" data-testid={here}>
      <p class="notice">{riverWins(state, 2, here) > 0 ? words.friend : words.intro}</p>
      <p class="muted small">
        {!kit ? t.unarmed : names.length > 0 ? t.with(names.join(', ')) : t.alone}
      </p>
      {kit?.resting.soul && <p class="muted small">{t.rest.soul}</p>}
      {kit?.resting.evo && <p class="muted small">{t.rest.evo}</p>}
      {kit?.resting.body && <p class="muted small">{t.rest.body}</p>}
      {HERE[here].map((step) => {
        const { site, room } = step;
        const { text, pic, name, words: w } = AT[site];
        const open = riverOpen(state, room, site);
        const wins = riverWins(state, room, site);
        const last = room === lastRoom(site);
        const gift = last && wins > 0 ? riverFish(state, site) : null;
        return (
          <button
            key={site + room}
            type="button"
            class={`button ${open && wins === 0 ? 'button--primary' : ''}`}
            style={{ flexDirection: 'column', gap: 2 }}
            disabled={!open || !kit}
            onClick={() => go(step)}
            data-testid={`${site}-${room + 1}`}
          >
            <span>
              {last ? pic : '🧊'} {name(room)}
            </span>
            <span class="small">
              {!open
                ? w.shut
                : site === 'smelt' && bellyAt(state) !== null
                  ? smeltText.words.inside
                  : last && wins > 0
                    ? gift
                      ? t.fish(data.itemById[gift]!.name)
                      : w.eaten
                    : wins > 0
                      ? t.won
                      : last
                        ? w.sub
                        : text.labels[`room.${room}.sub`]}
            </span>
          </button>
        );
      })}
      {belly && (
        <ScenePlayer
          scene={(s) => s.bellyMinigame}
          plan={{ from: belly.from, seed: belly.seed, ...(pup && { pup }) }}
          labels={withHow(bellyText.labels, 'belly', belly.teach)}
          title={bellyText.title}
          help={bellyText.help}
          fluid
          onFinish={({ won: out, passed }) => {
            setBelly(null);
            if (out) won({ site: 'smelt', room: 0 });
            else if (passed > 0)
              game.dispatch({
                type: 'river/gulped',
                room: Math.min(2, belly.from + passed) as RiverRoom,
              });
          }}
        />
      )}
      {play && (
        <ScenePlayer
          scene={(s) => s.hordeMinigame}
          plan={{
            seed: play.seed,
            from: play.room,
            only: play.site !== 'smelt',
            ice: play.kit,
            smelt: play.site === 'smelt',
            cave: play.site === 'cave',
          }}
          labels={play.labels}
          title={AT[play.site].text.title}
          help={play.kit.mates.length > 0 ? AT[play.site].text.help : t.aloneHelp}
          fluid
          onFinish={({ won: done }) => {
            setPlay(null);
            if (!done) return;
            if (play.site === 'smelt') swallow();
            else won(play);
          }}
        />
      )}
    </div>
  );
}
