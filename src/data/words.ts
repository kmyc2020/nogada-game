/**
 * 물건·도구·적의 설명 글(M9-20). 창과 판에서만 보이므로 그 묶음과 나란히 받아 빈자리를 채운다(ui/chunks.tsx).
 * 배포판에서는 `vite.config.ts`가 이 파일을 '설명 글을 채우는 코드'로 바꾼다.
 * 개발 중에는 데이터에 설명이 그대로 있어서 할 일이 없다.
 */
export const wordsReady: Promise<void> = Promise.resolve();
