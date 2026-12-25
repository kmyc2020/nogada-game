/** 전시관의 자리(순수): 방은 아래(들어온 문)에서 위로 이어지고, 가운데 통로 양쪽에 넷씩 놓는다 */
import type { Exhibit, Museum } from '../../core/museum';
import type { CaseKind } from '../../ui/museumText';
import { buildWalkMap, type Land, type WalkMap } from '../../world/walk';

export const HALL_W = 680;
export const WALL_H = 78;
export const BODY = 9;
const PITCH = 118;
const FIRST = 96;
const LOBBY = 96;
export const GAP = { x: 302, w: 76 };
export const MID = HALL_W / 2;
/** 진열대가 바닥에서 차지하는 깊이 */
export const DEEP = 32;
const SLOTS = { left: [50, 118, 186, 254], right: [426, 494, 562, 630] } as const;
export const CASE_W = 276;

export interface Slot {
  ex: Exhibit;
  x: number;
  /** 물의 주인은 두 자리를 차지한다 */
  w: number;
}
export interface Case {
  room: number;
  kind: CaseKind;
  x: number;
  /** 앞쪽 바닥 선 */
  y: number;
  slots: Slot[];
}
export interface RoomBox {
  top: number;
  bottom: number;
}
export interface Hall {
  height: number;
  rooms: RoomBox[];
  cases: Case[];
  land: Land;
  map: WalkMap<Land>;
}

const CASE_OF: Record<string, CaseKind> = {
  fish: 'tank',
  sea: 'tank',
  lord: 'lord',
  ore: 'stone',
  gem: 'stone',
  loot: 'hunt',
  boss: 'hunt',
  pet: 'pet',
};
export const caseKind = (ex: Exhibit): CaseKind => CASE_OF[ex.sort] ?? 'shelf';

/** 같은 모양끼리 넷씩(물의 주인은 둘씩) 묶는다 */
function groups(list: readonly Exhibit[]): Exhibit[][] {
  const out: Exhibit[][] = [];
  for (const ex of list) {
    const last = out.at(-1);
    const kind = caseKind(ex);
    if (last && caseKind(last[0]!) === kind && last.length < (kind === 'lord' ? 2 : 4))
      last.push(ex);
    else out.push([ex]);
  }
  return out;
}

export function buildHall(m: Museum): Hall {
  const packed = m.rooms.map((r) => groups(r.exhibits));
  const heights = packed.map(
    (g, i) =>
      WALL_H + FIRST + Math.max(0, Math.ceil(g.length / 2) - 1) * PITCH + 62 + (i ? 0 : LOBBY),
  );
  const height = heights.reduce((a, b) => a + b, 0);
  const rooms: RoomBox[] = [];
  const cases: Case[] = [];
  const areas: Land['areas'] = [];
  const block = (x: number, y: number, w: number, h: number) =>
    areas.push({ kind: 'hill', x, y, w, h });
  let bottom = height;
  packed.forEach((list, room) => {
    const top = bottom - heights[room]!;
    rooms.push({ top, bottom });
    // 뒷벽. 다음 방이 열렸으면 가운데가 뚫린다
    if (m.rooms[room + 1]?.open) {
      block(0, top, GAP.x, WALL_H - 8);
      block(GAP.x + GAP.w, top, HALL_W - GAP.x - GAP.w, WALL_H - 8);
    } else block(0, top, HALL_W, WALL_H - 8);
    list.forEach((exs, i) => {
      const side = i % 2 ? 'right' : 'left';
      const y = bottom - 62 - (room ? 0 : LOBBY) - Math.floor(i / 2) * PITCH;
      const at = SLOTS[side];
      const lord = caseKind(exs[0]!) === 'lord';
      const x = side === 'left' ? 14 : HALL_W - 14 - CASE_W;
      cases.push({
        room,
        kind: caseKind(exs[0]!),
        x,
        y,
        slots: exs.map((ex, k) =>
          lord ? { ex, x: (at[k * 2]! + at[k * 2 + 1]!) / 2, w: 132 } : { ex, x: at[k]!, w: 64 },
        ),
      });
      // 맨 윗줄 뒤는 어항에 가려 보이지 않으니 벽까지 막는다
      const back = i + 2 >= list.length ? top + WALL_H - 8 : y - DEEP;
      block(side === 'left' ? 0 : x, back, CASE_W + 14, y - back);
    });
    bottom = top;
  });
  const land: Land = { width: HALL_W, height, areas, places: [], props: [] };
  return { height, rooms, cases, land, map: buildWalkMap(land, BODY) };
}

/** 전시품을 보는 자리 */
export const frontOf = (c: Case, s: Slot) => ({ x: s.x, y: c.y + 26 });

/** 앞에 선 전시품. 가장 가까운 하나 */
export function slotNear(hall: Hall, x: number, y: number): { c: Case; s: Slot } | null {
  let best: { c: Case; s: Slot } | null = null;
  let near = Infinity;
  for (const c of hall.cases) {
    if (y < c.y || y > c.y + 62) continue;
    for (const s of c.slots) {
      const off = Math.abs(s.x - x);
      if (off > s.w / 2 + 6) continue;
      const d = off + (y - c.y) * 0.5;
      if (d < near) [near, best] = [d, { c, s }];
    }
  }
  return best;
}
