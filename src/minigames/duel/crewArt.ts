/** 열 층 보스 곁의 졸개 그림(M9-101 라). 무리 방의 꼬물이와 같은 도장을 찍는다 */
import type { CrewMob } from '../../core/duelCrew';
import { CREW } from '../../core/duelCrew';
import type { DuelState } from '../../core/duel';
import { shadow, type Ctx } from '../../gfx/figure';
import { createStamps, type Stamps } from '../horde/art';

const AIRBORNE: ReadonlySet<CrewMob['mode']> = new Set(['held', 'thrown', 'fly', 'drop']);

export function createCrewArt() {
  let stamps: Stamps | null = null;
  /** 위: 싸우는 둘보다 나중에 그릴 것(들린 것과 나는 것) */
  function draw(g: Ctx, s: DuelState, now: number, foeR: number, over: boolean): void {
    if (!s.crew) return;
    const k = Math.min(3, Math.max(1, Math.round(g.getTransform().a * 2) / 2));
    if (stamps?.k !== k) stamps = createStamps(k);
    for (const m of s.crew.mobs) {
      if (AIRBORNE.has(m.mode) !== over || s.t < m.from) continue;
      one(g, stamps, m, s, now, foeR);
    }
  }
  return { draw };
}

function one(g: Ctx, st: Stamps, m: CrewMob, s: DuelState, now: number, foeR: number): void {
  const q = Math.min(1, Math.max(0, (s.t - m.from) / Math.max(1, m.until - m.from)));
  const step = (Math.floor((now + m.id * 77) / 130) % 2) as 0 | 1;
  g.save();
  switch (m.mode) {
    case 'drop':
      shadow(g, m.x, m.y + 8, CREW.r * q);
      g.translate(m.x, m.y - (1 - q * q) * 190);
      st.draw(g, 'wrig', Math.PI / 2, step, false);
      break;
    case 'held': {
      // 보스의 머리 위에서 버둥거린다
      const up = Math.min(1, (s.t - m.from) / 200);
      g.translate(m.x + Math.sin(now / 28) * 2, m.y - (foeR + 14) * up);
      g.rotate(Math.PI + Math.sin(now / 60) * 0.35);
      g.scale(1.25, 1.25);
      st.draw(g, 'wrig', 0, step, false);
      break;
    }
    case 'thrown':
      shadow(g, m.x, m.y + 8, CREW.r);
      g.translate(m.x, m.y - (foeR + 14) * (1 - q) - Math.sin(q * Math.PI) * 34);
      g.rotate(now / 45);
      g.scale(1.35, 1.35);
      st.draw(g, 'wrig', 0, 1, false);
      break;
    case 'fly': {
      const lift = Math.sin(q * Math.PI) * 16;
      shadow(g, m.x, m.y + 6, CREW.r * 0.8);
      g.strokeStyle = m.back ? 'rgba(255,212,59,0.8)' : 'rgba(255,255,255,0.55)';
      g.lineWidth = CREW.r * (m.back ? 1.5 : 1);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(m.x - Math.cos(m.dir) * 8, m.y - lift - Math.sin(m.dir) * 8);
      g.lineTo(m.x - Math.cos(m.dir) * 44, m.y - lift - Math.sin(m.dir) * 44);
      g.stroke();
      g.translate(m.x, m.y - lift);
      g.rotate(now / 40);
      st.draw(g, 'wrig', 0, 1, s.t - m.from < 60);
      break;
    }
    case 'down':
      g.translate(m.x, m.y + 8);
      g.globalAlpha = Math.min(1, (1 - q) * 2);
      g.scale(1.35, 0.35);
      st.draw(g, 'wrig', 0, 0, false);
      break;
    default: {
      shadow(g, m.x, m.y + 9, CREW.r);
      g.translate(m.x, m.y - (m.mode === 'come' ? Math.abs(Math.sin(now / 150 + m.id)) * 3 : 0));
      if (m.mode === 'tell') {
        // 몸을 젖혔다가 앞으로
        const lean = q < 0.8 ? -6 * q : 12 * (q - 0.8) * 5;
        g.translate(Math.cos(m.dir) * lean, Math.sin(m.dir) * lean);
        g.scale(1 + 0.18 * q, 1 + 0.18 * q);
      }
      st.draw(g, 'wrig', m.dir, step, false);
    }
  }
  g.restore();
}
