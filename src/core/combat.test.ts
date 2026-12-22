import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { act, canAct, currentMove, previewAction, startCombat, type CombatState } from './combat';

const c = getGameData().combat;
const base = (over: Partial<CombatState> = {}, enemyId = 'foe.boar', weaponId = 'style.spear') => ({
  ...startCombat(c, { seed: 't', enemyId, weaponId, gearId: 'gear.cheap' }),
  ...over,
});
const strike = { type: 'strike' } as const;
const gather = { type: 'gather' } as const;
const block = { type: 'block' } as const;
const weapon = (id: string) => c.weapons.find((w) => w.id === id)!;

describe('전투 규칙', () => {
  it('같은 시드에 같은 행동이면 결과가 같고, 원래 상태를 바꾸지 않는다', () => {
    const run = () => {
      let s: CombatState = base();
      const seen: string[] = [];
      while (s.outcome === 'playing') {
        seen.push(currentMove(c, s).id);
        const frozen = JSON.stringify(s);
        const next = act(c, s, strike)!.state;
        expect(JSON.stringify(s)).toBe(frozen);
        s = next;
      }
      return seen;
    };
    expect(run()).toEqual(run());
  });

  it('미리 보기와 실제 결과가 같다', () => {
    const s = base();
    expect(previewAction(c, s, strike)).toEqual(act(c, s, strike)!.turn);
  });

  it('힘을 모으면 피해가 커지고, 치면 힘을 다 쓴다', () => {
    const s = base({ queue: ['move.tusk', 'move.tusk'], power: 2 });
    const r = act(c, s, strike)!;
    expect(r.turn.dealt).toBe(weapon('style.spear').damage[2]);
    expect(r.state.power).toBe(0);
  });

  it('힘은 최대치까지만 모은다', () => {
    expect(canAct(c, base({ power: 3 }), gather)).toBe(false);
    expect(act(c, base({ power: 3 }), gather)).toBeNull();
  });

  it('빈틈에 때리면 피해가 배율만큼 커진다', () => {
    const r = act(c, base({ queue: ['move.snort'], power: 1 }), strike)!;
    expect(r.turn.onOpening).toBe(true);
    expect(r.turn.dealt).toBe(Math.round(weapon('style.spear').damage[1]! * c.player.openMul));
  });

  it('큰 공격을 막으면 덜 맞고 다음 차례에 빈틈이 생긴다', () => {
    const s = base({ queue: ['move.charge', 'move.tusk'], power: 2 });
    const r = act(c, s, block)!;
    expect(r.turn.blocked).toBe(c.player.block);
    expect(r.state.staggered).toBe(true);
    expect(r.state.power).toBe(2);
    expect(act(c, r.state, strike)!.turn.onOpening).toBe(true);
  });

  it('큰 공격을 못 막으면 모은 힘이 하나 흩어진다', () => {
    const r = act(c, base({ queue: ['move.charge'], power: 1 }), gather)!;
    expect(r.turn.scattered).toBe(true);
    expect(r.state.power).toBe(1);
  });

  it('준비하는 동안 세게 때리면 다음 행동이 끊기고 비틀거린다', () => {
    const s = base({ queue: ['move.paw', 'move.charge'], power: 2 });
    const r = act(c, s, strike)!;
    expect(r.turn.broke).toBe(true);
    expect(r.state.queue).toEqual(['move.stagger']);
    const weak = act(c, { ...s, power: 0 }, strike)!;
    expect(weak.turn.broke).toBe(false);
    expect(weak.state.queue).toEqual(['move.charge']);
  });

  it('웅크리면 피해가 줄고 가시에 찔리지만, 창은 힘을 모아 뚫는다', () => {
    const curl = c.enemies.find((e) => e.id === 'foe.hedgehog')!.moves[0]!;
    const sword = act(
      c,
      base({ queue: ['move.curl', 'move.roll'], power: 2 }, 'foe.hedgehog', 'style.sword'),
      strike,
    )!;
    expect(sword.turn.dealt).toBe(weapon('style.sword').damage[2]! - curl.guard!);
    expect(sword.turn.taken).toBe(curl.thorns);
    const spear = act(
      c,
      base({ queue: ['move.curl', 'move.roll'], power: 2 }, 'foe.hedgehog'),
      strike,
    )!;
    expect(spear.turn.dealt).toBe(weapon('style.spear').damage[2]);
    expect(spear.turn.taken).toBe(0);
  });

  it('칼의 흐름은 막아도 이어지고, 힘을 모으면 끊긴다', () => {
    const s = base({ queue: ['move.tusk', 'move.tusk', 'move.tusk'] }, 'foe.boar', 'style.sword');
    const one = act(c, s, strike)!.state;
    const { add } = weapon('style.sword').combo!;
    const plain = weapon('style.sword').damage[0]!;
    expect(previewAction(c, one, strike)!.dealt).toBe(plain + add);
    expect(previewAction(c, act(c, one, block)!.state, strike)!.dealt).toBe(plain + add);
    expect(act(c, one, gather)!.state.combo).toBe(0);
  });

  it('방망이는 작은 공격을 막아도 적이 비틀거린다', () => {
    const queue = ['move.tusk', 'move.tusk'];
    expect(act(c, base({ queue }, 'foe.boar', 'style.club'), block)!.turn.staggers).toBe(true);
    expect(act(c, base({ queue }), block)!.turn.staggers).toBe(false);
  });

  it('준비물은 가진 만큼만 쓰고, 체력이 가득하면 먹지 않는다', () => {
    const eat = { type: 'kit', kitId: 'kit.riceball' } as const;
    expect(canAct(c, base(), eat)).toBe(false);
    const r = act(c, base({ hp: 10, queue: ['move.snort'] }), eat)!;
    expect(r.state.hp).toBe(10 + c.kit[0]!.heal!);
    expect(r.state.kit['kit.riceball']).toBe(c.kit[0]!.count - 1);
    expect(canAct(c, base({ hp: 10, kit: {} }), eat)).toBe(false);
  });

  it('끝난 전투에서는 아무것도 할 수 없고, 쓰러뜨리면 반격이 없다', () => {
    const r = act(c, base({ enemyHp: 1, hp: 1, queue: ['move.charge'] }), strike)!;
    expect(r.state.outcome).toBe('won');
    expect(r.state.hp).toBe(1);
    expect(act(c, r.state, strike)).toBeNull();
  });
});
