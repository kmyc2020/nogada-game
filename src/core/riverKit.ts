/**
 * 언 강(M9-61 나, design/jobs/ice.md §12): 진짜 내 무기·재주·싸움 펫을 얼음 위의 싸움에 넘긴다.
 * 판은 `minigames/horde/river.ts`, 이긴 기록은 `river.ts`.
 */
import type { GameData } from '../data';
import { combatOf } from '../data/foes';
import { BITE, HITS, mean, PRESS, type HordeFloor, type HordeMate } from './abyssHorde';
import { maxHpOf } from './field';
import { fighterOf } from './fighter';
import { meNow, squadNow } from './mates';
import type { GameState } from './state';

/** 언 강의 졸개는 눈 고개만큼 세다 */
const FIELD = 'field.snowpass';
/** 해 보고 통과한 판보다 어려워지지 않게, 세져도 두 배까지만(손으로 정한 목표) */
const MIGHT = { least: 1, most: 2 } as const;
const HURT = { least: 0.5, most: 1 } as const;
const PET = { least: 1, most: 3 } as const;
const clamp = (v: number, { least, most }: { least: number; most: number }) =>
  Math.min(most, Math.max(least, v));

export interface RiverKit extends Pick<
  HordeFloor,
  'might' | 'hurt' | 'style' | 'talents' | 'grown'
> {
  mates: HordeMate[];
  /** 얼음 위에서는 쓰지 않는 것: 판을 엎는 단추와 겹친다 */
  resting: { soul: boolean; body: boolean; evo: boolean };
}

/** 무기가 없으면 null */
export function riverKit(state: GameState, data: GameData): RiverKit | null {
  const fighter = fighterOf(state, data);
  const me = meNow(state, data);
  if (!fighter || !me) return null;
  const rooms = data.jobs.explore.sites.flatMap((s) => s.rooms);
  const { enemies } = combatOf(data.combat);
  const foes = Object.keys(data.fieldById[FIELD]!.foes.rooms).map((id) => {
    const room = rooms.find((r) => r.id === id)!;
    if (room.kind !== 'fight') throw new Error(`싸움터가 아닙니다: ${id}`);
    return enemies.find((e) => e.id === room.foe)!;
  });
  const blow = mean(foes.map((f) => f.hp)) / HITS;
  const sting = mean(
    foes.map((f) => mean(f.moves.flatMap((m) => ('damage' in m ? [m.damage] : [])))),
  );
  const press = (hit: number) => (hit / blow) ** PRESS;
  const { horde } = data.abyss;
  const squad = squadNow(state, data);
  return {
    might: clamp(press(me.light), MIGHT),
    hurt: clamp(((sting * horde.bite) / maxHpOf(state, data)) * (100 / BITE), HURT),
    style: fighter.weaponId,
    talents: fighter.talents,
    grown: !!fighter.glow,
    resting: {
      soul: fighter.soul !== null,
      body: fighter.body !== null,
      evo: !!fighter.evo?.level,
    },
    mates: (squad?.mates ?? []).flatMap(({ def, hp, down }, i) =>
      down
        ? []
        : {
            no: squad!.nos[i]!,
            hp: hp / def.maxHp,
            def,
            k: clamp(press(def.breath ? def.breath.hit / 4 : def.trickHit / 2), PET),
            cool: def.trickMs * horde.trick,
          },
    ),
  };
}
