import { useEffect, useRef } from 'preact/hooks';
import type { Look, Place } from '../../data';
import { isCalm } from '../../gfx/comfort';
import { drawPet } from '../../gfx/pet';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { emoji, noise, shade } from '../../world/art';

const H = 132;

/** 장소 창 위쪽 그림: 가게 안(또는 들판·바다)과 주인, 손님으로 온 나 */
export function Banner(p: {
  place: Place;
  night: boolean;
  pets?: string;
  /** 선반에 올려 둔 귀한 것(M8-07e 전시대). 없으면 늘 있던 살림 */
  shown?: string;
}) {
  const { place, night, pets = '', shown = '' } = p;
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    let raf = 0;
    let last = -1e9;
    const calm = isCalm();
    const paint = (t: number) => {
      if (!calm) raf = requestAnimationFrame(paint);
      // 아주 천천히 움직이는 그림이라 초당 20번이면 충분하다
      if (t - last < 50) return;
      last = t;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
      const s = (h / H) * dpr;
      g.setTransform(s, 0, 0, s, 0, 0);
      drawScene(
        g,
        place,
        (w / h) * H,
        calm ? 0 : t,
        night,
        pets ? pets.split(' ') : [],
        shown ? shown.split(' ') : [],
      );
    };
    raf = requestAnimationFrame(paint);
    const observer = new ResizeObserver(() => {
      last = -1e9;
      if (calm) paint(1e9);
    });
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [place, night, pets, shown]);
  return <canvas ref={ref} class="banner__canvas" aria-hidden="true" />;
}

function drawScene(
  g: Ctx,
  place: Place,
  w: number,
  now: number,
  night: boolean,
  pets: string[],
  shown: string[],
) {
  const { back, wall } = place.scene;
  const shelf = shown.length > 0 ? shown : place.scene.shelf;
  const floor = 100;
  g.fillStyle = wall;
  g.fillRect(0, 0, w, H);
  const keeperX = w - 88;
  switch (back) {
    case 'room':
    case 'home': {
      // 벽 널과 선반
      g.fillStyle = shade(wall, -14);
      for (let x = 0; x < w; x += 34) g.fillRect(x, 0, 2, floor);
      g.fillStyle = '#a9794a';
      g.fillRect(0, floor, w, H - floor);
      g.fillStyle = '#956a40';
      for (let x = -20; x < w; x += 52) g.fillRect(x + 10, floor, 2, H - floor);
      g.fillRect(0, floor, w, 3);
      if (back === 'home') {
        // 창밖과 이부자리
        g.fillStyle = '#7a5a3a';
        g.fillRect(20, 40, 46, 40);
        g.fillStyle = night ? '#2a3566' : '#a9d6ee';
        g.fillRect(24, 44, 38, 32);
        emoji(g, night ? '🌙' : '⛅', 43, 60, 18);
        g.fillStyle = '#7a5a3a';
        g.fillRect(42, 44, 2, 32);
        g.fillStyle = '#d9687a';
        g.beginPath();
        g.roundRect(w * 0.42, floor + 3, 96, 19, 8);
        g.fill();
        g.fillStyle = '#fff6e6';
        g.beginPath();
        g.roundRect(w * 0.42 + 4, floor - 4, 28, 15, 7);
        g.fill();
      }
      const sx = back === 'home' ? w * 0.44 : 18;
      const sw = Math.min(w - sx - 110, 190);
      if (sw > 40) {
        g.fillStyle = '#8d6b45';
        g.fillRect(sx, 74, sw, 6);
        shelf.forEach((e, i) =>
          emoji(g, e, sx + 18 + i * ((sw - 30) / Math.max(1, shelf.length - 1 || 1)), 62, 22),
        );
      }
      break;
    }
    case 'market': {
      g.fillStyle = '#dcc393';
      g.fillRect(0, floor - 8, w, H);
      for (let i = 0; i < 9; i++) {
        const x = (i * w) / 8;
        g.fillStyle = i % 2 ? '#fff6e3' : (place.art.color ?? '#c94f4f');
        g.fillRect(x, 0, w / 8 + 1, 14);
        g.beginPath();
        g.arc(x + w / 16, 14, w / 16, 0, Math.PI);
        g.fill();
      }
      g.fillStyle = '#b58352';
      g.fillRect(12, 84, w * 0.5, 26);
      g.fillStyle = '#d6a873';
      g.fillRect(8, 79, w * 0.5 + 8, 7);
      shelf.forEach((e, i) => {
        emoji(g, e, 32 + i * 46, 70, 24);
        emoji(g, e, 50 + i * 46, 74, 17);
      });
      break;
    }
    case 'cave': {
      g.fillStyle = shade(wall, 22);
      for (let i = 0; i < 16; i++) {
        g.beginPath();
        g.arc(noise(i, 1) * w, noise(2, i) * floor, 10 + noise(i, 4) * 18, 0, 7);
        g.fill();
      }
      g.fillStyle = shade(wall, -26);
      g.fillRect(0, floor, w, H);
      const sparkle = ['#ffd43b', '#74c0fc', '#e8e8f0', '#ff8787'];
      for (let i = 0; i < 14; i++) {
        g.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(now / 700 + i * 2));
        g.fillStyle = sparkle[i % 4]!;
        g.beginPath();
        const x = noise(i, 9) * w;
        const y = noise(9, i) * (floor - 14) + 6;
        g.moveTo(x, y - 5);
        g.lineTo(x + 4, y);
        g.lineTo(x, y + 5);
        g.lineTo(x - 4, y);
        g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#9a7146';
      g.fillRect(w * 0.2, 0, 9, floor + 4);
      g.fillRect(w * 0.72, 0, 9, floor + 4);
      g.fillRect(w * 0.2 - 14, 8, w * 0.52 + 37, 9);
      emoji(g, '🏮', w * 0.2 + 22, 34 + Math.sin(now / 600) * 2, 22);
      break;
    }
    case 'sea': {
      const sky = night ? '#34406f' : wall;
      g.fillStyle = sky;
      g.fillRect(0, 0, w, 60);
      emoji(g, night ? '🌙' : '⛅', w * 0.8, 22, 20);
      g.fillStyle = '#4c9bbf';
      g.fillRect(0, 56, w, 60);
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const x = noise(i, 3) * w + Math.sin(now / 900 + i) * 6;
        const y = 64 + noise(3, i) * 34;
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 6, y - 4, x + 12, y);
      }
      g.stroke();
      const jump = (now / 1000) % 5;
      if (jump < 0.9)
        emoji(g, '🐟', w * 0.42 + jump * 34, 78 - Math.sin((jump / 0.9) * Math.PI) * 26, 18);
      g.fillStyle = '#b98d58';
      g.fillRect(0, floor + 4, w, H);
      g.fillStyle = '#96703f';
      for (let x = 0; x < w; x += 30) g.fillRect(x, floor + 4, 2, H);
      break;
    }
    case 'sky': {
      const puff = (x: number, y: number, r: number) => {
        g.beginPath();
        g.ellipse(x, y, r * 1.6, r, 0, 0, 7);
        g.fill();
      };
      g.fillStyle = night ? '#3b4678' : '#a9d8f5';
      g.fillRect(0, 0, w, H);
      g.fillStyle = 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 5; i++)
        puff(((i * 97 + now / 90) % (w + 90)) - 40, 22 + noise(i, 3) * 40, 9);
      g.fillStyle = night ? '#c3cdea' : '#ffffff';
      for (let x = 0; x < w + 30; x += 30) puff(x, 90 + noise(x, 5) * 8, 17);
      g.fillRect(0, 92, w, H);
      shelf.forEach((e, i) => emoji(g, e, 34 + i * 42, floor - 4, 24));
      break;
    }
    case 'field':
    case 'road': {
      g.fillStyle = night ? '#3b4678' : wall;
      g.fillRect(0, 0, w, 74);
      g.fillStyle = '#6c9a56';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc((i * w) / 5, 80, 44 + noise(i, 2) * 22, Math.PI, 0);
        g.fill();
      }
      g.fillStyle = back === 'field' ? '#93703f' : '#93c270';
      g.fillRect(0, 76, w, H);
      if (back === 'field') {
        g.fillStyle = '#7d5733';
        for (let y = 84; y < H; y += 12) g.fillRect(0, y, w, 5);
        for (let i = 0; i < 9; i++)
          emoji(g, i % 3 ? '🌿' : '🌱', 18 + i * 32, 92 + (i % 2) * 14, 14);
      } else {
        g.fillStyle = '#dcc393';
        g.fillRect(0, floor, w, H);
        shelf.forEach((e, i) => emoji(g, e, 34 + i * 42, floor - 8, 26));
      }
      break;
    }
  }
  const person = (x: number, y: number, k: number, look: Look, face: number) => {
    const bob = Math.sin(now / 520 + x) * 0.8;
    shadow(g, x, y + 14 * k, 12 * k);
    g.save();
    g.translate(x, y + bob);
    g.scale(k, k);
    drawFigure(g, look, { look: face, blink: Math.sin(now / 640 + x) > 0.985 });
    g.restore();
  };
  if (place.keeper) {
    if (back === 'room') {
      person(keeperX, 78, 2.2, place.keeper.look, -0.7);
      // 계산대
      g.fillStyle = '#7a5a3a';
      g.fillRect(keeperX - 50, 97, 108, 40);
      g.fillStyle = '#c69a63';
      g.fillRect(keeperX - 54, 92, 116, 8);
    } else person(keeperX, 88, 2.1, place.keeper.look, -0.7);
    person(keeperX - 82, 98, 1.9, HERO, 0.8);
  } else person(keeperX, 88, 2.1, HERO, -0.6);
  pets.forEach((e, i) => {
    const room = keeperX - 70;
    const at = 30 + ((i + 0.5) * room) / pets.length;
    const speed = 900 + i * 170;
    drawPet(g, e, at + Math.sin(now / speed + i) * 14, 98 + (i % 2) * 12, now + i * 400, {
      face: Math.cos(now / speed + i),
      moving: Math.abs(Math.cos(now / speed + i)) > 0.4,
      size: 28,
    });
  });
}
