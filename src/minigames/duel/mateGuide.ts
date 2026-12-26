/** 진짜 싸움에서 펫 내보내기를 처음 몇 번 알려 준다(M9-73). 저마다 한 번만 뜬다 */
import type { DuelState } from '../../core/duel';
import { NOTICE_WARN, SWEEP_ID, type Mate } from '../../core/duelMate';
import type { Ctx } from '../../gfx/figure';
import type { StageView } from '../engine/types';
import type { Controls } from './controls';
import { textAt } from './draw';

const TIP_MS = 2500;
/** 큰 재주가 다 찼는데 이만큼 안 쓰면 모르는 것이다 */
const IDLE_MS = 6000;

export interface MateGuide {
  tick(s: DuelState, now: number): void;
  draw(g: Ctx, view: StageView, s: DuelState, now: number): void;
}

/** told는 숲에 있는 동안 이어 쓴다: 같은 말을 두 번 하지 않는다 */
export function createMateGuide(
  controls: Controls,
  label: (key: string) => string,
  told: Set<string>,
  /** 펫 싸움이 처음인가. 아니면 큰 재주만 알려 준다 */
  fresh: boolean,
): MateGuide {
  let tip: { text: string; until: number } | null = null;
  let point: { i: number; until: number } | null = null;
  let ripeAt: number | null = null;
  const tell = (key: string) => !told.has(key) && !!told.add(key);

  function tick(s: DuelState, now: number): void {
    const { pack, foe } = s;
    if (!pack || s.outcome !== 'playing') return;
    const show = (key: string) => {
      if (tell(key)) tip = { text: label(`tip.${key}`), until: now + TIP_MS };
    };
    if (s.hold || pack.all) told.add('big');
    const ripe = pack.mates.findIndex(
      (m) => m.zeal >= 1 && m.mode !== 'down' && !!(m.def.hold ?? m.def.burst),
    );
    if (ripe < 0 || told.has('big')) ripeAt = null;
    else if ((ripeAt ??= now) + IDLE_MS < now && tell('big')) {
      const key = !pack.mates[ripe]!.def.hold ? 'big' : controls.touch ? 'hold' : 'holdKey';
      tip = { text: label(`tip.${key}`), until: now + TIP_MS * 2 };
      point = { i: ripe, until: now + TIP_MS * 2 };
    }
    if (!fresh) return drop(pack.mates, now);
    if (pack.count > 0) {
      told.add('send');
      show('back');
    }
    if (pack.notice >= NOTICE_WARN) show('notice');
    if (foe.phase === 'windup' && foe.queue[0] === SWEEP_ID) show('sweep');
    for (const [i, m] of pack.mates.entries())
      if (m.mode === 'stand' && m.hp < m.def.maxHp * 0.3 && tell('pull'))
        point = { i, until: now + TIP_MS };
    drop(pack.mates, now);
  }

  function drop(mates: readonly Mate[], now: number): void {
    const m = point && mates[point.i]!;
    if (point && (now > point.until || (m!.mode !== 'stand' && m!.zeal < 1))) point = null;
  }

  function draw(g: Ctx, view: StageView, s: DuelState, now: number): void {
    const { pack } = s;
    if (!pack || s.outcome !== 'playing') return;
    const ready = pack.mates.findIndex((m) => m.mode === 'home' && s.t >= m.readyAt);
    const first = fresh && !told.has('send') && ready >= 0;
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
