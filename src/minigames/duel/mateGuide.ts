/** 진짜 싸움에서 펫 내보내기를 처음 몇 번 알려 준다(M9-73). 저마다 한 번만 뜬다 */
import type { DuelState } from '../../core/duel';
import { NOTICE_WARN, SWEEP_ID } from '../../core/duelMate';
import type { Ctx } from '../../gfx/figure';
import type { StageView } from '../engine/types';
import type { Controls } from './controls';
import { textAt } from './draw';

const TIP_MS = 2500;

export interface MateGuide {
  tick(s: DuelState, now: number): void;
  draw(g: Ctx, view: StageView, s: DuelState, now: number): void;
}

/** told는 숲에 있는 동안 이어 쓴다: 같은 말을 두 번 하지 않는다 */
export function createMateGuide(
  controls: Controls,
  label: (key: string) => string,
  told: Set<string>,
): MateGuide {
  let tip: { text: string; until: number } | null = null;
  let point: { i: number; until: number } | null = null;
  const tell = (key: string) => !told.has(key) && !!told.add(key);

  function tick(s: DuelState, now: number): void {
    const { pack, foe } = s;
    if (!pack || s.outcome !== 'playing') return;
    const show = (key: string) => {
      if (tell(key)) tip = { text: label(`tip.${key}`), until: now + TIP_MS };
    };
    if (pack.count > 0) {
      told.add('send');
      show('back');
    }
    if (pack.notice >= NOTICE_WARN) show('notice');
    if (foe.phase === 'windup' && foe.queue[0] === SWEEP_ID) show('sweep');
    for (const [i, m] of pack.mates.entries())
      if (m.mode === 'stand' && m.hp < m.def.maxHp * 0.3 && tell('pull'))
        point = { i, until: now + TIP_MS };
    if (point && (now > point.until || pack.mates[point.i]!.mode !== 'stand')) point = null;
  }

  function draw(g: Ctx, view: StageView, s: DuelState, now: number): void {
    const { pack } = s;
    if (!pack || s.outcome !== 'playing') return;
    const ready = pack.mates.findIndex((m) => m.mode === 'home' && s.t >= m.readyAt);
    const first = !told.has('send') && ready >= 0;
    const text = first ? label('tip.send') : tip && now < tip.until ? tip.text : null;
    if (text) {
      g.font = '800 15px system-ui, sans-serif';
      const w = g.measureText(text).width + 32;
      const x = view.width / 2;
      g.fillStyle = 'rgba(30,24,16,0.78)';
      g.beginPath();
      g.roundRect(x - w / 2, 70, w, 30, 15);
      g.fill();
      textAt(g, text, x, 85, 15, '#fff', false);
    }
    const i = first ? ready : point?.i;
    if (i === undefined) return;
    const b = controls.mateSpot(i);
    g.save();
    g.translate(b.x, b.y - b.r - 16 - Math.abs(Math.sin(now / 220)) * 8);
    g.rotate(Math.PI);
    g.font = '26px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillText('👆', 0, 0);
    g.restore();
  }

  return { tick, draw };
}
