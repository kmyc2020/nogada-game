/**
 * 걸어 들어가는 전시관 (M9-40e, IDEAS 23가). 바치는 것 없이 도감 기록(collection.ts)에서 저절로 채워진다.
 * 새로 저장하는 것은 평판을 몇 번 받았는지(stats)뿐이고, 방과 전시품은 늘 기록에서 센다.
 */
import type { GameData } from '../data';
import type { LordDef, MuseumConfig } from '../data/schema';
import { collectibles, isFound, itemSources } from './collection';
import { cluesOf } from './legends';
import { knewPet } from './pets';
import { gradeColor, rarityOf } from './rarity';
import type { GameState } from './state';

/** 지금까지 평판을 받은 횟수를 적는 기록 */
export const MUSEUM_STEPS = 'museum.steps';

export type MuseumRoomDef = MuseumConfig['rooms'][number];

export interface Exhibit {
  id: string;
  kind: 'item' | 'lord' | 'boss' | 'pet';
  /** 물건 분류. 물건이 아니면 kind와 같다 */
  sort: string;
  emoji: string;
  /** 아직 소문도 못 들은 전설이면 null */
  name: string | null;
  /** 귀한 것의 빛 */
  glow: string | null;
  have: boolean;
  /** 어디서 얻는지 */
  from: { emoji: string; name: string }[];
  /** 물의 주인: 그림과 가장 컸던 크기(cm) */
  lord?: Pick<LordDef, 'kind' | 'colors'> & { best: number };
}

export interface MuseumRoom {
  def: MuseumRoomDef;
  exhibits: Exhibit[];
  found: number;
  open: boolean;
}

export interface Museum {
  rooms: MuseumRoom[];
  found: number;
  total: number;
  /** 구경꾼 수 */
  guests: number;
}

/** 방에 놓을 것들. 문에서 가까운 것부터 */
function exhibitsOf(state: GameState, data: GameData, def: MuseumRoomDef): Exhibit[] {
  const out: Exhibit[] = [];
  const items = collectibles(data);
  for (const [sorts, fine] of [
    [def.all, false],
    [def.fine, true],
  ] as const)
    for (const sort of sorts)
      for (const item of items) {
        const grade = rarityOf(data, item.id);
        if (item.category !== sort || (fine && !grade)) continue;
        const have = isFound(state, item.id);
        const legend = data.legends.legends.find((l) => l.item === item.id);
        const heard = !legend || cluesOf(state, legend.id).length > 0;
        out.push({
          id: item.id,
          kind: 'item',
          sort,
          emoji: item.emoji,
          name: have || heard ? item.name : null,
          glow: grade ? gradeColor(data, grade) : null,
          have,
          from: itemSources(data, item.id),
        });
      }
  if (def.more.includes('lord'))
    for (const l of data.jobs.fishing.lords)
      out.push({
        id: l.zone,
        kind: 'lord',
        sort: 'lord',
        emoji: '🐋',
        name: l.name,
        glow: null,
        have: (state.lords.wins[l.zone] ?? 0) > 0,
        from: [{ emoji: data.jobs.fishing.emoji, name: data.zoneById[l.zone]!.name }],
        lord: { kind: l.kind, colors: l.colors, best: state.lords.best[l.zone] ?? 0 },
      });
  if (def.more.includes('boss'))
    for (const s of data.jobs.explore.sites) {
      const foe = data.combat.enemies.find((e) => e.id === s.boss.foe);
      out.push({
        id: s.id,
        kind: 'boss',
        sort: 'boss',
        emoji: foe?.emoji ?? '👑',
        name: foe?.name ?? s.name,
        glow: null,
        have: (state.explore[s.id]?.wins ?? 0) > 0,
        from: [{ emoji: s.emoji, name: s.name }],
      });
    }
  if (def.more.includes('pet'))
    for (const p of data.pets.pets)
      out.push({
        id: p.id,
        kind: 'pet',
        sort: 'pet',
        emoji: p.emoji,
        name: p.name,
        glow: null,
        have: knewPet(state, p.id),
        from: p.rescue
          ? [{ emoji: '🐟', name: p.rescue.hint }]
          : p.meet
            ? [data.trailById[p.meet.site]!]
            : (p.from?.foes ?? []).flatMap(
                (id) => data.combat.enemies.find((e) => e.id === id) ?? [],
              ),
      });
  return out;
}

export function museum(state: GameState, data: GameData): Museum {
  const rooms = data.museum.rooms.map((def) => {
    const exhibits = exhibitsOf(state, data, def);
    return { def, exhibits, found: exhibits.filter((e) => e.have).length };
  });
  const found = rooms.reduce((n, r) => n + r.found, 0);
  const { every, max } = data.museum.guests;
  return {
    // 앞방이 닫혀 있으면 지나갈 수 없으니 뒷방은 늘 더 많이 채워야 열린다(schema 순서)
    rooms: rooms.map((r) => ({ ...r, open: found >= r.def.opens })),
    found,
    total: rooms.reduce((n, r) => n + r.exhibits.length, 0),
    guests: found === 0 ? 0 : Math.min(max, 1 + Math.floor(found / every)),
  };
}

/** 새로 찬 만큼 아직 받지 않은 평판 */
export function museumFame(state: GameState, data: GameData): { steps: number; add: number } {
  const { every, add } = data.museum.fame;
  const steps = Math.max(
    0,
    Math.floor(museum(state, data).found / every) - (state.stats[MUSEUM_STEPS] ?? 0),
  );
  return { steps, add: steps * add };
}
