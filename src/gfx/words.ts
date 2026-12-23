/** 캔버스 글자: 너비에 맞을 때까지 글자를 줄인다. 맞춘 뒤의 글자 너비를 돌려준다 */
export function fitFont(
  g: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  px: number,
  min = 11,
): number {
  for (let size = px; ; size--) {
    g.font = `bold ${size}px system-ui, sans-serif`;
    const { width } = g.measureText(text);
    if (width <= maxWidth || size <= min) return width;
  }
}
