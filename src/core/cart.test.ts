/** 수레 길(M9-84): 무엇을 싣고, 닿으면 얼마를 받고, 뺏기면 무엇을 잃는가 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { cartData } from '../data/cart';
import { fillFieldProps } from '../data/fieldProps';
import { COURSES } from '../minigames/cart/course';
import type { Action } from './actions';
import {
  canPull,
  CART_MARKET,
  cartGuards,
  cartItems,
  cartPicked,
  cartPower,
  cartRoutes,
  cartTeam,
  packCart,
  sackOf,
  type CartReport,
} from './cart';
import { xpForLevel } from './growth';
import { quoteSale } from './market';
import { addPet, petOf } from './pets';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { minutesLeftOf } from './time';

const data = getGameData();
fillFieldProps(data);
const HOME = 'region.mulbitnaru';
const SOL = 'region.soljae';
const ISLE = 'region.meonmul';
const FISH = 'fish.mackerel';
const lot = (itemId: string, qty: number, age = 0) => ({ itemId, qty, age, quality: 0 });

function peddler(grade = 'grade.g4'): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'cart', now: 0 }));
  s.player.gradeId = grade;
  s.inventory = [lot(FISH, 40), lot('wood.pine', 8), lot('gem.jade', 5), lot('supply.dynamite', 3)];
  return s;
}
const act = (s: GameState, a: Action) => reduce(s, a, data);
const why = (s: GameState, a: Action) => {
  const e = act(s, a).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
const report = (s: GameState, more: Partial<CartReport> = {}): Action => ({
  type: 'cart/finish',
  to: CART_MARKET,
  cart: 'hand',
  items: cartPicked(s, data),
  layers: 5,
  kept: [0, 1, 2, 3, 4],
  sacks: 0,
  done: true,
  ...more,
});
const have = (s: GameState, id: string) =>
  s.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);
const pack = (s: GameState, to = CART_MARKET, layers = 5) =>
  packCart(
    s,
    data,
    cartRoutes(s, data).find((r) => r.to === to)!,
    layers,
    cartPicked(s, data),
  );
/** 곁에 둘만 선다. 저마다 그 레벨로 */
function withPets(...kinds: [string, number][]): GameState {
  const s = peddler();
  s.pets.with = kinds.map(([kind, level]) => {
    const own = addPet(s, data, kind, { exp: xpForLevel(data, level) });
    own.cap = 5;
    return own.no;
  });
  return s;
}

describe('갈 곳', () => {
  it('대숲이 열리면 고개 너머 장, 숲이 다 열리면 다른 고장. 숲마다 수레 길이 있다', () => {
    expect(cartRoutes(peddler('grade.g1'), data)).toEqual([]);
    expect(cartRoutes(peddler('grade.g2'), data).map((r) => r.to)).toEqual([CART_MARKET]);
    const late = peddler('grade.g6');
    late.explore['trail.grotto'] = { trips: 1, best: 4, dry: 0, wins: 1, tired: 0 };
    const routes = cartRoutes(late, data);
    expect(routes.map((r) => r.to)).toEqual([CART_MARKET, SOL, ISLE]);
    for (const r of routes) for (const f of r.fields) expect(COURSES[f], f).toBeDefined();
    expect(routes[1]).toMatchObject({
      fields: ['field.bamboo', 'field.flatrock', 'field.mossbog'],
      back: false,
    });
    late.player.regionId = SOL;
    expect(cartRoutes(late, data)).toMatchObject([
      { to: HOME, back: true, fields: ['field.mossbog', 'field.flatrock', 'field.bamboo'] },
    ]);
  });
});

describe('누가 끌고 누가 지키나', () => {
  const FIGHTER_PULLER = 'pet.goat';
  it('혼자 끌던 녀석은 도적이 나오면 나서고, 둘이면 약한 쪽이 끈다', () => {
    const one = withPets([FIGHTER_PULLER, 40]);
    const alone = cartTeam(one, data, true);
    expect(alone.puller?.own.kind).toBe(FIGHTER_PULLER);
    expect(alone.guards).toHaveLength(1);
    expect(alone.lone).toBe(true);
    const mine = cartTeam(one, data, false);
    expect(mine).toMatchObject({ puller: null, lone: false });
    const two = withPets([FIGHTER_PULLER, 5], [FIGHTER_PULLER, 40]);
    const team = cartTeam(two, data, true);
    expect(team.lone).toBe(false);
    expect(team.puller!.own.no).toBe(two.pets.with[0]);
    expect(team.guards.map((p) => p.own.no)).toEqual([two.pets.with[1]]);
  });
});

describe('싣기', () => {
  it('위로 갈수록 비싸고, 보석과 쓸 것은 처음에 빼 둔다', () => {
    const s = peddler();
    const goods = pack(s);
    expect(goods).toHaveLength(5);
    expect(goods.map((b) => b.worth)).toEqual(goods.map((b) => b.worth).sort((a, b) => a - b));
    expect(cartItems(s, data)).toContain('gem.jade');
    expect(goods.every((b) => b.itemId === FISH || b.itemId === 'wood.pine')).toBe(true);
  });

  it('장터에 한꺼번에 파는 것보다 덤만큼 더 받는다', () => {
    const s = peddler();
    s.inventory = [lot(FISH, 12)];
    const goods = pack(s);
    const qty = goods.reduce((n, b) => n + b.qty, 0);
    expect(qty).toBe(12);
    const plain = quoteSale(s, data, FISH, 0, 12).net;
    const sum = goods.reduce((n, b) => n + b.worth, 0);
    expect(sum / plain).toBeCloseTo(cartData.market.mul, 1);
  });
});

describe('다녀오면', () => {
  it('고개 너머 장: 남은 보따리만큼 벌고, 뺏긴 것은 사라지고, 두 시간이 간다', () => {
    const s = peddler();
    const goods = pack(s);
    const { state, events } = act(s, report(s, { kept: [0, 1, 2, 3], sacks: 2 }));
    const want =
      goods.slice(0, 4).reduce((n, b) => n + b.worth, 0) +
      2 * sackOf(goods.reduce((n, b) => n + b.worth, 0));
    expect(state.player.money - s.player.money).toBe(want);
    expect(minutesLeftOf(s, data) - minutesLeftOf(state, data)).toBe(cartData.market.minutes);
    expect(state.player.regionId).toBe(HOME);
    for (const id of [FISH, 'wood.pine'])
      expect(have(s, id) - have(state, id)).toBe(
        goods.filter((b) => b.itemId === id).reduce((n, b) => n + b.qty, 0),
      );
    expect(events.find((e) => e.type === 'cart/finished')).toMatchObject({
      done: true,
      to: null,
      money: want,
      lost: [{ itemId: goods[4]!.itemId, qty: goods[4]!.qty }],
      best: true,
    });
    expect(state.stats['cart.best']).toBe(want);
    // 같은 날 또 팔면 값이 내려가 있다
    expect(state.market[HOME]![FISH]!.pressure).toBeGreaterThan(s.market[HOME]![FISH]!.pressure);
  });

  it('솔재: 그 고장에 닿고, 안 실은 것은 물빛나루에 남는다', () => {
    const s = peddler();
    const { state } = act(s, report(s, { to: SOL }));
    expect(state.player.regionId).toBe(SOL);
    expect(state.depots[HOME]!.some((l) => l.itemId === 'gem.jade')).toBe(true);
    expect(state.player.money).toBeGreaterThan(s.player.money);
  });

  it('도중에 돌아오면 뺏긴 것만 잃고 나머지는 그대로다', () => {
    const s = peddler();
    const goods = pack(s);
    const { state } = act(s, report(s, { kept: [0, 1, 2, 3], done: false }));
    expect(state.player.money).toBe(s.player.money);
    const gone = goods[4]!;
    expect(have(s, gone.itemId) - have(state, gone.itemId)).toBe(gone.qty);
    expect(minutesLeftOf(s, data) - minutesLeftOf(state, data)).toBe(60);
    expect(state.stats['cart.trips'] ?? 0).toBe(0);
  });

  it('있을 수 없는 결과와 못 갈 길은 거절한다', () => {
    const s = peddler();
    expect(why(s, report(s, { kept: [0, 0] }))).toBe('invalid-result');
    expect(why(s, report(s, { kept: [5] }))).toBe('invalid-result');
    expect(why(s, report(s, { layers: 6 }))).toBe('invalid-result');
    expect(why(s, report(s, { sacks: 4 }))).toBe('invalid-result');
    expect(why(s, report(s, { to: ISLE }))).toBe('no-route');
    expect(why(s, report(s, { cart: 'ox' }))).toBe('tool-not-owned');
    s.tools.owned.push('tool.vehicle.oxcart');
    expect(why(s, report(s, { cart: 'ox' }))).toBe('unknown-pet');
    s.clock.hour = data.game.calendar.dayEndHour - 1;
    expect(why(s, report(s))).toBe('not-enough-time');
  });
});

describe('지키는 펫', () => {
  /** 강아지는 레벨이 아니라 국을 먹고 자란 모습을 따른다(M9-75) */
  const power = (...kinds: [string, number, number?][]) => {
    const s = withPets(...kinds.map(([kind, level]): [string, number] => [kind, level]));
    kinds.forEach(([, , form = 0], i) => {
      s.pets.owned.find((p) => p.no === s.pets.with[i])!.form = form;
    });
    return cartPower(data, cartGuards(s, data));
  };
  it('자랄수록 벌벌 → 버팀 → 막아 냄 → 쓸어버림 → 절함', () => {
    expect(power()).toBe('none');
    expect(power(['pet.puppy', 1])).toBe('cower');
    expect(power(['pet.puppy', 10])).toBe('cower');
    expect(power(['pet.puppy', 5, 1])).toBe('hold');
    expect(power(['pet.puppy', 10, 2])).toBe('block');
    expect(power(['pet.white_cub', 1])).toBe('sweep');
    expect(power(['pet.firebird', 1])).toBe('bow');
  });
  it('일하는 펫은 지키지 않는다', () => {
    expect(power(['pet.otter', 10])).toBe('none');
    const s = withPets(['pet.otter', 10], ['pet.goat', 1]);
    expect(cartGuards(s, data).map((p) => p.own.kind)).toEqual(['pet.goat']);
  });
  it('강아지는 자라야 수레를 끈다', () => {
    const pet = (form: number, hp = 1) => {
      const s = withPets(['pet.puppy', 10]);
      const got = petOf(s, data, s.pets.with.at(-1)!)!;
      Object.assign(got.own, { form, hp });
      return got;
    };
    expect(canPull(data, pet(0))).toBe(false);
    expect(canPull(data, pet(1))).toBe(true);
  });
});
