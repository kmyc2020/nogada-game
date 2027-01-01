/** M8-08a: 마을 밖 필드 — 나서기, 그날의 모습, 싸움·줍기, 우두머리 문, 돌아오는 세 가지 길, 야영 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { trailRecord } from './explore';
import {
  doorOpensOn,
  fieldToday,
  maxHpOf,
  petHere,
  roadOf,
  whereAt,
  type FightResult,
} from './field';
import { fieldTripFor } from './fieldPlan';
import { foodValue, addPet } from './pets';
import { statValue } from './progression';
import { outfitEffects } from './outfit';
import { MIGRATIONS } from './save/migrations';
import { makeSaveFile, readSaveText, saveFileToJson } from './save';
import { reduce } from './reducer';
import { itemCount } from './selectors';
import { createInitialState, type GameState } from './state';
import { minutesLeftOf } from './time';

const data = getGameData();
const { params } = data.fields;
const bamboo = data.fieldById['field.bamboo']!;
const flat = data.fieldById['field.flatrock']!;
const site = data.trailById['trail.backhill']!;
const door = bamboo.doors[0]!;
const RICE = 'supply.riceball';
const home = 'region.mulbitnaru';

const act = (s: GameState, a: Action) => reduce(s, a, data);
const no = (s: GameState, a: Action) => {
  const e = act(s, a).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
/** 거부되지 않는 행동들을 차례로 */
const run = (s: GameState, ...actions: Action[]): GameState =>
  actions.reduce((now, a) => {
    expect(no(now, a), a.type).toBeNull();
    return act(now, a).state;
  }, s);

function hiker(seed = 'field', stock: Record<string, number> = { [RICE]: 6 }): GameState {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g2';
  s.player.money = 50_000;
  s.stats['money.earned'] = 15_000;
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  s.today.jobs['job.explore'] = 1; // 하루 첫 판 덤은 따로 본다
  for (const [itemId, qty] of Object.entries(stock))
    s.inventory.push({ itemId, qty, age: 0, quality: 0 });
  return s;
}
const enter = (foods: string[] = [], bombs = 0): Action => ({
  type: 'field/enter',
  to: bamboo.id,
  foods,
  bombs,
});
const go = (to: string): Action => ({ type: 'field/go', to });
const won = (hp = 50, more: Partial<FightResult> = {}): FightResult => ({
  outcome: 'won',
  hp,
  ate: 0,
  bombs: 0,
  ...more,
});
const today = (s: GameState) => fieldToday(s, s.fields.out!.at)!;

describe('나서고 돌아오기', () => {
  it('문을 나서면 시간이 흐르고 필드에 선다. 돌아오면 얻은 것이 창고로 들어가고 탐험 한 판이 된다', () => {
    const s = hiker();
    const out = run(s, enter([RICE, RICE]));
    expect(whereAt(out)).toBe(bamboo.id);
    expect(out.player.regionId).toBe(home);
    expect(minutesLeftOf(s, data) - minutesLeftOf(out, data)).toBe(params.crossMin);
    expect(out.fields.out).toMatchObject({ hp: maxHpOf(s, data), belt: [RICE, RICE] });
    const node = today(out).nodes[0]!;
    const picked = run(out, { type: 'field/pick', node: 0 });
    expect(itemCount(picked, node.itemId)).toBe(itemCount(s, node.itemId));
    const r = act(picked, go(home));
    expect(r.state.fields.out).toBeNull();
    expect(itemCount(r.state, node.itemId)).toBe(itemCount(s, node.itemId) + node.qty);
    expect(r.events.find((e) => e.type === 'job/completed')).toMatchObject({
      jobId: 'job.explore',
      zoneId: site.id,
      hours: 1,
      trip: { won: false, lost: false },
    });
    expect(r.state.stats['rounds.job.explore']).toBe(1);
    expect(r.state.self.xp).toBeGreaterThan(0);
    expect(trailRecord(r.state, site.id).trips).toBe(1);
  });

  it('무기·등급·남은 시간이 모자라면 나설 수 없고, 필드에서는 마을 일을 할 수 없다', () => {
    const bare = hiker();
    delete bare.tools.equipped['slot.weapon'];
    expect(no(bare, enter())).toBe('no-tool');
    const low = hiker();
    low.player.gradeId = 'grade.g1';
    expect(no(low, enter())).toBe('locked');
    const late = hiker();
    late.clock.hour = 19;
    late.clock.minute = 40;
    expect(no(late, enter())).toBe('not-enough-time');
    expect(no(hiker(), { type: 'job/start', jobId: 'job.explore', zoneId: site.id })).toBe(
      'locked',
    );
    const out = run(hiker(), enter());
    for (const a of [
      { type: 'day/sleep' },
      { type: 'market/sell', itemId: RICE, age: 0, qty: 1 },
      { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' },
    ] as const)
      expect(no(out, a)).toBe('in-field');
    expect(no(out, enter())).toBe('unknown-field');
    expect(no(out, go('field.nowhere'))).toBe('unknown-field');
    for (const a of [
      { type: 'field/rest' },
      { type: 'field/scroll' },
      { type: 'field/camp' },
    ] as const)
      expect(no(hiker(), a)).toBe('not-in-field');
  });

  it('창고에 있는 먹을 것과 화약만, 정한 수까지 챙긴다', () => {
    const s = hiker('pack', { [RICE]: 2, 'supply.dynamite': 9, 'fish.goby': 3 });
    const out = run(s, enter([RICE, RICE, RICE, 'fish.goby', RICE], 9)).fields.out!;
    expect(out.belt).toEqual([RICE, RICE]);
    expect(out.bombs).toBe(data.jobs.explore.params.packBombs);
  });

  it('귀환 주문서는 시간을 쓰지 않고 마을로 돌아온다', () => {
    const out = run(hiker('scroll', { [params.scroll]: 1 }), enter(), go(flat.id));
    const back = run(out, { type: 'field/scroll' });
    expect(whereAt(back)).toBe(home);
    expect(back.clock).toEqual(out.clock);
    expect(itemCount(back, params.scroll)).toBe(0);
    expect(no(run(back, enter()), { type: 'field/scroll' })).toBe('not-enough-items');
  });

  it('저물면 걸어 돌아가 이튿날 늦게 시작하거나, 야영하고 그 자리에서 새날을 맞는다', () => {
    const out = run(hiker(), enter([RICE, RICE]), go(flat.id), { type: 'field/pick', node: 0 });
    expect(no(out, { type: 'field/walk' })).toBe('too-early');
    const dusk = structuredClone(out);
    dusk.clock.hour = data.game.calendar.dayEndHour;
    dusk.clock.minute = 0;
    dusk.fields.out!.hp = 5;
    expect(no(dusk, go(bamboo.id))).toBe('not-enough-time');
    const walked = run(dusk, { type: 'field/walk' });
    const { dayStartHour } = data.game.calendar;
    expect(walked.clock).toEqual({ day: 2, hour: dayStartHour + params.lateHours, minute: 0 });
    expect(walked.fields.out).toBeNull();

    const camped = run(run(dusk, { type: 'field/eat' }), { type: 'field/camp' });
    expect(camped.clock).toEqual({ day: 2, hour: dayStartHour, minute: 0 });
    expect(whereAt(camped)).toBe(flat.id);
    expect(camped.fields.out).toMatchObject({ hp: maxHpOf(camped, data), belt: [RICE, RICE] });
    expect(camped.fields.out!.bag).toEqual(out.fields.out!.bag);
    expect(camped.lastReport?.day).toBe(1);
    expect(today(camped).nodes.every((n) => !n.done)).toBe(true);
  });
});

describe('한 일이 없는 나들이와 진 날', () => {
  it('아무것도 하지 않고 돌아오면 한 판으로 치지 않는다', () => {
    const s = hiker();
    const r = act(run(s, enter()), go(home));
    expect(r.state.fields.out).toBeNull();
    expect(r.state.self.xp).toBe(s.self.xp);
    expect(r.state.jobs.mastery).toEqual(s.jobs.mastery);
    expect(r.state.today.jobs).toEqual(s.today.jobs);
    expect(trailRecord(r.state, site.id).trips).toBe(0);
    // 하나라도 주우면 한 판이다
    const did = run(s, enter(), { type: 'field/pick', node: 0 }, go(home));
    expect(did.self.xp).toBeGreaterThan(s.self.xp);
    expect(trailRecord(did, site.id).trips).toBe(1);
  });

  it('분이 남은 시각에 져도 그날 저녁에 깬다', () => {
    const s = hiker();
    s.clock.minute = 30;
    const result = { outcome: 'lost' as const, hp: 0, ate: 0, bombs: 0 };
    const lost = run(s, enter(), { type: 'field/fight', foe: 0, result });
    expect(lost.fields.out).toBeNull();
    expect(lost.clock).toMatchObject({ day: 1, hour: 17, minute: 0 });
  });
});

describe('그날의 모습', () => {
  it('발자국 읽기: 이름난 사냥꾼은 지도에서 오늘의 적과 줍는 것을 본다', () => {
    const s = structuredClone(run(hiker(), enter()));
    expect(fieldTripFor(s, data)!.tracks).toBe(false);
    s.fame.points['fame.hunter'] = 1e6;
    expect(fieldTripFor(s, data)!.tracks).toBe(true);
  });

  it('하루 안에서는 다시 가도 그대로이고, 날이 바뀌면 새로 난다', () => {
    const s = run(hiker(), enter(), { type: 'field/pick', node: 0 });
    const again = run(s, go(home), enter());
    expect(today(again)).toEqual(today(s));
    expect(no(again, { type: 'field/pick', node: 0 })).toBe('nothing-here');
    const next = run(again, go(home), { type: 'day/sleep' }, enter());
    expect(today(next)).not.toEqual(today(s));
    expect(run(hiker(), enter()).fields).toEqual(run(hiker(), enter()).fields);
    for (const f of [bamboo, flat]) {
      const day = fieldToday(run(hiker('n'), enter(), go(flat.id)), f.id)!;
      expect(day.foes.length).toBeGreaterThanOrEqual(f.foes.count[0]);
      expect(new Set(day.foes.map((x) => x.at)).size).toBe(day.foes.length);
      expect(new Set(day.nodes.map((x) => x.at)).size).toBe(day.nodes.length);
    }
  });

  it('희귀 재료는 안쪽 필드에 있고, 없는 날이 이어지면 꼭 나온다', () => {
    const { rareBy } = data.jobs.explore.params;
    for (let i = 0; i < 20; i++) {
      const s = hiker(`rare${i}`);
      s.explore[site.id] = { trips: 5, best: 2, dry: rareBy - 1, wins: 0, tired: 0 };
      const out = run(s, enter());
      expect(today(out).nodes.some((n) => n.rare)).toBe(false);
      const deep = run(out, go(flat.id));
      const at = today(deep).nodes.findIndex((n) => n.rare === site.rare);
      expect(at).toBeGreaterThanOrEqual(0);
      const got = run(deep, { type: 'field/pick', node: at });
      expect(got.fields.out!.bag[site.rare]).toBe(1);
      expect(trailRecord(got, site.id).dry).toBe(0);
    }
  });

  it.each(['pet.puppy', 'pet.otter', 'pet.magpie'])(
    '%s: 정해진 필드에서 하루 한 번 먹이를 받고, 정한 횟수면 친해진다',
    (petId) => {
      const pet = data.petById[petId]!;
      const field = [bamboo, flat].find((f) => f.meets.forks.includes(pet.meet!.fork))!;
      const food = data.items.find((i) => foodValue(data, pet, i.id) > 0)!.id;
      let s = hiker(petId, { [food]: 9, 'supply.wax': 1 });
      for (const other of data.pets.pets)
        if (other !== pet && other.id !== 'pet.badger') addPet(s, data, other.id);
      s = run(s, enter());
      if (field === flat) s = run(s, go(flat.id));
      expect(no(s, { type: 'field/meet', itemId: 'supply.wax' })).toBe('pet-dislikes');
      for (let n = 1; n <= pet.meet!.gifts; n++) {
        expect(petHere(s, data, field)).toBe(pet);
        const r = act(s, { type: 'field/meet', itemId: food });
        expect(r.events[0]).toMatchObject({ type: 'field/met', friend: n === pet.meet!.gifts });
        expect(petHere(r.state, data, field)).toBeNull();
        s = run(r.state, { type: 'field/camp' });
      }
      // 그 뒤로는 가끔 또 만난다(M8-08f). 사귄 날에는 나오지 않는다
      s = structuredClone(s);
      s.pets.owned.find((p) => p.kind === pet.id)!.day = s.clock.day;
      expect(petHere(s, data, field)).toBeNull();
      expect(s.fields.out!.met).toHaveLength(pet.meet!.gifts);
    },
  );
});

describe('싸움', () => {
  it('이기면 전리품이 배낭에 들어가고 20분이 흐른다', () => {
    const s = run(hiker(), enter([RICE]));
    const foe = today(s).foes[0]!;
    const r = act(s, { type: 'field/fight', foe: 0, result: won(41.5, { ate: 1 }) });
    expect(r.state.fields.out).toMatchObject({
      hp: 42,
      belt: [],
      used: { [RICE]: 1 },
      fights: 1,
      bag: { [foe.loot[0]!.itemId]: foe.loot[0]!.qty },
    });
    expect(itemCount(r.state, RICE)).toBe(itemCount(s, RICE) - 1);
    expect(minutesLeftOf(s, data) - minutesLeftOf(r.state, data)).toBe(params.fightMin);
    expect(no(r.state, { type: 'field/fight', foe: 0, result: won() })).toBe('nothing-here');
  });

  it('지면 얻은 것은 쓰러진 자리에 보따리로 남고 그날 저녁에 깬다', () => {
    const s = run(hiker(), enter([RICE]), { type: 'field/pick', node: 0 });
    const result = { outcome: 'lost', hp: 0, ate: 0, bombs: 0 } as const;
    const r = act(s, { type: 'field/fight', foe: 0, result });
    expect(whereAt(r.state)).toBe(home);
    expect(r.state.clock).toMatchObject({ day: 1, hour: 17, minute: 0 });
    const got = today(s).nodes[0]!;
    expect(itemCount(r.state, got.itemId)).toBe(itemCount(s, got.itemId));
    // 가져간 것은 잃지 않는다
    expect(itemCount(r.state, RICE)).toBe(itemCount(s, RICE));
    expect(r.state.player.money).toBe(s.player.money);
    const spot = data.fieldById[bamboo.id]!.foes.spots[today(s).foes[0]!.at]!;
    expect(r.state.fields.bundles).toEqual([
      { no: 1, field: bamboo.id, at: [...spot], day: 1, bag: s.fields.out!.bag, haul: [] },
    ]);
    expect(r.events.find((e) => e.type === 'job/completed')).toMatchObject({
      items: [],
      trip: { lost: true },
    });
    expect(r.events.find((e) => e.type === 'field/fell')).toMatchObject({
      fieldId: bamboo.id,
      left: true,
      fetched: true,
      first: true,
    });
    expect(r.state.together.carried).toBe(1);
  });

  it('빈손으로 쓰러지면 보따리가 없고, 또 쓰러지면 둘이 되고, 되찾으면 창고로 온다', () => {
    const result = { outcome: 'lost', hp: 0, ate: 0, bombs: 0 } as const;
    const fall: Action = { type: 'field/fight', foe: 0, result };
    const pick: Action = { type: 'field/pick', node: 0 };
    const empty = act(run(hiker(), enter()), fall);
    expect(empty.state.fields.bundles).toEqual([]);
    expect(empty.events.find((e) => e.type === 'field/fell')).toMatchObject({ left: false });
    const sleep: Action = { type: 'day/sleep' };
    let s = run(hiker(), enter(), pick, fall, sleep, enter(), pick, fall, sleep, sleep, sleep);
    expect(s.fields.bundles.map((b) => b.no)).toEqual([1, 2]);
    expect(no(s, { type: 'field/bundle', no: 1 })).toBe('not-in-field');
    const want = s.fields.bundles[0]!.bag;
    s = run(s, enter());
    expect(no(s, { type: 'field/bundle', no: 9 })).toBe('nothing-here');
    const back = act(s, { type: 'field/bundle', no: 1 });
    expect(back.state.fields.out!.bag).toEqual(want);
    expect(back.state.fields.bundles.map((b) => b.no)).toEqual([2]);
    const done = run(back.state, go(home));
    for (const [id, qty] of Object.entries(want))
      expect(itemCount(done, id) - itemCount(s, id)).toBeGreaterThanOrEqual(qty);
    // 둘째 보따리를 또 쓰러진 자리로 옮겨도 첫 업힌 날은 그대로다
    expect(done.together.carried).toBe(1);
  });

  it('지고 있던 산삼은 약이 되어 보따리에 남고, 그 자리는 한동안 비어 있다', () => {
    const s = run(hiker(), enter());
    const owner = data.fieldById[bamboo.id]!.owner!;
    const result = { outcome: 'lost', hp: 0, ate: 0, bombs: 0 } as const;
    const r = act(s, {
      type: 'field/fight',
      foe: 0,
      result,
      big: { spots: [1], how: 'sell' },
    });
    expect(r.state.fields.bundles[0]!.bag).toEqual({ [owner.brew.item]: owner.brew.qty });
    expect(r.state.fields.wild[bamboo.id]!.roots).toEqual([0, 1, 0]);
    expect(r.state.player.money).toBe(s.player.money);
  });

  it('달래의 국에 다친 펫이 낫고, 쓰러진 펫은 그대로다', () => {
    const s = structuredClone(run(hiker(), enter()));
    addPet(s, data, 'pet.puppy', { exp: 0 }).hp = 0.4;
    addPet(s, data, 'pet.puppy', { exp: 0 }).hp = 0;
    const hps = s.pets.owned.slice(-2).map((p) => p.no);
    const result = { outcome: 'lost', hp: 0, ate: 0, bombs: 0 } as const;
    const r = act(s, { type: 'field/fight', foe: 0, result });
    const hp = (n: number) => r.state.pets.owned.find((p) => p.no === n)!.hp;
    expect(hps.map(hp)).toEqual([1, 0]);
  });

  it('말이 안 되는 결과는 받지 않는다', () => {
    const s = run(hiker(), enter([RICE], 0));
    const bad: Partial<FightResult>[] = [
      { hp: 0 },
      { hp: maxHpOf(s, data) + 1 },
      { hp: NaN },
      { outcome: 'lost' },
      { ate: 2 },
      { ate: -1 },
      { bombs: 1 },
      { outcome: 'draw' as never },
    ];
    for (const b of bad)
      expect(no(s, { type: 'field/fight', foe: 0, result: won(50, b) })).toBe('invalid-result');
    expect(no(s, { type: 'field/fight', foe: 99, result: won() })).toBe('nothing-here');
  });

  it('우두머리를 이기면 그 자리에서 길이 뚫리고, 문은 며칠 뒤 다시 열린다', () => {
    const s = run(hiker(), enter(), { type: 'field/light', door: door.id });
    expect(s.fields.doors).toEqual({ [door.id]: 0 });
    expect(no(s, { type: 'field/light', door: door.id })).toBe('already-done');
    const cut = statValue(s, data, 'travel.hoursCut');
    const fight: Action = { type: 'field/door', door: door.id, result: won() };
    const r = act(s, fight);
    expect(r.events[0]).toMatchObject({ door: door.id, outcome: 'won', firstWin: true });
    expect(statValue(r.state, data, 'travel.hoursCut')).toBe(cut + 1);
    expect(r.state.fields.out!.bag[site.rare]).toBe(1);
    expect(no(r.state, fight)).toBe('door-closed');
    expect(doorOpensOn(r.state, data, door)).toBe(1 + door.again);
    const back = act(r.state, go(home));
    expect(back.events.find((e) => e.type === 'job/completed')).toMatchObject({
      trip: { won: true, firstWin: true, rare: true },
    });
    expect(trailRecord(back.state, site.id)).toMatchObject({ trips: 1, wins: 1, tired: 0 });
    let later = back.state;
    for (let d = 0; d < door.again; d++) later = run(later, { type: 'day/sleep' });
    expect(act(run(later, enter()), fight).events[0]).toMatchObject({ outcome: 'won' });
  });

  it('우두머리에게 지면 다음번에는 지쳐 있고, 한 시간이 안 남으면 들어갈 수 없다', () => {
    const s = run(hiker(), enter());
    const lost = { outcome: 'lost', hp: 0, ate: 0, bombs: 0 } as const;
    const r = act(s, { type: 'field/door', door: door.id, result: lost });
    expect(trailRecord(r.state, site.id)).toMatchObject({ tired: 1, wins: 0, trips: 1 });
    const late = structuredClone(s);
    late.clock.hour = data.game.calendar.dayEndHour - 1;
    late.clock.minute = 10;
    expect(no(late, { type: 'field/door', door: door.id, result: won() })).toBe('not-enough-time');
  });

  it('모닥불은 하루에 한 번, 허리춤의 먹을 것은 걸으면서도 먹는다', () => {
    const s = structuredClone(run(hiker(), enter([RICE])));
    expect(no(s, { type: 'field/rest' })).toBe('nothing-here');
    s.fields.out!.hp = 10;
    const rested = run(s, { type: 'field/rest' });
    const heal = Math.round(maxHpOf(s, data) * params.fireHeal);
    expect(rested.fields.out!.hp).toBe(Math.min(maxHpOf(s, data), 10 + heal));
    expect(no(rested, { type: 'field/rest' })).toBe('already-done');
    expect(no(rested, { type: 'field/eat' })).toBe('nothing-here');
    const hurt = structuredClone(rested);
    hurt.fields.out!.hp = 10;
    const ate = run(hurt, { type: 'field/eat' });
    expect(ate.fields.out).toMatchObject({ belt: [], used: { [RICE]: 1 } });
    expect(ate.fields.out!.hp).toBeGreaterThan(10);
  });
});

describe('숲길로 옆 마을까지 (M8-08b)', () => {
  const trader = (wins: Record<string, number> = {}) => {
    const s = hiker('road');
    s.player.gradeId = 'grade.g5';
    for (const [id, n] of Object.entries(wins))
      s.explore[id] = { trips: 1, best: 4, dry: 0, wins: n, tired: 0 };
    return s;
  };
  const from = (to: string): Action => ({ type: 'field/enter', to, foods: [], bombs: 0 });

  it('첫날 소굴 두목을 꺾고 돌아와 일옷 위에 걸치면 하루 한 번 잠입한다', () => {
    const start = trader();
    const dress: Action = { type: 'outfit/guise', guise: 'bandit' };
    expect(no(start, dress)).toBe('tool-not-owned');
    const path = [enter(), go(flat.id), go('field.mossbog')];
    const den = run(start, ...path, go('field.den'));
    expect(den.fields.out?.at).toBe('field.den');
    const beat = run(den, {
      type: 'field/door',
      door: 'door.bandit_chief',
      result: won(den.fields.out!.hp),
    });
    expect(beat.outfit.guises).toEqual(['bandit']);
    expect(beat.outfit.guise).toBeNull();
    const town = run(beat, go('field.mossbog'), go(flat.id), go(bamboo.id), go(home));
    const dressed = run(town, dress);
    expect(outfitEffects(dressed, data)).toEqual(outfitEffects(town, data));
    expect(run(dressed, { type: 'outfit/guise', guise: null }).outfit).toEqual(town.outfit);
    const loaded = readSaveText(saveFileToJson(makeSaveFile(dressed, '1.58.0', 1)), data);
    expect(loaded).toMatchObject({ ok: true, file: { state: { outfit: { guise: 'bandit' } } } });
    const bog = run(dressed, ...path);
    const sneak = act(bog, go('field.den'));
    expect(sneak.events).toContainEqual({ type: 'guise/enter' });
    expect(sneak.state.fields.out?.at).toBe('field.mossbog');
    expect(sneak.state.player.money).toBe(bog.player.money);
    const again = act(sneak.state, go('field.den'));
    expect(again.events).toContainEqual({ type: 'guise/used' });
    expect(again.state.clock).toEqual(sneak.state.clock);
    const tomorrow = run(sneak.state, { type: 'field/camp' });
    expect(act(tomorrow, go('field.den')).events).toContainEqual({ type: 'guise/enter' });
  });

  it('예전 저장에서는 두목을 이긴 사람의 옷장에만 넣는다', () => {
    for (const day of [0, 1]) {
      const outfit = { owned: ['wear.fisher/hat'], worn: { hat: 'wear.fisher' }, auto: false };
      const old = {
        meta: { saveVersion: 76 },
        fields: { doors: { 'door.bandit_chief': day } },
        outfit,
      };
      expect(MIGRATIONS[76]!(old).outfit).toEqual({
        ...outfit,
        guise: null,
        guises: day ? ['bandit'] : [],
      });
    }
  });

  it('길의 차례는 어느 필드에서 봐도 같고, 샛길은 갈라지는 곳 뒤에 온다', () => {
    const names = (id: string) => roadOf(data, id).map((r) => (r.side ? `(${r.id})` : r.id));
    const north = [
      home,
      'field.bamboo',
      'field.flatrock',
      'field.mossbog',
      '(field.temple)',
      '(field.den)',
      'region.soljae',
    ];
    const south = [home, 'field.mudflat', 'field.pools', 'field.gallery', 'region.meonmul'];
    // 달그늘은 섬에서 나갔다 섬으로 돌아온다. 달 우물은 두 곳에서 닿지만 한 번만 적는다
    const isle = ['region.meonmul', 'field.deerpass', '(field.well)', 'field.cliff'];
    // 눈 고개는 솔재에서 올라갔다 되돌아온다. 그 너머가 얼음 폭포다
    const peak = ['region.soljae', 'field.snowpass', 'field.icefall'];
    for (const f of data.fields.fields)
      expect(names(f.id), f.id).toEqual(
        [north, south, isle, peak].find((way) => way.some((n) => n.includes(f.id))),
      );
  });

  it('모든 필드의 길은 되돌아올 수 있고, 마을의 문은 그 마을로 나오는 필드로만 난다', () => {
    for (const f of data.fields.fields)
      for (const e of f.exits) {
        const other = data.fieldById[e.to];
        if (other)
          expect(
            other.exits.map((x) => x.to),
            `${f.id} → ${e.to}`,
          ).toContain(f.id);
        else expect(data.regionById[e.to], e.to).toBeDefined();
      }
  });

  it('물빛나루에서 솔재까지 걸으면 두 시간이 흐르고, 배낭은 솔재 창고에 풀린다', () => {
    let s = run(trader(), enter());
    const left = minutesLeftOf(s, data);
    const node = today(s).nodes[0]!;
    s = run(
      s,
      { type: 'field/pick', node: 0 },
      go(flat.id),
      go('field.mossbog'),
      go('region.soljae'),
    );
    expect(left - minutesLeftOf(s, data)).toBe(params.crossMin * 3);
    expect(s.player.regionId).toBe('region.soljae');
    expect(s.fields.out).toBeNull();
    expect(itemCount(s, node.itemId)).toBeGreaterThanOrEqual(node.qty);
    // 물빛나루에 두고 온 것은 그곳 창고에 있다
    expect(s.depots[home]!.some((l) => l.itemId === RICE)).toBe(true);
    expect(s.stats['travel.trips']).toBe(1);
    // 솔재 문으로 도로 나서면 이끼 늪이다
    expect(whereAt(run(s, from('field.mossbog')))).toBe('field.mossbog');
  });

  it('섬으로 가는 물길은 이무기를 쫓아내야 열린다', () => {
    const inside = (s: GameState) =>
      run(s, from('field.mudflat'), go('field.pools'), go('field.gallery'));
    expect(no(inside(trader()), go('region.meonmul'))).toBe('locked');
    const s = run(inside(trader({ 'trail.grotto': 1 })), go('region.meonmul'));
    expect(s.player.regionId).toBe('region.meonmul');
    expect(whereAt(run(s, from('field.gallery')))).toBe('field.gallery');
  });

  it('이어 걸은 두 산길의 우두머리와 희귀 재료를 섞지 않는다', () => {
    const beat = (s: GameState, id: string) =>
      run(s, { type: 'field/door', door: id, result: won(s.fields.out!.hp) });
    let s = beat(run(trader({ 'trail.foggy': 1 }), enter()), door.id);
    s = beat(run(s, go(flat.id), go('field.mossbog')), 'door.toad');
    const e = act(s, go('region.soljae')).events.find((x) => x.type === 'job/completed');
    expect(e).toMatchObject({ trip: { siteId: site.id, won: true, firstWin: true } });

    // 뒷산의 희귀 재료를 들고 안개골로 나오면 안개골의 것을 찾은 것이 아니다
    const walk = run(trader(), enter(), go(flat.id), go('field.mossbog'));
    const found = structuredClone(walk);
    found.fields.out!.bag = { [site.rare]: 1 };
    found.fields.out!.rare = true;
    const f = act(found, go('region.soljae')).events.find((x) => x.type === 'job/completed');
    expect(f).toMatchObject({ trip: { siteId: 'trail.foggy', rare: false } });
  });

  it('등급이 모자라면 다음 숲에 들어설 수 없다', () => {
    const s = run(hiker(), enter(), go(flat.id));
    expect(no(s, go('field.mossbog'))).toBe('locked');
    expect(no(hiker(), from('field.pools'))).not.toBeNull();
  });
});
