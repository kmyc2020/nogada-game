/** 도감(M6-06): 손에 넣은 물건·친구·우두머리를 그림으로 모은다. 못 찾은 것은 어디로 가면 되는지 알려 준다 */
import { useState } from 'preact/hooks';
import { collectibles, collection, isFound, itemSources } from '../../core/collection';
import { knewPet } from '../../core/pets';
import type { GameState } from '../../core/state';
import type { GameData, PetDef } from '../../data';
import type { ExploreSite } from '../../data/schema';
import { lateText } from '../lateText';
import { PinButton } from './PinNote';
import { bossName, Chip, Detail, itemEmoji, lotGrade, Meter, Tile, Tiles } from './kit';

const t = lateText.collection;

/** 이 동물을 만나는 곳, 또는 이기면 따라오는 정예들 */
const petFrom = (
  data: GameData,
  { meet, from, rescue }: PetDef,
): { emoji: string; name: string }[] =>
  rescue
    ? [{ emoji: '🐟', name: rescue.hint }]
    : meet
      ? [data.trailById[meet.site]!]
      : (from?.foes ?? []).map((id) => data.combat.enemies.find((e) => e.id === id)!);

export function CollectionBook({ state, data }: { state: GameState; data: GameData }) {
  const [picked, setPicked] = useState<string | null>(null);
  const book = collection(state, data);
  const items = collectibles(data);
  const { sites } = data.jobs.explore;
  const groups = Object.entries(data.market.categories)
    .map(([id, c]) => ({ id, name: c.name, items: items.filter((i) => i.category === id) }))
    .filter((g) => g.items.length > 0);
  const percent = Math.floor(book.ratio * 100);
  const pick = (id: string) => () => setPicked(picked === id ? null : id);
  /** 고른 칸의 이름과 만날 수 있는 곳. 못 찾은 것도 어디로 가면 되는지는 보인다 */
  const detail = (
    id: string,
    have: boolean,
    of: { emoji: string; name: string },
    from: { emoji: string; name: string }[],
  ) =>
    picked === id && (
      <Detail
        key={`detail-${id}`}
        emoji={have ? of.emoji : '❔'}
        title={have ? of.name : t.unknown}
        testId="collection-item"
      >
        <div class="chips">
          {from.map((s) => (
            <Chip key={s.emoji + s.name}>
              {s.emoji} {s.name}
            </Chip>
          ))}
        </div>
        {data.petById[id] && <PinButton pin={{ kind: 'pet', id }} />}
      </Detail>
    );
  const bossOf = (site: ExploreSite) => ({
    emoji: data.combat.enemies.find((e) => e.id === site.boss.foe)?.emoji ?? '👑',
    name: bossName(data, site.id),
  });
  return (
    <div class="stack" data-testid="collection">
      <p class="center">
        <strong class="big" data-testid="collection-rate">
          {t.percent(percent)}
        </strong>
      </p>
      <Meter value={percent} max={100} label={t.title} tone="good" />
      <section class="stack stack--tight">
        <h3 class="section-title">
          👑 {t.bosses} {t.of(book.bosses.found, book.bosses.total)}
        </h3>
        <Tiles label={t.bosses}>
          {sites.map((site) => {
            const won = (state.explore[site.id]?.wins ?? 0) > 0;
            const boss = bossOf(site);
            return (
              <Tile
                key={site.id}
                emoji={won ? boss.emoji : '❔'}
                name={won ? boss.name : site.name}
                tone={won ? 'up' : 'muted'}
                selected={picked === site.id}
                onPick={pick(site.id)}
              />
            );
          })}
        </Tiles>
        {sites.map((s) => detail(s.id, (state.explore[s.id]?.wins ?? 0) > 0, bossOf(s), [s]))}
      </section>
      <section class="stack stack--tight">
        <h3 class="section-title">
          ❤️ {t.friends} {t.of(book.friends.found, book.friends.total)}
        </h3>
        <Tiles label={t.friends}>
          {data.pets.pets.map((pet) => {
            const met = knewPet(state, pet.id);
            return (
              <Tile
                key={pet.id}
                emoji={met ? pet.emoji : '❔'}
                name={met ? pet.name : petFrom(data, pet)[0]!.name}
                tone={met ? 'up' : 'muted'}
                selected={picked === pet.id}
                onPick={pick(pet.id)}
              />
            );
          })}
        </Tiles>
        {data.pets.pets.map((p) => detail(p.id, knewPet(state, p.id), p, petFrom(data, p)))}
      </section>
      {groups.map((g) => (
        <section class="stack stack--tight" key={g.id}>
          <h3 class="section-title">
            {itemEmoji(data, g.items[0]!.id)} {g.name}{' '}
            {t.of(g.items.filter((i) => isFound(state, i.id)).length, g.items.length)}
          </h3>
          <Tiles label={g.name}>
            {g.items.map((i) => {
              const have = isFound(state, i.id);
              return (
                <Tile
                  key={i.id}
                  emoji={have ? i.emoji : '❔'}
                  name={have ? i.name : t.unknown}
                  grade={lotGrade(data, { itemId: i.id })}
                  tone={have ? 'up' : 'muted'}
                  selected={picked === i.id}
                  onPick={pick(i.id)}
                  testId={`found-${i.id}`}
                />
              );
            })}
          </Tiles>
          {g.items.map((i) => detail(i.id, isFound(state, i.id), i, itemSources(data, i.id)))}
        </section>
      ))}
    </div>
  );
}
