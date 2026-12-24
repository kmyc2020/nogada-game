/**
 * 화면 스틱: 마을과 전투가 함께 쓴다. 바탕은 늘 제자리(`home`)에 있고 손가락을 따라다니지 않는다.
 * 바탕을 누르면 바탕의 한가운데가 중심이다. 다른 곳을 끌면 누른 곳이 중심이 되지만 그림은 바탕에서만 움직인다.
 */
import type { Ctx } from './figure';

export const STICK_R = 52;
/** 이만큼 끌면 끝까지 민 것으로 본다 */
const FULL = 26;
const DEAD = 7;

export class Stick {
  private c: { cx: number; cy: number; x: number; y: number; fixed: boolean } | null = null;

  get active(): boolean {
    return this.c !== null;
  }

  press(x: number, y: number, home?: { x: number; y: number }): void {
    this.c = { cx: home?.x ?? x, cy: home?.y ?? y, x, y, fixed: !!home };
    this.follow();
  }

  move(x: number, y: number): void {
    if (!this.c) return;
    this.c.x = x;
    this.c.y = y;
    this.follow();
  }

  release(): void {
    this.c = null;
  }

  /** 바탕 밖에서 끌 때만: 중심이 보이지 않으니 조금만 되돌려도 꺾이게 따라간다 */
  private follow(): void {
    const s = this.c!;
    if (s.fixed) return;
    const d = Math.hypot(s.x - s.cx, s.y - s.cy);
    if (d <= STICK_R) return;
    s.cx = s.x - ((s.x - s.cx) / d) * STICK_R;
    s.cy = s.y - ((s.y - s.cy) / d) * STICK_R;
  }

  /** 민 방향과 세기(길이 0~1) */
  vector(): { x: number; y: number } {
    if (!this.c) return { x: 0, y: 0 };
    const dx = this.c.x - this.c.cx;
    const dy = this.c.y - this.c.cy;
    const d = Math.hypot(dx, dy);
    if (d <= DEAD) return { x: 0, y: 0 };
    const k = Math.min(1, d / FULL) / d;
    return { x: dx * k, y: dy * k };
  }

  /** 바탕은 늘 `home`에. 쉬고 있으면 흐리게 */
  draw(g: Ctx, home: { x: number; y: number }): void {
    const { x: cx, y: cy } = home;
    const push = this.vector();
    const on = this.active;
    const disc = (x: number, y: number, r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    };
    disc(cx, cy, STICK_R, on ? 'rgba(40,30,15,0.34)' : 'rgba(40,30,15,0.24)');
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 2.5;
    g.stroke();
    if (!on) {
      // 네 방향 화살촉: 미는 것임을 알려 준다
      g.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 4; i++) {
        g.save();
        g.translate(cx, cy);
        g.rotate((i * Math.PI) / 2);
        g.beginPath();
        g.moveTo(45, 0);
        g.lineTo(37, -6);
        g.lineTo(37, 6);
        g.fill();
        g.restore();
      }
    }
    disc(
      cx + push.x * (STICK_R - 16),
      cy + push.y * (STICK_R - 16),
      24,
      on ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.75)',
    );
  }
}
