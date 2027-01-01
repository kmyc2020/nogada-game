import { expect, test } from 'vitest';
import { HOW_IDS, howOf } from './howText';

test('설명은 한 장에 네 줄까지, 여섯 장까지고 고르는 표시가 남지 않는다', () => {
  for (const id of HOW_IDS)
    for (const [key, text] of Object.entries(howOf(id))) {
      expect(text, `${id} ${key}`).not.toMatch(/[{}|]/);
      const pages = text.split('\n\n');
      expect(pages.length, `${id} ${key}`).toBeLessThanOrEqual(6);
      for (const page of pages) {
        expect(page.split('\n').length, page).toBeLessThanOrEqual(4);
        expect(page.length, page).toBeLessThanOrEqual(150);
      }
    }
});
