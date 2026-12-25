/**
 * 브라우저 연결부: 실제 localStorage·화면 숨김 이벤트·저장소 영구 보존 요청·파일 공유·클립보드.
 * 순수 로직은 storage.ts·autosave.ts·gameStore.ts에 있고, 여기는 브라우저 API만 다룬다.
 */
import { saveInShell } from '../pwa/shell';
import type { AutosaveEnv } from './autosave';
import type { KeyValueStore } from './storage';

export function browserStore(): KeyValueStore | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export const browserAutosaveEnv: AutosaveEnv = {
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
  onLeave(listener) {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') listener();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', listener);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', listener);
    };
  },
};

/** 저장소를 브라우저가 함부로 지우지 않게 요청한다(결과는 참고용) */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/** 클립보드 복사. 실패하면 false → 화면이 전체 선택된 텍스트 상자로 대신한다 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * 저장 파일 내보내기: 모바일은 공유 시트(Web Share API)로 파일 공유, 안 되면 다운로드.
 * @returns 'shared' | 'downloaded' | 'cancelled'
 */
export async function shareOrDownload(
  fileName: string,
  json: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const kept = await saveInShell(fileName, json);
  if (kept === 'saved') return 'downloaded';
  if (kept) return 'cancelled';
  const blob = new Blob([json], { type: 'application/json' });
  const file = new File([blob], fileName, { type: 'application/json' });
  const canShareFile =
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] }) &&
    matchMedia('(pointer: coarse)').matches;
  if (canShareFile) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // 공유 실패 → 다운로드로 대신한다
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

/** 선택한 파일의 내용을 읽는다 */
export function readFileText(file: Blob): Promise<string> {
  return file.text();
}
