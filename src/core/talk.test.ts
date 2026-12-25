import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { NICKNAMES, OVERHEARD, VOICES, WALKERS } from '../data/talk';
import { newNicknames, nicknameCount } from './nicknames';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { callOf, pickOverheard, pickSay, QUIET_DAYS, sayKey, WHEN } from './talk';
import { weatherOn } from './world';

const data = getGameData();
const fresh = (): GameState => structuredClone(createInitialState(data, { seed: 'talk', now: 0 }));
const lines = [
  ...Object.values(VOICES).flatMap((v) => v.lines),
  ...Object.values(OVERHEARD).flatMap((list) =>
    list.map(([w, ...t]) => [w!, t.join('|')] as const),
  ),
];
/** 말을 걸고 들은 것으로 적는다 */
const hear = (s: GameState, who: string | number, news: string[] = [], idle: string[] = []) => {
  const said = pickSay(s, data, who, news, idle)!;
  return { said, next: reduce(s, { type: 'talk/heard', key: said.key }, data).state };
};

it('모든 말의 때를 알고, 가리키는 것이 있고, 같은 말이 없다', () => {
  const ids = new Set([
    ...data.world.weather.kinds.map((w) => w.id),
    ...data.game.calendar.seasons.map((w) => w.id),
    ...data.pets.pets.map((p) => p.id),
    ...data.fields.fields.flatMap((f) => f.doors.map((d) => d.id)),
    ...data.jobs.explore.sites.map((x) => x.id),
    ...data.works.projects.map((x) => x.id),
    ...data.works.assets.map((x) => x.id),
    ...data.reputation.tiers.map((x) => x.id),
    ...data.jobs.fishing.lords.map((x) => x.zone),
    ...data.grades.map((x) => x.id),
    'bad',
    'any',
  ]);
  const prefix: Record<string, string> = { sky: 'weather.', season: 'season.', grade: 'grade.g' };
  for (const [when] of lines)
    for (const term of when.split(' ').filter(Boolean)) {
      const [id, a = ''] = term.split(':');
      expect(WHEN, term).toHaveProperty(id!);
      if (
        ['sky', 'season', 'grade', 'pet', 'boss', 'trail', 'work', 'asset', 'rep', 'lord'].includes(
          id!,
        ) &&
        a
      )
        expect(ids, term).toContain((prefix[id!] ?? '') + a);
      if (id === 'stat') {
        const item = /^(?:caught|mined|gathered|used)\.(.+)/.exec(a)?.[1];
        if (item) expect(data.itemById, term).toHaveProperty([item]);
      }
    }
  const texts = lines.map(([, t]) => t);
  expect(new Set(texts).size).toBe(texts.length);
  expect(new Set(texts.map(sayKey)).size).toBe(texts.length);
  expect(texts.length).toBeGreaterThan(320);
  for (const n of data.neighbors.people) expect(VOICES[n.id]!.lines.length).toBeGreaterThan(15);
  for (const m of data.maps.maps) expect(WALKERS[m.region]).toHaveLength(m.walkers.length);
});

it('지금 맞는 말이 먼저 나오고, 며칠 안에는 되풀이하지 않는다', () => {
  let s = fresh();
  const seen: string[] = [];
  let tier = Infinity;
  const all = VOICES.porter!.lines;
  for (let i = 0; i < 5; i++) {
    const { said, next } = hear(s, 0);
    expect(seen).not.toContain(said.key);
    seen.push(said.key);
    const when = all.find(([, t]) => sayKey(t) === said.key)![0];
    const now = Math.max(
      0,
      ...when
        .split(' ')
        .filter(Boolean)
        .map((t) => WHEN[t.split(':')[0]!]![0]),
    );
    expect(now).toBeLessThanOrEqual(tier);
    tier = now;
    s = next;
  }
  // 할 말이 떨어져도 말은 한다
  for (let i = 0; i < 30; i++) s = hear(s, 0).next;
  // 며칠 지나면 들은 표를 지운다
  s = structuredClone(s);
  s.clock.day += QUIET_DAYS;
  expect(Object.keys(hear(s, 0).next.talk.said)).toHaveLength(1);
});

it('오늘의 소식은 늘 하던 말보다 먼저다', () => {
  let s = fresh();
  const talk = Array.from({ length: 12 }, () => {
    const r = hear(s, 'neighbor.dallae', ['별똥이 온대요.'], ['내일 봐요.']);
    s = r.next;
    return r.said.text;
  });
  const [news, idle] = [talk.indexOf('별똥이 온대요.'), talk.indexOf('내일 봐요.')];
  expect(news).toBeGreaterThanOrEqual(0);
  if (idle >= 0) expect(news).toBeLessThan(idle);
});

it('어제 한 일을 알아본다', () => {
  const s = fresh();
  const report = { type: 'day/settled' } as GameState['log'][number];
  const lost = {
    type: 'field/fought',
    foeId: 'foe.boar',
    outcome: 'lost',
    items: [],
    scroll: false,
  } as GameState['log'][number];
  s.log = [report, lost, report];
  const c = { state: s, data, who: 'porter', pets: [], today: [], yesterday: [lost] };
  expect(WHEN.yest![1](c, 'lost')).toBe(true);
  expect(WHEN.yest![1](c, 'boss')).toBe(false);
  let now = s;
  const heard = Array.from({ length: 8 }, () => {
    const r = hear(now, 'neighbor.dallae');
    now = r.next;
    return r.said.text;
  });
  expect(heard.some((t) => t.includes('업혀 왔다'))).toBe(true);
});

it('별명은 예순 가지이고, 처음에는 하나도 없다', () => {
  expect(NICKNAMES).toHaveLength(60);
  expect(new Set(NICKNAMES.map((n) => n.id)).size).toBe(60);
  expect(new Set(NICKNAMES.map((n) => n.name)).size).toBe(60);
  const s = fresh();
  for (const n of NICKNAMES) expect(nicknameCount(s, data, n), n.id).toBeGreaterThanOrEqual(0);
  expect(newNicknames(s, data)).toEqual([]);
});

it('얻은 별명만 달 수 있고, 달면 그 이름으로 부른다', () => {
  let s = fresh();
  s.stats['odd.rain'] = 12;
  expect(callOf(s, 'neighbor.dallae')).toBeNull();
  expect(reduce(s, { type: 'talk/name', id: 'nick.rain' }, data).events[0]).toMatchObject({
    type: 'action/rejected',
  });
  const r = reduce(s, { type: 'talk/count' }, data);
  expect(r.events).toEqual([{ type: 'talk/named', ids: ['nick.rain'] }]);
  expect(reduce(r.state, { type: 'talk/count' }, data).events).toEqual([]);
  s = reduce(r.state, { type: 'talk/name', id: 'nick.rain' }, data).state;
  expect(callOf(s, 'neighbor.dallae')).toBe('비만 오면 나오는 사람, 어서 와요!');
  expect(callOf(s, 'scholar')).toBe('비만 오면 나오는 사람이 아니시오!');
  s = structuredClone(s);
  s.talk.got.push('nick.forget');
  s.talk.name = 'nick.forget';
  expect(callOf(s, 'scholar')).toBe('깜빡 대장이 아니시오!');
  // 빈칸이 그대로 남는 말이 없다
  for (const who of Object.keys(VOICES))
    for (let i = 0; i < 25; i++) {
      const r2 = hear(s, who);
      expect(r2.said.text).not.toMatch(/[{}]/);
      s = r2.next;
    }
});

it('비 오는 날에 한 일과 휘두른 막대기를 센다', () => {
  let s = fresh();
  while (!weatherOn(data, s.meta, s.clock.day).wet) s.clock.day += 1;
  s = reduce(s, { type: 'talk/heard', key: '', ouch: true }, data).state;
  expect(s.stats['odd.ouch']).toBe(1);
  expect(s.talk.said).toEqual({});
});

it('걸어 다니는 집에 놓은 꾸미개를 센다(옛 아홉 자리가 아니다)', () => {
  const s = fresh();
  s.home.put = { 'decor.plant': [4, 4], 'decor.lamp': [5, 4] };
  expect(
    nicknameCount(
      s,
      data,
      NICKNAMES.find((n) => n.of === '@room')!,
    ),
  ).toBe(2);
});

it('두 이웃의 말(M9-40g): 누가 만나도 할 말이 있고, 며칠 안에는 되풀이하지 않는다', () => {
  const ids = data.neighbors.people
    .filter((n) => n.region === data.game.start.regionId)
    .map((n) => n.id);
  for (const a of ids)
    for (const b of ids) {
      if (a === b) continue;
      let s = fresh();
      const heard = new Set<string>();
      for (;;) {
        const r = pickOverheard(s, data, a, b);
        if (!r) break;
        expect(heard.has(r.key)).toBe(false);
        heard.add(r.key);
        expect(new Set(r.lines.map(([who]) => who))).toEqual(new Set([a, b]));
        s = reduce(s, { type: 'talk/heard', key: r.key, aside: true }, data).state;
      }
      expect(heard.size, `${a}+${b}`).toBeGreaterThanOrEqual(1);
      expect(s.stats['odd.chat']).toBeUndefined();
      s = structuredClone(s);
      s.clock.day += QUIET_DAYS;
      expect(pickOverheard(s, data, a, b)).not.toBeNull();
    }
});
