/**
 * 내가 키운 싸움 펫을 싸움터의 펫(`MateDef`)으로 바꾼다(M9-73). 숫자는 data/mates.json, 식은 design/PET §1.9.
 * 재주·장비·키운 방향(M9-04)은 세기와 시간에 그대로 얹힌다.
 */
import type { GameData } from '../data';
import raw from '../data/mates.json';
import type { MateDef, OpenKind, PackKit, Pup } from './duelMate';
import { DRAGON, MOON, nodded } from './nod';
import { petKit } from './petSkills';
import {
  past,
  petGifts,
  petGrade,
  petLevel,
  petLook,
  petName,
  petOf,
  petWay,
  PUPPY,
  pupOf,
  soarOf,
  type Pet,
  type PetGrade,
} from './pets';
import { PUP_FORMS } from './pups';
import { abyssCombat, boonSum } from './abyss';
import { combatOf } from '../data/foes';
import { combatFor, fighterOf } from './fighter';
import type { GameState } from './state';

interface Style {
  body: number;
  tooth: number;
  biteMs: number;
  tough: number;
  /** null이면 피하지 않는다 */
  keen: number | null;
  pull: number;
  pace: number;
  open: OpenKind;
  trickMs: number;
  burst?: NonNullable<MateDef['burst']>['look'];
}
type ByGrade = Readonly<Record<PetGrade, readonly number[]>>;
export const mateData = raw as unknown as {
  /** 한 싸움에 나갈 수 있는 수(단추 다섯) */
  front: number;
  hpShare: number;
  biteK: number;
  trickK: number;
  burstK: number;
  between: number;
  minRest: number;
  openMs: Readonly<Record<OpenKind, number>>;
  back: Readonly<Record<PetGrade, number>>;
  size: ByGrade;
  /** 전설부터는 `pets.json`의 grow를 쓴다. 마당에 보이는 레벨과 싸움의 모습이 같다 */
  grow: Partial<ByGrade>;
  share: ByGrade;
  hits: ByGrade;
  hold: { ms: number; fillMs: number; mark: number; fire: number };
  breath: {
    seconds: readonly number[];
    ms: readonly number[];
    perSec: number;
    back: readonly number[];
  };
  /** 용이 동료를 인정하기까지 함께 이긴 싸움 */
  nod: number;
  fighters: Readonly<Record<string, Style>>;
};

export const isFighter = (kind: string): boolean => kind in mateData.fighters;

/** 지금 몇 번 자란 모습인가(0부터)와, 다음 모습까지 얼마나 왔나(0~1) */
export function mateForm(data: GameData, pet: Pet): { form: number; way: number } {
  const grade = petGrade(pet.def);
  const steps = data.pets.grades[grade].grow ?? mateData.grow[grade] ?? [];
  const level = petLevel(data, pet);
  // 강아지는 국을 먹어야 자란다. 레벨이 넘어도 모습은 그대로다(M9-75)
  const form =
    pet.own.kind === PUPPY ? Math.min(2, pet.own.form) : steps.filter((n) => n <= level).length;
  const from = form === 0 ? 1 : steps[form - 1]!;
  const to = steps[form];
  return { form, way: to ? Math.max(0, Math.min(1, (level - from) / (to - from))) : 0 };
}

/** 내 힘: 가볍게 한 대의 피해와 최대 체력 */
export interface Me {
  light: number;
  maxHp: number;
}

/** 레벨은 다음 모습까지의 8할을 채운다. 나머지는 자라는 순간 한 번에 뛴다 */
const between = (list: readonly number[], form: number, way: number): number => {
  const now = list[form]!;
  return now + ((list[form + 1] ?? now) - now) * mateData.between * way;
};

export function mateDef(state: GameState, data: GameData, pet: Pet, me: Me): MateDef {
  const { def, own } = pet;
  const style = mateData.fighters[own.kind]!;
  const grade = petGrade(def);
  const { form, way } = mateForm(data, pet);
  const kit = petKit(state, data, pet);
  const grown = petWay(data, own);
  const by = (k: 'power' | 'ms' | 'cooldown') => grown?.way[k][grown.rank - 1] ?? 1;
  const gifts = petGifts(data, pet, kit.gifts);
  const power = by('power') * past(data, pet) * (1 + kit.power) * (1 + boonSum(state, data, 'pal'));
  const rest = Math.max(
    mateData.minRest,
    by('cooldown') * (1 - (gifts.quick ?? 0)) * (1 - kit.quick),
  );
  const longer = by('ms') * (1 + kit.ms);
  const pace = 1 + kit.pace;
  const { rank, glow, coat, ribbon } = petLook(data, pet);
  const share = between(mateData.share[grade], form, way);
  const hits = between(mateData.hits[grade], form, way);
  const bite = me.light * mateData.biteK * share * (style.biteMs / 1000) * style.tooth * power;
  // 최종진화한 달 토끼는 큰 재주로 시간을 멈춘다(M9-80b)
  const still = own.kind === MOON && form >= 4;
  const grownUp = (grade === 'legend' && form >= 2) || (grade === 'mythic' && form >= 1);
  const { strike, stun, fury, shield, heal } = gifts;
  const base: MateDef = {
    id: own.kind,
    name: petName(pet),
    emoji: def.emoji,
    sound: def.sound,
    maxHp: Math.max(1, Math.round(me.maxHp * mateData.hpShare * hits * style.body)),
    bite,
    biteMs: style.biteMs,
    tough: style.tough,
    keen: style.keen ?? Infinity,
    pull: style.pull,
    pace: style.pace * pace,
    open: style.open,
    openMs: (mateData.openMs[style.open] + (stun ?? 0) * 500) * longer,
    trickMs: style.trickMs * rest,
    trickHit: bite * mateData.trickK,
    backMs: mateData.back[grade] / pace,
    size: mateData.size[grade][form]!,
    glow,
    coat,
    ribbon,
    rank,
    form,
    ...(grownUp && { grown: true }),
    ...(still && {
      hold: {
        ...mateData.hold,
        mark: Math.round(me.light * mateData.hold.mark * power),
        fire: Math.round(me.light * mateData.hold.fire * power),
      },
    }),
    ...(style.burst &&
      !still &&
      rank >= 3 && { burst: { hit: Math.round(bite * mateData.burstK), look: style.burst } }),
    ...((strike || fury || shield || heal) && {
      gifts: {
        ...(strike && { strike }),
        ...(fury && { fury }),
        ...(shield && { shield }),
        ...(heal && { heal }),
      },
    }),
  };
  if (own.kind === PUPPY) {
    // 승급한 강아지는 그 등급만큼 세다
    const up = (list: ByGrade) => list[grade][form]! / list.common[form]!;
    const more = { hits: up(mateData.hits), share: up(mateData.share) };
    return asPup(base, pupOf(pet), way, me, { power, rest, pace, ...more });
  }
  if (own.kind !== DRAGON) return base;
  const { seconds, ms, perSec, back } = mateData.breath;
  const hit = Math.round(me.light * perSec * between(seconds, form, form >= 3 ? 0 : way) * power);
  return {
    ...base,
    openMs: 0,
    trickHit: 0,
    trickMs: ms[form]! * rest,
    breath: {
      hit,
      together: form >= 4 ? 1.5 : 2.5,
      ...(form >= 4 && { wide: true as const }),
      ...(back[form] && { back: back[form] }),
    },
  };
}

/** 강아지는 자란 모습마다 싸움법이 따로 있다(core/pups). 그 숫자는 내 한 대 6, 내 체력 100에 맞춘 것이다 */
function asPup(
  base: MateDef,
  pup: Pup,
  way: number,
  me: Me,
  { power, rest, pace, hits, share }: Record<'power' | 'rest' | 'pace' | 'hits' | 'share', number>,
): MateDef {
  const form = PUP_FORMS[pup];
  const k = 1 + 0.35 * way;
  const bite = form.bite * (me.light / 6) * k * power * share;
  return {
    ...form,
    ...(base.gifts && { gifts: base.gifts }),
    ...(base.burst && { burst: { ...base.burst, hit: Math.round(bite * mateData.burstK) } }),
    ...(base.grown && { grown: true }),
    rank: base.rank,
    glow: base.glow,
    id: PUPPY,
    name: base.name,
    maxHp: Math.max(1, Math.round((form.maxHp * me.maxHp * k * hits) / 100)),
    bite,
    trickHit: bite * mateData.trickK,
    openMs: form.openMs * (base.openMs / mateData.openMs.turn),
    trickMs: form.trickMs * rest,
    pace: form.pace * pace,
    backMs: form.backMs / pace,
  };
}

/** 나서는 싸움 펫: 데리고 다니는 차례대로. 하늘의 새끼 용은 맨 뒤에 함께 */
export function squadOf(state: GameState, data: GameData): Pet[] {
  const soar = soarOf(state, data);
  const mine = state.pets.with
    .flatMap((no) => petOf(state, data, no) ?? [])
    .filter((p) => isFighter(p.own.kind));
  return [...mine.slice(0, mateData.front - (soar ? 1 : 0)), ...(soar ? [soar] : [])];
}

export interface Squad {
  /** 저장의 펫 번호. `mates`와 차례가 같다 */
  nos: number[];
  mates: PackKit['mates'][number][];
  nod: number[];
  /** 초전설이 있으면 늘 켜진 힘 */
  boon: NonNullable<PackKit['boon']> | null;
}

/** 싸움에 넣을 펫들. 싸움 펫이 하나도 없으면 null */
export function squadFor(state: GameState, data: GameData, me: Me): Squad | null {
  const pets = squadOf(state, data);
  if (pets.length === 0) return null;
  const mates = pets.map((p) => {
    const def = mateDef(state, data, p, me);
    const down = p.own.hp <= 0;
    return { def, hp: down ? 0 : Math.max(1, Math.round(def.maxHp * p.own.hp)), down };
  });
  return {
    nos: pets.map((p) => p.own.no),
    mates,
    // 용은 달 토끼를 인정한다(MYTHIC §5.3)
    nod: pets.flatMap((p, i) => (nodded(state, p.own.no) ? [i] : [])),
    boon: pets.find((p) => p.own.hp > 0 && p.def.trick.boon)?.def.trick.boon ?? null,
  };
}

/** 지금 손에 든 무기와 내 힘으로 센 나. 무기가 없으면 null */
export function meNow(state: GameState, data: GameData): Me | null {
  const fighter = fighterOf(state, data);
  if (!fighter) return null;
  const { weapons } = combatFor(combatOf(abyssCombat(state, data)), fighter);
  const { light } = weapons.find((w) => w.id === fighter.weaponId)!;
  return { light: light.damage * fighter.attackMul, maxHp: fighter.maxHp };
}

/** 지금 데리고 다니는 싸움 펫들 */
export function squadNow(state: GameState, data: GameData): Squad | null {
  const me = meNow(state, data);
  return me && squadFor(state, data, me);
}
