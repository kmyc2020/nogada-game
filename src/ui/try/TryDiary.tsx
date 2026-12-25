/** 맛보기: 그림일기(M9-50a). 주소 `?try=diary`. 서른 장이 저마다 다른 철·날씨·옷·펫으로 차 있다 */
import { useMemo, useState } from 'preact/hooks';
import { DIARY_IDS } from '../../core/diary';
import type { DiaryPage } from '../../core/diaryState';
import { rarityOf } from '../../core/rarity';
import { createInitialState } from '../../core/state';
import { weatherOn } from '../../core/world';
import type { GameData } from '../../data';
import { diaryText as t } from '../diaryText';
import { DiaryView } from '../windows/diary';

/** 장마다 그럴듯한 처음 것 */
function firstThings(data: GameData): Record<string, string> {
  const fine = data.items.find((i) => i.category === 'fish' && rarityOf(data, i.id));
  return {
    catch: 'fish.goby',
    ...(fine && { big: fine.id }),
    mine: 'ore.iron',
    harvest: data.farm.crops[0]!.item,
    craft: 'craft.dried_mackerel',
    dish: 'meal.sea_stew',
    grade: data.grades[1]!.id,
    path: data.fields.fields[0]!.id,
    boss: data.jobs.explore.sites[0]!.id,
    pet: 'pet.puppy',
    grown: 'pet.firebird',
    travel: data.regions[1]!.id,
    shop: data.shop.spots[0]!.id,
    worker: data.workers.people[0]!.id,
    friend: 'neighbor.dallae',
    birthday: 'neighbor.noeul',
    fete: data.fete.list[0]!.id,
    fair: data.fair.contests[0]!.id,
    inn: data.inn.rivals[0]!.id,
    lord: data.jobs.fishing.lords[0]!.zone,
    legend: data.legends.legends[0]!.item,
  };
}

export function TryDiary({ data }: { data: GameData; fieldId?: string | null }) {
  const [faded, setFaded] = useState(false);
  const state = useMemo(() => {
    const s = createInitialState(data, { seed: 'try-diary', now: 0 });
    const things = firstThings(data);
    const sets = data.outfits;
    DIARY_IDS.forEach((id, i) => {
      const day = 2 + i * 5;
      const set = sets[i % (sets.length + 2)]?.id ?? null;
      const pets = data.pets.pets;
      const page: DiaryPage = {
        day,
        hour: 8 + ((i * 3) % 11),
        weather: weatherOn(data, s.meta, day).id,
        region: s.player.regionId,
        what: things[id],
        wear: [set, set, set],
        pets: [0, 1].slice(0, i % 3).map((k) => ({
          kind: pets[(i * 3 + k * 5) % pets.length]!.id,
          form: i > 20 ? 1 : 0,
          coat: null,
        })),
      };
      s.diary.pages[id] = page;
    });
    return s;
  }, [data]);
  const old = useMemo(() => {
    const s = structuredClone(state);
    s.diary.pages = {};
    Object.assign(s.stats, {
      'caught.fish.goby': 3,
      'mined.ore.iron': 2,
      'rounds.job.carry': 1,
      'rounds.job.haggle': 1,
      'quests.completed': 1,
    });
    s.note.found = ['note'];
    s.watch.wins = 1;
    return s;
  }, [state]);
  return (
    <main class="try-pal">
      <h1>{t.try.title}</h1>
      <p class="muted small">{t.try.note}</p>
      <button type="button" class="button" onClick={() => setFaded(!faded)} data-testid="try-faded">
        {faded ? t.try.fresh : t.try.faded}
      </button>
      <DiaryView key={String(faded)} state={faded ? old : state} data={data} />
    </main>
  );
}
