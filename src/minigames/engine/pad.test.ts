import { describe, expect, it } from 'vitest';
import { mapPadKey, PadTracker } from './pad';

describe('동시 입력', () => {
  it('두 손가락을 따로 따라간다', () => {
    const pad = new PadTracker();
    pad.pointerDown(1, 50, 500);
    pad.pointerDown(2, 300, 500);
    pad.pointerMove(1, 80, 500);
    let f = pad.read();
    expect(f.pressed.map((p) => p.id)).toEqual([1, 2]);
    expect(f.pointers.find((p) => p.id === 1)).toMatchObject({ x: 80, startX: 50 });
    pad.pointerUp(2);
    f = pad.read();
    expect(f.pressed).toHaveLength(0);
    expect(f.pointers.map((p) => p.id)).toEqual([1]);
  });

  it('한 간격 안에 눌렀다 떼도 누른 것을 잃지 않는다', () => {
    const pad = new PadTracker();
    pad.pointerDown(1, 300, 500);
    pad.pointerUp(1);
    pad.keyDown('Space');
    pad.keyUp('Space');
    const f = pad.read();
    expect(f.pressed).toHaveLength(1);
    expect(f.keyPressed).toEqual(['attack']);
    expect(f.keys.size).toBe(0);
  });

  it('누르고 있는 키의 반복은 새 누름이 아니고, 같은 뜻의 다른 키를 떼도 유지된다', () => {
    const pad = new PadTracker();
    pad.keyDown('KeyA');
    pad.keyDown('KeyA');
    pad.keyDown('ArrowLeft');
    pad.keyUp('KeyA');
    const f = pad.read();
    expect(f.keyPressed).toEqual(['left', 'left']);
    expect([...f.keys]).toEqual(['left']);
    expect(mapPadKey('KeyZ')).toBeNull();
  });
});
