/** 끝없는 굴의 한 층(M9-101 가). 숫자는 core/abyssHorde.ts, 여기서는 그 숫자로 방을 연다 */
import type { HordeFloor, HordeMate } from '../../core/abyssHorde';
import type { Rng } from '../../core/rng';
import { armOf } from './arms';
import { chiefOf } from './chiefs';
import { startDen } from './dens';
import { RIDE, startLand } from './lands';
import { giftsOf } from './gifts';
import { ate } from '../eat/ate';
import { wield } from '../soul/wield';
import { silverOf } from './silver';
import { addMob, emptyHorde, type Horde, type HordePet, type Kind, type PetId } from './horde';

/** 굴에서 부르는 펫: 저장의 ID → 판의 이름 */
export const PET_OF: Record<string, PetId> = {
  'pet.puppy': 'pup',
  'pet.goat': 'goat',
  'pet.charcoal_pig': 'hog',
  'pet.tiny_spider': 'spider',
  'pet.little_imugi': 'imugi',
  'pet.white_cub': 'tiger',
  'pet.pony': 'pony',
  'pet.badger': 'badger',
  'pet.bee': 'bee',
  'pet.ember_fox': 'fox',
  'pet.crow': 'crow',
  'pet.white_weasel': 'weasel',
  'pet.firebird': 'phoenix',
  'pet.moon_rabbit': 'rabbit',
  'pet.sky_whale': 'whale',
  'pet.sky_horse': 'steed',
  'pet.baby_dragon': 'dragon',
};

/** 내 싸움 펫 하나를 판에 세운다 */
export const petIn = (h: Horde, m: HordeMate, i: number, ready: number): HordePet => ({
  id: PET_OF[m.def.id]!,
  x: h.me.x + (i - 1) * 30,
  y: h.me.y + 40,
  face: 1,
  moving: false,
  ready,
  k: m.k,
  cool: m.cool,
  form: m.def.form ?? 0,
  run: null,
});

/** 진짜 굴에서 이 장면을 띄울 때 넘기는 것 */
export interface DeepPlan extends HordeFloor {
  /** 먹을 것 하나하나의 그림과, 쏟아질 전리품의 그림 */
  foodPics: readonly string[];
  lootPics: readonly string[];
  /** 아래로 가는 구멍에 걸어 들어갔다 */
  onHole(): void;
}

/** 섞는 비율. 층이 깊어지며 하나씩 는다. 나머지는 꼬물이 */
const SHARE: readonly { kind: Kind; from: number; share: number }[] = [
  { kind: 'pop', from: 1, share: 0.12 },
  { kind: 'shell', from: 2, share: 0.14 },
  { kind: 'dart', from: 3, share: 0.12 },
  { kind: 'spit', from: 4, share: 0.1 },
];
const DRUM = { from: 6, per: 20 } as const;
/** 업둥이 하나가 꼬물이 넷을 업으니 다섯 몫이다 */
const TOTE = { from: 41, per: 20 } as const;
export function crowdOf(floor: number, count: number, rng: Rng): Kind[] {
  const all: Kind[] = SHARE.filter((s) => floor >= s.from).flatMap((s) =>
    Array.from({ length: Math.round(count * s.share) }, () => s.kind),
  );
  if (floor >= DRUM.from) for (let i = 0; i < Math.round(count / DRUM.per); i++) all.push('drum');
  const totes = floor >= TOTE.from ? Math.round(count / TOTE.per) : 0;
  for (let i = 0; i < totes; i++) all.push('tote');
  while (all.length + totes * RIDE.kids < count) all.push('wrig');
  for (let i = all.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

/** 한꺼번에 덤비는 수. 깊을수록 는다 */
const seatsOf = (floor: number) =>
  floor > 60 ? { near: 5, far: 3 } : floor > 20 ? { near: 4, far: 2 } : { near: 3, far: 1 };
/** 처음에 나오는 몫과, 나머지가 나오는 때 */
const FIRST = { share: 0.6, when: 6 } as const;
/** 큰 놈의 방: 졸개가 넷 밑으로 줄면 여섯씩 다시 */
const GUARD = { first: 12, when: 4, more: 6, waves: 40 } as const;

/** 큰 놈의 체력. 공격 셋을 두어 번씩 보고 이기는 만큼(손으로 정한 목표) */
const CHIEF_HP = 150;

export function startDeep(plan: HordeFloor, rng: Rng, cap: number): Horde {
  const h = emptyHorde();
  h.cap = cap;
  const { gifts, powers } = giftsOf(plan.talents, plan.wide);
  h.gifts = gifts;
  for (const p of powers) h.powers.add(p);
  Object.assign(h, {
    arm: armOf(plan.style),
    might: plan.might,
    hurt: plan.hurt,
    seats: seatsOf(plan.floor),
    auto: true,
    land: new Set(plan.traits),
  });
  if (plan.soul) h.soul = wield(plan.soul);
  if (plan.evo) h.silver = silverOf(plan.evo);
  if (plan.body) h.ate = ate(plan.body);
  Object.assign(h.me, { hp: plan.hp, ward: gifts.ward, spare: gifts.dashes, grown: plan.grown });
  h.pets = plan.mates.map((m, i) => petIn(h, m, i, 1500 + i * 700));
  if (plan.cleared) return h;
  if (plan.boss) {
    startLand(h, rng);
    h.chief = chiefOf(plan.boss, CHIEF_HP);
    const boss = addMob(h, 'boss', { x: 280, y: 120 }, rng);
    boss.until = 1800;
    boss.hp = CHIEF_HP;
    h.queue = crowdOf(1, GUARD.first, rng);
    h.waves = Array.from({ length: GUARD.waves }, () => ({
      when: GUARD.when,
      kinds: crowdOf(plan.floor, GUARD.more, rng),
    }));
    return h;
  }
  if (plan.den) {
    startDen(h, plan.den, plan.floor, plan.count, rng);
    startLand(h, rng);
    return h;
  }
  startLand(h, rng);
  const all = crowdOf(plan.floor, plan.count, rng);
  const first = Math.ceil(all.length * FIRST.share);
  h.queue = all.slice(0, first);
  h.waves = [{ when: FIRST.when, kinds: all.slice(first) }];
  return h;
}
