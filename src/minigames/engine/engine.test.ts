import { describe, expect, it } from 'vitest';
import { DEFAULT_INPUT_CONFIG, InputTracker, mapKey } from './input';
import { fitStage } from './stage';
import { FixedStepper } from './stepper';
import type { InputFrame } from './types';

describe('고정 간격 시계', () => {
  const STEP = 10;

  it('화면 주사율과 무관하게 같은 판 시간을 같은 간격 수로 돈다', () => {
    const run = (frameMs: number) => {
      const s = new FixedStepper(STEP, 100);
      s.syncTo(0);
      let steps = 0;
      for (let now = frameMs; now <= 1000 + 1e-9; now += frameMs) {
        steps += s.advance(now, () => {});
      }
      return { steps, sim: s.simTime };
    };
    for (const hz of [60, 120, 144, 30]) {
      const r = run(1000 / hz);
      expect(r.steps).toBeGreaterThanOrEqual(99);
      expect(r.steps).toBeLessThanOrEqual(100);
      expect(r.sim).toBeCloseTo(r.steps * STEP);
    }
  });

  it('한 프레임 최대 간격 수를 넘는 밀린 시간은 버린다', () => {
    const s = new FixedStepper(STEP, 5);
    s.syncTo(0);
    expect(s.advance(1000, () => {})).toBe(5);
    expect(s.simTime).toBe(50);
    // 버린 뒤에는 now 기준으로 다시 간다
    expect(s.advance(1010, () => {})).toBe(1);
  });

  it('syncTo(일시정지 해제)는 그 사이 시간을 판 시간에 넣지 않는다', () => {
    const s = new FixedStepper(STEP, 100);
    s.syncTo(0);
    s.advance(100, () => {});
    s.syncTo(5000);
    s.advance(5030, () => {});
    expect(s.simTime).toBe(130);
  });

  it('입력 시각을 그 간격의 판 시간으로 바꾼다', () => {
    const s = new FixedStepper(STEP, 100);
    s.syncTo(1000);
    const mapped: number[] = [];
    s.advance(1030, (info) => {
      mapped.push(info.toSim(info.realEnd - 4));
    });
    expect(mapped).toEqual([6, 16, 26]);
  });

  it('step이 false를 돌려주면 바로 멈춘다(판 종료)', () => {
    const s = new FixedStepper(STEP, 100);
    s.syncTo(0);
    let n = 0;
    expect(s.advance(100, () => ++n < 3)).toBe(3);
  });
});

describe('입력 추적', () => {
  // 실제 시각 = 판 시간으로 두고 확인한다
  const id = (t: number) => t;
  const drain = (input: InputTracker, until: number) => input.drain(until, id);
  const types = (f: InputFrame) => f.events.map((e) => e.type);

  it('짧게 누르고 떼면 누름 → 뗌 → 탭', () => {
    const input = new InputTracker();
    input.pointerDown(1, 100, 100, 10);
    input.pointerUp(1, 101, 100, 120);
    const f = drain(input, 200);
    expect(types(f)).toEqual(['press', 'release', 'tap']);
    expect(f.events[1]).toMatchObject({ heldMs: 110, cancelled: false });
    expect(f.isDown).toBe(false);
  });

  it('간격마다 그 시각까지의 입력만 꺼낸다', () => {
    const input = new InputTracker();
    input.pointerDown(1, 0, 0, 10);
    input.pointerUp(1, 0, 0, 50);
    expect(types(drain(input, 20))).toEqual(['press']);
    expect(drain(input, 30).isDown).toBe(true);
    expect(types(drain(input, 60))).toEqual(['release', 'tap']);
  });

  it('오래 누르면 길게 누르기가 한 번 나오고 탭은 없다', () => {
    const input = new InputTracker();
    input.pointerDown(1, 0, 0, 0);
    expect(types(drain(input, 499))).toEqual(['press']);
    const f = drain(input, 520);
    expect(types(f)).toEqual(['longpress']);
    expect(f.events[0]!.t).toBe(DEFAULT_INPUT_CONFIG.longPressMs);
    expect(f.heldMs).toBe(520);
    expect(types(drain(input, 600))).toEqual([]);
    input.pointerUp(1, 0, 0, 700);
    expect(types(drain(input, 700))).toEqual(['release']);
  });

  it('천천히 눌렀다 떼도 탭 아니면 길게 누르기로 잡힌다(무시되는 누름이 없다)', () => {
    for (const held of [50, 299, 301, 400, 499, 500, 501, 900]) {
      const input = new InputTracker();
      input.pointerDown(1, 0, 0, 0);
      input.pointerUp(1, 0, 0, held);
      const got = types(drain(input, held)).filter((x) => x === 'tap' || x === 'longpress');
      expect(got).toEqual([held < DEFAULT_INPUT_CONFIG.longPressMs ? 'tap' : 'longpress']);
    }
  });

  it('누른 채 끌면 좌우 변위가 쌓이고 탭이 아니다', () => {
    const input = new InputTracker();
    input.pointerDown(1, 100, 300, 0);
    input.pointerMove(1, 130, 300, 10);
    input.pointerMove(1, 120, 300, 20);
    const f = drain(input, 30);
    expect(f.dragDx).toBe(20);
    expect(f.x).toBe(120);
    input.pointerUp(1, 120, 300, 100);
    expect(types(drain(input, 100))).toEqual(['release']);
  });

  it('누르지 않은 채 움직인 마우스는 변위가 없고 위치만 따라간다', () => {
    const input = new InputTracker();
    input.pointerMove(1, 50, 60, 10);
    const f = drain(input, 20);
    expect(f.dragDx).toBe(0);
    expect([f.x, f.y]).toEqual([50, 60]);
  });

  it('moveDx: 누르지 않은 마우스 움직임과 끌기를 모두 센다(판에 들어온 첫 움직임은 위치만)', () => {
    const input = new InputTracker();
    input.pointerMove(1, 50, 60, 10); // 판에 막 들어옴: 변위 없음
    input.pointerMove(1, 80, 60, 12);
    input.pointerMove(1, 70, 60, 14);
    let f = drain(input, 20);
    expect(f.moveDx).toBe(20);
    expect(f.dragDx).toBe(0);
    input.pointerDown(1, 70, 60, 30);
    input.pointerMove(1, 100, 60, 32);
    f = drain(input, 40);
    expect(f.moveDx).toBe(30);
    expect(f.dragDx).toBe(30);
    input.pointerUp(1, 100, 60, 50);
    // 판 밖으로 나갔다 다른 곳으로 들어오면 그 사이 거리는 세지 않는다
    input.pointerLeave(1);
    input.pointerMove(1, 300, 60, 60);
    input.pointerMove(1, 290, 60, 62);
    f = drain(input, 70);
    expect(f.moveDx).toBe(-10);
  });

  it('moveDx: 터치는 누를 때 위치로 뛰는 거리를 세지 않는다', () => {
    const input = new InputTracker();
    input.pointerDown(2, 100, 300, 0);
    input.pointerMove(2, 110, 300, 5);
    input.pointerUp(2, 110, 300, 10);
    input.pointerDown(3, 250, 300, 20); // 다른 곳을 새로 누름
    input.pointerMove(2 + 1, 240, 300, 25);
    const f = drain(input, 30);
    expect(f.moveDx).toBe(0); // +10 − 10
    // 일시정지(reset) 뒤 첫 움직임도 위치만
    input.reset();
    input.pointerMove(9, 10, 10, 40);
    expect(drain(input, 50).moveDx).toBe(0);
  });

  it('pointercancel은 취소된 뗌이 되어 눌린 채 멈추지 않는다', () => {
    const input = new InputTracker();
    input.pointerDown(1, 0, 0, 0);
    input.pointerCancel(1, 50);
    const f = drain(input, 60);
    expect(types(f)).toEqual(['press', 'release']);
    expect(f.events[1]).toMatchObject({ cancelled: true });
    expect(f.isDown).toBe(false);
  });

  it('주 버튼은 하나: 누르고 있는 동안 다른 손가락·키는 무시한다', () => {
    const input = new InputTracker();
    expect(input.pointerDown(1, 0, 0, 0)).toBe(true);
    expect(input.pointerDown(2, 0, 0, 5)).toBe(false);
    input.keyDown('action', 6);
    input.pointerUp(2, 0, 0, 10);
    input.keyUp('action', 12);
    expect(drain(input, 20).isDown).toBe(true);
    input.pointerUp(1, 0, 0, 30);
    expect(types(drain(input, 40))).toEqual(['release', 'tap']);
  });

  it('Space·Enter는 누르기, ←·→는 방향(둘 다면 나중 것)', () => {
    expect(mapKey(' ')).toBe('action');
    expect(mapKey('Enter')).toBe('action');
    expect(mapKey('ArrowLeft')).toBe('left');
    expect(mapKey('d')).toBe('right');
    expect(mapKey('x')).toBeNull();

    const input = new InputTracker();
    input.keyDown('action', 0);
    input.keyUp('action', 100);
    expect(types(drain(input, 100))).toEqual(['press', 'release', 'tap']);
    input.keyDown('left', 110);
    expect(drain(input, 120).axis).toBe(-1);
    input.keyDown('right', 130);
    expect(drain(input, 140).axis).toBe(1);
    input.keyUp('right', 150);
    expect(drain(input, 160).axis).toBe(-1);
  });

  it('창이 포커스를 잃으면 모두 풀고, 일시정지(reset)는 쌓인 입력을 버린다', () => {
    const input = new InputTracker();
    input.keyDown('action', 0);
    input.keyDown('left', 0);
    input.releaseAll(40);
    const f = drain(input, 50);
    expect(types(f)).toEqual(['press', 'command', 'release']);
    expect(f.axis).toBe(0);

    input.pointerDown(1, 0, 0, 60);
    input.reset();
    const g = drain(input, 70);
    expect(g.events).toEqual([]);
    expect(g.isDown).toBe(false);
  });

  it('방향키·표시 키는 명령으로 준다: 방향은 누르고 있으면 반복, 표시는 한 번', () => {
    expect(mapKey('ArrowUp')).toBe('up');
    expect(mapKey('s')).toBe('down');
    expect(mapKey('f')).toBe('mark');
    expect(mapKey('M')).toBe('mark');
    expect(mapKey('b')).toBe('tool');
    expect(mapKey('t')).toBe('trick');
    const input = new InputTracker();
    input.keyDown('up', 0);
    input.keyDown('up', 30, true);
    input.keyDown('mark', 40);
    input.keyDown('mark', 50, true);
    input.keyDown('left', 60);
    const f = drain(input, 70);
    expect(f.events.map((e) => (e.type === 'command' ? e.command : e.type))).toEqual([
      'up',
      'up',
      'mark',
      'left',
    ]);
    expect(f.axis).toBe(-1);
    // 방향 명령은 누르기를 만들지 않는다
    expect(f.isDown).toBe(false);
  });

  it('동작 키로 만든 탭·길게 누르기는 byKey, 오른쪽 버튼은 보조 동작', () => {
    const input = new InputTracker();
    input.keyDown('action', 0);
    input.keyUp('action', 50);
    input.pointerDown(1, 10, 20, 100);
    input.pointerUp(1, 10, 20, 150);
    const f = drain(input, 160);
    const taps = f.events.filter((e) => e.type === 'tap');
    expect(taps.map((e) => e.type === 'tap' && e.byKey === true)).toEqual([true, false]);
    input.keyDown('action', 200);
    const g = drain(input, 200 + DEFAULT_INPUT_CONFIG.longPressMs + 10);
    expect(g.events.find((e) => e.type === 'longpress')).toMatchObject({ byKey: true });
    input.keyUp('action', 800);
    drain(input, 810);
    input.secondary(30, 40, 900);
    expect(drain(input, 910).events).toEqual([{ type: 'secondary', t: 900, x: 30, y: 40 }]);
  });

  it('입력 시각을 판 시간으로 바꿔 준다', () => {
    const input = new InputTracker();
    input.pointerDown(1, 0, 0, 1005);
    const f = input.drain(1010, (t) => t - 1000);
    expect(f.events[0]!.t).toBe(5);
  });
});

describe('스테이지 맞춤', () => {
  it('비율(9:16)을 지키며 가장 크게 맞춘다', () => {
    expect(fitStage(360, 640, 1)).toMatchObject({ cssWidth: 360, cssHeight: 640 });
    // 가로로 넓은 PC: 높이에 맞춘다
    const pc = fitStage(1280, 700, 1);
    expect(pc.cssHeight).toBe(700);
    expect(pc.cssWidth).toBe(393);
    // 세로로 긴 폰: 너비에 맞춘다
    const phone = fitStage(412, 800, 2.625);
    expect(phone.cssWidth).toBe(412);
    expect(phone.cssHeight).toBe(732);
  });

  it('devicePixelRatio는 최대 2까지만 쓰고, 논리 좌표 배율을 돌려준다', () => {
    const f = fitStage(360, 640, 3);
    expect(f.pixelWidth).toBe(720);
    expect(f.scaleX).toBe(2);
    expect(fitStage(360, 640, 0.5).pixelWidth).toBe(360);
  });

  it('자리가 0이어도 깨지지 않는다', () => {
    const f = fitStage(0, 0, 1);
    expect(f.pixelWidth).toBeGreaterThan(0);
    expect(Number.isFinite(f.scaleX)).toBe(true);
  });
});
