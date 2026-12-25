/**
 * 내려받은 앱(app/의 APK·PC 프로그램)으로 열렸는지와, 그때 달라지는 것.
 * 주소는 앱이 정한 것이다(app/README.md). 저장은 이 주소에 딸려 있다.
 */
interface AndroidBridge {
  saveFile(name: string, text: string): void;
}

export const isShell = (at: { protocol: string; hostname: string } = location): boolean =>
  at.protocol === 'tauri:' ||
  at.hostname === 'tauri.localhost' ||
  at.hostname === 'appassets.androidplatform.net';

/** 늘 가장 새 판이 있는 곳 */
export const RELEASES = 'https://github.com/kmyc2020/nogada-game/releases/latest';

/** 안드로이드 앱에서 파일로 저장한다. 앱이 아니면 null */
export function saveInShell(
  name: string,
  text: string,
): Promise<'saved' | 'cancelled' | 'failed'> | null {
  const bridge = (window as { NogadaApp?: AndroidBridge }).NogadaApp;
  if (!bridge) return null;
  return new Promise((done) => {
    window.addEventListener('nogada-saved', (e) => done((e as CustomEvent).detail), { once: true });
    bridge.saveFile(name, text);
  });
}
