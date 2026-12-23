// 숫자를 한국식 단위(만·억·조·경)로 표시한다. 가장 큰 단위와 바로 아래 단위까지만 보인다.
// 예) 1234 → "1,234", 12345 → "1만 2,345", 324500000 → "3억 2,450만", 100000005 → "1억"
const UNITS: ReadonlyArray<readonly [number, string]> = [
  [1e16, '경'],
  [1e12, '조'],
  [1e8, '억'],
  [1e4, '만'],
  [1, ''],
];

const groupFormatter = new Intl.NumberFormat('ko-KR');

export function formatKoreanNumber(value: number): string {
  if (!Number.isFinite(value)) return '?';
  const n = Math.trunc(value);
  if (n === 0) return '0';
  const sign = n < 0 ? '-' : '';
  let rest = Math.abs(n);

  const parts: Array<{ q: number; label: string }> = [];
  for (const [size, label] of UNITS) {
    const q = Math.floor(rest / size);
    rest -= q * size;
    parts.push({ q, label });
  }

  const top = parts.findIndex((p) => p.q > 0);
  const shown = parts
    .slice(top, top + 2)
    .filter((p) => p.q > 0)
    .map((p) => `${groupFormatter.format(p.q)}${p.label}`);
  return sign + shown.join(' ');
}

/** 받침에 맞춘 조사: withJosa('달바다 참돔', '을', '를') → '달바다 참돔을' */
export function withJosa(word: string, after: string, open: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code < 11172 && code % 28 > 0 ? after : open);
}

/** 돈 표시: 12345 → "1만 2,345냥" */
export function formatMoney(value: number): string {
  return `${formatKoreanNumber(value)}냥`;
}
