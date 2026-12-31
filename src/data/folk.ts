/**
 * 마을 사람의 사건(M9-91·111, design/FOLK.md). 마을 그림이 첫 화면에서 보므로 작게 둔다(설명도 JSON이 아니라 여기에).
 * wall: 곶감 서리. fromDay일부터 hour시가 넘으면 at에서 부른다. most는 나눠 갖는 곶감 줄의 최대.
 * tree: 집 곁 감나무의 자리. 철이 바뀔 때마다 한 뼘씩 steps번 자란다.
 * stall: 넉살. fromDay일부터 좌판 들고 튀기를, rest일 뒤 hour시가 넘으면 장부 첫 장을 하자고 부른다.
 *   pay는 이기면 튕겨 주는 냥, silly는 그 좌판이 우스워지는 단계의 수, picture는 그림이 걸리는 자리.
 * 날과 줄 수는 손으로 정한 목표.
 */
import folk from './folk.json';

export const folkData = folk as unknown as {
  wall: {
    id: string;
    region: string;
    fromDay: number;
    hour: number;
    at: readonly [number, number];
    item: string;
    most: number;
  };
  stall: {
    id: string;
    neighbor: string;
    region: string;
    fromDay: number;
    rest: number;
    hour: number;
    pay: number;
    silly: number;
    picture: readonly [number, number];
  };
  tree: { at: readonly [number, number]; steps: number };
};
