import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { madeItems } from './gear';
import { lacks, pinSources, pinView } from './pin';
import { reduce } from './reducer';
import { createInitialState, type GameState, type Pin } from './state';

const data = getGameData();
const fresh = (edit: (s: GameState) => void = () => {}) => {
  const s = structuredClone(createInitialState(data, { seed: 'pin', now: 0 }));
  edit(s);
  return s;
};
const set = (s: GameState, pin: Pin | null) => reduce(s, { type: 'pin/set', pin }, data);

describe('갖고 싶은 것 하나 꽂기', () => {
  it('하나만 꽂히고, 빼면 비고, 없는 것은 거절한다', () => {
    const a = set(fresh(), { kind: 'pet', id: 'pet.otter' }).state;
    const b = set(a, { kind: 'tool', id: 'tool.armor.vest8' }).state;
    expect(b.pin).toEqual({ kind: 'tool', id: 'tool.armor.vest8' });
    expect(set(b, null).state.pin).toBeNull();
    const no = set(b, { kind: 'work', id: 'tool.armor.vest8' });
    expect(no.events[0]?.type).toBe('action/rejected');
    expect(no.state).toBe(b);
  });

  it('꽂을 수 있는 것은 모두 셀 수 있고, 모자란 재료마다 얻는 곳이 있다', () => {
    const s = fresh();
    const pins: Pin[] = [
      ...data.tools
        .filter((x) => !x.deprecated)
        .flatMap((x): Pin[] => [
          { kind: 'tool', id: x.id },
          ...(data.slotById[x.slot]?.gear ? [{ kind: 'plus', id: x.id } as const] : []),
          ...(x.awake ? [{ kind: 'awake', id: x.id } as const] : []),
        ]),
      ...data.works.projects.map((x): Pin => ({ kind: 'work', id: x.id })),
      ...data.pets.pets.map((x): Pin => ({ kind: 'pet', id: x.id })),
    ];
    const blank = new Set<string>();
    for (const pin of pins) {
      const view = pinView(s, data, pin);
      expect(view, pin.id).not.toBeNull();
      for (const n of view!.needs)
        if ((n.kind === 'item' || n.kind === 'gift' || n.kind === 'win') && n.from.length === 0)
          blank.add(n.name);
    }
    expect([...blank]).toEqual([]);
  });

  it('재료를 다 모으면 모자란 것이 없고, 만들면 이룬 것이 된다', () => {
    const tool = data.toolById['tool.armor.vest8']!;
    const pin: Pin = { kind: 'tool', id: tool.id };
    const s = fresh((x) => {
      x.player.gradeId = 'grade.g5';
      x.player.money = 9_999_999;
      x.inventory = madeItems(tool).map((i) => ({ ...i, age: 0, quality: 0 }));
    });
    // 보스를 아직 못 이겼다
    expect(
      pinView(s, data, pin)!
        .needs.filter(lacks)
        .map((n) => n.kind),
    ).toEqual(['boss']);
    s.fields.doors[tool.made!.door!] = 1;
    expect(pinView(s, data, pin)!.needs.filter(lacks)).toEqual([]);
    s.tools.owned.push(tool.id);
    expect(pinView(s, data, pin)!.done).toBe(true);
  });

  it('얻는 곳은 같은 이름을 두 번 적지 않는다', () => {
    for (const item of data.items) {
      const names = pinSources(data, item.id).map((x) => x.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('마을 밖에서 주워 배낭에 든 것도 센다', () => {
    const [need] = madeItems(data.toolById['tool.armor.vest8']!);
    const s = fresh((x) => {
      x.player.gradeId = 'grade.g5';
      x.tools.owned.push('tool.weapon.sword1');
      x.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
    });
    const out = reduce(s, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 }, data);
    const away = structuredClone(out.state);
    away.fields.out!.bag[need!.itemId] = 2;
    const view = pinView(away, data, { kind: 'tool', id: 'tool.armor.vest8' })!;
    expect(view.needs.find((n) => n.kind === 'item')!.have).toBe(2);
  });

  it('새끼 용은 알 말고도 바칠 재료까지 있어야 다 모인 것이다', () => {
    const dragon = data.pets.pets.find((p) => p.soar)!;
    const lot = (itemId: string) => ({ itemId, qty: 1, age: 0, quality: 0 });
    const s = fresh((x) => (x.inventory = [lot(dragon.from!.egg!)]));
    const left = (v: GameState) =>
      pinView(v, data, { kind: 'pet', id: dragon.id })!.needs.filter(lacks).length;
    expect(left(s)).toBe(dragon.soar!.offer.length);
    s.inventory.push(...dragon.soar!.offer.map(lot));
    expect(left(s)).toBe(0);
  });
});
