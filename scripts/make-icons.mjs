/**
 * 앱 아이콘 만들기: `node scripts/make-icons.mjs`
 * 주인공(밀짚모자)을 그린 public/favicon.svg를 PNG 네 장으로 찍는다. 그림을 바꿨을 때만 돌린다.
 */
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const square = svg.replace('rx="14"', 'rx="0"');
const executablePath = process.env.PW_CHROMIUM_PATH ?? '/opt/pw-browsers/chromium';
const browser = await chromium.launch({ executablePath });
const shot = async (name, size, source, zoom = 1) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>*{margin:0}body{width:${size}px;height:${size}px;display:grid;place-items:center;background:${zoom < 1 ? '#8fbf6f' : 'transparent'}}svg{width:${size * zoom}px;height:${size * zoom}px}</style>${source}`,
  );
  const path = new URL(`../public/${name}`, import.meta.url).pathname;
  await page.screenshot({ path, omitBackground: true });
  await page.close();
};
await shot('icon-192.png', 192, svg);
await shot('icon-512.png', 512, svg);
// 둥글게 잘려도 얼굴이 남게 가운데로 모은다
await shot('icon-maskable-512.png', 512, square, 0.8);
await shot('apple-touch-icon.png', 180, square);
await browser.close();
