/**
 * 별명(M9-40d, IDEAS 25가): 엉뚱한 짓을 알아봐 준다. 힘은 없고, 하나를 달면 마을 사람이 그 이름으로 부른다.
 * 거의 다 이미 있는 기록에서 센다. 새로 적는 것은 비 오는 날의 일·나눈 말·휘두른 막대기(stats의 `odd.`)뿐이다.
 * 한 번 얻은 것은 `talk.got`에 남는다(그때그때 달라지는 셈이 있어서).
 */
import type { GameData } from '../data';
import { NICKNAMES, type NicknameDef } from '../data/talk';
import { hasBeenIdle } from './dayLog';
import { heartsOf } from './neighbors';
import type { GameState } from './state';

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
const wins = (o: Record<string, number>) => Object.values(o).filter((n) => n > 0).length;

const COUNTS: Record<string, (s: GameState, data: GameData) => number> = {
  abyss: (s) => s.fields.abyss,
  dishes: (s) => Object.keys(s.kitchen.known).length,
  own: (s) => s.kitchen.own.filter(Boolean).length,
  affairs: (s) => Object.keys(s.affair.ended).length,
  notes: (s) => s.note.found.length,
  losses: (s) => [s.inn, s.wanderers, s.cards, s.ring].reduce((n, x) => n + sum(x.losses), 0),
  inn: (s) => wins(s.inn.wins),
  wander: (s) => wins(s.wanderers.wins),
  cards: (s) => s.cards.bouts,
  ring: (s) => wins(s.ring.wins),
  goblin: (s) => s.night.wins,
  watch: (s) => s.watch.wins,
  fury: (s) => sum(s.fields.furies),
  lords: (s) => wins(s.lords.wins),
  guests: (s, data) =>
    Object.values(s.guests.notes).filter((n) => n.hits >= data.jobs.haggle.params.fussy.regularAt)
      .length,
  tavern: (s) => Object.values(s.tavern.notes).reduce((n, x) => n + x.hits, 0),
  feud: (s) => sum(s.feud.won),
  bees: (s) => s.grove.hives.length,
  trees: (s) => s.grove.trees.filter(Boolean).length,
  room: (s) => s.fair.room.filter(Boolean).length,
  hearts: (s, data) => data.neighbors.people.filter((n) => heartsOf(s, data, n.id) >= 4).length,
  pets: (s) => s.pets.owned.length,
  rookie: (s, data) => (s.player.gradeId === data.game.start.gradeId ? s.clock.day : 0),
  // 처음 받은 낚싯대를 든 채로 낚시한 판 수
  bamboo: (s, data) => {
    const rod = s.tools.equipped[data.jobs.fishing.toolSlot];
    return rod && data.game.start.tools.includes(rod)
      ? (s.stats[`rounds.${data.jobs.fishing.id}`] ?? 0)
      : 0;
  },
  idle: (s) => (hasBeenIdle(s) ? 1 : 0),
  busy: (s) => Object.values(s.today.jobs).filter((n) => n > 0).length,
  day: (s) => s.clock.day,
  cheat: (s) => (s.meta.debugUsed ? 1 : 0),
};

/** 지금까지 얼마나 했는지 */
export function nicknameCount(state: GameState, data: GameData, def: NicknameDef): number {
  const key = def.of.slice(1);
  if (def.of[0] === '@') return COUNTS[key]!(state, data);
  if (def.of[0] !== '+') return state.stats[def.of] ?? 0;
  let n = 0;
  for (const id in state.stats) if (id.startsWith(key)) n += state.stats[id]!;
  return n;
}

/** 할 만큼 했는데 아직 알리지 않은 별명 */
export const newNicknames = (state: GameState, data: GameData): string[] =>
  NICKNAMES.filter(
    (n) => !state.talk.got.includes(n.id) && nicknameCount(state, data, n) >= n.min,
  ).map((n) => n.id);
