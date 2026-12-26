import { describe, expect, it } from 'vitest';
import { aloneOf, BREATH, decide, type Friend } from './breath';

const ALONE = aloneOf({ hit: 2200, together: 2.5 });
const B = { full: 24000, eyeMs: 0, alone: ALONE };
const FOE = { hp: 20000, bound: 0, by: null };
const friend = (more: Partial<Friend> = {}): Friend => {
  return { i: 0, out: false, down: false, left: 0, ...more };
};

it('넓은 줄기는 움직이는 적도 다 맞힌다', () => {
  expect(ALONE).toBe(1375);
  expect(aloneOf({ hit: 2200, together: 2.5, wide: true })).toBe(2200);
});

describe('⑫ 용이 언제 쏘나', () => {
  it('인정한 동료가 묶었고 1초 넘게 남았으면 함께 쏜다', () => {
    const say = decide(B, { hp: 20000, bound: 1800, by: 0 }, [friend({ out: true, left: 8000 })]);
    expect(say).toEqual({ do: 'fire', with: 0 });
    // 끝낼 수 있어도 묶여 있으면 함께 쏜 것이다
    expect(decide(B, { hp: 10, bound: 1800, by: 0 }, [friend()])).toEqual({ do: 'fire', with: 0 });
  });
  it('묶인 시간이 1초도 안 남았으면 맞춰 쏘지 않는다', () => {
    const say = decide(B, { hp: 20000, bound: BREATH.boundMs, by: 0 }, [friend({ left: 7000 })]);
    expect(say.do).toBe('hold');
  });
  it('혼자 쏴도 끝나면 바로 쏜다', () => {
    expect(decide(B, { ...FOE, hp: ALONE }, [friend()])).toEqual({ do: 'fire', with: null });
    expect(decide(B, { ...FOE, hp: ALONE + 1 }, [friend()]).do).toBe('hold');
  });
  it('인정한 동료가 없거나 쓰러졌으면 혼자 쏜다', () => {
    expect(decide(B, FOE, []).do).toBe('fire');
    expect(decide(B, FOE, [friend({ down: true })]).do).toBe('fire');
  });
  it('기다리느니 쏘고 다시 채우는 것이 빠르면 쏜다', () => {
    expect(decide(B, FOE, [friend({ left: 24000 })]).do).toBe('fire');
    expect(decide(B, FOE, [friend({ left: 23999 })]).do).toBe('hold');
  });
  it('참을 때는 가장 빨리 차는 동료를 돌아본다. 곁에 있고 찼으면 눈을 뜨고, 5초면 그냥 쏜다', () => {
    const two = [friend({ i: 0, left: 3000 }), friend({ i: 2, left: 500 })];
    expect(decide(B, FOE, two)).toEqual({ do: 'hold', look: 2, eye: false });
    expect(decide(B, FOE, [friend()])).toEqual({ do: 'hold', look: 0, eye: true });
    expect(decide(B, FOE, [friend({ out: true })])).toEqual({ do: 'hold', look: 0, eye: false });
    expect(decide({ ...B, eyeMs: 5000 }, FOE, [friend()])).toEqual({ do: 'fire', with: null });
  });
});
