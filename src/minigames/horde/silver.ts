/** 무리 싸움에서 나가는 초승달과 둥근 달(M9-89, jobs/self.md §12). 규칙은 core/moon.ts 그대로이고 여기서는 졸개를 맞힌다 */
import { EVO, strayOf, type EvoKit } from '../../core/duelEvo';
import {
  HALO,
  stepHalo,
  stepMoon,
  throwHalo,
  throwMoon,
  type Halo,
  type Moon,
} from '../../core/moon';
import { KINDS, near, ROOM, smite, toward, type Horde, type Mob } from './horde';

export interface Silver {
  kit: EvoKit;
  lights: number;
  moons: Moon[];
  halos: Halo[];
}
export type SilverEvent = {
  type: 'silver';
  what: 'moon' | 'leak' | 'back' | 'halo';
  x: number;
  y: number;
};
export const silverOf = (kit: EvoKit): Silver => ({ kit, lights: 0, moons: [], halos: [] });
/** 둥근 달에 밀려 날아가는 빠르기 */
const FLY = 520;
const BOX = {
  left: ROOM.wall,
  right: ROOM.w - ROOM.wall,
  top: ROOM.wall,
  bottom: ROOM.h - ROOM.wall,
} as const;

/** 휘두른 뒤: 가볍게는 초승달, 세게는 둥근 달. 진화 전이면 몇 번에 한 번 제멋대로 샌다 */
export function silverSwing(h: Horde, heavy: boolean, dir: number): void {
  const { silver: s, me } = h;
  if (!s) return;
  const say = (what: SilverEvent['what']): void => {
    h.events.push({ type: 'silver', what, x: me.x, y: me.y });
  };
  if (s.kit.level === 0) {
    const { leak = 0 } = s.kit;
    if (heavy || leak === 0 || ++s.lights % leak !== 0) return;
    s.moons.push(throwMoon(me, dir + strayOf(s.lights), null));
    return say('leak');
  }
  if (s.kit.moon === false) return;
  if (heavy) s.halos.push(throwHalo(me, HALO));
  else s.moons.push(throwMoon(me, dir, 'me'));
  say(heavy ? 'halo' : 'moon');
}

const canHit = (m: Mob) => m.mode !== 'flat' && m.mode !== 'down' && m.mode !== 'tied';
export function stepSilver(h: Horde, dt: number): void {
  const { silver: s, me } = h;
  if (!s) return;
  const bodies = (at: { x: number; y: number }, r: number) =>
    near(h, at, r)
      .filter(canHit)
      .map((m) => ({ id: m.id, x: m.x, y: m.y, r: KINDS[m.kind].r }));
  s.moons = s.moons.filter((m) => {
    const at = { x: m.x, y: m.y };
    const out = stepMoon(m, { home: m.home && me, bodies: bodies(m, 60), box: BOX }, dt);
    if (out.hits.length > 0) smite(h, out.hits, 1, null, { by: 'me', from: at, k: EVO.moon });
    if (out.done && m.home) h.events.push({ type: 'silver', what: 'back', x: me.x, y: me.y });
    return !out.done;
  });
  s.halos = s.halos.filter((o) => {
    const { hits, done } = stepHalo(
      o,
      // 방금 칼에 맞아 날아가는 것은 두 번 치지 않는다
      bodies(o, HALO.to + 30).filter((b) => h.mobs.find((m) => m.id === b.id)!.mode !== 'fly'),
      dt,
    );
    if (hits.length > 0)
      smite(
        h,
        hits,
        1,
        { dir: (m) => toward(o, m), speed: FLY },
        { by: 'me', from: o, k: EVO.halo },
      );
    return !done;
  });
}
