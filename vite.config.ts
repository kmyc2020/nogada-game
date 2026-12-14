import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base를 상대 경로로 두어 GitHub Pages 하위 경로(/nogada-game/)와 로컬 미리보기에서 모두 동작하게 한다.
export default defineConfig({
  base: './',
  plugins: [preact()],
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
