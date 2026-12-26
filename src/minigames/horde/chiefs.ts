/** 굴의 다섯 층마다 나오는 보스 아홉(M9-101, jobs/abyss.md §2.6). 몸은 자라 어른의 틀이고 공격 셋이 저마다 다르다 */
import { KINDS, type BossAct, type Chief } from './horde';

type Habit = Pick<Chief, 'acts' | 'hard' | 'leaps' | 'shot'>;
const habit = (acts: readonly BossAct[], more: Partial<Habit> = {}): Habit => ({
  acts,
  hard: false,
  leaps: 1,
  shot: '',
  ...more,
});
const HABITS: Record<string, Habit> = {
  'foe.turtle_elder': habit(['slam', 'spin', 'butt'], { hard: true }),
  'foe.bat_elder': habit(['leap', 'fan', 'call'], { shot: '🦇' }),
  'foe.crab_general': habit(['sweep', 'butt', 'spin'], { hard: true }),
  'foe.fox_tower': habit(['rain', 'leap', 'sweep']),
  'foe.octopus_storm': habit(['fan', 'rain', 'slam'], { shot: '💧' }),
  'foe.snake_granny': habit(['butt', 'spin', 'call'], { hard: true }),
  'foe.deer_crown': habit(['spin', 'sweep', 'leap']),
  'foe.hawk_chief': habit(['leap', 'fan', 'spin'], { shot: '🪶' }),
  'foe.snowhare_chief': habit(['leap', 'slam', 'rain'], { leaps: 3 }),
};
export const TURTLE = 'foe.turtle_elder';
export const chiefOf = (
  who: { id: string; name: string; emoji: string },
  hp: number = KINDS.boss.hp,
): Chief => ({
  ...who,
  hp,
  ...(HABITS[who.id] ?? HABITS[TURTLE]!),
});
