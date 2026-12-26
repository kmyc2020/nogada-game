/** 강아지 네 모습의 길이 설계 그림(puppy.svg)과 글자까지 같은가 */
import svg from '../../docs/design/img/puppy.svg?raw';
import { describe, expect, it } from 'vitest';
import { PIECES, PUPS } from './pupArt';

describe('강아지 네 모습', () => {
  it.each(PUPS)('%s의 조각이 설계 그림과 같다', (form) => {
    const group = new RegExp(`<g id="${form}"[^>]*>([\\s\\S]*?)</g>`).exec(svg)![1]!;
    const pieces = PIECES[form];
    // 다리 둘이 한 길에 든 것은 나눠 그리므로 이어 붙여 견준다
    const drawn = pieces.flatMap((p) => (p.d ? [p.d] : [])).join(' ');
    expect(drawn).toBe([...group.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(' '));
    expect(pieces.filter((p) => p.oval)).toHaveLength(
      [...group.matchAll(/<(circle|ellipse)/g)].length,
    );
    expect(pieces.every((p) => p.fill || p.stroke)).toBe(true);
  });
});
