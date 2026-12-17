import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/**
 * 화면 위 창: 배경을 덮고, 열리면 첫 버튼(또는 autofocus)에 초점을 둔다. Esc로 닫는다.
 * 작은 화면에서는 전체를 덮고, 넓은 화면에서는 가운데 카드로 보인다.
 */
export function Dialog(props: {
  label: string;
  testId: string;
  onClose(): void;
  children: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const onClose = useRef(props.onClose);
  onClose.current = props.onClose;
  // 그린 직후 바로 붙인다(useEffect는 다음 프레임까지 늦어 Esc를 놓칠 수 있다)
  useLayoutEffect(() => {
    const panel = ref.current;
    const target =
      panel?.querySelector<HTMLElement>('[data-autofocus]') ??
      panel?.querySelector<HTMLElement>('button');
    // 창 위쪽(제목)부터 보이게 초점을 옮겨도 스크롤하지 않는다
    target?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div class="dialog" role="dialog" aria-modal="true" aria-label={props.label}>
      <div class="dialog__panel stack" ref={ref} data-testid={props.testId}>
        {props.children}
      </div>
    </div>
  );
}
