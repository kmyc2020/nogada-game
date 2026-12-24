/** 맛보기: 판에서 펫이 부리는 재주(M8-08e ③). 주소 `?try=pal`.
 * 펫을 고르면 그 펫이 거드는 판이 열린다. 진짜 규칙으로 판을 짜되 저장은 건드리지 않는다 */
import { useState } from 'preact/hooks';
import { addToInventory } from '../../core/inventory';
import { makeCarryPlan } from '../../core/jobs/carry';
import { makeFarmcarePlan } from '../../core/jobs/farmcare';
import { makeFishingPlan } from '../../core/jobs/fishing';
import { defaultDisplay, makeHagglePlan } from '../../core/jobs/haggle';
import { makeMiningPlan } from '../../core/jobs/mining';
import { addPet } from '../../core/pets';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData, PetDef } from '../../data';
import { ScenePlayer } from '../chunks';
import { jobText } from '../jobTexts';
import { lateText } from '../lateText';

const HOUR = 8;

/** 그 펫을 데리고 나선 하루 */
function dayWith(data: GameData, pet: PetDef, round: number) {
  const seed = seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g3';
  s.clock.day = 1 + round;
  for (const id of ['fish.rockfish', 'ore.iron', 'gem.amethyst'])
    addToInventory(s.inventory, id, 6);
  s.pets.with = [addPet(s, data, pet.id).no];
  return s;
}

function Board(p: { data: GameData; pet: PetDef; round: number; onFinish(): void }) {
  const { data, onFinish } = p;
  const { jobs } = data;
  const [state] = useState(() => dayWith(data, p.pet, p.round));
  const { day } = state.clock;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const words = (t: { title: string; helpTouch: string; helpPointer: string }) => ({
    title: t.title,
    help: touch ? t.helpTouch : t.helpPointer,
    onFinish,
  });
  switch (p.pet.play[0]!.job) {
    case jobs.carry.id: {
      const plan = makeCarryPlan(state, data, jobs.carry.errands[0]!.id, day, HOUR);
      const t = jobText.carry;
      return (
        <ScenePlayer scene={(s) => s.carryMinigame} plan={plan} labels={t.labels} {...words(t)} />
      );
    }
    case jobs.fishing.id: {
      const plan = makeFishingPlan(state, data, jobs.fishing.zones[0]!.id, day, HOUR);
      const t = jobText.fishing;
      return (
        <ScenePlayer scene={(s) => s.fishingMinigame} plan={plan} labels={t.labels} {...words(t)} />
      );
    }
    case jobs.mining.id: {
      // 단단한 돌이 섞인 층
      const plan = makeMiningPlan(state, data, jobs.mining.layers[1]!.id, day, HOUR);
      const t = jobText.mining;
      return (
        <ScenePlayer scene={(s) => s.miningMinigame} plan={plan} labels={t.labels} {...words(t)} />
      );
    }
    case jobs.farmcare.id: {
      const plan = makeFarmcarePlan(state, data, jobs.farmcare.fields[0]!.id, day, HOUR);
      const t = jobText.farmcare;
      return (
        <ScenePlayer
          scene={(s) => s.farmcareMinigame}
          plan={plan}
          labels={t.labels}
          {...words(t)}
        />
      );
    }
    default: {
      const plan = makeHagglePlan(state, data, jobs.haggle.stalls[0]!.id, day, HOUR);
      const setup = { plan, display: defaultDisplay(plan), items: data.itemById };
      const t = jobText.haggle;
      return (
        <ScenePlayer scene={(s) => s.haggleMinigame} plan={setup} labels={t.labels} {...words(t)} />
      );
    }
  }
}

export function TryPal({ data }: { data: GameData }) {
  const [pet, setPet] = useState<PetDef | null>(null);
  const [round, setRound] = useState(0);
  const back = () => {
    setPet(null);
    setRound(round + 1);
  };
  if (pet) return <Board data={data} pet={pet} round={round} onFinish={back} />;
  const t = lateText.tryPal;
  return (
    <main class="try-pal">
      <h1>{t.title}</h1>
      <p class="muted small">{t.note}</p>
      {data.pets.pets.map((p) => (
        <button
          key={p.id}
          type="button"
          class="button"
          onClick={() => setPet(p)}
          data-testid={p.id}
        >
          <strong>
            {p.emoji} {p.name} ·{' '}
            {Object.values(data.jobs).find((j) => j.id === p.play[0]!.job)!.name}
          </strong>
          <span class="small">{p.play[0]!.desc}</span>
        </button>
      ))}
      <button
        type="button"
        class="button button--primary"
        onClick={() => location.assign(location.pathname)}
      >
        {lateText.tryField.back}
      </button>
    </main>
  );
}
