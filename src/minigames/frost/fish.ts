/** 얼음낚시(M9-60d): 찌가 떨 때는 참고 쑥 들어가면 챈다. 끌어올릴 때는 버티는 동안만 쉰다. 놓쳐도 또 온다 */
import { cue } from '../../audio/cue';
import type { Rng } from '../../core/rng';
import { FROST, type FrostFish } from '../../data/frost';
import { drawFigure, HERO } from '../../gfx/figure';
import { frostText } from '../../ui/frostText';
import type { StageView } from '../engine/types';
import { write, type Ctx } from '../fair/frame';
import { speck } from '../sand/art';
import { Panel, type Board } from '../sand/panel';
import { disc, drawAurora, drawFish, drawNight, drawQuit, hitsQuit, say } from './art';

const t = frostText.fish;
/** 쑥 들어간 채 기다려 주는 시간. 반사신경을 재지 않게 넉넉히 */
export const UNDER_MS = 2200;
const NIBBLE_MS = 420;
const FIGHT_MS = 850;
const CALM_MS = 1500;
const ELDER = 'elder';

/** 다음에 올 물고기. 못 본 것이 더 자주 오고, 할아범은 나머지를 다 본 뒤에 온다 */
export function nextFish(rng: Rng, seen: Readonly<Record<string, number>>): FrostFish {
  const others = FROST.fish.filter((f) => f.id !== ELDER);
  const fresh = others.filter((f) => !seen[f.id]);
  const elder = FROST.fish.find((f) => f.id === ELDER)!;
  if (!fresh.length && rng.next() < (seen[ELDER] ? 0.2 : 0.6)) return elder;
  const pool = fresh.length && rng.next() < 0.65 ? fresh : others;
  return pool[rng.int(0, pool.length - 1)]!;
}

type Phase = 'wait' | 'nibble' | 'under' | 'pull';

export function createFishing(
  rng: Rng,
  seen: () => Readonly<Record<string, number>>,
  touch: boolean,
  caught: (id: string, cm: number) => void,
  done: () => void,
): Board {
  let fish = nextFish(rng, seen());
  let cm = 0;
  let phase: Phase = 'wait';
  /** 이 대목이 시작된 때와 그 길이 */
  let from = -1;
  let long = 0;
  let nibbles = 0;
  /** 떠는 중인지, 다음 떨림을 기다리는지 */
  let shaking = false;
  let line = 0;
  let note = { say: '', until: 0 };
  let tugAt = -9999;
  let panel: Panel | null = null;
  let landed = -9999;
  /** inspect가 볼 마지막 때 */
  let tick = 0;

  const go = (next: Phase, ms: number, now: number) => {
    phase = next;
    from = now;
    long = ms;
  };
  function cast(now: number): void {
    fish = nextFish(rng, seen());
    cm = rng.int(...fish.size);
    nibbles = 0;
    shaking = false;
    go('wait', rng.int(1200, 2400), now);
  }
  const fights = (now: number) => phase === 'pull' && (now - from) % (CALM_MS + FIGHT_MS) > CALM_MS;
  const tell = (s: string, now: number) => (note = { say: s, until: now + 1500 });

  function land(now: number): void {
    const best = cm > (seen()[fish.id] ?? 0);
    const had = !!seen()[fish.id];
    caught(fish.id, cm);
    landed = now;
    cue('splash');
    cue(had ? 'good' : 'great');
    panel = new Panel(
      {
        who: fish.name,
        say: t.cm(cm, fish.word) + (best && had ? ` ${t.best}` : ''),
        choices: [
          {
            label: t.again,
            do: () => {
              panel = null;
              cue('splash');
              cast(now);
              from = -1;
            },
          },
          { label: t.stop, do: done },
        ],
      },
      done,
      now + 500,
    );
  }

  function press(now: number): void {
    if (phase === 'under') {
      cue('bite');
      line = fish.pulls;
      tugAt = now;
      return go('pull', 0, now);
    }
    if (phase === 'pull') {
      if (now - tugAt < 90) return;
      tugAt = now;
      if (fights(now)) {
        line = Math.min(fish.pulls, line + 1);
        cue('snap');
        return void tell(t.slip, now);
      }
      cue('reel');
      line -= 1;
      if (line <= 0) land(now);
      return;
    }
    if (phase === 'nibble' || (phase === 'wait' && now - from > 500)) {
      tell(t.early, now);
      cue('no');
      nibbles = 0;
      shaking = false;
      go('wait', 1500, now);
    }
  }

  return {
    update(_dt, pad, now) {
      tick = now;
      if (panel) return panel.update(pad, now);
      if (from < 0) {
        if (!cm) cast(now);
        from = now;
      }
      const hit = pad.pressed[0];
      if (hit && hitsQuit(hit)) return done();
      if (hit || pad.keyPressed.includes('attack')) press(now);
      if (panel || phase === 'pull' || now - from < long) return;
      if (phase === 'wait') {
        shaking = true;
        nibbles = 1;
        cue('nibble');
        return go('nibble', NIBBLE_MS, now);
      }
      if (phase === 'nibble') {
        if (shaking) {
          shaking = false;
          return go('nibble', rng.int(450, 1000), now);
        }
        if (nibbles < fish.nibbles) {
          shaking = true;
          nibbles += 1;
          cue('nibble');
          return go('nibble', NIBBLE_MS, now);
        }
        cue('bite');
        return go('under', UNDER_MS, now);
      }
      // 미끼만 먹고 갔다
      tell(t.gone, now);
      cast(now);
    },
    render(g, view, now) {
      draw(g, view, now);
      panel?.render(g, view);
    },
    inspect: () => ({
      board: 'fish',
      fish: fish.id,
      phase,
      line,
      fighting: phase === 'pull' && fights(tick),
      choices: panel?.inspect() ?? null,
    }),
  };

  function draw(g: Ctx, view: StageView, now: number): void {
    const { width: w, height: h } = view;
    const ice = h * 0.36;
    const cx = w / 2;
    drawNight(g, w, ice, now);
    drawAurora(g, w, ice, now, 0.55);
    // 물속
    const sea = g.createLinearGradient(0, ice, 0, h);
    sea.addColorStop(0, '#3f86a8');
    sea.addColorStop(0.5, '#1f4f7c');
    sea.addColorStop(1, '#0f2a52');
    g.fillStyle = sea;
    g.fillRect(0, ice, w, h - ice);
    const beam = g.createLinearGradient(0, ice, 0, h);
    beam.addColorStop(0, 'rgba(210,245,255,0.42)');
    beam.addColorStop(1, 'rgba(210,245,255,0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(cx - 34, ice);
    g.lineTo(cx + 34, ice);
    g.lineTo(cx + 120, h);
    g.lineTo(cx - 120, h);
    g.fill();
    for (let i = 0; i < 14; i++) {
      const y = h - ((now * (0.014 + speck(i) * 0.02) + speck(i, 2) * h) % (h - ice));
      g.strokeStyle = 'rgba(220,245,255,0.45)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(speck(i, 3) * w, y, 2 + speck(i, 4) * 3, 0, Math.PI * 2);
      g.stroke();
    }
    // 물풀과 바닥
    disc(g, w * 0.2, h + 30, w * 0.5, 62, '#0c2140');
    disc(g, w * 0.85, h + 34, w * 0.45, 58, '#0a1c38');

    // 물고기
    const under = h - ice;
    const len = Math.min(w * 0.6, 56 + (cm || 20) * 1.15);
    const deep = ice + under * 0.74;
    const near = ice + 92;
    const wag = fights(now) ? Math.sin(now / 45) * 9 : 0;
    const k = phase === 'pull' ? line / fish.pulls : 1;
    const mouth = { x: cx, y: near + 34 };
    let fx = cx + Math.sin(now / 1500) * w * 0.24 + 40;
    let fy = deep;
    let lean = 0;
    if (phase === 'nibble' || phase === 'under') {
      fx = mouth.x + len / 2 + (shaking ? 3 : 14) - (phase === 'under' ? 4 : 0);
      fy = mouth.y + (phase === 'under' ? 30 : 6);
    } else if (phase === 'pull') {
      const y = ice + 56 + (deep - ice - 56) * k;
      fx = cx + wag + Math.sin(now / 700) * 16 * k;
      fy = y + len * 0.42;
      lean = Math.PI / 2 + wag / 40;
    }
    if (!panel) {
      // 아직 물기 전에는 그림자만 보인다. 큰지 작은지는 알 수 있다
      const shade = phase === 'wait' || phase === 'nibble';
      g.save();
      g.translate(fx, fy);
      g.rotate(lean);
      if (shade) {
        g.globalAlpha = 0.5;
        const face = Math.cos(now / 1500) > 0 && phase === 'wait' ? -1 : 1;
        g.scale(face, 1);
        drawFish(g, { ...fish, id: 'smelt', color: '#0d2547' }, len, now);
      } else drawFish(g, fish, len, now);
      g.restore();
    }
    // 줄과 찌
    const dip =
      phase === 'under' ? 30 : shaking && phase === 'nibble' ? Math.sin(now / 38) * fish.shake : 0;
    const bob = { x: cx + (phase === 'pull' ? wag * 0.6 : 0), y: ice + 12 + dip };
    const rod = {
      x: cx - 4,
      y: ice - 74 + (phase === 'pull' ? 16 - (now - tugAt < 140 ? 12 : 0) : 0),
    };
    g.strokeStyle = fights(now) ? '#ff6a5a' : 'rgba(255,255,255,0.9)';
    g.lineWidth = fights(now) ? 2.6 : 1.5;
    if (!panel) {
      g.beginPath();
      g.moveTo(rod.x, rod.y);
      g.lineTo(bob.x, bob.y);
      if (phase === 'pull') g.lineTo(fx, fy - len * 0.5);
      else g.lineTo(mouth.x, mouth.y + (phase === 'under' ? 30 : 0));
      g.stroke();
    }

    // 얼음판(구멍을 뺀 두 쪽)
    for (const [a, b] of [
      [-10, cx - 34],
      [cx + 34, w + 10],
    ] as const) {
      g.fillStyle = '#eef7ff';
      g.fillRect(a, ice - 12, b - a, 16);
      g.fillStyle = 'rgba(178,218,240,0.95)';
      g.fillRect(a, ice + 4, b - a, 18);
      g.fillStyle = 'rgba(120,175,215,0.8)';
      g.fillRect(a, ice + 20, b - a, 4);
    }
    disc(g, w * 0.88, ice - 12, 60, 18, '#ffffff');
    // 나와 낚싯대
    const mx = cx - 92;
    g.save();
    g.translate(mx, ice - 38);
    g.scale(1.7, 1.7);
    drawFigure(g, HERO, { look: 0.8, blink: now % 4100 < 140 });
    g.restore();
    g.strokeStyle = '#7b4b2a';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(mx + 14, ice - 34);
    g.quadraticCurveTo(cx - 40, ice - 82, rod.x, rod.y);
    g.stroke();
    if (!panel) {
      disc(g, bob.x, bob.y, 7, 10, '#e2483c');
      disc(g, bob.x, bob.y + 4, 7, 6, '#ffffff');
    }
    if (shaking || phase === 'under') {
      const r = 12 + ((now / 14) % 26);
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(cx, ice + 8, r, r * 0.26, 0, 0, Math.PI * 2);
      g.stroke();
    }

    if (panel) {
      // 잡은 것을 크게 보여 준다
      const up = Math.min(1, (now - landed) / 420);
      const big = Math.min(w * 0.72, 150 + cm * 1.6);
      const y = Math.min(ice + 70, h - 210 - big * 0.26) - (1 - up) * 90;
      const glow = g.createRadialGradient(cx, y, 10, cx, y, big * 0.8);
      glow.addColorStop(0, 'rgba(255,250,210,0.75)');
      glow.addColorStop(1, 'rgba(255,250,210,0)');
      g.fillStyle = glow;
      g.fillRect(cx - big, y - big, big * 2, big * 2);
      g.save();
      g.translate(cx, y);
      g.rotate(Math.sin(now / 330) * 0.06);
      drawFish(g, fish, big, now);
      g.restore();
      return;
    }
    drawQuit(g, frostText.quit);
    if (phase === 'under') {
      write(g, '!', cx + 46, ice - 40, 44 + Math.sin(now / 80) * 4, '#ffd34d');
      say(g, w, t.now, undefined, '#c9503a');
    } else if (phase === 'pull') {
      say(g, w, fights(now) ? t.hold : t.pull, undefined, fights(now) ? '#c9503a' : '#2f7d5a');
      // 남은 줄
      const bw = Math.min(260, w - 60);
      g.fillStyle = 'rgba(10,26,56,0.6)';
      g.beginPath();
      g.roundRect(cx - bw / 2, h - 40, bw, 14, 7);
      g.fill();
      g.fillStyle = '#7fe0a8';
      g.beginPath();
      g.roundRect(cx - bw / 2, h - 40, Math.max(14, bw * (1 - k)), 14, 7);
      g.fill();
    } else say(g, w, now < note.until ? note.say : touch ? t.how : t.howKey);
  }
}
