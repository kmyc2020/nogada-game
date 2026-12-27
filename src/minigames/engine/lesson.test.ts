import { describe, expect, it } from 'vitest';
import { Lessons, LESSON_WAIT } from './lesson';

const labels = { 'how.a': '손가락', 'how.a.pc': '마우스', 'how.b': '둘째' };
const view = { width: 360, height: 640 };
const middle = { x: 180, y: 320 };

describe('판을 멈추는 설명', () => {
  it('글이 있는 것만, 한 번만 펴고 장치에 맞는 글을 고른다', () => {
    const l = new Lessons(labels);
    expect(l.teach('없음', 0)).toBe(false);
    expect(l.teach('a', 0)).toBe(true);
    expect(l.open!.text).toBe('마우스');
    expect(l.teach('a', 0)).toBe(false);
    const touch = new Lessons(labels);
    touch.touch = true;
    touch.teach('a', 0);
    expect(touch.open!.text).toBe('손가락');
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

  it('설명 끄기를 누르면 그 뒤로는 안 나온다', () => {
    const l = new Lessons(labels);
    l.teach('a', 0);
    expect(l.press({ x: 300, y: 30 }, view, 1000)).toBe(true);
    expect(l.teach('b', 1100)).toBe(false);
    expect(l.open).toBeNull();
  });
});
