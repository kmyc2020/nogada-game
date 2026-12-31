/** 언 강(jobs/ice.md §12): 얼음 위의 싸움을 진짜 내 무기와 펫으로 */
import type { RiverKit } from '../../core/riverKit';
import type { Rng } from '../../core/rng';
import { armOf } from './arms';
import { petIn, PET_OF } from './deep';
import { giftsOf } from './gifts';
import type { Horde } from './horde';
import { startIce, type IceRoom } from './iceRooms';
import { COOL } from './pets';

type Kit = Pick<RiverKit, 'might' | 'hurt' | 'style' | 'talents' | 'grown' | 'mates'>;
export const startRiver = (room: IceRoom, rng: Rng, cap: number, falls: number, kit: Kit): Horde =>
  equip(startIce(room, rng, cap, falls), kit);

/** 막 연 얼음 판에 내 것을 들려 준다 */
export function equip(h: Horde, kit: Kit): Horde {
  const { gifts, powers } = giftsOf(kit.talents, false);
  h.gifts = gifts;
  for (const p of powers) h.powers.add(p);
  h.arm = armOf(kit.style);
  h.might = kit.might;
  h.hurt *= kit.hurt;
  Object.assign(h.me, { ward: gifts.ward, spare: gifts.dashes, grown: kit.grown });
  // 재주가 처음 차는 때는 해 본 판 그대로(첫 방은 엎는 맛을 먼저 본다)
  const first = h.pets[0]!.ready;
  h.pets = kit.mates.map((m, i) =>
    petIn(
      h,
      { ...m, cool: Math.min(m.cool, COOL[PET_OF[m.def.id]!]) },
      i,
      first + (i * 5000) / kit.mates.length,
    ),
  );
  return h;
}
