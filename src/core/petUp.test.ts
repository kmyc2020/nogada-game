/** M8-10b: 펫 승급, 짝패, 조합 사전 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combos } from './combos';
import { palName, palsFor, palTeam } from './jobs/pal';
import { raiseBlock } from './essence';
import { xpForLevel } from './growth';
import {
  addPet,
  duelPet,
  helpRate,
  petCap,
  petForms,
  petGrade,
  petLevel,
  petNewsItems,
  petOf,
  roundHelp,
} from './pets';
import { activeDuo, lastLevel, promoteBlock } from './petUp';
import { statValue } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { grades, duos, pets, promote } = data.pets;
const fresh = (): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'up', now: 0 }));
  s.pets.yard = 2;
  return s;
};
const add = (s: GameState, itemId: string, qty = 1, quality = 0) =>
  s.inventory.push({ itemId, qty, age: 0, quality });
/** 끝 레벨까지 자란 펫 */
const grown = (s: GameState, kind: string) => {
  const own = addPet(s, data, kind);
  const pet = petOf(s, data, own.no)!;
  own.cap = grades[petGrade(pet.def)].raise.cost.length;
  own.exp = xpForLevel(data, lastLevel(data, pet));
  return own.no;
};
const up = (s: GameState, pet: number, itemId: string) =>
  reduce(s, { type: 'pet/promote', pet, itemId }, data);
const ITEM = {
  rare: 'fish.gold_rockfish',
  epic: 'fish.lantern_squid',
  legend: 'fish.moon_bream',
} as const;

describe('승급', () => {
  it('강아지가 레어·에픽·전설까지 오르고, 레벨은 이어지며 오를 때마다 더 세다', () => {
    let s = fresh();
    const no = grown(s, 'pet.puppy');
    let power = helpRate(data, petOf(s, data, no)!);
    for (const to of ['rare', 'epic', 'legend'] as const) {
      const before = petLevel(data, petOf(s, data, no)!);
      s.pets.essence[to] = promote.essence;
      add(s, ITEM[to]);
      if (to === 'legend') {
        // 귀한 하늘 상은 저절로 쓰이지 않는다
        add(s, data.cooking.sky.dish.item, 1, data.cooking.tiers.length - 1);
        expect(promoteBlock(s, data, no, ITEM[to])).toBe('no-legend-meal');
        add(s, 'meal.moon_porridge', 1, data.cooking.tiers.length - 1);
      }
      const r = up(s, no, ITEM[to]);
      expect(r.events).toContainEqual({ type: 'pet/promoted', petId: 'pet.puppy', grade: to });
      s = structuredClone(r.state);
      const pet = petOf(s, data, no)!;
      expect(petGrade(pet.def)).toBe(to);
      expect(petLevel(data, pet)).toBe(before);
      expect(petCap(data, pet)).toBeGreaterThanOrEqual(before);
      expect(s.pets.essence[to]).toBe(0);
      expect(s.inventory.some((l) => l.itemId === ITEM[to])).toBe(false);
      const now = helpRate(data, pet);
      expect(now).toBeGreaterThan(power);
      power = now;
      // 끝까지 다시 키운다
      const own = s.pets.owned.find((p) => p.no === no)!;
      own.cap = grades[to].raise.cost.length;
      own.exp = xpForLevel(data, lastLevel(data, pet));
      power = helpRate(data, petOf(s, data, no)!);
    }
    expect(s.inventory.some((l) => l.itemId === 'meal.moon_porridge')).toBe(false);
    expect(s.inventory.some((l) => l.itemId === data.cooking.sky.dish.item)).toBe(true);
    expect(promoteBlock(s, data, no, ITEM.legend)).toBe('rank-max');
  });

  it('끝 레벨, 정수 셋, 그 등급 재료가 모두 있어야 한다', () => {
    const s = fresh();
    const no = grown(s, 'pet.otter');
    const own = s.pets.owned[0]!;
    expect(promoteBlock(s, data, no, ITEM.rare)).toBe('no-essence');
    s.pets.essence.rare = promote.essence;
    expect(promoteBlock(s, data, no, ITEM.rare)).toBe('not-enough-items');
    add(s, ITEM.epic);
    expect(promoteBlock(s, data, no, ITEM.epic)).toBe('not-enough-items');
    add(s, ITEM.rare);
    expect(promoteBlock(s, data, no, ITEM.rare)).toBeNull();
    own.exp -= 1;
    expect(promoteBlock(s, data, no, ITEM.rare)).toBe('not-last-level');
    own.cap = 0;
    expect(raiseBlock(s, data, no)).not.toBe('cap-max');
    expect(promoteBlock(s, data, no, ITEM.rare)).toBe('not-last-level');
  });

  it('오른 펫은 같은 분야의 그 등급 펫만큼 돕고, 제 재주를 잃지 않는다', () => {
    for (const base of pets) {
      const forms = petForms(data, base.id);
      expect(forms[0]).toBe(base);
      // 초전설로는 승급하지 못한다
      expect(forms.at(-1)!.rarity).toBe(base.rarity === 'mythic' ? 'mythic' : 'legend');
      forms.slice(1).forEach((form, i) => {
        const peer = pets.find((p) => p.rarity === form.rarity && p.field === base.field);
        if (peer) expect(form.help).toEqual(peer.help);
        expect(form.trick.kind).toBe(base.trick.kind);
        const was = forms[i]!;
        expect(form.trick.cooldownMs[0], base.id).toBeLessThan(was.trick.cooldownMs.at(-1)! + 1500);
        for (const p of was.play) {
          const now = form.play.find((x) => x.job === p.job && x.trick === p.trick);
          expect(now?.uses, `${base.id} ${p.trick}`).toBeGreaterThanOrEqual(p.uses);
        }
      });
    }
  });

  it('승급한 까치는 장사를 도우면서 소식도 끝까지 전한다', () => {
    const s = fresh();
    const no = addPet(s, data, 'pet.magpie').no;
    s.pets.owned[0]!.up = 1;
    expect(petOf(s, data, no)!.def.help.kind).toBe('boost');
    expect(petNewsItems(s, data, 'region.soljae')).toHaveLength(10);
    expect(duelPet(data, petOf(s, data, no)!).glow).not.toBeNull();
  });
});

describe('짝패', () => {
  it('일반 여섯의 짝 열다섯이 모두 있고, 레어와 에픽은 저마다 짝이 하나 있다', () => {
    const plain = pets.filter((p) => p.meet).map((p) => p.id);
    const both = duos.filter((d) => d.pets.every((id) => plain.includes(id)));
    expect(both).toHaveLength(15);
    for (const p of pets.filter((x) => !x.meet && !x.soar))
      expect(
        duos.filter((d) => d.pets.includes(p.id)),
        p.id,
      ).toHaveLength(1);
  });

  it('둘을 함께 데리고 다닐 때만 덤이 붙고, 승급해도 그대로다', () => {
    const s = fresh();
    const [a, b] = ['pet.puppy', 'pet.badger'].map((id) => addPet(s, data, id).no);
    const duo = activeDuo(s, data)!;
    expect(duo.name).toBe('땅파기 시합');
    const withDuo = statValue(s, data, 'mining.extraStrokes');
    s.pets.owned[0]!.up = 2;
    expect(statValue(s, data, 'mining.extraStrokes')).toBe(withDuo);
    s.pets.with = [a!];
    expect(statValue(s, data, 'mining.extraStrokes')).toBeLessThan(withDuo);
    s.pets.with = [b!, a!];
    expect(activeDuo(s, data)).toBe(duo);
  });
});

describe('조합 사전', () => {
  it('음식 열셋 말고도 조합이 100가지 넘게 있고, 아이디가 겹치지 않는다', () => {
    const all = combos(fresh(), data);
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    expect(all.length - data.cooking.dishes.length).toBeGreaterThanOrEqual(100);
    expect(all.filter((c) => c.known)).toHaveLength(0);
  });

  it('사귄 펫의 짝패가 적히고, 바로 부르면 짝이 된다', () => {
    let s = fresh();
    for (const id of ['pet.goat', 'pet.cat', 'pet.otter', 'pet.badger']) addPet(s, data, id);
    const known = combos(s, data).filter((c) => c.kind === 'duo' && c.known);
    expect(known).toHaveLength(6);
    const goatCat = known.find((c) => c.id === 'duo.pet.goat+pet.cat');
    expect(goatCat).toMatchObject({ ready: false }); // 벌써 함께 다닌다
    s = structuredClone(s);
    s.pets.with = [];
    expect(combos(s, data).find((c) => c.id === 'duo.pet.goat+pet.cat')).toMatchObject({
      ready: true,
    });
  });
});

describe('승급한 펫의 도움과 재주(코드 리뷰 고침)', () => {
  const { fishing, mining, farmcare } = data.jobs;
  it('승급하지 않은 같은 종류가 마당에 있어도 승급한 펫의 도움이 사라지지 않는다', () => {
    const s = fresh();
    const [strong, plain] = [grown(s, 'pet.otter'), grown(s, 'pet.otter')];
    const pet = s.pets.owned.find((p) => p.no === strong)!;
    pet.up = 1;
    s.pets.with = [strong];
    const help = () =>
      roundHelp(
        s,
        data,
        fishing.id,
        fishing.zones[0]!.id,
        [{ itemId: 'fish.rockfish', qty: 100 }],
        0,
      )
        .flatMap((h) => h.items)
        .reduce((n, i) => n + i.qty, 0);
    const alone = (s.pets.owned = s.pets.owned.filter((p) => p.no !== plain)) && help();
    expect(alone).toBeGreaterThan(10);
    const other = grown(s, 'pet.otter');
    s.pets.with = [strong, other];
    expect(help()).toBeGreaterThanOrEqual(alone);
  });
  it('까치 둘이 함께 있어도 소식은 한 마리 몫이다', () => {
    const s = fresh();
    const no = grown(s, 'pet.magpie');
    s.pets.owned.find((p) => p.no === no)!.up = 1;
    s.pets.with = [no];
    const other = grown(s, 'pet.magpie');
    const news = (...pets: number[]) => {
      s.pets.with = pets;
      return petNewsItems(s, data, 'region.soljae').length;
    };
    expect(news(no, other)).toBe(Math.max(news(no), news(other)));
  });
  it('재주가 여럿인 펫도 판에는 한 마리로 나온다', () => {
    const s = fresh();
    const no = grown(s, 'pet.badger');
    s.pets.owned.find((p) => p.no === no)!.up = 2;
    s.pets.with = [no, grown(s, 'pet.badger')];
    const pals = palsFor(s, data, mining.id);
    expect(pals.length).toBeGreaterThan(2);
    expect(palTeam(pals)).toHaveLength(2);
    s.pets.with = [no];
    expect(palName(palsFor(s, data, mining.id))).toBe('🦡 오소리');
  });
  it('밭에서 꽃가루를 묻히는 펫은 승급한 염소다', () => {
    const s = fresh();
    const no = grown(s, 'pet.goat');
    s.pets.owned.find((p) => p.no === no)!.up = 1;
    s.pets.with = [no];
    expect(palsFor(s, data, farmcare.id).find((p) => p.trick === 'pollen')?.petId).toBe('pet.goat');
  });
});
