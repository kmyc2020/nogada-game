/** 마을 사람의 사건(M9-91). 마을 그림이 첫 화면에서 보므로 작게 둔다 */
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
  tree: { at: readonly [number, number]; steps: number };
};
