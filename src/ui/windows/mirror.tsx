/** 집 거울 (M8-07b): 거울 속 나를 가운데 두고 스탯 다섯을 둘레에서 눌러 찍는다 */
import { Closet } from './wardrobe';
import { useEffect, useRef, useState } from 'preact/hooks';
import { levelProgress, pointsLeft } from '../../core/growth';
import type { GameState } from '../../core/state';
import type { GameData, SelfStat } from '../../data';
import { isCalm } from '../../gfx/comfort';
import { trialWins, wearsRobe } from '../../core/abyss';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { useGameContext } from '../../store/useGame';
import { text } from '../text.ko';
import { Help, Meter, useSay } from '../village/kit';

const t = text.village.mirror;
/** 그림 좌표계. 단추도 같은 비율로 놓는다 */
const W = 320;
const H = 290;
const CX = W / 2;
const CY = 152;
const RING = 116;
/** 거울 그림에서 끝까지 찬 점수(재주 마지막 단계) */
const FULL = 50;

const angle = (i: number) => -Math.PI / 2 + (i * Math.PI * 2) / 5;
const reach = (points: number) => 40 + 44 * Math.sqrt(Math.min(1, points / FULL));

function drawMirror(g: Ctx, data: GameData, state: GameState, now: number, picked: SelfStat) {
  const { stats } = data.level;
  const { points } = state.self;
  g.clearRect(0, 0, W, H);
  // 거울: 나무 테와 유리
  g.fillStyle = '#7a5231';
  g.beginPath();
  g.ellipse(CX, CY, 92, 98, 0, 0, 7);
  g.fill();
  g.fillStyle = '#b98a56';
  g.beginPath();
  g.ellipse(CX, CY, 87, 93, 0, 0, 7);
  g.fill();
  const glass = g.createLinearGradient(CX - 60, CY - 80, CX + 50, CY + 80);
  glass.addColorStop(0, '#eaf6fa');
  glass.addColorStop(0.5, '#c8e3ec');
  glass.addColorStop(1, '#a9cfdc');
  g.fillStyle = glass;
  g.beginPath();
  g.ellipse(CX, CY, 80, 86, 0, 0, 7);
  g.fill();
  g.save();
  g.clip();
  // 찍은 만큼 부푸는 오각형
  g.beginPath();
  stats.forEach((s, i) => {
    const r = reach(points[s.id]) * (1 + 0.015 * Math.sin(now / 600 + i));
    g.lineTo(CX + Math.cos(angle(i)) * r, CY + Math.sin(angle(i)) * r);
  });
  g.closePath();
  g.fillStyle = 'rgba(255, 244, 200, 0.75)';
  g.fill();
  g.strokeStyle = '#d9a441';
  g.lineWidth = 2;
  g.stroke();
  stats.forEach((s, i) => {
    const r = reach(points[s.id]);
    g.fillStyle = s.color;
    g.beginPath();
    g.arc(
      CX + Math.cos(angle(i)) * r,
      CY + Math.sin(angle(i)) * r,
      s.id === picked ? 5 : 3.5,
      0,
      7,
    );
    g.fill();
  });
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath();
  g.moveTo(CX - 74, CY - 6);
  g.lineTo(CX - 14, CY - 88);
  g.lineTo(CX + 8, CY - 88);
  g.lineTo(CX - 74, CY + 26);
  g.fill();
  g.restore();
  // 거울 속의 나
  shadow(g, CX, CY + 34, 26);
  g.save();
  g.translate(CX, CY + 6 + Math.sin(now / 500) * 1.2);
  g.scale(2, 2);
  drawFigure(g, HERO, { look: Math.sin(now / 1700) * 0.5, blink: now % 3600 > 3480 });
  g.restore();
}

export function MirrorView({ state, data }: { state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { rejected, say } = useSay();
  const [picked, setPicked] = useState<SelfStat>(data.level.stats[0]!.id);
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef({ state, picked });
  shown.current = { state, picked };
  const left = pointsLeft(state, data);
  const { level, got, need } = levelProgress(state, data);
  const def = data.level.stats.find((s) => s.id === picked)!;
  const has = state.self.points[picked];

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const calm = isCalm();
    let raf = 0;
    let last = -1e9;
    const paint = (now: number) => {
      raf = requestAnimationFrame(paint);
      if (now - last < (calm ? 200 : 50)) return;
      last = now;
      drawMirror(g, data, shown.current.state, calm ? 0 : now, shown.current.picked);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, []);

  const spend = (qty: number) => {
    const events = game.dispatch({ type: 'self/spend', stat: picked, qty });
    if (rejected(events)) return;
    const next = def.talents.find((x) => x.at > has && x.at <= has + qty);
    if (next) say(t.learned(next.name));
  };
  const spentAny = Object.values(state.self.points).some((n) => n > 0);

  return (
    <div class="stack" data-testid="mirror">
      <div class="mirror__level">
        <strong data-testid="mirror-level">{t.level(level)}</strong>
        <Meter value={got} max={need} label={t.xp} tone="good" />
        <span class="muted">{t.toNext(need - got)}</span>
      </div>
      <div class="mirror">
        <canvas ref={canvas} class="mirror__canvas" aria-hidden="true" />
        {data.level.stats.map((s, i) => (
          <button
            key={s.id}
            type="button"
            class={`mirror__stat${s.id === picked ? ' is-on' : ''}`}
            style={{
              left: `${((CX + Math.cos(angle(i)) * RING) / W) * 100}%`,
              top: `${((CY + Math.sin(angle(i)) * RING) / H) * 100}%`,
              borderColor: s.color,
            }}
            aria-pressed={s.id === picked}
            onClick={() => setPicked(s.id)}
            data-testid={`stat-${s.id}`}
          >
            <span aria-hidden="true">{s.emoji}</span>
            <span>
              {s.name} <strong data-testid={`points-${s.id}`}>{state.self.points[s.id]}</strong>
            </span>
          </button>
        ))}
        <span class={`mirror__left${left > 0 ? ' has-points' : ''}`} data-testid="points-left">
          {t.left(left)}
        </span>
      </div>
      <div class="button-row button-row--big mirror__spend">
        <button
          type="button"
          class="button button--primary"
          disabled={left < 1}
          onClick={() => spend(1)}
          data-testid="spend-1"
        >
          {t.spend(def.name, 1)}
        </button>
        {left >= 5 && (
          <button type="button" class="button" onClick={() => spend(5)} data-testid="spend-5">
            {t.spend(def.name, 5)}
          </button>
        )}
      </div>
      <section class="mirror__detail" data-testid="stat-detail">
        <p>
          <strong>
            {def.emoji} {def.name}
          </strong>{' '}
          <span class="muted">{t.each(def.lines.join(', '))}</span>
        </p>
        <ul class="mirror__talents">
          {def.talents.map((x) => (
            <li key={x.at} class={has >= x.at ? 'is-learned' : ''}>
              <span class="mirror__at">{has >= x.at ? '⭐' : x.at}</span>
              <span>
                <strong>{x.name}</strong> {x.desc}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <div class="button-row">
        <button
          type="button"
          class="button"
          aria-pressed={state.self.auto}
          onClick={() => rejected(game.dispatch({ type: 'self/auto', on: !state.self.auto }))}
          data-testid="self-auto"
        >
          {state.self.auto ? t.autoOn : t.autoOff}
        </button>
        <button
          type="button"
          class="button"
          disabled={!spentAny}
          onClick={() => {
            if (!rejected(game.dispatch({ type: 'self/reset' }))) say(t.resetDone);
          }}
          data-testid="self-reset"
        >
          ↩️ {t.reset}
        </button>
        {trialWins(state) > 0 && (
          <button
            type="button"
            class="button"
            aria-pressed={wearsRobe(state)}
            onClick={() => rejected(game.dispatch({ type: 'self/robe', on: !wearsRobe(state) }))}
            data-testid="self-robe"
          >
            {wearsRobe(state) ? t.robeOn : t.robeOff}
          </button>
        )}
      </div>
      <Closet state={state} data={data} />
      <Help>
        <p>{t.help}</p>
      </Help>
    </div>
  );
}
