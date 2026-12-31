/** 동료 그림: 그림 문자 하나를 폴짝거리게. 마을·탐험·싸움이 함께 쓴다 */
import type { Pup } from '../core/duelMate';
import type { PetRibbon } from '../core/pets';
import { shadow, type Ctx } from './figure';

export interface PetPose {
  /** 바라보는 쪽(오른쪽이면 양수) */
  face?: number;
  /** 걷는 중이면 폴짝인다 */
  moving?: boolean;
  size?: number;
  /** 땅에서 뜬 높이(까치) */
  lift?: number;
  /** 별식으로 자란 방향: 목도리 색, 몸집, 빛나는 정도(M8-02c) */
  ribbon?: PetRibbon | null;
  /** 레어부터 몸을 감싸는 속성 빛(M8-08e) */
  glow?: string | null;
  /** 자란 횟수와 등급의 차례(M9-04) */
  form?: number;
  rank?: number;
  /** 숨은 빛깔(M9-04 ③) */
  coat?: string | null;
  /** 강아지의 네 모습(M9-75) */
  pup?: Pup;
  /** 걸어 다니는 자리: 끝까지 자란 용과 토끼를 제 몸으로. 단추나 작은 칸에서는 켜지 않는다 */
  whole?: boolean;
}

/** 직접 그린 그림은 처음 필요할 때 받는다. 그때까지는 그림 문자로 */
let art: typeof import('./petArt') | null = null;
let asked = false;
const askArt = () => {
  if (asked) return;
  asked = true;
  import('./petArt').then(
    (m) => (art = m),
    () => (asked = false),
  );
};

let pups: typeof import('./pupArt') | null = null;
let askedPups = false;
const askPups = () => {
  if (askedPups) return;
  askedPups = true;
  import('./pupArt').then(
    (m) => (pups = m),
    () => (askedPups = false),
  );
};

/** 끝까지 자란 용과 달 토끼는 그림 문자가 아니라 제 몸으로 그린다(M9-80b) */
export const isGrand = (emoji: string, form = 0): boolean =>
  (emoji === '🐲' && form >= 3) || (emoji === '🐇' && form >= 4);
type GrandArt = [
  typeof import('../minigames/pack/breathArt'),
  typeof import('../minigames/pack/ultArt'),
];
let grand: GrandArt | null = null;
let askedGrand = false;
const askGrand = () => {
  if (askedGrand) return;
  askedGrand = true;
  Promise.all([import('../minigames/pack/breathArt'), import('../minigames/pack/ultArt')]).then(
    (m) => (grand = m),
    () => (askedGrand = false),
  );
};

export function drawPet(
  g: Ctx,
  emoji: string,
  x: number,
  y: number,
  now: number,
  {
    face = -1,
    moving = false,
    size: base = 22,
    lift = 0,
    ribbon = null,
    glow = null,
    form = 0,
    rank = 0,
    coat = null,
    pup,
    whole = false,
  }: PetPose = {},
): void {
  // 자랄수록 조금 커진다. 앞을 가리지 않게 다 자라도 4분의 1만
  const size = base * (ribbon?.size ?? 1) * (1 + form * 0.08);
  const scale = size / 22;
  // 어린 강아지에게 입힌 숨은 빛깔은 그림 문자에 물들인 것이라 그대로 둔다
  const dog = pup && !(coat && pup === 'pup') ? pup : null;
  if (dog) {
    askPups();
    if (pups) {
      if (coat) {
        g.fillStyle = `${coat}55`;
        g.beginPath();
        g.ellipse(x, y - lift, size * 0.95, size * 0.8, 0, 0, Math.PI * 2);
        g.fill();
      }
      const k = (pups.BUILD[dog].k * size) / 22;
      pups.drawPup(g, dog, x, y + base * 0.42 - lift, now, { face, moving, k });
      return;
    }
  }
  if (whole && isGrand(emoji, form)) {
    askGrand();
    if (grand) {
      const [{ drawSkyDragon }, { drawMoonRabbit }] = grand;
      if (coat) {
        g.fillStyle = `${coat}55`;
        g.beginPath();
        g.ellipse(x, y - size * 0.4 - lift, size * 1.2, size, 0, 0, Math.PI * 2);
        g.fill();
      }
      const at = [x, y + base * 0.42, now] as const;
      const pose = { face, moving, lift, k: size / 30 };
      if (emoji === '🐲') drawSkyDragon(g, ...at, { ...pose, top: form >= 4 });
      else drawMoonRabbit(g, ...at, pose);
      return;
    }
  }
  if (rank >= 3 || coat || emoji === '🐿️') askArt();
  const hop = moving
    ? Math.abs(Math.sin(now / 85)) * 5
    : Math.max(0, Math.sin(now / 520 + x)) * 1.5;
  shadow(g, x, y + size * 0.42, size * 0.42);
  if (glow) {
    const r = size * (0.95 + Math.sin(now / 480) * 0.06);
    const light = g.createRadialGradient(x, y - hop - lift, size * 0.2, x, y - hop - lift, r);
    light.addColorStop(0, `${glow}cc`);
    light.addColorStop(0.55, `${glow}66`);
    light.addColorStop(1, `${glow}00`);
    g.fillStyle = light;
    g.beginPath();
    g.arc(x, y - hop - lift, r, 0, Math.PI * 2);
    g.fill();
  }
  // 전설부터는 달릴 때 빛이 꼬리를 끈다
  if (rank >= 3 && moving && glow)
    for (let i = 1; i <= 4; i++) {
      g.fillStyle = `${glow}${['66', '4a', '30', '18'][i - 1]}`;
      g.beginPath();
      const back = (face > 0 ? -1 : 1) * i * (7 + form * 2) * scale;
      g.ellipse(
        x + back,
        y - hop * (1 - i / 5) - lift,
        size * (0.4 - i * 0.06),
        size * (0.26 - i * 0.04),
        0,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
  g.save();
  g.translate(x, y - hop - lift);
  // 그림 문자는 대개 왼쪽을 본다
  g.scale(face > 0 ? -1 : 1, moving ? 1 : 1 + Math.sin(now / 420 + x) * 0.03);
  g.font = `${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  const own = art?.ART[emoji];
  const scaled = (draw: () => void) => {
    g.save();
    g.scale(scale, scale);
    draw();
    g.restore();
  };
  const grown = form > 0 && art;
  if (grown) scaled(() => grown.drawBehind(g, emoji, form, now, glow ?? '#ffd43b'));
  if (coat && art) art.drawCoat(g, emoji, coat, size, now);
  else if (own) scaled(() => own(g, now));
  else g.fillText(emoji, 0, 0);
  if (grown) scaled(() => grown.drawGrown(g, emoji, form, now, glow ?? '#ffd43b'));
  if (ribbon) {
    // 목도리
    g.strokeStyle = ribbon.color;
    g.lineWidth = size * 0.16;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, size * 0.08, size * 0.4, 0.5, Math.PI - 0.5);
    g.stroke();
    g.beginPath();
    g.moveTo(size * 0.2, size * 0.4);
    g.lineTo(size * 0.32, size * 0.62);
    g.stroke();
    if (ribbon.rank > 1 && Math.sin(now / 300) > -0.3) {
      g.font = `${size * 0.4}px system-ui, sans-serif`;
      g.fillText('✨', size * 0.42, -size * 0.42);
    }
  }
  g.restore();
}

/** 친해진 만큼 채워진 하트 줄 */
export function drawHearts(g: Ctx, x: number, y: number, full: number, total: number): void {
  g.font = '15px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < total; i++) {
    g.fillStyle = '#000';
    g.fillText(i < full ? '❤️' : '🤍', x + (i - (total - 1) / 2) * 18, y);
  }
}
