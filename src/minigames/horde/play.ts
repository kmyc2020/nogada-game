/** 무리 싸움의 한 걸음과 방 넷(M9-97 §2.4) */
import type { Rng } from '../../core/rng';
import { afterAte } from '../eat/ate';
import {
  addMob,
  emptyHorde,
  fillGrid,
  type Body,
  type Horde,
  type Kind,
  type PetId,
  type Power,
} from './horde';
import { stepDrops } from './boss';
import { stepCave } from './cave';
import { stepDen } from './dens';
import { ease, stepIce } from './ice';
import { stepPlates } from './iceRooms';
import { RIDE, stepLand } from './lands';
import { chiefOf, TURTLE } from './chiefs';
import { stepMe, type HordeInput } from './me';
import { COOL, stepPets } from './pets';
import { stepMobs, stepPools, stepShots } from './mob';
import { stepYard } from '../soul/yard';
import { stepSilver } from './silver';

export type Room = 0 | 1 | 2 | 3;
const many = (kind: Kind, n: number): Kind[] => Array.from({ length: n }, () => kind);
/** 종류가 한쪽에 몰리지 않게 섞는다 */
function mix(rng: Rng, ...lots: Kind[][]): Kind[] {
  const all = lots.flat();
  for (let i = all.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}
export const TEAM: Record<Room, readonly PetId[]> = {
  0: [],
  1: ['pup', 'goat'],
  2: ['hog', 'spider', 'imugi', 'tiger', 'pony'],
  3: ['hog', 'spider', 'imugi', 'tiger', 'pony'],
};

export interface Carry {
  powers: readonly Power[];
  body: Body | null;
}

export function startRoom(room: Room, rng: Rng, cap: number, carry: Carry): Horde {
  const h = emptyHorde();
  h.room = room;
  h.cap = cap;
  for (const p of carry.powers) h.powers.add(p);
  h.me.body = carry.body;
  h.me.grown = room >= 2;
  h.pets = TEAM[room].map((id, i) => ({
    id,
    x: h.me.x + (i - 1) * 30,
    y: h.me.y + 40,
    face: 1,
    moving: false,
    // 하나씩 차서 처음부터 다 빛나지는 않는다
    ready: 1200 + i * 350,
    k: 1,
    cool: COOL[id],
    form: 0,
    run: null,
  }));
  if (room === 0) {
    h.queue = many('wrig', 12);
    h.waves = [{ when: 6, kinds: many('wrig', 12) }];
  } else if (room === 1) {
    h.queue = mix(rng, many('wrig', 10), many('dart', 2), many('shell', 2), many('pop', 4));
    h.waves = [
      {
        when: 6,
        kinds: [
          'drum',
          ...mix(rng, many('wrig', 10), many('dart', 3), many('shell', 2), many('pop', 2)),
        ],
      },
    ];
  } else if (room === 2)
    h.queue = mix(
      rng,
      many('wrig', 30),
      many('shell', 8),
      many('spit', 6),
      many('dart', 8),
      many('pop', 6),
      many('drum', 2),
    );
  else {
    h.chief = chiefOf({ id: TURTLE, name: '', emoji: '🐢' });
    const boss = addMob(h, 'boss', { x: 280, y: 110 }, rng);
    boss.until = 1800;
    h.queue = many('wrig', 12);
    h.waves = Array.from({ length: 30 }, () => ({ when: 5, kinds: many('wrig', 8) }));
  }
  return h;
}

/** 방이 비었나: 더 나올 것도 서 있는 것도 없다 */
export const isClear = (h: Horde): boolean =>
  h.yard ? h.yard.over : h.den ? h.den.done : isEmpty(h);
const isEmpty = (h: Horde): boolean =>
  !h.chief &&
  h.queue.length === 0 &&
  h.waves.length === 0 &&
  h.mobs.every((m) => m.mode === 'flat' || m.mode === 'down');
/** 이 방에 남은 졸개 */
export const leftOf = (h: Horde): number => (h.den ? h.den.left : crowdLeft(h));
/** 업둥이는 업은 넷까지 다섯으로 센다 */
const weight = (kinds: readonly Kind[]) =>
  kinds.reduce((n, k) => n + (k === 'tote' ? 1 + RIDE.kids : 1), 0);
const crowdLeft = (h: Horde): number =>
  weight(h.queue) +
  (h.chief ? 0 : h.waves.reduce((sum, w) => sum + weight(w.kinds), 0)) +
  weight(
    h.mobs
      .filter((m) => m.kind !== 'boss' && m.mode !== 'flat' && m.mode !== 'down')
      .map((m) => m.kind),
  );

export function stepHorde(h: Horde, input: HordeInput, rng: Rng, dt: number): void {
  if (h.floe) dt = ease(h, dt);
  h.t += dt;
  fillGrid(h);
  if (h.floe) stepPlates(h);
  h.cowed = !h.tame && !h.yard && !h.chief && !h.den && leftOf(h) <= 3;
  const was = { x: h.me.x, y: h.me.y };
  stepMe(h, input, rng, dt);
  const due = h.later.filter((l) => h.t >= l.at);
  if (due.length > 0) {
    h.later = h.later.filter((l) => h.t < l.at);
    for (const l of due) l.run();
  }
  stepSilver(h, dt);
  stepPets(h, input.tricks, dt);
  if (h.floe?.cave) stepCave(h, dt);
  else if (h.floe) stepIce(h);
  stepMobs(h, rng, dt);
  if (h.yard) stepYard(h, rng, dt);
  stepShots(h, dt);
  stepPools(h);
  stepDrops(h);
  stepLand(h);
  if (h.den) stepDen(h, h.den, was, rng, dt);
  if (h.ate) afterAte(h);
}
