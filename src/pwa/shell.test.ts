import { describe, expect, it } from 'vitest';
import { isShell } from './shell';

const at = (url: string) => isShell(new URL(url));

describe('내려받은 앱인지', () => {
  it('앱이 여는 주소만 앱으로 본다', () => {
    expect(at('https://appassets.androidplatform.net/index.html')).toBe(true);
    expect(at('http://tauri.localhost/')).toBe(true);
    expect(at('tauri://localhost/')).toBe(true);
    expect(at('https://kmyc2020.github.io/nogada-game/')).toBe(false);
    expect(at('http://localhost:4173/')).toBe(false);
  });
});
