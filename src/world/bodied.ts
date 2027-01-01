/**
 * 바뀐 몸으로 마을을 걷기(M9-107). 바뀐 날에만 받는다.
 * 얼음은 바다 위를, 꿀은 담과 지붕을 걷고, 뻥튀기는 떠서 넘는다. 이웃은 저마다 한마디씩 한다.
 * 장사도 문 열기도 막지 않는다: 말풍선과 몸짓뿐이고 잃는 것도 얻는 것도 없다.
 */
import type { BodyId } from '../core/body';
import type { RegionMap } from '../data';
import { dress } from '../gfx/body';
import type { Ctx } from '../gfx/figure';
import { createBodied } from '../minigames/field/bodied';
import { createFx } from '../minigames/horde/fx';
import { strangersSay, townSays, wellSays } from '../ui/bodyTown';
import { bodyWords } from '../ui/bodyText';
import { buildWalkMap, canStand, type Point, type WalkMap } from './walk';

interface Folk extends Point {
  id: string | null;
  moving: boolean;
}
interface Talk {
  who: Point;
  text: string;
  until: number;
}
/** 이만큼 다가가면 한마디 하고, 한 번 했으면 이만큼 지나야 또 한다. 곁에서 구르면 더 빨리 */
const NEAR = 46;
const ROLL_NEAR = 74;
const AGAIN = 25000;
const ROLL_AGAIN = 3000;
const SAY_MS = 3000;
const FALL_MS = 1100;
const SOOT_MS = 9000;
const WELL_MS = 9000;

/** 몸이 지나는 마을 땅. 지도의 끝은 못 넘는다 */
export function townLand(
  def: RegionMap,
  r: number,
  how: { wet: boolean; steep: boolean },
): WalkMap {
  if (!how.wet && !how.steep) return buildWalkMap(def, r);
  return buildWalkMap(
    {
      ...def,
      areas: def.areas.map((a) =>
        (a.kind === 'sea' && how.wet) || (a.kind === 'hill' && how.steep)
          ? { ...a, kind: 'road' as const }
          : a,
      ),
      ...(how.steep && { places: [], props: [] }),
    },
    r,
  );
}

export function createTownBody(
  id: BodyId,
  /** close: 달래와 말을 놓았다 */
  host: {
    def: RegionMap;
    r: number;
    me: Point & { dir: number; moving: boolean };
    close?: boolean;
  },
) {
  const { def, r, me } = host;
  const fx = createFx();
  const said = new Map<Folk, number>();
  const fell = new Map<Folk, number>();
  const soot = new Map<Folk, number>();
  const wells = def.props.filter((p) => p.kind === 'well');
  let wellAt = -1e9;
  let rolledAt = -1e9;
  let turn = 0;
  let mine: Talk | null = null;
  const onWall = () => !canStand({ ...def, areas: [] }, me.x, me.y, r);
  const body = createBodied(id, {
    map: def,
    r,
    feet: 0,
    me,
    bugs: () => [],
    bump: () => {},
    slip: () => {},
    shoo: () => {},
    ground: (g) =>
      townLand(def, r, {
        wet: g.over === 'all' || g.over === 'low' || g.onWater,
        steep: g.over === 'all' || g.climb,
      }),
    wall: onWall,
  });

  return {
    id,
    def,
    /** 걷는 땅. 마을 지도의 것을 그대로 담고 있다 */
    land: () => body.land() as WalkMap,
    pace: () => body.pace(),
    rolling: () => body.rolling(),
    roll(dir: number, now: number) {
      rolledAt = now;
      body.roll(dir);
    },
    stop: () => body.stop(),
    step(dt: number, now: number, push: Point) {
      body.step(dt * 1000, now, { mx: push.x, my: push.y, tap: false });
    },
    /** 다시 누르면 내려앉는다(뻥튀기) */
    drop(now: number) {
      body.step(0, now, { mx: 0, my: 0, tap: true });
    },
    /** 이웃의 반응. 지금 떠 있을 말풍선을 돌려준다 */
    update(folk: readonly Folk[], talk: Talk | null, now: number): Talk | null {
      body.floor(now, []);
      for (const w of folk) {
        if (!w.moving || !body.slick(w) || now - (fell.get(w) ?? -1e9) < 6000) continue;
        fell.set(w, now);
        fx.ring('ice1', 5);
        fx.word(w, bodyWords.slip, 20, '#a5d8ff', 40);
      }
      const well = wells.find((p) => Math.hypot(p.x - me.x, p.y - me.y) < NEAR);
      const splash = wellSays[id];
      if (well && splash && now - wellAt > WELL_MS) {
        wellAt = now;
        fx.word(well, splash, 20, id === 'ice' ? '#a5d8ff' : '#ffffff', 40);
        fx.ring(id === 'ice' ? 'ice1' : 'bubble', id === 'toot' ? -9 : 0);
        if (id === 'fire') fx.cloud({ x: well.x, y: well.y - 16 }, 16);
      }
      // 하던 말을 끊지 않는다
      if (talk && talk.until > now && (talk !== mine || now < talk.until - SAY_MS + 1300))
        return talk;
      const loud = now - rolledAt < 900;
      let best: Folk | null = null;
      let bestD = loud ? ROLL_NEAR : NEAR;
      for (const w of folk) {
        const d = Math.hypot(w.x - me.x, w.y - me.y);
        const since = now - (said.get(w) ?? -1e9);
        if (d >= bestD || since < (loud ? ROLL_AGAIN : AGAIN)) continue;
        best = w;
        bestD = d;
      }
      if (!best) return talk;
      said.set(best, now);
      if (id === 'fire') {
        soot.set(best, now);
        fx.flame({ x: me.x, y: me.y - 6 }, Math.atan2(best.y - me.y, best.x - me.x));
      }
      const list = strangersSay[id];
      const text =
        (best.id && (townSays[host.close ? `${best.id}.close` : ''] ?? townSays[best.id])?.[id]) ||
        list[turn++ % list.length]!;
      mine = { who: best, text, until: now + SAY_MS };
      return mine;
    },
    /** 이웃의 몸짓: 뛴 높이와 기운 각도 */
    pose(w: Folk, now: number): { hop: number; tilt: number } {
      const down = (now - (fell.get(w) ?? -1e9)) / FALL_MS;
      if (down < 1) return { hop: Math.sin(down * Math.PI) * 5, tilt: Math.PI / 2 };
      const k = (now - (said.get(w) ?? -1e9)) / 420;
      if (k >= 5) return { hop: 0, tilt: 0 };
      const away = w.x < me.x ? -1 : 1;
      // 방귀에는 몸을 젖히고, 나머지에는 깜짝 뛴다
      if (id === 'toot') return { hop: 0, tilt: away * 0.32 * Math.min(1, k * 2, 5 - k) };
      return { hop: k < 1 ? Math.sin(k * Math.PI) * 11 : 0, tilt: 0 };
    },
    under(g: Ctx, now: number) {
      if (id === 'ice' && now - wellAt < WELL_MS)
        for (const p of wells) {
          g.fillStyle = 'rgba(200,238,255,0.85)';
          g.beginPath();
          g.ellipse(p.x, p.y + 8, 24, 10, 0, 0, Math.PI * 2);
          g.fill();
        }
      body.under(g);
      fx.under(g);
    },
    over(g: Ctx, now: number) {
      // 그을린 눈썹
      g.fillStyle = '#2b2220';
      for (const [w, at] of soot) {
        if (now - at > SOOT_MS) continue;
        g.globalAlpha = Math.min(1, (SOOT_MS - now + at) / 1500) * 0.85;
        for (const s of [-1, 1]) g.fillRect(w.x + s * 4 - 2.5, w.y - 15, 5, 2.4);
        g.globalAlpha = 1;
      }
      body.over(g, now);
      fx.tick(now);
      fx.over(g);
    },
    /** 담이나 지붕 위에 있거나 떠 있으면 집보다 앞에 그린다 */
    high: () => body.rolling() || onWall(),
    hero: (g: Ctx, figure: () => void, now: number) => body.wear(g, figure, now),
    pet(
      g: Ctx,
      p: Point & { face: number; moving: boolean },
      size: number,
      now: number,
      draw: () => void,
    ) {
      g.save();
      g.translate(p.x, p.y + 13);
      dress(
        g,
        id,
        {
          tall: size * 1.2,
          wide: size * 1.15,
          moving: p.moving,
          face: p.face < 0 ? -1 : 1,
          pet: true,
        },
        now,
        () => {
          g.save();
          g.translate(-p.x, -p.y - 13);
          draw();
          g.restore();
        },
      );
      g.restore();
    },
    peek: () => ({ ...body.peek(), said: said.size, fell: fell.size, text: mine?.text ?? null }),
  };
}
export type TownBody = ReturnType<typeof createTownBody>;
