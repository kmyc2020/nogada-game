import { afterEach, expect, it } from 'vitest';
import { gait, RunKey } from './gait';

afterEach(() => void (gait.on = false));

it('글쇠를 누르고 있으면 달리고, 오래 눌렀다 떼도 구르지 않는다', () => {
  const k = new RunKey();
  expect(k.set(true, 0)).toBe(false);
  expect(k.running).toBe(true);
  k.set(true, 500);
  expect(k.set(false, 600)).toBe(false);
  expect(k.running).toBe(false);
});

it('짧게 톡 누르면 구른다. 한 번만', () => {
  const k = new RunKey();
  k.set(true, 100);
  expect(k.set(false, 220)).toBe(true);
  expect(k.set(false, 230)).toBe(false);
});

it('단추로 켜 두면 손을 떼도 달린다', () => {
  gait.on = true;
  expect(new RunKey().running).toBe(true);
});
