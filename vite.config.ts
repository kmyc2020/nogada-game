import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { loadGameData } from './src/data/load';
import { packGameData } from './src/data/pack';

// 배포판이 어떤 커밋인지 폰에서도 확인할 수 있게 버전·커밋 해시·빌드 시각을 넣는다.
function buildSha(): string {
  const fromCI = process.env.GITHUB_SHA;
  if (fromCI) return fromCI.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'local';
  }
}

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/** 배포판에서는 데이터를 여기서 한 번만 검증하고, 폰에는 싸 둔 결과만 보낸다(M7-06) */
function packedData(): Plugin {
  return {
    name: 'packed-game-data',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (!id.replaceAll('\\', '/').endsWith('/src/data/load.ts')) return null;
      return [
        "import { unpackGameData } from './pack';",
        `const packed = ${JSON.stringify(packGameData(loadGameData()))};`,
        'export const loadGameData = () => unpackGameData(packed);',
      ].join('\n');
    },
  };
}

// base를 상대 경로로 두어 GitHub Pages 하위 경로(/nogada-game/)와 로컬 미리보기에서 모두 동작하게 한다.
export default defineConfig({
  base: './',
  plugins: [packedData(), preact()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_SHA__: JSON.stringify(buildSha()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
