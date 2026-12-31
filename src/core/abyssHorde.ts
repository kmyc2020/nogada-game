/**
 * 굴의 무리 층(M9-101): 그 층에서 내 힘이 졸개에게 얼마나 듣는지를 숫자로 만든다. 판은 `minigames/horde/deep.ts`.
 * 식은 design/jobs/abyss.md §2.1. 판에서 나는 늘 체력 100이고, 졸개는 한 대~세 대짜리다.
 */
import type { GameData } from '../data';
import type { LandTrait } from '../data/schema';
import { combatOf } from '../data/foes';
import {
  abyssOf,
  bandOf,
  boonSum,
  floorFoes,
  floorPower,
  isFloorClear,
  isHordeFloor,
} from './abyss';
import { denOf, type DenId } from './abyssDens';
import type { DuelTalents } from './duel';
import type { BodyId } from './body';
import type { SoulKit } from './duelSoul';
import { fighterOf } from './fighter';
import { foodHeal } from './explore';
import { EVO, type EvoKit } from './duelEvo';
import { maxHpOf } from './field';
import { meNow, squadNow } from './mates';
import type { MateDef } from './duelMate';
import type { GameState } from './state';

export interface HordeMate {
  no: number;
  /** 남은 체력(0~1). 여기서는 다치지 않는다 */
  hp: number;
  def: MateDef;
  /** 한 재주의 세기(졸개의 대수에 곱한다)와 다시 차는 시간 */
  k: number;
  cool: number;
}
export interface HordeFloor {
  floor: number;
  name: string;
  /** 이 땅의 졸개에게 생기는 짓(M9-101 다) */
  traits: readonly LandTrait[];
  count: number;
  /** 큰 무리 */
  big: boolean;
  /** 할 일이 다른 방(M9-101 나). 그냥 무리면 null */
  den: DenId | null;
  boss: { id: string; name: string; emoji: string } | null;
  might: number;
  hurt: number;
  /** 0~100 */
  hp: number;
  maxHp: number;
  style: string;
  /** 무기에 든 넋(M9-105) */
  soul: SoulKit | null;
  /** 먹고 바뀐 몸(M9-107) */
  body: BodyId | null;
  /** 진화한 힘, 또는 새는 힘(M9-89) */
  evo: EvoKit | null;
  /** 깨운 전설 무기 */
  grown: boolean;
  talents: DuelTalents;
  /** 메아리가 두 배로 넓다(산울림) */
  wide: boolean;
  foods: { itemId: string; heal: number }[];
  mates: HordeMate[];
  loot: string[];
  cleared: boolean;
}

export const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length;
/** 센 것이 너무 헐겁게, 약한 것이 너무 질기게 느껴지지 않게 눌러 준다 */
export const PRESS = 0.75;
/** 숲의 적 하나는 스무 대쯤에 쓰러진다. 졸개의 한 대는 그 한 대다 */
export const HITS = 20;
/** 졸개가 한 번 무는 피해(판의 숫자) */
export const BITE = 5;

export function hordeFloor(state: GameState, data: GameData): HordeFloor | null {
  const run = abyssOf(state);
  const fighter = run && fighterOf(state, data);
  const me = fighter && meNow(state, data);
  if (!run || !fighter || !me || !isHordeFloor(data, run)) return null;
  const { horde } = data.abyss;
  const { floor } = run;
  const band = bandOf(data, floor);
  const rooms = data.jobs.explore.sites.flatMap((s) => s.rooms);
  const { enemies } = combatOf(data.combat);
  const foes = band.rooms.map((id) => {
    const room = rooms.find((r) => r.id === id)!;
    if (room.kind !== 'fight') throw new Error(`싸움터가 아닙니다: ${id}`);
    return enemies.find((e) => e.id === room.foe)!;
  });
  const power = floorPower(data, floor, 'foe');
  const blow = (mean(foes.map((f) => f.hp)) * power.hp) / HITS;
  const sting =
    mean(foes.map((f) => mean(f.moves.flatMap((m) => ('damage' in m ? [m.damage] : []))))) *
    power.damage *
    Math.max(0.3, 1 - boonSum(state, data, 'guard'));
  const press = (hit: number) => (hit / blow) ** PRESS;
  const maxHp = maxHpOf(state, data);
  const big = floor % 10 === 9;
  const [foe] = floorFoes(state, data);
  const boss = floor % data.abyss.mark === 0 ? data.enemyById[foe!.foeId]! : null;
  const squad = squadNow(state, data);
  const cheer = 1 + boonSum(state, data, 'pal');
  const { out } = state.fields;
  return {
    floor,
    name: band.name,
    traits: band.traits,
    count: Math.min(
      horde.most,
      Math.round((horde.count + (floor - 1) * horde.per) * (big ? horde.big : 1)),
    ),
    big,
    den: denOf(state, data, run),
    boss: boss && { id: boss.id, name: boss.name, emoji: boss.emoji },
    might: press(me.light * (fighter.evo?.level ? EVO.power : 1)),
    hurt: ((sting * horde.bite) / maxHp) * (100 / BITE),
    hp: Math.min(100, (out!.hp / maxHp) * 100),
    maxHp,
    style: fighter.weaponId,
    soul: fighter.soul,
    body: fighter.body,
    evo: fighter.evo,
    grown: !!fighter.glow,
    talents: fighter.talents,
    wide: boonSum(state, data, 'range') > 0,
    foods: out!.belt.map((itemId) => ({
      itemId,
      heal: ((foodHeal(data, itemId) * fighter.foodMul) / maxHp) * 100,
    })),
    mates: (squad?.mates ?? []).flatMap(({ def, hp, down }, i) =>
      down
        ? []
        : {
            no: squad!.nos[i]!,
            hp: hp / def.maxHp,
            def,
            // 어린 펫도 '신난 동료'를 고르면 세진다. 재주 한 번은 졸개 두 대, 용의 숨결은 네 대다
            k: Math.max(
              horde.pet * cheer,
              press(def.breath ? def.breath.hit / 4 : def.trickHit / 2),
            ),
            cool: def.trickMs * horde.trick,
          },
    ),
    loot: foe!.loot.map((l) => l.itemId),
    cleared: isFloorClear(state, data),
  };
}
