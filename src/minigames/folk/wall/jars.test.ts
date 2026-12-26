import { describe, expect, it } from 'vitest';
import { GATE, JAR, JARS, nearJar, startJars, stepJars, type Jars, type JarEvent } from './jars';

const DT = 1 / 60;
/** 문으로 걷되 stop이 참이면 멈춘다 */
function play(j: Jars, sec: number, stop: (j: Jars) => boolean) {
  const seen: JarEvent[] = [];
  let t = 0;
  for (; t < sec && !j.end; t += DT) {
    const to = j.inJar === null ? JARS[8]! : GATE;
    const d = Math.hypot(to.x - j.me.x, to.y - j.me.y);
    const go = stop(j) ? 0 : 1;
    // 다른 항아리에 막히면 옆으로 돈다
    const side = Math.floor(t / 0.8) % 3 === 2 ? 0.9 : 0;
    const vx = (to.x - j.me.x) / d;
    const vy = (to.y - j.me.y) / d;
    seen.push(...stepJars(j, (vx - vy * side) * go, (vy + vx * side) * go, true, DT));
  }
  return { seen, t };
}
const watched = (j: Jars) => j.guards.some((g) => g.mode !== 'open');

describe('장독', () => {
  it('어깨가 움직이면 멈추는 사람은 한 번도 안 들키고 나간다', () => {
    const j = startJars();
    const { seen, t } = play(j, 60, watched);
    expect(j.end).toBe(true);
    expect(j.seen).toBe(0);
    expect(seen.filter((e) => e.type === 'look').length).toBeGreaterThan(1);
    expect(t).toBeGreaterThan(6);
    expect(t).toBeLessThan(30);
  });
  it('볼 때 움직이면 들키고, 그 자리에서 이어진다. 셋째부터는 돌아보지 않는다', () => {
    const j = startJars();
    const { seen } = play(j, 90, () => false);
    const at = seen.filter((e) => e.type === 'seen').length;
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThanOrEqual(JAR.kind);
    expect(j.end).toBe(true);
    j.end = false;
    j.seen = JAR.kind;
    const more = play(j, 10, () => true).seen;
    expect(more.some((e) => e.type === 'look' || e.type === 'turn')).toBe(false);
  });
  it('한 번에 하나만 돌아본다', () => {
    const j = startJars();
    for (let i = 0; i < 40 / DT; i++) {
      stepJars(j, 0, j.inJar === null ? -1 : 0, true, DT);
      expect(j.guards.filter((g) => g.mode !== 'open').length).toBeLessThanOrEqual(1);
    }
    expect(j.inJar).not.toBeNull();
    expect(j.seen).toBe(0);
  });
  it('항아리 곁에서만 뛰어들 수 있다', () => {
    const j = startJars();
    expect(nearJar(j)).toBeNull();
    Object.assign(j.me, { x: JARS[8]!.x, y: JARS[8]!.y + 34 });
    expect(nearJar(j)).toBe(8);
  });
});
