/**
 * 달리기: 마을과 필드가 함께 쓴다.
 * 글쇠(Shift)는 누르고 있는 동안 달리고, 짧게 눌렀다 떼면 구른다. 화면 단추는 한 번 눌러 켜고 다시 눌러 끈다.
 */
export const gait = { on: false };

/** 이보다 짧게 누르면 달리기가 아니라 구르기(ms) */
const TAP_MS = 220;

/** 달리기 글쇠 하나. 시각은 부르는 쪽의 것을 쓴다 */
export class RunKey {
  private since: number | null = null;

  /** 지금 상태를 알린다. 짧게 눌렀다 뗀 때만 참 */
  set(down: boolean, now: number): boolean {
    if (down) {
      this.since ??= now;
      return false;
    }
    const tapped = this.since !== null && now - this.since < TAP_MS;
    this.since = null;
    return tapped;
  }

  /** 누르고 있거나 단추로 켜 두었나 */
  get running(): boolean {
    return gait.on || this.since !== null;
  }

  drop(): void {
    this.since = null;
  }
}
