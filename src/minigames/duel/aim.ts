/** 마우스로 겨누기(M9-96b): 화면의 마우스를 싸움터의 좌표로 바꾸고, 칠 쪽을 부채꼴로 보인다 */

export interface AimAt {
  x: number;
  y: number;
}
/** a·b·c·d·e·f 여섯 숫자의 변환(캔버스의 `getTransform`) */
export type Sight = Pick<DOMMatrix, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>;

/** 화면(판의 논리 좌표)의 점이 싸움터의 어디인가. screen과 field는 저마다 그릴 때의 변환 */
export function toField(p: AimAt, screen: Sight, field: Sight): AimAt {
  const x = screen.a * p.x + screen.c * p.y + screen.e - field.e;
  const y = screen.b * p.x + screen.d * p.y + screen.f - field.f;
  const det = field.a * field.d - field.b * field.c;
  if (!det) return p;
  return { x: (field.d * x - field.c * y) / det, y: (field.a * y - field.b * x) / det };
}

/** 칠 쪽과 닿는 거리. arc는 도, 활처럼 좁은 것은 줄로 보인다 */
export function drawAim(
  g: CanvasRenderingContext2D,
  at: AimAt,
  dir: number,
  reach: number,
  arc: number,
): void {
  g.save();
  g.translate(at.x, at.y);
  g.rotate(dir);
  if (arc > 0) {
    const half = (Math.min(arc, 170) * Math.PI) / 360;
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, reach, -half, half);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, reach, -half, half);
    g.stroke();
  } else {
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.lineWidth = 2;
    g.setLineDash([7, 7]);
    g.beginPath();
    g.moveTo(20, 0);
    g.lineTo(reach, 0);
    g.stroke();
    g.setLineDash([]);
  }
  // 끝의 화살촉: 어두운 풀에서도 밝은 눈밭에서도 보이게 테두리를 두른다
  g.beginPath();
  g.moveTo(reach + 14, 0);
  g.lineTo(reach + 3, -7);
  g.lineTo(reach + 3, 7);
  g.closePath();
  g.strokeStyle = 'rgba(40,30,16,0.75)';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = '#fff3bf';
  g.fill();
  g.restore();
}
