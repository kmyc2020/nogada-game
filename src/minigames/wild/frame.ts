/** 숲의 주인(M9-96c)의 카메라: 맞서는 동안 나와 멧돼지를 늘 한 화면에 담는다 */
import type { Point } from '../../world/walk';

export interface Size {
  width: number;
  height: number;
}
/** 화면에서 몸이 가려지지 않는 자리. 위에는 안내 글과 멧돼지의 키, 아래와 오른쪽에는 단추가 있다 */
const clear = (v: Size) =>
  v.width < 520
    ? { left: 44, right: v.width - 44, top: 112, bottom: v.height - 214 }
    : { left: 60, right: v.width - 160, top: 112, bottom: v.height - 34 };
/** 이보다 작게 보이면 무엇이 무엇인지 모른다 */
const FAR = 0.6;
const NEAR = 0.95;

/** 나와 다른 것들이 함께 보이는 자리와 배율. 다 못 담을 만큼 멀면 나를 가장자리에 두고 그쪽을 본다 */
export function frameAll(me: Point, others: readonly Point[], view: Size) {
  const all = [me, ...others];
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const c = clear(view);
  const [w, h] = [c.right - c.left, c.bottom - c.top];
  const z = Math.max(FAR, Math.min(NEAR, w / Math.max(1, x1 - x0), h / Math.max(1, y1 - y0)));
  /** 땅의 p가 화면의 lo와 hi 가운데에 오되, 나는 늘 그 사이에 있게 */
  const place = (p: number, mine: number, lo: number, hi: number, size: number) => {
    const put = (q: number, s: number) => q + (size / 2 - s) / z;
    return Math.min(put(mine, lo), Math.max(put(mine, hi), put(p, (lo + hi) / 2)));
  };
  return {
    x: place((x0 + x1) / 2, me.x, c.left, c.right, view.width),
    y: place((y0 + y1) / 2, me.y, c.top, c.bottom, view.height),
    z,
  };
}

/** 화면 밖에 있으면 그쪽 가장자리의 자리와 방향, 보이면 null */
export function edgeOf(at: Point, view: Size): (Point & { dir: number }) | null {
  if (at.x > 0 && at.x < view.width && at.y > 20 && at.y < view.height + 20) return null;
  const c = { x: view.width / 2, y: view.height / 2 };
  const [dx, dy] = [at.x - c.x, at.y - c.y];
  const k = Math.min(
    (c.x - 34) / Math.max(1e-6, Math.abs(dx)),
    (c.y - (dy < 0 ? 74 : 40)) / Math.max(1e-6, Math.abs(dy)),
  );
  return { x: c.x + dx * k, y: c.y + dy * k, dir: Math.atan2(dy, dx) };
}
