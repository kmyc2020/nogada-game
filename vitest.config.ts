import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// 단위 테스트는 대상 파일 옆의 *.test.ts(x). 코어 규칙은 브라우저 API를 쓰지 않으므로 node 환경에서 돈다.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      // 수천 번 재는 확률 시험이 GitHub의 느린 컴퓨터에서 5초를 넘긴다
      testTimeout: 20_000,
      include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts', 'sim/**/*.test.ts'],
      environment: 'node',
    },
  }),
);
