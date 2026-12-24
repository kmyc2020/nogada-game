/** 맛보기: 내 가게에서 손님 맞기(M9-30a). 주소 `?try=shop`. 까다로운 손님 셋이 섞여 온다 */
import { useState } from 'preact/hooks';
import { addToInventory } from '../../core/inventory';
import {
  defaultDisplay,
  guestMeetings,
  makeHagglePlan,
  replayHaggle,
} from '../../core/jobs/haggle';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { HaggleSetup } from '../../minigames/haggle';
import { ScenePlayer } from '../chunks';
import { fairText } from '../fairText';
import { guestLines, guestText } from '../guestText';
import { jobText } from '../jobTexts';

const GOODS = ['fish.red_seabream', 'ore.gold', 'gem.amethyst', 'fish.rockfish', 'ore.iron'];

function setupOf(data: GameData, known: boolean): HaggleSetup {
  const seed = seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g3';
  s.shop.spotId = 'spot.naru_main';
  const { fussy } = data.jobs.haggle.params;
  // 여덟 사람이 다 올 수 있게, 버릇을 듣고 하면 만난 적 있는 사람들로
  for (const g of fussy.guests)
    s.guests.notes[g.id] = { met: known ? fussy.habitAt : 0, hits: 0, seen: [] };
  for (const g of fussy.guests.slice(0, fussy.guests.length - fussy.pool))
    if (known) s.guests.notes[g.id]!.hits = fussy.regularAt;
  for (const id of GOODS) addToInventory(s.inventory, id, 6);
  const plan = makeHagglePlan(s, data, 'stall.shop_main', 2, 10);
  return { plan, display: defaultDisplay(plan), items: data.itemById };
}

export function TryShop({ data }: { data: GameData; fieldId?: string | null }) {
  const [setup, setSetup] = useState<HaggleSetup | null>(null);
  const [last, setLast] = useState<{ hits: number; met: number } | null>(null);
  const t = jobText.haggle;
  if (setup)
    return (
      <ScenePlayer
        scene={(s) => s.haggleMinigame}
        plan={setup}
        labels={t.labels}
        title={guestText.try.title}
        help={window.matchMedia('(pointer: coarse)').matches ? t.helpTouch : t.helpPointer}
        onFinish={(r) => {
          const replay = replayHaggle(setup.plan, r);
          const met = replay.ok ? guestMeetings(replay.session) : [];
          setLast({ hits: met.filter((m) => m.hit).length, met: met.length });
          setSetup(null);
        }}
      />
    );
  return (
    <main class="try-pal">
      <h1>{guestText.try.title}</h1>
      <p class="muted small">{guestText.try.note}</p>
      <p class="small">{guestText.note}</p>
      {last && (
        <p class="notice" role="status">
          🎯 {guestText.try.last(last.hits, last.met)}
        </p>
      )}
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          onClick={() => setSetup(setupOf(data, false))}
          data-testid="shop-try"
        >
          {guestText.try.go}
        </button>
        <button type="button" class="button" onClick={() => setSetup(setupOf(data, true))}>
          {guestText.try.known}
        </button>
      </div>
      <details>
        <summary>{guestText.try.habits}</summary>
        {data.jobs.haggle.params.fussy.guests.map((g) => (
          <p key={g.id} class="small">
            {g.emoji} <b>{g.name}</b>: {guestLines[g.id]!.habit}
          </p>
        ))}
      </details>
      <button
        type="button"
        class="button button--primary"
        onClick={() => location.assign(location.pathname)}
      >
        {fairText.try.back}
      </button>
    </main>
  );
}
