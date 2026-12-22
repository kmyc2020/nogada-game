import { useLayoutEffect } from 'preact/hooks';

/** Esc로 닫기. 그 위에 다른 창이나 판이 떠 있으면 그쪽에 맡긴다 */
export function useEscape(onClose: () => void) {
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('.dialog, .play')) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
