/** 한 나들이(M9-84): 무엇을 싣고 어느 숲을 지나 누가 끌고 누가 지키는가. 첫 판은 셋을 잇고, 게임에서는 하나다 */
import type { CombatConfig, FieldDef } from '../../data/schema';
import type { PetPose } from '../../gfx/pet';
import { COURSES, type Course } from './course';
import { WORTH, type Pass, type Power } from './world';

export interface TripPet extends PetPose {
  emoji: string;
  size: number;
}
export interface TripRoad {
  field: FieldDef;
  course: Course;
  /** 삼 형제가 나오는가 */
  raid: boolean;
  /** 숲에 들어설 때 뜨는 이름과 몇째인지. 없으면 안 뜬다 */
  title?: string;
  sub?: string;
}
export interface Trip {
  title: string;
  sub: string;
  /** 아래에서 위로. mark = 안에 든 물건의 그림 */
  goods: readonly { worth: number; mark?: string }[];
  /** 이만큼은 실어야 떠난다 */
  least: number;
  /** 저절로 올라가 있는 수 */
  start: number;
  /** 고르지 않고 다 싣고 바로 떠난다 */
  packed: boolean;
  roads: readonly TripRoad[];
  season: string;
  power: Power;
  /** 삼 형제가 겪은 만큼 하는 말의 묶음 */
  voice: Pass;
  /** 수레를 끄는 펫. 없으면 내가 끈다 */
  wagon: TripPet | null;
  /** 끄는 펫이 혼자 지키기까지 한다 */
  lone?: boolean;
  /** 지키는 펫. 맨 앞이 대표 */
  guards: readonly TripPet[];
  grabMs: number;
  sacks: boolean;
  /** 돈주머니 하나의 값: 실은 것의 값을 모두 더해 넣는다. 코어가 세는 것과 같아야 한다 */
  sack?: (loaded: number) => number;
  /** 맨 아래의 큰 물건과 두목(첫 판의 셋째 길) */
  bell: boolean;
  /** 처음이라 조작을 알려 준다 */
  hint: boolean;
  /** 장면의 글을 바꿔 끼운다 */
  words?: Readonly<Record<string, string>>;
  money: (n: number) => string;
}

/** 첫 판 */
export interface TasteCart {
  seed: string;
  config: CombatConfig;
  /** 대숲 */
  field: FieldDef;
  /** 몇째 길부터 */
  from: Pass;
}
export interface RealCart {
  seed: string;
  trip: Trip;
}
export type CartPlan = TasteCart | RealCart;

const PIG: TripPet = { emoji: '🐖', size: 38, glow: '#ff6b1a', rank: 3 };
const PETS: Record<Pass, TripPet> = {
  1: { emoji: '🐶', size: 24 },
  2: { emoji: '🐕', size: 34 },
  3: { emoji: '🐯', size: 34, glow: '#8fd3ff', rank: 3 },
};
const POWERS = { 1: 'cower', 2: 'hold', 3: 'sweep' } as const;
const GRAB_MS = { 1: 800, 2: 1200, 3: 1200 } as const;

export const tasteTrips = (field: FieldDef, label: (key: string) => string): Trip[] =>
  ([1, 2, 3] as const).map((pass) => ({
    title: label(`pass.${pass}`),
    sub: label(`sub.${pass}`),
    goods: WORTH.map((worth) => ({ worth })),
    least: 3,
    start: pass === 1 ? 0 : 3,
    packed: pass === 3,
    roads: [
      {
        field,
        course: COURSES['field.bamboo']!,
        raid: true,
        ...(pass === 3 && { title: label('pass.3'), sub: label('sub.3') }),
      },
    ],
    season: 'season.spring',
    power: POWERS[pass],
    voice: pass,
    wagon: pass === 3 ? PIG : null,
    guards: [PETS[pass]],
    grabMs: GRAB_MS[pass],
    sacks: false,
    bell: pass === 3,
    hint: pass === 1,
    money: (n) => `${n}${label('nyang')}`,
  }));
