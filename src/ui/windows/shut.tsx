/**
 * 다시 짓는 고장(M9-60a~d). 재미가 없다는 판정을 받아 들어가는 길을 닫았다(사용자, 2026-12-25).
 * 저장과 받은 장식은 그대로 남는다. 맛보기(`?try=`)와 시험(`?lands`)에서만 열린다.
 */
export function landsShut(search = location.search): boolean {
  const q = new URLSearchParams(search);
  return !q.has('try') && !q.has('lands');
}

const NAMES = {
  sail: '⛵ 내 배로 가는 바다',
  palace: '🐢 바닷속 용궁',
  sand: '🐪 모래 고장',
  frost: '🏔️ 북쪽 얼음 고장',
} as const;

/** 가 본 사람에게만 보인다: 어디로 갔는지, 받은 것은 어떻게 됐는지 */
export function Shut({ land }: { land: keyof typeof NAMES }) {
  return (
    <p class="notice muted" data-testid={`shut-${land}`}>
      <strong>{NAMES[land]}</strong>
      <br />더 재미있게 다시 짓고 있어요. 받은 장식과 기록은 그대로 있어요.
    </p>
  );
}
