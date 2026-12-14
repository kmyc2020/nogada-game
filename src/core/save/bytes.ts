/** 저장 코드용 바이트 도구: base64url·CRC32. 브라우저 전역(btoa 등)에 기대지 않는 순수 구현 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const LOOKUP = new Map([...ALPHABET].map((c, i) => [c, i]));

/** 바이트 → base64url(패딩 없음) */
export function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += ALPHABET[b0 >> 2]!;
    out += ALPHABET[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)]!;
    if (b1 !== undefined) out += ALPHABET[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)]!;
    if (b2 !== undefined) out += ALPHABET[b2 & 63]!;
  }
  return out;
}

/** base64url → 바이트. 잘못된 글자나 길이면 null */
export function fromBase64Url(text: string): Uint8Array | null {
  if (text.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const c = [0, 1, 2, 3].map((k) => (i + k < text.length ? LOOKUP.get(text[i + k]!) : 0));
    if (c.some((v) => v === undefined)) return null;
    const [c0, c1, c2, c3] = c as [number, number, number, number];
    out[o++] = (c0 << 2) | (c1 >> 4);
    if (i + 2 < text.length) out[o++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (i + 3 < text.length) out[o++] = ((c2 & 3) << 6) | c3;
  }
  return out.subarray(0, o);
}

let crcTable: Uint32Array | undefined;

/** CRC-32 (IEEE) → 16진수 8자리 */
export function crc32Hex(bytes: Uint8Array): string {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const b of bytes) crc = crcTable[(crc ^ b) & 0xff]! ^ (crc >>> 8);
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}
