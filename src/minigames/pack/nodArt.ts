/** 용이 달 토끼를 인정하는 장면(M9-80b): 고개를 내림 → 굳음 → 톡 → 발라당 → 벌떡 일어나 수염을 잡음 */
import type { Cue } from '../../audio/cue';
import type { Ctx } from '../../gfx/figure';
import { disc, textAt } from '../duel/draw';
import { drawSkyDragon } from './breathArt';
import { drawMoonRabbit } from './ultArt';

const AT = { bow: 700, near: 2100, nudge: 2900, flop: 3200, up: 4000, grab: 4400 } as const;
export const NOD: { ms: number; cues: { at: number; sound: Cue; tone: number }[] } = {
  ms: 7000,
  cues: [
    { at: AT.nudge, sound: 'tap', tone: 0 },
    { at: AT.up, sound: 'bubble', tone: 0 },
    { at: AT.grab, sound: 'good', tone: 0 },
  ],
};
const GROUND = 430;
const DRAGON_K = 2.3;
const RABBIT_K = 1.9;
const DRAGON_X = 106;
const RABBIT_X = 238;

const unit = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  const k = unit(v);
  return k * k * (3 - 2 * k);
};

/** wide·tall: 360×640 바깥으로 더 보이는 폭(양옆)과 높이(위아래) */
function drawMeadow(g: Ctx, t: number, wide: number, tall: number): void {
  const [left, right] = [-wide, 360 + wide];
  const sky = g.createLinearGradient(0, 0, 0, 400);
  sky.addColorStop(0, '#1b2a5c');
  sky.addColorStop(0.7, '#5f6fb0');
  sky.addColorStop(1, '#f7c59f');
  g.fillStyle = sky;
  g.fillRect(left, -tall, right - left, 640 + tall * 2);
  disc(g, 286, 116, 58, 'rgba(255,244,214,0.16)');
  disc(g, 286, 116, 38, '#fff4d6');
  for (const [dx, dy, r] of [
    [-12, -8, 7],
    [10, 9, 9],
    [14, -14, 4],
  ] as const)
    disc(g, 286 + dx, 116 + dy, r, 'rgba(214,190,140,0.5)');
  for (let i = 0; i < 26 + wide / 12; i++) {
    g.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(t / 700 + i * 1.7));
    disc(
      g,
      left + ((i * 97 + 1.3 * i * (wide > 0 ? 1 : 0)) % (right - left)),
      20 + ((i * 53) % 230),
      i % 4 ? 1.1 : 1.9,
      '#ffffff',
    );
  }
  g.globalAlpha = 1;
  for (const [y, h, color] of [
    [368, 34, '#49679a'],
    [386, 22, '#3f7f74'],
  ] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(left, 640);
    for (let x = left; x <= right + 12; x += 12)
      g.lineTo(x, y - Math.abs(Math.sin(x / 57 + y)) * h);
    g.lineTo(right + 12, 640);
    g.fill();
  }
  g.fillStyle = '#4f9d69';
  g.fillRect(left, 392, right - left, 248 + tall);
  g.fillStyle = '#5fb27a';
  g.beginPath();
  g.ellipse(180, 440, 210, 40, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#3b8458';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 46 + wide / 7; i++) {
    const x = left + ((i * 83) % (right - left));
    const y = 404 + ((i * 47) % 220);
    const lean = Math.sin(t / 600 + x) * 2;
    g.moveTo(x, y);
    g.lineTo(x - 3 + lean, y - 8);
    g.moveTo(x + 3, y);
    g.lineTo(x + 5 + lean, y - 7);
  }
  g.stroke();
}

export function drawNod(
  g: Ctx,
  t: number,
  calm: boolean,
  line: string,
  skip: string,
  held: number,
  { width, height } = { width: 360, height: 640 },
): void {
  const zoom = Math.min(width / 360, height / 640);
  const [wide, tall] = [(width / zoom - 360) / 2, (height / zoom - 640) / 2];
  g.save();
  g.scale(zoom, zoom);
  g.translate(wide, tall);
  g.save();
  const jolt = calm ? 0 : 2 * unit(1 - (t - AT.nudge) / 260) * (t >= AT.nudge ? 1 : 0);
  g.translate(Math.sin(t) * jolt, Math.cos(t * 1.3) * jolt);
  drawMeadow(g, t, wide, tall);

  const bow = ease((t - AT.bow) / (AT.near - AT.bow));
  const push = Math.sin(unit((t - AT.nudge + 130) / 360) * Math.PI);
  const grabbed = t >= AT.grab;
  // 붙잡힌 뒤로는 토끼가 신나서 수염을 흔든다
  const tug = grabbed && !calm ? Math.sin((t - AT.grab) / 130) : 0;
  const dragonX = DRAGON_X + push * 15;
  const fell = ease((t - AT.nudge) / (AT.flop - AT.nudge));
  const rose = unit((t - AT.up) / (AT.grab - AT.up));
  const rabbitX = RABBIT_X + fell * 18 - ease(rose) * 28;
  const hop = Math.sin(rose * Math.PI) * 46 + (grabbed ? Math.abs(tug) * 5 : 0);
  // 앞발의 자리
  const paw = { x: rabbitX - 19, y: GROUND + 8 - hop - 27 };
  drawSkyDragon(g, dragonX, GROUND, t, {
    k: DRAGON_K,
    bow,
    tilt: bow * 0.2 + tug * 0.03,
    glow: 0.25 + 0.15 * bow,
    shut: grabbed ? unit((t - AT.grab) / 200) : 0,
    whisker: grabbed
      ? {
          x: (paw.x - dragonX) / DRAGON_K,
          y: (paw.y - GROUND) / DRAGON_K + (4 + Math.sin(t / 380) * 2),
        }
      : null,
  });

  const stiff = t > AT.bow + 500 && t < AT.nudge;
  g.save();
  // 발라당: 뒤로 넘어가 배를 보인다
  const lying = fell * (1 - ease(rose * 1.6));
  g.translate(rabbitX, GROUND + 8 - lying * 12 - hop);
  g.rotate(lying * 1.75);
  if (stiff && !calm) g.translate(Math.sin(t * 0.09) * 0.9, 0);
  drawMoonRabbit(g, 0, 0, stiff || lying > 0.5 ? 0 : t, {
    face: -1,
    k: RABBIT_K,
    bare: true,
    empty: true,
  });
  g.restore();
  if (stiff) {
    // 식은땀
    const k = ((t - AT.bow) / 700) % 1;
    g.fillStyle = '#a5d8ff';
    for (const [dx, d] of [
      [30, 0],
      [38, 0.4],
    ] as const) {
      const at = (k + d) % 1;
      g.globalAlpha = 1 - at;
      g.beginPath();
      g.ellipse(rabbitX + dx, GROUND - 62 + at * 16, 2.6, 4.4, 0.3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  const dust = (t - AT.flop + 60) / 500;
  if (dust > 0 && dust < 1) {
    g.globalAlpha = 0.7 * (1 - dust);
    for (let i = 0; i < 7; i++)
      disc(
        g,
        rabbitX - 30 + i * 11,
        GROUND + 6 - dust * (6 + (i % 3) * 7),
        5 + dust * 6,
        '#d8f5e0',
      );
    g.globalAlpha = 1;
  }
  g.restore();

  const said = unit((t - AT.grab - 200) / 250);
  if (said > 0) {
    g.globalAlpha = said * unit((NOD.ms - t) / 250);
    textAt(g, line, 180, 506, 18, '#ffffff', false);
    g.globalAlpha = 1;
  }
  g.globalAlpha = 0.75;
  textAt(g, skip, 180, 612, 12, '#ffffff', false);
  if (held > 0) {
    g.fillStyle = '#ffffff';
    g.fillRect(140, 624, 80 * Math.min(1, held), 3);
  }
  g.globalAlpha = 1;
  g.restore();
}
