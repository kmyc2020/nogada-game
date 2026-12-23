import { describe, expect, it } from 'vitest';
import { withJosa } from './format';
import { matchesText } from './hangul';

describe('한글 찾기', () => {
  it('글자 그대로, 띄어쓰기 없이도 찾는다', () => {
    expect(matchesText('매운 생선탕', '생선')).toBe(true);
    expect(matchesText('매운 생선탕', '운생')).toBe(true);
    expect(matchesText('매운 생선탕', '조개')).toBe(false);
  });
  it('초성만 쳐도 찾는다', () => {
    expect(matchesText('매운 생선탕', 'ㅅㅅㅌ')).toBe(true);
    expect(matchesText('매운 생선탕', 'ㅁㅇㅅ')).toBe(true);
    expect(matchesText('매운 생선탕', 'ㅈㄱ')).toBe(false);
  });
  it('받침을 치기 전에도 걸리고, 받침을 치면 그 글자만 걸린다', () => {
    expect(matchesText('감자', '가')).toBe(true);
    expect(matchesText('감자', '간')).toBe(false);
  });
});

it('조사는 받침에 맞춘다', () => {
  expect(withJosa('달바다 참돔', '을', '를')).toBe('달바다 참돔을');
  expect(withJosa('무지개 참외', '을', '를')).toBe('무지개 참외를');
});
