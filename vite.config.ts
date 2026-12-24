import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { loadGameData } from './src/data/load';
import { dropNotes, packGameData } from './src/data/pack';
import { takeWords } from './src/data/wordPlaces';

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
      const file = id.replaceAll('\\', '/');
      // 보스의 버릇 안내는 필드 묶음에서만 받는다(src/data/foeTips.ts)
      if (file.endsWith('/src/data/combat.json')) {
        const { enemies } = loadGameData().combat;
        return JSON.stringify({
          enemies: enemies.flatMap(({ id, tips }) => (tips ? [{ id, tips }] : [])),
        });
      }
      // 나무와 바위도 마을 밖에 나설 때 받는다(src/data/fieldProps.ts)
      if (file.endsWith('/src/data/fields.json')) {
        const { fields } = loadGameData().fields;
        return JSON.stringify({ fields: fields.map(({ id, props }) => ({ id, props })) });
      }
      // 물건과 도구의 설명은 창·판 묶음과 함께 받는다(src/data/words.ts)
      const words = file.endsWith('/src/data/words.ts');
      if (!words && !file.endsWith('/src/data/load.ts')) return null;
      const data = dropNotes(loadGameData());
      const late = takeWords(data);
      if (words)
        return [
          "import { giveWords } from './wordPlaces';",
          `const words = ${JSON.stringify(late)};`,
          // 콘텐츠 묶음이 갈라지지 않게 그 입구로 부른다
          "export const wordsReady = import('../content').then((m) => giveWords(m.getGameData(), words));",
        ].join('\n');
      return [
        "import { unpackGameData } from './pack';",
        `const packed = ${JSON.stringify(packGameData(data))};`,
        'export const loadGameData = () => unpackGameData(packed);',
      ].join('\n');
    },
  };
}

/** 콘텐츠 데이터 묶음을 코드와 나란히 받게 index.html에 적는다(M8-07a) */
function preloadContent(): Plugin {
  return {
    name: 'preload-content',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        const file = Object.keys(bundle ?? {}).find((f) => /(^|\/)content-[^/]*\.js$/.test(f));
        if (!file) throw new Error('콘텐츠 데이터 묶음을 찾지 못했습니다(src/content.ts)');
        return [
          {
            tag: 'link',
            attrs: { rel: 'modulepreload', crossorigin: true, href: `./${file}` },
            injectTo: 'head',
          },
        ];
      },
    },
  };
}

/** 서비스 워커: 만들어진 파일 목록을 넣어 dist/sw.js로 쓴다(M7-05) */
function serviceWorker(): Plugin {
  let out = 'dist';
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && !f.name.endsWith('.map') && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(readFileSync(f));
      const urls = files.map((f) => `./${f.slice(out.length + 1).replaceAll('\\', '/')}`);
      const source = readFileSync(new URL('./src/pwa/sw.js', import.meta.url), 'utf8')
        .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace('__FILES__;', `${JSON.stringify(urls)};`);
      writeFileSync(join(out, 'sw.js'), source);
    },
  };
}

// base를 상대 경로로 두어 GitHub Pages 하위 경로(/nogada-game/)와 로컬 미리보기에서 모두 동작하게 한다.
export default defineConfig({
  base: './',
  plugins: [packedData(), preact(), preloadContent(), serviceWorker()],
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
