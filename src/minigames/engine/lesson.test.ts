import { describe, expect, it } from 'vitest';
import { Lessons, LESSON_WAIT } from './lesson';

const labels = {
  'how.a': '손가락',
  'how.a.pc': '마우스',
  'how.b': '둘째',
  'how.c': '하나\n\n둘\n\n셋',
};
const view = { width: 360, height: 640 };
const middle = { x: 180, y: 320 };
const shown = (l: Lessons) => l.open && l.open.pages[l.open.page];

describe('시작할 때 펴는 설명', () => {
  it('글이 있는 것만, 한 번만 펴고 장치에 맞는 글을 고른다', () => {
    const l = new Lessons(labels);
    expect(l.teach('없음', 0)).toBe(false);
    expect(l.teach('a', 0)).toBe(true);
    expect(shown(l)).toBe('마우스');
    expect(l.teach('a', 0)).toBe(false);
    const touch = new Lessons(labels);
    touch.touch = true;
    touch.teach('a', 0);
    expect(shown(touch)).toBe('손가락');
  });

  it('마구 누르던 손에는 안 넘어가고, 겹친 설명은 차례로 나온다', () => {
    const l = new Lessons(labels);
    l.teach('a', 0);
    l.teach('b', 10);
    expect(l.press(middle, view, LESSON_WAIT - 1)).toBe(false);
    expect(l.press(middle, view, LESSON_WAIT)).toBe(true);
    expect(l.open!.key).toBe('b');
    expect(l.next(LESSON_WAIT + 10)).toBe(false);
    expect(l.next(LESSON_WAIT * 2)).toBe(true);
    expect(l.open).toBeNull();
  });

  it('여러 장이면 앞뒤로 넘기고, 건너뛰기는 그 설명만 덮는다', () => {
    const l = new Lessons(labels);
    l.teach('c', 0);
    l.next(1000);
    expect(shown(l)).toBe('둘');
    l.back(2000);
    expect(shown(l)).toBe('하나');
    expect(l.back(3000)).toBe(false);
    expect(l.press({ x: 300, y: 30 }, view, 4000)).toBe(true);
    expect(l.open).toBeNull();
    expect(l.teach('b', 5000)).toBe(true);
  });

  it('이미 배운 사람에게는 펴지 않지만 다시 볼 수 있다', () => {
    const seen = new Set<string>();
    const first = new Lessons(labels, seen);
    first.teach('b', 0);
    expect(seen.has('b')).toBe(false);
    first.next(1000);
    for (const l of [new Lessons(labels, seen), new Lessons({ ...labels, 'how.quiet': '1' })]) {
      expect(l.canReview).toBe(false);
      expect(l.teach('b', 0)).toBe(false);
      expect(l.canReview).toBe(true);
      expect(l.review(0)).toBe(true);
      expect(shown(l)).toBe('둘째');
    }
  });
});
