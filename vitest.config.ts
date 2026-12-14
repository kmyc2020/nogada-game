import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// 단위 테스트는 대상 파일 옆의 *.test.ts(x). 코어 규칙은 브라우저 API를 쓰지 않으므로 node 환경에서 돈다.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts', 'sim/**/*.test.ts'],
      environment: 'node',
    },
  }),
);
