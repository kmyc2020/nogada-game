/** 게임에서 일어난 일 → 들려줄 소리(M9-03) */
import type { GameEvent } from '../core/events';
import { cue, type Cue } from './cue';

/** 여러 일이 한꺼번에 일어나면 위에 있는 것 하나만 들려준다 */
const HEARD: readonly (readonly [Cue, readonly GameEvent['type'][]])[] = [
  [
    'great',
    [
      'grade/promoted',
      'gear/awakened',
      'pet/promoted',
      'fame/raised',
      'mastery/leveled',
      'pet/joined',
      'pet/pup-grown',
    ],
  ],
  ['bell', ['day/settled']],
  [
    'good',
    [
      'self/leveled',
      'happening/done',
      'affair/ended',
      'case/solved',
      'field/way-done',
      'note/found',
      'quest/delivered',
      'neighbor/closer',
      'neighbor/helped',
      'pet/leveled',
      'pet/fused',
      'pet/raised',
      'works/bought',
      'project/funded',
      'project/delivered',
      'farm/harvested',
      'grove/gathered',
      'grand/star',
      'neighbor/backed',
      'house/opened',
      'travel/arrived',
    ],
  ],
  [
    'knock',
    [
      'gear/upgraded',
      'gear/repaired',
      'gear/alloyed',
      'gear/engraved',
      'gear/forged',
      'gear/gemmed',
      'gear/souled',
    ],
  ],
  ['eat', ['meal/eaten', 'pet/fed', 'pet/treated', 'pet/healed']],
  [
    'coin',
    [
      'market/sold',
      'cart/finished',
      'market/bought',
      'tool/bought',
      'supply/bought',
      'job/completed',
      'bank/repaid',
    ],
  ],
  [
    'item',
    [
      'field/picked',
      'cook/made',
      'farm/sown',
      'neighbor/shown',
      'grove/closer',
      'worker/heard',
      'grand/seated',
    ],
  ],
  ['no', ['action/rejected']],
];

export function cueOf(events: readonly { type: GameEvent['type'] }[]): Cue | null {
  return HEARD.find(([, types]) => events.some((e) => types.includes(e.type)))?.[0] ?? null;
}

export function hearEvents(events: readonly GameEvent[]): void {
  const name = cueOf(events);
  if (name) cue(name);
}
